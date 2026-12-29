import type { Metadata } from "next";
import { Suspense } from "react";
import { LoadState } from "@/components/studio/load-state";
import { NewSessionForm } from "@/components/studio/new-session-form";

export const metadata: Metadata = { title: "New session" };

export default function NewSessionPage() {
  return (
    <Suspense fallback={<LoadState what="the form" />}>
      <NewSessionForm />
    </Suspense>
  );
}
