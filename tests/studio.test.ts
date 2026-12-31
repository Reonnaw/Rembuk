import { describe, expect, it, vi } from "vitest";
import { createScriptedAgentApi } from "@/lib/agents/scripted";
import type { AgentApi } from "@/lib/agents/types";
import type { Language, Objective } from "@/lib/domain/types";
import { createLocalStore, memoryKeyValue } from "@/lib/store/local";
import { createStudio } from "@/lib/studio";
import { simulatedWeb3Service } from "@/lib/web3/simulated";

const measure = async () => ({
  brightness: 30,
  contrast: 20,
  warmth: -8,
  focus: "upper left" as const,
  quietAreas: 5,
});
const scripted = createScriptedAgentApi({ measure, pauseMs: 0 });

async function setup({
  agents = scripted,
  objective = "artwork_evaluation" as Objective,
  language = "en" as Language,
  serverHash = undefined as ((id: string) => Promise<string>) | undefined,
} = {}) {
  vi.stubGlobal("FileReader", class {
    result = "data:image/png;base64,YWJj";
    onload = () => {};
    readAsDataURL() {
      queueMicrotask(() => this.onload());
    }
  });
  const web3 = {
    ...simulatedWeb3Service,
    mintArtwork: vi.fn(simulatedWeb3Service.mintArtwork),
  };
  const studio = createStudio({
    store: createLocalStore(memoryKeyValue()),
    agents,
    web3,
    serverHash,
  });
  const artwork = await studio.addArtwork({
    title: "Low Tide",
    description: "",
    file: new File(["abc"], "low-tide.png", { type: "image/png" }),
    width: 1600,
    height: 1200,
  });
  const { id } = await studio.startSession(artwork.id, {
    objective,
    intention: "Loneliness, not calm.",
    desired_outcome: "Sell prints.",
    language,
  });
  return {
    studio,
    web3,
    artwork,
    id,
    discussion: async () => (await studio.store.get("discussions", id))!,
    authors: async () =>
      (await studio.store.list("agent_messages", { discussion_id: id })).map((m) => m.author),
  };
}

describe("discussion", () => {
  it("runs only the agents the objective needs", async () => {
    const evaluation = await setup();
    await evaluation.studio.run(evaluation.id);
    expect(await evaluation.authors()).toEqual(["lumi", "rana", "orchestrator"]);
    expect((await evaluation.discussion()).status).toBe("awaiting_artist");

    const selling = await setup({ objective: "prepare_for_selling" });
    await selling.studio.run(selling.id);
    expect(await selling.authors()).toEqual(["lumi", "rana", "nara", "kavi", "orchestrator"]);
  });

  it("runs once when two callers start it together", async () => {
    const { studio, id, authors } = await setup();
    await Promise.all([studio.run(id), studio.run(id)]);
    expect(await authors()).toEqual(["lumi", "rana", "orchestrator"]);
  });

  it("sends an artist note to the agent they name and adds that agent to the room", async () => {
    const { studio, id, authors, discussion } = await setup();
    await studio.run(id);
    await studio.say(id, "Who would want this?", ["nara"]);
    await studio.run(id);
    expect((await authors()).slice(3)).toEqual(["artist", "nara", "orchestrator"]);
    expect((await discussion()).agents).toEqual(["lumi", "rana", "nara"]);
  });

  it("keeps finished replies when a run fails, and picks up from there", async () => {
    let broken = true;
    const flaky: AgentApi = {
      ...scripted,
      async *runDiscussion(input) {
        for await (const event of scripted.runDiscussion(input)) {
          if (broken && event.type === "agent_started" && event.agent === "rana") {
            throw new Error("offline");
          }
          yield event;
        }
      },
    };
    const { studio, id, authors, discussion } = await setup({ agents: flaky });
    await expect(studio.run(id)).rejects.toThrow("offline");
    expect((await discussion()).status).toBe("failed");
    expect(studio.isRunning(id)).toBe(false);

    broken = false;
    await studio.requeue(id);
    await studio.run(id);
    expect(await authors()).toEqual(["lumi", "rana", "orchestrator"]);
  });
});

describe("language of a discussion", () => {
  const texts = async ({ studio, id }: Awaited<ReturnType<typeof setup>>) =>
    (await studio.store.list("agent_messages", { discussion_id: id })).map((m) => m.body);

  it("is stored at the start and used for every answer and the report", async () => {
    const started = await setup({ language: "id" });
    const { studio, id, discussion } = started;
    expect((await discussion()).language).toBe("id");
    await studio.run(id);
    expect((await texts(started))[0]).toContain("kiri atas");
    expect((await discussion()).plan_reason).toMatch(/^Evaluasi/);
    const report = await studio.createReport(id);
    expect(report.sections.find((s) => s.key === "strengths_weaknesses")!.lists[0].title).toBe(
      "Kekuatan",
    );
    await studio.rediscuss(report, report.recommendations[0].id, "Kenapa?");
    expect((await texts(started)).at(-1)).toMatch(/^Tentang rekomendasi ini/);
  });

  it("stays English for discussions saved before the choice existed", async () => {
    const run = vi.fn(scripted.runDiscussion);
    const { studio, id } = await setup({ agents: { ...scripted, runDiscussion: run } });
    await studio.store.update("discussions", id, { language: undefined });
    await studio.run(id);
    expect(run.mock.calls[0][0].language).toBe("en");
  });
});

describe("report and approval", () => {
  it("will not write a report before the agents have finished", async () => {
    const { studio, id } = await setup();
    await expect(studio.createReport(id)).rejects.toThrow();
  });

  it("starts every recommendation undecided and leaves the artwork alone when one is accepted", async () => {
    const { studio, id, artwork } = await setup({ objective: "prepare_for_selling" });
    await studio.run(id);
    const report = await studio.createReport(id);
    expect(report.sections).toHaveLength(9);
    expect(new Set(report.recommendations.map((r) => r.status))).toEqual(new Set(["pending"]));

    const copy = report.recommendations.find((r) => r.section === "product_description")!;
    await studio.decide(report, copy.id, { status: "accepted" });
    expect((await studio.latestReport(id))!.recommendations.find((r) => r.id === copy.id)!.status).toBe(
      "accepted",
    );
    expect(await studio.store.get("artworks", artwork.id)).toEqual(artwork);
  });

  it("marks sections as not covered when their agent was not called", async () => {
    const { studio, id } = await setup();
    await studio.run(id);
    const { sections } = await studio.createReport(id);
    expect(sections.find((s) => s.key === "market_insights")!.body).toBeNull();
    expect(sections.find((s) => s.key === "visual_analysis")!.body).not.toBeNull();
  });

  it("re-discusses with the agent who made the point, then versions the report", async () => {
    const { studio, id, authors } = await setup();
    await studio.run(id);
    const first = await studio.createReport(id);
    const rec = first.recommendations.find((r) => r.agent === "rana")!;
    await studio.rediscuss(first, rec.id, "Why grayscale?");
    await studio.run(id);
    expect((await authors()).slice(-3)).toEqual(["artist", "rana", "orchestrator"]);

    const second = await studio.createReport(id);
    expect(second.version).toBe(2);
    await expect(
      studio.decide(first, first.recommendations[0].id, { status: "accepted" }),
    ).rejects.toThrow("newer report");
  });
});

describe("verification", () => {
  const ABC = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
  const wallet = { address: "0x0", network: "simulation" };

  it("records whether the server confirmed the hash", async () => {
    const local = await setup();
    expect(await local.studio.registerFingerprint(local.artwork)).toMatchObject({
      hash: ABC,
      server_checked: false,
    });
    const checked = await setup({ serverHash: async () => ABC });
    expect((await checked.studio.registerFingerprint(checked.artwork)).server_checked).toBe(true);
  });

  it("registers nothing when browser and server disagree", async () => {
    const { studio, artwork } = await setup({ serverHash: async () => "0".repeat(64) });
    await expect(studio.registerFingerprint(artwork)).rejects.toThrow("different hashes");
    expect(await studio.store.list("artwork_hashes")).toEqual([]);
  });

  it("never puts a simulated wallet on a certificate", async () => {
    const { studio, artwork } = await setup();
    const hash = await studio.registerFingerprint(artwork);
    const certificate = await studio.issueCertificate(artwork, hash, "Ayu", wallet, "en");
    expect(certificate).toMatchObject({ artwork_title: "Low Tide", wallet_address: null });
  });

  it("does not reach the Web3 module without the artist's approval", async () => {
    const { studio, artwork, web3 } = await setup();
    const hash = await studio.registerFingerprint(artwork);
    const request = { name: "Low Tide", description: "", license: "CC BY 4.0", wallet };
    await expect(studio.mint(artwork, hash, { ...request, approved: false })).rejects.toThrow(
      "approval",
    );
    expect(web3.mintArtwork).not.toHaveBeenCalled();
    expect(await studio.mint(artwork, hash, { ...request, approved: true })).toMatchObject({
      simulated: true,
    });
  });
});
