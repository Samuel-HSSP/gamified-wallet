// Signing and verifying payment webhooks (HMAC-SHA256 over the raw body).
// Real providers document their own header name and signing scheme; the idea
// is the same: prove the message came from them and was not altered.

import { createHmac, timingSafeEqual } from "node:crypto";

export function signPayload(rawBody: string, secret: string): string {
  return createHmac("sha256", secret).update(rawBody).digest("hex");
}

export function verifySignature(rawBody: string, signature: string, secret: string): boolean {
  const expected = Buffer.from(signPayload(rawBody, secret), "hex");
  let received: Buffer;
  try {
    received = Buffer.from(signature, "hex");
  } catch {
    return false;
  }
  // timingSafeEqual throws if the lengths differ, so compare lengths first.
  return received.length === expected.length && timingSafeEqual(received, expected);
}
