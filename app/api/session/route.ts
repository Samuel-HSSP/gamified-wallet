// Exchanges a Firebase ID token for an httpOnly session cookie.
// This is how the server learns who is making a request.

import { NextResponse } from "next/server";
import { SESSION_COOKIE, SESSION_MAX_AGE_MS } from "@/lib/auth";
import { SIGNUP_BONUS } from "@/lib/catalog";
import { getAdminAuth } from "@/lib/firebase-admin";
import { credit } from "@/lib/wallet";

export async function POST(request: Request) {
  let idToken: unknown;
  try {
    ({ idToken } = await request.json());
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }
  if (typeof idToken !== "string" || idToken.length === 0) {
    return NextResponse.json({ error: "Missing idToken." }, { status: 400 });
  }

  try {
    const auth = getAdminAuth();
    const decoded = await auth.verifyIdToken(idToken);

    // Only trade a FRESH sign-in for a session (within the last 5 minutes).
    if (Date.now() / 1000 - decoded.auth_time > 5 * 60) {
      return NextResponse.json({ error: "Sign in again." }, { status: 401 });
    }

    const sessionCookie = await auth.createSessionCookie(idToken, {
      expiresIn: SESSION_MAX_AGE_MS,
    });

    // An event-based key: signing in ten times still gives the bonus once.
    await credit(decoded.uid, SIGNUP_BONUS, "signup_bonus", { reason: "Signup bonus" });

    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE, sessionCookie, {
      httpOnly: true, // JavaScript in the browser can't read it
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_MS / 1000,
    });
    return response;
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Could not create a session." }, { status: 401 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return response;
}
