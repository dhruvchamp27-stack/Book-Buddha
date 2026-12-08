import { useMemo, useState, type ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { Select } from "@/components/ui/select";
import { FOCUS_RING, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { MoreIcon } from "../../ui/icons.js";
import { useAppToday } from "../invoices/api.js";
import { useMoneyWords } from "../invoices/view/api.js";
import { CancelSupplierPaymentDialog } from "./CancelSupplierPaymentDialog.js";
import { documentPath, filterSupplierPayments, useBillIds, useSupplierNames, useSupplierPaymentList, type SupplierPaymentRow } from "./api.js";

const num = "text-right whitespace-nowrap tabular-nums";

function PaymentStatus({ cancelled }: { cancelled: boolean }): ReactElement {
  return (
    <span
      data-slot="status-chip"
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${cancelled ? "bg-neutral-tint text-neutral" : "bg-success-tint text-success"}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {cancelled ? "Cancelled" : "Paid"}
    </span>
  );
}

/** Payments made: every supplier payment, newest first. Cancelled ones stay, greyed, with their amount. */
export function SupplierPaymentListPage(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const today = useAppToday();
  const payments = useSupplierPaymentList(companyId);
  const supplierNames = useSupplierNames(companyId);
  const billIds = useBillIds();
  const words = useMoneyWords(companyId);

  const [supplierId, setSupplierId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [cancelling, setCancelling] = useState<SupplierPaymentRow | null>(null);

  const rows = payments.data;
  const shown = useMemo(
    () => (rows ? filterSupplierPayments(rows, { supplierId, fromDate, toDate, search }) : []),
    [rows, supplierId, fromDate, toDate, search],
  );
  const anyFilter = supplierId !== "" || fromDate !== "" || toDate !== "" || search.trim() !== "";
  const clear = (): void => {
    setSupplierId("");
    setFromDate("");
    setToDate("");
    setSearch("");
  };

  let body: ReactElement;
  if (payments.isPending) {
    body = <p role="status" className="p-ds-6 text-center text-body text-text-muted">Loading payments…</p>;
  } else if (rows === undefined) {
    body = (
      <p role="alert" className="p-ds-6 text-center text-body text-danger">
        Couldn't load your payments. Your records are safe. Check that the app is still running, then try again.
      </p>
    );
  } else if (rows.length === 0) {
    body = (
      <div className="flex flex-col items-center gap-ds-2 p-ds-8 text-center">
        <h2 className="text-h2">No payments made yet</h2>
        <p className="max-w-[420px] text-body text-text-muted">Money you pay against a bill or an expense will be listed here.</p>
      </div>
    );
  } else if (shown.length === 0) {
    body = (
      <div className="flex h-[160px] flex-col items-center justify-center gap-ds-2 text-body text-text-muted">
        <p>No payments match these filters.</p>
        <button type="button" onClick={clear} className={`inline-flex h-7 items-center rounded-md px-ds-3 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`}>
          Clear filters
        </button>
      </div>
    );
  } else {
    body = (
      <table className="w-full min-w-[960px] table-fixed border-collapse text-body">
        <caption className="sr-only">Payments made</caption>
        <thead>
          <tr className="h-9 border-b border-border bg-surface-sunken text-left text-small text-text-muted">
            <th scope="col" className="w-24 px-ds-3 font-medium">Date</th>
            <th scope="col" className="w-36 px-ds-3 font-medium">Document</th>
            <th scope="col" className="px-ds-3 font-medium">Supplier</th>
            <th scope="col" className={`w-32 px-ds-3 font-medium ${num}`}>Amount</th>
            <th scope="col" className="w-36 px-ds-3 font-medium">Paid from</th>
            <th scope="col" className="w-28 px-ds-3 font-medium">Mode</th>
            <th scope="col" className="w-32 px-ds-3 font-medium">Reference</th>
            <th scope="col" className="w-28 px-ds-3 font-medium">Status</th>
            <th scope="col" className="w-12 px-ds-3 font-medium"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => {
            const path = r.source === "DOCUMENT" ? documentPath(billIds, r.documentId) : undefined;
            return (
              <tr key={r.id} className={`h-9 border-b border-border ${r.cancelled ? "text-text-muted" : ""}`}>
                <td className="px-ds-3 whitespace-nowrap">{formatDateShort(r.paidAt)}</td>
                <td className="px-ds-3 truncate">
                  {r.source === "OPENING_BALANCE" ? (
                    <span className="rounded-pill bg-neutral-tint px-2 py-0.5 text-caption text-neutral">Opening balance</span>
                  ) : path !== undefined ? (
                    <Link className="text-primary underline" to={path}>{r.documentNumber}</Link>
                  ) : (
                    r.documentNumber
                  )}
                </td>
                <td className="px-ds-3 truncate">{r.partyName ?? (r.partyId !== null ? supplierNames.get(r.partyId) : undefined) ?? "—"}</td>
                <td className={`px-ds-3 ${num}`}><MoneyText paise={r.amountPaise} /></td>
                <td className="px-ds-3 truncate">{words.account(r.moneyAccount)}</td>
                <td className="px-ds-3 truncate">{words.mode(r.paymentMode)}</td>
                <td className="px-ds-3 truncate">{r.paymentReference ?? "—"}</td>
                <td className="px-ds-3"><PaymentStatus cancelled={r.cancelled} /></td>
                <td className="px-ds-3 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      aria-label={`More actions for payment on ${r.documentNumber}`}
                      className={`inline-flex size-7 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
                    >
                      <MoreIcon size={16} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {path !== undefined && (
                        <DropdownMenuItem onSelect={() => void navigate(path)}>
                          {path.startsWith("/bills/") ? "View bill" : "View expense"}
                        </DropdownMenuItem>
                      )}
                      {r.source === "DOCUMENT" && !r.cancelled && (
                        <DropdownMenuItem destructive onSelect={() => setCancelling(r)}>Cancel payment…</DropdownMenuItem>
                      )}
                      {r.partyId !== null && (
                        <DropdownMenuItem onSelect={() => void navigate(`/suppliers/${r.partyId}/statement`)}>View statement</DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    );
  }

  const filtersReady = rows !== undefined && rows.length > 0;
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="text-h1">Payments made</h1>
      <section aria-label="Payments list" aria-busy={payments.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {filtersReady && today && (
          <div className="flex flex-wrap items-end gap-ds-3 border-b border-border p-ds-4">
            <div className="flex w-[220px] flex-col gap-1">
              <label htmlFor="supplier-pay-supplier" className="text-small text-text-muted">Supplier</label>
              <Select id="supplier-pay-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">All suppliers</option>
                {[...supplierNames].map(([id, name]) => (
                  <option key={id} value={id}>{name}</option>
                ))}
              </Select>
            </div>
            <DateInput id="supplier-pay-from" label="From" value={fromDate} onChange={setFromDate} today={today} />
            <DateInput id="supplier-pay-to" label="To" value={toDate} onChange={setToDate} today={today} />
            <div className="flex w-[280px] flex-col gap-1">
              <label htmlFor="supplier-pay-search" className="text-small text-text-muted">Search</label>
              <Input id="supplier-pay-search" type="search" placeholder="Number, supplier or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {anyFilter && (
              <Button type="button" variant="outline" onClick={clear}>Clear filters</Button>
            )}
          </div>
        )}
        <div className="overflow-x-auto">{body}</div>
      </section>
      {cancelling !== null && (
        <CancelSupplierPaymentDialog
          payment={{ id: cancelling.id, amountPaise: cancelling.amountPaise, paidAt: cancelling.paidAt, documentNumber: cancelling.documentNumber }}
          open
          onOpenChange={(o) => {
            if (!o) setCancelling(null);
          }}
        />
      )}
    </div>
  );
}
