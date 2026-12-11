import type { ReactElement } from "react";
import { StatusDot, type StatusTone } from "./status-dot.js";

export type DocumentStatus = "DRAFT" | "ISSUED" | "PARTLY_PAID" | "PAID" | "CANCELLED";

const CHIPS: Record<DocumentStatus, { word: string; tone: StatusTone; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "neutral", hollow: true },
  ISSUED: { word: "Issued", tone: "info" },
  PARTLY_PAID: { word: "Partly paid", tone: "warning" },
  PAID: { word: "Paid", tone: "success" },
  CANCELLED: { word: "Cancelled", tone: "neutral" },
};

/** The document's status as a dot and a word; the dot is decoration, the word is the meaning. */
export function DocumentStatusChip({ status }: { status: DocumentStatus }): ReactElement {
  const chip = CHIPS[status];
  return <StatusDot tone={chip.tone} hollow={chip.hollow}>{chip.word}</StatusDot>;
}

/** Whole days from ISO date a to ISO date b (b - a), by calendar day number; no time zones. */
function dayNumber(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (m === null) return null;
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000;
}

function plural(n: number): string {
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/** "Overdue by N days" / "Due today" / "Due in N days"; nothing when the document is closed or has no due date. `today` comes from the server. */
export function DueNote({ dueDate, today, open }: { dueDate: string | null | undefined; today: string; open: boolean }): ReactElement | null {
  if (!open || !dueDate) return null;
  const due = dayNumber(dueDate);
  const now = dayNumber(today);
  if (due === null || now === null) return null;
  const diff = due - now;
  if (diff < 0) return <span className="text-small text-danger">Overdue by {plural(-diff)}</span>;
  if (diff === 0) return <span className="text-small text-text-muted">Due today</span>;
  return <span className="text-small text-text-muted">Due in {plural(diff)}</span>;
}
