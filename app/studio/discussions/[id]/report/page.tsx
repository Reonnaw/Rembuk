import { Suspense } from "react";
import { ReportView } from "@/components/studio/report-view";
import { LoadState } from "@/components/studio/load-state";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("report");

export default function ReportPage({ params }: PageProps<"/studio/discussions/[id]/report">) {
  return (
    <Suspense fallback={<LoadState what="report" />}>
      {params.then(({ id }) => (
        <ReportView discussionId={id} />
      ))}
    </Suspense>
  );
}
