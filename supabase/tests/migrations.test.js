// Runs the migrations in an in-memory Postgres and checks who may do what. See README.md.
// The steps share one database and build on each other, so their order matters.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const folder = new URL("../migrations/", import.meta.url);
const db = new PGlite();

const ARTIST = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const ARTWORK = "33333333-3333-3333-3333-333333333333";
const DISCUSSION = "44444444-4444-4444-4444-444444444444";
const HASH_A = "a".repeat(64);
const HASH_B = "b".repeat(64);
const COMPLETE = {
  title: "x",
  price: { amount: "1", currency: "IDR" },
  contact: "halo@contoh.example",
};
const PUBLIC_COLUMNS = "id, payload, image_path, status, published_at";

// The parts of Supabase that the migrations rely on, including its generous default grants.
const SUPABASE = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (
    id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (bucket_id text, name text);
  create function storage.foldername(text) returns text[] language sql
    as $$ select string_to_array($1, '/') $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public
    grant execute on functions to anon, authenticated, service_role;
`;

const rows = async (sql, params) => (await db.query(sql, params)).rows;
const denied = (sql, message = "permission denied") =>
  assert.rejects(db.query(sql), (error) => {
    assert.ok(error.message.includes(message), `expected "${message}", got "${error.message}"`);
    return true;
  });

async function as(role, uid = "") {
  await db.exec(`reset role; set app.uid = '${uid}'; set role ${role}`);
}

const open = async (hash, { base = null, payload = COMPLETE, user = ARTIST } = {}) =>
  (
    await rows("select * from open_proposal($1, $2, $3, 'first_round', 'agent', $4, $5, null, $6)", [
      user,
      DISCUSSION,
      ARTWORK,
      payload,
      hash,
      base,
    ])
  )[0];
const approve = (id) =>
  rows("update action_proposals set status = 'approved', approved_at = now() where id = $1", [id]);
const publishSql = (id, hash, user = ARTIST) =>
  `select * from publish_listing('${user}', '${id}', '${hash}', 'x.jpg')`;

let first, second, third, listing;

before(async () => {
  await db.exec(SUPABASE);
  const files = readdirSync(folder)
    .filter((name) => name.endsWith(".sql"))
    .sort();
  assert.equal(files[0], "0001_studio.sql");
  await db.exec(readFileSync(new URL(files[0], folder), "utf8"));
  // Rows that exist before the later migrations run.
  await db.exec(`
    insert into auth.users values ('${ARTIST}', 'a@x.y', '{}'), ('${OTHER}', 'b@x.y', '{}');
    insert into artworks (id, user_id, image_path, mime_type, byte_size, width, height)
      values ('${ARTWORK}', '${ARTIST}', 'p', 'image/png', 1, 1, 1);
    insert into discussions (id, user_id, artwork_id, objective, intention, desired_outcome)
      values ('${DISCUSSION}', '${ARTIST}', '${ARTWORK}', 'market_analysis', 'i', 'o');
  `);
  for (const name of files.slice(1)) {
    await db.exec(readFileSync(new URL(name, folder), "utf8"));
  }
});

after(() => db.close());

test("old discussions stay English, new ones default to Indonesian, and neither can change", async () => {
  await as("authenticated", ARTIST);
  assert.deepEqual(await rows("select language from discussions"), [{ language: "en" }]);
  const created = await rows(`
    insert into discussions (artwork_id, objective, intention, desired_outcome)
    values ('${ARTWORK}', 'market_analysis', 'i', 'o') returning language`);
  assert.deepEqual(created, [{ language: "id" }]);
  await denied("update discussions set language = 'en'");
});

test("clients cannot write to the backend tables or call its functions", async () => {
  await as("authenticated", ARTIST);
  for (const table of ["agent_results", "action_proposals", "listings", "search_cache"]) {
    await denied(`insert into ${table} default values`);
    await denied(`update ${table} set ${table === "search_cache" ? "results" : "id"} = null`);
    await denied(`delete from ${table}`);
  }
  await denied("select * from search_cache");
  await denied(publishSql(DISCUSSION, HASH_A));
  await denied(
    `select open_proposal('${ARTIST}', '${DISCUSSION}', '${ARTWORK}', 'k', 'agent', '{}', '${HASH_A}', null)`,
  );
});

test("a proposal cannot point at someone else's discussion", async () => {
  await as("service_role");
  // Before any proposal is open, so the foreign key is what refuses it.
  await assert.rejects(open(HASH_A, { user: OTHER }), /foreign key/);
});

test("a revision replaces the open proposal", async () => {
  await as("service_role");
  first = await open(HASH_A);
  second = await open(HASH_B, { base: first.id });
  const found = await rows("select id, status from action_proposals");
  assert.equal(found.find((row) => row.id === first.id).status, "superseded");
  assert.equal(found.find((row) => row.id === second.id).status, "proposed");
  await assert.rejects(open(HASH_A, { base: first.id }), /proposal_changed/);
});

test("nobody can change the content of a proposal, not even the backend", async () => {
  await as("service_role");
  await denied("update action_proposals set payload = '{}'");
  await denied("update action_proposals set payload_hash = payload_hash");
});

test("publishing needs the owner, the exact hash and a recent approval", async () => {
  await as("service_role");
  await denied(publishSql(second.id, HASH_B), "not_approved");
  await denied("update action_proposals set status = 'approved'", "check constraint");
  await approve(second.id);
  await denied(publishSql(second.id, HASH_A), "proposal_changed");
  await denied(publishSql(second.id, HASH_B, OTHER), "not_found");
  await rows("update action_proposals set approved_at = now() - interval '25 hours' where id = $1", [
    second.id,
  ]);
  await denied(publishSql(second.id, HASH_B), "not_approved");
});

test("publishing copies the approved content once", async () => {
  await as("service_role");
  await approve(second.id);
  [listing] = await rows(publishSql(second.id, HASH_B));
  assert.equal(listing.status, "published");
  assert.deepEqual(listing.payload, COMPLETE);
  const [again] = await rows(publishSql(second.id, HASH_B));
  assert.equal(again.id, listing.id);
  await denied("update listings set payload = '{}'");
});

test("an artwork has one published listing", async () => {
  await as("service_role");
  third = await open(HASH_A, { base: second.id });
  await approve(third.id);
  await denied(publishSql(third.id, HASH_A), "listing_exists");
});

test("the public reads published listings without the owner's id", async () => {
  for (const [role, uid] of [["anon"], ["authenticated", OTHER]]) {
    await as(role, uid);
    const found = await rows(`select ${PUBLIC_COLUMNS} from listings`);
    assert.equal(found.length, 1);
    assert.equal(found[0].payload.contact, COMPLETE.contact);
    await denied("select user_id from listings");
    await denied("update listings set status = 'withdrawn'");
  }
  await as("anon");
  await denied("select * from action_proposals");
  await denied("select * from agent_results");
  await as("authenticated", OTHER);
  assert.deepEqual(await rows("select id from action_proposals"), []);
});

test("a withdrawn listing is visible only to its owner", async () => {
  await as("service_role");
  await rows("update listings set status = 'withdrawn', withdrawn_at = now()");
  await as("anon");
  assert.deepEqual(await rows(`select ${PUBLIC_COLUMNS} from listings`), []);
  await as("authenticated", OTHER);
  assert.deepEqual(await rows("select id from listings"), []);
  await as("authenticated", ARTIST);
  assert.deepEqual(await rows("select id, status from listings"), [
    { id: listing.id, status: "withdrawn" },
  ]);
  assert.equal((await rows("select id from action_proposals")).length, 3);
});

test("a price and a contact are required", async () => {
  await as("service_role");
  for (const [field, message] of [
    ["price", "price_missing"],
    ["contact", "contact_missing"],
  ]) {
    const missing = { ...COMPLETE };
    delete missing[field];
    for (const payload of [missing, { ...COMPLETE, [field]: null }]) {
      const proposal = await open(HASH_B, { payload });
      await approve(proposal.id);
      await denied(publishSql(proposal.id, HASH_B), message);
    }
  }
});
