// The wallet. SERVER ONLY.
//
// The ledger is the source of truth. The wallet's `balance` is a cached sum of
// it, and the two are always changed together, inside one Firestore transaction.
//
//   credit()         earn coins (rewards, signup bonus, payments)
//   redeem()         spend coins on an item
//   reverseEntry()   undo an entry by adding a new, cancelling one
//   reconcileBalance()  check the cached balance against the ledger

import { FieldValue, Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { entryIdFor, LEDGER, REDEMPTIONS, reversalIdFor, WALLETS } from "./collections";
import { getDb } from "./firebase-admin";
import type { LedgerEntry, LedgerRow, LedgerType, RedemptionRow } from "./types";

// ─── Errors ──────────────────────────────────────────────────────────────────

export class InsufficientFundsError extends Error {
  constructor(
    public readonly balance: number,
    public readonly needed: number
  ) {
    super(`Insufficient funds: balance is ${balance}, needed ${needed}.`);
    this.name = "InsufficientFundsError";
  }
}

export class InvalidRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidRequestError";
  }
}

export class ReversalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReversalError";
  }
}

// ─── Validation ──────────────────────────────────────────────────────────────

// The request key becomes part of a document ID, so only allow safe characters.
// No slashes, no dots, no surprises.
const REQUEST_KEY_PATTERN = /^[A-Za-z0-9_-]{8,100}$/;

export function isValidRequestKey(key: unknown): key is string {
  return typeof key === "string" && REQUEST_KEY_PATTERN.test(key);
}

function assertValidRequestKey(key: unknown): asserts key is string {
  if (!isValidRequestKey(key)) {
    throw new InvalidRequestError(
      "Invalid request key: use 8-100 letters, numbers, hyphens or underscores."
    );
  }
}

function assertValidAmount(amount: unknown): asserts amount is number {
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount <= 0) {
    throw new InvalidRequestError("Amount must be a positive whole number.");
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

export type ApplyResult = {
  /** "applied": this call changed the wallet. "duplicate": it had already been applied. */
  status: "applied" | "duplicate";
  /** The wallet balance after the call. */
  balance: number;
};

// Under heavy contention a transaction can be retried several times; allow more
// attempts than the default of 5.
const TX_OPTIONS = { maxAttempts: 10 };

type EntryInput = {
  userId: string;
  amount: number;
  type: LedgerType;
  reason: string;
  balanceAfter: number;
  itemId?: string;
  reverses?: string;
};

/** Firestore rejects `undefined` values, so drop optional fields that are unset. */
function toLedgerDoc(input: EntryInput) {
  const fields = Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined)
  );
  return { ...fields, createdAt: FieldValue.serverTimestamp() };
}

function balanceOf(wallet: DocumentSnapshot): number {
  return (wallet.data()?.balance as number | undefined) ?? 0;
}

/**
 * IDs are `${userId}_${requestKey}`, and both parts may contain underscores, so
 * two different pairs could in theory build the same ID. If an existing entry
 * belongs to someone else, fail loudly instead of treating it as a duplicate.
 */
function assertOwnedBy(entry: DocumentSnapshot, userId: string) {
  if (entry.data()?.userId !== userId) {
    throw new InvalidRequestError("Request key collides with another user's entry.");
  }
}

// ─── Credit ──────────────────────────────────────────────────────────────────

/**
 * Add coins to a wallet. Safe to call more than once with the same requestKey:
 * only the first call changes anything.
 *
 * Good keys describe the thing being rewarded, e.g. "signup_bonus",
 * "reward_quiz-basics", or "payment_<provider reference>".
 */
export async function credit(
  userId: string,
  amount: number,
  requestKey: string,
  meta: { reason?: string } = {}
): Promise<ApplyResult> {
  assertValidAmount(amount);
  assertValidRequestKey(requestKey);

  const db = getDb();
  const walletRef = db.doc(`${WALLETS}/${userId}`);
  const ledgerRef = db.doc(`${LEDGER}/${entryIdFor(userId, requestKey)}`);

  return db.runTransaction<ApplyResult>(async (tx) => {
    // 1. Reads first (Firestore requires all reads before any write).
    const [wallet, existing] = await Promise.all([tx.get(walletRef), tx.get(ledgerRef)]);
    const balance = balanceOf(wallet);

    // 2. Have we seen this request before?
    if (existing.exists) {
      assertOwnedBy(existing, userId);
      return { status: "duplicate", balance };
    }

    // 3. Writes: the ledger entry and the cached balance, together.
    const newBalance = balance + amount;
    tx.set(
      ledgerRef,
      toLedgerDoc({
        userId,
        amount,
        type: "credit",
        reason: meta.reason ?? "Credit",
        balanceAfter: newBalance,
      })
    );
    // `set` with merge creates the wallet the first time a user earns coins.
    tx.set(
      walletRef,
      { balance: newBalance, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );

    return { status: "applied", balance: newBalance };
  }, TX_OPTIONS);
}

// ─── Redeem (spend) ──────────────────────────────────────────────────────────

/**
 * Spend coins. In one transaction: check the request is new, check the balance,
 * write the ledger entry, update the balance, and grant the item.
 *
 * Throws InsufficientFundsError (and writes nothing) if the user cannot afford it.
 */
export async function redeem(
  userId: string,
  price: number,
  requestKey: string,
  meta: { itemId?: string; reason?: string } = {}
): Promise<ApplyResult> {
  assertValidAmount(price);
  assertValidRequestKey(requestKey);

  const db = getDb();
  const entryId = entryIdFor(userId, requestKey);
  const walletRef = db.doc(`${WALLETS}/${userId}`);
  const ledgerRef = db.doc(`${LEDGER}/${entryId}`);
  const redemptionRef = db.doc(`${REDEMPTIONS}/${entryId}`);

  return db.runTransaction<ApplyResult>(async (tx) => {
    // Reads first.
    const [wallet, existing] = await Promise.all([tx.get(walletRef), tx.get(ledgerRef)]);
    const balance = balanceOf(wallet);

    // A repeat of a request we already handled: do nothing.
    if (existing.exists) {
      assertOwnedBy(existing, userId);
      return { status: "duplicate", balance };
    }

    // The check, inside the transaction, right after the read.
    if (balance < price) throw new InsufficientFundsError(balance, price);

    // Writes: ledger entry, balance, and the item, all or nothing.
    const newBalance = balance - price;
    tx.set(
      ledgerRef,
      toLedgerDoc({
        userId,
        amount: -price,
        type: "debit",
        reason: meta.reason ?? "Redemption",
        balanceAfter: newBalance,
        itemId: meta.itemId,
      })
    );
    tx.update(walletRef, { balance: newBalance, updatedAt: FieldValue.serverTimestamp() });
    if (meta.itemId) {
      tx.set(redemptionRef, {
        userId,
        itemId: meta.itemId,
        ledgerEntryId: entryId,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return { status: "applied", balance: newBalance };
  }, TX_OPTIONS);
}

// ─── Reversal ────────────────────────────────────────────────────────────────

/**
 * Undo a ledger entry by adding a new entry that cancels it. The original is
 * never edited or deleted. SERVER/ADMIN ONLY: callers must check permissions.
 *
 * - The amount comes from the original entry, never from the caller.
 * - The reversal's ID is derived from the original's ID, so an entry can be
 *   reversed at most once.
 * - Policy: a reversal that would leave the wallet below zero is refused.
 * - Reversing a purchase refunds the coins. It does not revoke the item.
 */
export async function reverseEntry(entryId: string, reason: string): Promise<ApplyResult> {
  const db = getDb();
  const originalRef = db.doc(`${LEDGER}/${entryId}`);
  const reversalRef = db.doc(`${LEDGER}/${reversalIdFor(entryId)}`);

  return db.runTransaction<ApplyResult>(async (tx) => {
    const [original, existing] = await Promise.all([tx.get(originalRef), tx.get(reversalRef)]);

    if (!original.exists) throw new ReversalError("Entry not found.");
    const entry = original.data() as LedgerEntry;
    if (entry.type === "reversal") throw new ReversalError("A reversal cannot be reversed.");

    const walletRef = db.doc(`${WALLETS}/${entry.userId}`);
    const wallet = await tx.get(walletRef);
    const balance = balanceOf(wallet);

    if (existing.exists) return { status: "duplicate", balance };

    const newBalance = balance - entry.amount;
    if (newBalance < 0) {
      throw new ReversalError("Reversing this entry would leave the wallet below zero.");
    }

    tx.set(
      reversalRef,
      toLedgerDoc({
        userId: entry.userId,
        amount: -entry.amount,
        type: "reversal",
        reason,
        balanceAfter: newBalance,
        reverses: entryId,
      })
    );
    tx.set(
      walletRef,
      { balance: newBalance, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );

    return { status: "applied", balance: newBalance };
  }, TX_OPTIONS);
}

// ─── Reconciliation ──────────────────────────────────────────────────────────

/**
 * Compare the cached balance with the sum of the ledger. If they disagree, the
 * ledger is right. Pass { fix: true } to correct the cached balance.
 *
 * Reads the whole ledger for the user, which is fine for a demo. For large
 * ledgers use a Firestore sum() aggregation, and run it when the wallet is idle
 * (a write landing mid-check can look like a mismatch).
 */
export async function reconcileBalance(userId: string, options: { fix?: boolean } = {}) {
  const db = getDb();
  const walletRef = db.doc(`${WALLETS}/${userId}`);

  const [entries, wallet] = await Promise.all([
    db.collection(LEDGER).where("userId", "==", userId).get(),
    walletRef.get(),
  ]);

  const ledgerSum = entries.docs.reduce((sum, doc) => sum + (doc.data().amount as number), 0);
  const cached = balanceOf(wallet);
  const matches = ledgerSum === cached;
  const fixed = !matches && options.fix === true;

  if (fixed) {
    await walletRef.set(
      { balance: ledgerSum, updatedAt: FieldValue.serverTimestamp() },
      { merge: true }
    );
  }

  return { userId, ledgerSum, cached, matches, fixed };
}

// ─── Reads for the UI ────────────────────────────────────────────────────────

function toIso(value: unknown): string | null {
  return value instanceof Timestamp ? value.toDate().toISOString() : null;
}

export async function getWallet(userId: string): Promise<{ balance: number }> {
  const wallet = await getDb().doc(`${WALLETS}/${userId}`).get();
  return { balance: balanceOf(wallet) };
}

export async function getRecentLedger(userId: string, limit = 20): Promise<LedgerRow[]> {
  const snapshot = await getDb()
    .collection(LEDGER)
    .where("userId", "==", userId)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();

  return snapshot.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      amount: data.amount as number,
      type: data.type as LedgerType,
      reason: data.reason as string,
      balanceAfter: data.balanceAfter as number,
      reverses: (data.reverses as string | undefined) ?? null,
      createdAt: toIso(data.createdAt),
    };
  });
}

export async function getRedemptions(userId: string, limit = 20): Promise<RedemptionRow[]> {
  const snapshot = await getDb()
    .collection(REDEMPTIONS)
    .where("userId", "==", userId)
    .orderBy("createdAt", "desc")
    .limit(limit)
    .get();

  return snapshot.docs.map((doc) => ({
    id: doc.id,
    itemId: doc.data().itemId as string,
    createdAt: toIso(doc.data().createdAt),
  }));
}
