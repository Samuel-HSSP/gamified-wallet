// Makes sure the /lab page tells the truth about each version.

import { describe, expect, it } from "vitest";
import { runExperiment } from "@/lib/lab";

describe("lab experiments", () => {
  it("naive: two purchases granted, one deduction", async () => {
    const result = await runExperiment("race", "naive");
    expect(result).toMatchObject({ granted: 2, charged: 80, correct: false });
  });

  it("increment: two purchases granted, balance below zero", async () => {
    const result = await runExperiment("race", "increment");
    expect(result).toMatchObject({ granted: 2, finalBalance: -60, correct: false });
  });

  it("transaction: exactly one purchase granted", async () => {
    const result = await runExperiment("race", "transaction");
    expect(result).toMatchObject({ granted: 1, charged: 80, correct: true });
  });

  it("duplicate request without a key: charged twice", async () => {
    const result = await runExperiment("duplicate", "transaction");
    expect(result).toMatchObject({ granted: 2, charged: 60, correct: false });
  });

  it("duplicate request with an idempotency key: charged once", async () => {
    const result = await runExperiment("duplicate", "idempotent");
    expect(result).toMatchObject({ granted: 1, charged: 30, correct: true });
    expect(result.outcomes).toContain("ignored");
  });
});
