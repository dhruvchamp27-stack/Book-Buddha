import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { Select } from "@/components/ui/select";
import { FOCUS_RING, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { apiGet } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { MoreIcon } from "../../ui/icons.js";
import { useAppToday } from "../invoices/api.js";
import { useMoneyWords } from "../invoices/view/api.js";
import { CancelPaymentDialog } from "./CancelPaymentDialog.js";
import { filterPayments, usePaymentList, type PaymentListRow } from "./api.js";

const num = "text-right whitespace-nowrap tabular-nums";

function useCustomerChoices(companyId: string | null) {
  return useQuery({
    queryKey: ["customers", companyId],
    queryFn: () => apiGet<Array<{ id: string; name: string }>>("/customers", { companyId: companyId ?? undefined }),
    enabled: companyId !== null,
  });
}

function PaymentStatus({ cancelled }: { cancelled: boolean }): ReactElement {
  return (
    <span
      data-slot="status-chip"
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${cancelled ? "bg-neutral-tint text-neutral" : "bg-success-tint text-success"}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {cancelled ? "Cancelled" : "Received"}
    </span>
  );
}

/** Payments received: every customer receipt, newest first. Cancelled ones stay, greyed, with their amount. */
export function PaymentListPage(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const navigate = useNavigate();
  const today = useAppToday();
  const payments = usePaymentList(companyId);
  const customers = useCustomerChoices(companyId);
  const words = useMoneyWords(companyId);

  const [customerId, setCustomerId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [search, setSearch] = useState("");
  const [cancelling, setCancelling] = useState<PaymentListRow | null>(null);

  const rows = payments.data;
  const shown = useMemo(
    () => (rows ? filterPayments(rows, { customerId, fromDate, toDate, search }) : []),
    [rows, customerId, fromDate, toDate, search],
  );
  const anyFilter = customerId !== "" || fromDate !== "" || toDate !== "" || search.trim() !== "";
  const clear = (): void => {
    setCustomerId("");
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
        <h2 className="text-h2">No payments received yet</h2>
        <p className="max-w-[420px] text-body text-text-muted">Money you receive against an invoice will be listed here.</p>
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
        <caption className="sr-only">Payments received</caption>
        <thead>
          <tr className="h-9 border-b border-border bg-surface-sunken text-left text-small text-text-muted">
            <th scope="col" className="w-24 px-ds-3 font-medium">Date</th>
            <th scope="col" className="w-36 px-ds-3 font-medium">Document</th>
            <th scope="col" className="px-ds-3 font-medium">Customer</th>
            <th scope="col" className={`w-32 px-ds-3 font-medium ${num}`}>Amount</th>
            <th scope="col" className="w-36 px-ds-3 font-medium">Received into</th>
            <th scope="col" className="w-28 px-ds-3 font-medium">Mode</th>
            <th scope="col" className="w-32 px-ds-3 font-medium">Reference</th>
            <th scope="col" className="w-28 px-ds-3 font-medium">Status</th>
            <th scope="col" className="w-12 px-ds-3 font-medium"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r) => (
            <tr key={r.id} className={`h-9 border-b border-border ${r.cancelled ? "text-text-muted" : ""}`}>
              <td className="px-ds-3 whitespace-nowrap">{formatDateShort(r.paidAt)}</td>
              <td className="px-ds-3 truncate">
                {r.source === "OPENING_BALANCE" ? (
                  <span className="rounded-pill bg-neutral-tint px-2 py-0.5 text-caption text-neutral">Opening balance</span>
                ) : (
                  <Link className="text-primary underline" to={`/invoices/${r.documentId}`}>{r.documentNumber}</Link>
                )}
              </td>
              <td className="px-ds-3 truncate">{r.partyName ?? "—"}</td>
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
                    {r.source === "DOCUMENT" && (
                      <DropdownMenuItem onSelect={() => void navigate(`/invoices/${r.documentId}`)}>View invoice</DropdownMenuItem>
                    )}
                    {r.source === "DOCUMENT" && !r.cancelled && (
                      <DropdownMenuItem destructive onSelect={() => setCancelling(r)}>Cancel payment…</DropdownMenuItem>
                    )}
                    {r.partyId !== null && (
                      <DropdownMenuItem onSelect={() => void navigate(`/customers/${r.partyId}/statement`)}>View statement</DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  const filtersReady = rows !== undefined && rows.length > 0;
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="text-h1">Payments received</h1>
      <section aria-label="Payments list" aria-busy={payments.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {filtersReady && today && (
          <div className="flex flex-wrap items-end gap-ds-3 border-b border-border p-ds-4">
            <div className="flex w-[220px] flex-col gap-1">
              <label htmlFor="pay-customer" className="text-small text-text-muted">Customer</label>
              <Select id="pay-customer" value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">All customers</option>
                {(customers.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
            </div>
            <DateInput id="pay-from" label="From" value={fromDate} onChange={setFromDate} today={today} />
            <DateInput id="pay-to" label="To" value={toDate} onChange={setToDate} today={today} />
            <div className="flex w-[280px] flex-col gap-1">
              <label htmlFor="pay-search" className="text-small text-text-muted">Search</label>
              <Input id="pay-search" type="search" placeholder="Number, customer or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            {anyFilter && (
              <Button type="button" variant="outline" onClick={clear}>Clear filters</Button>
            )}
          </div>
        )}
        <div className="overflow-x-auto">{body}</div>
      </section>
      {cancelling !== null && (
        <CancelPaymentDialog
          payment={{ id: cancelling.id, amountPaise: cancelling.amountPaise, paidAt: cancelling.paidAt, documentNumber: cancelling.documentNumber, documentId: cancelling.documentId }}
          open
          onOpenChange={(o) => {
            if (!o) setCancelling(null);
          }}
        />
      )}
    </div>
  );
}
