import type { PlanStep, ToolCall, ToolResult } from "@/lib/domain/activity";
import type { Proposal } from "@/lib/domain/listing";
import type { ReportDraft } from "@/lib/domain/report";
import type {
  AgentId,
  AgentMessage,
  Artwork,
  Discussion,
  Language,
  MarketNote,
} from "@/lib/domain/types";

export interface DiscussionInput {
  /** The language the agents answer in. It belongs to the discussion, not to the page. */
  language: Language;
  artwork: Artwork;
  discussion: Discussion;
  /** The whole discussion so far, oldest first. The last artist message is the open request. */
  messages: AgentMessage[];
  /** A signed https URL, or a data URL when the studio runs without Supabase. */
  image_url: string;
}

export type DiscussionEvent =
  | { type: "plan"; agents: AgentId[]; reason: string; steps: PlanStep[] }
  | { type: "agent_started"; agent: AgentId }
  | {
      type: "message";
      author: AgentId | "orchestrator";
      body: string;
      market_notes: MarketNote[];
    }
  | ({ type: "tool_call" } & ToolCall)
  | ({ type: "tool_result" } & ToolResult)
  | { type: "action_proposed"; proposal: Proposal }
  | { type: "done" };

export interface AgentApi {
  /** Yields events while the agents work. Throws if the run fails or stops before "done". */
  runDiscussion(input: DiscussionInput): AsyncIterable<DiscussionEvent>;
  createReport(input: DiscussionInput): Promise<ReportDraft>;
}
