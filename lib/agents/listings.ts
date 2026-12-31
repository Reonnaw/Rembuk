import {
  parseListing,
  parseProposal,
  type Listing,
  type ListingEdit,
  type Proposal,
} from "@/lib/domain/listing";
import type { Language } from "@/lib/domain/types";
import { AppError } from "@/lib/errors";
import type { Send } from "./service";

/** Approving and publishing. Only the artist's own clicks lead here, never an agent event. */
export interface ListingApi {
  revise(id: string, edit: ListingEdit, language: Language): Promise<Proposal>;
  approve(id: string, payloadHash: string, language: Language): Promise<Proposal>;
  reject(id: string, language: Language): Promise<Proposal>;
  publish(id: string, payloadHash: string, language: Language): Promise<Listing>;
  /** Safe to repeat. A second call removes an image copy that the first one left behind. */
  withdraw(listingId: string, language: Language): Promise<Listing>;
}

export function createListingApi(send: Send): ListingApi {
  /** `language` only picks the language of error texts. */
  async function post<T>(
    path: string,
    language: Language,
    parse: (raw: unknown) => T | null,
    body?: unknown,
  ): Promise<T> {
    const response = await send(`/v1/${path}?language=${language}`, { body });
    const parsed = parse(await response.json().catch(() => null));
    if (!parsed) throw new AppError((t) => t.listingFormat);
    return parsed;
  }
  return {
    revise: (id, edit, language) =>
      post(`proposals/${id}/revisions`, language, parseProposal, edit),
    approve: (id, payload_hash, language) =>
      post(`proposals/${id}/approve`, language, parseProposal, { payload_hash }),
    reject: (id, language) => post(`proposals/${id}/reject`, language, parseProposal),
    publish: (proposal_id, payload_hash, language) =>
      post("listings", language, parseListing, { proposal_id, payload_hash }),
    withdraw: (id, language) => post(`listings/${id}/withdraw`, language, parseListing),
  };
}
