import type { AgentApi, DiscussionInput } from "@/lib/agents/types";
import { answeredAlready, updateActivity, type Activity } from "@/lib/domain/activity";
import { AGENT_IDS } from "@/lib/domain/agents";
import { certificateReference, sha256Hex } from "@/lib/domain/fingerprint";
import { assembleReport } from "@/lib/domain/report";
import type {
  AgentId,
  Artwork,
  ArtworkHash,
  Certificate,
  Discussion,
  DiscussionStatus,
  Language,
  NftAsset,
  Objective,
  Report,
} from "@/lib/domain/types";
import { assertDiscussionMove, decide, type Decision } from "@/lib/domain/workflow";
import { AppError } from "@/lib/errors";
import { languageOf, messagesFor, type Messages } from "@/lib/i18n";
import { createListingDesk } from "@/lib/listings";
import type { ServerHealth } from "@/lib/agents/health";
import type { ListingApi } from "@/lib/agents/listings";
import type { ListingStore } from "@/lib/store/listings";
import type { StudioStore } from "@/lib/store/types";
import type { WalletConnection, Web3Service } from "@/lib/web3/types";

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export interface NewArtwork {
  title: string;
  description: string;
  file: File;
  width: number;
  height: number;
}

export interface NewSession {
  objective: Objective;
  intention: string;
  desired_outcome: string;
  /** The interface language at the start. The discussion keeps it. */
  language: Language;
}

export interface MintRequest {
  name: string;
  description: string;
  license: string;
  wallet: WalletConnection;
  /** Must come from an explicit confirmation by the artist. */
  approved: boolean;
}

export type Studio = ReturnType<typeof createStudio>;

export function createStudio({
  store,
  agents,
  web3,
  serverHash,
  listings,
  server = null,
}: {
  store: StudioStore;
  agents: AgentApi;
  web3: Web3Service;
  /** Hashes the stored file on the server. Absent when files never leave the browser. */
  serverHash?: (artworkId: string) => Promise<string>;
  /** Absent with the scripted agents, who never propose a listing. */
  listings?: { api: ListingApi; store: ListingStore };
  /** Absent with the scripted agents, who need no server. */
  server?: ServerHealth | null;
}) {
  const listeners = new Set<() => void>();
  const working = new Map<string, AgentId | null>();
  const activities = new Map<string, Activity>();
  let version = 0;
  const changed = () => {
    version++;
    listeners.forEach((listener) => listener());
  };

  const desk = listings ? createListingDesk({ ...listings, changed }) : null;

  async function need<T>(
    row: Promise<T | null>,
    missing: (t: Messages["errors"]) => string,
  ): Promise<T> {
    const found = await row;
    if (!found) throw new AppError(missing);
    return found;
  }

  async function move(discussion: Discussion, to: DiscussionStatus, patch: Partial<Discussion> = {}) {
    assertDiscussionMove(discussion.status, to);
    const moved = await store.update(
      "discussions",
      discussion.id,
      { ...patch, status: to },
      { status: discussion.status },
    );
    changed();
    return moved;
  }

  async function inputFor(discussion: Discussion): Promise<DiscussionInput> {
    const [artwork, messages] = await Promise.all([
      need(store.get("artworks", discussion.artwork_id), (t) => t.noArtwork),
      store.list("agent_messages", { discussion_id: discussion.id }),
    ]);
    return {
      language: languageOf(discussion),
      artwork,
      discussion,
      messages,
      image_url: await store.imageUrl(artwork.image_path),
    };
  }

  const getDiscussion = (id: string) => need(store.get("discussions", id), (t) => t.noDiscussion);

  /** The report being worked on. Decisions on older versions are closed. */
  async function latestReport(discussionId: string) {
    return (await store.list("reports", { discussion_id: discussionId })).reduce<Report | undefined>(
      (latest, report) => (latest && latest.version > report.version ? latest : report),
      undefined,
    );
  }

  async function say(discussionId: string, body: string, requested_agents: AgentId[]) {
    const discussion = await getDiscussion(discussionId);
    assertDiscussionMove(discussion.status, "queued");
    await store.insert("agent_messages", {
      discussion_id: discussionId,
      author: "artist",
      body: body.trim(),
      requested_agents,
      market_notes: [],
    });
    await move(discussion, "queued");
  }

  async function saveDecision(report: Report, recommendationId: string, decision: Decision) {
    const latest = await latestReport(report.discussion_id);
    if (latest?.id !== report.id) {
      throw new AppError((t) => t.newerReport);
    }
    // shortcut: rewrites the whole list, so two tabs deciding at the same instant can
    // lose one choice. Move recommendations to their own table if that becomes real.
    const recommendations = latest.recommendations.map((rec) =>
      rec.id === recommendationId ? decide(rec, decision, new Date().toISOString()) : rec,
    );
    await store.update("reports", report.id, { recommendations });
    changed();
  }

  return {
    store,
    listings: desk,
    server,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    getVersion: () => version,
    isRunning: (discussionId: string) => working.has(discussionId),
    speaking: (discussionId: string) => working.get(discussionId) ?? null,
    /** The latest run in this tab. Undefined after a reload, because it is not stored. */
    activity: (discussionId: string) => activities.get(discussionId),
    latestReport,

    async addArtwork({ title, description, file, width, height }: NewArtwork): Promise<Artwork> {
      const id = crypto.randomUUID();
      const image_path = await store.saveImage(id, file);
      return store.insert("artworks", {
        id,
        title: title.trim() || null,
        description: description.trim() || null,
        image_path,
        mime_type: file.type,
        byte_size: file.size,
        width,
        height,
      });
    },

    async startSession(artworkId: string, session: NewSession): Promise<Discussion> {
      const discussion = await store.insert("discussions", {
        artwork_id: artworkId,
        objective: session.objective,
        intention: session.intention.trim(),
        desired_outcome: session.desired_outcome.trim(),
        status: "queued",
        agents: [],
        plan_reason: null,
        language: session.language,
      });
      changed();
      return discussion;
    },

    say,

    /** Works through a queued discussion. Safe to call twice: only one caller gets the run. */
    async run(discussionId: string) {
      if ((await getDiscussion(discussionId)).status !== "queued") return;
      // The discussion stays queued while the server wakes up, so nothing is lost if it does not.
      await server?.ready();
      const queued = await getDiscussion(discussionId);
      if (queued.status !== "queued") return;
      const claimed = await move(queued, "running");
      if (!claimed) return;
      let discussion: Discussion = claimed;

      working.set(discussionId, null);
      let activity: Activity = { steps: [], calls: [], live: true };
      const track = (event: Parameters<typeof updateActivity>[1], answered?: Set<string>) => {
        activity = updateActivity(activity, event, answered);
        activities.set(discussionId, activity);
      };
      activities.delete(discussionId);
      changed();
      try {
        const input = await inputFor(discussion);
        const answered = answeredAlready(input.messages);
        for await (const event of agents.runDiscussion(input)) {
          track(event, answered);
          if (event.type === "plan") {
            const called = new Set([...discussion.agents, ...event.agents]);
            const patch = {
              agents: AGENT_IDS.filter((id) => called.has(id)),
              plan_reason: event.reason,
            };
            await store.update("discussions", discussionId, patch);
            discussion = { ...discussion, ...patch };
          } else if (event.type === "agent_started") {
            working.set(discussionId, event.agent);
          } else if (event.type === "action_proposed") {
            await desk?.propose(discussionId, event.proposal);
          } else if (event.type === "message") {
            await store.insert("agent_messages", {
              discussion_id: discussionId,
              author: event.author,
              body: event.body,
              requested_agents: [],
              market_notes: event.market_notes,
            });
            working.set(discussionId, null);
          }
          changed();
        }
        await move(discussion, "awaiting_artist");
      } catch (error) {
        track({ type: "failed" });
        await move(discussion, "failed").catch(() => null);
        throw error;
      } finally {
        working.delete(discussionId);
        changed();
      }
    },

    /** Puts a failed or interrupted discussion back in the queue. Finished replies are kept. */
    async requeue(discussionId: string) {
      await move(await getDiscussion(discussionId), "queued");
    },

    async createReport(discussionId: string): Promise<Report> {
      const discussion = await getDiscussion(discussionId);
      assertDiscussionMove(discussion.status, "reported");
      const { sections, recommendations } = assembleReport(
        await agents.createReport(await inputFor(discussion)),
      );
      const previous = await latestReport(discussionId);
      const report = await store.insert("reports", {
        discussion_id: discussionId,
        version: (previous?.version ?? 0) + 1,
        sections,
        recommendations,
      });
      await move(discussion, "reported");
      return report;
    },

    decide: saveDecision,

    /** Sends one recommendation back to the agent who made it. */
    async rediscuss(report: Report, recommendationId: string, question: string) {
      const rec = report.recommendations.find((r) => r.id === recommendationId);
      if (!rec) throw new AppError((t) => t.recommendationGone);
      if (!question.trim()) throw new AppError((t) => t.emptyQuestion);
      // Checked before the message goes out, saved after, so a refused message leaves the choice open.
      decide(rec, { status: "rediscuss" }, "");
      const { recommendation } = messagesFor(languageOf(await getDiscussion(report.discussion_id)));
      await say(report.discussion_id, `${recommendation.about(rec.text)}\n\n${question.trim()}`, [
        rec.agent,
      ]);
      await saveDecision(report, recommendationId, { status: "rediscuss" });
    },

    /** Hashes the stored original in the browser and, where possible, again on the server. */
    async registerFingerprint(artwork: Artwork): Promise<ArtworkHash> {
      const image = await store.readImage(artwork.image_path);
      const hash = await sha256Hex(await image.arrayBuffer());
      const checked = await serverHash?.(artwork.id);
      if (checked !== undefined && checked !== hash) {
        throw new AppError((t) => t.hashMismatch);
      }
      const row = await store.insert("artwork_hashes", {
        artwork_id: artwork.id,
        algorithm: "SHA-256",
        hash,
        server_checked: checked !== undefined,
        network: null,
        tx_ref: null,
        simulated: false,
      });
      changed();
      return row;
    },

    async issueCertificate(
      artwork: Artwork,
      hash: ArtworkHash,
      artist_name: string,
      wallet: WalletConnection | null,
      language: Language,
    ): Promise<Certificate> {
      const row = await store.insert("certificates", {
        artwork_id: artwork.id,
        hash_id: hash.id,
        reference: certificateReference(),
        artwork_title: artwork.title ?? messagesFor(language).untitled,
        artist_name: artist_name.trim(),
        wallet_address: web3.mode === "live" && wallet ? wallet.address : null,
      });
      changed();
      return row;
    },

    async recordOnChain(hash: ArtworkHash, wallet: WalletConnection) {
      const receipt = await web3.registerHash({
        artwork_id: hash.artwork_id,
        hash: hash.hash,
        wallet,
      });
      await keepReceipt(receipt.tx_ref, () =>
        store.update("artwork_hashes", hash.id, {
          network: receipt.network,
          tx_ref: receipt.tx_ref,
          simulated: web3.mode === "simulated",
        }),
      );
      changed();
    },

    async mint(artwork: Artwork, hash: ArtworkHash, request: MintRequest): Promise<NftAsset> {
      if (!request.approved) throw new AppError((t) => t.mintApproval);
      const { name, description, license, wallet } = request;
      const approved_at = new Date().toISOString();
      const receipt = await web3.mintArtwork({
        artwork_id: artwork.id,
        hash: hash.hash,
        wallet,
        name,
        description,
        license,
        image: await store.readImage(artwork.image_path),
        approved_at,
      });
      const row = await keepReceipt(receipt.tx_ref, () =>
        store.insert("nft_assets", {
          artwork_id: artwork.id,
          name,
          description,
          license,
          network: receipt.network,
          contract_address: receipt.contract_address,
          token_id: receipt.token_id,
          tx_ref: receipt.tx_ref,
          simulated: web3.mode === "simulated",
          approved_at,
        }),
      );
      changed();
      return row;
    },
  };
}

/** A chain transaction cannot be undone, so a failed save must still hand over its reference. */
async function keepReceipt<T>(txRef: string, save: () => Promise<T>): Promise<T> {
  try {
    return await save();
  } catch {
    throw new AppError((t) => t.receiptNotSaved(txRef));
  }
}
