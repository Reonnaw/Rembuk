"use client";

import { useState } from "react";
import { useText } from "@/components/language";
import { Notice, buttonClass } from "@/components/ui";

/** Asks once more before the public page is taken down. */
export function WithdrawButton({
  pending,
  error,
  onWithdraw,
}: {
  pending: boolean;
  error: string | null;
  onWithdraw: () => void;
}) {
  const text = useText().t.listing;
  const [asking, setAsking] = useState(false);
  return (
    <div className="space-y-3">
      {error && <Notice tone="error">{error}</Notice>}
      {asking ? (
        <div role="group" aria-label={text.withdraw} className="space-y-3">
          <p className="text-sm">{text.withdrawAsk}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={onWithdraw} className={buttonClass()}>
              {pending ? text.withdrawing : text.withdrawYes}
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => setAsking(false)}
              className={buttonClass("secondary")}
            >
              {text.withdrawNo}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setAsking(true)} className={buttonClass("secondary")}>
          {text.withdraw}
        </button>
      )}
    </div>
  );
}
