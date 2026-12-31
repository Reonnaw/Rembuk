"use client";

import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useText } from "@/components/language";
import { createServerHealth, type ServerState } from "@/lib/agents/health";
import { createHttpAgentApi } from "@/lib/agents/http";
import { createListingApi } from "@/lib/agents/listings";
import { createScriptedAgentApi } from "@/lib/agents/scripted";
import { createSender } from "@/lib/agents/service";
import type { SessionUser } from "@/lib/auth";
import { AppError, errorText } from "@/lib/errors";
import { apiUrl, supabaseEnv } from "@/lib/env";
import { browserKeyValue, createLocalStore } from "@/lib/store/local";
import { createLocalListingStore, createSupabaseListingStore } from "@/lib/store/listings";
import { createSupabaseStore } from "@/lib/store/supabase";
import { createStudio, type Studio } from "@/lib/studio";
import { createClient } from "@/lib/supabase/client";
import { web3Service } from "@/lib/web3";
import type { WalletConnection } from "@/lib/web3/types";

async function serverHash(artwork_id: string): Promise<string> {
  const response = await fetch("/api/fingerprint", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ artwork_id }),
  });
  const body = await response.json();
  if (!response.ok) throw new AppError((t) => t.serverCheck(body.detail));
  return body.hash;
}

function buildStudio(user: SessionUser): Studio {
  const supabase = supabaseEnv && createClient();
  const accessToken = async () =>
    (await supabase?.auth.getSession())?.data.session?.access_token ?? null;
  const kv = browserKeyValue();
  const send = apiUrl ? createSender(apiUrl, accessToken) : null;
  return createStudio({
    store: supabase ? createSupabaseStore(supabase, user.id) : createLocalStore(kv),
    agents: send ? createHttpAgentApi(send) : createScriptedAgentApi(),
    listings: send
      ? {
          api: createListingApi(send),
          store: supabase ? createSupabaseListingStore(supabase) : createLocalListingStore(kv),
        }
      : undefined,
    server: apiUrl ? createServerHealth(apiUrl) : null,
    web3: web3Service,
    serverHash: supabase ? serverHash : undefined,
  });
}

interface StudioContextValue {
  studio: Studio;
  user: SessionUser;
  wallet: WalletConnection | null;
  connectWallet: () => Promise<WalletConnection>;
}

const StudioContext = createContext<StudioContextValue | null>(null);

export function StudioProvider({ user, children }: { user: SessionUser; children: ReactNode }) {
  const [studio] = useState(() => buildStudio(user));
  const [wallet, setWallet] = useState<WalletConnection | null>(null);

  async function connectWallet() {
    const connection = await web3Service.connectWallet();
    setWallet(connection);
    return connection;
  }

  return (
    <StudioContext value={{ studio, user, wallet, connectWallet }}>{children}</StudioContext>
  );
}

export function useStudio() {
  const value = use(StudioContext);
  if (!value) throw new Error("useStudio must be used inside StudioProvider.");
  return value;
}

const never = () => () => {};

/** Whether the agent service answers. Always "ready" with the scripted agents. */
export function useServerState(): ServerState {
  const { server } = useStudio().studio;
  return useSyncExternalStore(
    server?.subscribe ?? never,
    server?.state ?? (() => "ready"),
    () => "unknown",
  );
}

/**
 * Loads data for a key. With `live`, it loads again whenever the studio changes
 * something and keeps showing the previous data meanwhile.
 */
export function useLoad<T>(key: string, loader: () => Promise<T>, { live = true } = {}) {
  const { studio } = useStudio();
  const { t } = useText();
  const version = useSyncExternalStore(
    live ? studio.subscribe : never,
    live ? studio.getVersion : () => 0,
    () => 0,
  );
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; data?: T; error?: unknown }>({ key });
  const load = useEffectEvent(loader);

  useEffect(() => {
    let current = true;
    load().then(
      (data) => current && setState({ key, data }),
      (error: unknown) =>
        current &&
        setState((old) => ({ key, data: old.key === key ? old.data : undefined, error })),
    );
    return () => {
      current = false;
    };
  }, [key, version, attempt]);

  const shown = state.key === key ? state : { key };
  const error = shown.error === undefined ? undefined : errorText(shown.error, t);
  return { data: shown.data, error, retry: () => setAttempt((n) => n + 1) };
}

/** Runs one action at a time and keeps its error message for display. */
export function useAction() {
  const { t } = useText();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<{ cause: unknown } | null>(null);

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setFailure(null);
    try {
      await action();
      return true;
    } catch (cause) {
      setFailure({ cause });
      return false;
    } finally {
      setPending(false);
    }
  }

  return {
    pending,
    error: failure && errorText(failure.cause, t),
    cause: failure?.cause,
    clear: () => setFailure(null),
    run,
  };
}
