"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useId, useState, type FormEvent } from "react";
import { AgentMark, authorName } from "@/components/agent-mark";
import { Limitation } from "@/components/limitation";
import { Notice, buttonClass, inputClass } from "@/components/ui";
import { AGENTS, AGENT_IDS, OBJECTIVES } from "@/lib/domain/agents";
import type { AgentId, AgentMessage, Discussion } from "@/lib/domain/types";
import { DISCUSSION_STATUS, formatTime } from "@/lib/format";
import { ArtworkImage, WallLabel } from "./artwork";
import { LoadState } from "./load-state";
import { MarketNotes } from "./market-notes";
import { useAction, useLoad, useStudio } from "./provider";

export function DiscussionRoom({ id }: { id: string }) {
  const { studio } = useStudio();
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
    <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
      <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
        <div className="flex justify-center bg-sunk p-5 sm:p-8">
          <ArtworkImage artwork={artwork} className="max-h-[40vh] max-w-full lg:max-h-[46vh]" />
        </div>
        <WallLabel artwork={artwork} as="h1" />
        <dl className="space-y-3 border-t border-line pt-4 text-sm">
          <div>
            <dt className="text-muted">Your intention</dt>
            <dd className="mt-0.5 break-words whitespace-pre-line">{discussion.intention}</dd>
          </div>
          <div>
            <dt className="text-muted">Desired outcome</dt>
            <dd className="mt-0.5 break-words whitespace-pre-line">{discussion.desired_outcome}</dd>
          </div>
        </dl>
      </aside>

      <div className="min-w-0">
        <OrchestratorStatus
          discussion={discussion}
          speaking={studio.speaking(id)}
          interrupted={interrupted}
          answered={new Set(messages.map((message) => message.author as AgentId))}
        />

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

        {(discussion.status === "awaiting_artist" || discussion.status === "reported") && (
          <YourTurn discussion={discussion} reportVersion={report?.version} />
        )}
      </div>
    </div>
  );
}

function OrchestratorStatus({
  discussion,
  speaking,
  interrupted,
  answered,
}: {
  discussion: Discussion;
  speaking: AgentId | null;
  interrupted: boolean;
  answered: Set<AgentId>;
}) {
  const state = (agent: AgentId) => {
    if (speaking === agent) return "Working";
    if (!discussion.agents.includes(agent)) return discussion.agents.length ? "Not called" : "";
    return answered.has(agent) ? "Answered" : "Next";
  };
  return (
    <section aria-label="Orchestrator" className="border border-line bg-surface">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 px-5 pt-4">
        <h2 className="font-medium">Orchestrator</h2>
        <p role="status" className="text-sm font-medium text-accent">
          {interrupted
            ? "Paused"
            : speaking
              ? `${AGENTS[speaking].name} is working`
              : DISCUSSION_STATUS[discussion.status]}
        </p>
      </div>
      <p className="px-5 pt-1 pb-4 text-sm text-muted">
        {OBJECTIVES[discussion.objective].label}. {discussion.plan_reason ?? "Choosing who to call."}
      </p>
      <ul className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-4">
        {AGENT_IDS.map((agent) => (
          <li key={agent} className="flex items-center gap-3 bg-surface px-4 py-3 text-sm">
            <AgentMark agent={agent} />
            <span>
              <span className="block font-medium">{AGENTS[agent].name}</span>
              <span className="block text-muted">{state(agent)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Timeline({ messages }: { messages: AgentMessage[] }) {
  const { user } = useStudio();
  return (
    <ol role="log" aria-label="Discussion" className="mt-8 space-y-8">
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
            <li key={message.id} className="border-t border-line pt-4 text-muted">
              {meta}
              {body}
            </li>
          );
        }
        if (author === "artist") {
          return (
            <li key={message.id} className="ml-8 border border-ink bg-surface p-4 sm:ml-16">
              {meta}
              {body}
            </li>
          );
        }
        return (
          <li key={message.id} className="grid grid-cols-[auto_1fr] gap-4">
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
    <div className="mt-10 space-y-8 border-t border-ink pt-6">
      <form onSubmit={send} className="space-y-4">
        <div>
          <label htmlFor={noteId} className="block font-medium">
            Correct them, add context, or ask something
          </label>
          <textarea
            id={noteId}
            rows={3}
            maxLength={2000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            className={`${inputClass} mt-2`}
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
                {AGENTS[agent].name}
              </label>
            ))}
          </div>
        </fieldset>
        {sending.error && <Notice tone="error">Your note was not sent. {sending.error}</Notice>}
        <button
          type="submit"
          disabled={busy || !body.trim()}
          className={buttonClass("secondary")}
        >
          {sending.pending ? "Sending" : "Send to the room"}
        </button>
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
            className={buttonClass()}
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
