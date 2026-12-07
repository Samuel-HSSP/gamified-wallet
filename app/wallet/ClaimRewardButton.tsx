"use client";

import { useState, useTransition } from "react";
import { claimRewardAction } from "./actions";
import { useWalletBalance } from "./WalletProvider";

type Props = { rewardId: string; coins: number };

export function ClaimRewardButton({ rewardId, coins }: Props) {
  const { adjustOptimistically } = useWalletBalance();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  function handleClick() {
    setMessage(null);
    startTransition(async () => {
      adjustOptimistically(coins);
      try {
        const result = await claimRewardAction(rewardId);
        if (!result.ok) setMessage({ kind: "error", text: result.message });
        else if (result.duplicate) setMessage({ kind: "error", text: "Already claimed." });
        else setMessage({ kind: "ok", text: `+${coins} coins` });
      } catch {
        setMessage({ kind: "error", text: "Couldn't reach the server. Try again." });
      }
    });
  }

  return (
    <div className="action">
      <button type="button" onClick={handleClick} disabled={isPending}>
        {isPending ? "Claiming…" : `Claim ${coins}`}
      </button>
      {message && (
        <p className={message.kind === "error" ? "note note-error" : "note note-ok"} role="status">
          {message.text}
        </p>
      )}
    </div>
  );
}
