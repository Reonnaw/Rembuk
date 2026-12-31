import type { AgentId, Objective } from "./types";

/** Names are the same in every language. Roles and descriptions are in lib/i18n. */
export const AGENTS: Record<AgentId, { name: string }> = {
  lumi: { name: "Lumi" },
  rana: { name: "Rana" },
  nara: { name: "Nara" },
  kavi: { name: "Kavi" },
};

/** Working order: later agents read what earlier ones found. */
export const AGENT_IDS = ["lumi", "rana", "nara", "kavi"] as const satisfies readonly AgentId[];

export const isAgentId = (value: unknown): value is AgentId =>
  AGENT_IDS.includes(value as AgentId);

/** Who each goal calls. Labels, summaries and reasons are in lib/i18n. */
export const OBJECTIVES: Record<Objective, { agents: AgentId[] }> = {
  artwork_evaluation: { agents: ["lumi", "rana"] },
  creative_development: { agents: ["lumi", "rana", "kavi"] },
  market_analysis: { agents: ["lumi", "nara", "kavi"] },
  prepare_for_selling: { agents: ["lumi", "rana", "nara", "kavi"] },
};

// English and Indonesian together, because artists mix them.
const TOPICS: [AgentId, RegExp][] = [
  [
    "lumi",
    /\b(composition|focal|balance|crop|layout|object|space|framing|komposisi|fokus|keseimbang|seimbang|potong|tata letak|objek|ruang|bingkai)/i,
  ],
  [
    "rana",
    /\b(colou?r|mood|feel|style|meaning|emotion|palette|tone|intention|wanted|meant|warna|suasana|rasa|perasaan|gaya|makna|emosi|palet|nada|niat|maksud|ingin)/i,
  ],
  [
    "nara",
    /\b(market|buyers?|audience|trend|collectors?|demand|customers?|pasar|pembeli|audiens|tren|kolektor|peminat|pelanggan|permintaan)/i,
  ],
  [
    "kavi",
    /\b(pric|sell|listing|position|describe|description|strategy|licen[sc]|harga|jual|menjual|dijual|penjualan|posisi|deskripsi|strategi|lisensi)/i,
  ],
];

/** Picks who answers a follow-up: the agents the artist named, else by topic, else everyone already present. */
export function routeFollowUp(message: string, requested: AgentId[], present: AgentId[]) {
  if (requested.length) return AGENT_IDS.filter((id) => requested.includes(id));
  const matched = TOPICS.filter(([, pattern]) => pattern.test(message)).map(([id]) => id);
  return matched.length ? matched : present;
}
