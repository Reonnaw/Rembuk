"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useId } from "react";
import { enterDemo, register, signIn, type AuthState } from "@/app/(auth)/actions";
import { useText } from "@/components/language";
import { Field, Notice, buttonClass, describedBy, inputClass } from "@/components/ui";
import { isDemoAccount } from "@/lib/env";

const MODES = {
  login: { action: signIn, other: "/register" },
  register: { action: register, other: "/login" },
};

export function AuthForm({ mode }: { mode: keyof typeof MODES }) {
  const { t } = useText();
  const text = t.auth;
  const { action, other } = MODES[mode];
  const copy = text[mode];
  const uid = useId();
  const params = useSearchParams();
  const next = params.get("next") ?? "";
  const [state, submit, pending] = useActionState<AuthState, FormData>(
    isDemoAccount ? enterDemo : action,
    {},
  );
  const { errors: keys = {}, values } = state;
  const say = (key?: keyof typeof text.errors) => key && text.errors[key];
  const errors = {
    name: say(keys.name),
    email: say(keys.email),
    password: say(keys.password),
    form: say(keys.form),
  };

  if (state.sentTo) {
    return (
      <Notice>{text.checkInbox(state.sentTo)}</Notice>
    );
  }

  const showName = isDemoAccount || mode === "register";
  return (
    <form action={submit} noValidate className="space-y-5">
      {isDemoAccount && (
        <Notice>{text.demo}</Notice>
      )}
      {params.get("error") === "link" && !errors.form && (
        <Notice tone="error">{text.linkExpired}</Notice>
      )}
      {errors.form && <Notice tone="error">{errors.form}</Notice>}
      <input type="hidden" name="next" value={next} />

      {showName && (
        <Field id={`${uid}-name`} label={text.name} hint={text.nameHint} error={errors.name}>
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
          <Field id={`${uid}-email`} label={text.email} error={errors.email}>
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
            label={text.password}
            hint={mode === "register" ? text.passwordHint : undefined}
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
        {pending ? text.pending : isDemoAccount ? text.enterDemo : copy.submit}
      </button>
      {!isDemoAccount && (
        <p className="text-sm text-muted">
          {copy.ask}{" "}
          <Link
            href={next ? `${other}?next=${encodeURIComponent(next)}` : other}
            className={buttonClass("quiet")}
          >
            {copy.link}
          </Link>
        </p>
      )}
    </form>
  );
}
