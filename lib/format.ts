import type { Artwork, Language } from "@/lib/domain/types";
import type { Messages } from "@/lib/i18n";

const dateTime = (locale: string) =>
  new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });

const DATE_TIME = { id: dateTime("id-ID"), en: dateTime("en-GB") };

/** UTC, so a printed certificate reads the same everywhere. */
export const formatTime = (iso: string, language: Language) =>
  `${DATE_TIME[language].format(new Date(iso))} UTC`;

export const artworkTitle = (artwork: Pick<Artwork, "title">, t: Messages) =>
  artwork.title ?? t.untitled;

/** Short catalogue number derived from the record ID. */
export const recordNumber = (id: string) => id.slice(0, 8).toUpperCase();
