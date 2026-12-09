import type { ReactElement } from "react";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import { formatRupees } from "../../../lib/format.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { billPaid, billState, overdueDays, type BillState, type BillRow } from "../api.js";
import { BillStatusChip } from "../BillStatusChip.js";

/** "Post" a draft, "Pay" what is owed, "View" anything settled or cancelled. */
export type BillAction = "Post" | "Pay" | "View";

export const ROW_ACTION: Record<BillState, BillAction> = {
  DRAFT: "Post",
  UNPAID: "Pay",
  PARTLY_PAID: "Pay",
  PAID: "View",
  CANCELLED: "View",
};

const TH = "sticky top-0 z-10 truncate whitespace-nowrap border-b border-border bg-surface-sunken px-ds-2 py-ds-2 text-caption text-text-muted";
const TD = "h-9 overflow-hidden whitespace-nowrap border-b border-border px-ds-2 text-body";
const NUM = "text-right [font-variant-numeric:tabular-nums_lining-nums]";

/** The supplier's invoice no. is the first thing to give way on a narrow screen (below 1100px wide) so Supplier keeps room. */
const INVOICE_COL = "Supplier's invoice no.";
const WIDE = "hidden min-[1100px]:table-cell";
const COLUMNS: ReadonlyArray<readonly [string, number | undefined, boolean]> = [
  ["Date", 88, false],
  ["Bill no.", 110, false],
  [INVOICE_COL, 130, false],
  ["Supplier", undefined, false],
  ["Due", 100, false],
  ["Total (₹)", 100, true],
  ["Paid (₹)", 100, true],
  ["Balance (₹)", 100, true],
  ["Status", 100, false],
  ["Action", 70, true],
];

const plural = (n: number): string => `${n} ${n === 1 ? "day" : "days"}`;

/** The bills of one page. Amounts are the server's; the Balance column is the server balance. */
export function BillTable({
  rows,
  suppliers,
  today,
  busyId,
  onOpen,
  onAction,
}: {
  rows: readonly BillRow[];
  suppliers: ReadonlyMap<string, string>;
  today: string | undefined;
  /** The bill being posted right now: its button is off so a second click cannot post twice. */
  busyId: string | null;
  onOpen: (bill: BillRow) => void;
  onAction: (action: BillAction, bill: BillRow) => void;
}): ReactElement {
  return (
    <div className="max-h-[560px] overflow-auto">
      <table className="w-full min-w-[908px] table-fixed border-collapse min-[1100px]:min-w-[1038px]">
        <caption className="sr-only">Bills</caption>
        <colgroup>
          {COLUMNS.map(([name, width]) => (
            <col key={name} className={name === INVOICE_COL ? "hidden min-[1100px]:table-column" : undefined} style={width ? { width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {COLUMNS.map(([name, , right]) => (
              <th key={name} scope="col" className={`${TH} ${right ? "text-right" : "text-left"} ${name === INVOICE_COL ? WIDE : ""}`}>
                {name === "Action" ? <span className="sr-only">Action</span> : name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((bill) => {
            const state = billState(bill);
            const cancelled = state === "CANCELLED";
            const late = overdueDays(bill, today);
            const supplier = suppliers.get(bill.supplierId) ?? "—";
            const action = ROW_ACTION[state];
            return (
              <tr
                key={bill.id}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button,input,a,label")) return;
                  onOpen(bill);
                }}
                className={`cursor-pointer hover:bg-primary-tint ${cancelled ? "text-text-muted" : ""}`}
                data-state={state}
              >
                <td className={`${TD} tabular-nums`}>{formatDateShort(bill.billDate) || "—"}</td>
                <td className={TD}>
                  <Tip whenTruncated label={bill.number}>
                    <button
                      type="button"
                      onClick={() => onOpen(bill)}
                      className={`block max-w-full truncate rounded-sm text-body-medium hover:underline ${FOCUS_RING} ${cancelled ? "text-text-muted" : "text-primary"}`}
                    >
                      {bill.number}
                    </button>
                  </Tip>
                </td>
                <td className={`${TD} ${WIDE}`}>
                  <Tip whenTruncated label={bill.supplierInvoiceNumber ?? ""}>
                    <span className="block truncate">{bill.supplierInvoiceNumber ?? "—"}</span>
                  </Tip>
                </td>
                <td className={TD}>
                  <Tip whenTruncated label={supplier}>
                    <span className="block truncate">{supplier}</span>
                  </Tip>
                </td>
                <td className={`${TD} tabular-nums ${late !== null ? "text-danger" : ""}`}>
                  {bill.dueDate ? formatDateShort(bill.dueDate) : "—"}
                  {late !== null && <span className="text-caption">{` · Overdue ${plural(late)}`}</span>}
                </td>
                <td className={`${TD} ${NUM}`}>{formatRupees(bill.totalPaise)}</td>
                <td className={`${TD} ${NUM}`}>{state === "DRAFT" || cancelled ? "" : formatRupees(billPaid(bill))}</td>
                <td className={`${TD} ${NUM}`}>
                  {state === "DRAFT" || cancelled ? null : (
                    <span className={bill.balanceDuePaise > 0 ? "text-text" : "text-text-muted"}>{formatRupees(bill.balanceDuePaise)}</span>
                  )}
                </td>
                <td className={TD}>
                  <BillStatusChip state={state} />
                </td>
                <td className={`${TD} text-right !px-1`}>
                  <button
                    type="button"
                    disabled={busyId === bill.id}
                    onClick={() => onAction(action, bill)}
                    aria-label={`${action} ${bill.number}`}
                    className={`inline-flex h-7 items-center whitespace-nowrap rounded-md px-2 text-body-medium text-primary hover:bg-primary-tint disabled:opacity-50 ${FOCUS_RING}`}
                  >
                    {action}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
