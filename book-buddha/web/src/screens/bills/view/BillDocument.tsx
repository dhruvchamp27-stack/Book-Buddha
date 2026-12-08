import type { ReactElement } from "react";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../../lib/date-entry.js";
import { billBalance, billState, type PurchaseBill } from "../api.js";
import "./bill-print.css";

const percent = (basisPoints: number): string => String(basisPoints / 100);

function Row({ label, paise, strong = false }: { label: string; paise: number; strong?: boolean }): ReactElement {
  return (
    <div className={`flex items-baseline justify-between gap-ds-4 ${strong ? "border-t border-border pt-ds-2 text-body-strong" : "text-body"}`}>
      <dt>{label}</dt>
      <dd className="m-0 text-right">
        <MoneyText paise={paise} />
      </dd>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: string }): ReactElement {
  return (
    <div className="flex flex-col">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="m-0 text-body">{children}</dd>
    </div>
  );
}

/**
 * The bill as a document: supplier, dates, lines, totals, notes. Every amount is the server's figure
 * (subtotal, discount, extra charge, taxable, tax, round off, total, paid); "Balance due" is total minus paid, display only.
 * The server sends no amount per line, so the lines show quantity, rate and GST % only.
 */
export function BillDocument(props: {
  bill: PurchaseBill;
  supplierName: string | undefined;
  fairName: string | undefined;
  accountWords: string;
  modeWords: string;
}): ReactElement {
  const { bill } = props;
  const state = billState(bill);
  const cancelled = state === "CANCELLED";
  const mark = state === "PAID" ? "PAID" : cancelled ? "CANCELLED" : null;
  return (
    <article aria-label={`Bill ${bill.number}`} className="bill-print-doc flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
      {mark !== null && <div className="bill-print-mark">{mark}</div>}
      <header className="flex flex-wrap items-start justify-between gap-ds-4">
        <div className="flex flex-col">
          <span className="text-caption text-text-muted">Bill</span>
          <span className="text-h2">{bill.number}</span>
        </div>
        <dl className="m-0 flex flex-wrap gap-ds-6">
          <Fact label="Bill date">{formatDateShort(bill.billDate) || "—"}</Fact>
          <Fact label="Due date">{formatDateShort(bill.dueDate) || "—"}</Fact>
        </dl>
      </header>
      <dl className="m-0 flex flex-wrap gap-ds-6">
        <Fact label="Supplier">{props.supplierName ?? "—"}</Fact>
        {bill.supplierInvoiceNumber ? <Fact label="Supplier's invoice no.">{bill.supplierInvoiceNumber}</Fact> : null}
        {props.fairName !== undefined && <Fact label="Fair">{props.fairName}</Fact>}
      </dl>

      <table className="w-full border-collapse text-body">
        <caption className="sr-only">Lines on {bill.number}</caption>
        <thead>
          <tr className="h-9 border-b border-border text-left text-caption text-text-muted">
            <th scope="col" className="w-8 pr-ds-2 font-semibold">#</th>
            <th scope="col" className="pr-ds-2 font-semibold">Description</th>
            <th scope="col" className="w-20 pr-ds-2 text-right font-semibold">Qty</th>
            <th scope="col" className="w-32 pr-ds-2 text-right font-semibold">Rate</th>
            <th scope="col" className="w-20 text-right font-semibold">GST %</th>
          </tr>
        </thead>
        <tbody>
          {bill.lines.map((line, i) => (
            <tr key={`${i}-${line.description}`} className="h-9 border-b border-border">
              <td className="pr-ds-2 text-text-muted">{i + 1}</td>
              <td className="pr-ds-2">{line.description}</td>
              <td className="pr-ds-2 text-right tabular-nums">{line.quantity}</td>
              <td className="pr-ds-2 text-right">
                <MoneyText paise={line.unitPricePaise} />
              </td>
              <td className="text-right tabular-nums">{percent(line.taxRateBasisPoints ?? bill.taxRateBasisPoints)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-wrap items-start justify-between gap-ds-6">
        <div className="flex min-w-[200px] flex-1 flex-col gap-ds-3">
          {bill.paymentAccount === "CASH" && (
            <section aria-label="Paid at the time" className="flex flex-col gap-1">
              <p className="m-0 text-body-medium">Paid in cash/bank at the time</p>
              <p className="m-0 text-small text-text-muted">
                Account: {props.accountWords} · Mode: {props.modeWords}
                {bill.paymentReference ? ` · Reference: ${bill.paymentReference}` : ""}
              </p>
            </section>
          )}
          {bill.notes ? (
            <section aria-label="Notes" className="flex flex-col gap-1">
              <h3 className="m-0 text-caption text-text-muted">Notes</h3>
              <p className="m-0 whitespace-pre-wrap text-body">{bill.notes}</p>
            </section>
          ) : null}
          {cancelled && (
            <p className="m-0 text-body-medium">
              Cancelled — a reversal was posted.
              {bill.cancellationReason ? ` Reason: ${bill.cancellationReason}` : ""}
            </p>
          )}
        </div>

        <section aria-label="Totals" className="flex w-[320px] max-w-full flex-col gap-ds-2">
          <dl className="m-0 flex flex-col gap-ds-2">
            <Row label="Subtotal" paise={bill.subtotalPaise} />
            {bill.discountPaise > 0 && <Row label="Discount" paise={-bill.discountPaise} />}
            {bill.extraChargePaise > 0 && <Row label="Extra charge" paise={bill.extraChargePaise} />}
            <Row label="Taxable value" paise={bill.taxablePaise} />
            <Row label="GST" paise={bill.taxPaise} />
            <Row label="Round off" paise={bill.roundOffPaise} />
            <Row label="Total" paise={bill.totalPaise} strong />
            <Row label="Paid" paise={bill.paidPaise} />
            <Row label="Balance due" paise={billBalance(bill)} strong />
          </dl>
        </section>
      </div>
    </article>
  );
}
