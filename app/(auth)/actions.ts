"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO_COOKIE, safeNext } from "@/lib/auth-paths";
import { supabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

export interface AuthState {
  errors?: { name?: string; email?: string; password?: string; form?: string };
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
  if (creating && !name) errors.name = "Enter the name you want on your work.";
  if (name.length > 80) errors.name = "Use 80 characters or fewer.";
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = "Enter a valid email address.";
  if (!password) errors.password = "Enter your password.";
  else if (creating && password.length < 8) errors.password = "Use at least 8 characters.";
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
        ? "Confirm your email first. The link is in your inbox."
        : error.code === "invalid_credentials"
          ? "That email and password do not match an account."
          : "Sign-in is not available right now. Try again in a minute.";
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
      ? { errors: { password: "Choose a stronger password." }, values }
      : { errors: { form: "The account could not be created. Try again in a minute." }, values };
  }
  if (data.session) redirect(next);
  return { sentTo: email };
}

/** Only reachable without Supabase. It stores a display name, not an account. */
export async function enterDemo(_: AuthState, form: FormData): Promise<AuthState> {
  if (supabaseEnv) return { errors: { form: "Demo mode is off." } };
  const name = read(form, "name").trim();
  if (!name || name.length > 80) {
    return { errors: { name: "Enter a name of up to 80 characters." }, values: { name, email: "" } };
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
