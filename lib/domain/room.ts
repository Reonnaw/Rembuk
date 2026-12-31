import { AGENTS, AGENT_IDS, isAgentId } from "./agents";
import type { AgentId, AgentMessage, Author } from "./types";

export type RoomPose = "listening" | "speaking" | "thinking" | "disagreeing";

export interface Room {
  /** Agents at the table. A missing agent leaves an empty chair. */
  poses: Partial<Record<AgentId, RoomPose>>;
  /** Text is null while the agent is still working on a first answer. */
  bubble: { author: Author; text: string | null } | null;
}

// shortcut: reads disagreement from "Lumi, I ..." at the start, switch to a reply_to field once the agent API sends one
const answersColleague = (agent: AgentId, body: string) =>
  AGENT_IDS.some((id) => id !== agent && body.startsWith(`${AGENTS[id].name},`));

/** Turns the discussion so far into who sits at the table, what they do and whose bubble is open. */
export function readRoom(
  seated: AgentId[],
  messages: Pick<AgentMessage, "author" | "body">[],
  working: AgentId | null = null,
): Room {
  const last = messages.findLast((message) => message.author !== "orchestrator");
  // After a note from the artist everyone looks at the work again.
  const rest: RoomPose = last?.author === "artist" && !working ? "thinking" : "listening";
  const poses: Room["poses"] = Object.fromEntries(seated.map((agent) => [agent, rest]));

  if (last && isAgentId(last.author) && last.author in poses) {
    poses[last.author] = answersColleague(last.author, last.body) ? "disagreeing" : "speaking";
  }
  if (working) poses[working] = "thinking";

  return {
    poses,
    bubble: last
      ? { author: last.author, text: last.body }
      : working && { author: working, text: null },
  };
}
