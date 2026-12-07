// What users can buy and earn. Safe to import from client code.
//
// The browser uses these prices only to DISPLAY them and to guess the new
// balance. The server looks the price up again itself, so changing a price in
// the browser changes nothing real.

export type CatalogItem = { name: string; description: string; price: number };
export type Reward = { name: string; description: string; coins: number };

export const CATALOG: Record<string, CatalogItem> = {
  "profile-badge": {
    name: "Profile badge",
    description: "A badge that shows next to your name.",
    price: 30,
  },
  "streak-freeze": {
    name: "Streak freeze",
    description: "Keep your streak if you miss a day.",
    price: 50,
  },
  "discount-code": {
    name: "10% discount code",
    description: "A one-time code for the partner store.",
    price: 80,
  },
};

export const REWARDS: Record<string, Reward> = {
  "quiz-basics": {
    name: "Finish the Basics quiz",
    description: "Earn coins the first time you complete it.",
    coins: 50,
  },
  "quiz-advanced": {
    name: "Finish the Advanced quiz",
    description: "A bigger reward for a harder quiz.",
    coins: 120,
  },
};

export const SIGNUP_BONUS = 100;

/** Own-property lookups only, so keys like "constructor" never match. */
export function getItem(itemId: string): CatalogItem | undefined {
  return Object.hasOwn(CATALOG, itemId) ? CATALOG[itemId] : undefined;
}

export function getReward(rewardId: string): Reward | undefined {
  return Object.hasOwn(REWARDS, rewardId) ? REWARDS[rewardId] : undefined;
}
