"use client";

import { useWalletBalance } from "./WalletProvider";

export function BalanceCard({ userId }: { userId: string }) {
  const { shownBalance } = useWalletBalance();

  return (
    <section className="balance" aria-label="Your balance">
      <p className="balance-label">Your balance</p>
      <p className="balance-value" aria-live="polite">
        {shownBalance}
        <span className="balance-unit"> coins</span>
      </p>
      <p className="balance-id">
        Your user ID: <code>{userId}</code>
      </p>
    </section>
  );
}
