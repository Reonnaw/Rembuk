import { Suspense } from "react";
import { ArtworkRecord } from "@/components/studio/artwork-record";
import { LoadState } from "@/components/studio/load-state";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("artwork");

export default function ArtworkPage({ params }: PageProps<"/studio/artworks/[id]">) {
  return (
    <Suspense fallback={<LoadState what="artwork" />}>
      {params.then(({ id }) => (
        <ArtworkRecord id={id} />
      ))}
    </Suspense>
  );
}
