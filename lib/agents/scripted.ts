import { OBJECTIVES, routeFollowUp } from "@/lib/domain/agents";
import type { ReportDraft } from "@/lib/domain/report";
import type { AgentId, MarketNote } from "@/lib/domain/types";
import { agentNames, messagesFor } from "@/lib/i18n";
import { measureImage, type ImageMeasure } from "./measure";
import { scriptedText, type Described } from "./scripted-text";
import type { AgentApi, DiscussionInput } from "./types";

const CM_PER_PIXEL = 2.54 / 300;

const quote = (text: string) => {
  // The surrounding sentence brings its own full stop.
  const flat = text.trim().replace(/\s+/g, " ").replace(/\.$/, "");
  return `"${flat.length > 180 ? `${flat.slice(0, 177).trimEnd()}...` : flat}"`;
};

function describe({ artwork, language }: DiscussionInput, m: ImageMeasure): Described {
  const { width, height } = artwork;
  const { words } = scriptedText(language);
  const soft = m.contrast < 15;
  return {
    size: `${width} × ${height} px`,
    print: `${Math.round(width * CM_PER_PIXEL)} × ${Math.round(height * CM_PER_PIXEL)} cm`,
    shape: words.shape[width === height ? "square" : width > height ? "landscape" : "portrait"],
    tone: words.tone[m.brightness < 35 ? "dark" : m.brightness > 65 ? "light" : "mid"],
    temperature: words.temperature[m.warmth > 4 ? "warm" : m.warmth < -4 ? "cool" : "neutral"],
    contrast: words.contrast[soft ? "soft" : "clear"],
    focus: words.focus[m.focus],
    open: m.quietAreas >= 4,
    soft,
    quietAreas: m.quietAreas,
    brightness: m.brightness,
    spread: m.contrast,
  };
}

function marketNotes(input: DiscussionInput, m: ImageMeasure): MarketNote[] {
  const { source, buyers } = scriptedText(input.language);
  return [
    {
      kind: "retrieved",
      text: source.text,
      source_title: source.title,
      source_url: "https://example.com/",
      retrieved_at: new Date().toISOString(),
    },
    { kind: "hypothesis", text: buyers(describe(input, m)) },
  ];
}

function opening(agent: AgentId, input: DiscussionInput, m: ImageMeasure, before: AgentId[]) {
  const { intention, desired_outcome } = input.discussion;
  const text = scriptedText(input.language).opening;
  const d = describe(input, m);
  switch (agent) {
    case "lumi":
      return text.lumi(d);
    case "rana":
      return text.rana(d, quote(intention), before.includes("lumi"));
    case "nara":
      return text.nara;
    case "kavi":
      return text.kavi(d, quote(desired_outcome), before.includes("nara"));
  }
}

function draftReport(input: DiscussionInput, m: ImageMeasure): ReportDraft {
  const { artwork, discussion, messages, language } = input;
  const text = scriptedText(language).report;
  const d = describe(input, m);
  const spoke = (id: AgentId) => messages.some((message) => message.author === id);
  const notes = messages.filter((message) => message.author === "artist").map((n) => n.body);
  const title = artwork.title ?? messagesFor(language).untitled;

  const draft: ReportDraft = {
    sections: [
      {
        key: "overview",
        body: text.overview(title, d, quote(discussion.intention), quote(discussion.desired_outcome)),
        lists: notes.length ? [{ title: text.context, items: notes }] : [],
      },
    ],
    recommendations: [],
  };

  if (spoke("lumi")) {
    draft.sections.push({ key: "visual_analysis", body: text.visual(d) });
    draft.recommendations.push({ section: "improvements", agent: "lumi", text: text.lumiAdvice(d) });
  }
  if (spoke("rana")) {
    draft.sections.push({ key: "artistic_evaluation", body: text.artistic(d) });
    draft.recommendations.push({ section: "improvements", agent: "rana", text: text.ranaAdvice(d) });
  }
  if (spoke("lumi") || spoke("rana")) {
    draft.sections.push({
      key: "strengths_weaknesses",
      body: text.basis,
      lists: [
        { title: text.strengths, items: [text.strength(d)] },
        { title: text.weaknesses, items: [text.weakness(d)] },
      ],
    });
    draft.sections.push({ key: "improvements", body: text.improvements });
  }
  if (spoke("nara")) {
    draft.sections.push(
      { key: "audience", body: text.audience(d) },
      { key: "market_insights", body: text.market, market_notes: marketNotes(input, m) },
    );
    draft.recommendations.push({ section: "audience", agent: "nara", text: text.naraAdvice });
  }
  if (spoke("kavi")) {
    draft.sections.push(
      { key: "business", body: text.business },
      { key: "product_description", body: text.product },
    );
    draft.recommendations.push(
      { section: "business", agent: "kavi", text: text.printAdvice(d) },
      { section: "business", agent: "kavi", text: text.priceAdvice },
      {
        section: "product_description",
        agent: "kavi",
        text: text.productText(title, discussion.intention.trim(), d),
      },
    );
  }
  return draft;
}

/**
 * Demo agents. Replies are fixed templates filled with the artist's input and
 * pixel measurements, so nothing they say pretends to come from a model.
 */
export function createScriptedAgentApi({ measure = measureImage, pauseMs = 900 } = {}): AgentApi {
  const pause = () => new Promise((resolve) => setTimeout(resolve, pauseMs));

  return {
    async *runDiscussion(input) {
      const { discussion, messages, language } = input;
      const text = scriptedText(language);
      const last = messages.findLastIndex((message) => message.author === "artist");
      const note = messages[last];
      const planned = OBJECTIVES[discussion.objective];
      const present = discussion.agents.length ? discussion.agents : planned.agents;
      const agents = note
        ? routeFollowUp(note.body, note.requested_agents, present)
        : planned.agents;

      yield {
        type: "plan",
        agents,
        // The templates have no tasks or tools to show.
        steps: [],
        reason: note
          ? text.noteGoesTo(agentNames(agents, language))
          : messagesFor(language).objectives[discussion.objective].reason,
      };

      const facts = await measure(input.image_url);
      // A resumed run already holds some replies to the current request.
      const spoken = messages.slice(last + 1).map((message) => message.author);
      for (const [index, agent] of agents.entries()) {
        if (spoken.includes(agent)) continue;
        yield { type: "agent_started", agent };
        await pause();
        yield {
          type: "message",
          author: agent,
          body: note
            ? text.reply[agent](describe(input, facts), quote(note.body))
            : opening(agent, input, facts, agents.slice(0, index)),
          market_notes: agent === "nara" ? marketNotes(input, facts) : [],
        };
      }
      yield {
        type: "message",
        author: "orchestrator",
        body: note
          ? text.answered(agentNames(agents, language))
          : text.firstReading(agentNames(agents, language)),
        market_notes: [],
      };
      yield { type: "done" };
    },
    createReport: async (input) => draftReport(input, await measure(input.image_url)),
  };
}
