// Runs against the Firestore emulator:  npm test

import { describe, expect, it } from "vitest";
import { LEDGER } from "@/lib/collections";
import { getDb } from "@/lib/firebase-admin";
import { redeemNaive, redeemTransactionOnly, redeemWithIncrement } from "@/lib/variants";
import {
  credit,
  getRecentLedger,
  getWallet,
  InsufficientFundsError,
  InvalidRequestError,
  reconcileBalance,
  redeem,
  ReversalError,
  reverseEntry,
} from "@/lib/wallet";
import { entryIdFor, reversalIdFor } from "@/lib/collections";
import { newKey, newUser } from "./helpers";

async function fundedUser(coins = 100) {
  const userId = newUser();
  await credit(userId, coins, "test_seed");
  return userId;
}

async function ledgerCount(userId: string) {
  const snapshot = await getDb().collection(LEDGER).where("userId", "==", userId).get();
  return snapshot.size;
}

describe("credit", () => {
  it("creates the wallet and a ledger entry", async () => {
    const userId = newUser();
    const result = await credit(userId, 50, "reward_quiz-basics", { reason: "Quiz" });

    expect(result).toEqual({ status: "applied", balance: 50 });
    expect((await getWallet(userId)).balance).toBe(50);
    expect(await ledgerCount(userId)).toBe(1);
  });

  it("applies the same key only once (a webhook delivered twice)", async () => {
    const userId = newUser();
    const key = "payment_abc12345";

    const first = await credit(userId, 100, key);
    const second = await credit(userId, 100, key);

    expect(first.status).toBe("applied");
    expect(second.status).toBe("duplicate");
    expect((await getWallet(userId)).balance).toBe(100);
    expect(await ledgerCount(userId)).toBe(1);
  });

  it("rejects bad amounts and unsafe request keys", async () => {
    const userId = newUser();
    await expect(credit(userId, -5, newKey())).rejects.toBeInstanceOf(InvalidRequestError);
    await expect(credit(userId, 0, newKey())).rejects.toBeInstanceOf(InvalidRequestError);
    await expect(credit(userId, 1.5, newKey())).rejects.toBeInstanceOf(InvalidRequestError);
    await expect(credit(userId, 10, "bad/key/with/slashes")).rejects.toBeInstanceOf(
      InvalidRequestError
    );
    await expect(credit(userId, 10, "short")).rejects.toBeInstanceOf(InvalidRequestError);
    expect((await getWallet(userId)).balance).toBe(0);
  });
});

describe("redeem", () => {
  it("deducts coins, writes a ledger entry and grants the item together", async () => {
    const userId = await fundedUser(100);
    const result = await redeem(userId, 30, newKey(), { itemId: "profile-badge", reason: "Badge" });

    expect(result).toEqual({ status: "applied", balance: 70 });
    const ledger = await getRecentLedger(userId);
    expect(ledger.find((row) => row.amount === -30)?.balanceAfter).toBe(70);
  });

  it("rejects an overspend and writes nothing", async () => {
    const userId = await fundedUser(50);

    await expect(redeem(userId, 80, newKey())).rejects.toBeInstanceOf(InsufficientFundsError);

    expect((await getWallet(userId)).balance).toBe(50);
    expect(await ledgerCount(userId)).toBe(1); // only the seed credit
  });

  it("lets only one of two simultaneous purchases through", async () => {
    const userId = await fundedUser(100);

    const results = await Promise.allSettled([
      redeem(userId, 80, newKey()),
      redeem(userId, 80, newKey()),
    ]);

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter((r): r is PromiseRejectedResult => r.status === "rejected");
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0].reason).toBeInstanceOf(InsufficientFundsError);
    expect((await getWallet(userId)).balance).toBe(20);
    expect(await reconcileBalance(userId)).toMatchObject({ matches: true });
  });

  it("charges once when the same request arrives several times at once", async () => {
    const userId = await fundedUser(100);
    const key = newKey();

    const results = await Promise.all([
      redeem(userId, 30, key),
      redeem(userId, 30, key),
      redeem(userId, 30, key),
    ]);

    expect(results.filter((r) => r.status === "applied")).toHaveLength(1);
    expect(results.filter((r) => r.status === "duplicate")).toHaveLength(2);
    expect((await getWallet(userId)).balance).toBe(70);
    expect(await ledgerCount(userId)).toBe(2); // seed + one purchase
  });

  it("charges once when the same request is repeated later", async () => {
    const userId = await fundedUser(100);
    const key = newKey();

    await redeem(userId, 30, key);
    const repeat = await redeem(userId, 30, key);

    expect(repeat.status).toBe("duplicate");
    expect((await getWallet(userId)).balance).toBe(70);
  });
});

describe("the broken versions from the article", () => {
  // These tests PASS because they assert the bugs. They document why each
  // earlier version is not good enough.

  it("naive read-then-write: both simultaneous purchases succeed, one deduction is recorded", async () => {
    const userId = await fundedUser(100);

    const results = await Promise.allSettled([
      redeemNaive(userId, 80, { delayMs: 150 }),
      redeemNaive(userId, 80, { delayMs: 150 }),
    ]);

    expect(results.every((r) => r.status === "fulfilled")).toBe(true); // two items handed out
    expect((await getWallet(userId)).balance).toBe(20); // ...but charged for one
  });

  it("FieldValue.increment: both succeed and the balance goes below zero", async () => {
    const userId = await fundedUser(100);

    const results = await Promise.allSettled([
      redeemWithIncrement(userId, 80, { delayMs: 150 }),
      redeemWithIncrement(userId, 80, { delayMs: 150 }),
    ]);

    expect(results.every((r) => r.status === "fulfilled")).toBe(true);
    expect((await getWallet(userId)).balance).toBe(-60);
  });

  it("transaction without a request key: the same request is charged twice", async () => {
    const userId = await fundedUser(100);

    await redeemTransactionOnly(userId, 30);
    await redeemTransactionOnly(userId, 30); // the "same" request, sent again

    expect((await getWallet(userId)).balance).toBe(40);
  });
});

describe("reversals", () => {
  it("refunds a purchase with a new entry and keeps the original", async () => {
    const userId = await fundedUser(100);
    const key = newKey();
    await redeem(userId, 80, key);
    const entryId = entryIdFor(userId, key);

    const result = await reverseEntry(entryId, "Mistaken purchase");

    expect(result).toEqual({ status: "applied", balance: 100 });
    const original = await getDb().doc(`${LEDGER}/${entryId}`).get();
    expect(original.exists).toBe(true);
    expect(original.data()?.amount).toBe(-80);
    const reversal = await getDb().doc(`${LEDGER}/${reversalIdFor(entryId)}`).get();
    expect(reversal.data()).toMatchObject({ amount: 80, type: "reversal", reverses: entryId });
  });

  it("refunds only once, even if asked repeatedly", async () => {
    const userId = await fundedUser(100);
    const key = newKey();
    await redeem(userId, 80, key);
    const entryId = entryIdFor(userId, key);

    const results = await Promise.all([
      reverseEntry(entryId, "Refund"),
      reverseEntry(entryId, "Refund"),
      reverseEntry(entryId, "Refund"),
    ]);

    expect(results.filter((r) => r.status === "applied")).toHaveLength(1);
    expect((await getWallet(userId)).balance).toBe(100);
  });

  it("refuses to reverse a reversal", async () => {
    const userId = await fundedUser(100);
    const key = newKey();
    await redeem(userId, 80, key);
    const entryId = entryIdFor(userId, key);
    await reverseEntry(entryId, "Refund");

    await expect(reverseEntry(reversalIdFor(entryId), "Undo the refund")).rejects.toBeInstanceOf(
      ReversalError
    );
  });

  it("refuses a reversal that would leave the wallet below zero", async () => {
    const userId = newUser();
    const rewardKey = newKey("reward");
    await credit(userId, 100, rewardKey);
    await redeem(userId, 90, newKey()); // the user already spent the reward

    await expect(reverseEntry(entryIdFor(userId, rewardKey), "Mistaken credit")).rejects.toBeInstanceOf(
      ReversalError
    );
    expect((await getWallet(userId)).balance).toBe(10);
  });

  it("reports an unknown entry", async () => {
    await expect(reverseEntry("does-not-exist", "Nope")).rejects.toBeInstanceOf(ReversalError);
  });
});

describe("reconcileBalance", () => {
  it("matches after normal activity", async () => {
    const userId = await fundedUser(100);
    await redeem(userId, 30, newKey());
    await credit(userId, 50, newKey("reward"));

    expect(await reconcileBalance(userId)).toMatchObject({
      ledgerSum: 120,
      cached: 120,
      matches: true,
    });
  });

  it("detects a drifting balance and fixes it from the ledger", async () => {
    const userId = await fundedUser(100);
    // Simulate corruption: someone changes the cached balance directly.
    await getDb().doc(`wallets/${userId}`).update({ balance: 9999 });

    const check = await reconcileBalance(userId);
    expect(check).toMatchObject({ ledgerSum: 100, cached: 9999, matches: false, fixed: false });

    const repaired = await reconcileBalance(userId, { fix: true });
    expect(repaired.fixed).toBe(true);
    expect((await getWallet(userId)).balance).toBe(100);
  });
});
