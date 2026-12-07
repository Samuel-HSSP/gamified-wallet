# Gamified wallet

Companion code for the article **Building a Gamification Wallet System with Firebase and Next.js**.

A points field is easy to build and easy to break. This project is a small, runnable wallet that fixes the four ways it breaks:

| Problem | The answer | Where to look |
|---|---|---|
| A user edits their own balance | Security rules deny every client write. Only server code (Admin SDK) changes a wallet. | `firestore.rules`, `lib/wallet.ts`, `app/wallet/actions.ts` |
| Two requests spend the same coins | The balance check and the update happen inside one Firestore transaction. | `redeem()` in `lib/wallet.ts` |
| The same request arrives twice | An idempotency key is the ledger entry's document ID, checked inside the transaction. | `credit()`, `redeem()`, `reverseEntry()` |
| Nobody can explain a balance | A ledger records every change. The balance is only a cached sum of it. | `lib/types.ts`, `reconcileBalance()` |

It also includes the **broken versions** from the article, so you can watch them fail, and tests that try to break every version.

## Quick start

You need Node 20.9+ and a JDK (the Firestore emulator runs on Java; see the [Firebase emulator docs](https://firebase.google.com/docs/emulator-suite/install_and_configure) for the version it needs). No Firebase project or credentials are required.

```bash
npm install
cp .env.example .env.local    # the defaults point at the local emulators

npm run emulators             # terminal 1: Auth + Firestore emulators
npm run dev                   # terminal 2: http://localhost:3000
```

Open the app, choose **Start with a guest wallet**, and you get a wallet with a signup bonus.

## What to try

- **Wallet** (`/wallet`): claim rewards, redeem items, and watch the ledger. Tap **Redeem** and the balance changes instantly (a guess); the server then confirms or corrects it. Try spending more than you have.
- **Try to cheat** (bottom of `/wallet`): the browser can read its own wallet but cannot write to it. The security rules block it.
- **Lab** (`/lab`): runs the broken versions from the article against throwaway wallets and shows exactly how each one fails:
  - read, check, write: two purchases granted, one deduction recorded
  - `FieldValue.increment`: two purchases granted, balance below zero
  - transaction: exactly one purchase granted
  - the same request twice: charged twice without a key, once with one
- **Payment webhook**: with the app running, send the same signed webhook twice and see the wallet credited once:

  ```bash
  npm run simulate:webhook -- <your user ID> 100
  ```

  Your user ID is shown on the wallet page.
- **Reversals** (admin only): copy your user ID from the wallet page into `ADMIN_UIDS` in `.env.local`, restart `npm run dev`, and a **Reverse** button appears on ledger rows. A reversal adds a new cancelling entry; the original stays. An entry can be reversed once.
- **Reconciliation**: check that a cached balance equals the sum of its ledger:

  ```bash
  npm run reconcile -- <user ID> [--fix]
  ```

## Tests

```bash
npm test          # starts the Firestore emulator, runs every test, shuts it down
npm run test:unit # just the webhook signature tests (no emulator needed)
```

`tests/wallet.test.ts` fires simultaneous requests with `Promise.all`: overspending, the same request several times at once, repeated reversals. It also asserts the bugs in the broken versions, so those tests pass *because* the old code fails. `tests/rules.test.ts` checks the security rules, and `tests/webhook-route.test.ts` checks the payment webhook end to end.

## Where the article's code lives

| Article section | File |
|---|---|
| Designing The Data Model | `lib/types.ts`, `lib/collections.ts` |
| Why Simple Updates Fail | `lib/variants.ts` (`redeemNaive`, `redeemWithIncrement`, `redeemTransactionOnly`) |
| The transaction fix | `redeem()` in `lib/wallet.ts` |
| Locking Down The Wallet | `firestore.rules`, `lib/firebase-admin.ts`, `lib/auth.ts`, `app/api/session/route.ts` |
| The server action (the "teller") | `app/wallet/actions.ts` |
| Keeping The Interface Honest | `app/wallet/RedeemButton.tsx`, `app/wallet/WalletProvider.tsx` |
| Redemptions And Edge Cases | `redeem()`, `reverseEntry()`, `isValidRequestKey()` in `lib/wallet.ts` |
| Funding the wallet with payments | `app/api/webhooks/payments/route.ts`, `lib/webhook.ts` |

## How the pieces fit

```
Browser                          Server (Next.js)                      Firestore
───────                          ────────────────                      ─────────
sign in (Firebase Auth)
send ID token  ───────────────►  /api/session: verify, set httpOnly
                                 session cookie, signup bonus (credit)

click "Redeem"
  guess new balance (optimistic)
  call server action  ─────────►  redeemAction:
                                   1. who? session cookie
                                   2. price from our own catalog
                                   3. redeem() ───────────────────────►  one transaction:
                                                                          read wallet + ledger key
                                                                          check key is new
                                                                          check balance
                                                                          write ledger entry
                                                                          update balance
                                                                          grant item
  ◄───────────────────────────  result + revalidatePath("/wallet")
  drop the guess, show the real balance
```

The browser may *ask*; only the server *decides*.

## Design notes

- **Collections.** `wallets/{userId}` holds the cached balance. `ledger/{userId}_{requestKey}` holds one entry per request, so the document ID itself enforces "once". `redemptions/{userId}_{requestKey}` records items granted, written in the same transaction as the purchase.
- **Request keys.** Validated before use (letters, numbers, `-`, `_`, 8-100 characters), because they become part of a document ID. Keys describe the intention: a random UUID per purchase attempt, `reward_<id>` for one-time rewards, `signup_bonus`, or `payment_<provider reference>`.
- **A transaction can run more than once**, so nothing with side effects (emails, payment calls) belongs inside it.
- **Reversals** refuse to go below zero and cannot be reversed themselves. Reversing a purchase refunds the coins; it does not revoke the item. Both are product decisions you may want to change.
- **Optimistic UI.** `useOptimistic` holds the guess; `revalidatePath` brings the real balance back in the same round trip as the action, so there is no flicker.
- **The Admin SDK ignores security rules.** That is why it only runs on the server, and why credentials live in server-only environment variables.

## Running against a real Firebase project

1. Create a project, enable **Firestore** and **Authentication** (the demo uses the *Anonymous* provider; replace `signInAnonymously` in `components/SignInButton.tsx` with your own sign-in method).
2. Create a service account key and set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` (server-only, never `NEXT_PUBLIC_`). Fill in the `NEXT_PUBLIC_FIREBASE_*` values and remove the emulator lines from `.env.local`.
3. Deploy the rules and indexes: `npx firebase deploy --only firestore:rules,firestore:indexes --project <your project>`. The ledger and redemption queries need the composite indexes in `firestore.indexes.json`.
4. Set a long random `PAYMENT_WEBHOOK_SECRET`.

## What this project does not include

It is a teaching project, so some production concerns are left out on purpose:

- **Rate limiting.** Add it to server actions, the session route and the webhook route. The lab endpoint writes to Firestore, so protect or remove it in production.
- **A real payment provider.** The webhook is provider-neutral. Real providers have their own signing scheme; most also recommend re-verifying the transaction through their API and checking the amount paid against your own price list before crediting.
- **Real reward verification.** `claimRewardAction` trusts the click. Verify the quiz was completed before paying out.
- **An admin tool.** Reversal buttons only appear on your own ledger. A real back office would search all users.
- **Reconciliation at scale.** `reconcileBalance` reads the whole ledger for a user. For large ledgers use a Firestore `sum()` aggregation, and run it when the wallet is idle.
- **Firestore limits.** A single wallet document is written a few times a second at most. If many users update one shared document (a global counter, say), read the current write-rate guidance in the Firestore docs.

## Troubleshooting

- **"Couldn't sign in. Are the Firebase emulators running?"** Start `npm run emulators`, and check `.env.local` has the emulator lines from `.env.example`.
- **A query fails with `FAILED_PRECONDITION` in production.** Deploy `firestore.indexes.json`.
- **Reverse buttons don't appear.** `ADMIN_UIDS` must contain your user ID exactly; restart the dev server after editing `.env.local`.
- **The browser says `permission-denied` on a read.** Rules are not filters: queries on `ledger` must include `where("userId", "==", <your uid>)`.
