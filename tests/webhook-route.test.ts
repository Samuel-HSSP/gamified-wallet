// Exercises the payment webhook route end to end against the emulator.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST } from "@/app/api/webhooks/payments/route";
import { signPayload } from "@/lib/webhook";
import { getWallet } from "@/lib/wallet";
import { newUser } from "./helpers";

const secret = "route-test-secret";
let previousSecret: string | undefined;

beforeAll(() => {
  previousSecret = process.env.PAYMENT_WEBHOOK_SECRET;
  process.env.PAYMENT_WEBHOOK_SECRET = secret;
});

afterAll(() => {
  if (previousSecret === undefined) delete process.env.PAYMENT_WEBHOOK_SECRET;
  else process.env.PAYMENT_WEBHOOK_SECRET = previousSecret;
});

function webhook(body: string, signature: string) {
  return new Request("http://localhost/api/webhooks/payments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-signature": signature },
    body,
  });
}

describe("payment webhook", () => {
  it("credits once when the same webhook is delivered twice", async () => {
    const userId = newUser();
    const body = JSON.stringify({ reference: "pay_abc12345", userId, coins: 100 });
    const signature = signPayload(body, secret);

    const first = await POST(webhook(body, signature));
    const second = await POST(webhook(body, signature));

    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ status: "applied" });
    expect(second.status).toBe(200); // 200 so the provider stops retrying
    expect(await second.json()).toEqual({ status: "duplicate" });
    expect((await getWallet(userId)).balance).toBe(100);
  });

  it("rejects a bad signature and credits nothing", async () => {
    const userId = newUser();
    const body = JSON.stringify({ reference: "pay_forged01", userId, coins: 100 });

    const response = await POST(webhook(body, "deadbeef"));

    expect(response.status).toBe(401);
    expect((await getWallet(userId)).balance).toBe(0);
  });

  it("rejects an invalid payload even when correctly signed", async () => {
    const body = JSON.stringify({ reference: "pay_neg00001", userId: newUser(), coins: -50 });

    const response = await POST(webhook(body, signPayload(body, secret)));

    expect(response.status).toBe(400);
  });
});
