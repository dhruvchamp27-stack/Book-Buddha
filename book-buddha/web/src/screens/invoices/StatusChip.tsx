import type { ReactElement } from "react";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import type { ListStatus } from "./api.js";

const CHIPS: Record<ListStatus, { word: string; tone: StatusTone; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "neutral", hollow: true },
  ISSUED: { word: "Issued", tone: "info" },
  PARTLY_PAID: { word: "Partly paid", tone: "warning" },
  PAID: { word: "Paid", tone: "success" },
  CANCELLED: { word: "Cancelled", tone: "neutral" }, // never struck through (Dhruv, 5 Dec)
  QUOTATION: { word: "Quotation", tone: "neutral", hollow: true },
};

/** The status as a word (never colour alone), with a small dot. */
export function StatusChip({ status }: { status: ListStatus }): ReactElement {
  const chip = CHIPS[status];
  return <StatusDot tone={chip.tone} hollow={chip.hollow}>{chip.word}</StatusDot>;
}
