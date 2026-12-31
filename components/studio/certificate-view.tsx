"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Limitation } from "@/components/limitation";
import { LogoMark } from "@/components/logo";
import { buttonClass } from "@/components/ui";
import type { Artwork, ArtworkHash, Certificate as CertificateRow } from "@/lib/domain/types";
import { formatTime } from "@/lib/format";
import { ArtworkImage } from "./artwork";
import { Hash } from "./hash";
import { LoadState } from "./load-state";
import { useLoad, useStudio } from "./provider";

export function CertificateView({ artworkId }: { artworkId: string }) {
  const { studio } = useStudio();
  const { data, error, retry } = useLoad(`certificate:${artworkId}`, async () => {
    const [artwork, [certificate], [hash]] = await Promise.all([
      studio.store.get("artworks", artworkId),
      studio.store.list("certificates", { artwork_id: artworkId }),
      studio.store.list("artwork_hashes", { artwork_id: artworkId }),
    ]);
    if (!artwork) throw new Error("It does not exist, or it belongs to another account.");
    return { artwork, certificate, hash };
  });
  if (!data) return <LoadState what="the certificate" error={error} retry={retry} />;
  const { artwork, certificate, hash } = data;

  if (!certificate || !hash) {
    return (
      <div className="max-w-xl space-y-6 pt-[8vh]">
        <h1 className="text-3xl font-medium tracking-tight">No certificate yet</h1>
        <p className="text-muted">Register the fingerprint, then issue a certificate from the record.</p>
        <Link href={`/studio/artworks/${artworkId}`} className={buttonClass()}>
          Go to the artwork record
        </Link>
      </div>
    );
  }

  return <Certificate artwork={artwork} certificate={certificate} hash={hash} />;
}

export function Certificate({
  artwork,
  certificate,
  hash,
}: {
  artwork: Artwork;
  certificate: CertificateRow;
  hash: ArtworkHash;
}) {
  return (
    <div className="mx-auto max-w-4xl">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href={`/studio/artworks/${artwork.id}`} className={buttonClass("quiet")}>
          Back to the artwork record
        </Link>
        <button type="button" onClick={() => window.print()} className={buttonClass("secondary")}>
          Print or save as PDF
        </button>
      </div>

      <article className="border border-ink bg-surface p-6 sm:p-12">
        <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-ink pb-5">
          <h1 className="flex items-center gap-3 text-2xl font-medium tracking-tight sm:text-3xl">
            <LogoMark className="size-9" />
            Digital Certificate
          </h1>
          <p className="font-mono text-provenance">{certificate.reference}</p>
        </header>
        <div className="grid gap-8 py-8 sm:grid-cols-[2fr_3fr] sm:gap-12">
          <div className="flex items-start justify-center">
            <ArtworkImage artwork={artwork} className="max-h-80 max-w-full" />
          </div>
          <div>
            <p className="text-3xl leading-tight font-medium break-words italic">
              {certificate.artwork_title}
            </p>
            <p className="mt-1 text-lg break-words">{certificate.artist_name}</p>
            <dl className="mt-6 border-t border-line text-sm">
              <Row label="Artwork ID">
                <span className="font-mono text-xs break-all">{certificate.artwork_id}</span>
              </Row>
              <Row label="Artist wallet">
                {certificate.wallet_address ? (
                  <span className="font-mono text-xs break-all">{certificate.wallet_address}</span>
                ) : (
                  "Not linked"
                )}
              </Row>
              <Row label="Fingerprint registered">{formatTime(hash.created_at)}</Row>
              <Row label="Certificate issued">{formatTime(certificate.created_at)}</Row>
              <Row label="Blockchain record">
                {hash.tx_ref ? (
                  <>
                    {hash.simulated && "Simulated, no transaction was sent."}
                    <span className="block font-mono text-xs break-all">{hash.tx_ref}</span>
                  </>
                ) : (
                  "None"
                )}
              </Row>
            </dl>
          </div>
        </div>
        <div className="border-t border-line pt-6">
          <h2 className="mb-3 text-sm font-medium">{hash.algorithm} fingerprint of the original file</h2>
          <Hash value={hash.hash} />
        </div>
        <footer className="mt-8 border-t border-line pt-6">
          <Limitation ids={["hash", "origin"]} />
        </footer>
      </article>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-4 border-b border-line py-2.5">
      <dt className="text-muted">{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}
