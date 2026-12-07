// Firestore security rules. Runs against the Firestore emulator:  npm test

import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, it } from "vitest";

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "demo-gamified-wallet",
    firestore: { rules: readFileSync("firestore.rules", "utf8") },
  });

  // Seed with rules disabled (this is what the Admin SDK effectively does).
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "wallets/alice-rules"), { balance: 100 });
    await setDoc(doc(db, "wallets/bob-rules"), { balance: 5 });
    await setDoc(doc(db, "ledger/alice-rules_entry0001"), { userId: "alice-rules", amount: 100 });
    await setDoc(doc(db, "ledger/bob-rules_entry0001"), { userId: "bob-rules", amount: 5 });
    await setDoc(doc(db, "redemptions/alice-rules_entry0002"), { userId: "alice-rules", itemId: "profile-badge" });
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

describe("wallets", () => {
  it("lets a user read their own wallet", async () => {
    const db = testEnv.authenticatedContext("alice-rules").firestore();
    await assertSucceeds(getDoc(doc(db, "wallets/alice-rules")));
  });

  it("blocks reading someone else's wallet", async () => {
    const db = testEnv.authenticatedContext("bob-rules").firestore();
    await assertFails(getDoc(doc(db, "wallets/alice-rules")));
  });

  it("blocks signed-out reads", async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, "wallets/alice-rules")));
  });

  it("blocks a user from changing their own balance", async () => {
    const db = testEnv.authenticatedContext("alice-rules").firestore();
    await assertFails(updateDoc(doc(db, "wallets/alice-rules"), { balance: 1_000_000 }));
    await assertFails(setDoc(doc(db, "wallets/alice-rules"), { balance: 1_000_000 }));
    await assertFails(deleteDoc(doc(db, "wallets/alice-rules")));
  });

  it("blocks creating a wallet from the client", async () => {
    const db = testEnv.authenticatedContext("carol-rules").firestore();
    await assertFails(setDoc(doc(db, "wallets/carol-rules"), { balance: 1_000_000 }));
  });
});

describe("ledger", () => {
  it("lets a user query their own entries", async () => {
    const db = testEnv.authenticatedContext("alice-rules").firestore();
    await assertSucceeds(
      getDocs(query(collection(db, "ledger"), where("userId", "==", "alice-rules")))
    );
  });

  it("blocks querying someone else's entries", async () => {
    const db = testEnv.authenticatedContext("bob-rules").firestore();
    await assertFails(
      getDocs(query(collection(db, "ledger"), where("userId", "==", "alice-rules")))
    );
  });

  it("blocks an unfiltered query (rules are not filters)", async () => {
    const db = testEnv.authenticatedContext("alice-rules").firestore();
    await assertFails(getDocs(collection(db, "ledger")));
  });

  it("blocks writing, editing or deleting entries", async () => {
    const db = testEnv.authenticatedContext("alice-rules").firestore();
    await assertFails(setDoc(doc(db, "ledger/forged-entry"), { userId: "alice-rules", amount: 1_000_000 }));
    await assertFails(updateDoc(doc(db, "ledger/alice-rules_entry0001"), { amount: 1_000_000 }));
    await assertFails(deleteDoc(doc(db, "ledger/alice-rules_entry0001")));
  });
});

describe("redemptions and everything else", () => {
  it("lets a user read their own redemptions but not write them", async () => {
    const db = testEnv.authenticatedContext("alice-rules").firestore();
    await assertSucceeds(getDoc(doc(db, "redemptions/alice-rules_entry0002")));
    await assertFails(setDoc(doc(db, "redemptions/free-item"), { userId: "alice-rules", itemId: "discount-code" }));
  });

  it("denies collections the rules don't mention", async () => {
    const db = testEnv.authenticatedContext("alice-rules").firestore();
    await assertFails(getDoc(doc(db, "anything/else")));
    await assertFails(setDoc(doc(db, "anything/else"), { hello: "world" }));
  });
});
