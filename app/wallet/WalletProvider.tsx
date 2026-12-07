"use client";

import { createContext, useContext, useOptimistic, type ReactNode } from "react";

type WalletContextValue = {
  /** The balance to show: the real balance plus any guesses still waiting on the server. */
  shownBalance: number;
  /** Show a change immediately (a guess). It is dropped when the server action finishes. */
  adjustOptimistically: (delta: number) => void;
};

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ balance, children }: { balance: number; children: ReactNode }) {
  // `balance` is the truth from the server. When a server action finishes and
  // the page refreshes, React drops the guess and shows the new real balance.
  const [shownBalance, addOptimistic] = useOptimistic(
    balance,
    (current: number, delta: number) => current + delta
  );

  return (
    <WalletContext.Provider value={{ shownBalance, adjustOptimistically: addOptimistic }}>
      {children}
    </WalletContext.Provider>
  );
}

export function useWalletBalance(): WalletContextValue {
  const context = useContext(WalletContext);
  if (!context) throw new Error("useWalletBalance must be used inside <WalletProvider>.");
  return context;
}
