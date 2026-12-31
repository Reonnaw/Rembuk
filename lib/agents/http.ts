import { AppError } from "@/lib/errors";
import { isAgentId } from "@/lib/domain/agents";
import { parseMarketNotes } from "@/lib/domain/market";
import type { AgentApi, DiscussionEvent, DiscussionInput } from "./types";

/** The service writes `detail` for the artist, in the language of the discussion. */
const failure = (detail: unknown) =>
  typeof detail === "string" && detail.trim() ? new AppError(() => detail) : null;

/** Reads one NDJSON line. Unknown event types are skipped so the backend can add new ones. */
export function parseEvent(line: string): DiscussionEvent | null {
  const raw = JSON.parse(line);
  switch (raw?.type) {
    case "plan":
      return {
        type: "plan",
        agents: Array.isArray(raw.agents) ? raw.agents.filter(isAgentId) : [],
        reason: typeof raw.reason === "string" ? raw.reason : "",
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
    case "error":
      throw failure(raw.detail) ?? new AppError((t) => t.agentFailed);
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
export function createHttpAgentApi(
  baseUrl: string,
  accessToken: () => Promise<string | null>,
): AgentApi {
  async function post(path: string, input: DiscussionInput, accept: string) {
    const token = await accessToken();
    const response = await fetch(baseUrl + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: accept,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(input),
    }).catch(() => {
      throw new AppError((t) => t.agentUnreachable);
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      throw failure(body?.detail) ?? new AppError((t) => t.agentStatus(response.status));
    }
    return response;
  }

  return {
    async *runDiscussion(input) {
      const path = `/v1/discussions/${input.discussion.id}/runs`;
      const { body } = await post(path, input, "application/x-ndjson");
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
      return (await post(path, input, "application/json")).json();
    },
  };
}
