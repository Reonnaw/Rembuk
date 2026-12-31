"use client";

import Link from "next/link";
import { useId } from "react";
import { AgentMark } from "@/components/agent-mark";
import { Greeting } from "@/components/greeting";
import { useText } from "@/components/language";
import { buttonClass } from "@/components/ui";
import { OBJECTIVES } from "@/lib/domain/agents";
import type { Artwork, Discussion, Objective, Report } from "@/lib/domain/types";
import type { Messages } from "@/lib/i18n";
import { ArtworkImage, WallLabel } from "./artwork";
import { LoadState } from "./load-state";
import { useLoad, useStudio } from "./provider";

function nextStep(t: Messages, artwork: Artwork, discussion?: Discussion, report?: Report) {
  const text = t.catalogue;
  if (!discussion) {
    return {
      status: text.noDiscussion,
      href: `/studio/new?artwork=${artwork.id}`,
      label: text.start,
    };
  }
  const room = `/studio/discussions/${discussion.id}`;
  if (discussion.status !== "reported" || !report) {
    return { status: t.status[discussion.status], href: room, label: text.open };
  }
  const open = report.recommendations.filter((rec) => rec.status === "pending").length;
  return {
    status: open ? text.decisionsOpen(open, report.recommendations.length) : text.decisionsDone,
    href: `${room}/report`,
    label: open ? text.review : text.read,
  };
}

export function Catalogue() {
  const { studio } = useStudio();
  const { store } = studio;
  const { t } = useText();
  const text = t.catalogue;
  const titleId = useId();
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
        report: reports.findLast((r) => r.discussion_id === discussion?.id),
        record: certificates.some((c) => c.artwork_id === artwork.id)
          ? ("certificate" as const)
          : hashes.some((h) => h.artwork_id === artwork.id)
            ? ("fingerprint" as const)
            : ("noFingerprint" as const),
      };
    });
  });

  if (!data) return <LoadState what="artworks" error={error} retry={retry} />;

  return (
    <>
      <div className="grid items-end gap-x-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
        <div className="pb-8 lg:pb-12">
          <h1 className="text-4xl font-medium tracking-tight text-balance sm:text-5xl">
            {text.title}
          </h1>
          <p className="mt-4 max-w-md text-lg leading-relaxed text-muted">
            {text.intro}
          </p>
        </div>
        <Greeting />
      </div>

      <ul className="border-t-[1.5px] border-ink lg:-mt-[1.5px]">
        {(Object.keys(OBJECTIVES) as Objective[]).map((id) => {
          const { label, summary } = t.objectives[id];
          const { agents } = OBJECTIVES[id];
          return (
            <li key={id} className="border-b border-line">
              <Link
                href={`/studio/new?objective=${id}`}
                className="group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-1 py-4 transition-colors hover:bg-surface sm:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_10.5rem]"
              >
                <span className="text-lg font-medium decoration-control underline-offset-4 group-hover:underline sm:text-xl">
                  {label}
                </span>
                <span className="text-muted max-sm:col-start-1">{summary}</span>
                <span className="flex flex-wrap gap-1 max-sm:col-start-2 max-sm:row-span-2 max-sm:row-start-1 max-sm:max-w-19">
                  {agents.map((agent) => (
                    <AgentMark key={agent} agent={agent} />
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <section aria-labelledby={titleId} className="mt-14">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-6">
          <div>
            <h2 id={titleId} className="text-2xl font-medium tracking-tight">
              {t.studio.artworks}
            </h2>
            {data.length === 0 && (
              <p className="mt-2 text-muted">{text.empty}</p>
            )}
          </div>
          <Link href="/studio/new" className={buttonClass()}>
            {text.add}
          </Link>
        </div>
        {data.length > 0 && (
          <ul className="border-t border-ink">
            {data.map(({ artwork, discussion, report, record }) => {
              const step = nextStep(t, artwork, discussion, report);
              return (
                <li
                  key={artwork.id}
                  className="rise grid grid-cols-[7rem_1fr] gap-x-5 gap-y-4 border-b border-line py-6 sm:grid-cols-[11rem_1fr_16rem] sm:gap-x-8"
                >
                  <Link
                    href={`/studio/artworks/${artwork.id}`}
                    className="group flex aspect-square items-center justify-center bg-sunk p-3"
                  >
                    <ArtworkImage
                      artwork={artwork}
                      className="max-h-full max-w-full transition duration-300 group-hover:scale-105"
                    />
                  </Link>
                  <div className="min-w-0">
                    <WallLabel artwork={artwork} as="h2" />
                    <Link href={`/studio/artworks/${artwork.id}`} className={`${buttonClass("quiet")} mt-1`}>
                      {text.record}
                    </Link>
                  </div>
                  <div className="col-span-2 flex flex-col items-start gap-1 text-sm sm:col-span-1">
                    <p className="font-medium tabular-nums">{step.status}</p>
                    {discussion && <p className="text-muted">{t.objectives[discussion.objective].label}</p>}
                    <p className="text-muted">{text[record]}</p>
                    <Link href={step.href} className={`${buttonClass("secondary")} mt-2`}>
                      {step.label}
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
