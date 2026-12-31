import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { ServerNotice } from "@/components/studio/server-status";
import { createServerHealth } from "@/lib/agents/health";
import { createScriptedAgentApi } from "@/lib/agents/scripted";
import { memoryKeyValue, createLocalStore } from "@/lib/store/local";
import { createStudio } from "@/lib/studio";
import { simulatedWeb3Service } from "@/lib/web3/simulated";

const READY = JSON.stringify({ status: "ready", service: "rembuk-backend" });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function serve(respond: (call: number) => Response) {
  const fetch = vi.fn(async () => respond(fetch.mock.calls.length));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("server health", () => {
  it("is ready at once when the service answers", async () => {
    serve(() => new Response(READY));
    const server = createServerHealth("https://api.test");
    const seen: string[] = [];
    server.subscribe(() => seen.push(server.state()));
    await server.ready();
    expect(seen).toEqual(["ready"]);
  });

  it("keeps asking while the host shows its own page, with one attempt for all callers", async () => {
    const fetch = serve((call) =>
      call === 1 ? new Response("<html>") : call === 2 ? new Response("{}") : call === 3 ? new Response(READY, { status: 503 }) : new Response(READY),
    );
    const server = createServerHealth("https://api.test");
    const both = Promise.all([server.ready(), server.ready()]);
    await vi.advanceTimersByTimeAsync(0);
    expect(server.state()).toBe("waking");
    await vi.advanceTimersByTimeAsync(9_000);
    await both;
    expect(server.state()).toBe("ready");
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("gives up after two minutes and can be asked again", async () => {
    let up = false;
    serve(() => new Response(up ? READY : "", { status: up ? 200 : 502 }));
    const server = createServerHealth("https://api.test");
    const failed = expect(server.ready()).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(117_000);
    expect(server.state()).toBe("waking");
    await vi.advanceTimersByTimeAsync(6_000);
    await failed;
    expect(server.state()).toBe("unavailable");
    up = true;
    await server.ready();
    expect(server.state()).toBe("ready");
  });

  it("leaves the discussion queued until the server is ready", async () => {
    let wake = () => {};
    const agents = createScriptedAgentApi({ pauseMs: 0 });
    const run = vi.spyOn(agents, "runDiscussion");
    const store = createLocalStore(memoryKeyValue());
    const studio = createStudio({
      store,
      agents,
      web3: simulatedWeb3Service,
      server: {
        state: () => "waking",
        subscribe: () => () => {},
        ready: () => new Promise<void>((resolve) => (wake = resolve)),
      },
    });
    const { id } = await store.insert("discussions", {
      artwork_id: "missing",
      objective: "artwork_evaluation",
      intention: "a",
      desired_outcome: "b",
      status: "queued",
      agents: [],
      plan_reason: null,
      language: "id",
    });
    const started = studio.run(id).catch(() => "failed later");
    await vi.advanceTimersByTimeAsync(1_000);
    expect((await store.get("discussions", id))?.status).toBe("queued");
    wake();
    await started;
    expect((await store.get("discussions", id))?.status).not.toBe("queued");
    expect(run).not.toHaveBeenCalled();
  });

  it("shows the texts of the contract, with a retry only at the end", () => {
    const html = (state: "ready" | "waking" | "unavailable", language: "id" | "en" = "id") =>
      renderToStaticMarkup(
        <LanguageProvider language={language}>
          <ServerNotice state={state} onRetry={() => {}} />
        </LanguageProvider>,
      );
    expect(html("ready")).not.toContain("<p");
    expect(html("waking")).toContain("Server sedang dibangunkan. Ini bisa memakan waktu sekitar satu menit.");
    expect(html("waking")).not.toContain("<button");
    expect(html("unavailable", "en")).toContain("The server cannot be reached. Try again later.");
    expect(html("unavailable")).toContain("Coba lagi</button>");
  });
});
