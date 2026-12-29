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
import { createHttpAgentApi } from "@/lib/agents/http";
import { createScriptedAgentApi } from "@/lib/agents/scripted";
import type { SessionUser } from "@/lib/auth";
import { apiUrl, supabaseEnv } from "@/lib/env";
import { browserKeyValue, createLocalStore } from "@/lib/store/local";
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
  if (!response.ok) throw new Error(`The server check failed. ${body.detail}`);
  return body.hash;
}

function buildStudio(user: SessionUser): Studio {
  const supabase = supabaseEnv && createClient();
  const accessToken = async () =>
    (await supabase?.auth.getSession())?.data.session?.access_token ?? null;
  return createStudio({
    store: supabase ? createSupabaseStore(supabase, user.id) : createLocalStore(browserKeyValue()),
    agents: apiUrl ? createHttpAgentApi(apiUrl, accessToken) : createScriptedAgentApi(),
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

/**
 * Loads data for a key. With `live`, it loads again whenever the studio changes
 * something and keeps showing the previous data meanwhile.
 */
export function useLoad<T>(key: string, loader: () => Promise<T>, { live = true } = {}) {
  const { studio } = useStudio();
  const version = useSyncExternalStore(
    live ? studio.subscribe : never,
    live ? studio.getVersion : () => 0,
    () => 0,
  );
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key });
  const load = useEffectEvent(loader);

  useEffect(() => {
    let current = true;
    load().then(
      (data) => current && setState({ key, data }),
      (error: Error) =>
        current &&
        setState((old) => ({ key, data: old.key === key ? old.data : undefined, error: error.message })),
    );
    return () => {
      current = false;
    };
  }, [key, version, attempt]);

  const shown = state.key === key ? state : { key };
  return { data: shown.data, error: shown.error, retry: () => setAttempt((n) => n + 1) };
}

/** Runs one action at a time and keeps its error message for display. */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>) {
    setPending(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Something went wrong. Try again.");
      return false;
    } finally {
      setPending(false);
    }
  }

  return { pending, error, run };
}
