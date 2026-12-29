import { createBrowserClient } from "@supabase/ssr";
import { supabaseEnv } from "@/lib/env";

export function createClient() {
  if (!supabaseEnv) throw new Error("Supabase is not configured.");
  return createBrowserClient(supabaseEnv.url, supabaseEnv.key);
}
