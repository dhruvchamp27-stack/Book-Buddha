import type { ReactElement } from "react";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import type { ExpenseState } from "./api.js";

const CHIPS: Record<ExpenseState, { word: string; tone: StatusTone; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "neutral", hollow: true },
  UNPAID: { word: "Unpaid", tone: "info" },
  PARTLY_PAID: { word: "Partly paid", tone: "warning" },
  PAID: { word: "Paid", tone: "success" },
  CANCELLED: { word: "Cancelled", tone: "neutral" },
};

/** Same dot and tones as the invoice chip; the words are the expense's (Unpaid, not Issued). */
export function ExpenseStatusChip({ state }: { state: ExpenseState }): ReactElement {
  const chip = CHIPS[state];
  return <StatusDot tone={chip.tone} hollow={chip.hollow}>{chip.word}</StatusDot>;
}
