import { Suspense } from "react";
import { CertificateView } from "@/components/studio/certificate-view";
import { LoadState } from "@/components/studio/load-state";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("certificate");

export default function CertificatePage({ params }: PageProps<"/studio/artworks/[id]/certificate">) {
  return (
    <Suspense fallback={<LoadState what="certificate" />}>
      {params.then(({ id }) => (
        <CertificateView artworkId={id} />
      ))}
    </Suspense>
  );
}
