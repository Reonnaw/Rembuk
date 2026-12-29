import type { MarketNote } from "./types";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function isWebUrl(value: string) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

/**
 * Reads market notes from an untrusted response. A note only counts as retrieved
 * when it carries a source link and a retrieval time. Everything else is a hypothesis.
 */
export function parseMarketNotes(input: unknown): MarketNote[] {
  if (!Array.isArray(input)) return [];
  return input.flatMap((raw): MarketNote[] => {
    const body = text(raw?.text);
    if (!body) return [];
    const source_url = text(raw.source_url);
    const retrieved_at = text(raw.retrieved_at);
    if (raw.kind === "retrieved" && isWebUrl(source_url) && !Number.isNaN(Date.parse(retrieved_at))) {
      return [
        {
          kind: "retrieved",
          text: body,
          source_title: text(raw.source_title) || new URL(source_url).hostname,
          source_url,
          retrieved_at,
        },
      ];
    }
    return [{ kind: "hypothesis", text: body }];
  });
}
