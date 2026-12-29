"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { OBJECTIVES } from "@/lib/domain/agents";
import type { Artwork, Discussion, Report } from "@/lib/domain/types";
import { DISCUSSION_STATUS } from "@/lib/format";
import { ArtworkImage, WallLabel } from "./artwork";
import { LoadState } from "./load-state";
import { useLoad, useStudio } from "./provider";

function nextStep(artwork: Artwork, discussion?: Discussion, report?: Report) {
  if (!discussion) {
    return {
      status: "No discussion yet",
      href: `/studio/new?artwork=${artwork.id}`,
      label: "Start a discussion",
    };
  }
  const room = `/studio/discussions/${discussion.id}`;
  if (discussion.status !== "reported" || !report) {
    return { status: DISCUSSION_STATUS[discussion.status], href: room, label: "Open the discussion" };
  }
  const open = report.recommendations.filter((rec) => rec.status === "pending").length;
  return {
    status: open ? `${open} of ${report.recommendations.length} decisions open` : "All decisions made",
    href: `${room}/report`,
    label: open ? "Review the report" : "Read the report",
  };
}

export function Catalogue() {
  const { studio } = useStudio();
  const { store } = studio;
  const { data, error, retry } = useLoad("catalogue", async () => {
    const [artworks, discussions, reports, hashes, certificates] = await Promise.all([
      store.list("artworks"),
      store.list("discussions"),
      store.list("reports"),
      store.list("artwork_hashes"),
      store.list("certificates"),
    ]);
    return artworks.reverse().map((artwork) => {
      const discussion = discussions.findLast((d) => d.artwork_id === artwork.id);
      return {
        artwork,
        discussion,
        step: nextStep(
          artwork,
          discussion,
          reports.findLast((r) => r.discussion_id === discussion?.id),
        ),
        record: certificates.some((c) => c.artwork_id === artwork.id)
          ? "Certificate issued"
          : hashes.some((h) => h.artwork_id === artwork.id)
            ? "Fingerprint registered"
            : "No fingerprint",
      };
    });
  });

  if (!data) return <LoadState what="your catalogue" error={error} retry={retry} />;

  if (data.length === 0) {
    return (
      <div className="max-w-xl pt-[10vh]">
        <h1 className="text-4xl font-medium tracking-tight text-balance">Your catalogue is empty.</h1>
        <p className="mt-4 text-lg leading-relaxed text-muted">
          Add a finished piece or a work in progress, say what you meant by it, and the agents will
          discuss it with you.
        </p>
        <Link href="/studio/new" className={`${buttonClass()} mt-8`}>
          Add your first artwork
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
        <h1 className="text-3xl font-medium tracking-tight">Catalogue</h1>
        <Link href="/studio/new" className={buttonClass()}>
          Add an artwork
        </Link>
      </div>
      <ul className="border-t border-ink">
        {data.map(({ artwork, discussion, step, record }) => (
          <li
            key={artwork.id}
            className="grid grid-cols-[7rem_1fr] gap-x-5 gap-y-4 border-b border-line py-6 sm:grid-cols-[11rem_1fr_16rem] sm:gap-x-8"
          >
            <Link
              href={`/studio/artworks/${artwork.id}`}
              className="flex aspect-square items-center justify-center bg-sunk p-3"
            >
              <ArtworkImage artwork={artwork} className="max-h-full max-w-full" />
            </Link>
            <div className="min-w-0">
              <WallLabel artwork={artwork} as="h2" />
              <Link href={`/studio/artworks/${artwork.id}`} className={`${buttonClass("quiet")} mt-1`}>
                Record and verification
              </Link>
            </div>
            <div className="col-span-2 flex flex-col items-start gap-1 text-sm sm:col-span-1">
              <p className="font-medium tabular-nums">{step.status}</p>
              {discussion && <p className="text-muted">{OBJECTIVES[discussion.objective].label}</p>}
              <p className="text-muted">{record}</p>
              <Link href={step.href} className={`${buttonClass("secondary")} mt-2`}>
                {step.label}
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
