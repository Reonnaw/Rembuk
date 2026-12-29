import { expect, it } from "vitest";
import { safeNext } from "@/lib/auth-paths";

it("only returns to pages inside the studio after sign-in", () => {
  expect(safeNext("/studio/new?artwork=1")).toBe("/studio/new?artwork=1");
  for (const next of [
    null,
    "",
    "/",
    "/studio-elsewhere",
    "//evil.test/studio",
    "/\\evil.test/studio",
    "https://evil.test/studio",
    "javascript:alert(1)",
    "/studio/../login",
    "http://[",
  ]) {
    expect(safeNext(next)).toBe("/studio");
  }
});
