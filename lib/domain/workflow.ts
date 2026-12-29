import type { DiscussionStatus, Recommendation, RecommendationStatus, Report } from "./types";

const DISCUSSION: Record<DiscussionStatus, readonly DiscussionStatus[]> = {
  queued: ["running"],
  // running -> queued resumes a run whose tab was closed.
  running: ["awaiting_artist", "failed", "queued"],
  awaiting_artist: ["queued", "reported"],
  reported: ["queued"],
  failed: ["queued"],
};

const RECOMMENDATION: Record<RecommendationStatus, readonly RecommendationStatus[]> = {
  pending: ["accepted", "rejected", "edited", "rediscuss"],
  accepted: ["pending"],
  rejected: ["pending"],
  edited: ["pending"],
  // The answer to a re-discussed point arrives in the next report version.
  rediscuss: [],
};

export class TransitionError extends Error {}

export function assertDiscussionMove(from: DiscussionStatus, to: DiscussionStatus) {
  if (!DISCUSSION[from].includes(to)) {
    throw new TransitionError(`A discussion cannot go from ${from} to ${to}.`);
  }
}

export type Decision =
  | { status: "accepted" | "rejected" | "rediscuss" | "pending" }
  | { status: "edited"; text: string };

export function decide(rec: Recommendation, decision: Decision, now: string): Recommendation {
  if (!RECOMMENDATION[rec.status].includes(decision.status)) {
    throw new TransitionError(`This recommendation is already ${rec.status}.`);
  }
  const edited = decision.status === "edited" ? decision.text.trim() : null;
  if (edited === "") throw new TransitionError("Write your version before saving the edit.");
  return {
    ...rec,
    status: decision.status,
    edited_text: edited,
    decided_at: decision.status === "pending" ? null : now,
  };
}

/** The wording the artist signed off on, or null if they have not. */
export function approvedText(rec: Recommendation): string | null {
  if (rec.status === "accepted") return rec.text;
  if (rec.status === "edited") return rec.edited_text;
  return null;
}

export function approvedProductDescription(report: Report | undefined): string | null {
  const recs = report?.recommendations.filter((r) => r.section === "product_description") ?? [];
  return recs.map(approvedText).find((text) => text !== null) ?? null;
}
