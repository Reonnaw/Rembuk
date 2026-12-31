import type { ListingApi } from "@/lib/agents/listings";
import type { Listing, ListingEdit, Proposal } from "@/lib/domain/listing";
import type { Discussion, Language } from "@/lib/domain/types";
import type { ListingStore } from "@/lib/store/listings";

export interface ListingState {
  proposal: Proposal | null;
  /** The page made from this proposal. */
  listing: Listing | null;
  /** A page of the same artwork that is still public and came from another version. */
  other: Listing | null;
  /** An expired proposal cannot be approved. Saving it again starts a new one. */
  expired: boolean;
}

export function stateOf(proposal: Proposal | null, listings: Listing[], now: number): ListingState {
  const live = listings.find((listing) => listing.status === "published") ?? null;
  const own =
    proposal?.status === "published"
      ? listings.filter((listing) => listing.payload_hash === proposal.payload_hash)
      : [];
  const listing = own.find((one) => one.status === "published") ?? own.at(-1) ?? null;
  return {
    proposal,
    listing,
    other: live && live.id !== listing?.id ? live : null,
    expired:
      (proposal?.status === "proposed" || proposal?.status === "approved") &&
      Date.parse(proposal.expires_at) <= now,
  };
}

export type ListingDesk = ReturnType<typeof createListingDesk>;

/** The artist's side of a listing: review, change, approve, publish and withdraw. */
export function createListingDesk({
  api,
  store,
  changed,
}: {
  api: ListingApi;
  store: ListingStore;
  changed: () => void;
}) {
  /** Reloads after a failure too: "proposal_changed" means a newer version has to be shown. */
  async function act<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } finally {
      changed();
    }
  }
  const keep = (discussionId: string, change: Promise<Proposal>) =>
    act(async () => store.keepProposal(discussionId, await change));

  return {
    load: async ({ id, artwork_id }: Pick<Discussion, "id" | "artwork_id">) => {
      const [proposal, listings] = await Promise.all([store.proposal(id), store.listings(artwork_id)]);
      return stateOf(proposal, listings, Date.now());
    },
    listings: (artworkId: string) => store.listings(artworkId),
    propose: (discussionId: string, proposal: Proposal) =>
      store.keepProposal(discussionId, proposal),

    revise: (discussionId: string, proposal: Proposal, edit: ListingEdit, language: Language) =>
      keep(discussionId, api.revise(proposal.id, edit, language)),
    approve: (discussionId: string, proposal: Proposal, language: Language) =>
      keep(discussionId, api.approve(proposal.id, proposal.payload_hash, language)),
    reject: (discussionId: string, proposal: Proposal, language: Language) =>
      keep(discussionId, api.reject(proposal.id, language)),
    publish: (discussionId: string, proposal: Proposal, language: Language) =>
      act(async () => {
        const listing = await api.publish(proposal.id, proposal.payload_hash, language);
        await store.keepListing(listing);
        await store.keepProposal(discussionId, { ...proposal, status: "published" });
      }),
    withdraw: (listing: Listing, language: Language) =>
      act(async () => store.keepListing(await api.withdraw(listing.id, language))),
  };
}
