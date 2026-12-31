import type { Artwork, Language } from "@/lib/domain/types";
import type { Money } from "@/lib/domain/listing";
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

const LOCALE: Record<Language, string> = { id: "id-ID", en: "en-GB" };
const DATE_TIME = { id: dateTime(LOCALE.id), en: dateTime(LOCALE.en) };

/** UTC, so a printed certificate reads the same everywhere. */
export const formatTime = (iso: string, language: Language) =>
  `${DATE_TIME[language].format(new Date(iso))} UTC`;

/** The currency code instead of a symbol, because "$" alone does not say whose dollar it is. */
export const formatMoney = ({ amount, currency }: Money, language: Language) => {
  const decimals = amount.split(".")[1]?.length ? 2 : 0;
  const number = new Intl.NumberFormat(LOCALE[language], {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Number(amount));
  return currency === "IDR" && language === "id" ? `Rp${number}` : `${currency} ${number}`;
};

export const artworkTitle = (artwork: Pick<Artwork, "title">, t: Messages) =>
  artwork.title ?? t.untitled;

/** Short catalogue number derived from the record ID. */
export const recordNumber = (id: string) => id.slice(0, 8).toUpperCase();
