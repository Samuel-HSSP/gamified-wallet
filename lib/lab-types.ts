// Types and copy for the double-spend lab. Safe to import from client code.

export type Scenario = "race" | "duplicate";
export type Strategy = "naive" | "increment" | "transaction" | "idempotent";
export type Outcome = "granted" | "rejected" | "ignored" | "error";

export type ExperimentResult = {
  scenario: Scenario;
  strategy: Strategy;
  startBalance: number;
  price: number;
  finalBalance: number;
  outcomes: Outcome[];
  /** How many purchases were handed out. */
  granted: number;
  /** Coins the wallet was actually charged. */
  charged: number;
  /** One purchase should be granted, and the wallet charged for exactly that. */
  correct: boolean;
};

export type ExperimentInfo = {
  scenario: Scenario;
  strategy: Strategy;
  title: string;
  description: string;
};

export const SCENARIOS: Record<Scenario, { title: string; description: string }> = {
  race: {
    title: "Two purchases at the same moment",
    description:
      "A wallet holds 100 coins and two requests each try to spend 80. Only one can succeed.",
  },
  duplicate: {
    title: "The same request arriving twice",
    description:
      "A wallet holds 100 coins and one 30-coin purchase is sent twice with the same request key (a double click, or a network retry). It should be charged once.",
  },
};

export const EXPERIMENTS: ExperimentInfo[] = [
  {
    scenario: "race",
    strategy: "naive",
    title: "Read, check, write",
    description: "Read the balance, check it, then write the number you calculated.",
  },
  {
    scenario: "race",
    strategy: "increment",
    title: "FieldValue.increment",
    description: "Atomic subtraction, but the balance check is still a separate step.",
  },
  {
    scenario: "race",
    strategy: "transaction",
    title: "Firestore transaction",
    description: "The check and the write happen together, all or nothing.",
  },
  {
    scenario: "duplicate",
    strategy: "transaction",
    title: "Transaction, no request key",
    description: "Each request is valid on its own, so both are charged.",
  },
  {
    scenario: "duplicate",
    strategy: "idempotent",
    title: "Transaction + idempotency key",
    description: "The key is the ledger entry's ID, so the repeat is recognised and ignored.",
  },
];

export const START_BALANCE = 100;
export const RACE_PRICE = 80;
export const DUPLICATE_PRICE = 30;
