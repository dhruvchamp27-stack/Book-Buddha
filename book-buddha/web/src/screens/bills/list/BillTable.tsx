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

/**
 * Lower-value columns give way on narrow windows so the table never scrolls sideways (sidebar is 240px wide):
 * Paid (₹) hides below 1280px (Total and Balance remain), Supplier's invoice no. hides below 1440px.
 */
const INVOICE_COL = "Supplier's invoice no.";
const PAID_COL = "Paid (₹)";
const HIDE_BELOW: Record<string, { cell: string; col: string }> = {
  [INVOICE_COL]: { cell: "hidden min-[1440px]:table-cell", col: "hidden min-[1440px]:table-column" },
  [PAID_COL]: { cell: "hidden min-[1280px]:table-cell", col: "hidden min-[1280px]:table-column" },
};
const WIDE = HIDE_BELOW[INVOICE_COL]!.cell;
const PAID_WIDE = HIDE_BELOW[PAID_COL]!.cell;
const COLUMNS: ReadonlyArray<readonly [string, number | undefined, boolean]> = [
  ["Date", 84, false],
  ["Bill no.", 96, false],
  [INVOICE_COL, 130, false],
  ["Supplier", undefined, false],
  ["Due", 92, false],
  ["Total (₹)", 92, true],
  [PAID_COL, 92, true],
  ["Balance (₹)", 92, true],
  ["Status", 96, false],
  ["Action", 64, true],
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
      <table className="w-full min-w-[696px] table-fixed border-collapse min-[1280px]:min-w-[788px] min-[1440px]:min-w-[918px]">
        <caption className="sr-only">Bills</caption>
        <colgroup>
          {COLUMNS.map(([name, width]) => (
            <col key={name} className={HIDE_BELOW[name]?.col} style={width ? { width } : undefined} />
          ))}
        </colgroup>
        <thead>
          <tr>
            {COLUMNS.map(([name, , right]) => (
              <th key={name} scope="col" className={`${TH} ${right ? "text-right" : "text-left"} ${HIDE_BELOW[name]?.cell ?? ""}`}>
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
                <td className={`${TD} ${NUM} ${PAID_WIDE}`}>{state === "DRAFT" || cancelled ? "" : formatRupees(billPaid(bill))}</td>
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
