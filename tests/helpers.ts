import { randomUUID } from "node:crypto";

/** A fresh user per test, so tests never share data. */
export function newUser(): string {
  return `u${randomUUID().replace(/-/g, "").slice(0, 14)}`;
}

/** A valid request key. */
export function newKey(prefix = "req"): string {
  return `${prefix}_${randomUUID()}`;
}
