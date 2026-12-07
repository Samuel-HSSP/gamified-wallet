// Who is making this request? SERVER ONLY.
//
// Flow: the browser signs in with Firebase Auth, sends its ID token to
// POST /api/session, and the server swaps it for an httpOnly session cookie.
// From then on, server actions and pages read that cookie here. We never trust
// a user ID sent by the client.

import { cookies } from "next/headers";
import { getAdminAuth } from "./firebase-admin";

export const SESSION_COOKIE = "session";
// Firebase allows session cookies from 5 minutes to 14 days.
export const SESSION_MAX_AGE_MS = 5 * 24 * 60 * 60 * 1000;

export class AuthError extends Error {
  constructor(message = "You need to sign in.") {
    super(message);
    this.name = "AuthError";
  }
}

/** The signed-in user's ID, or null. Use this where being signed out is normal. */
export async function getOptionalUserId(): Promise<string | null> {
  const sessionCookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!sessionCookie) return null;

  try {
    // `true` also checks that the session has not been revoked.
    const decoded = await getAdminAuth().verifySessionCookie(sessionCookie, true);
    return decoded.uid;
  } catch {
    return null;
  }
}

/** The signed-in user's ID, or throws AuthError. Use this in server actions. */
export async function getVerifiedUserId(): Promise<string> {
  const userId = await getOptionalUserId();
  if (!userId) throw new AuthError();
  return userId;
}

/** Admins are listed in the ADMIN_UIDS environment variable. */
export function isAdmin(userId: string): boolean {
  const admins = (process.env.ADMIN_UIDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  return admins.includes(userId);
}
