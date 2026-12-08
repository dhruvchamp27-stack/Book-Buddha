import { useMemo, useState, type ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { DocumentStatusChip } from "@/components/ui/status-chip";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { useCustomerNames, useInvoices } from "../invoices/api.js";
import { useCreditBalance, useCreditNoteList, type CreditNoteRow } from "./api.js";
import { InvoicePickerDialog } from "./InvoicePickerDialog.js";

const TH = "h-9 border-b border-border bg-surface-sunken px-ds-3 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-3 text-body";

/** Credit left comes from the note's own balance call (one small call per issued note, shared with its view page). */
function CreditLeft({ row }: { row: CreditNoteRow }): ReactElement {
  const balance = useCreditBalance(row.id, row.status === "FINALIZED");
  if (row.status !== "FINALIZED") return <span className="text-text-muted">—</span>;
  if (balance.data === undefined) return <span className="text-text-muted">…</span>;
  return <MoneyText paise={balance.data.outstandingPaise} />;
}

/** /credit-notes. */
export function CreditNoteListPage(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const notes = useCreditNoteList();
  const invoices = useInvoices({ businessId: businessId ?? undefined });
  const customers = useCustomerNames(companyId);
  const [picking, setPicking] = useState(false);
  const byInvoice = useMemo(() => new Map((invoices.data ?? []).map((i) => [i.id, i])), [invoices.data]);
  // With a business chosen, notes on other businesses' invoices are not shown (the invoice list is already limited to it).
  const rows = (notes.data ?? []).filter((n) => businessId === null || byInvoice.has(n.invoiceId));

  return (
    <div className="flex flex-col gap-ds-4">
      <div className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">Credit notes</h1>
        <div className="ml-auto">
          <Button type="button" onClick={() => setPicking(true)}>New credit note</Button>
        </div>
      </div>

      {notes.isPending ? (
        <p role="status" className="m-0 text-body text-text-muted">Loading credit notes…</p>
      ) : notes.isError ? (
        <div className="flex flex-col items-start gap-ds-3">
          <p role="alert" className="m-0 text-body text-danger">Could not load credit notes. Try again.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void notes.refetch()}>Try again</Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-3 px-ds-4 py-ds-8 text-center">
          <h2 className="m-0 text-h2">No credit notes yet</h2>
          <p className="m-0 text-body text-text-muted">
            A credit note records goods a customer returned or an amount you owe them back. It does not move money — a refund does.
          </p>
          <Button type="button" onClick={() => setPicking(true)}>New credit note</Button>
        </div>
      ) : (
        <table className="w-full border-collapse">
          <caption className="sr-only">Credit notes</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>No.</th>
              <th scope="col" className={TH}>Customer</th>
              <th scope="col" className={TH}>Against</th>
              <th scope="col" className={TH}>Date</th>
              <th scope="col" className={`${TH} text-right`}>Total</th>
              <th scope="col" className={TH}>Status</th>
              <th scope="col" className={`${TH} text-right`}>Credit left</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((n) => {
              const inv = byInvoice.get(n.invoiceId);
              return (
                <tr key={n.id}>
                  <td className={TD}>
                    <Link to={`/credit-notes/${n.id}`} className="text-primary underline">{n.number}</Link>
                  </td>
                  <td className={TD}>{inv ? (customers.get(inv.customerId) ?? "—") : "—"}</td>
                  <td className={TD}>
                    <Link to={`/invoices/${n.invoiceId}`} className="text-primary underline">{n.invoiceNumber}</Link>
                  </td>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(n.createdAt)}</td>
                  <td className={`${TD} text-right`}><MoneyText paise={n.totalPaise} /></td>
                  <td className={TD}>
                    <DocumentStatusChip status={n.status === "DRAFT" ? "DRAFT" : n.status === "CANCELLED" ? "CANCELLED" : "ISSUED"} />
                  </td>
                  <td className={`${TD} text-right`}><CreditLeft row={n} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <InvoicePickerDialog open={picking} onOpenChange={setPicking} />
    </div>
  );
}
