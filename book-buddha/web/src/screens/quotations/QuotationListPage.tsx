import { useMemo, useState, type ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING, useBusinesses, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatDate } from "../../lib/format.js";
import { PlusIcon, SearchIcon } from "../../ui/icons.js";
import { useCustomerNames, useInvoices } from "../invoices/api.js";
import { ListSkeleton, LoadError } from "../invoices/ListStates.js";
import { isConverted, isQuotation, type QuotationRow } from "./api.js";
import { ConvertDialog } from "./ConvertDialog.js";
import { QuotationChip } from "./QuotationChip.js";

const linkButton = `inline-flex h-7 items-center whitespace-nowrap rounded-md px-2 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`;

/** Quotations: the list, search, and Convert to invoice. Quotations never appear in the invoice list. */
export function QuotationListPage(): ReactElement {
  const { businessId } = useCurrentBusiness();
  return <QuotationList key={businessId ?? "all"} />;
}

function QuotationList(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const businessName = businessId === null ? "All businesses" : (businesses?.find((b) => b.id === businessId)?.name ?? "");
  const navigate = useNavigate();
  // The same call and cache key as the invoice list: one fetch gives quotations, and the numbers of the invoices they became.
  const all = useInvoices({ businessId: businessId ?? undefined });
  const customers = useCustomerNames(companyId);
  const [search, setSearch] = useState("");
  const [converting, setConverting] = useState<string | null>(null);
  const [retried, setRetried] = useState(false);

  const rows = all.data;
  const quotations = useMemo(() => (rows ?? []).filter(isQuotation) as QuotationRow[], [rows]);
  const invoiceNumbers = useMemo(() => new Map((rows ?? []).map((r) => [r.id, r.number])), [rows]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q === "") return quotations;
    return quotations.filter((r) => `${r.number} ${customers.get(r.customerId) ?? ""}`.toLowerCase().includes(q));
  }, [quotations, search, customers]);
  const convertingRow = converting === null ? null : (quotations.find((r) => r.id === converting) ?? null);

  let body: ReactElement;
  if (all.isPending) body = <ListSkeleton />;
  else if (all.isError && rows === undefined) {
    body = <LoadError onRetry={() => { setRetried(true); void all.refetch(); }} retriedBefore={retried} />;
  } else if (quotations.length === 0) {
    body = (
      <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-2 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">No quotations yet</h2>
        <p className="text-body text-text-muted">
          A quotation shows a customer the price before you invoice. It posts nothing to your books.
        </p>
      </div>
    );
  } else {
    body = (
      <>
        <div className="border-b border-border p-ds-4">
          <label className="flex h-9 max-w-[360px] items-center gap-2 rounded-md border border-border-strong bg-surface px-3 text-text-muted shadow-sm focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-primary">
            <SearchIcon size={16} />
            <input
              type="search"
              aria-label="Search quotations"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Number or customer"
              className="min-w-0 flex-1 bg-transparent text-body text-text outline-none placeholder:text-text-muted"
            />
          </label>
        </div>
        {shown.length === 0 ? (
          <p className="flex h-[120px] items-center justify-center text-body text-text-muted">No quotations match this search.</p>
        ) : (
          <div className="overflow-auto">
            <table className="w-full min-w-[760px] table-fixed border-collapse">
              <colgroup>
                <col style={{ width: 160 }} />
                <col />
                <col style={{ width: 96 }} />
                <col style={{ width: 130 }} />
                <col style={{ width: 120 }} />
                <col style={{ width: 200 }} />
              </colgroup>
              <thead>
                <tr className="bg-surface-sunken text-caption text-text-muted">
                  <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-left">No.</th>
                  <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-left">Customer</th>
                  <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-left">Date</th>
                  <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-right">Total (₹)</th>
                  <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-left">Status</th>
                  <th scope="col" className="border-b border-border px-ds-2 py-ds-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const converted = isConverted(r);
                  const name = customers.get(r.customerId) ?? "—";
                  const cell = "h-9 overflow-hidden whitespace-nowrap border-b border-border px-ds-2 text-body";
                  return (
                    <tr
                      key={r.id}
                      className="cursor-pointer hover:bg-primary-tint"
                      onClick={() => void navigate(`/quotations/${r.id}/edit`)}
                    >
                      <td className={cell}>
                        <Link to={`/quotations/${r.id}/edit`} className={`rounded-sm text-body-medium text-primary hover:underline ${FOCUS_RING}`} onClick={(e) => e.stopPropagation()}>
                          {r.number}
                        </Link>
                      </td>
                      <td className={cell}>
                        <Tip whenTruncated label={name}><span className="block truncate">{name}</span></Tip>
                      </td>
                      <td className={cell}>{formatDate(r.invoiceDate)}</td>
                      <td className={`${cell} text-right [font-variant-numeric:tabular-nums_lining-nums]`}>
                        <MoneyText paise={r.totalPaise} />
                      </td>
                      <td className={cell}><QuotationChip converted={converted} /></td>
                      <td className={`${cell} text-right`}>
                        {converted ? (
                          <Link
                            to={`/invoices/${r.convertedInvoiceId}`}
                            className={linkButton}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {`→ ${invoiceNumbers.get(r.convertedInvoiceId ?? "") ?? "Open invoice"}`}
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className={linkButton}
                            aria-label={`Convert to invoice, ${r.number}`}
                            onClick={(e) => { e.stopPropagation(); setConverting(r.id); }}
                          >
                            Convert to invoice
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
          <h1 className="text-h1">Quotations</h1>
          <Tip whenTruncated label={businessName}><p className="truncate text-body text-text-muted">{businessName}</p></Tip>
        </div>
        <Link
          to="/quotations/new"
          className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
        >
          <PlusIcon size={16} />
          New quotation
        </Link>
      </div>
      <section aria-label="Quotation list" aria-busy={all.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {body}
      </section>
      <ConvertDialog row={convertingRow} invoiceNumbers={invoiceNumbers} onClose={() => setConverting(null)} />
    </div>
  );
}
