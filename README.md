# REMBUK

Where art meets perspectives.

REMBUK is a studio for independent artists. You bring an artwork, four AI specialists discuss it
with you, and you decide which of their recommendations to keep. Afterwards you can register a file
fingerprint, issue a digital certificate and, if you want, prepare an NFT.

This repository holds the website, the Supabase schema and the agent backend (FastAPI, in `backend/`).
The backend answers with labelled mock data until the agents are written. The Web3 module is separate and connects through the
interface described below.

## Run it

Requires Node 22 or later and pnpm.

```bash
pnpm install
pnpm dev
```

Without any configuration the app runs in demo mode, so every screen can be tried right away. Copy
`.env.example` to `.env.local` to connect real services. The two connections are independent.

| Variable | When empty | When set |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Sign-in is a local cookie. Data stays in this browser (IndexedDB). | Supabase Auth, Postgres and Storage |
| `NEXT_PUBLIC_API_URL` | Scripted agents fill templates with your input and pixel measurements | Your FastAPI service |

The studio shows a notice while either part is in demo mode.

The interface is in Indonesian by default. The `ID | EN` button in every header saves the choice in the
`rembuk-language` cookie, and the browser's own language is ignored. Texts live in `lib/i18n/id.ts` and
`lib/i18n/en.ts`, and TypeScript fails when one of them misses a text. A discussion keeps the language it
was started in, stored in `discussions.language`, so `0002_agent_backend.sql` has to be applied before
new sessions can be saved in Supabase.

| Command | Does |
| --- | --- |
| `pnpm test` | Unit and integration tests |
| `pnpm typecheck` | Route types and TypeScript |
| `pnpm lint` | ESLint |
| `pnpm build` | Production build |

## Set up Supabase

1. Create a project and run the files in `supabase/migrations/` in order, in the SQL editor or with
   `supabase db push`. They create the tables, the policies, the private `artworks` bucket and the public
   `listing-images` bucket. Try new migrations on a development project first, after running the
   [migration tests](supabase/tests/README.md).
2. Under Authentication, URL Configuration, set the site URL and add
   `https://your-domain/auth/callback**` to the redirect list. Add the localhost address for
   development.
3. Put the project URL and the publishable key in `.env.local`, and in the Vercel project settings.

The website never uses the secret key. Every query runs with the artist's session, and Row Level Security
limits it to their own rows. Only `backend/app/repository.py` uses the key, for the four tables from
`0002_agent_backend.sql` and the `listing-images` bucket.

- Each table carries `user_id`, and foreign keys include it. A row cannot point at another artist's
  artwork or discussion.
- Column grants keep records append-only. Clients cannot rewrite a hash, a certificate, a message or
  the text of a report. They can update a discussion's status, the artist's decisions and a chain
  reference.
- Original files have no update or delete policy.

## How it fits together

```
app/                  routes, server actions, the session callback, /api/fingerprint
components/           screens and controls
lib/domain/           entities, status rules, report assembly, limitation texts
lib/studio.ts         runs discussions, reports, decisions and verification
lib/store/            StudioStore: Supabase or in-browser
lib/agents/           AgentApi: FastAPI client or scripted agents
lib/web3/             Web3Service: simulated until the live module is connected
supabase/migrations/  schema, policies, storage buckets
backend/              FastAPI service: agents, proposals, publishing
proxy.ts              session refresh and route protection
```

`lib/studio.ts` holds the rules and knows only the three interfaces, so each side can be replaced on
its own. Field names in `lib/domain/types.ts` match the database columns and the API payloads.

A discussion moves through `queued`, `running`, `awaiting_artist` and `reported`. A failed or
interrupted run goes back to `queued` and keeps the replies it already has. Each new report is a new
version, and decisions on older versions are closed.

## Connect the agent backend

See [backend/README.md](backend/README.md) to run it, [docs/api-contract.md](docs/api-contract.md) for the
endpoints, and [docs/ai-architecture.md](docs/ai-architecture.md) for the design (in Indonesian).

## Connect the Web3 module

Implement `Web3Service` from `lib/web3/types.ts` and change the export in `lib/web3/index.ts`:

```ts
export const web3Service: Web3Service = liveWeb3Service;
```

| Member | Called when | Must return |
| --- | --- | --- |
| `mode` | Always | `"live"`. This removes the simulation labels. |
| `connectWallet()` | The artist presses Connect wallet | Address and network |
| `registerHash(input)` | The artist records a fingerprint | Network and transaction reference |
| `mintArtwork(input)` | The artist has ticked all three approvals | The same, plus contract address and token ID |

Throw an `Error` with a readable message when something fails, for example when the artist declines
in the wallet. The message is shown next to the button. The app stores receipts in `artwork_hashes`
and `nft_assets`. If saving fails after a transaction, the artist gets the reference to keep.

`mintArtwork` receives the original file. IPFS upload, metadata and signing belong to the module.
Before registering a hash, compute it again from the stored file: `artwork_hashes` is written with
the artist's own session, so its content is a claim, not proof.

If the module needs a React provider, wrap `children` in `app/studio/layout.tsx`.

## Product limits in the interface

The texts are in `lib/domain/limitations.ts`, and `tests/limitations.test.tsx` checks that they
appear next to the features they qualify.

- AI critique is subjective.
- Market notes cannot guarantee a sale. Sourced findings and hypotheses are always listed apart, and
  a finding without a source link and a retrieval time counts as a hypothesis.
- A hash does not prove authorship or copyright.
- Owning an NFT does not transfer copyright, and royalties are not guaranteed.
- Nothing is changed, published or minted without the artist's approval of that step.

## Design

The interface borrows from museum wall labels and ledgers: hairline rules, titles in italics, tabular
figures. The four agents sit around the artwork, and the discussion is staged as a scene.

- `components/character.tsx` draws the agents as SVG after the character sheet: a standing figure with
  a tool, a bust, a portrait, and the poses for listening, thinking, speaking and disagreeing.
- `lib/domain/room.ts` turns the messages of a discussion into a pose per agent and one speech bubble.
- `components/logo.tsx` holds the logo: a picture frame that is also a speech bubble, with a kawung of
  four petals in the agents' colors. `app/icon.svg`, `app/favicon.ico` and `app/apple-icon.png` are the
  same drawing. Change them together.
- Motion is CSS only and lives in `app/globals.css`. Pages rise in when they open, sections follow the
  scroll, and everything stops for readers who ask for reduced motion.
- Libre Franklin, because Franklin Gothic is a common voice of museum labels.
- IBM Plex Mono only for hashes and IDs, where similar characters must be told apart.
- Navy marks the main action. Green marks provenance and Web3. Agent colors appear only on the
  agents, their names and the logo.
- Colors are defined once in `app/globals.css`. Do not set text in Nara's color on `--sunk`: the
  contrast is 4.26 to 1, below the 4.5 minimum.
