import type { LedgerRow } from "@/lib/types";
import { ReverseButton } from "./ReverseButton";

function formatTime(iso: string | null): string {
  return iso ? `${iso.slice(0, 16).replace("T", " ")} UTC` : "";
}

function formatAmount(amount: number): string {
  return amount > 0 ? `+${amount}` : `−${Math.abs(amount)}`;
}

export function LedgerTable({ rows, isAdmin }: { rows: LedgerRow[]; isAdmin: boolean }) {
  if (rows.length === 0) {
    return <p className="empty">No entries yet. Claim a reward to create the first one.</p>;
  }

  // Entries that already have a reversal in this list can't be reversed again.
  const reversed = new Set(rows.map((row) => row.reverses).filter(Boolean));

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th scope="col">Amount</th>
            <th scope="col">Reason</th>
            <th scope="col">Balance after</th>
            <th scope="col">When</th>
            {isAdmin && <th scope="col">Admin</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className={row.amount > 0 ? "amount-credit" : "amount-debit"}>
                {formatAmount(row.amount)}
              </td>
              <td>
                {row.reason}
                {row.type === "reversal" && <span className="tag">reversal</span>}
              </td>
              <td>{row.balanceAfter}</td>
              <td>{formatTime(row.createdAt)}</td>
              {isAdmin && (
                <td>
                  {row.type !== "reversal" && !reversed.has(row.id) && (
                    <ReverseButton entryId={row.id} />
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
