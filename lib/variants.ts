// The BROKEN and half-fixed versions from the article, kept so you can watch
// them fail (see /lab and tests/wallet.test.ts). Do not use these in real code.
//
// Each takes an optional `delayMs` that pauses between the check and the write.
// Real networks create that gap on their own; the delay just makes the bug
// show up every time instead of once in a while.

import { FieldValue } from "firebase-admin/firestore";
import { LEDGER, WALLETS } from "./collections";
import { getDb } from "./firebase-admin";
import { InsufficientFundsError } from "./wallet";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Options = { delayMs?: number };

/**
 * Version 1: read, check, then write a number you calculated yourself.
 * Two simultaneous requests both read the same old balance and both succeed.
 */
export async function redeemNaive(userId: string, price: number, { delayMs = 0 }: Options = {}) {
  const walletRef = getDb().doc(`${WALLETS}/${userId}`);

  const snap = await walletRef.get(); // 1. read the balance
  const balance = snap.data()?.balance ?? 0;
  if (balance < price) throw new InsufficientFundsError(balance, price); // 2. check
  if (delayMs) await sleep(delayMs);
  await walletRef.update({ balance: balance - price }); // 3. write the new number
}

/**
 * Version 2: FieldValue.increment. The subtraction is atomic, so no update is
 * lost, but the check and the subtraction are still two separate steps. Both
 * requests pass the check, and the balance goes below zero.
 */
export async function redeemWithIncrement(
  userId: string,
  price: number,
  { delayMs = 0 }: Options = {}
) {
  const walletRef = getDb().doc(`${WALLETS}/${userId}`);

  const snap = await walletRef.get();
  const balance = snap.data()?.balance ?? 0;
  if (balance < price) throw new InsufficientFundsError(balance, price);
  if (delayMs) await sleep(delayMs);
  await walletRef.update({ balance: FieldValue.increment(-price) });
}

/**
 * Version 3: a transaction around the check and the write. Fixes the race, but
 * has no idempotency key, so the same request sent twice is charged twice.
 */
export async function redeemTransactionOnly(userId: string, price: number) {
  const db = getDb();
  const walletRef = db.doc(`${WALLETS}/${userId}`);
  const ledgerRef = db.collection(LEDGER).doc(); // a fresh ID every time

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(walletRef);
    const balance = snap.data()?.balance ?? 0;
    if (balance < price) throw new InsufficientFundsError(balance, price);

    tx.set(ledgerRef, {
      userId,
      amount: -price,
      type: "debit",
      reason: "Redemption (transaction only)",
      balanceAfter: balance - price,
      createdAt: FieldValue.serverTimestamp(),
    });
    tx.update(walletRef, { balance: balance - price, updatedAt: FieldValue.serverTimestamp() });
  });
}
