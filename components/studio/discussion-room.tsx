"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type FormEvent } from "react";
import { AgentMark, authorName } from "@/components/agent-mark";
import { Limitation } from "@/components/limitation";
import { PlaybackControls, usePlayback } from "@/components/playback";
import { RoomScene } from "@/components/room-scene";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { AGENTS, AGENT_IDS, OBJECTIVES } from "@/lib/domain/agents";
import { readRoom } from "@/lib/domain/room";
import type { AgentId, AgentMessage, Artwork, Discussion } from "@/lib/domain/types";
import { DISCUSSION_STATUS, artworkTitle, formatTime } from "@/lib/format";
import { ArtworkImage, ArtworkOnEasel, WallLabel } from "./artwork";
import { LoadState } from "./load-state";
import { MarketNotes } from "./market-notes";
import { useAction, useLoad, useStudio } from "./provider";

export function DiscussionRoom({ id }: { id: string }) {
  const { studio } = useStudio();
  const uid = useId();
  const [runError, setRunError] = useState<string | null>(null);
  const { data, error, retry } = useLoad(`room:${id}`, async () => {
    const discussion = await studio.store.get("discussions", id);
    if (!discussion) throw new Error("It does not exist, or it belongs to another account.");
    const [artwork, messages, report] = await Promise.all([
      studio.store.get("artworks", discussion.artwork_id),
      studio.store.list("agent_messages", { discussion_id: id }),
      studio.latestReport(id),
    ]);
    if (!artwork) throw new Error("Its artwork is missing.");
    return { discussion, artwork, messages, report };
  });

  const start = useEffectEvent(() => {
    studio.run(id).catch((cause: Error) => setRunError(cause.message));
  });
  const status = data?.discussion.status;
  useEffect(() => {
    if (status === "queued") start();
  }, [status]);

  if (!data) return <LoadState what="the discussion" error={error} retry={retry} />;
  const { discussion, artwork, messages, report } = data;
  const running = studio.isRunning(id);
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
        <section aria-labelledby={`${uid}-said`} className="min-w-0">
          <h2 id={`${uid}-said`} className="text-2xl font-medium tracking-tight">
            What was said
          </h2>
          <Timeline messages={messages} />

          {(discussion.status === "failed" || interrupted) && (
            <div className="mt-8 space-y-4">
              <Notice tone={interrupted ? "neutral" : "error"}>
                {interrupted
                  ? "This run was started somewhere else, or its tab was closed. Replies so far are saved. Continue only if no other tab is running it."
                  : `The agents stopped before finishing. Replies so far are saved. ${runError ?? ""}`}
              </Notice>
              <button
                type="button"
                onClick={() => {
                  setRunError(null);
                  studio.requeue(id).catch((cause: Error) => setRunError(cause.message));
                }}
                className={buttonClass()}
              >
                Continue the discussion
              </button>
            </div>
          )}
        </section>

        <div className="min-w-0 space-y-10">
          {(discussion.status === "awaiting_artist" || discussion.status === "reported") && (
            <YourTurn discussion={discussion} reportVersion={report?.version} />
          )}
          <aside aria-label="The artwork" className="space-y-5 border-ink not-first:border-t not-first:pt-6">
            <div className="flex justify-center bg-sunk p-5">
              <ArtworkImage artwork={artwork} className="max-h-72 max-w-full" />
            </div>
            <WallLabel artwork={artwork} />
            <dl className="space-y-3 border-t border-line pt-4 text-sm">
              <div>
                <dt className="text-muted">Your intention</dt>
                <dd className="mt-0.5 break-words whitespace-pre-line">{discussion.intention}</dd>
              </div>
              <div>
                <dt className="text-muted">Desired outcome</dt>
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
    if (running && speaking === agent) return "Working";
    if (!agents.includes(agent)) return agents.length ? "Not called" : "";
    return answered.has(agent) ? "Answered" : "Next";
  }
  function now() {
    if (replaying) return `${authorName(spoken[playback.shown].author, user.name)} is speaking`;
    if (status === "running" && !running) return "Paused";
    if (running && speaking) return `${AGENTS[speaking].name} is working`;
    return DISCUSSION_STATUS[status];
  }

  return (
    <section aria-label="The room">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3 pb-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-5">
            <h1 className="text-2xl font-medium tracking-tight break-words sm:text-3xl">
              {artworkTitle(artwork)}
            </h1>
            <p role="status" className="font-medium text-accent">
              {now()}
            </p>
          </div>
          <p className="mt-1 max-w-prose text-sm text-muted">
            {OBJECTIVES[objective].label}. {plan_reason ?? "The Orchestrator is choosing who to call."}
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

function Timeline({ messages }: { messages: AgentMessage[] }) {
  const { user } = useStudio();
  return (
    <ol role="log" aria-label="Discussion" className="mt-5 space-y-7">
      {messages.map((message) => {
        const { author } = message;
        const isAgent = author !== "artist" && author !== "orchestrator";
        const meta = (
          <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
            <span className="font-medium">{authorName(author, user.name)}</span>
            {isAgent && <span className="text-muted">{AGENTS[author].role}</span>}
            <time dateTime={message.created_at} className="ml-auto text-xs text-muted tabular-nums">
              {formatTime(message.created_at)}
            </time>
          </p>
        );
        const body = (
          <p className="mt-1 leading-relaxed break-words whitespace-pre-line">{message.body}</p>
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
            Say something to the room
          </label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={2000}
            placeholder="Tell them what you meant"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className={`${inputClass} mt-3`}
          />
        </div>
        <fieldset>
          <legend className="text-sm text-muted">
            Who should answer? Leave this empty and the Orchestrator decides.
          </legend>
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
        {sending.error && <Notice tone="error">Your note was not sent. {sending.error}</Notice>}
        <button type="submit" disabled={busy || !body.trim()} className={buttonClass()}>
          {sending.pending ? "Sending" : "Say it"}
        </button>
        <p className="text-sm text-muted">They stop, look at the work again, and answer you.</p>
      </form>

      <div className="space-y-4 border-t border-line pt-6">
        {writing.error && <Notice tone="error">The report was not created. {writing.error}</Notice>}
        {discussion.status === "reported" ? (
          <Link href={reportHref} className={buttonClass()}>
            Read report version {reportVersion}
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
              ? "Writing the report"
              : reportVersion
                ? `Create report version ${reportVersion + 1}`
                : "Create the report"}
          </button>
        )}
        <Limitation ids={["critique", "market"]} />
      </div>
    </div>
  );
}
