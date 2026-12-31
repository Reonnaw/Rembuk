"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AgentMark } from "@/components/agent-mark";
import { useText } from "@/components/language";
import { buttonClass, inputClass } from "@/components/ui";
import { AGENTS } from "@/lib/domain/agents";
import type { Language, Recommendation, Report } from "@/lib/domain/types";
import type { Decision } from "@/lib/domain/workflow";
import { useAction, useStudio } from "./provider";

export function RecommendationCard({
  rec,
  report,
  writtenIn,
  open,
}: {
  rec: Recommendation;
  report: Report;
  /** Language of the agent's wording. */
  writtenIn: Language;
  /** False on earlier versions, whose decisions are closed. */
  open: boolean;
}) {
  const router = useRouter();
  const { studio } = useStudio();
  const text = useText().t.recommendation;
  const { pending, error, run } = useAction();
  const [writing, setWriting] = useState<"edit" | "rediscuss" | null>(null);
  const agent = AGENTS[rec.agent].name;
  const subject = text.subject(agent, rec.text.slice(0, 60));

  const save = (decision: Decision) => run(() => studio.decide(report, rec.id, decision));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = String(new FormData(event.currentTarget).get("text") ?? "");
    const saved =
      writing === "edit"
        ? await save({ status: "edited", text: body })
        : await run(() => studio.rediscuss(report, rec.id, body));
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
          {text.outcome[rec.status]}
        </span>
      </div>

      <p
        lang={rec.edited_text ? undefined : writtenIn}
        className={`mt-3 leading-relaxed break-words whitespace-pre-line ${
          rec.status === "rejected" ? "text-muted line-through" : ""
        }`}
      >
        {rec.edited_text ?? rec.text}
      </p>
      {rec.edited_text && (
        <details className="mt-2 text-sm text-muted">
          <summary className="min-h-11 content-center">{text.original(agent)}</summary>
          <p lang={writtenIn} className="break-words whitespace-pre-line">
            {rec.text}
          </p>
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
            {writing === "edit" ? text.yourVersion : text.question(agent)}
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
              {writing === "edit" ? text.save : text.send(agent)}
            </button>
            <button type="button" onClick={() => setWriting(null)} className={secondary}>
              {text.cancel}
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
            {text.accept}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setWriting("edit")}
            className={secondary}
          >
            {text.edit}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => save({ status: "rejected" })}
            className={secondary}
          >
            {text.reject}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => setWriting("rediscuss")}
            className={secondary}
          >
            {text.rediscuss}
          </button>
        </div>
      )}
      {open && !writing && ["accepted", "rejected", "edited"].includes(rec.status) && (
        <button
          type="button"
          disabled={pending}
          aria-label={text.changeOn(subject)}
          onClick={() => save({ status: "pending" })}
          className={`${buttonClass("quiet")} mt-2`}
        >
          {text.change}
        </button>
      )}
    </li>
  );
}
