import { redirect } from "next/navigation";
import { getOptionalUserId, isAdmin } from "@/lib/auth";
import { CATALOG, REWARDS } from "@/lib/catalog";
import { getRecentLedger, getRedemptions, getWallet } from "@/lib/wallet";
import { BalanceCard } from "./BalanceCard";
import { ClaimRewardButton } from "./ClaimRewardButton";
import { LedgerTable } from "./LedgerTable";
import { RedeemButton } from "./RedeemButton";
import { TamperPanel } from "./TamperPanel";
import { WalletProvider } from "./WalletProvider";

export default async function WalletPage() {
  const userId = await getOptionalUserId();
  if (!userId) redirect("/");

  // The real numbers, read on the server. Refreshed by revalidatePath() after each action.
  const [wallet, ledger, redemptions] = await Promise.all([
    getWallet(userId),
    getRecentLedger(userId),
    getRedemptions(userId),
  ]);

  return (
    <WalletProvider balance={wallet.balance}>
      <h1>Wallet</h1>
      <BalanceCard userId={userId} />

      <section>
        <h2>Earn coins</h2>
        <ul className="cards">
          {Object.entries(REWARDS).map(([rewardId, reward]) => (
            <li key={rewardId} className="card">
              <div>
                <h3>{reward.name}</h3>
                <p>{reward.description}</p>
              </div>
              <ClaimRewardButton rewardId={rewardId} coins={reward.coins} />
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Spend coins</h2>
        <ul className="cards">
          {Object.entries(CATALOG).map(([itemId, item]) => (
            <li key={itemId} className="card">
              <div>
                <h3>{item.name}</h3>
                <p>{item.description}</p>
              </div>
              <RedeemButton itemId={itemId} name={item.name} price={item.price} />
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Your items</h2>
        {redemptions.length === 0 ? (
          <p className="empty">Nothing redeemed yet.</p>
        ) : (
          <ul className="plain">
            {redemptions.map((redemption) => (
              <li key={redemption.id}>
                {CATALOG[redemption.itemId]?.name ?? redemption.itemId}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Ledger</h2>
        <p className="lede">
          Every change to your balance, newest first. Entries are never edited or deleted.
        </p>
        <LedgerTable rows={ledger} isAdmin={isAdmin(userId)} />
      </section>

      <section>
        <h2>Try to cheat</h2>
        <p className="lede">
          These run in your browser with the Firebase client SDK, the same way anyone could from
          dev tools.
        </p>
        <TamperPanel />
      </section>
    </WalletProvider>
  );
}
