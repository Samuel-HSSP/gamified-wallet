"use client";

import { doc, getDoc, updateDoc } from "firebase/firestore";
import { useState } from "react";
import { WALLETS } from "@/lib/collections";
import { getClientAuth, getClientDb } from "@/lib/firebase-client";

// Tries what a curious user could try from the browser console. Reading your own
// wallet is allowed by the security rules. Writing to it is not.

export function TamperPanel() {
  const [log, setLog] = useState<string | null>(null);

  async function currentUid(): Promise<string | null> {
    const auth = getClientAuth();
    await auth.authStateReady();
    return auth.currentUser?.uid ?? null;
  }

  async function readOwnBalance() {
    const uid = await currentUid();
    if (!uid) return setLog("This browser isn't signed in to Firebase. Sign out and sign in again.");
    try {
      const snap = await getDoc(doc(getClientDb(), WALLETS, uid));
      setLog(`Allowed. Read straight from Firestore: balance = ${snap.data()?.balance ?? 0}.`);
    } catch (error) {
      setLog(`Blocked: ${(error as { code?: string }).code ?? "unknown error"}.`);
    }
  }

  async function tamperWithBalance() {
    const uid = await currentUid();
    if (!uid) return setLog("This browser isn't signed in to Firebase. Sign out and sign in again.");
    try {
      await updateDoc(doc(getClientDb(), WALLETS, uid), { balance: 1_000_000 });
      setLog("The write succeeded. Your security rules are NOT protecting the wallet!");
    } catch (error) {
      setLog(
        `Blocked by the security rules (${(error as { code?: string }).code ?? "unknown error"}). Your balance is unchanged.`
      );
    }
  }

  return (
    <div>
      <div className="button-row">
        <button type="button" className="secondary" onClick={readOwnBalance}>
          Read my balance from the browser
        </button>
        <button type="button" className="danger" onClick={tamperWithBalance}>
          Set my balance to 1,000,000
        </button>
      </div>
      {log && (
        <p className="note" role="status">
          {log}
        </p>
      )}
    </div>
  );
}
