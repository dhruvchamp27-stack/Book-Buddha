import type { ReactElement } from "react";
import type { BillState } from "./api.js";

const CHIPS: Record<BillState, { word: string; tone: string; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "bg-neutral-tint text-neutral", hollow: true },
  UNPAID: { word: "Unpaid", tone: "bg-info-tint text-info" },
  PARTLY_PAID: { word: "Partly paid", tone: "bg-warning-tint text-warning" },
  PAID: { word: "Paid", tone: "bg-success-tint text-success" },
  CANCELLED: { word: "Cancelled", tone: "bg-neutral-tint text-neutral" }, // never struck through (Dhruv, 5 Dec)
};

/** The bill's state as a word (never colour alone), with the same dot and tones as the invoice chip. */
export function BillStatusChip({ state }: { state: BillState }): ReactElement {
  const chip = CHIPS[state];
  return (
    <span data-slot="status-chip" className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${chip.tone}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${chip.hollow ? "border-[1.5px] border-current" : "bg-current"}`} />
      {chip.word}
    </span>
  );
}
