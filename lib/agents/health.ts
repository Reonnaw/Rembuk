import { AppError } from "@/lib/errors";

const TIMEOUT_MS = 3_000;
const RETRY_MS = 3_000;
const GIVE_UP_MS = 120_000;

export type ServerState = "unknown" | "waking" | "ready" | "unavailable";

/** A free host puts the service to sleep. This wakes it and says when it answers. */
export interface ServerHealth {
  state(): ServerState;
  subscribe(listener: () => void): () => void;
  /** Resolves once the service answers, and throws after two minutes. Callers share one attempt. */
  ready(): Promise<void>;
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The host may answer 200 with its own waiting page, so the name of the service is checked too. */
async function answers(baseUrl: string) {
  try {
    const response = await fetch(`${baseUrl}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return response.status === 200 && (await response.json())?.service === "rembuk-backend";
  } catch {
    return false;
  }
}

export function createServerHealth(baseUrl: string): ServerHealth {
  const listeners = new Set<() => void>();
  let state: ServerState = "unknown";
  let attempt: Promise<void> | null = null;

  function show(next: ServerState) {
    if (next === state) return;
    state = next;
    listeners.forEach((listener) => listener());
  }

  async function wait() {
    const giveUp = Date.now() + GIVE_UP_MS;
    // After a failure, the retry is visible at once. Otherwise only a missing answer is.
    if (state === "unavailable") show("waking");
    while (!(await answers(baseUrl))) {
      if (Date.now() >= giveUp) {
        show("unavailable");
        throw new AppError((t) => t.serverUnavailable);
      }
      show("waking");
      await pause(RETRY_MS);
    }
    show("ready");
  }

  return {
    state: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    ready: () =>
      (attempt ??= wait().finally(() => {
        attempt = null;
      })),
  };
}
