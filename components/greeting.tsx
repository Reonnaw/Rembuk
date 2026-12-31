"use client";

import { useState } from "react";
import { Character } from "@/components/character";
import { useText } from "@/components/language";
import { AGENTS, AGENT_IDS } from "@/lib/domain/agents";
import type { AgentId } from "@/lib/domain/types";

/** The four agents behind a table line. Pointing at one, or pressing them, makes them say hello. */
export function Greeting({ className = "" }: { className?: string }) {
  const { t } = useText();
  const [agent, setAgent] = useState<AgentId>("lumi");
  return (
    <div className={`bg-stage ${className}`}>
      <div className="flex h-24 items-end pb-3.5">
        <div
          key={agent}
          role="status"
          className="pop relative border-[1.5px] border-ink bg-surface px-4 py-2.5 text-sm leading-snug sm:text-base"
          style={{
            // The bubble sits over its speaker without leaving the row.
            marginLeft: { lumi: "2%", rana: "14%", nara: "auto", kavi: "auto" }[agent],
            marginRight: { lumi: "auto", rana: "auto", nara: "8%", kavi: "2%" }[agent],
            width: "min(17rem, 72%)",
          }}
        >
          {t.agents[agent].hello}
        </div>
      </div>
      <div className="grid grid-cols-4 border-b-[1.5px] border-ink">
        {AGENT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            aria-label={t.landing.meet(AGENTS[id].name)}
            aria-pressed={id === agent}
            onClick={() => setAgent(id)}
            onPointerEnter={() => setAgent(id)}
            className="relative"
          >
            {id === agent && (
              <svg aria-hidden viewBox="0 0 22 17" className="pop absolute -top-[15.5px] left-1/2 z-10 w-5.5 -translate-x-1/2">
                <path d="M1 0 11 15.5 21 0" className="fill-surface stroke-ink" strokeWidth={1.5} />
              </svg>
            )}
            <Character agent={id} pose={id === agent ? "greeting" : "listening"} />
          </button>
        ))}
      </div>
    </div>
  );
}
