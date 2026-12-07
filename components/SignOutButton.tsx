"use client";

import { signOut } from "firebase/auth";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { getClientAuth } from "@/lib/firebase-client";

export function SignOutButton() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    await fetch("/api/session", { method: "DELETE" });
    await signOut(getClientAuth());
    router.push("/");
    router.refresh();
  }

  return (
    <button type="button" className="small secondary" onClick={handleSignOut} disabled={busy}>
      Sign out
    </button>
  );
}
