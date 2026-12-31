"use client";

import Link from "next/link";
import { useId } from "react";
import { useText } from "@/components/language";
import { Notice, buttonClass } from "@/components/ui";
import { formatTime } from "@/lib/format";
import type { ListingDesk } from "@/lib/listings";
import { useAction, useLoad, useStudio } from "./provider";
import { WithdrawButton } from "./withdraw-button";

/** The public page of this artwork, if there is one, with the way to take it down. */
export function ArtworkListing({ artworkId }: { artworkId: string }) {
  const { studio } = useStudio();
  return studio.listings && <Loaded desk={studio.listings} artworkId={artworkId} />;
}

function Loaded({ desk, artworkId }: { desk: ListingDesk; artworkId: string }) {
  const { t, language } = useText();
  const text = t.listing;
  const titleId = useId();
  const withdrawing = useAction();
  const { data, error, retry } = useLoad(`listings:${artworkId}`, () => desk.listings(artworkId));
  // A withdrawn listing stays here while its image copy still has to be deleted.
  const listing =
    data?.find(({ status }) => status === "published") ?? data?.find(({ image_path }) => image_path);
  if (!listing && !error) return null;

  return (
    <section aria-labelledby={titleId} className="space-y-3">
      <h2 id={titleId} className="font-medium">
        {text.publicPage}
      </h2>
      {!listing ? (
        <>
          <Notice tone="error">{t.loading.listing.failed} {error}</Notice>
          <button type="button" onClick={retry} className={buttonClass("secondary")}>
            {t.tryAgain}
          </button>
        </>
      ) : (
        <>
          {listing.status === "published" ? (
            <p className="text-sm">
              <Link
                href={`/listing/${listing.id}`}
                prefetch={false}
                className="break-words underline underline-offset-4"
              >
                {listing.payload.title}
              </Link>
              <span className="block text-muted tabular-nums">
                {text.publishedAt(formatTime(listing.published_at, language))}
              </span>
            </p>
          ) : (
            <Notice tone="error">{text.imageLeft}</Notice>
          )}
          <WithdrawButton
            key={listing.id + listing.status}
            pending={withdrawing.pending}
            error={withdrawing.error}
            onWithdraw={() => withdrawing.run(() => desk.withdraw(listing, language))}
          />
        </>
      )}
    </section>
  );
}
