import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { ListingPage } from "@/components/public-listing";
import { readPublicListing } from "@/lib/public-listing";

const ID = "11111111-2222-4333-8444-555555555555";
const ENV = { url: "https://project.test", key: "publishable" };
const payload = {
  artwork_id: "art",
  image_sha256: "0".repeat(64),
  language: "id",
  artist_name: "Ayu",
  title: "Pasang",
  description: "<script>alert(1)</script>",
  tags: [],
  product_type: "print",
  license: "Pribadi.",
  price: { amount: "150000", currency: "IDR" },
  contact: "https://toko.example/ayu",
  is_mock: false,
};

function respond(rows: unknown, status = 200) {
  const calls: { url: URL; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: new URL(String(url)), init });
    return new Response(JSON.stringify(rows), { status });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe("public listing", () => {
  it("reads one published listing without a cache and without user_id", async () => {
    const calls = respond([{ id: ID, payload, image_path: "copy.jpg", status: "published" }]);
    const listing = await readPublicListing(ID, ENV);
    expect(listing?.imageUrl).toBe(
      "https://project.test/storage/v1/object/public/listing-images/copy.jpg",
    );
    const { url, init } = calls[0];
    expect(url.searchParams.get("status")).toBe("eq.published");
    expect(url.searchParams.get("select")).not.toMatch(/\*|user_id/);
    expect(init.cache).toBe("no-store");
  });

  it("finds nothing for a withdrawn or malformed ID, and reports a failed read", async () => {
    const calls = respond([]);
    expect(await readPublicListing(ID, ENV)).toBeNull();
    expect(await readPublicListing("not-an-id", ENV)).toBeNull();
    expect(calls).toHaveLength(1);
    respond({ message: "down" }, 400);
    await expect(readPublicListing(ID, ENV)).rejects.toThrow("down");
  });

  it("shows text as text and marks the contact link as untrusted", async () => {
    respond([{ id: ID, payload, image_path: null, status: "published" }]);
    const listing = (await readPublicListing(ID, ENV))!;
    const html = renderToStaticMarkup(
      <LanguageProvider language="en">
        <ListingPage listing={listing} />
      </LanguageProvider>,
    );
    expect(html).not.toContain("<script>");
    expect(html).toContain('rel="nofollow noopener noreferrer"');
    expect(html).toContain("IDR 150,000");
    expect(html).not.toContain("mock data");
  });
});
