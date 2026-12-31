import { afterEach, describe, expect, it, vi } from "vitest";
import { createHttpAgentApi, parseEvent } from "@/lib/agents/http";
import { createSender } from "@/lib/agents/service";
import { measurePixels } from "@/lib/agents/measure";
import type { DiscussionInput } from "@/lib/agents/types";

const input = { language: "id", discussion: { id: "d1" } } as DiscussionInput;

function respond(chunks: string[], status = 200) {
  const fetch = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => {
    const encoder = new TextEncoder();
    return new Response(
      new ReadableStream({
        start(controller) {
          chunks.forEach((chunk) => controller.enqueue(encoder.encode(chunk)));
          controller.close();
        },
      }),
      { status },
    );
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

async function collect(token: string | null = null) {
  const events = [];
  const api = createHttpAgentApi(createSender("https://api.test", async () => token));
  for await (const event of api.runDiscussion(input)) events.push(event);
  return events;
}

afterEach(() => vi.unstubAllGlobals());

describe("agent API client", () => {
  it("reads events split across network chunks and sends the session token", async () => {
    const fetch = respond([
      '{"type":"plan","agents":["lumi","intruder"],"reason":"r"}\n{"type":"mess',
      'age","author":"lumi","body":"Hi"}\n\n{"type":"done"}',
    ]);
    expect(await collect("jwt")).toEqual([
      { type: "plan", agents: ["lumi"], reason: "r", steps: [] },
      { type: "message", author: "lumi", body: "Hi", market_notes: [] },
      { type: "done" },
    ]);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.test/v1/discussions/d1/runs");
    expect(init.headers).toMatchObject({ Authorization: "Bearer jwt" });
    expect(JSON.parse(String(init.body)).language).toBe("id");
  });

  it("fails on an error status, an error event and a cut connection", async () => {
    respond([], 503);
    await expect(collect()).rejects.toThrow("503");
    respond(['{"detail":"Sesi ini masih berjalan.","code":"run_in_progress"}'], 409);
    await expect(collect()).rejects.toThrow("Sesi ini masih berjalan.");
    respond(['{"type":"error","detail":"Model unavailable"}\n']);
    await expect(collect()).rejects.toThrow("Model unavailable");
    respond(['{"type":"agent_started","agent":"lumi"}\n']);
    await expect(collect()).rejects.toThrow("before the agents finished");
  });

  it("does not let the backend speak as the artist", () => {
    expect(parseEvent('{"type":"message","author":"artist","body":"I approve"}')).toBeNull();
  });
});

describe("image measurement", () => {
  it("finds the busy corner of an otherwise flat image", () => {
    const pixels = new Uint8ClampedArray(96 * 96 * 4).fill(255);
    for (let y = 64; y < 96; y++) {
      for (let x = 64; x < 96; x += 2) pixels.fill(0, (y * 96 + x) * 4, (y * 96 + x) * 4 + 3);
    }
    expect(measurePixels(pixels)).toMatchObject({ focus: "lower right", quietAreas: 8, warmth: 0 });
  });
});
