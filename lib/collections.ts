// Collection names and ID helpers. Safe to import from client code (no SDK imports).

export const WALLETS = "wallets";         // /wallets/{userId}          cached balance
export const LEDGER = "ledger";           // /ledger/{entryId}          source of truth
export const REDEMPTIONS = "redemptions"; // /redemptions/{entryId}     items a user has redeemed

/** Ledger entry ID for a user's request: one possible entry per (user, key). */
export function entryIdFor(userId: string, requestKey: string): string {
  return `${userId}_${requestKey}`;
}

/** Reversal entry ID: one possible reversal per original entry. */
export function reversalIdFor(entryId: string): string {
  return `reversal_${entryId}`;
}
