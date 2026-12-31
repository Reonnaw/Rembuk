"use client";

import Link from "next/link";
import { useId } from "react";
import { useText } from "@/components/language";
import { buttonClass } from "@/components/ui";
import { approvedProductDescription } from "@/lib/domain/workflow";
import { AppError } from "@/lib/errors";
import { formatTime } from "@/lib/format";
import { ArtworkListing } from "./artwork-listing";
import { ArtworkImage, WallLabel } from "./artwork";
import { LoadState } from "./load-state";
import { useLoad, useStudio } from "./provider";
import { Verification } from "./verification";

export function ArtworkRecord({ id }: { id: string }) {
  const { studio } = useStudio();
  const { store } = studio;
  const { t, language } = useText();
  const titleId = useId();
  const { data, error, retry } = useLoad(`artwork:${id}`, async () => {
    const artwork = await store.get("artworks", id);
    if (!artwork) throw new AppError((e) => e.notYours);
    const [discussions, hashes, certificates, nfts] = await Promise.all([
      store.list("discussions", { artwork_id: id }),
      store.list("artwork_hashes", { artwork_id: id }),
      store.list("certificates", { artwork_id: id }),
      store.list("nft_assets", { artwork_id: id }),
    ]);
    const reports = await Promise.all(discussions.map((d) => studio.latestReport(d.id)));
    return {
      artwork,
      discussions: discussions.reverse(),
      hash: hashes[0],
      certificate: certificates[0],
      nft: nfts.at(-1),
      approvedDescription:
        reports.reverse().map(approvedProductDescription).find((text) => text !== null) ?? null,
    };
  });

  if (!data) return <LoadState what="artwork" error={error} retry={retry} />;
  const { artwork, discussions } = data;

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
      <div className="space-y-6">
        <div className="flex justify-center bg-sunk p-5 sm:p-8">
          <ArtworkImage artwork={artwork} className="max-h-[50vh] max-w-full" />
        </div>
        <WallLabel artwork={artwork} as="h1" />
        {artwork.description && (
          <p className="max-w-prose break-words whitespace-pre-line">{artwork.description}</p>
        )}
        <ArtworkListing artworkId={artwork.id} />
        <section aria-labelledby={titleId}>
          <h2 id={titleId} className="font-medium">
            {t.artwork.discussions}
          </h2>
          {discussions.length > 0 && (
            <ul className="mt-2 border-t border-line text-sm">
              {discussions.map((discussion) => (
                <li key={discussion.id} className="border-b border-line">
                  <Link
                    href={`/studio/discussions/${discussion.id}`}
                    className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 py-2 hover:underline"
                  >
                    <span>
                      {t.objectives[discussion.objective].label}
                      <span className="block text-muted tabular-nums">
                        {formatTime(discussion.created_at, language)}
                      </span>
                    </span>
                    <span className="text-muted">{t.status[discussion.status]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <Link
            href={`/studio/new?artwork=${artwork.id}`}
            className={`${buttonClass("secondary")} mt-4`}
          >
            {t.artwork.another}
          </Link>
        </section>
      </div>
      <Verification {...data} />
    </div>
  );
}
