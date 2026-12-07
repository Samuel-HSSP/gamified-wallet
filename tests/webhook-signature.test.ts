import { describe, expect, it } from "vitest";
import { signPayload, verifySignature } from "@/lib/webhook";

const secret = "test-secret";
const body = JSON.stringify({ reference: "pay_123456", userId: "u1", coins: 100 });

describe("webhook signatures", () => {
  it("accepts a correct signature", () => {
    expect(verifySignature(body, signPayload(body, secret), secret)).toBe(true);
  });

  it("rejects a tampered body", () => {
    const signature = signPayload(body, secret);
    expect(verifySignature(body.replace("100", "100000"), signature, secret)).toBe(false);
  });

  it("rejects a signature made with a different secret", () => {
    expect(verifySignature(body, signPayload(body, "other-secret"), secret)).toBe(false);
  });

  it("rejects empty and malformed signatures without throwing", () => {
    expect(verifySignature(body, "", secret)).toBe(false);
    expect(verifySignature(body, "not-hex", secret)).toBe(false);
    expect(verifySignature(body, "abcd", secret)).toBe(false);
  });
});
