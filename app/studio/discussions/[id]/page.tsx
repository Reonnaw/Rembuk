import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscussionRoom } from "@/components/studio/discussion-room";
import { LoadState } from "@/components/studio/load-state";

export const metadata: Metadata = { title: "Discussion room" };

export default function DiscussionPage({ params }: PageProps<"/studio/discussions/[id]">) {
  return (
    <Suspense fallback={<LoadState what="the discussion" />}>
      {params.then(({ id }) => (
        <DiscussionRoom id={id} />
      ))}
    </Suspense>
  );
}
