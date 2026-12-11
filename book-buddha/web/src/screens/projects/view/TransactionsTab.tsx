import { useMemo, useState, type ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Label } from "@/components/ui/label";
import { MoneyText } from "@/components/ui/money-text";
import { Select } from "@/components/ui/select";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDate } from "../../../lib/format.js";
import { useSupplierNames } from "../../bills/api.js";
import { effectiveStatus, useAppToday, useCustomerNames } from "../../invoices/api.js";
import type { ProjectRecord } from "../api.js";
import { useProjectDocuments, type DocumentKind } from "./useProjectDocuments.js";

interface TxRow {
  key: string;
  kind: DocumentKind;
  date: string;
  number: string;
  party: string;
  amountPaise: number | undefined;
  status: { word: string; tone: StatusTone };
  to: string;
}

const TYPE_WORDS: Record<DocumentKind, string> = { INVOICE: "Invoice", CREDIT_NOTE: "Credit note", BILL: "Bill", EXPENSE: "Expense" };

const INVOICE_STATUS: Record<string, { word: string; tone: StatusTone }> = {
  DRAFT: { word: "Draft", tone: "neutral" },
  ISSUED: { word: "Issued", tone: "info" },
  PARTLY_PAID: { word: "Partly paid", tone: "warning" },
  PAID: { word: "Paid", tone: "success" },
  CANCELLED: { word: "Cancelled", tone: "neutral" },
  QUOTATION: { word: "Quotation", tone: "neutral" },
};
const POSTING_STATUS: Record<string, { word: string; tone: StatusTone }> = {
  DRAFT: { word: "Draft", tone: "neutral" },
  FINALIZED: { word: "Posted", tone: "info" },
  CANCELLED: { word: "Cancelled", tone: "neutral" },
};
const FALLBACK = { word: "—", tone: "neutral" } as const;

const TH = "h-9 border-b border-border px-ds-3 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-3 text-body";

/** Every document of the project in one table. Amounts and statuses are the server's; the browser only lists and filters. */
export function TransactionsTab({ project }: { project: ProjectRecord }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const docs = useProjectDocuments(project.id);
  const customers = useCustomerNames(companyId);
  const suppliers = useSupplierNames(companyId);
  const today = useAppToday();
  const navigate = useNavigate();
  const [type, setType] = useState<"ALL" | DocumentKind>("ALL");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const rows = useMemo<TxRow[]>(() => {
    const out: TxRow[] = [];
    for (const i of docs.invoices.data ?? []) {
      out.push({
        key: `inv-${i.id}`,
        kind: "INVOICE",
        date: i.invoiceDate,
        number: i.number,
        party: customers.get(i.customerId) ?? "—",
        amountPaise: i.totalPaise,
        status: INVOICE_STATUS[effectiveStatus(i)] ?? FALLBACK,
        to: `/invoices/${encodeURIComponent(i.id)}`,
      });
    }
    for (const c of docs.creditNotes.data ?? []) {
      out.push({
        key: `cn-${c.id}`,
        kind: "CREDIT_NOTE",
        date: c.createdAt,
        number: c.number,
        party: `Against ${c.invoiceNumber}`,
        amountPaise: c.totalPaise,
        status: POSTING_STATUS[c.status] ?? FALLBACK,
        to: `/credit-notes/${encodeURIComponent(c.id)}`,
      });
    }
    for (const b of docs.bills.data ?? []) {
      out.push({
        key: `bill-${b.id}`,
        kind: "BILL",
        date: b.billDate,
        number: b.number,
        party: suppliers.get(b.supplierId) ?? "—",
        amountPaise: b.totalPaise,
        status: POSTING_STATUS[b.status] ?? FALLBACK,
        to: `/bills/${encodeURIComponent(b.id)}`,
      });
    }
    for (const e of docs.expenses.data ?? []) {
      out.push({
        key: `exp-${e.id}`,
        kind: "EXPENSE",
        date: e.expenseDate,
        number: e.number,
        party: (e.supplierId !== null ? suppliers.get(e.supplierId) : undefined) ?? e.description,
        amountPaise: e.totalPaise,
        status: POSTING_STATUS[e.status] ?? FALLBACK,
        to: `/expenses/${encodeURIComponent(e.id)}`,
      });
    }
    // ISO dates compare as text; newest first.
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.number < b.number ? -1 : 1));
  }, [docs.invoices.data, docs.creditNotes.data, docs.bills.data, docs.expenses.data, customers, suppliers]);

  const shown = rows.filter((r) => {
    const day = r.date.slice(0, 10);
    return (type === "ALL" || r.kind === type) && (from === "" || day >= from) && (to === "" || day <= to);
  });
  const loading = Object.values(docs).some((q) => q.isPending);
  const failed = Object.values(docs).some((q) => q.isError);
  const id = encodeURIComponent(project.id);

  return (
    <div className="flex flex-col gap-ds-4">
      <div className="flex flex-wrap items-end gap-ds-4">
        <div className="flex flex-col gap-ds-1">
          <Label htmlFor="tx-type">Type</Label>
          <Select id="tx-type" value={type} onChange={(e) => setType(e.target.value as "ALL" | DocumentKind)}>
            <option value="ALL">All</option>
            <option value="INVOICE">Invoice</option>
            <option value="CREDIT_NOTE">Credit note</option>
            <option value="BILL">Bill</option>
            <option value="EXPENSE">Expense</option>
          </Select>
        </div>
        <DateInput id="tx-from" label="From" value={from} onChange={setFrom} today={today ?? ""} />
        <DateInput id="tx-to" label="To" value={to} onChange={setTo} today={today ?? ""} />
      </div>
      {failed && (
        <p role="alert" className="m-0 text-small text-danger">
          Some of the project's documents could not be loaded. Try again.
        </p>
      )}
      {loading && (
        <p role="status" className="m-0 text-small text-text-muted">
          Loading documents…
        </p>
      )}
      {!loading && shown.length === 0 ? (
        <div className="flex flex-col items-start gap-ds-2 rounded-md border border-dashed border-border p-ds-6">
          <p className="m-0 text-body text-text-muted">{rows.length === 0 ? "No documents are linked to this project yet." : "No documents match these filters."}</p>
          {rows.length === 0 && (
            <div className="flex gap-ds-2">
              <Button asChild variant="outline" size="sm">
                <Link to={`/invoices/new?projectId=${id}`}>Create invoice</Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to={`/expenses/new?projectId=${id}`}>Add expense</Link>
              </Button>
            </div>
          )}
        </div>
      ) : (
        shown.length > 0 && (
          <div className="overflow-x-auto rounded-md border border-border bg-surface">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <th className={TH}>Date</th>
                  <th className={TH}>Type</th>
                  <th className={TH}>No.</th>
                  <th className={TH}>Party</th>
                  <th className={`${TH} text-right`}>Amount</th>
                  <th className={TH}>Status</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key} className="cursor-pointer hover:bg-surface-sunken" onClick={() => navigate(r.to)}>
                    <td className={`${TD} whitespace-nowrap tabular-nums`}>{formatDate(r.date)}</td>
                    <td className={TD}>{TYPE_WORDS[r.kind]}</td>
                    <td className={TD}>
                      <Link to={r.to} className="text-primary underline" onClick={(e) => e.stopPropagation()}>
                        {r.number}
                      </Link>
                    </td>
                    <td className={TD}>{r.party}</td>
                    <td className={`${TD} text-right`}>
                      <MoneyText paise={r.amountPaise} />
                    </td>
                    <td className={TD}>
                      <StatusDot tone={r.status.tone}>{r.status.word}</StatusDot>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}
