"use client";

import { notFound } from "next/navigation";
import { useEffect, useState } from "react";
import { useText } from "@/components/language";
import { ListingDetails } from "@/components/listing-details";
import { LoadState } from "@/components/studio/load-state";
import { Notice } from "@/components/ui";
import { errorText } from "@/lib/errors";
import type { PublicListing } from "@/lib/public-listing";
import { createLocalListingStore } from "@/lib/store/listings";
import { browserKeyValue, createLocalStore } from "@/lib/store/local";

export function ListingPage({ listing: { payload, imageUrl } }: { listing: PublicListing }) {
  const text = useText().t.listing;
  return (
    <article>
      <ListingDetails
        as="h1"
        payload={payload}
        image={
          imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- already a reduced copy in public storage
            <img src={imageUrl} alt={text.imageAlt(payload.title)} className="max-h-[70vh] max-w-full object-contain" />
          ) : (
            <p className="p-6 text-sm text-muted">{text.noImage}</p>
          )
        }
      />
      <p className="mt-10 max-w-prose border-t border-line pt-4 text-sm text-muted">{text.noPayment}</p>
    </article>
  );
}

/** Demo mode has no shared storage, so the page only opens in the artist's own browser. */
async function readDemoListing(id: string): Promise<PublicListing | null> {
  const kv = browserKeyValue();
  const listing = await createLocalListingStore(kv).listing(id);
  if (listing?.status !== "published") return null;
  const store = createLocalStore(kv);
  const artwork = await store.get("artworks", listing.payload.artwork_id);
  const imageUrl = artwork ? await store.imageUrl(artwork.image_path).catch(() => null) : null;
  return { payload: listing.payload, imageUrl };
}

export function DemoListingPage({ id }: { id: string }) {
  const { t } = useText();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ listing?: PublicListing | null; error?: unknown }>({});

  useEffect(() => {
    let current = true;
    readDemoListing(id).then(
      (listing) => current && setState({ listing }),
      (error: unknown) => current && setState({ error }),
    );
    return () => {
      current = false;
    };
  }, [id, attempt]);

  if (state.listing === null) notFound();
  if (!state.listing) {
    const error = state.error === undefined ? undefined : errorText(state.error, t);
    return <LoadState what="listing" error={error} retry={() => setAttempt((n) => n + 1)} />;
  }
  return (
    <div className="space-y-8">
      <Notice>{t.listing.demoOnly}</Notice>
      <ListingPage listing={state.listing} />
    </div>
  );
}
