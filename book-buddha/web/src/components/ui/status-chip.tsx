import type { ReactElement } from "react";

export type DocumentStatus = "DRAFT" | "ISSUED" | "PARTLY_PAID" | "PAID" | "CANCELLED";

// Same words and tone tokens as screens/invoices/StatusChip.tsx.
const CHIPS: Record<DocumentStatus, { word: string; tone: string; hollow?: boolean }> = {
  DRAFT: { word: "Draft", tone: "bg-neutral-tint text-neutral", hollow: true },
  ISSUED: { word: "Issued", tone: "bg-info-tint text-info" },
  PARTLY_PAID: { word: "Partly paid", tone: "bg-warning-tint text-warning" },
  PAID: { word: "Paid", tone: "bg-success-tint text-success" },
  CANCELLED: { word: "Cancelled", tone: "bg-neutral-tint text-neutral" },
};

/** The document's status as a word in a pill; the dot is decoration, the word is the meaning. */
export function DocumentStatusChip({ status }: { status: DocumentStatus }): ReactElement {
  const chip = CHIPS[status];
  return (
    <span
      data-slot="status-chip"
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${chip.tone}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${chip.hollow === true ? "border-[1.5px] border-current" : "bg-current"}`} />
      {chip.word}
    </span>
  );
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
