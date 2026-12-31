"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AgentMark } from "@/components/agent-mark";
import { buttonClass, inputClass } from "@/components/ui";
import { AGENTS } from "@/lib/domain/agents";
import type { Recommendation, RecommendationStatus, Report } from "@/lib/domain/types";
import type { Decision } from "@/lib/domain/workflow";
import { useAction, useStudio } from "./provider";

const OUTCOME: Record<RecommendationStatus, string> = {
  pending: "Waiting for your decision",
  accepted: "You accepted this",
  rejected: "You rejected this",
  edited: "You accepted this in your own words",
  rediscuss: "You sent this back to the discussion",
};

export function RecommendationCard({
  rec,
  report,
  open,
}: {
  rec: Recommendation;
  report: Report;
  /** False on earlier versions, whose decisions are closed. */
  open: boolean;
}) {
  const router = useRouter();
  const { studio } = useStudio();
  const { pending, error, run } = useAction();
  const [writing, setWriting] = useState<"edit" | "rediscuss" | null>(null);
  const agent = AGENTS[rec.agent].name;
  const subject = `${agent}'s recommendation: ${rec.text.slice(0, 60)}`;

  const save = (decision: Decision) => run(() => studio.decide(report, rec.id, decision));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("text") ?? "");
    const saved =
      writing === "edit"
        ? await save({ status: "edited", text })
        : await run(() => studio.rediscuss(report, rec.id, text));
    if (!saved) return;
    setWriting(null);
    if (writing === "rediscuss") router.push(`/studio/discussions/${report.discussion_id}`);
  }

  const secondary = buttonClass("secondary");
  return (
    <li className="border border-line bg-surface p-4 transition-colors hover:border-control sm:p-5">
      <div className="flex items-center gap-2 text-sm">
        <AgentMark agent={rec.agent} small />
        <span className="font-medium">{agent}</span>
        <span
          key={rec.status}
          className={`pop ml-auto text-right ${
            rec.status === "pending" ? "text-muted" : "font-medium text-accent"
          }`}
        >
          {OUTCOME[rec.status]}
        </span>
      </div>

      <p
        className={`mt-3 leading-relaxed break-words whitespace-pre-line ${
          rec.status === "rejected" ? "text-muted line-through" : ""
        }`}
      >
        {rec.edited_text ?? rec.text}
      </p>
      {rec.edited_text && (
        <details className="mt-2 text-sm text-muted">
          <summary className="min-h-11 content-center">{agent}&apos;s original wording</summary>
          <p className="break-words whitespace-pre-line">{rec.text}</p>
        </details>
      )}

      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      {open && writing && (
        <form onSubmit={submit} className="mt-4 space-y-3">
          <label htmlFor={`${rec.id}-text`} className="block text-sm font-medium">
            {writing === "edit" ? "Your version" : `What do you want to ask ${agent}?`}
          </label>
          <textarea
            key={writing}
            id={`${rec.id}-text`}
            name="text"
            rows={4}
            maxLength={2000}
            required
            autoFocus
            defaultValue={writing === "edit" ? rec.text : ""}
            className={inputClass}
          />
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={pending} className={buttonClass()}>
              {writing === "edit" ? "Save my version" : `Send to ${agent}`}
            </button>
            <button type="button" onClick={() => setWriting(null)} className={secondary}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {open && !writing && rec.status === "pending" && (
        <div role="group" aria-label={subject} className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => save({ status: "accepted" })}
            className={secondary}
          >
            Accept
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setWriting("edit")}
            className={secondary}
          >
            Edit
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => save({ status: "rejected" })}
            className={secondary}
          >
            Reject
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setWriting("rediscuss")}
            className={secondary}
          >
            Discuss again
          </button>
        </div>
      )}
      {open && !writing && ["accepted", "rejected", "edited"].includes(rec.status) && (
        <button
          type="button"
          disabled={pending}
          aria-label={`Change decision on ${subject}`}
          onClick={() => save({ status: "pending" })}
          className={`${buttonClass("quiet")} mt-2`}
        >
          Change decision
        </button>
      )}
    </li>
  );
}
