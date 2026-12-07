import Link from "next/link";
import { SignInButton } from "@/components/SignInButton";
import { getOptionalUserId } from "@/lib/auth";

const PROBLEMS = [
  {
    problem: "A user edits their own balance",
    answer: "Security rules deny every client write. Only server code, using the Admin SDK, changes a wallet.",
  },
  {
    problem: "Two requests spend the same coins",
    answer: "The balance check and the update happen inside one Firestore transaction.",
  },
  {
    problem: "The same request arrives twice",
    answer: "An idempotency key is the ledger entry's ID, so a repeat is recognised and ignored.",
  },
  {
    problem: "Nobody can explain a balance",
    answer: "A ledger records every change. The balance is only a cached sum of it.",
  },
];

export default async function HomePage() {
  const userId = await getOptionalUserId();

  return (
    <>
      <h1>A wallet that survives real users</h1>
      <p className="lede">
        Companion code for the article on building a gamification wallet with Firebase and
        Next.js. A points field is easy to build and easy to break. This project fixes the four
        ways it breaks.
      </p>

      {userId ? (
        <p className="button-row">
          <Link href="/wallet" className="button">
            Open your wallet
          </Link>
          <Link href="/lab" className="button secondary">
            Break the broken versions
          </Link>
        </p>
      ) : (
        <SignInButton />
      )}

      <h2>Four problems, four answers</h2>
      <dl className="problems">
        {PROBLEMS.map((item) => (
          <div key={item.problem}>
            <dt>{item.problem}</dt>
            <dd>{item.answer}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}
