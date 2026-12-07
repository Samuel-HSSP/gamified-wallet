"use client";

import { useRef, useState, useTransition } from "react";
import { redeemAction } from "./actions";
import { useWalletBalance } from "./WalletProvider";

type Props = { itemId: string; name: string; price: number };

export function RedeemButton({ itemId, name, price }: Props) {
  const { adjustOptimistically } = useWalletBalance();
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  // One key per purchase attempt. A retry of the SAME attempt reuses it; a new
  // purchase gets a new one.
  const keyRef = useRef<string | null>(null);

  function handleClick() {
    setMessage(null);
    keyRef.current ??= crypto.randomUUID();
    const requestKey = keyRef.current;

    startTransition(async () => {
      adjustOptimistically(-price); // the guess: show the new balance right away

      try {
        const result = await redeemAction(itemId, requestKey); // the server decides

        if (result.ok) {
          keyRef.current = null; // done: the next purchase gets a new key
          setMessage({
            kind: "ok",
            text: result.duplicate ? "Already processed." : `${name} redeemed.`,
          });
        } else {
          setMessage({ kind: "error", text: result.message }); // the correction
        }
      } catch {
        // Network failure: we don't know whether it worked. Keep the key so a
        // retry can't charge twice.
        setMessage({ kind: "error", text: "Couldn't reach the server. Try again." });
      }
    });
  }

  return (
    <div className="action">
      <button type="button" onClick={handleClick} disabled={isPending}>
        {isPending ? "Processing…" : `Redeem for ${price}`}
      </button>
      {message && (
        <p className={message.kind === "error" ? "note note-error" : "note note-ok"} role="status">
          {message.text}
        </p>
      )}
    </div>
  );
}
