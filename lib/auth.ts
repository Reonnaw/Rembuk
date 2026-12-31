import "server-only";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { DEMO_COOKIE } from "@/lib/auth-paths";
import { supabaseEnv } from "@/lib/env";
import { getText } from "@/lib/i18n/server";
import { createClient } from "@/lib/supabase/server";

export interface SessionUser {
  id: string;
  name: string;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  if (!supabaseEnv) {
    const name = (await cookies()).get(DEMO_COOKIE)?.value;
    return name ? { id: "demo", name } : null;
  }
  // getClaims compares the token's expiry with the clock, so it may only run at request time.
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data) return null;
  const { sub, email, user_metadata } = data.claims;
  return { id: sub, name: user_metadata?.display_name || email || (await getText()).artist };
}
