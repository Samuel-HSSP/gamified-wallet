import type { Timestamp } from "firebase-admin/firestore";

/** /wallets/{userId} — a cached copy of the ledger's sum, for fast reads. */
export type Wallet = {
  balance: number;
  updatedAt: Timestamp;
};

export type LedgerType = "credit" | "debit" | "reversal";

/** /ledger/{entryId} — append-only. Entries are never edited or deleted. */
export type LedgerEntry = {
  userId: string;
  /** Positive = credit, negative = debit. */
  amount: number;
  type: LedgerType;
  reason: string;
  /** The wallet balance right after this entry was applied (handy for audits). */
  balanceAfter: number;
  /** Set when the entry was a purchase of a catalog item. */
  itemId?: string;
  /** Set on reversals: the ID of the entry being undone. */
  reverses?: string;
  createdAt: Timestamp;
};

/** What a ledger entry looks like once it is safe to send to the browser. */
export type LedgerRow = {
  id: string;
  amount: number;
  type: LedgerType;
  reason: string;
  balanceAfter: number;
  reverses: string | null;
  createdAt: string | null;
};

export type RedemptionRow = {
  id: string;
  itemId: string;
  createdAt: string | null;
};
