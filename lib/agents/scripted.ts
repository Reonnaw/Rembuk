import { AGENTS, OBJECTIVES, routeFollowUp } from "@/lib/domain/agents";
import type { ReportDraft } from "@/lib/domain/report";
import type { AgentId, MarketNote } from "@/lib/domain/types";
import { measureImage, type ImageMeasure } from "./measure";
import type { AgentApi, DiscussionInput } from "./types";

const CM_PER_PIXEL = 2.54 / 300;

const quote = (text: string) => {
  // The surrounding sentence brings its own full stop.
  const flat = text.trim().replace(/\s+/g, " ").replace(/\.$/, "");
  return `"${flat.length > 180 ? `${flat.slice(0, 177).trimEnd()}...` : flat}"`;
};

const names = (ids: AgentId[]) =>
  new Intl.ListFormat("en").format(ids.map((id) => AGENTS[id].name));

function describe({ artwork }: DiscussionInput, m: ImageMeasure) {
  const { width, height } = artwork;
  return {
    size: `${width} × ${height} px`,
    shape: width === height ? "square" : width > height ? "landscape" : "portrait",
    print: `${Math.round(width * CM_PER_PIXEL)} × ${Math.round(height * CM_PER_PIXEL)} cm`,
    tone: m.brightness < 35 ? "dark" : m.brightness > 65 ? "light" : "mid-toned",
    temperature: m.warmth > 4 ? "warm" : m.warmth < -4 ? "cool" : "neutral",
    contrast: m.contrast < 15 ? "soft" : "clear",
    open: m.quietAreas >= 4,
  };
}

const placeholderSource = (): MarketNote => ({
  kind: "retrieved",
  text: "Placeholder. In a live session, Nara's finding appears here with its source and retrieval time.",
  source_title: "Example source (placeholder)",
  source_url: "https://example.com/",
  retrieved_at: new Date().toISOString(),
});

function marketNotes(input: DiscussionInput, m: ImageMeasure): MarketNote[] {
  const d = describe(input, m);
  return [
    placeholderSource(),
    {
      kind: "hypothesis",
      text: `Buyers choosing ${d.tone}, ${d.temperature} work for a ${
        d.open ? "calm room" : "feature wall"
      } may respond to this piece.`,
    },
  ];
}

function opening(agent: AgentId, input: DiscussionInput, m: ImageMeasure, before: AgentId[]) {
  const { intention, desired_outcome } = input.discussion;
  const d = describe(input, m);
  switch (agent) {
    case "lumi":
      return `The file is ${d.size}, ${d.shape}. Local contrast is strongest near the ${m.focus} of the frame, so that is probably where a viewer looks first. ${m.quietAreas} of 9 areas are close to flat. ${
        d.open
          ? "That is a lot of open space, and I would check whether it supports the subject or leaves it stranded."
          : "The eye has few places to rest."
      }`;
    case "rana":
      return `${
        before.includes("lumi") && d.open
          ? "Lumi, I read that open space differently. It can be the point. "
          : ""
      }The palette is ${d.tone} and ${d.temperature}, with ${d.contrast} tonal contrast. The artist's intention is ${quote(
        intention,
      )}. Does the image say that on its own, or is the title doing the work? This is my reading, not a rule.`;
    case "nara":
      return "I have no live sources in this demo, so I cannot report market data. The notes below show how I keep a sourced finding apart from a guess.";
    case "kavi":
      return `The goal is ${quote(desired_outcome)}. At 300 dpi this file prints sharply up to about ${d.print}. ${
        before.includes("nara")
          ? "Nara has no comparable sales yet, so I will not suggest a price."
          : "Nobody has looked at comparable sales here, so I will not suggest a price."
      } I would lead with the intention, because only the artist can say that part.`;
  }
}

function reply(agent: AgentId, note: string, input: DiscussionInput, m: ImageMeasure) {
  const d = describe(input, m);
  switch (agent) {
    case "lumi":
      return `You said: ${quote(note)}. The strongest contrast is still near the ${m.focus} of the frame, so the question becomes whether that is where this idea should land.`;
    case "rana":
      return `I will work from your reading: ${quote(note)}. Where my first interpretation conflicts with it, drop mine. What I would check next is whether a ${d.tone}, ${d.temperature} palette carries that for someone who has not read your note.`;
    case "nara":
      return `Noted: ${quote(note)}. That changes who I would look for. Without live sources it stays a hypothesis.`;
    case "kavi":
      return `I will carry this into the positioning: ${quote(note)}. It belongs in the product description, in your words.`;
  }
}

function draftReport(input: DiscussionInput, m: ImageMeasure): ReportDraft {
  const { artwork, discussion, messages } = input;
  const d = describe(input, m);
  const spoke = (id: AgentId) => messages.some((message) => message.author === id);
  const notes = messages.filter((message) => message.author === "artist").map((n) => n.body);
  const title = artwork.title ?? "Untitled";

  const draft: ReportDraft = {
    sections: [
      {
        key: "overview",
        body: `${title}, ${d.size}, ${d.shape}. The stated intention is ${quote(
          discussion.intention,
        )} and the desired outcome is ${quote(discussion.desired_outcome)}.`,
        lists: notes.length ? [{ title: "Context you added", items: notes }] : [],
      },
    ],
    recommendations: [],
  };

  if (spoke("lumi")) {
    draft.sections.push({
      key: "visual_analysis",
      body: `Local contrast peaks near the ${m.focus} of the frame. ${m.quietAreas} of 9 areas are close to flat. Mean brightness is ${m.brightness} of 100, with a spread of ${m.contrast}.`,
    });
    draft.recommendations.push({
      section: "improvements",
      agent: "lumi",
      text: d.open
        ? "Crop a copy so there is less open space, then compare which version is closer to your intention."
        : `Simplify one busy area next to the ${m.focus} so the eye has a place to rest.`,
    });
  }
  if (spoke("rana")) {
    draft.sections.push({
      key: "artistic_evaluation",
      body: `The palette reads as ${d.tone} and ${d.temperature} with ${d.contrast} tonal contrast. Whether that serves the intention is a judgment, and yours counts most.`,
    });
    draft.recommendations.push({
      section: "improvements",
      agent: "rana",
      text:
        m.contrast < 15
          ? "Make one version with a wider tonal range and compare the two side by side."
          : `Check a grayscale copy: the ${m.focus} should still read first without color.`,
    });
  }
  if (spoke("lumi") || spoke("rana")) {
    draft.sections.push({
      key: "strengths_weaknesses",
      body: "Based on the image measurements and the discussion.",
      lists: [
        {
          title: "Strengths",
          items: [
            m.contrast < 15
              ? "The narrow tonal range gives the piece one consistent mood."
              : `Clear tonal contrast gives the ${m.focus} a strong pull.`,
          ],
        },
        {
          title: "Weaknesses",
          items: [
            d.open
              ? "Large quiet areas may read as unfinished to someone who does not know the intention."
              : "Several areas compete for attention at the same strength.",
          ],
        },
      ],
    });
    draft.sections.push({
      key: "improvements",
      body: "Each suggestion is a test to run on a copy. The original file stays as you uploaded it.",
    });
  }
  if (spoke("nara")) {
    draft.sections.push(
      {
        key: "audience",
        body: `A starting hypothesis: people choosing ${d.tone}, ${d.temperature} work for a ${
          d.open ? "calm room" : "feature wall"
        }. No source in this session confirms it.`,
      },
      {
        key: "market_insights",
        body: "The demo has no market access. Sourced findings and hypotheses are listed separately.",
        market_notes: marketNotes(input, m),
      },
    );
    draft.recommendations.push({
      section: "audience",
      agent: "nara",
      text: "Show the piece to a few people you would like as buyers and write down the words they use for it.",
    });
  }
  if (spoke("kavi")) {
    draft.sections.push(
      {
        key: "business",
        body: "No price is suggested, because no comparable sales were retrieved.",
      },
      {
        key: "product_description",
        body: "A draft for you to accept, edit or reject. It is not published anywhere.",
      },
    );
    draft.recommendations.push(
      {
        section: "business",
        agent: "kavi",
        text: `If you offer prints, stay at or below about ${d.print} so they hold up at 300 dpi.`,
      },
      {
        section: "business",
        agent: "kavi",
        text: "Collect three comparable listings before you set a price.",
      },
      {
        section: "product_description",
        agent: "kavi",
        text: `${title}. ${discussion.intention.trim()} Supplied as a ${d.size} ${d.shape} file.`,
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
      const { discussion, messages } = input;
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
        reason: note ? `Your note goes to ${names(agents)}.` : planned.reason,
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
            ? reply(agent, note.body, input, facts)
            : opening(agent, input, facts, agents.slice(0, index)),
          market_notes: agent === "nara" ? marketNotes(input, facts) : [],
        };
      }
      yield {
        type: "message",
        author: "orchestrator",
        body: note
          ? `${names(agents)} answered your note. Add more context, or create the report.`
          : `${names(agents)} gave a first reading. Correct anything they got wrong, ask one of them directly, or create the report.`,
        market_notes: [],
      };
      yield { type: "done" };
    },
    createReport: async (input) => draftReport(input, await measure(input.image_url)),
  };
}
