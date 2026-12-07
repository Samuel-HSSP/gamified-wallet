import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SignOutButton } from "@/components/SignOutButton";
import { getOptionalUserId } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: "Gamified wallet",
  description:
    "A ledger-based wallet with Firebase and Next.js: transactions, server-only writes, and idempotency keys.",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const userId = await getOptionalUserId();

  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <Link href="/" className="brand">
            Gamified wallet
          </Link>
          <nav aria-label="Main">
            {userId && (
              <>
                <Link href="/wallet">Wallet</Link>
                <Link href="/lab">Lab</Link>
                <SignOutButton />
              </>
            )}
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
