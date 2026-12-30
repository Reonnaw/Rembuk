import type { AgentId, Objective } from "./types";

export const AGENTS: Record<
  AgentId,
  { name: string; role: string; asks: string; about: string; hello: string }
> = {
  lumi: {
    name: "Lumi",
    role: "Visual Analyst",
    asks: "What is in the frame, where does the eye go first, and how is the weight balanced?",
    about:
      "Blunt fringe, round glasses, and an empty frame she holds up to check a composition. Leans in before she speaks.",
    hello: "Hi, I'm Lumi. I look at what is in the frame.",
  },
  rana: {
    name: "Rana",
    role: "Art & Aesthetic Critic",
    asks: "What do the color, style and handling do, and do they serve what you meant?",
    about:
      "A maroon hijab, one raised eyebrow, and a fan of color swatches. The first to disagree, and warm about it.",
    hello: "Hi, I'm Rana. I ask whether it says what you meant.",
  },
  nara: {
    name: "Nara",
    role: "Market Intelligence Analyst",
    asks: "Who buys work like this, and which part of that answer is sourced and which is a guess?",
    about:
      "Curls, a pencil behind the ear, a clipboard. Solid bars have a source. The dashed bar is still a guess.",
    hello: "Hi, I'm Nara. I look for who might want it.",
  },
  kavi: {
    name: "Kavi",
    role: "Creative Business Strategist",
    asks: "How should this be positioned, described and offered?",
    about:
      "Friday batik in a kawung pattern, short beard, price tag in hand. Waits, listens, then turns it into a plan.",
    hello: "Hi, I'm Kavi. I turn the discussion into a plan.",
  },
};

/** Working order: later agents read what earlier ones found. */
export const AGENT_IDS = ["lumi", "rana", "nara", "kavi"] as const satisfies readonly AgentId[];

export const isAgentId = (value: unknown): value is AgentId =>
  AGENT_IDS.includes(value as AgentId);

export const OBJECTIVES: Record<
  Objective,
  { label: string; summary: string; agents: AgentId[]; reason: string }
> = {
  artwork_evaluation: {
    label: "Artwork Evaluation",
    summary: "A close look at composition, color and style.",
    agents: ["lumi", "rana"],
    reason: "An evaluation needs a visual reading and a critique. No market work is required.",
  },
  creative_development: {
    label: "Creative Development",
    summary: "What to push further, and what to leave alone.",
    agents: ["lumi", "rana", "kavi"],
    reason:
      "Lumi and Rana look at what could change. Kavi checks those changes against your desired outcome.",
  },
  market_analysis: {
    label: "Market Analysis",
    summary: "Who might want it, with sources kept apart from guesses.",
    agents: ["lumi", "nara", "kavi"],
    reason:
      "Nara needs Lumi's description of the work before looking at buyers. Kavi turns the result into positioning.",
  },
  prepare_for_selling: {
    label: "Prepare Artwork for Selling",
    summary: "Positioning, price range and a product description.",
    agents: ["lumi", "rana", "nara", "kavi"],
    reason: "A listing draws on the visual reading, the critique, the market and the strategy.",
  },
};

const TOPICS: [AgentId, RegExp][] = [
  ["lumi", /\b(composition|focal|balance|crop|layout|object|space|framing)/i],
  ["rana", /\b(colou?r|mood|feel|style|meaning|emotion|palette|tone|intention|wanted|meant)/i],
  ["nara", /\b(market|buyers?|audience|trend|collectors?|demand|customers?)/i],
  ["kavi", /\b(pric|sell|listing|position|describe|description|strategy|licen[sc])/i],
];

/** Picks who answers a follow-up: the agents the artist named, else by topic, else everyone already present. */
export function routeFollowUp(message: string, requested: AgentId[], present: AgentId[]) {
  if (requested.length) return AGENT_IDS.filter((id) => requested.includes(id));
  const matched = TOPICS.filter(([, pattern]) => pattern.test(message)).map(([id]) => id);
  return matched.length ? matched : present;
}
