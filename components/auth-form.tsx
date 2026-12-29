"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useId } from "react";
import { enterDemo, register, signIn, type AuthState } from "@/app/(auth)/actions";
import { Field, Notice, buttonClass, describedBy, inputClass } from "@/components/ui";
import { isDemoAccount } from "@/lib/env";

const COPY = {
  login: { action: signIn, submit: "Sign in", other: "/register", ask: "New here?", link: "Create an account" },
  register: { action: register, submit: "Create account", other: "/login", ask: "Already have an account?", link: "Sign in" },
};

export function AuthForm({ mode }: { mode: keyof typeof COPY }) {
  const copy = COPY[mode];
  const uid = useId();
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [state, submit, pending] = useActionState<AuthState, FormData>(
    isDemoAccount ? enterDemo : copy.action,
    {},
  );
  const { errors = {}, values } = state;

  if (state.sentTo) {
    return (
      <Notice>
        Check <strong className="font-medium">{state.sentTo}</strong> for a confirmation link. Open it
        in this browser to enter your studio.
      </Notice>
    );
  }

  const showName = isDemoAccount || mode === "register";
  return (
    <form action={submit} noValidate className="space-y-5">
      {isDemoAccount && (
        <Notice>
          Demo mode: no account is created. Your artwork and discussions stay in this browser.
        </Notice>
      )}
      {params.get("error") === "link" && !errors.form && (
        <Notice tone="error">
          That link has expired, or it was opened in another browser. Sign in, or register again to get
          a new one.
        </Notice>
      )}
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <input type="hidden" name="next" value={next} />

      {showName && (
        <Field id={`${uid}-name`} label="Artist name" hint="Shown on your certificates." error={errors.name}>
          <input
            id={`${uid}-name`}
            name="name"
            autoComplete="name"
            maxLength={80}
            defaultValue={values?.name}
            aria-invalid={!!errors.name}
            aria-describedby={describedBy(`${uid}-name`, { hint: true, error: !!errors.name })}
            className={inputClass}
          />
        </Field>
      )}
      {!isDemoAccount && (
        <>
          <Field id={`${uid}-email`} label="Email" error={errors.email}>
            <input
              id={`${uid}-email`}
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={values?.email}
              aria-invalid={!!errors.email}
              aria-describedby={describedBy(`${uid}-email`, { error: !!errors.email })}
              className={inputClass}
            />
          </Field>
          <Field
            id={`${uid}-password`}
            label="Password"
            hint={mode === "register" ? "At least 8 characters." : undefined}
            error={errors.password}
          >
            <input
              id={`${uid}-password`}
              name="password"
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              aria-invalid={!!errors.password}
              aria-describedby={describedBy(`${uid}-password`, {
                hint: mode === "register",
                error: !!errors.password,
              })}
              className={inputClass}
            />
          </Field>
        </>
      )}

      <button type="submit" disabled={pending} className={`${buttonClass()} w-full`}>
        {pending ? "One moment" : isDemoAccount ? "Enter the demo studio" : copy.submit}
      </button>
      {!isDemoAccount && (
        <p className="text-sm text-muted">
          {copy.ask}{" "}
          <Link
            href={next ? `${copy.other}?next=${encodeURIComponent(next)}` : copy.other}
            className={buttonClass("quiet")}
          >
            {copy.link}
          </Link>
        </p>
      )}
    </form>
  );
}
