"use client";

import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { useText } from "@/components/language";
import { Limitation } from "@/components/limitation";
import { Field, Notice, buttonClass, describedBy, inputClass } from "@/components/ui";
import { sha256Hex } from "@/lib/domain/fingerprint";
import type { Artwork, ArtworkHash, Certificate, NftAsset } from "@/lib/domain/types";
import { formatTime } from "@/lib/format";
import { web3Service } from "@/lib/web3";
import { Hash } from "./hash";
import { MintDrawer } from "./mint-drawer";
import { useAction, useStudio } from "./provider";
import { WalletStatus } from "./wallet-status";

interface Props {
  artwork: Artwork;
  hash?: ArtworkHash;
  certificate?: Certificate;
  nft?: NftAsset;
  approvedDescription: string | null;
}

/** A simulated record may be replaced once the live Web3 module is connected. */
const replaceable = (record: { tx_ref: string | null; simulated: boolean }) =>
  !record.tx_ref || (record.simulated && web3Service.mode === "live");

export function Verification({ artwork, hash, certificate, nft, approvedDescription }: Props) {
  const text = useText().t.verification;
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <h2 id={titleId} className="text-3xl font-medium tracking-tight">
        {text.title}
      </h2>
      <p className="mt-2 max-w-prose text-muted">
        {text.intro}
      </p>
      <div className="mt-6 border-t border-ink">
        <Record title={text.fingerprint}>
          <Fingerprint artwork={artwork} hash={hash} />
        </Record>
        <Record title={text.certificate}>
          <CertificateStep artwork={artwork} hash={hash} certificate={certificate} />
        </Record>
        <Record title={text.blockchain}>
          <Chain
            artwork={artwork}
            hash={hash}
            nft={nft}
            approvedDescription={approvedDescription}
          />
        </Record>
      </div>
    </section>
  );
}

function Record({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid gap-x-8 gap-y-4 border-b border-line py-7 md:grid-cols-[9rem_minmax(0,1fr)]">
      <h3 className="font-medium text-provenance">{title}</h3>
      <div className="space-y-5">{children}</div>
    </div>
  );
}

function Fingerprint({ artwork, hash }: { artwork: Artwork; hash?: ArtworkHash }) {
  const { t, language } = useText();
  const text = t.verification;
  const { studio } = useStudio();
  const { pending, error, run } = useAction();

  if (!hash) {
    return (
      <>
        <p className="max-w-prose">{text.hashIntro}</p>
        <Limitation ids={["hash", "origin"]} />
        {error && <Notice tone="error">{error}</Notice>}
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => studio.registerFingerprint(artwork))}
          className={buttonClass()}
        >
          {pending ? text.computing : text.register}
        </button>
      </>
    );
  }
  return (
    <>
      <Hash value={hash.hash} />
      <p className="text-sm text-muted tabular-nums">
        {text.registered(hash.algorithm, formatTime(hash.created_at, language))}{" "}
        {hash.server_checked ? text.confirmed : text.browserOnly}
      </p>
      <CompareFile expected={hash.hash} />
      <Limitation ids={["hash", "origin"]} />
    </>
  );
}

function CompareFile({ expected }: { expected: string }) {
  const text = useText().t.verification;
  const inputId = useId();
  const [result, setResult] = useState<{ name: string; same: boolean } | null>(null);
  const { error, run } = useAction();
  return (
    <div>
      <label htmlFor={inputId} className="block text-sm font-medium">
        {text.compare}
      </label>
      <input
        id={inputId}
        type="file"
        onChange={(event) => {
          const file = event.target.files?.[0];
          setResult(null);
          if (!file) return;
          run(async () =>
            setResult({
              name: file.name,
              same: (await sha256Hex(await file.arrayBuffer())) === expected,
            }),
          );
        }}
        className="mt-1.5 block w-full text-sm text-muted file:mr-4 file:min-h-11 file:rounded-control file:border file:border-solid file:border-control file:bg-surface file:px-4 file:text-sm file:font-medium file:text-ink"
      />
      <p role="status" className="mt-2 text-sm">
        {result &&
          (result.same
            ? text.same(result.name)
            : text.different(result.name))}
      </p>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}

function CertificateStep({ artwork, hash, certificate }: Omit<Props, "nft" | "approvedDescription">) {
  const { t, language } = useText();
  const text = t.verification;
  const { studio, user, wallet } = useStudio();
  const nameId = useId();
  const { pending, error, run } = useAction();

  if (certificate) {
    return (
      <>
        <p>
          <span className="font-mono">{certificate.reference}</span>
          <span className="block text-sm text-muted tabular-nums">
            {text.issued(formatTime(certificate.created_at, language), certificate.artist_name)}
          </span>
        </p>
        <Link href={`/studio/artworks/${artwork.id}/certificate`} className={buttonClass("secondary")}>
          {text.openCertificate}
        </Link>
      </>
    );
  }
  if (!hash) {
    return <p className="text-muted">{text.certificateNeedsHash}</p>;
  }

  function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("artist_name"));
    run(() => studio.issueCertificate(artwork, hash!, name, wallet, language));
  }
  return (
    <form onSubmit={issue} className="space-y-4">
      <Field
        id={nameId}
        label={text.certificateName}
        hint={text.certificateHint}
      >
        <input
          id={nameId}
          name="artist_name"
          required
          pattern=".*\S.*"
          maxLength={120}
          defaultValue={user.name}
          aria-describedby={describedBy(nameId, { hint: true })}
          className={inputClass}
        />
      </Field>
      {error && <Notice tone="error">{text.certificateFailed} {error}</Notice>}
      <button type="submit" disabled={pending} className={buttonClass()}>
        {pending ? text.issuing : text.issue}
      </button>
    </form>
  );
}

function Chain({ artwork, hash, nft, approvedDescription }: Omit<Props, "certificate">) {
  const { t } = useText();
  const text = t.verification;
  const { studio, wallet } = useStudio();
  const { pending, error, run } = useAction();

  if (!hash) {
    return <p className="text-muted">{text.chainNeedsHash}</p>;
  }
  return (
    <>
      <WalletStatus />

      <div className="space-y-3 border-t border-line pt-5">
        <h4 className="font-medium">{text.hashRecord}</h4>
        {hash.tx_ref && <ChainReference record={hash} />}
        {error && <Notice tone="error">{error}</Notice>}
        {replaceable(hash) && (
          <button
            type="button"
            disabled={pending || !wallet}
            onClick={() => wallet && run(() => studio.recordOnChain(hash, wallet))}
            className={buttonClass("secondary")}
          >
            {pending ? text.recording : wallet ? text.record : text.walletFirst}
          </button>
        )}
      </div>

      <div className="space-y-3 border-t border-line pt-5">
        <h4 className="font-medium">
          NFT <span className="font-normal text-muted">{t.optional}</span>
        </h4>
        {nft && (
          <>
            <p className="break-words">
              <span className="italic">{nft.name}</span>, {nft.license}
            </p>
            <ChainReference record={nft} />
          </>
        )}
        {(!nft || replaceable(nft)) && (
          <MintDrawer artwork={artwork} hash={hash} approvedDescription={approvedDescription} />
        )}
        <Limitation ids={["nft", "royalties"]} />
      </div>
    </>
  );
}

function ChainReference({
  record,
}: {
  record: { network: string | null; tx_ref: string | null; simulated: boolean };
}) {
  const text = useText().t.verification;
  return (
    <p className="text-sm break-all">
      {record.simulated && (
        <span className="block font-medium">{text.simulated}</span>
      )}
      <span className="text-muted">
        {record.network}, <span className="font-mono">{record.tx_ref}</span>
      </span>
    </p>
  );
}
