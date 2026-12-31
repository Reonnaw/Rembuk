import { createClient } from "@supabase/supabase-js";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language";
import { ProposalCard } from "@/components/studio/listing-card";
import { ListingForm, readListing } from "@/components/studio/listing-form";
import { StudioProvider } from "@/components/studio/provider";
import { parseEvent } from "@/lib/agents/http";
import { createListingApi } from "@/lib/agents/listings";
import { ServiceError, createSender } from "@/lib/agents/service";
import {
  contactHref,
  parseAmount,
  parsePayload,
  parseProposal,
  type Listing,
  type ListingEdit,
  type Proposal,
} from "@/lib/domain/listing";
import type { Artwork, Discussion, Language } from "@/lib/domain/types";
import { formatMoney } from "@/lib/format";
import { messagesFor } from "@/lib/i18n";
import { createListingDesk, stateOf } from "@/lib/listings";
import { createLocalListingStore, createSupabaseListingStore } from "@/lib/store/listings";
import { memoryKeyValue } from "@/lib/store/local";

const HASH = "a".repeat(64);
const raw = {
  id: "p1",
  action: "publish_listing",
  status: "proposed",
  payload: {
    artwork_id: "art",
    image_sha256: "0".repeat(64),
    language: "id",
    artist_name: "Ayu",
    title: "Pasang",
    description: "Pantai yang sepi.",
    tags: ["laut", "sepi"],
    product_type: "print",
    license: "Hanya untuk pemakaian pribadi.",
    price: null,
    contact: null,
    is_mock: true,
  },
  payload_hash: HASH,
  price_range: null,
  expires_at: "2099-01-01T00:00:00Z",
};
const proposal = parseProposal(raw)!;
const filled: Proposal = {
  ...proposal,
  payload: { ...proposal.payload, price: { amount: "150000", currency: "IDR" }, contact: "ayu@toko.example" },
};
const listing: Listing = {
  id: "l1",
  status: "published",
  payload: filled.payload,
  payload_hash: HASH,
  image_path: "x.jpg",
  published_at: "2026-12-31T00:00:00Z",
};
const discussion = { id: "d1", artwork_id: "art" } as Discussion;
const artwork = { id: "art", title: "Pasang", description: null, image_path: "image/art", width: 8, height: 6 } as Artwork;

describe("reading a proposal", () => {
  it("accepts the event of the service and refuses an incomplete payload", () => {
    const line = (value: object) => JSON.stringify({ type: "action_proposed", agent: "kavi", proposal: value });
    expect(parseEvent(line(raw))).toMatchObject({ proposal: { id: "p1", payload_hash: HASH } });
    for (const change of [{ license: "" }, { price: { amount: "1e9", currency: "IDR" } }, { is_mock: undefined }]) {
      expect(parsePayload({ ...raw.payload, ...change })).toBeNull();
      expect(parseEvent(line({ ...raw, payload: { ...raw.payload, ...change } }))).toBeNull();
    }
  });

  it("reads amounts the way people type them", () => {
    const cases: [string, string | null][] = [
      ["150000", "150000"], ["150.000", "150000"], ["150,000", "150000"], ["12,50", "12.50"], ["12.5", "12.5"],
      ["1.250.000,50", "1250000.50"], ["1,250,000.50", "1250000.50"], ["1 250 000", "1250000"],
      ["", null], ["0", null], ["0,00", null], ["-5", null], ["Rp150", null], ["1250.000", null],
      ["1.250,000", null], ["1.2.3", null], ["1234567890123", null],
    ];
    for (const [typed, amount] of cases) expect(parseAmount(typed), typed).toBe(amount);
  });

  it("links only to one https address or one email", () => {
    expect(contactHref("https://toko.example/ayu")).toBe("https://toko.example/ayu");
    expect(contactHref("ayu@toko.example")).toBe("mailto:ayu@toko.example");
    for (const bad of ["http://toko.example", "javascript:alert(1)", "https://localhost", "https://a@b.example",
      "ayu@toko", "https://a.example https://b.example", 'https://a.example/"x', "a@b.example?bcc=c@d.example", "0812"]) {
      expect(contactHref(bad), bad).toBeNull();
    }
  });

  it("writes money in the language of the page", () => {
    expect(formatMoney({ amount: "150000", currency: "IDR" }, "id")).toBe("Rp150.000");
    expect(formatMoney({ amount: "150000", currency: "IDR" }, "en")).toBe("IDR 150,000");
    expect(formatMoney({ amount: "12.5", currency: "USD" }, "id")).toBe("USD 12,50");
  });
});

describe("listing form", () => {
  const form = (changes: Record<string, string> = {}) => {
    const data = new FormData();
    const values = { title: "Pasang", artist_name: "Ayu", description: "Pantai.", license: "Pribadi.",
      tags: "laut, , sepi, laut", product_type: "print", price: "150.000", currency: "IDR", contact: "ayu@toko.example" };
    for (const [key, value] of Object.entries({ ...values, ...changes })) data.set(key, value);
    return data;
  };

  it("requires a price and a contact", () => {
    expect(readListing(form({ price: "", contact: "" })).errors).toEqual({
      price: "priceMissing",
      contact: "contactMissing",
    });
    expect(readListing(form({ price: "gratis", contact: "0812" })).errors).toEqual({ price: "price", contact: "contact" });
    const { edit, errors } = readListing(form());
    expect(errors).toEqual({});
    expect(edit).toMatchObject({ price: { amount: "150000", currency: "IDR" }, tags: ["laut", "sepi"] });
  });

  it("shows the contact notice in the language of the listing and suggests no contact", () => {
    const html = renderToStaticMarkup(
      <LanguageProvider language="en">
        <ListingForm proposal={proposal} pending={false} error={null} onSave={() => {}} onCancel={() => {}} />
      </LanguageProvider>,
    );
    expect(html).toContain(messagesFor("id").listing.contactNotice);
    expect(html).toMatch(/name="contact"[^>]*value=""/);
  });
});

describe("approval card", () => {
  const card = (shown: Proposal, extra: Partial<ReturnType<typeof stateOf>> = {}, language: Language = "id") =>
    renderToStaticMarkup(
      <LanguageProvider language={language}>
        <StudioProvider user={{ id: "u", name: "Ayu" }}>
          <ProposalCard
            desk={{} as ReturnType<typeof createListingDesk>}
            discussion={discussion}
            artwork={artwork}
            running={false}
            state={{ ...stateOf(shown, [], Date.now()), ...extra, proposal: shown }}
          />
        </StudioProvider>
      </LanguageProvider>,
    );
  const t = messagesFor("id").listing;

  it("shows the whole payload and the image", () => {
    const html = card(filled);
    for (const text of ["Pasang", "Ayu", "Pantai yang sepi.", "laut, sepi", "Cetakan", filled.payload.license,
      "Rp150.000", "ayu@toko.example", t.mock, t.contactNotice, "<img"]) {
      expect(html).toContain(text);
    }
  });

  it("offers each step only after the one before", () => {
    const draft = card(proposal);
    expect(draft).toContain(t.missing);
    expect(draft).toContain(t.complete);
    expect(draft).not.toContain(`>${t.approve}<`);

    const ready = card(filled);
    expect(ready).toContain(`>${t.approve}<`);
    expect(ready).not.toContain(`>${t.publish}<`);

    const approved = card({ ...filled, status: "approved" });
    expect(approved).toContain(`>${t.publish}<`);
    expect(approved).not.toContain(`>${t.approve}<`);

    const live = card({ ...filled, status: "published" }, { listing });
    expect(live).toContain("/listing/l1");
    expect(live).toContain(t.withdraw);
    expect(live).not.toContain(`>${t.edit}<`);
  });

  it("cannot approve an expired proposal, and warns about another public page", () => {
    const html = card(filled, { expired: true, other: listing });
    expect(html).not.toContain(`>${t.approve}<`);
    expect(html).toContain(t.expired);
    expect(html).toContain(t.otherLive);
  });
});

describe("listing desk", () => {
  function setup(respond: (path: string) => unknown, status = 200) {
    const calls: { path: string; body: unknown }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const path = url.replace("https://api.test/v1/", "");
      calls.push({ path, body: init.body && JSON.parse(String(init.body)) });
      return new Response(JSON.stringify(respond(path)), { status });
    });
    const kv = memoryKeyValue();
    const changed = vi.fn();
    const open = () =>
      createListingDesk({
        api: createListingApi(createSender("https://api.test", async () => null)),
        store: createLocalListingStore(kv),
        changed,
      });
    return { calls, changed, open, desk: open() };
  }

  it("sends the hash of the version on screen and keeps the result after a reload", async () => {
    const { calls, desk, open } = setup((path) =>
      path.startsWith("listings") ? listing : { ...raw, payload: filled.payload, status: "approved" },
    );
    await desk.propose("d1", filled);
    await desk.approve("d1", filled, "id");
    expect((await open().load(discussion)).proposal?.status).toBe("approved");
    await desk.publish("d1", filled, "id");
    expect(calls).toEqual([
      { path: "proposals/p1/approve?language=id", body: { payload_hash: HASH } },
      { path: "listings?language=id", body: { proposal_id: "p1", payload_hash: HASH } },
    ]);
    const after = await open().load(discussion);
    expect(after).toMatchObject({ proposal: { status: "published" }, listing: { id: "l1" }, other: null });
  });

  it("replaces the proposal with the revision", async () => {
    const { desk } = setup(() => ({ ...raw, id: "p2", payload_hash: "b".repeat(64) }), 201);
    await desk.propose("d1", proposal);
    await desk.revise("d1", proposal, {} as ListingEdit, "en");
    expect((await desk.load(discussion)).proposal?.id).toBe("p2");
  });

  it("loads again when the proposal changed in the meantime", async () => {
    const { desk, changed } = setup(() => ({ detail: "Sudah berubah.", code: "proposal_changed" }), 409);
    const failure = await desk.approve("d1", filled, "id").catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(ServiceError);
    expect(failure).toMatchObject({ code: "proposal_changed", message: "Sudah berubah." });
    expect(changed).toHaveBeenCalled();
  });

  it("names the listing columns and filters by artwork, because foreign listings are readable", async () => {
    const urls: URL[] = [];
    const client = createClient("https://project.test", "key", {
      global: { fetch: async (url) => (urls.push(new URL(String(url))), new Response("[]")) },
    });
    const store = createSupabaseListingStore(client);
    await store.listings("art");
    await store.proposal("d1");
    expect(urls[0].searchParams.get("select")).not.toMatch(/\*|user_id/);
    expect(urls[0].searchParams.get("artwork_id")).toBe("eq.art");
    expect(urls[1].searchParams.get("discussion_id")).toBe("eq.d1");
    expect(urls[1].searchParams.get("order")).toBe("created_at.desc");
  });
});
