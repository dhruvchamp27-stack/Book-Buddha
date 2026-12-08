import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { apiGet } from "../../lib/api.js";
import { formatDate, formatRupees } from "../../lib/format.js";
import { useCustomerNames } from "../invoices/api.js";
import type { InvoiceTotals } from "../invoices/editor/editor-api.js";
import type { InvoiceDetail } from "../invoices/editor/form-state.js";
import { TotalsPanel } from "../invoices/editor/TotalsPanel.js";
import { QuotationChip } from "./QuotationChip.js";

/** GET /invoices/:id for a quotation also carries the server's totals. */
export type QuotationDetail = InvoiceDetail & { totals?: InvoiceTotals | null };

export function convertedIdsOf(q: InvoiceDetail): string[] {
  if (q.convertedInvoiceIds !== undefined && q.convertedInvoiceIds.length > 0) return q.convertedInvoiceIds;
  return q.convertedInvoiceId !== undefined && q.convertedInvoiceId !== "" ? [q.convertedInvoiceId] : [];
}

function InvoiceLink({ id }: { id: string }): ReactElement {
  const inv = useQuery({
    queryKey: ["invoice", id],
    queryFn: () => apiGet<{ number: string }>(`/invoices/${id}`),
    staleTime: Infinity,
    retry: false,
  });
  return <Link to={`/invoices/${id}`} className="text-primary underline">{inv.data?.number ?? "the invoice"}</Link>;
}

/** A converted quotation: nothing to edit, so it is shown to read, with the link to what it became. */
export function ConvertedQuotationView({ quotation }: { quotation: QuotationDetail }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const customers = useCustomerNames(companyId);
  const ids = convertedIdsOf(quotation);
  const totals = quotation.totals ?? undefined;
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <header className="flex flex-wrap items-center justify-between gap-ds-3 rounded-md border-l-4 border-primary bg-primary-tint px-ds-4 py-ds-3" data-slot="document-band">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-h1">Quotation {quotation.number}</h1>
          <p className="text-small text-text-muted">
            {customers.get(quotation.customerId) ?? ""} · {formatDate(quotation.invoiceDate)}
          </p>
        </div>
        <div className="flex items-center gap-ds-2">
          <span className="text-caption font-semibold tracking-wide text-primary">QUOTATION</span>
          <QuotationChip converted />
        </div>
      </header>

      <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-2 text-body">
        Converted to{" "}
        {ids.map((id, i) => (
          <span key={id}>
            {i > 0 && ", "}
            <InvoiceLink id={id} />
          </span>
        ))}
        . A converted quotation is kept as it was and cannot be changed.
      </p>

      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">Quotation lines</caption>
        <colgroup>
          <col style={{ width: 48 }} />
          <col />
          <col style={{ width: 80 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 140 }} />
        </colgroup>
        <thead>
          <tr className="bg-surface-sunken text-caption text-text-muted">
            <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-left">#</th>
            <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-left">Description</th>
            <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-right">Qty</th>
            <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-right">Rate (₹)</th>
            <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-right">Amount (₹)</th>
          </tr>
        </thead>
        <tbody>
          {quotation.lines.map((l, i) => (
            <tr key={l.id ?? i}>
              <td className="h-9 border-b border-border px-ds-2 text-body">{i + 1}</td>
              <td className="h-9 border-b border-border px-ds-2 text-body">{l.description}</td>
              <td className="h-9 border-b border-border px-ds-2 text-right text-body tabular-nums">{l.quantity}</td>
              <td className="h-9 border-b border-border px-ds-2 text-right text-body tabular-nums">{formatRupees(l.unitPricePaise)}</td>
              <td className="h-9 border-b border-border px-ds-2 text-right text-body tabular-nums">
                <MoneyText paise={totals?.lines?.[i]?.amountPaise} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="grid items-start gap-ds-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div>
          {quotation.notes ? (
            <>
              <h2 className="text-small text-text-muted">Notes</h2>
              <p className="whitespace-pre-wrap text-body">{quotation.notes}</p>
            </>
          ) : null}
        </div>
        <TotalsPanel totals={totals} loading={false} state={totals === undefined ? "idle" : "ok"} />
      </div>

      <div>
        <Link to="/quotations" className="text-primary underline">Back to quotations</Link>
      </div>
    </div>
  );
}
