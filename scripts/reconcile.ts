// Checks that a user's cached balance equals the sum of their ledger.
//
//   npm run reconcile -- <userId> [--fix]

import { reconcileBalance } from "../lib/wallet";

const args = process.argv.slice(2);
const userId = args.find((arg) => !arg.startsWith("--"));
const fix = args.includes("--fix");

if (!userId) {
  console.error("Usage: npm run reconcile -- <userId> [--fix]");
  process.exit(1);
}

const result = await reconcileBalance(userId, { fix });
console.log(result);
console.log(
  result.matches
    ? "The cached balance matches the ledger."
    : result.fixed
      ? "Mismatch found. The ledger is the truth, so the cached balance was corrected."
      : "Mismatch found. Run again with --fix to correct the cached balance from the ledger."
);
