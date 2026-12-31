import type { SupabaseClient } from "@supabase/supabase-js";
import { parseListing, parseProposal, type Listing, type Proposal } from "@/lib/domain/listing";
import { AppError } from "@/lib/errors";
import type { KeyValue } from "./local";

/** Where proposals and listings are read after a reload. */
export interface ListingStore {
  /** The newest proposal of a discussion. */
  proposal(discussionId: string): Promise<Proposal | null>;
  /** All listings of an artwork, oldest first. */
  listings(artworkId: string): Promise<Listing[]>;
  keepProposal(discussionId: string, proposal: Proposal): Promise<void>;
  keepListing(listing: Listing): Promise<void>;
}

/** user_id is not readable on this table, so the columns have to be named. */
const LISTING_COLUMNS =
  "id, artwork_id, payload, payload_hash, image_path, status, published_at, withdrawn_at";

/** The service writes these tables itself, so there is nothing to keep. */
export function createSupabaseListingStore(supabase: SupabaseClient): ListingStore {
  function rows(result: { data: unknown[] | null; error: { message: string } | null }) {
    const { data, error } = result;
    if (error) throw new AppError((t) => t.storage(error.message));
    return data ?? [];
  }
  return {
    async proposal(discussionId) {
      const found = rows(
        await supabase
          .from("action_proposals")
          .select()
          .eq("discussion_id", discussionId)
          .order("created_at", { ascending: false })
          .limit(1),
      );
      return found.length ? parseProposal(found[0]) : null;
    },
    async listings(artworkId) {
      // Other artists' published listings are readable too, so the artwork filter matters.
      const found = rows(
        await supabase
          .from("listings")
          .select(LISTING_COLUMNS)
          .eq("artwork_id", artworkId)
          .order("published_at"),
      );
      return found.flatMap((row) => parseListing(row) ?? []);
    },
    keepProposal: async () => {},
    keepListing: async () => {},
  };
}

const PROPOSALS = "proposals";
const LISTINGS = "listings";

/** Demo mode: the service forgets everything on a restart, so the browser keeps a copy. */
export function createLocalListingStore(kv: KeyValue): ListingStore & {
  listing(id: string): Promise<Listing | null>;
} {
  const all = async () => (await kv.get<Listing[]>(LISTINGS)) ?? [];
  return {
    proposal: async (id) => (await kv.get<Record<string, Proposal>>(PROPOSALS))?.[id] ?? null,
    listings: async (artworkId) => (await all()).filter((l) => l.payload.artwork_id === artworkId),
    listing: async (id) => (await all()).find((listing) => listing.id === id) ?? null,
    keepProposal: (id, proposal) =>
      kv.update<Record<string, Proposal>>(PROPOSALS, (old = {}) => ({ ...old, [id]: proposal })),
    keepListing: (listing) =>
      kv.update<Listing[]>(LISTINGS, (old = []) =>
        old.some(({ id }) => id === listing.id)
          ? old.map((one) => (one.id === listing.id ? listing : one))
          : [...old, listing],
      ),
  };
}
