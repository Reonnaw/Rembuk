"use client";

import { useText } from "@/components/language";
import { Notice, buttonClass } from "@/components/ui";

export default function ListingError() {
  const { t } = useText();
  return (
    <div className="space-y-4 py-10">
      <Notice tone="error">{t.loading.listing.failed}</Notice>
      <button type="button" onClick={() => window.location.reload()} className={buttonClass("secondary")}>
        {t.tryAgain}
      </button>
    </div>
  );
}
