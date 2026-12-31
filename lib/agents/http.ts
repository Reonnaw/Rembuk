import { AppError } from "@/lib/errors";
import { isAgentId } from "@/lib/domain/agents";
import { parseProposal } from "@/lib/domain/listing";
import { parseMarketNotes } from "@/lib/domain/market";
import type { PlanStep } from "@/lib/domain/activity";
import { serviceError, type Send } from "./service";
import type { AgentApi, DiscussionEvent } from "./types";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const count = (value: unknown) => (Number.isInteger(value) ? (value as number) : null);

function parseSteps(raw: unknown): PlanStep[] {
  return (Array.isArray(raw) ? raw : []).flatMap((step) =>
    text(step?.id) && isAgentId(step.agent)
      ? [
          {
            id: step.id,
            agent: step.agent,
            task: text(step.task),
            depends_on: Array.isArray(step.depends_on) ? step.depends_on.map(String) : [],
          },
        ]
      : [],
  );
}

/** Reads one NDJSON line. Unknown event types are skipped so the backend can add new ones. */
export function parseEvent(line: string): DiscussionEvent | null {
  const raw = JSON.parse(line);
  switch (raw?.type) {
    case "plan":
      return {
        type: "plan",
        agents: Array.isArray(raw.agents) ? raw.agents.filter(isAgentId) : [],
        reason: typeof raw.reason === "string" ? raw.reason : "",
        steps: parseSteps(raw.steps),
      };
    case "agent_started":
      return isAgentId(raw.agent) ? { type: "agent_started", agent: raw.agent } : null;
    case "message":
      if (typeof raw.body !== "string" || !raw.body.trim()) return null;
      if (raw.author !== "orchestrator" && !isAgentId(raw.author)) return null;
      return {
        type: "message",
        author: raw.author,
        body: raw.body,
        market_notes: parseMarketNotes(raw.market_notes),
      };
    case "tool_call":
      if (!text(raw.call_id) || !isAgentId(raw.agent)) return null;
      return {
        type: "tool_call",
        call_id: raw.call_id,
        step_id: text(raw.step_id) || raw.agent,
        agent: raw.agent,
        tool: text(raw.tool),
        query: text(raw.input?.query) || null,
        round: count(raw.input?.round) ?? 1,
        comparables: count(raw.input?.comparables),
      };
    case "tool_result":
      if (!text(raw.call_id)) return null;
      return {
        type: "tool_result",
        call_id: raw.call_id,
        status: raw.status === "ok" || raw.status === "empty" ? raw.status : "error",
        summary: text(raw.summary),
        cached: raw.cached === true,
      };
    case "action_proposed": {
      const proposal = parseProposal(raw.proposal);
      return proposal && { type: "action_proposed", proposal };
    }
    case "error":
      throw serviceError(raw) ?? new AppError((t) => t.agentFailed);
    case "done":
      return { type: "done" };
    default:
      return null;
  }
}

async function* lines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += done ? decoder.decode() : decoder.decode(value, { stream: true });
      const parts = rest.split("\n");
      rest = done ? "" : parts.pop()!;
      yield* parts.filter((part) => part.trim());
      if (done) return;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/** Client for the FastAPI service. The contract is described in docs/api-contract.md. */
export function createHttpAgentApi(send: Send): AgentApi {
  return {
    async *runDiscussion(input) {
      const path = `/v1/discussions/${input.discussion.id}/runs`;
      const { body } = await send(path, { body: input, accept: "application/x-ndjson" });
      if (body) {
        for await (const line of lines(body)) {
          const event = parseEvent(line);
          if (event) yield event;
          if (event?.type === "done") return;
        }
      }
      throw new AppError((t) => t.agentClosed);
    },
    async createReport(input) {
      const path = `/v1/discussions/${input.discussion.id}/reports`;
      return (await send(path, { body: input })).json();
    },
  };
}
