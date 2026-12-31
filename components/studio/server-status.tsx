"use client";

import { useEffect } from "react";
import { useText } from "@/components/language";
import { buttonClass } from "@/components/ui";
import type { ServerHealth, ServerState } from "@/lib/agents/health";
import { useServerState, useStudio } from "./provider";

/** Wakes the agent service when the studio opens, and says so while that takes time. */
export function ServerStatus() {
  const { server } = useStudio().studio;
  const state = useServerState();
  useEffect(() => {
    wake(server);
  }, [server]);
  return <ServerNotice state={state} onRetry={() => wake(server)} />;
}

// A failure is already visible as the "unavailable" state.
const wake = (server: ServerHealth | null) => void server?.ready().catch(() => {});

export function ServerNotice({ state, onRetry }: { state: ServerState; onRetry: () => void }) {
  const { t } = useText();
  const shown = state === "waking" || state === "unavailable";
  return (
    // Always present, so screen readers announce the text when it appears.
    <div role="status" className="no-print">
      {shown && (
        <div className="border-b border-ink bg-surface">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 text-sm sm:px-8">
            <p className={state === "unavailable" ? "text-danger" : "font-medium"}>{t.server[state]}</p>
            {state === "unavailable" && (
              <button type="button" onClick={onRetry} className={buttonClass("secondary")}>
                {t.tryAgain}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
