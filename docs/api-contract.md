# Agent API contract

The website calls two endpoints on `NEXT_PUBLIC_API_URL`. The client is `lib/agents/http.ts`, and the
types are in `lib/agents/types.ts` and `lib/domain/types.ts`.

## Both requests

- `POST` with `Content-Type: application/json`.
- `Authorization: Bearer <Supabase access token>`. Verify it against the project's signing keys, and
  check that `discussion.user_id` equals the token's `sub`. The header is missing when the website
  runs without Supabase.
- The browser calls the API directly, so allow the website's origin in CORS, with the headers
  `Authorization` and `Content-Type`.

```json
{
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

- `objective`: `artwork_evaluation`, `creative_development`, `market_analysis` or
  `prepare_for_selling`.
- `messages`: the whole discussion, oldest first. The last message by `artist` is the open request.
  With no artist message, this is the first round.
- `requested_agents`: agents the artist asked for by name. When empty, the Orchestrator decides.
- `image_url`: a signed link that expires after one hour, or a `data:` URL without Supabase. Accept
  only your own Supabase host and `data:`, so the service cannot be pointed at internal addresses.

The website stores messages and reports. The API does not need to write to the database.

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
| `plan` | Adds the agents to the room and shows the reason |
| `agent_started` | Shows that agent as working |
| `message` | Saved and shown. `author` is an agent or `orchestrator`. Messages by `artist` are ignored. |
| `error` | Stops the run and shows `detail` |
| `done` | Hands the turn to the artist. A stream that ends without it counts as failed. |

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

## Errors

Any status outside 200 to 299 is shown as a failed run or report, with the option to try again.
