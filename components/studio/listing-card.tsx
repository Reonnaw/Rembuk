"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { AgentMark } from "@/components/agent-mark";
import { useText } from "@/components/language";
import { ListingDetails } from "@/components/listing-details";
import { Notice, buttonClass } from "@/components/ui";
import { ServiceError } from "@/lib/agents/service";
import type { Artwork, Discussion } from "@/lib/domain/types";
import type { ListingDesk, ListingState } from "@/lib/listings";
import { ArtworkImage } from "./artwork";
import { ContactNotice, ListingForm } from "./listing-form";
import { useAction, useLoad, useStudio } from "./provider";
import { WithdrawButton } from "./withdraw-button";

/** Kavi's listing proposal. It is read from the store, so it is still there after a reload. */
export function ListingCard(props: { discussion: Discussion; artwork: Artwork; running: boolean }) {
  const { studio } = useStudio();
  return studio.listings && <Loaded desk={studio.listings} {...props} />;
}

function Loaded({
  desk,
  ...props
}: {
  desk: ListingDesk;
  discussion: Discussion;
  artwork: Artwork;
  running: boolean;
}) {
  const text = useText().t.listing;
  const { discussion } = props;
  const { data, error, retry } = useLoad(`listing:${discussion.id}`, () => desk.load(discussion));
  if (!data) {
    // Kept apart from the room, so a problem here never hides the discussion.
    return error ? (
      <div className="mt-10 space-y-3">
        <Notice tone="error">{text.loadFailed} {error}</Notice>
        <button type="button" onClick={retry} className={buttonClass("secondary")}>
          {text.tryAgain}
        </button>
      </div>
    ) : null;
  }
  if (!data.proposal) return null;
  return <ProposalCard {...props} desk={desk} state={{ ...data, proposal: data.proposal }} />;
}

export function ProposalCard({
  desk,
  discussion,
  artwork,
  running,
  state: { proposal, listing, other, expired },
}: {
  desk: ListingDesk;
  discussion: Discussion;
  artwork: Artwork;
  running: boolean;
  state: ListingState & { proposal: NonNullable<ListingState["proposal"]> };
}) {
  const { t, language } = useText();
  const text = t.listing;
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState(false);
  const saving = useAction();
  const deciding = useAction();
  const withdrawing = useAction();
  const { payload, status } = proposal;

  // Approving and publishing replace the button that had the focus.
  const shownStatus = useRef(status);
  useEffect(() => {
    if (shownStatus.current !== status) heading.current?.focus();
    shownStatus.current = status;
  }, [status]);

  const complete = payload.price !== null && payload.contact !== null;
  // The service ends an approval after 24 hours and then answers with this code.
  const lapsed =
    deciding.cause instanceof ServiceError && deciding.cause.code === "not_approved";
  const approved = status === "approved" && !expired && !lapsed;
  const open = status === "proposed" || status === "approved";
  const live = listing?.status === "published";
  const current = status === "published" ? 3 : approved ? 2 : complete && !expired ? 1 : 0;
  const busy = running || saving.pending || deciding.pending;

  const decide = (action: "approve" | "reject" | "publish") =>
    deciding.run(() => desk[action](discussion.id, proposal, language));

  return (
    <section aria-labelledby={titleId} className="rise mt-12 border border-ink bg-surface p-5 sm:p-7">
      <div className="flex flex-wrap items-center gap-3">
        <AgentMark agent="kavi" />
        <div>
          <h2
            ref={heading}
            id={titleId}
            tabIndex={-1}
            className="text-2xl font-medium tracking-tight outline-none"
          >
            {text.cardTitle}
          </h2>
          <p role="status" className="text-sm text-muted">
            {live
              ? text.state.live
              : listing
                ? text.state.withdrawn
                : status === "rejected"
                  ? text.state.rejected
                  : approved
                    ? text.state.approved
                    : text.state.draft}
          </p>
        </div>
      </div>

      {(open || live) && (
        <ol aria-label={text.stepsLabel} className="mt-5 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          {text.steps.map((step, index) => (
            <li
              key={index}
              aria-current={index === current ? "step" : undefined}
              className={`border-t-2 pt-2 ${
                index < current
                  ? "border-provenance text-provenance"
                  : index === current
                    ? "border-accent font-medium text-accent"
                    : "border-line text-muted"
              }`}
            >
              {index + 1}. {step}
              {index < current && <span className="sr-only"> ({text.stepDone})</span>}
            </li>
          ))}
        </ol>
      )}

      <div className="mt-7">
        {editing ? (
          <ListingForm
            proposal={proposal}
            pending={saving.pending}
            error={saving.error}
            onCancel={() => setEditing(false)}
            onSave={async (edit) => {
              if (await saving.run(() => desk.revise(discussion.id, proposal, edit, language))) {
                deciding.clear();
                setEditing(false);
                heading.current?.focus();
              }
            }}
          />
        ) : (
          <ListingDetails
            payload={payload}
            image={<ArtworkImage artwork={artwork} className="max-h-96 max-w-full" />}
          />
        )}
      </div>

      {!editing && (
        <div className="mt-7 space-y-4 border-t border-line pt-6">
          {running && <Notice>{text.running}</Notice>}
          {other && (
            <Notice>
              {text.otherLive}{" "}
              <Link href={`/listing/${other.id}`} prefetch={false} className="underline underline-offset-4">
                {text.openPage}
              </Link>
            </Notice>
          )}
          {other && (
            <WithdrawButton
              pending={withdrawing.pending}
              error={withdrawing.error}
              onWithdraw={() => withdrawing.run(() => desk.withdraw(other, language))}
            />
          )}
          {expired && <Notice>{text.expired}</Notice>}
          {deciding.error && <Notice tone="error">{deciding.error}</Notice>}

          {open && !approved && complete && !expired && (
            <div className="space-y-3">
              {payload.contact && <ContactNotice language={payload.language} />}
              <p className="text-sm text-muted">{text.approveNote}</p>
              <button type="button" disabled={busy} onClick={() => decide("approve")} className={buttonClass()}>
                {deciding.pending ? text.working : text.approve}
              </button>
            </div>
          )}
          {approved && (
            <div className="space-y-3">
              <p className="font-medium">{text.approvedNote}</p>
              <p className="text-sm text-muted">{text.publishNote}</p>
              <button
                type="button"
                disabled={busy || !!other}
                onClick={() => decide("publish")}
                className={buttonClass()}
              >
                {deciding.pending ? text.publishing : text.publish}
              </button>
            </div>
          )}
          {open && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditing(true)}
                className={buttonClass(complete && !expired ? "secondary" : "primary")}
              >
                {complete ? text.edit : text.complete}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => decide("reject")}
                className={buttonClass("secondary")}
              >
                {text.reject}
              </button>
            </div>
          )}
          {live && (
            <Link href={`/listing/${listing.id}`} prefetch={false} className={buttonClass()}>
              {text.openPage}
            </Link>
          )}
          {listing && (live || listing.image_path) && (
            <>
              {!live && <Notice tone="error">{text.imageLeft}</Notice>}
              <WithdrawButton
                key={listing.status}
                pending={withdrawing.pending}
                error={withdrawing.error}
                onWithdraw={() => withdrawing.run(() => desk.withdraw(listing, language))}
              />
            </>
          )}
          {!open && !live && (
            <button type="button" disabled={busy} onClick={() => setEditing(true)} className={buttonClass("secondary")}>
              {text.reuse}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
