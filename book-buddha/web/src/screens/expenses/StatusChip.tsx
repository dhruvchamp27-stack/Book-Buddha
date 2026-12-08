import type { ReactElement } from "react";
import type { ExpenseState } from "./api.js";

const CHIPS: Record<ExpenseState, { word: string; tone: string; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "bg-neutral-tint text-neutral", hollow: true },
  UNPAID: { word: "Unpaid", tone: "bg-info-tint text-info" },
  PARTLY_PAID: { word: "Partly paid", tone: "bg-warning-tint text-warning" },
  PAID: { word: "Paid", tone: "bg-success-tint text-success" },
  CANCELLED: { word: "Cancelled", tone: "bg-neutral-tint text-neutral" },
};

/** Same pill and tones as the invoice chip; the words are the expense's (Unpaid, not Issued). */
export function ExpenseStatusChip({ state }: { state: ExpenseState }): ReactElement {
  const chip = CHIPS[state];
  return (
    <span data-slot="status-chip" className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${chip.tone}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${chip.hollow === true ? "border-[1.5px] border-current" : "bg-current"}`} />
      {chip.word}
    </span>
  );
}
