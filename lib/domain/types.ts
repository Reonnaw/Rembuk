// Field names match the Postgres columns in supabase/migrations, so rows need no mapping.

/** Language of the interface and of a discussion. */
export type Language = "id" | "en";

export type AgentId = "lumi" | "rana" | "nara" | "kavi";
export type Author = AgentId | "orchestrator" | "artist";

export type Objective =
  | "artwork_evaluation"
  | "creative_development"
  | "market_analysis"
  | "prepare_for_selling";

export type DiscussionStatus = "queued" | "running" | "awaiting_artist" | "reported" | "failed";

export interface User {
  id: string;
  display_name: string;
  wallet_address: string | null;
  created_at: string;
}

export interface Artwork {
  id: string;
  user_id: string;
  title: string | null;
  description: string | null;
  image_path: string;
  mime_type: string;
  byte_size: number;
  width: number;
  height: number;
  created_at: string;
}

export interface Discussion {
  id: string;
  user_id: string;
  artwork_id: string;
  objective: Objective;
  intention: string;
  desired_outcome: string;
  status: DiscussionStatus;
  /** Agents the Orchestrator has called so far. Empty until the first plan arrives. */
  agents: AgentId[];
  plan_reason: string | null;
  /**
   * Set once when the discussion starts, because agents answer in it. Missing on demo discussions
   * saved before the choice existed. Read it with languageOf().
   */
  language?: Language;
  created_at: string;
}

export type MarketNote =
  | {
      kind: "retrieved";
      text: string;
      source_title: string;
      source_url: string;
      retrieved_at: string;
    }
  | { kind: "hypothesis"; text: string };

export interface AgentMessage {
  id: string;
  user_id: string;
  discussion_id: string;
  author: Author;
  body: string;
  /** Set on artist messages addressed to specific agents. Empty means the Orchestrator decides. */
  requested_agents: AgentId[];
  market_notes: MarketNote[];
  created_at: string;
}

export type SectionKey =
  | "overview"
  | "visual_analysis"
  | "artistic_evaluation"
  | "strengths_weaknesses"
  | "improvements"
  | "audience"
  | "market_insights"
  | "business"
  | "product_description";

export interface ReportSection {
  key: SectionKey;
  /** Null when no agent covered this section. */
  body: string | null;
  lists: { title: string; items: string[] }[];
  market_notes: MarketNote[];
}

export type RecommendationStatus = "pending" | "accepted" | "rejected" | "edited" | "rediscuss";

export interface Recommendation {
  id: string;
  section: SectionKey;
  agent: AgentId;
  /** The agent's wording. Never overwritten, even when the artist edits. */
  text: string;
  status: RecommendationStatus;
  edited_text: string | null;
  decided_at: string | null;
}

export interface Report {
  id: string;
  user_id: string;
  discussion_id: string;
  version: number;
  sections: ReportSection[];
  recommendations: Recommendation[];
  created_at: string;
}

/** Filled in only after the Web3 module records something. */
export interface ChainReference {
  network: string | null;
  tx_ref: string | null;
  simulated: boolean;
}

export interface ArtworkHash extends ChainReference {
  id: string;
  user_id: string;
  artwork_id: string;
  algorithm: "SHA-256";
  hash: string;
  /** True when the server hashed the stored file and got the same value as the browser. */
  server_checked: boolean;
  created_at: string;
}

export interface Certificate {
  id: string;
  user_id: string;
  artwork_id: string;
  hash_id: string;
  reference: string;
  artwork_title: string;
  artist_name: string;
  wallet_address: string | null;
  created_at: string;
}

export interface NftAsset extends ChainReference {
  id: string;
  user_id: string;
  artwork_id: string;
  name: string;
  description: string;
  license: string;
  contract_address: string | null;
  token_id: string | null;
  /** When the artist approved this mint. */
  approved_at: string;
  created_at: string;
}
