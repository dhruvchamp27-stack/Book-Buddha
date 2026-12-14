import type { ReactElement } from "react";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../../lib/date-entry.js";
import type { InvoiceDetail } from "./api.js";
import { settlementLabel } from "./settlement-label.js";
import "./invoice-print.css";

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

/** The invoice as a document: parties, dates, lines, totals, notes. Every amount is the server's figure. */
export function InvoiceDocument(props: {
  invoice: InvoiceDetail;
  customerName: string | undefined;
  projectName: string | undefined;
  accountWords: string;
  modeWords: string;
}): ReactElement {
  const { invoice: inv } = props;
  const t = inv.totals;
  const cancelled = inv.status === "CANCELLED";
  const mark = inv.listStatus === "PAID" ? "PAID" : cancelled ? "CANCELLED" : null;
  const buyer = [inv.buyerName, inv.buyerContact].filter((x): x is string => typeof x === "string" && x !== "").join(" · ");
  return (
    <article aria-label={`Invoice ${inv.number}`} className="invoice-print-doc flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
      {mark !== null && <div className="invoice-print-mark">{mark}</div>}
      <header className="flex flex-wrap items-start justify-between gap-ds-4">
        <div className="flex flex-col">
          <span className="text-caption text-text-muted">Invoice</span>
          <span className="text-h2">{inv.number}</span>
        </div>
        <dl className="m-0 flex flex-wrap gap-ds-6">
          <Fact label="Invoice date">{formatDateShort(inv.invoiceDate) || "—"}</Fact>
          <Fact label="Due date">{formatDateShort(inv.dueDate) || "—"}</Fact>
          {inv.subscriptionFrom && inv.subscriptionTo ? (
            <Fact label="Subscription period">{`${formatDateShort(inv.subscriptionFrom)} to ${formatDateShort(inv.subscriptionTo)}`}</Fact>
          ) : null}
          {inv.paymentTerms ? <Fact label="Terms">{inv.paymentTerms}</Fact> : null}
        </dl>
      </header>
      <dl className="m-0 flex flex-wrap gap-ds-6">
        <Fact label="Customer">{props.customerName ?? "—"}</Fact>
        {props.projectName !== undefined && <Fact label="Project">{props.projectName}</Fact>}
        {buyer !== "" && <Fact label="Buyer">{buyer}</Fact>}
      </dl>

      <table className="w-full border-collapse text-body">
        <caption className="sr-only">Lines on {inv.number}</caption>
        <thead>
          <tr className="h-9 border-b border-border text-left text-caption text-text-muted">
            <th scope="col" className="w-8 pr-ds-2 font-semibold">#</th>
            <th scope="col" className="pr-ds-2 font-semibold">Description</th>
            <th scope="col" className="w-16 pr-ds-2 text-right font-semibold">Qty</th>
            <th scope="col" className="w-28 pr-ds-2 text-right font-semibold">Rate</th>
            <th scope="col" className="w-20 pr-ds-2 text-right font-semibold">GST %</th>
            <th scope="col" className="w-32 text-right font-semibold">Amount</th>
          </tr>
        </thead>
        <tbody>
          {inv.lines.map((line, i) => (
            <tr key={line.id} className="h-9 border-b border-border">
              <td className="pr-ds-2 text-text-muted">{i + 1}</td>
              <td className="pr-ds-2">{line.description}</td>
              <td className="pr-ds-2 text-right tabular-nums">{line.quantity}</td>
              <td className="pr-ds-2 text-right">
                <MoneyText paise={line.unitPricePaise} />
              </td>
              <td className="pr-ds-2 text-right tabular-nums">{percent(line.taxRateBasisPoints ?? inv.taxRateBasisPoints)}</td>
              <td className="text-right">
                <MoneyText paise={t?.lines[i]?.amountPaise} />
              </td>
            </tr>
          ))}
          {(inv.subscriptionSettlements ?? []).map((s, i) => (
            <tr key={`s${s.invoiceLineId}-${i}`} className="h-9 border-b border-border">
              <td colSpan={5} className="pr-ds-2">{settlementLabel(s)}</td>
              <td className="text-right">
                <MoneyText paise={s.amountPaise} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="flex flex-wrap items-start justify-between gap-ds-6">
        <div className="flex min-w-[200px] flex-1 flex-col gap-ds-3">
          {inv.paymentAccount === "CASH" && (
            <section aria-label="Paid at the time" className="flex flex-col gap-1">
              <p className="m-0 text-body-medium">Paid in cash/bank at the time</p>
              <p className="m-0 text-small text-text-muted">
                Account: {props.accountWords} · Mode: {props.modeWords}
                {inv.paymentReference ? ` · Reference: ${inv.paymentReference}` : ""}
              </p>
            </section>
          )}
          {inv.notes ? (
            <section aria-label="Notes" className="flex flex-col gap-1">
              <h3 className="m-0 text-caption text-text-muted">Notes</h3>
              <p className="m-0 whitespace-pre-wrap text-body">{inv.notes}</p>
            </section>
          ) : null}
          {cancelled && <p className="m-0 text-body-medium">Cancelled — a reversal was posted.</p>}
        </div>

        <section aria-label="Totals" className="flex w-[320px] max-w-full flex-col gap-ds-2">
          {t === null ? (
            <p role="status" className="m-0 text-small text-text-muted">
              Totals are not available for this invoice.
            </p>
          ) : (
            <dl className="m-0 flex flex-col gap-ds-2">
              <Row label="Subtotal" paise={t.subtotalPaise} />
              {t.discountPaise > 0 && <Row label="Discount" paise={-t.discountPaise} />}
              {t.extraChargePaise > 0 && <Row label="Extra charge" paise={t.extraChargePaise} />}
              {t.groups.flatMap((g) => {
                if (t.taxType === "IGST") return [<Row key={`i${g.rateBasisPoints}`} label={`IGST ${percent(g.rateBasisPoints)}%`} paise={g.igstPaise} />];
                if (t.taxType === "CGST_SGST") {
                  const half = percent(g.rateBasisPoints / 2);
                  return [
                    <Row key={`c${g.rateBasisPoints}`} label={`CGST ${half}%`} paise={g.cgstPaise} />,
                    <Row key={`s${g.rateBasisPoints}`} label={`SGST ${half}%`} paise={g.sgstPaise} />,
                  ];
                }
                return [];
              })}
              {t.subscriptionSettlementsPaise !== undefined && <Row label="Previous subscription balance" paise={t.subscriptionSettlementsPaise} />}
              <Row label="Round off" paise={t.roundOffPaise} />
              <Row label="Total" paise={t.totalPaise} strong />
              <Row label="Paid" paise={inv.paidPaise} />
              <Row label="Credited" paise={inv.creditedPaise} />
              <Row label="Balance due" paise={inv.balanceDuePaise} strong />
            </dl>
          )}
        </section>
      </div>
    </article>
  );
}
