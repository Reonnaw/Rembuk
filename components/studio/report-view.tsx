"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useText } from "@/components/language";
import { Limitation } from "@/components/limitation";
import { Notice, buttonClass } from "@/components/ui";
import { REPORT_SECTIONS } from "@/lib/domain/report";
import type { Artwork, Discussion, Language, Report, ReportSection } from "@/lib/domain/types";
import { AppError } from "@/lib/errors";
import { formatTime } from "@/lib/format";
import { agentNames, languageOf } from "@/lib/i18n";
import { WallLabel } from "./artwork";
import { LoadState } from "./load-state";
import { MarketNotes } from "./market-notes";
import { useLoad, useStudio } from "./provider";
import { RecommendationCard } from "./recommendation-card";

export function ReportView({ discussionId }: { discussionId: string }) {
  const { studio } = useStudio();
  const text = useText().t.report;
  const { data, error, retry } = useLoad(`report:${discussionId}`, async () => {
    const discussion = await studio.store.get("discussions", discussionId);
    if (!discussion) throw new AppError((e) => e.notYours);
    const [artwork, reports] = await Promise.all([
      studio.store.get("artworks", discussion.artwork_id),
      studio.store.list("reports", { discussion_id: discussionId }),
    ]);
    if (!artwork) throw new AppError((e) => e.artworkMissing);
    return { discussion, artwork, reports: reports.sort((a, b) => a.version - b.version) };
  });

  if (!data) return <LoadState what="report" error={error} retry={retry} />;
  if (data.reports.length === 0) {
    return (
      <div className="max-w-xl space-y-6 pt-[8vh]">
        <h1 className="text-3xl font-medium tracking-tight">{text.none}</h1>
        <p className="text-muted">{text.noneBody}</p>
        <Link href={`/studio/discussions/${discussionId}`} className={buttonClass()}>
          {text.toDiscussion}
        </Link>
      </div>
    );
  }
  return <ReportDocument {...data} />;
}

export function ReportDocument({
  discussion,
  artwork,
  reports,
}: {
  discussion: Discussion;
  artwork: Artwork;
  /** At least one, oldest version first. */
  reports: Report[];
}) {
  const { t, language } = useText();
  const text = t.report;
  const versionId = useId();
  const [chosen, setChosen] = useState<number | null>(null);
  const room = `/studio/discussions/${discussion.id}`;
  const latest = reports[reports.length - 1];
  const report = reports.find((r) => r.version === chosen) ?? latest;
  const open = report === latest;
  const decided = report.recommendations.filter((rec) => rec.status !== "pending").length;

  return (
    <article>
      <header className="grid gap-6 border-b border-ink pb-6 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <h1 className="text-3xl font-medium tracking-tight text-balance sm:text-4xl">
            {text.title}
          </h1>
          <p className="mt-2 text-sm text-muted tabular-nums">
            {t.objectives[discussion.objective].label}, {text.version(report.version)},{" "}
            {formatTime(report.created_at, language)}
          </p>
        </div>
        <WallLabel artwork={artwork} />
      </header>

      <div className="grid gap-10 pt-8 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
        <aside className="space-y-6 text-sm lg:sticky lg:top-6 lg:self-start">
          <nav aria-label={text.sections}>
            <ol>
              {REPORT_SECTIONS.map(({ key }, index) => (
                <li key={key} className="border-b border-line">
                  <a
                    href={`#${report.id}-${key}`}
                    className="flex min-h-11 items-center gap-3 hover:underline lg:min-h-9"
                  >
                    <span className="w-3 text-muted tabular-nums">{index + 1}</span>
                    {t.sections[key]}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <p role="status" className="font-medium tabular-nums">
            {text.decided(decided, report.recommendations.length)}
          </p>
          {reports.length > 1 && (
            <div>
              <label htmlFor={versionId} className="block text-muted">
                {text.versionLabel}
              </label>
              <select
                id={versionId}
                value={report.version}
                onChange={(event) => setChosen(Number(event.target.value))}
                className="mt-1 min-h-11 w-full border border-control bg-surface px-2"
              >
                {reports.map(({ version }) => (
                  <option key={version} value={version}>
                    {text.versionOption(version, version === latest.version)}
                  </option>
                ))}
              </select>
            </div>
          )}
          <Link href={room} className={buttonClass("quiet")}>
            {text.back}
          </Link>
        </aside>

        <div className="min-w-0 space-y-12">
          {!open && (
            <Notice>{text.earlier(latest.version)}</Notice>
          )}
          {open && discussion.status !== "reported" && (
            <Notice>
              {text.wentOn}{" "}
              <Link href={room} className="underline underline-offset-4">
                {text.returnToRoom}
              </Link>{" "}
              {text.toCreate(latest.version + 1)}
            </Notice>
          )}
          <Limitation ids={["critique", "approval"]} />
          {report.sections.map((section, index) => (
            <Section
              key={section.key}
              number={index + 1}
              section={section}
              report={report}
              writtenIn={languageOf(discussion)}
              open={open}
              room={room}
            />
          ))}
          <footer className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-ink pt-6">
            <Link href={`/studio/artworks/${artwork.id}`} className={buttonClass()}>
              {text.verify}
            </Link>
            <p className="text-sm text-muted">{text.verifyNote}</p>
          </footer>
        </div>
      </div>
    </article>
  );
}

function Section({
  number,
  section,
  report,
  writtenIn,
  open,
  room,
}: {
  number: number;
  section: ReportSection;
  report: Report;
  /** The report keeps the language of its discussion. */
  writtenIn: Language;
  open: boolean;
  room: string;
}) {
  const { t, language } = useText();
  const text = t.report;
  const { coveredBy } = REPORT_SECTIONS[number - 1];
  const recommendations = report.recommendations.filter((rec) => rec.section === section.key);
  const names = agentNames(coveredBy, language, "disjunction");
  const isMarket = section.key === "market_insights";
  const id = `${report.id}-${section.key}`;

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="reveal scroll-mt-6">
      <h2 id={`${id}-title`} className="flex gap-3 text-xl font-medium">
        <span className="text-muted tabular-nums">{number}</span>
        {t.sections[section.key]}
      </h2>
      <div className="mt-3 max-w-prose leading-relaxed">
        {section.body ? (
          <p lang={writtenIn} className="break-words whitespace-pre-line">
            {section.body}
          </p>
        ) : (
          <p className="text-muted">
            {text.notCovered}{" "}
            <Link href={room} className="underline underline-offset-4 hover:text-ink">
              {text.ask(names)}
            </Link>{" "}
            {text.toAdd}
          </p>
        )}
      </div>
      {section.lists.length > 0 && (
        <div lang={writtenIn} className="mt-5 grid gap-6 sm:grid-cols-2">
          {section.lists.map((list) => (
            <div key={list.title} className="border-t border-line pt-3">
              <h3 className="text-sm font-medium">{list.title}</h3>
              <ul className="mt-2 space-y-2 leading-relaxed">
                {list.items.map((item, index) => (
                  <li key={index} className="break-words whitespace-pre-line">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {isMarket && section.body && (
        <div className="space-y-4">
          <MarketNotes notes={section.market_notes} />
          <Limitation ids={["market"]} />
        </div>
      )}
      {recommendations.length > 0 && (
        <ul className="mt-6 space-y-4">
          {recommendations.map((rec) => (
            <RecommendationCard
              key={rec.id}
              rec={rec}
              report={report}
              writtenIn={writtenIn}
              open={open}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
