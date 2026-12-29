import { createClient } from "@supabase/supabase-js";
import { expect, it, vi } from "vitest";
import { createSupabaseStore } from "@/lib/store/supabase";

function storeAnswering(body: unknown, status = 200) {
  const fetch = vi.fn<typeof globalThis.fetch>(
    async () => new Response(JSON.stringify(body), { status }),
  );
  const client = createClient("https://project.test", "key", { global: { fetch } });
  const request = () => {
    const [url, init] = fetch.mock.calls[0];
    return { url: new URL(String(url)), method: init?.method };
  };
  return { store: createSupabaseStore(client, "user-1"), request };
}

it("changes a row only while it still has the expected status", async () => {
  const { store, request } = storeAnswering([]);
  const patch = { status: "running" as const };
  expect(await store.update("discussions", "d1", patch, { status: "queued" })).toBeNull();
  const { url, method } = request();
  expect(method).toBe("PATCH");
  expect(url.pathname).toBe("/rest/v1/discussions");
  expect(url.searchParams.get("id")).toBe("eq.d1");
  expect(url.searchParams.get("status")).toBe("eq.queued");
});

it("uploads originals into the artist's own folder", async () => {
  const { store, request } = storeAnswering({ Key: "k", path: "user-1/a1" });
  expect(await store.saveImage("a1", new Blob(["x"], { type: "image/png" }))).toBe("user-1/a1");
  expect(request().url.pathname).toBe("/storage/v1/object/artworks/user-1/a1");
});

it("passes database errors on", async () => {
  const { store } = storeAnswering({ message: "permission denied" }, 403);
  await expect(store.list("artworks")).rejects.toThrow("permission denied");
});
