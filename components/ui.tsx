import type { ReactNode } from "react";
import { useText } from "@/components/language";

const BUTTON = {
  primary: "border border-accent bg-accent text-on-accent hover:opacity-90",
  secondary: "border border-control bg-surface text-ink hover:border-ink",
  quiet: "text-ink underline decoration-control underline-offset-4 hover:decoration-ink",
};

export function buttonClass(variant: keyof typeof BUTTON = "primary") {
  return `inline-flex min-h-11 items-center justify-center rounded-control ${
    variant === "quiet" ? "" : "px-4"
  } text-sm font-medium transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 ${BUTTON[variant]}`;
}

export const inputClass =
  "w-full rounded-control border border-control bg-surface px-3 py-2.5 text-base text-ink placeholder:text-muted aria-invalid:border-danger";

export function Field({
  id,
  label,
  hint,
  error,
  optional,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
}) {
  const { t } = useText();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
        {optional && <span className="font-normal text-muted"> {t.optional}</span>}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Ties a control to the hint and error that Field renders for the same id. */
export function describedBy(id: string, has: { hint?: boolean; error?: boolean }) {
  const ids = [has.hint && `${id}-hint`, has.error && `${id}-error`].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

export function Notice({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "error";
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={`border px-4 py-3 text-sm leading-relaxed ${
        tone === "error" ? "border-danger bg-surface text-danger" : "border-line bg-sunk text-ink"
      }`}
    >
      {children}
    </div>
  );
}
