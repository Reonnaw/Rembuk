"use client";

import { Notice, buttonClass } from "@/components/ui";
import { web3Service } from "@/lib/web3";
import { useAction, useStudio } from "./provider";

/** Integration slot: shows whatever wallet the active Web3Service returns. */
export function WalletStatus() {
  const { wallet, connectWallet } = useStudio();
  const { pending, error, run } = useAction();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-sm">
          <span className="block font-medium">{wallet ? "Wallet connected" : "No wallet connected"}</span>
          {wallet && (
            <span className="block text-muted">
              {wallet.network},{" "}
              <span className="font-mono">
                {wallet.address.slice(0, 6)}...{wallet.address.slice(-4)}
              </span>
            </span>
          )}
        </p>
        {!wallet && (
          <button
            type="button"
            disabled={pending}
            onClick={() => run(connectWallet)}
            className={buttonClass("secondary")}
          >
            {pending ? "Connecting" : "Connect wallet"}
          </button>
        )}
      </div>
      {web3Service.mode === "simulated" && (
        <p className="text-sm text-muted">
          The blockchain module is not connected yet. Everything in this block is simulated.
        </p>
      )}
      {error && <Notice tone="error">The wallet was not connected. {error}</Notice>}
    </div>
  );
}
