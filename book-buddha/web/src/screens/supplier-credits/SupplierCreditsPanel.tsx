import { useState, type ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { MoneyText } from "@/components/ui/money-text";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useBusinesses, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { formatRupees } from "../../lib/format.js";
import { useSupplierNames } from "../bills/api.js";
import {
  useCreditReceipts,
  useCreditUses,
  useSupplierBills,
  useSupplierCredits,
  type OpeningCreditSource,
  type ReceiptRow,
  type SupplierCreditRow,
  type UseRow,
} from "./api.js";
import { CancelRefundDialog } from "./CancelRefundDialog.js";
import { SupplierCreditRefundPanel } from "./SupplierCreditRefundPanel.js";
import { UndoUseDialog } from "./UndoUseDialog.js";
import { UseOnBillPanel } from "./UseOnBillPanel.js";

const TH = "h-9 border-b border-border px-ds-3 text-left text-small font-medium text-text-muted";
const TD = "border-b border-border px-ds-3 py-ds-2 text-body";

type Action =
  | { kind: "use" | "refund"; source: OpeningCreditSource }
  | { kind: "undo"; use: UseRow; billNumber: string }
  | { kind: "cancel"; refund: ReceiptRow };

/**
 * A supplier's credits in a side sheet, one row per source. Every figure is the server's; nothing is added up here.
 * An opening credit can be used on a bill, refunded, and each use or refund undone. A credit from a purchase
 * return can only be refunded, on that return's own page (using it on a later bill is not offered yet).
 */
export function SupplierCreditsPanel(props: {
  supplierId: string;
  /** The supplier's name, when the page already has it. */
  supplierName?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent aria-describedby="sc-intro" className="sm:max-w-[760px]">
        <Body supplierId={props.supplierId} supplierName={props.supplierName} close={() => props.onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function Body({ supplierId, supplierName, close }: { supplierId: string; supplierName: string | undefined; close: () => void }): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const names = useSupplierNames(companyId);
  const [all, setAll] = useState(false);
  const credits = useSupplierCredits(supplierId, businessId, all);
  const businesses = useBusinesses(companyId);
  const uses = useCreditUses(businessId !== null ? [businessId] : (businesses ?? []).map((b) => b.id));
  const bills = useSupplierBills(supplierId, businessId);
  const [action, setAction] = useState<Action | null>(null);
  const name = supplierName ?? names.get(supplierId);
  const billNumber = (billId: string): string => (bills.data ?? []).find((b) => b.id === billId)?.number ?? "the bill";

  const sourceOf = (row: SupplierCreditRow): OpeningCreditSource => ({ id: row.id, label: row.number ?? "Opening credit", leftPaise: row.leftPaise, supplierId });
  const dismiss = (open: boolean): void => {
    if (!open) setAction(null);
  };

  return (
    <>
      <SheetHeader>
        <div className="flex flex-col gap-1">
          <SheetTitle>{name === undefined ? "Supplier credits" : `Credits from ${name}`}</SheetTitle>
          <SheetDescription id="sc-intro">Credit available: see each credit below. A credit never moves cash until the supplier refunds it.</SheetDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={close}>Close</Button>
      </SheetHeader>
      <SheetBody className="flex min-w-0 flex-col gap-ds-4">
        <div className="flex items-center gap-ds-2">
          <Checkbox id="sc-all" checked={all} onCheckedChange={(v) => setAll(v === true)} />
          <label htmlFor="sc-all" className="text-body">Show used-up credits</label>
        </div>
        {credits.isPending && <p role="status" className="text-body text-text-muted">Loading credits…</p>}
        {credits.isError && <p role="alert" className="text-body text-danger">Could not load the credits. Your records are safe. Try again.</p>}
        {credits.data !== undefined && (
          <section aria-label="Credits" className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
            {credits.data.length === 0 ? (
              <p className="p-ds-6 text-center text-body text-text-muted">This supplier has no credit{all ? "" : " left"}.</p>
            ) : (
              <table className="w-full border-collapse text-body">
                <caption className="sr-only">Credits from {name ?? "this supplier"}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Credit</th>
                    <th scope="col" className={TH}>Date</th>
                    <th scope="col" className={`${TH} text-right`}>Total</th>
                    <th scope="col" className={`${TH} text-right`}>Left</th>
                    <th scope="col" className={TH}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                {credits.data.map((row) => {
                  const label = row.number ?? "Opening credit";
                  const isReturn = row.kind === "PURCHASE_RETURN";
                  return (
                    <tbody key={`${row.kind}-${row.id}`}>
                      <tr>
                        <td className={TD}>
                          {isReturn ? <Link to={`/supplier-returns/${row.id}`} className="text-primary underline">{label}</Link> : label}
                          {isReturn && row.sourceBillNumber !== null && <span className="block text-small text-text-muted">on bill {row.sourceBillNumber}</span>}
                        </td>
                        <td className={`${TD} tabular-nums`}>{formatDateShort(row.date)}</td>
                        <td className={`${TD} text-right`}><MoneyText paise={row.totalPaise} /></td>
                        <td className={`${TD} text-right`}><MoneyText paise={row.leftPaise} /></td>
                        <td className={`${TD} text-right`}>
                          <div className="flex justify-end gap-ds-2">
                            {isReturn ? (
                              <Button asChild variant="outline" size="sm">
                                <Link to={`/supplier-returns/${row.id}`} aria-label={`Refund ${label}`}>Refund</Link>
                              </Button>
                            ) : (
                              <>
                                <Button type="button" variant="outline" size="sm" disabled={row.leftPaise <= 0} aria-label={`Use ${label} on a bill`} onClick={() => setAction({ kind: "use", source: sourceOf(row) })}>
                                  Use on a bill
                                </Button>
                                <Button type="button" variant="outline" size="sm" disabled={row.leftPaise <= 0} aria-label={`Refund ${label}`} onClick={() => setAction({ kind: "refund", source: sourceOf(row) })}>
                                  Refund
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                      {!isReturn && (
                        <OpeningHistory
                          creditId={row.id}
                          uses={(uses.data ?? []).filter((u) => u.openingSupplierCreditId === row.id && u.reversedOn === null)}
                          billNumber={billNumber}
                          onUndo={(use) => setAction({ kind: "undo", use, billNumber: billNumber(use.billId) })}
                          onCancel={(refund) => setAction({ kind: "cancel", refund })}
                        />
                      )}
                    </tbody>
                  );
                })}
              </table>
            )}
          </section>
        )}
      </SheetBody>
      {action?.kind === "refund" && <SupplierCreditRefundPanel source={action.source} open onOpenChange={dismiss} />}
      {action?.kind === "use" && <UseOnBillPanel source={action.source} open onOpenChange={dismiss} />}
      {action?.kind === "undo" && <UndoUseDialog use={action.use} billNumber={action.billNumber} open onOpenChange={dismiss} />}
      {action?.kind === "cancel" && <CancelRefundDialog refund={{ id: action.refund.id, amountPaise: action.refund.amountPaise, date: action.refund.date }} open onOpenChange={dismiss} />}
    </>
  );
}

/** What was already done with an opening credit: live uses (can be undone) and refunds received (can be cancelled). */
function OpeningHistory(props: {
  creditId: string;
  uses: UseRow[];
  billNumber: (billId: string) => string;
  onUndo: (use: UseRow) => void;
  onCancel: (refund: ReceiptRow) => void;
}): ReactElement | null {
  const receipts = useCreditReceipts(props.creditId);
  const refunds = (receipts.data ?? []).filter((r) => r.cancelledOn === null);
  if (props.uses.length === 0 && refunds.length === 0) return null;
  return (
    <tr>
      <td colSpan={5} className="border-b border-border bg-surface-sunken px-ds-3 py-ds-2">
        <ul className="m-0 flex list-none flex-col gap-ds-2 p-0 text-small">
          {props.uses.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center justify-between gap-ds-2">
              <span>Used ₹{formatRupees(u.amountPaise)} on {props.billNumber(u.billId)} on {formatDateShort(u.appliedOn)}</span>
              <Button type="button" variant="outline" size="sm" aria-label={`Undo use of ${formatRupees(u.amountPaise)} on ${props.billNumber(u.billId)}`} onClick={() => props.onUndo(u)}>
                Undo use
              </Button>
            </li>
          ))}
          {refunds.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-ds-2">
              <span>Refund of ₹{formatRupees(r.amountPaise)} received on {formatDateShort(r.date)}</span>
              <Button type="button" variant="outline" size="sm" aria-label={`Cancel refund of ${formatRupees(r.amountPaise)}`} onClick={() => props.onCancel(r)}>
                Cancel refund
              </Button>
            </li>
          ))}
        </ul>
      </td>
    </tr>
  );
}
