import type { AgentId, AgentMessage } from "./types";

export interface PlanStep {
  id: string;
  agent: AgentId;
  task: string;
  depends_on: string[];
}

export type ToolStatus = "ok" | "empty" | "error";

export interface ToolCall {
  call_id: string;
  step_id: string;
  agent: AgentId;
  /** A name the website does not know is shown as a generic step. */
  tool: string;
  query: string | null;
  /** Search round. From the second one on, the agent is searching again. */
  round: number;
  comparables: number | null;
}

export interface ToolResult {
  call_id: string;
  status: ToolStatus;
  /** Written by the service, in the language of the discussion. */
  summary: string;
  cached: boolean;
}

export type StepStatus = "waiting" | "working" | "done" | "failed";

/** What one run of the agents looks like from outside. Kept in memory only. */
export interface Activity {
  steps: (PlanStep & { status: StepStatus })[];
  calls: (ToolCall & { result: ToolResult | null })[];
  /** False once the run has finished or stopped. */
  live: boolean;
}

export type ActivityEvent =
  | { type: "plan"; steps: PlanStep[] }
  | { type: "agent_started"; agent: AgentId }
  | { type: "message"; author: string }
  | ({ type: "tool_call" } & ToolCall)
  | ({ type: "tool_result" } & ToolResult)
  | { type: "action_proposed" }
  | { type: "done" }
  | { type: "failed" };

/** Agents who already answered the open request, so a resumed run skips them without an event. */
export function answeredAlready(messages: Pick<AgentMessage, "author">[]) {
  const last = messages.findLastIndex(({ author }) => author === "artist");
  return new Set<string>(messages.slice(last + 1).map(({ author }) => author));
}

export function updateActivity(
  activity: Activity,
  event: ActivityEvent,
  answered: Set<string> = new Set(),
): Activity {
  const mark = (agent: string, status: StepStatus): Activity => ({
    ...activity,
    steps: activity.steps.map((step) => (step.agent === agent ? { ...step, status } : step)),
  });
  switch (event.type) {
    case "plan":
      return {
        steps: event.steps.map((step) => ({
          ...step,
          status: answered.has(step.agent) ? "done" : "waiting",
        })),
        calls: [],
        live: true,
      };
    case "agent_started":
      return mark(event.agent, "working");
    case "message":
      return mark(event.author, "done");
    case "tool_call":
      return { ...activity, calls: [...activity.calls, { ...event, result: null }] };
    case "tool_result":
      return {
        ...activity,
        calls: activity.calls.map((call) =>
          call.call_id === event.call_id ? { ...call, result: event } : call,
        ),
      };
    case "action_proposed":
      return activity;
    case "done":
      return { ...activity, live: false };
    case "failed":
      return {
        ...activity,
        live: false,
        steps: activity.steps.map((step) =>
          step.status === "working" ? { ...step, status: "failed" } : step,
        ),
      };
  }
}
