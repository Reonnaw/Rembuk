export const DEMO_COOKIE = "rembuk-demo-name";

/** Accepts only paths inside the studio, so a crafted link cannot send people elsewhere after sign-in. */
export function safeNext(next: unknown): string {
  if (typeof next !== "string" || !URL.canParse(next, "http://internal")) return "/studio";
  const url = new URL(next, "http://internal");
  const inside = url.pathname === "/studio" || url.pathname.startsWith("/studio/");
  return url.origin === "http://internal" && inside ? url.pathname + url.search : "/studio";
}
