import type { Artwork, DiscussionStatus } from "@/lib/domain/types";

const dateTime = new Intl.DateTimeFormat("en-GB", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
});

/** UTC, so a printed certificate reads the same everywhere. */
export const formatTime = (iso: string) => `${dateTime.format(new Date(iso))} UTC`;

export const artworkTitle = (artwork: Pick<Artwork, "title">) => artwork.title ?? "Untitled";

/** Short catalogue number derived from the record ID. */
export const recordNumber = (id: string) => id.slice(0, 8).toUpperCase();

export const DISCUSSION_STATUS: Record<DiscussionStatus, string> = {
  queued: "Waiting for the Orchestrator",
  running: "Agents are working",
  awaiting_artist: "Your turn",
  reported: "Report ready",
  failed: "Stopped by an error",
};
