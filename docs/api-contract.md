# Agent API contract

The website calls the endpoints below on `NEXT_PUBLIC_API_URL`. The client is `lib/agents/http.ts`, and
the types are in `lib/agents/types.ts` and `lib/domain/types.ts`. The service is in `backend/`, and its
design is described in [ai-architecture.md](ai-architecture.md).

The website uses everything below except `GET /v1/proposals/{id}`. After a reload it reads the newest
proposal and the listings from Supabase, or from the browser in demo mode.

## Requests

- `POST` with `Content-Type: application/json`, unless noted otherwise.
- `Authorization: Bearer <Supabase access token>`. Verify it against the project's signing keys, and
  read the discussion with that token, so Row Level Security decides who owns it. `discussion.user_id`
  in the body proves nothing. The header is missing when the website runs without Supabase, and the
  service accepts that only in demo mode.
- The browser calls the API directly, so allow the website's origin in CORS, with the headers
  `Authorization` and `Content-Type`.

Body of `runs` and `reports`:

```json
{
  "language": "id",
  "artwork": { "id": "uuid", "title": "Low Tide", "description": null, "width": 1600, "height": 1200, "mime_type": "image/png" },
  "discussion": {
    "id": "uuid",
    "objective": "prepare_for_selling",
    "intention": "Loneliness, not calm.",
    "desired_outcome": "Sell a small print run.",
    "agents": ["lumi", "rana"]
  },
  "messages": [
    { "author": "lumi", "body": "...", "requested_agents": [], "market_notes": [] },
    { "author": "artist", "body": "Who would buy this?", "requested_agents": ["nara"], "market_notes": [] }
  ],
  "image_url": "https://..."
}
```

The objects carry every column of their table. The example leaves some out.

- `language`: `id` or `en`. The website sends the language the discussion was started in. Missing means
  `id`. The column `discussions.language` wins when it
  is set, so a discussion never changes language. The other endpoints take `?language=en` for error
  texts.
- `objective`: `artwork_evaluation`, `creative_development`, `market_analysis` or
  `prepare_for_selling`.
- `messages`: the whole discussion, oldest first. The last message by `artist` is the open request.
  With no artist message, this is the first round.
- `requested_agents`: agents the artist asked for by name. When empty, the Orchestrator decides.
- `image_url`: a signed link that expires after one hour, or a `data:` URL without Supabase. Accept
  only your own Supabase host and `data:`, so the service cannot be pointed at internal addresses.

The website stores messages and reports with the artist's session. The API writes only to
`agent_results`, `action_proposals`, `listings` and `search_cache`, and to the `listing-images` bucket.
Artists can read their own rows in the first three tables. They cannot write to any of them.

## POST /v1/discussions/{id}/runs

Responds with `application/x-ndjson`: one JSON object per line, sent as the work progresses.

```
{"type":"plan","agents":["lumi","nara"],"reason":"Nara needs Lumi's description first."}
{"type":"agent_started","agent":"lumi"}
{"type":"message","author":"lumi","body":"...","market_notes":[]}
{"type":"agent_started","agent":"nara"}
{"type":"message","author":"nara","body":"...","market_notes":[...]}
{"type":"message","author":"orchestrator","body":"..."}
{"type":"done"}
```

| Event | Effect on the website |
| --- | --- |
| `plan` | Adds the agents to the room and shows the reason. **New:** `steps` |
| `agent_started` | Shows that agent as working |
| `message` | Saved and shown. `author` is an agent or `orchestrator`. Messages by `artist` are ignored. |
| `error` | Stops the run and shows `detail`. **New:** `code`, `retryable`, `retry_after_s` |
| `done` | Hands the turn to the artist. A stream that ends without it counts as failed. |
| `tool_call` | **New.** An agent starts using a tool |
| `tool_result` | **New.** The outcome: `ok`, `empty` or `error`. `call_id` matches the call. |
| `action_proposed` | **New.** Kavi proposes a listing. Nothing is published. |

The new events and fields in full:

```
{"type":"plan","agents":["lumi"],"reason":"Lumi describes the work.","steps":[{"id":"lumi","agent":"lumi","task":"Describe the work.","tools":["read_image"],"depends_on":[]}]}
{"type":"tool_call","call_id":"t1","step_id":"nara","agent":"nara","tool":"web_search","input":{"query":"sea illustration print","language":"en","round":1}}
{"type":"tool_result","call_id":"t1","agent":"nara","tool":"web_search","status":"ok","summary":"4 listings with an asking price.","result_count":4,"cached":false}
{"type":"action_proposed","agent":"kavi","proposal":{"id":"9b2f0c1e-0000-4000-8000-000000000000","action":"publish_listing","status":"proposed","payload":{"artwork_id":"33333333-3333-3333-3333-333333333333","image_sha256":"0000000000000000000000000000000000000000000000000000000000000000","language":"en","artist_name":"Ayu","title":"Low Tide","description":"...","tags":["sea"],"product_type":"print","license":"Personal use only.","price":null,"contact":null,"is_mock":false},"payload_hash":"0000000000000000000000000000000000000000000000000000000000000000","price_range":null,"expires_at":"2026-01-08T09:00:00Z","contact_notice":"This contact will be public on the listing page. Anyone can see and save it."}}
{"type":"error","detail":"The AI service is busy or unavailable.","code":"llm_unavailable","retryable":true,"retry_after_s":60}
```

Clients must skip event types and fields they do not know. Blank lines are sent while the agents work,
to keep the connection open.

When the artist has not said what kind of product they want to sell, Lumi and Rana answer first. The
Orchestrator then asks for the product type in a normal `message`. Nara and Kavi continue after the
artist's reply.

After a failed run the artist can continue. The next request then already contains the replies that
were saved, so agents who have answered the open request can be skipped.

### Market notes

```json
[
  {
    "kind": "retrieved",
    "text": "...",
    "source_title": "...",
    "source_url": "https://...",
    "retrieved_at": "2026-01-01T09:00:00Z"
  },
  { "kind": "hypothesis", "text": "..." }
]
```

A `retrieved` note without an http(s) source and a valid time is shown as a hypothesis.

Prices are asking prices, never sale prices. A price range needs at least three listings with a readable
price, the same product type and the same currency. With fewer, the listings are shown without a range.

## POST /v1/discussions/{id}/reports

Responds with JSON.

```json
{
  "sections": [
    { "key": "visual_analysis", "body": "..." },
    { "key": "strengths_weaknesses", "body": "...", "lists": [{ "title": "Strengths", "items": ["..."] }] },
    { "key": "market_insights", "body": "...", "market_notes": [] }
  ],
  "recommendations": [{ "section": "improvements", "agent": "rana", "text": "..." }]
}
```

- Section keys, in display order: `overview`, `visual_analysis`, `artistic_evaluation`,
  `strengths_weaknesses`, `improvements`, `audience`, `market_insights`, `business`,
  `product_description`.
- Leave out sections nobody covered. The website marks them as not covered.
- Put the product description itself in a recommendation with section `product_description`. Once the
  artist approves it, it is offered as the NFT description.
- Decisions are not part of the response. Every recommendation starts undecided, whatever the API
  sends.

## Listings

"Published" means a public page on REMBUK that opens without signing in. There is no payment and no
outside marketplace.

| Endpoint | Body | Result |
| --- | --- | --- |
| `GET /v1/proposals/{id}` | None | The proposal |
| `POST /v1/proposals/{id}/revisions` | Any of `artist_name`, `title`, `description`, `tags`, `product_type`, `license`, `price`, `contact` | `201` and a **new** proposal with a new hash |
| `POST /v1/proposals/{id}/approve` | `payload_hash` | The proposal, `approved` |
| `POST /v1/proposals/{id}/reject` | None | The proposal, `rejected` |
| `POST /v1/listings` | `proposal_id`, `payload_hash` | The listing |
| `POST /v1/listings/{id}/withdraw` | None | The listing, `withdrawn` |

- Show the complete `payload` before the artist approves it, and send the `payload_hash` of exactly the
  version on screen.
- Agents never set a price. The artist adds one with a revision:
  `{"price": {"amount": "150000", "currency": "IDR"}}`.
- The artist also adds `contact` with a revision: exactly one `https://` link or one email address.
  Without it, approving fails with `contact_missing`. It is part of the locked content. Neither the agents
  nor the backend fill it in, so do not suggest the account's email without asking.
- Show `contact_notice` next to the contact field **before** the artist approves. It says that the contact
  becomes public, in the language of the listing.
- Every revision closes the previous version, including its approval. After a `409` with
  `proposal_changed`, load the newest proposal from `action_proposals` and show it again.
- An approval is valid for 24 hours. Publishing twice returns the same listing.
- An artwork has at most one published listing.
- Label the page as an example when `payload.is_mock` is true.

### Public page

The page reads Supabase directly with the publishable key, so it also works while the API sleeps:

```ts
const { data } = await supabase
  .from("listings")
  .select("id, payload, image_path, status, published_at")
  .eq("id", id)
  .eq("status", "published")
  .maybeSingle();
```

Name the columns: `select("*")` is refused, because `user_id` is not readable. Do not cache the page, so a
withdrawn listing disappears at once. The image is a reduced copy in a public bucket:

`{SUPABASE_URL}/storage/v1/object/public/listing-images/{image_path}`

The original stays private. `image_path` is null in demo mode.

`payload.contact` is a link when it starts with `https://`, and an email address otherwise. Add
`rel="nofollow noopener noreferrer"` to the link, and `mailto:` to the address.

## GET /health

Needs no token.

```json
{ "status": "ready", "service": "rembuk-backend", "mock_agents": true, "mocked": ["nara", "kavi"] }
```

`mock_agents` is true when at least one part is a mock. `mocked` names them.

On Render's free plan the service sleeps after 15 minutes without traffic and needs about a minute to
start. A sleeping service cannot report that itself, so the website works it out:

1. Call `/health` when the studio opens and before each run, with a timeout of 3 seconds.
2. Status 200 with `service` equal to `rembuk-backend` means ready. Check the body, because the host may
   answer with its own loading page.
3. Anything else, including a network or CORS error, means **waking up**. Show the text below and ask
   again every 3 seconds.
4. After 120 seconds, show that the service is unavailable, with a button to try again.

| State | `id` | `en` |
| --- | --- | --- |
| Waking up | Server sedang dibangunkan. Ini bisa memakan waktu sekitar satu menit. | The server is waking up. This can take about a minute. |
| Unavailable | Server belum bisa dihubungi. Coba lagi nanti. | The server cannot be reached. Try again later. |

Start the run only when the service is ready. The discussion then stays `queued` while the server wakes up.

## Errors

Any status outside 200 to 299 is shown as a failed run or report, with the option to try again.

The website shows `detail`, or the status number when there is none. `detail` is written for the artist, in the language of the discussion:

```json
{ "detail": "...", "code": "run_in_progress", "retryable": true }
```

| Status | Codes |
| --- | --- |
| 401 | `unauthorized` |
| 404 | `not_found`, also for items that belong to someone else |
| 409 | `run_in_progress`, `proposal_changed`, `not_approved`, `price_missing`, `contact_missing`, `listing_exists`, `image_changed` |
| 413, 422 | `request_too_large`, `invalid_request` |
| 500 to 504 | `internal_error`, `image_unavailable`, `preview_not_removed`, `storage_unavailable` |

The `error` event also uses `llm_unavailable`, `invalid_output` and `run_timeout`.
