import { Suspense } from "react";
import { DiscussionRoom } from "@/components/studio/discussion-room";
import { LoadState } from "@/components/studio/load-state";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("discussion");

export default function DiscussionPage({ params }: PageProps<"/studio/discussions/[id]">) {
  return (
    <Suspense fallback={<LoadState what="discussion" />}>
      {params.then(({ id }) => (
        <DiscussionRoom id={id} />
      ))}
    </Suspense>
  );
}
