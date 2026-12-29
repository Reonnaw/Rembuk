import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportView } from "@/components/studio/report-view";
import { LoadState } from "@/components/studio/load-state";

export const metadata: Metadata = { title: "Creative and business report" };

export default function ReportPage({ params }: PageProps<"/studio/discussions/[id]/report">) {
  return (
    <Suspense fallback={<LoadState what="the report" />}>
      {params.then(({ id }) => (
        <ReportView discussionId={id} />
      ))}
    </Suspense>
  );
}
