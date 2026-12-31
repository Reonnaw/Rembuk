import type { Language } from "./types";

export const PRODUCT_TYPES = [
  "print",
  "digital_download",
  "sticker",
  "merchandise",
  "commission",
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const CURRENCIES = ["IDR", "USD", "EUR", "GBP", "AUD", "SGD", "MYR", "JPY"];

export interface Money {
  /** Decimal string, for example "150000" or "12.50". */
  amount: string;
  currency: string;
}

/** Everything the public page shows. The artist approves exactly this. */
export interface ListingPayload {
  artwork_id: string;
  image_sha256: string;
  language: Language;
  artist_name: string;
  title: string;
  description: string;
  tags: string[];
  product_type: ProductType;
  license: string;
  price: Money | null;
  contact: string | null;
  is_mock: boolean;
}

export type ListingEdit = Omit<ListingPayload, "artwork_id" | "image_sha256" | "language" | "is_mock">;

export interface PriceRange {
  product_type: ProductType;
  low: Money;
  high: Money;
  count: number;
}

export type ProposalStatus = "proposed" | "approved" | "published" | "rejected" | "superseded";

export interface Proposal {
  id: string;
  status: ProposalStatus;
  payload: ListingPayload;
  /** Approving and publishing send this back, so only the version on screen can go through. */
  payload_hash: string;
  price_range: PriceRange | null;
  expires_at: string;
}

export interface Listing {
  id: string;
  status: "published" | "withdrawn";
  payload: ListingPayload;
  payload_hash: string;
  /** Path of the public copy. Null in demo mode, and after a complete withdrawal. */
  image_path: string | null;
  published_at: string;
}

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const HASH = /^[0-9a-f]{64}$/;
const isProductType = (value: unknown): value is ProductType =>
  PRODUCT_TYPES.includes(value as ProductType);

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;

function parseMoney(raw: unknown): Money | null {
  const { amount, currency } = (raw ?? {}) as Partial<Money>;
  return isText(amount) && AMOUNT.test(amount) && isText(currency) && /^[A-Z]{3}$/.test(currency)
    ? { amount, currency }
    : null;
}

/** Null when anything is missing or unreadable, because an incomplete listing must not be approved. */
export function parsePayload(raw: unknown): ListingPayload | null {
  const p = (raw ?? {}) as Record<keyof ListingPayload, unknown>;
  const price = parseMoney(p.price);
  if (
    ![p.artwork_id, p.artist_name, p.title, p.description, p.license].every(isText) ||
    !HASH.test(String(p.image_sha256)) ||
    !(p.language === "id" || p.language === "en") ||
    !(Array.isArray(p.tags) && p.tags.every(isText)) ||
    !isProductType(p.product_type) ||
    (p.price !== null && !price) ||
    !(p.contact === null || isText(p.contact)) ||
    typeof p.is_mock !== "boolean"
  ) {
    return null;
  }
  return { ...(raw as ListingPayload), price };
}

function parseRange(raw: unknown): PriceRange | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const [low, high] = [parseMoney(r.low), parseMoney(r.high)];
  if (!isProductType(r.product_type) || !low || !high || !Array.isArray(r.source_ids)) return null;
  return { product_type: r.product_type, low, high, count: r.source_ids.length };
}

const STATUSES: ProposalStatus[] = ["proposed", "approved", "published", "rejected", "superseded"];

/** Reads a proposal from the agent service or from a row of action_proposals. */
export function parseProposal(raw: unknown): Proposal | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const payload = parsePayload(r.payload);
  const status = STATUSES.find((known) => known === r.status);
  if (!payload || !status || !isText(r.id) || !HASH.test(String(r.payload_hash))) return null;
  if (!isText(r.expires_at)) return null;
  return {
    id: r.id,
    status,
    payload,
    payload_hash: String(r.payload_hash),
    price_range: parseRange(r.price_range),
    expires_at: r.expires_at,
  };
}

export function parseListing(raw: unknown): Listing | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const payload = parsePayload(r.payload);
  if (!payload || !isText(r.id) || !isText(r.published_at)) return null;
  if (r.status !== "published" && r.status !== "withdrawn") return null;
  return {
    id: r.id,
    status: r.status,
    payload,
    payload_hash: String(r.payload_hash ?? ""),
    image_path: isText(r.image_path) ? r.image_path : null,
    published_at: r.published_at,
  };
}

/**
 * Reads an amount the way people type it: 150.000, 150,000, 12,50 or 1.250.000,50. A last group of
 * one or two digits is a decimal part. Groups of three are thousands. Anything else is refused.
 */
export function parseAmount(typed: string): string | null {
  const compact = typed.replace(/\s/g, "");
  const [, whole, fraction = ""] = /^(\d+(?:[.,]\d{3})*)(?:[.,](\d{1,2}))?$/.exec(compact) ?? [];
  if (!whole) return null;
  const separators = new Set(whole.replace(/\d/g, ""));
  // 1.250,000 mixes separators, and 1250.000 is not a grouped number.
  if (separators.size > 1 || (separators.size === 1 && !/^\d{1,3}[.,]/.test(whole))) return null;
  const digits = whole.replace(/[.,]/g, "").replace(/^0+(?=\d)/, "");
  const amount = fraction ? `${digits}.${fraction}` : digits;
  return AMOUNT.test(amount) && /[1-9]/.test(amount) ? amount : null;
}

const EMAIL = /^[A-Za-z0-9._%+-]+@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$/;

/** The link of a contact, or null when it is neither one https link nor one email address. */
export function contactHref(contact: string): string | null {
  if (contact.length > 300) return null;
  if (EMAIL.test(contact)) return `mailto:${contact}`;
  if (!/^https:\/\/[!-~]+$/.test(contact) || /[<>"'\\]/.test(contact)) return null;
  if (!URL.canParse(contact)) return null;
  const { hostname, username, password } = new URL(contact);
  return hostname.includes(".") && !username && !password ? contact : null;
}

/** Comma-separated, without empty and repeated ones. */
export const parseTags = (typed: string) => [
  ...new Set(typed.split(",").flatMap((tag) => tag.trim() || [])),
];
