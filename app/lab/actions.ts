"use server";

import { AuthError, getVerifiedUserId } from "@/lib/auth";
import { isKnownExperiment, runExperiment } from "@/lib/lab";
import type { ExperimentResult, Scenario, Strategy } from "@/lib/lab-types";

export type LabResponse =
  | { ok: true; result: ExperimentResult }
  | { ok: false; message: string };

export async function runExperimentAction(
  scenario: Scenario,
  strategy: Strategy
): Promise<LabResponse> {
  try {
    await getVerifiedUserId(); // signed-in users only
    if (!isKnownExperiment(scenario, strategy)) {
      return { ok: false, message: "Unknown experiment." };
    }
    return { ok: true, result: await runExperiment(scenario, strategy) };
  } catch (error) {
    if (error instanceof AuthError) return { ok: false, message: "Sign in first." };
    console.error(error);
    return { ok: false, message: "The experiment failed. Check the server logs." };
  }
}
