"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type FormEvent } from "react";
import { AgentMark, authorName } from "@/components/agent-mark";
import { useText } from "@/components/language";
import { Limitation } from "@/components/limitation";
import { PlaybackControls, usePlayback } from "@/components/playback";
import { RoomScene } from "@/components/room-scene";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { AGENTS, AGENT_IDS } from "@/lib/domain/agents";
import { readRoom } from "@/lib/domain/room";
import type { AgentId, AgentMessage, Artwork, Discussion, Language } from "@/lib/domain/types";
import { ServiceError } from "@/lib/agents/service";
import { AppError, errorText } from "@/lib/errors";
import { artworkTitle, formatTime } from "@/lib/format";
import { languageOf } from "@/lib/i18n";
import { AgentActivity } from "./activity";
import { ArtworkImage, ArtworkOnEasel, WallLabel } from "./artwork";
import { ListingCard } from "./listing-card";
import { LoadState } from "./load-state";
import { MarketNotes } from "./market-notes";
import { useAction, useLoad, useServerState, useStudio } from "./provider";

export function DiscussionRoom({ id }: { id: string }) {
  const { studio } = useStudio();
  const { t } = useText();
  const text = t.room;
  const uid = useId();
  const [runError, setRunError] = useState<{ cause: unknown } | null>(null);
  const { data, error, retry } = useLoad(`room:${id}`, async () => {
    const discussion = await studio.store.get("discussions", id);
    if (!discussion) throw new AppError((e) => e.notYours);
    const [artwork, messages, report] = await Promise.all([
      studio.store.get("artworks", discussion.artwork_id),
      studio.store.list("agent_messages", { discussion_id: id }),
      studio.latestReport(id),
    ]);
    if (!artwork) throw new AppError((e) => e.artworkMissing);
    return { discussion, artwork, messages, report };
  });

  const start = useEffectEvent(() => {
    studio.run(id).catch((cause: unknown) => setRunError({ cause }));
  });
  const status = data?.discussion.status;
  // Asks again when the artist retries after the server could not be reached.
  const reachable = useServerState() !== "unavailable";
  useEffect(() => {
    if (status === "queued" && reachable) start();
  }, [status, reachable]);

  if (!data) return <LoadState what="discussion" error={error} retry={retry} />;
  const { discussion, artwork, messages, report } = data;
  const running = studio.isRunning(id);
  const activity = studio.activity(id);
  const interrupted = discussion.status === "running" && !running;

  return (
    <>
      <Room
        discussion={discussion}
        artwork={artwork}
        messages={messages}
        speaking={studio.speaking(id)}
        running={running}
      />

      <div className="mt-10 grid gap-x-16 gap-y-12 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
        <div className="min-w-0">
          {activity && <AgentActivity activity={activity} spokenIn={languageOf(discussion)} />}
          <section aria-labelledby={`${uid}-said`}>
            <h2 id={`${uid}-said`} className="text-2xl font-medium tracking-tight">
              {text.said}
            </h2>
            <Timeline messages={messages} spokenIn={languageOf(discussion)} />

            {(discussion.status === "failed" || interrupted) && (
              <div className="mt-8 space-y-4">
                <Notice tone={interrupted ? "neutral" : "error"}>
                  {interrupted
                    ? text.interrupted
                    : `${text.stopped} ${runError ? errorText(runError.cause, t) : ""}`}
                  {runError?.cause instanceof ServiceError &&
                    runError.cause.retryAfter &&
                    ` ${text.retryAfter(runError.cause.retryAfter)}`}
                </Notice>
                <button
                  type="button"
                  onClick={() => {
                    setRunError(null);
                    studio.requeue(id).catch((cause: unknown) => setRunError({ cause }));
                  }}
                  className={buttonClass()}
                >
                  {text.resume}
                </button>
              </div>
            )}
          </section>
          <ListingCard discussion={discussion} artwork={artwork} running={running} />
        </div>

        <div className="min-w-0 space-y-10">
          {(discussion.status === "awaiting_artist" || discussion.status === "reported") && (
            <YourTurn discussion={discussion} reportVersion={report?.version} />
          )}
          <aside aria-label={text.artwork} className="space-y-5 border-ink not-first:border-t not-first:pt-6">
            <div className="flex justify-center bg-sunk p-5">
              <ArtworkImage artwork={artwork} className="max-h-72 max-w-full" />
            </div>
            <WallLabel artwork={artwork} />
            <dl className="space-y-3 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-muted">{text.intention}</dt>
                <dd className="mt-0.5 break-words whitespace-pre-line">{discussion.intention}</dd>
              </div>
              <div>
                <dt className="text-muted">{text.outcome}</dt>
                <dd className="mt-0.5 break-words whitespace-pre-line">
                  {discussion.desired_outcome}
                </dd>
              </div>
            </dl>
          </aside>
        </div>
      </div>
    </>
  );
}

function Room({
  discussion,
  artwork,
  messages,
  speaking,
  running,
}: {
  discussion: Discussion;
  artwork: Artwork;
  messages: AgentMessage[];
  speaking: AgentId | null;
  running: boolean;
}) {
  const { user } = useStudio();
  const { t } = useText();
  const text = t.room;
  const spoken = messages.filter(({ author }) => author !== "orchestrator");
  const playback = usePlayback(spoken.map(({ body }) => body));
  const { status, agents, objective, plan_reason } = discussion;
  const replaying = !running && playback.shown < spoken.length - 1;
  const room = readRoom(
    agents,
    replaying ? spoken.slice(0, playback.shown + 1) : spoken,
    running ? speaking : null,
  );
  const answered = new Set(messages.map(({ author }) => author));

  function caption(agent: AgentId) {
    if (running && speaking === agent) return text.captionWorking;
    if (!agents.includes(agent)) return agents.length ? text.captionNotCalled : "";
    return answered.has(agent) ? text.captionAnswered : text.captionNext;
  }
  function now() {
    if (replaying) return text.speaking(authorName(spoken[playback.shown].author, user.name));
    if (status === "running" && !running) return text.paused;
    if (running && speaking) return text.working(AGENTS[speaking].name);
    return t.status[status];
  }

  return (
    <section aria-label={text.label}>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-5">
            <h1 className="text-2xl font-medium tracking-tight break-words sm:text-3xl">
              {artworkTitle(artwork, t)}
            </h1>
            <p role="status" className="font-medium text-accent">
              {now()}
            </p>
          </div>
          <p className="mt-1 max-w-prose text-sm text-muted">
            {t.objectives[objective].label}.{" "}
            {plan_reason ? <span lang={languageOf(discussion)}>{plan_reason}</span> : text.planning}
          </p>
        </div>
        {!running && spoken.length > 1 && <PlaybackControls {...playback} />}
      </div>
      <div className="-mx-5 sm:mx-0">
        <RoomScene room={room} artist={user.name} caption={caption}>
          <ArtworkOnEasel artwork={artwork} />
        </RoomScene>
      </div>
    </section>
  );
}

function Timeline({ messages, spokenIn }: { messages: AgentMessage[]; spokenIn: Language }) {
  const { user } = useStudio();
  const { t, language } = useText();
  return (
    <ol role="log" aria-label={t.room.log} className="mt-5 space-y-7">
      {messages.map((message) => {
        const { author } = message;
        const isAgent = author !== "artist" && author !== "orchestrator";
        const meta = (
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-medium">{authorName(author, user.name)}</span>
            {isAgent && <span className="text-muted">{t.agents[author].role}</span>}
            <time dateTime={message.created_at} className="ml-auto text-xs text-muted tabular-nums">
              {formatTime(message.created_at, language)}
            </time>
          </p>
        );
        const body = (
          <p
            lang={author === "artist" ? undefined : spokenIn}
            className="mt-1 leading-relaxed break-words whitespace-pre-line"
          >
            {message.body}
          </p>
        );

        if (author === "orchestrator") {
          return (
            <li key={message.id} className="rise border-t border-line pt-4 text-muted">
              {meta}
              {body}
            </li>
          );
        }
        if (author === "artist") {
          return (
            <li key={message.id} className="rise ml-8 border border-ink bg-surface p-4 sm:ml-16">
              {meta}
              {body}
            </li>
          );
        }
        return (
          <li key={message.id} className="rise grid grid-cols-[auto_1fr] gap-4">
            <AgentMark agent={author} />
            <div className="min-w-0">
              {meta}
              {body}
              {message.market_notes.length > 0 && <MarketNotes notes={message.market_notes} />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function YourTurn({
  discussion,
  reportVersion,
}: {
  discussion: Discussion;
  reportVersion?: number;
}) {
  const router = useRouter();
  const { studio } = useStudio();
  const text = useText().t.room;
  const sending = useAction();
  const writing = useAction();
  const noteId = useId();
  const [body, setBody] = useState("");
  const [asked, setAsked] = useState<AgentId[]>([]);
  const busy = sending.pending || writing.pending;
  const reportHref = `/studio/discussions/${discussion.id}/report`;

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    if (await sending.run(() => studio.say(discussion.id, body, asked))) {
      setBody("");
      setAsked([]);
    }
  }

  return (
    <div className="space-y-8">
      <form onSubmit={send} className="space-y-4">
        <div>
          <label htmlFor={noteId} className="block text-2xl font-medium tracking-tight">
            {text.say}
          </label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={2000}
            placeholder={text.placeholder}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className={`${inputClass} mt-3`}
          />
        </div>
        <fieldset>
          <legend className="text-sm text-muted">{text.who}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {AGENT_IDS.map((agent) => (
              <label
                key={agent}
                className="flex min-h-11 items-center gap-2 border border-control px-3 text-sm has-checked:border-accent has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
              >
                <input
                  type="checkbox"
                  checked={asked.includes(agent)}
                  onChange={(event) =>
                    setAsked((old) =>
                      event.target.checked ? [...old, agent] : old.filter((id) => id !== agent),
                    )
                  }
                  className="size-4 accent-surface"
                />
                <AgentMark agent={agent} small />
                {AGENTS[agent].name}
              </label>
            ))}
          </div>
        </fieldset>
        {sending.error && <Notice tone="error">{text.notSent} {sending.error}</Notice>}
        <button type="submit" disabled={busy || !body.trim()} className={buttonClass()}>
          {sending.pending ? text.sending : text.send}
        </button>
        <p className="text-sm text-muted">{text.after}</p>
      </form>

      <div className="space-y-4 border-t border-line pt-6">
        {writing.error && <Notice tone="error">{text.reportFailed} {writing.error}</Notice>}
        {discussion.status === "reported" ? (
          <Link href={reportHref} className={buttonClass()}>
            {text.readReport(reportVersion ?? 1)}
          </Link>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              writing.run(async () => {
                await studio.createReport(discussion.id);
                router.push(reportHref);
              })
            }
            className={buttonClass("secondary")}
          >
            {writing.pending
              ? text.writing
              : reportVersion
                ? text.createVersion(reportVersion + 1)
                : text.create}
          </button>
        )}
        <Limitation ids={["critique", "market"]} />
      </div>
    </div>
  );
}
