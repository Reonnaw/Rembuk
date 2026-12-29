import type { Metadata } from "next";
import { Suspense } from "react";
import { ArtworkRecord } from "@/components/studio/artwork-record";
import { LoadState } from "@/components/studio/load-state";

export const metadata: Metadata = { title: "Artwork record" };

export default function ArtworkPage({ params }: PageProps<"/studio/artworks/[id]">) {
  return (
    <Suspense fallback={<LoadState what="this artwork" />}>
      {params.then(({ id }) => (
        <ArtworkRecord id={id} />
      ))}
    </Suspense>
  );
}
