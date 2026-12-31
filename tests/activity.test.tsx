import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AgentActivity } from "@/components/studio/activity";
import { LanguageProvider } from "@/components/language";
import { parseEvent } from "@/lib/agents/http";
import {
  answeredAlready,
  updateActivity,
  type Activity,
  type ActivityEvent,
} from "@/lib/domain/activity";
import type { Language } from "@/lib/domain/types";

const step = (agent: string, depends_on: string[] = []) => ({
  id: agent,
  agent,
  task: `Tugas ${agent}.`,
  tools: [],
  depends_on,
});
const search = (call_id: string, query: string, round: number) => ({
  type: "tool_call",
  call_id,
  step_id: "nara",
  agent: "nara",
  tool: "web_search",
  input: { query, language: "id", round },
});
const result = (call_id: string, status: string, summary: string) => ({
  type: "tool_result",
  call_id,
  agent: "nara",
  tool: "web_search",
  status,
  summary,
  result_count: 0,
  cached: false,
});

function play(lines: object[], end?: ActivityEvent): Activity {
  const events = lines.map((line) => parseEvent(JSON.stringify(line)) as ActivityEvent);
  return [...events, ...(end ? [end] : [])].reduce((now, event) => updateActivity(now, event), {
    steps: [],
    calls: [],
    live: true,
  } as Activity);
}

const PLAN = { type: "plan", agents: ["lumi", "nara"], reason: "r", steps: [step("lumi"), step("nara", ["lumi"])] };
const NARA = [PLAN, { type: "agent_started", agent: "lumi" }, { type: "message", author: "lumi", body: "x" }, { type: "agent_started", agent: "nara" }];

const show = (activity: Activity, language: Language = "id") =>
  renderToStaticMarkup(
    <LanguageProvider language={language}>
      <AgentActivity activity={activity} spokenIn="id" />
    </LanguageProvider>,
  );

describe("agent activity", () => {
  it("follows the plan from waiting to done", () => {
    const status = (lines: object[]) => play(lines).steps.map((s) => s.status);
    expect(status([PLAN])).toEqual(["waiting", "waiting"]);
    expect(status(NARA)).toEqual(["done", "working"]);
    expect(show(play([PLAN]))).toContain("Mulai setelah Lumi.");
  });

  it("shows searches, repeated searches and their outcome", () => {
    const html = show(
      play([
        ...NARA,
        search("t1", "cetakan laut", 1),
        result("t1", "empty", "Tidak ada pembanding baru dengan harga."),
        search("t2", "poster perahu", 2),
        result("t2", "ok", "3 pembanding baru dengan harga."),
        search("t3", "ilustrasi pantai", 2),
      ]),
    );
    expect(html).toMatch(/Nara mencari: <q[^>]*>cetakan laut/);
    expect(html).toMatch(/Nara mencari lagi: <q[^>]*>poster perahu/);
    expect(html).toContain("3 pembanding baru dengan harga.");
    expect(html).toContain("Sedang berjalan");
  });

  it("shows a failed search, and what was open when the run stopped", () => {
    const failed = play(
      [...NARA, search("t1", "a", 1), result("t1", "error", "Pencarian gagal."), search("t2", "b", 1)],
      { type: "failed" },
    );
    expect(failed.steps.map((s) => s.status)).toEqual(["done", "failed"]);
    const html = show(failed, "en");
    expect(html).toMatch(/text-danger"><span lang="id">Pencarian gagal\./);
    expect(html).toContain("Stopped before it finished.");
    expect(html).not.toContain("In progress");
  });

  it("counts agents who already answered as done when a run is resumed", () => {
    const answered = answeredAlready([{ author: "nara" }, { author: "artist" }, { author: "lumi" }]);
    const plan = parseEvent(JSON.stringify(PLAN)) as ActivityEvent;
    const { steps } = updateActivity({ steps: [], calls: [], live: true }, plan, answered);
    expect(steps.map((s) => s.status)).toEqual(["done", "waiting"]);
  });

  it("drops malformed steps and calls", () => {
    expect(parseEvent('{"type":"plan","steps":[{"id":"x","agent":"intruder"},null]}')).toMatchObject({
      steps: [],
    });
    expect(parseEvent('{"type":"tool_call","agent":"nara"}')).toBeNull();
  });
});
