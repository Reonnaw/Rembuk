import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE } from "@/lib/auth-paths";
import { supabaseEnv } from "@/lib/env";

/** Refreshes the Supabase session and keeps signed-out visitors out of the studio. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  let signedIn = request.cookies.has(DEMO_COOKIE);

  if (supabaseEnv) {
    const supabase = createServerClient(supabaseEnv.url, supabaseEnv.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(list, headers) {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    });
    const { data } = await supabase.auth.getClaims();
    signedIn = data !== null;
  }

  const { pathname, search } = request.nextUrl;
  const inStudio = pathname === "/studio" || pathname.startsWith("/studio/");
  if (inStudio === signedIn) return response;

  const target = new URL(inStudio ? "/login" : "/studio", request.url);
  if (inStudio) target.searchParams.set("next", pathname + search);
  const redirect = NextResponse.redirect(target);
  // A refreshed session has to survive the redirect.
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = { matcher: ["/studio/:path*", "/login", "/register"] };
