"use client";

import { useState } from "react";
import { AgentMark } from "@/components/agent-mark";
import { PlaybackControls, usePlayback } from "@/components/playback";
import { Easel, RoomScene, SailPainting } from "@/components/room-scene";
import { buttonClass } from "@/components/ui";
import { AGENTS, AGENT_IDS, isAgentId } from "@/lib/domain/agents";
import { readRoom, type RoomPose } from "@/lib/domain/room";
import type { Author } from "@/lib/domain/types";

// The first five lines are translated from the example discussion in the product blueprint.
const EXCHANGE: { author: Author; body: string; pose?: RoomPose }[] = [
  { author: "lumi", body: "The main subject holds attention, but the space around it is quite wide." },
  {
    author: "rana",
    body: "I think that empty space supports the minimal feeling. The colors sit well together too.",
    pose: "disagreeing",
  },
  {
    author: "nara",
    body: "Work like this could appeal to people who like minimal decoration. That is a guess so far.",
  },
  {
    author: "kavi",
    body: "Then I would position it as wall art, not only as a digital illustration.",
  },
  { author: "artist", body: "I actually wanted this painting to show loneliness, not calm." },
  {
    author: "rana",
    body: "Then I take calm back. The small boat and all that open water do read as lonely.",
  },
];
const LINES = EXCHANGE.map(({ body }) => body);

const speaker = (author: Author) =>
  author === "artist" || author === "orchestrator" ? "The artist" : AGENTS[author].name;

export function ExampleDiscussion() {
  const playback = usePlayback(LINES, { autoplay: true });
  const room = readRoom([...AGENT_IDS], EXCHANGE.slice(0, playback.shown + 1));
  const { author, pose } = EXCHANGE[playback.shown];
  if (pose && isAgentId(author)) room.poses[author] = pose;

  return (
    <figure>
      <RoomScene
        room={room}
        artist="The artist"
        caption={(agent) => <span className="hidden sm:inline">{AGENTS[agent].role}</span>}
      >
        <Easel width={148} height={143}>
          <SailPainting />
        </Easel>
      </RoomScene>
      <figcaption className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-3 px-5 py-4 text-sm text-muted sm:px-8">
        <span className="max-w-prose">
          An example exchange about <i>Untitled, with sail</i>. After a note from the artist, the
          agents look at the work again.
        </span>
        <PlaybackControls {...playback} />
      </figcaption>
      <ol className="sr-only">
        {EXCHANGE.map(({ author, body }) => (
          <li key={body}>
            {speaker(author)}: {body}
          </li>
        ))}
      </ol>
    </figure>
  );
}

const PROPOSAL = "Position it as wall art, not only as a digital illustration.";
const DECISIONS = [
  { name: "Accept", effect: "The wording is marked as approved." },
  {
    name: "Edit",
    effect: "Your version counts. The agent's wording stays on file next to it.",
    text: "Position it as wall art, and say plainly that it is about loneliness.",
  },
  { name: "Reject", effect: "It is struck from the report and nothing follows from it." },
  { name: "Discuss again", effect: "It goes back to the agent who said it, with your question." },
];

/** A recommendation the visitor can answer, to feel how a report works before bringing their own artwork. */
export function ExampleDecision() {
  const [chosen, setChosen] = useState<string | null>(null);
  const decision = DECISIONS.find(({ name }) => name === chosen);
  return (
    <div className="border border-ink bg-surface p-5 sm:p-6">
      <div className="flex items-center gap-3 text-sm">
        <AgentMark agent="kavi" />
        <p>
          <span className="block font-medium">{AGENTS.kavi.name}</span>
          <span className="text-muted">Example recommendation</span>
        </p>
      </div>
      <p
        key={decision?.text ?? PROPOSAL}
        className={`pop mt-5 text-2xl leading-snug font-medium text-balance decoration-2 transition-colors ${
          chosen === "Reject" ? "text-muted line-through" : ""
        }`}
      >
        {decision?.text ?? PROPOSAL}
      </p>
      <div role="group" aria-label="Your answer" className="mt-6 flex flex-wrap gap-2">
        {DECISIONS.map(({ name }) => (
          <button
            key={name}
            type="button"
            aria-pressed={chosen === name}
            onClick={() => setChosen(name)}
            className={buttonClass(chosen === name ? "primary" : "secondary")}
          >
            {name}
          </button>
        ))}
      </div>
      <p role="status" className="mt-4 min-h-12 text-sm leading-relaxed text-muted">
        {decision ? (
          <span key={chosen} className="rise block">
            {decision.effect}
          </span>
        ) : (
          "Four answers are open to you. Try one."
        )}
      </p>
    </div>
  );
}
