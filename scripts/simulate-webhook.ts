// Sends the SAME signed payment webhook twice, like a provider retrying.
// The wallet should be credited once.
//
//   npm run simulate:webhook -- <userId> [coins]
//
// Requires the app to be running (npm run dev) and PAYMENT_WEBHOOK_SECRET in .env.local.

import { randomUUID } from "node:crypto";
import { signPayload } from "../lib/webhook";

const [userId, coinsArg] = process.argv.slice(2);
const secret = process.env.PAYMENT_WEBHOOK_SECRET;
const url = process.env.WEBHOOK_URL ?? "http://localhost:3000/api/webhooks/payments";

if (!userId || !secret) {
  console.error("Usage: npm run simulate:webhook -- <userId> [coins]");
  console.error("Also set PAYMENT_WEBHOOK_SECRET in .env.local.");
  process.exit(1);
}

const body = JSON.stringify({
  reference: `demo_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
  userId,
  coins: Number(coinsArg ?? 100),
});
const signature = signPayload(body, secret);

for (const attempt of [1, 2]) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-signature": signature },
    body,
  });
  console.log(`Delivery ${attempt}: HTTP ${response.status}`, await response.json());
}
