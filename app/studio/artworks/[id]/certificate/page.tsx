import type { Metadata } from "next";
import { Suspense } from "react";
import { CertificateView } from "@/components/studio/certificate-view";
import { LoadState } from "@/components/studio/load-state";

export const metadata: Metadata = { title: "Digital certificate" };

export default function CertificatePage({ params }: PageProps<"/studio/artworks/[id]/certificate">) {
  return (
    <Suspense fallback={<LoadState what="the certificate" />}>
      {params.then(({ id }) => (
        <CertificateView artworkId={id} />
      ))}
    </Suspense>
  );
}
