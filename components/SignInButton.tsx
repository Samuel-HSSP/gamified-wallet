"use client";

import { signInAnonymously } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getClientAuth } from "@/lib/firebase-client";

// Demo sign-in: an anonymous Firebase account, so there are no forms to build.
// Swap signInAnonymously for your own sign-in method; everything after it
// (exchanging the ID token for a session cookie) stays the same.

export function SignInButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      const credential = await signInAnonymously(getClientAuth());
      const idToken = await credential.user.getIdToken();

      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      if (!response.ok) throw new Error("The server refused the session.");

      router.push("/wallet");
      router.refresh();
    } catch (err) {
      console.error(err);
      setError("Couldn't sign in. Are the Firebase emulators running?");
      setBusy(false);
    }
  }

  return (
    <div className="action">
      <button type="button" onClick={signIn} disabled={busy}>
        {busy ? "Signing in…" : "Start with a guest wallet"}
      </button>
      {error && (
        <p className="note note-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
