"use client";

import { useText } from "@/components/language";
import { Notice, buttonClass } from "@/components/ui";
import type { Messages } from "@/lib/i18n";

export function LoadState({
  what,
  error,
  retry,
  className = "py-10",
}: {
  what: keyof Messages["loading"];
  error?: string;
  retry?: () => void;
  className?: string;
}) {
  const { t } = useText();
  const { busy, failed } = t.loading[what];
  if (!error) {
    return (
      <p role="status" className={`${className} text-sm text-muted`}>
        {busy}
      </p>
    );
  }
  return (
    <div className={`${className} space-y-4`}>
      <Notice tone="error">
        {failed} {error}
      </Notice>
      <button type="button" onClick={retry} className={buttonClass("secondary")}>
        {t.tryAgain}
      </button>
    </div>
  );
}
