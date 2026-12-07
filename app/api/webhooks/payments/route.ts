// Payment webhook: how coins bought with real money reach the wallet.
//
// Providers retry webhooks and sometimes send the same one twice, so the
// provider's own transaction reference becomes the idempotency key. Credit only
// after the signature checks out, never because a browser says "I paid".
//
// This is provider-neutral. Real providers differ in header names and signing
// details, and most also recommend re-verifying the transaction through their
// API and checking the amount paid against your own price list before crediting.

import { verifySignature } from "@/lib/webhook";
import { credit, InvalidRequestError } from "@/lib/wallet";

const MAX_COINS_PER_PAYMENT = 100_000;
const REFERENCE_PATTERN = /^[A-Za-z0-9_-]{6,80}$/;

type PaymentEvent = { reference: string; userId: string; coins: number };

function parseEvent(raw: string): PaymentEvent | null {
  try {
    const data = JSON.parse(raw) as Record<string, unknown>;
    const { reference, userId, coins } = data;
    if (typeof reference !== "string" || !REFERENCE_PATTERN.test(reference)) return null;
    if (typeof userId !== "string" || userId.length === 0 || userId.length > 128) return null;
    if (typeof coins !== "number" || !Number.isSafeInteger(coins)) return null;
    if (coins <= 0 || coins > MAX_COINS_PER_PAYMENT) return null;
    return { reference, userId, coins };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const secret = process.env.PAYMENT_WEBHOOK_SECRET;
  if (!secret) {
    console.error("PAYMENT_WEBHOOK_SECRET is not set.");
    return Response.json({ error: "Webhook not configured." }, { status: 500 });
  }

  // Verify the signature over the RAW body, before parsing anything.
  const rawBody = await request.text();
  const signature = request.headers.get("x-signature") ?? "";
  if (!verifySignature(rawBody, signature, secret)) {
    return Response.json({ error: "Invalid signature." }, { status: 401 });
  }

  const event = parseEvent(rawBody);
  if (!event) return Response.json({ error: "Invalid payload." }, { status: 400 });

  try {
    const result = await credit(event.userId, event.coins, `payment_${event.reference}`, {
      reason: "Coin purchase",
    });
    // Answer 200 for repeats too, so the provider stops retrying.
    return Response.json({ status: result.status });
  } catch (error) {
    if (error instanceof InvalidRequestError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error(error);
    return Response.json({ error: "Could not credit the wallet." }, { status: 500 });
  }
}
