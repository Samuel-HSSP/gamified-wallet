// Runs the double-spend experiments. SERVER ONLY.
//
// Each run uses a throwaway user ("lab-...") so it never touches a real wallet,
// and cleans up after itself.

import { randomUUID } from "node:crypto";
import { LEDGER, REDEMPTIONS, WALLETS } from "./collections";
import { getDb } from "./firebase-admin";
import {
  DUPLICATE_PRICE,
  EXPERIMENTS,
  RACE_PRICE,
  START_BALANCE,
  type ExperimentResult,
  type Outcome,
  type Scenario,
  type Strategy,
} from "./lab-types";
import { redeemNaive, redeemTransactionOnly, redeemWithIncrement } from "./variants";
import { credit, getWallet, InsufficientFundsError, redeem } from "./wallet";

export function isKnownExperiment(scenario: string, strategy: string): boolean {
  return EXPERIMENTS.some((e) => e.scenario === scenario && e.strategy === strategy);
}

export async function runExperiment(
  scenario: Scenario,
  strategy: Strategy
): Promise<ExperimentResult> {
  if (!isKnownExperiment(scenario, strategy)) {
    throw new Error(`Unknown experiment: ${scenario}/${strategy}`);
  }

  const price = scenario === "race" ? RACE_PRICE : DUPLICATE_PRICE;
  const userId = `lab-${randomUUID().replace(/-/g, "").slice(0, 16)}`;

  // Two requests. In the "race" scenario they are different purchases; in the
  // "duplicate" scenario they carry the same request key.
  const keyA = `lab_${randomUUID()}`;
  const keyB = scenario === "duplicate" ? keyA : `lab_${randomUUID()}`;

  try {
    await credit(userId, START_BALANCE, "lab_seed", { reason: "Lab starting balance" });

    const attempt = async (requestKey: string): Promise<Outcome> => {
      try {
        switch (strategy) {
          case "naive":
            await redeemNaive(userId, price, { delayMs: 100 });
            return "granted";
          case "increment":
            await redeemWithIncrement(userId, price, { delayMs: 100 });
            return "granted";
          case "transaction":
            await redeemTransactionOnly(userId, price);
            return "granted";
          case "idempotent": {
            const result = await redeem(userId, price, requestKey, { reason: "Lab purchase" });
            return result.status === "applied" ? "granted" : "ignored";
          }
        }
      } catch (error) {
        return error instanceof InsufficientFundsError ? "rejected" : "error";
      }
    };

    const outcomes = await Promise.all([attempt(keyA), attempt(keyB)]);
    const { balance: finalBalance } = await getWallet(userId);

    const granted = outcomes.filter((o) => o === "granted").length;
    const charged = START_BALANCE - finalBalance;

    return {
      scenario,
      strategy,
      startBalance: START_BALANCE,
      price,
      finalBalance,
      outcomes,
      granted,
      charged,
      correct: granted === 1 && charged === price,
    };
  } finally {
    await cleanup(userId);
  }
}

async function cleanup(userId: string) {
  const db = getDb();
  const [ledger, redemptions] = await Promise.all([
    db.collection(LEDGER).where("userId", "==", userId).get(),
    db.collection(REDEMPTIONS).where("userId", "==", userId).get(),
  ]);

  const batch = db.batch();
  ledger.docs.forEach((doc) => batch.delete(doc.ref));
  redemptions.docs.forEach((doc) => batch.delete(doc.ref));
  batch.delete(db.doc(`${WALLETS}/${userId}`));
  await batch.commit();
}
