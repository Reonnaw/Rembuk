import { Suspense } from "react";
import { LoadState } from "@/components/studio/load-state";
import { NewSessionForm } from "@/components/studio/new-session-form";
import { pageTitle } from "@/lib/i18n/server";

export const generateMetadata = pageTitle("newSession");

export default function NewSessionPage() {
  return (
    <Suspense fallback={<LoadState what="form" />}>
      <NewSessionForm />
    </Suspense>
  );
}
