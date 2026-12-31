import { AppError } from "@/lib/errors";
import { isAgentId } from "./agents";
import { parseMarketNotes } from "./market";
import type { AgentId, Recommendation, ReportSection, SectionKey } from "./types";

/** Order and authors of the sections. Titles are in lib/i18n. */
export const REPORT_SECTIONS: { key: SectionKey; coveredBy: AgentId[] }[] = [
  { key: "overview", coveredBy: ["lumi"] },
  { key: "visual_analysis", coveredBy: ["lumi"] },
  { key: "artistic_evaluation", coveredBy: ["rana"] },
  { key: "strengths_weaknesses", coveredBy: ["lumi", "rana"] },
  { key: "improvements", coveredBy: ["rana"] },
  { key: "audience", coveredBy: ["nara"] },
  { key: "market_insights", coveredBy: ["nara"] },
  { key: "business", coveredBy: ["kavi"] },
  { key: "product_description", coveredBy: ["kavi"] },
];

/** What an agent backend returns. Decisions are not part of it: only the artist makes those. */
export interface ReportDraft {
  sections: {
    key: SectionKey;
    body: string;
    lists?: { title: string; items: string[] }[];
    market_notes?: unknown;
  }[];
  recommendations: { section: SectionKey; agent: AgentId; text: string }[];
}

const isText = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** Checks a draft and returns all nine sections in order, with every recommendation undecided. */
export function assembleReport(draft: ReportDraft): {
  sections: ReportSection[];
  recommendations: Recommendation[];
} {
  if (!Array.isArray(draft?.sections) || !Array.isArray(draft?.recommendations)) {
    throw new AppError((t) => t.reportFormat);
  }
  const known = new Set(REPORT_SECTIONS.map((s) => s.key));

  const sections = REPORT_SECTIONS.map(({ key }): ReportSection => {
    const found = draft.sections.find((s) => s?.key === key);
    return {
      key,
      body: isText(found?.body) ? found.body : null,
      lists: (Array.isArray(found?.lists) ? found.lists : [])
        .filter((l) => isText(l?.title) && Array.isArray(l.items))
        .map((l) => ({ title: l.title, items: l.items.filter(isText) })),
      market_notes: parseMarketNotes(found?.market_notes),
    };
  });

  const recommendations = draft.recommendations
    .filter((r) => known.has(r?.section) && isAgentId(r.agent) && isText(r.text))
    .map(
      (r): Recommendation => ({
        id: crypto.randomUUID(),
        section: r.section,
        agent: r.agent,
        text: r.text,
        status: "pending",
        edited_text: null,
        decided_at: null,
      }),
    );

  return { sections, recommendations };
}
