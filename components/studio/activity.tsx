"use client";

import { useId } from "react";
import { AgentMark } from "@/components/agent-mark";
import { useText } from "@/components/language";
import type { Activity, StepStatus } from "@/lib/domain/activity";
import { AGENTS } from "@/lib/domain/agents";
import type { Language } from "@/lib/domain/types";
import { agentNames, type Messages } from "@/lib/i18n";

type Call = Activity["calls"][number];

const TONE: Record<StepStatus, string> = {
  waiting: "text-muted",
  working: "text-accent",
  done: "text-provenance",
  failed: "text-danger",
};

function describe(call: Call, text: Messages["activity"]) {
  const name = AGENTS[call.agent].name;
  switch (call.tool) {
    case "web_search":
      return call.round > 1 ? text.searchAgain(name) : text.search(name);
    case "read_image":
      return text.readImage(name);
    case "price_calculator":
      return text.calculate(name, call.comparables ?? 0);
    case "propose_listing":
      return text.propose(name);
    default:
      return text.otherTool(name);
  }
}

/** The Orchestrator's plan, and what each agent is doing about it. */
export function AgentActivity({ activity, spokenIn }: { activity: Activity; spokenIn: Language }) {
  const { t, language } = useText();
  const text = t.activity;
  const titleId = useId();
  if (activity.steps.length === 0) return null;

  return (
    <section aria-labelledby={titleId} className="mb-10 border border-line bg-surface p-4 sm:p-5">
      <h2 id={titleId} className="font-medium">
        {text.title}
      </h2>
      <ol aria-live="polite" className="mt-3 divide-y divide-line">
        {activity.steps.map((step) => {
          const after = activity.steps.filter(({ id }) => step.depends_on.includes(id));
          return (
            <li key={step.id} className="py-3 text-sm last:pb-0">
              <div className="flex items-start gap-3">
                <AgentMark agent={step.agent} small />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap justify-between gap-x-4">
                    <span className="font-medium">{AGENTS[step.agent].name}</span>
                    <span className={`font-medium ${TONE[step.status]}`}>{text.status[step.status]}</span>
                  </p>
                  <p lang={spokenIn} className="break-words">
                    {step.task}
                  </p>
                  {step.status === "waiting" && after.length > 0 && (
                    <p className="text-muted">
                      {text.after(agentNames(after.map(({ agent }) => agent), language))}
                    </p>
                  )}
                  <ul>
                    {activity.calls
                      .filter((call) => call.step_id === step.id)
                      .map((call) => (
                        <ToolLine key={call.call_id} call={call} live={activity.live} spokenIn={spokenIn} />
                      ))}
                  </ul>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function ToolLine({ call, live, spokenIn }: { call: Call; live: boolean; spokenIn: Language }) {
  const text = useText().t.activity;
  const { result } = call;
  const failed = result ? result.status === "error" : !live;
  return (
    <li className="rise mt-2 border-l-2 border-line pl-3">
      <p className="break-words">
        {describe(call, text)}
        {call.query && <q className="italic">{call.query}</q>}
      </p>
      <p className={`break-words ${failed ? "text-danger" : "text-muted"}`}>
        {result ? (
          <>
            {result.summary ? <span lang={spokenIn}>{result.summary}</span> : failed && text.failed}
            {result.cached && ` ${text.cached}`}
          </>
        ) : live ? (
          text.pending
        ) : (
          text.stopped
        )}
      </p>
    </li>
  );
}
