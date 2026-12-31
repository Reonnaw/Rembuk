"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_COOKIE, safeNext } from "@/lib/auth-paths";
import { supabaseEnv } from "@/lib/env";
import type { Messages } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";

type AuthError = keyof Messages["auth"]["errors"];

export interface AuthState {
  /** Keys of auth.errors in lib/i18n, so a shown error follows the language. */
  errors?: Partial<Record<"name" | "email" | "password" | "form", AuthError>>;
  sentTo?: string;
  values?: { name: string; email: string };
}

const read = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
};

function validate(form: FormData, creating: boolean) {
  const name = read(form, "name").trim();
  const email = read(form, "email").trim();
  const password = read(form, "password");
  const errors: NonNullable<AuthState["errors"]> = {};
  if (creating && !name) errors.name = "nameMissing";
  if (name.length > 80) errors.name = "nameLong";
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = "email";
  if (!password) errors.password = "passwordMissing";
  else if (creating && password.length < 8) errors.password = "passwordShort";
  return { name, email, password, errors, failed: Object.keys(errors).length > 0 };
}

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  const { name, email, password, errors, failed } = validate(form, false);
  const values = { name, email };
  if (failed) return { errors, values };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const form =
      error.code === "email_not_confirmed"
        ? "notConfirmed"
        : error.code === "invalid_credentials"
          ? "noMatch"
          : "signInDown";
    return { errors: { form }, values };
  }
  redirect(safeNext(form.get("next")));
}

export async function register(_: AuthState, form: FormData): Promise<AuthState> {
  const { name, email, password, errors, failed } = validate(form, true);
  const values = { name, email };
  if (failed) return { errors, values };

  const next = safeNext(form.get("next"));
  const origin = (await headers()).get("origin") ?? "";
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name },
      emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    return error.code === "weak_password"
      ? { errors: { password: "passwordWeak" }, values }
      : { errors: { form: "registerDown" }, values };
  }
  if (data.session) redirect(next);
  return { sentTo: email };
}

/** Only reachable without Supabase. It stores a display name, not an account. */
export async function enterDemo(_: AuthState, form: FormData): Promise<AuthState> {
  if (supabaseEnv) return { errors: { form: "demoOff" } };
  const name = read(form, "name").trim();
  if (!name || name.length > 80) {
    return { errors: { name: "demoName" }, values: { name, email: "" } };
  }
  (await cookies()).set(DEMO_COOKIE, name, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(safeNext(form.get("next")));
}

export async function signOut() {
  if (supabaseEnv) await (await createClient()).auth.signOut({ scope: "local" });
  (await cookies()).delete(DEMO_COOKIE);
  redirect("/login");
}
