import { describe, expect, it } from "vitest";
import { routeFollowUp } from "@/lib/domain/agents";
import { certificateReference, sha256Hex } from "@/lib/domain/fingerprint";
import { parseMarketNotes } from "@/lib/domain/market";
import { REPORT_SECTIONS, assembleReport, type ReportDraft } from "@/lib/domain/report";
import type { Recommendation } from "@/lib/domain/types";
import {
  TransitionError,
  approvedText,
  assertDiscussionMove,
  decide,
} from "@/lib/domain/workflow";

const NOW = "2026-01-01T00:00:00.000Z";

const rec: Recommendation = {
  id: "r1",
  section: "improvements",
  agent: "rana",
  text: "Darken the lower third.",
  status: "pending",
  edited_text: null,
  decided_at: null,
};

describe("discussion status", () => {
  it("allows the normal path and a reopened report", () => {
    expect(() => assertDiscussionMove("queued", "running")).not.toThrow();
    expect(() => assertDiscussionMove("running", "awaiting_artist")).not.toThrow();
    expect(() => assertDiscussionMove("awaiting_artist", "reported")).not.toThrow();
    expect(() => assertDiscussionMove("reported", "queued")).not.toThrow();
  });

  it("refuses a report while agents are still talking", () => {
    expect(() => assertDiscussionMove("running", "reported")).toThrow(TransitionError);
    expect(() => assertDiscussionMove("queued", "reported")).toThrow(TransitionError);
  });
});

describe("artist decisions", () => {
  it("counts text as approved only after accept or edit", () => {
    expect(approvedText(rec)).toBeNull();
    expect(approvedText(decide(rec, { status: "rejected" }, NOW))).toBeNull();
    expect(approvedText(decide(rec, { status: "rediscuss" }, NOW))).toBeNull();
    expect(approvedText(decide(rec, { status: "accepted" }, NOW))).toBe(rec.text);
  });

  it("keeps the agent's wording next to the artist's edit", () => {
    const edited = decide(rec, { status: "edited", text: "  Darken it slightly. " }, NOW);
    expect(edited.text).toBe(rec.text);
    expect(approvedText(edited)).toBe("Darken it slightly.");
  });

  it("refuses an empty edit and a second decision without reopening", () => {
    expect(() => decide(rec, { status: "edited", text: "  " }, NOW)).toThrow(TransitionError);
    const accepted = decide(rec, { status: "accepted" }, NOW);
    expect(() => decide(accepted, { status: "rejected" }, NOW)).toThrow(TransitionError);
    expect(decide(accepted, { status: "pending" }, NOW)).toEqual(rec);
  });
});

describe("report assembly", () => {
  it("returns nine ordered sections and marks missing ones as not covered", () => {
    const { sections } = assembleReport({
      sections: [{ key: "visual_analysis", body: "Centered." }],
      recommendations: [],
    });
    expect(sections.map((s) => s.key)).toEqual(REPORT_SECTIONS.map((s) => s.key));
    expect(sections).toHaveLength(9);
    expect(sections[1].body).toBe("Centered.");
    expect(sections[6].body).toBeNull();
  });

  it("never lets a backend pre-approve a recommendation", () => {
    const draft = {
      sections: [],
      recommendations: [{ ...rec, status: "accepted", decided_at: NOW }],
    } as unknown as ReportDraft;
    expect(assembleReport(draft).recommendations[0]).toMatchObject({
      status: "pending",
      decided_at: null,
    });
  });

  it("rejects a malformed draft", () => {
    expect(() => assembleReport({} as ReportDraft)).toThrow();
  });
});

describe("market notes", () => {
  it("treats a retrieved claim without a usable source as a hypothesis", () => {
    const source = { kind: "retrieved", text: "A", source_url: "https://example.com/a", retrieved_at: NOW };
    const kinds = parseMarketNotes([
      source,
      { ...source, source_url: "" },
      { ...source, source_url: "javascript:alert(1)" },
      { ...source, retrieved_at: "" },
      { kind: "hypothesis", text: "B" },
      { kind: "retrieved", text: " " },
    ]).map((n) => n.kind);
    expect(kinds).toEqual(["retrieved", "hypothesis", "hypothesis", "hypothesis", "hypothesis"]);
  });
});

describe("follow-up routing", () => {
  it("prefers named agents, then topic, then whoever is present", () => {
    expect(routeFollowUp("What price?", ["rana", "lumi"], ["lumi"])).toEqual(["lumi", "rana"]);
    expect(routeFollowUp("What price would buyers pay?", [], ["lumi"])).toEqual(["nara", "kavi"]);
    expect(routeFollowUp("Berapa harga yang pantas untuk pembeli?", [], ["lumi"])).toEqual([
      "nara",
      "kavi",
    ]);
    expect(routeFollowUp("The artist agrees", [], ["lumi"])).toEqual(["lumi"]);
    expect(routeFollowUp("Hello", [], ["lumi", "rana"])).toEqual(["lumi", "rana"]);
  });
});

describe("fingerprint", () => {
  it("matches the published SHA-256 vector for abc", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc").buffer)).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("formats certificate references without ambiguous letters", () => {
    expect(certificateReference()).toMatch(/^RMB-[0-9A-HJKMNP-TV-Z]{5}-[0-9A-HJKMNP-TV-Z]{5}$/);
  });
});
