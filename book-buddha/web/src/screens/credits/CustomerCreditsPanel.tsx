import { useState, type ReactElement } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MoneyText } from "@/components/ui/money-text";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { useCustomerNames } from "../invoices/api.js";
import { useCustomerCredits, type CreditSource, type CustomerCreditRow } from "./api.js";
import { RefundPanel } from "./RefundPanel.js";
import { UseCreditPanel } from "./UseCreditPanel.js";

const TH = "h-9 border-b border-border px-ds-3 text-left text-small font-medium text-text-muted";
const TD = "h-9 border-b border-border px-ds-3 text-body";

/** A customer's credits, one row per source. Every figure is the server's; nothing is added up here. */
export function CustomerCreditsPanel(): ReactElement {
  const { id } = useParams();
  const { companyId, businessId } = useCurrentBusiness();
  const names = useCustomerNames(companyId);
  const [all, setAll] = useState(false);
  const credits = useCustomerCredits(id, businessId, all);
  const [action, setAction] = useState<{ kind: "refund" | "use"; source: CreditSource } | null>(null);
  const name = id === undefined ? undefined : names.get(id);

  const sourceOf = (row: CustomerCreditRow): CreditSource => ({
    kind: row.kind,
    id: row.id,
    label: row.number ?? "Opening credit",
    leftPaise: row.leftPaise,
    customerId: id,
  });

  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1">{name === undefined ? "Customer credits" : `Credits for ${name}`}</h1>
        <p className="text-body text-text-muted">Credit available: see each credit below. A credit never moves cash until it is refunded.</p>
      </div>
      <div className="flex items-center gap-ds-2">
        <Checkbox id="credits-all" checked={all} onCheckedChange={(v) => setAll(v === true)} />
        <label htmlFor="credits-all" className="text-body">Show used-up credits</label>
      </div>
      {credits.isPending && <p role="status" className="text-body text-text-muted">Loading credits…</p>}
      {credits.isError && <p role="alert" className="text-body text-danger">Could not load the credits. Your records are safe. Try again.</p>}
      {credits.data !== undefined && (
        <section aria-label="Credits" className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
          {credits.data.length === 0 ? (
            <p className="p-ds-6 text-center text-body text-text-muted">This customer has no credit{all ? "" : " left"}.</p>
          ) : (
            <table className="w-full border-collapse text-body">
              <caption className="sr-only">Credits for {name ?? "this customer"}</caption>
              <thead>
                <tr>
                  <th scope="col" className={TH}>Credit</th>
                  <th scope="col" className={TH}>Date</th>
                  <th scope="col" className={`${TH} text-right`}>Total</th>
                  <th scope="col" className={`${TH} text-right`}>Left</th>
                  <th scope="col" className={TH}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {credits.data.map((row) => {
                  const label = row.number ?? "Opening credit";
                  return (
                    <tr key={`${row.kind}-${row.id}`}>
                      <td className={TD}>
                        {row.kind === "CREDIT_NOTE" ? <Link to={`/credit-notes/${row.id}`} className="text-primary underline">{label}</Link> : label}
                      </td>
                      <td className={`${TD} tabular-nums`}>{formatDateShort(row.date)}</td>
                      <td className={`${TD} text-right`}><MoneyText paise={row.totalPaise} /></td>
                      <td className={`${TD} text-right`}><MoneyText paise={row.leftPaise} /></td>
                      <td className={`${TD} text-right`}>
                        <div className="flex justify-end gap-ds-2">
                          <Button type="button" variant="outline" size="sm" disabled={row.leftPaise <= 0} aria-label={`Use ${label} on an invoice`} onClick={() => setAction({ kind: "use", source: sourceOf(row) })}>
                            Use on an invoice
                          </Button>
                          <Button type="button" variant="outline" size="sm" disabled={row.leftPaise <= 0} aria-label={`Refund ${label}`} onClick={() => setAction({ kind: "refund", source: sourceOf(row) })}>
                            Refund
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
      {action?.kind === "refund" && <RefundPanel source={action.source} open onOpenChange={(o) => !o && setAction(null)} />}
      {action?.kind === "use" && <UseCreditPanel source={action.source} open onOpenChange={(o) => !o && setAction(null)} />}
    </div>
  );
}
