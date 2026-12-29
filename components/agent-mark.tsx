import { AGENTS } from "@/lib/domain/agents";
import type { AgentId, Author } from "@/lib/domain/types";

const COLOR: Record<AgentId, string> = {
  lumi: "bg-lumi",
  rana: "bg-rana",
  nara: "bg-nara",
  kavi: "bg-kavi",
};

export const authorName = (author: Author, artist: string) =>
  author === "artist" ? artist : author === "orchestrator" ? "Orchestrator" : AGENTS[author].name;

/** The agent's initial on their color. Stands in until the characters are drawn. */
export function AgentMark({ agent, small }: { agent: AgentId; small?: boolean }) {
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center font-semibold text-on-accent ${COLOR[agent]} ${
        small ? "size-5 text-xs" : "size-9 text-base"
      }`}
    >
      {AGENTS[agent].name[0]}
    </span>
  );
}
