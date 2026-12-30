import { Portrait } from "@/components/character";
import { AGENTS } from "@/lib/domain/agents";
import type { AgentId, Author } from "@/lib/domain/types";

export const authorName = (author: Author, artist: string) =>
  author === "artist" ? artist : author === "orchestrator" ? "Orchestrator" : AGENTS[author].name;

/** The agent's portrait, sized to sit next to their name. */
export function AgentMark({ agent, small }: { agent: AgentId; small?: boolean }) {
  return <Portrait agent={agent} className={`shrink-0 ${small ? "size-6" : "size-9"}`} />;
}
