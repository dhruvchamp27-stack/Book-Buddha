import type { ReactElement } from "react";
import { Link, useParams } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../lib/date-entry.js";
import { useCustomerStatement } from "./api.js";

const TYPE_WORDS: Record<string, string> = {
  OPENING: "Opening balance",
  INVOICE: "Invoice",
  CREDIT_NOTE: "Credit note",
  CREDIT_APPLIED: "Credit used",
  PAYMENT: "Payment",
  OPENING_RECEIPT: "Payment on opening balance",
  OPENING_CREDIT: "Opening credit",
  OPENING_CREDIT_REFUND: "Refund of opening credit",
};
const typeWord = (t: string): string => TYPE_WORDS[t] ?? t.charAt(0) + t.slice(1).toLowerCase().replace(/_/g, " ");
const num = "text-right whitespace-nowrap tabular-nums";

/** A customer's statement of account, every figure straight from the server. */
export function CustomerStatementPanel(): ReactElement {
  const { id } = useParams();
  const q = useCustomerStatement(id);
  const s = q.data;

  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1">{s ? `Statement for ${s.customerName}` : "Customer statement"}</h1>
        <p className="text-body text-text-muted">Statement of all activity. A date range comes in a later update.</p>
      </div>
      {q.isPending && <p role="status" className="text-body text-text-muted">Loading the statement…</p>}
      {q.isError && (
        <p role="alert" className="text-body text-danger">
          Couldn't load this statement. Your records are safe. Go back and try again.
        </p>
      )}
      {s && (
        <section aria-label="Statement" className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
          {s.rows.length === 0 ? (
            <p className="p-ds-6 text-center text-body text-text-muted">No activity for this customer yet.</p>
          ) : (
            <table className="w-full table-fixed border-collapse text-body">
              <caption className="sr-only">Statement of account for {s.customerName}</caption>
              <thead>
                <tr className="h-9 border-b border-border bg-surface-sunken text-left text-small text-text-muted">
                  <th scope="col" className="w-24 px-ds-3 font-medium">Date</th>
                  <th scope="col" className="w-48 px-ds-3 font-medium">Type</th>
                  <th scope="col" className="px-ds-3 font-medium">Number</th>
                  <th scope="col" className={`w-36 px-ds-3 font-medium ${num}`}>Amount</th>
                  <th scope="col" className={`w-36 px-ds-3 font-medium ${num}`}>Balance</th>
                </tr>
              </thead>
              <tbody>
                {s.rows.map((r, i) => (
                  <tr key={i} className="h-9 border-b border-border">
                    <td className="px-ds-3 whitespace-nowrap">{formatDateShort(r.date)}</td>
                    <td className="px-ds-3">
                      {typeWord(r.type)}
                      {r.isReversal ? " (reversal)" : ""}
                    </td>
                    <td className="px-ds-3 truncate">
                      {r.type === "INVOICE" || r.type === "PAYMENT" ? <Link className="text-primary underline" to={`/invoices/${r.documentId}`}>{r.reference}</Link> : r.reference}
                    </td>
                    <td className={`px-ds-3 ${num}`}><MoneyText paise={r.amountPaise} /></td>
                    <td className={`px-ds-3 ${num}`}><MoneyText paise={r.balancePaise} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="flex flex-col items-end gap-1 border-t border-border p-ds-4">
            <p className="text-body-medium">
              Closing balance <MoneyText paise={s.closingBalancePaise} />
            </p>
            <p className="text-body text-text-muted">
              Credit not yet used <MoneyText paise={s.unappliedCreditPaise} />
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
