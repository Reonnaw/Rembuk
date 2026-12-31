"use client";

import { useRouter } from "next/navigation";
import { createContext, use, useMemo, useTransition, type ReactNode } from "react";
import type { Language } from "@/lib/domain/types";
import { DEFAULT_LANGUAGE, LANGUAGES, LANGUAGE_COOKIE, messagesFor } from "@/lib/i18n";

const LanguageContext = createContext<Language>(DEFAULT_LANGUAGE);

export function LanguageProvider({ language, children }: { language: Language; children: ReactNode }) {
  return <LanguageContext value={language}>{children}</LanguageContext>;
}

export function useText() {
  const language = use(LanguageContext);
  return useMemo(() => ({ language, t: messagesFor(language) }), [language]);
}

const NAMES: Record<Language, string> = { id: "Bahasa Indonesia", en: "English" };
const YEAR = 60 * 60 * 24 * 365;

function save(language: Language) {
  document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=${YEAR}; samesite=lax`;
}

/** Saves the choice in a cookie, then asks the server for the page again. Typed text stays. */
export function LanguageToggle() {
  const { language, t } = useText();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function choose(next: Language) {
    if (next === language) return;
    save(next);
    startTransition(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t.language} aria-busy={pending} className="flex items-center text-sm">
      {LANGUAGES.map((option, index) => (
        <span key={option} className="flex items-center">
          {index > 0 && (
            <span aria-hidden className="text-muted">
              |
            </span>
          )}
          <button
            type="button"
            lang={option}
            aria-label={`${option.toUpperCase()}, ${NAMES[option]}`}
            aria-pressed={option === language}
            onClick={() => choose(option)}
            className="min-h-11 px-2 text-muted hover:text-ink aria-pressed:font-medium aria-pressed:text-ink aria-pressed:underline aria-pressed:underline-offset-4"
          >
            {option.toUpperCase()}
          </button>
        </span>
      ))}
    </div>
  );
}
