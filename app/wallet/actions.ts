"use server";

// Server actions: the "teller". The browser may ask; only this code decides.
//
// For every request we answer four questions:
//   1. Who is asking?            -> the session cookie, never a user ID from the client
//   2. What do they want?        -> prices and rewards come from our own tables
//   3. Are they allowed?         -> admin-only actions check ADMIN_UIDS
//   4. Is this a repeat?         -> the request key, checked inside the transaction
//
// Expected problems ("not enough coins") are RETURNED as a result so the UI can
// show them calmly. Unexpected problems are logged and given a generic message.

import { revalidatePath } from "next/cache";
import { AuthError, getVerifiedUserId, isAdmin } from "@/lib/auth";
import { getItem, getReward } from "@/lib/catalog";
import {
  credit,
  InsufficientFundsError,
  InvalidRequestError,
  isValidRequestKey,
  redeem,
  reverseEntry,
  ReversalError,
} from "@/lib/wallet";

export type ActionResult =
  | { ok: true; duplicate: boolean }
  | { ok: false; message: string };

function toFailure(error: unknown): ActionResult {
  if (error instanceof AuthError) {
    return { ok: false, message: "Your session has expired. Sign in again." };
  }
  if (error instanceof InsufficientFundsError) {
    return { ok: false, message: "Not enough coins." };
  }
  if (error instanceof InvalidRequestError || error instanceof ReversalError) {
    return { ok: false, message: error.message };
  }
  console.error(error); // a real surprise: log it, show a generic message
  return { ok: false, message: "Something went wrong. Please try again." };
}

export async function redeemAction(itemId: string, requestKey: string): Promise<ActionResult> {
  try {
    const userId = await getVerifiedUserId(); // 1. who is asking?

    const item = getItem(itemId); // 2. the SERVER decides the price
    if (!item) return { ok: false, message: "That item doesn't exist." };
    if (!isValidRequestKey(requestKey)) return { ok: false, message: "Invalid request." };

    const result = await redeem(userId, item.price, requestKey, {
      itemId,
      reason: `Redeemed: ${item.name}`,
    }); // 4. repeats are recognised inside the transaction

    revalidatePath("/wallet"); // refresh the real balance and history
    return { ok: true, duplicate: result.status === "duplicate" };
  } catch (error) {
    return toFailure(error);
  }
}

export async function claimRewardAction(rewardId: string): Promise<ActionResult> {
  try {
    const userId = await getVerifiedUserId();

    const reward = getReward(rewardId);
    if (!reward) return { ok: false, message: "That reward doesn't exist." };

    // 3. Are they allowed? In a real product, verify here that the user truly
    // completed the quiz before paying out. This demo trusts the click.

    // The key describes the reward itself, so each user can claim it only once.
    const result = await credit(userId, reward.coins, `reward_${rewardId}`, {
      reason: reward.name,
    });

    revalidatePath("/wallet");
    return { ok: true, duplicate: result.status === "duplicate" };
  } catch (error) {
    return toFailure(error);
  }
}

export async function reverseAction(entryId: string): Promise<ActionResult> {
  try {
    const userId = await getVerifiedUserId();
    if (!isAdmin(userId)) return { ok: false, message: "Only admins can reverse entries." };

    const result = await reverseEntry(entryId, "Reversed by an admin");

    revalidatePath("/wallet");
    return { ok: true, duplicate: result.status === "duplicate" };
  } catch (error) {
    return toFailure(error);
  }
}
