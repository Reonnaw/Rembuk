"use client";

import { useState } from "react";
import { AgentMark } from "@/components/agent-mark";
import { useText } from "@/components/language";
import { PlaybackControls, usePlayback } from "@/components/playback";
import { Easel, RoomScene, SailPainting } from "@/components/room-scene";
import { buttonClass } from "@/components/ui";
import { AGENTS, AGENT_IDS, isAgentId } from "@/lib/domain/agents";
import { readRoom, type RoomPose } from "@/lib/domain/room";
import type { Author } from "@/lib/domain/types";
import type { Messages } from "@/lib/i18n";

const EXCHANGE: { author: Author; line: keyof Messages["landing"]["exchange"]; pose?: RoomPose }[] = [
  { author: "lumi", line: "lumi" },
  { author: "rana", line: "rana", pose: "disagreeing" },
  { author: "nara", line: "nara" },
  { author: "kavi", line: "kavi" },
  { author: "artist", line: "artist" },
  { author: "rana", line: "ranaAgain" },
];

export function ExampleDiscussion() {
  const { t } = useText();
  const text = t.landing;
  const exchange = EXCHANGE.map((turn) => ({ ...turn, body: text.exchange[turn.line] }));
  const playback = usePlayback(exchange.map(({ body }) => body), { autoplay: true });
  const speaker = (author: Author) => (isAgentId(author) ? AGENTS[author].name : text.exampleArtist);
  const room = readRoom([...AGENT_IDS], exchange.slice(0, playback.shown + 1));
  const { author, pose } = exchange[playback.shown];
  if (pose && isAgentId(author)) room.poses[author] = pose;

  return (
    <figure>
      <RoomScene
        room={room}
        artist={text.exampleArtist}
        caption={(agent) => <span className="hidden sm:inline">{t.agents[agent].role}</span>}
      >
        <Easel width={148} height={143}>
          <SailPainting />
        </Easel>
      </RoomScene>
      <figcaption className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-4 text-sm text-muted sm:px-8">
        <span className="max-w-prose">
          {text.exchangeAbout} <i>{text.exampleTitle}</i>. {text.exchangeNote}
        </span>
        <PlaybackControls {...playback} />
      </figcaption>
      <ol className="sr-only">
        {exchange.map(({ author, line, body }) => (
          <li key={line}>
            {speaker(author)}: {body}
          </li>
        ))}
      </ol>
    </figure>
  );
}

const DECISIONS = ["accept", "edit", "reject", "rediscuss"] as const;

/** A recommendation the visitor can answer, to feel how a report works before bringing their own artwork. */
export function ExampleDecision() {
  const { t } = useText();
  const text = t.landing;
  const [chosen, setChosen] = useState<(typeof DECISIONS)[number] | null>(null);
  const wording = chosen === "edit" ? text.edited : text.proposal;
  return (
    <div className="border border-ink bg-surface p-5 sm:p-6">
      <div className="flex items-center gap-3 text-sm">
        <AgentMark agent="kavi" />
        <p>
          <span className="block font-medium">{AGENTS.kavi.name}</span>
          <span className="text-muted">{text.exampleRecommendation}</span>
        </p>
      </div>
      <p
        key={wording}
        className={`pop mt-5 text-2xl leading-snug font-medium text-balance decoration-2 transition-colors ${
          chosen === "reject" ? "text-muted line-through" : ""
        }`}
      >
        {wording}
      </p>
      <div role="group" aria-label={text.yourAnswer} className="mt-6 flex flex-wrap gap-2">
        {DECISIONS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={chosen === id}
            onClick={() => setChosen(id)}
            className={buttonClass(chosen === id ? "primary" : "secondary")}
          >
            {t.recommendation[id]}
          </button>
        ))}
      </div>
      <p role="status" className="mt-4 min-h-12 text-sm leading-relaxed text-muted">
        {chosen ? (
          <span key={chosen} className="rise block">
            {text.effects[chosen]}
          </span>
        ) : (
          text.tryOne
        )}
      </p>
    </div>
  );
}
