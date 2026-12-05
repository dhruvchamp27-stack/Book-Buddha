import type { ReactElement } from "react";
import type { ListStatus } from "./api.js";

const CHIPS: Record<ListStatus, { word: string; tone: string; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "bg-neutral-tint text-neutral", hollow: true },
  ISSUED: { word: "Issued", tone: "bg-info-tint text-info" },
  PARTLY_PAID: { word: "Partly paid", tone: "bg-warning-tint text-warning" },
  PAID: { word: "Paid", tone: "bg-success-tint text-success" },
  CANCELLED: { word: "Cancelled", tone: "bg-neutral-tint text-neutral" }, // never struck through (Dhruv, 5 Dec)
  QUOTATION: { word: "Quotation", tone: "bg-neutral-tint text-neutral", hollow: true },
};

/** The status as a word (never colour alone), with the design's dot. */
export function StatusChip({ status }: { status: ListStatus }): ReactElement {
  const chip = CHIPS[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${chip.tone}`}>
      <span
        aria-hidden="true"
        className={`size-1.5 rounded-full ${chip.hollow ? "border-[1.5px] border-current" : "bg-current"}`}
      />
      {chip.word}
    </span>
  );
}
