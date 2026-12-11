import type { ReactElement } from "react";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import type { BillState } from "./api.js";

const CHIPS: Record<BillState, { word: string; tone: StatusTone; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "neutral", hollow: true },
  UNPAID: { word: "Unpaid", tone: "info" },
  PARTLY_PAID: { word: "Partly paid", tone: "warning" },
  PAID: { word: "Paid", tone: "success" },
  CANCELLED: { word: "Cancelled", tone: "neutral" }, // never struck through (Dhruv, 5 Dec)
};

/** The bill's state as a word (never colour alone), with the same dot and tones as the invoice chip. */
export function BillStatusChip({ state }: { state: BillState }): ReactElement {
  const chip = CHIPS[state];
  return <StatusDot tone={chip.tone} hollow={chip.hollow}>{chip.word}</StatusDot>;
}
