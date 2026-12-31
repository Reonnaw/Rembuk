import type { Messages } from "@/lib/i18n";
import { en } from "@/lib/i18n/en";

/** An error the artist may read. The text is picked when it is shown, so it follows the language. */
export class AppError extends Error {
  constructor(readonly text: (errors: Messages["errors"]) => string) {
    super(text(en.errors));
  }
}

export function errorText(cause: unknown, t: Messages): string {
  if (cause instanceof AppError) return cause.text(t.errors);
  return t.errors.unknown(cause instanceof Error ? cause.message : "");
}
