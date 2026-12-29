"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Limitation } from "@/components/limitation";
import { Field, Notice, buttonClass, describedBy, inputClass } from "@/components/ui";
import type { Artwork, ArtworkHash } from "@/lib/domain/types";
import { artworkTitle } from "@/lib/format";
import { web3Service } from "@/lib/web3";
import { Hash } from "./hash";
import { useAction, useStudio } from "./provider";
import { WalletStatus } from "./wallet-status";

const LICENSES = [
  "All rights reserved, personal display only",
  "CC BY 4.0",
  "CC BY-NC 4.0",
  "CC BY-NC-ND 4.0",
  "CC0 1.0, no rights reserved",
];

interface Props {
  artwork: Artwork;
  hash: ArtworkHash;
  /** Product description the artist accepted or edited in a report. */
  approvedDescription: string | null;
}

export function MintDrawer(props: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
        className={buttonClass("secondary")}
      >
        Prepare an NFT
      </button>
      <dialog
        ref={dialog}
        aria-label="Prepare an NFT"
        onClose={() => setOpen(false)}
        className="m-0 ml-auto h-dvh max-h-none w-full max-w-xl overflow-y-auto border-l border-line bg-bg p-6 text-ink backdrop:bg-[#161615]/60 sm:p-8"
      >
        {open && <MintForm {...props} close={() => dialog.current?.close()} />}
      </dialog>
    </>
  );
}

export function MintForm({ artwork, hash, approvedDescription, close }: Props & { close: () => void }) {
  const { studio, wallet } = useStudio();
  const uid = useId();
  const { pending, error, run } = useAction();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!wallet) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) ?? "").trim();
    const minted = await run(() =>
      studio.mint(artwork, hash, {
        name: text("nft_name"),
        description: text("nft_description"),
        license: text("nft_license"),
        wallet,
        approved: ["rights", "reviewed", "approve"].every((key) => form.has(key)),
      }),
    );
    if (minted) close();
  }

  return (
    <form onSubmit={submit} className="space-y-7">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-2xl font-medium tracking-tight">
          Prepare an NFT
        </h2>
        <button type="button" onClick={close} className={buttonClass("quiet")}>
          Close
        </button>
      </div>
      <WalletStatus />

      <div className="space-y-5 border-t border-line pt-6">
        <Field id={`${uid}-nft_name`} label="Name">
          <input
            id={`${uid}-nft_name`}
            name="nft_name"
            required
            maxLength={200}
            defaultValue={artworkTitle(artwork)}
            className={inputClass}
          />
        </Field>
        <Field
          id={`${uid}-nft_description`}
          label="Description"
          hint={
            approvedDescription ? "Filled in with the product description you approved." : undefined
          }
        >
          <textarea
            id={`${uid}-nft_description`}
            name="nft_description"
            required
            rows={4}
            maxLength={4000}
            defaultValue={approvedDescription ?? artwork.description ?? ""}
            aria-describedby={describedBy(`${uid}-nft_description`, { hint: !!approvedDescription })}
            className={inputClass}
          />
        </Field>
        <Field id={`${uid}-nft_license`} label="License" hint="This is what a buyer is allowed to do.">
          <select
            id={`${uid}-nft_license`}
            name="nft_license"
            required
            defaultValue=""
            aria-describedby={describedBy(`${uid}-nft_license`, { hint: true })}
            className={inputClass}
          >
            <option value="" disabled>
              Choose a license
            </option>
            {LICENSES.map((license) => (
              <option key={license}>{license}</option>
            ))}
          </select>
        </Field>
        <div className="space-y-1.5">
          <p className="text-sm font-medium">File fingerprint</p>
          <Hash value={hash.hash} />
        </div>
      </div>

      <div className="border-t border-line pt-6">
        <Limitation ids={["nft", "royalties", "origin"]} />
      </div>

      <fieldset className="border-t border-line pt-5">
        <legend className="sr-only">Your approval</legend>
        {[
          ["rights", "I made this work, or I hold the rights to mint it."],
          ["reviewed", "I checked the name, description and license above."],
          ["approve", "I approve minting this artwork as an NFT."],
        ].map(([name, label]) => (
          <label key={name} className="flex min-h-11 items-start gap-3 py-2 text-sm">
            <input type="checkbox" name={name} required className="mt-0.5 size-4 accent-provenance" />
            {label}
          </label>
        ))}
      </fieldset>

      {error && <Notice tone="error">{error}</Notice>}
      <button
        type="submit"
        disabled={pending || !wallet}
        className="min-h-11 w-full rounded-control bg-provenance px-4 text-sm font-medium text-on-accent hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55"
      >
        {!wallet
          ? "Connect a wallet first"
          : pending
            ? "Minting"
            : web3Service.mode === "simulated"
              ? "Simulate the mint"
              : "Mint this artwork"}
      </button>
    </form>
  );
}
