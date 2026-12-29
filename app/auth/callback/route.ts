import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/auth-paths";
import { supabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";

/** Target of the confirmation link in the sign-up email. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (supabaseEnv && code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const next = safeNext(request.nextUrl.searchParams.get("next"));
      return NextResponse.redirect(new URL(next, request.url));
    }
  }
  return NextResponse.redirect(new URL("/login?error=link", request.url));
}
