import type { ReactElement } from "react";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { formatRupees } from "../../lib/format.js";
import type { InvoiceSummary, TabKey } from "./api.js";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface Tile {
  key: string;
  label: string;
  tone: string;
  tab: TabKey;
  amount: number | undefined;
  note: string;
}

function tilesOf(s: InvoiceSummary | undefined): Tile[] {
  const overdueNote = s
    ? `${plural(s.overdue.count, "invoice", "invoices")}${
        s.overdue.oldestDaysLate !== null ? ` · oldest ${plural(s.overdue.oldestDaysLate, "day", "days")} late` : ""
      }`
    : "—";
  return [
    { key: "overdue", label: "Overdue", tone: "text-danger", tab: "overdue", amount: s?.overdue.amountPaise, note: overdueNote },
    {
      key: "notdue",
      label: "Not due yet",
      tone: "text-info",
      tab: "unpaid",
      amount: s?.notDueYet.amountPaise,
      note: s ? `${plural(s.notDueYet.count, "invoice", "invoices")} waiting for payment` : "—",
    },
    {
      key: "drafts",
      label: "Drafts",
      tone: "text-neutral",
      tab: "draft",
      amount: s?.drafts.amountPaise,
      note: s ? `${plural(s.drafts.count, "invoice", "invoices")} not yet issued` : "—",
    },
    {
      key: "paid",
      label: "Paid, last 30 days",
      tone: "text-success",
      tab: "paid",
      amount: s?.paidLast30Days.amountPaise,
      note: s ? `${plural(s.paidLast30Days.count, "payment", "payments")} received` : "—",
    },
  ];
}

/**
 * The four money tiles. Each is a toggle button: it filters the list to its tab, and a second click returns to All.
 * Without a summary (route missing, call failed, still loading) the figures are "—".
 */
export function MoneyTiles({
  summary,
  tab,
  onPick,
}: {
  summary: InvoiceSummary | undefined;
  tab: TabKey;
  onPick: (tab: TabKey) => void;
}): ReactElement {
  return (
    <div className="grid grid-cols-1 gap-ds-4 sm:grid-cols-2 xl:grid-cols-4">
      {tilesOf(summary).map((t) => {
        const pressed = tab === t.tab;
        return (
          <button
            key={t.key}
            type="button"
            aria-pressed={pressed}
            onClick={() => onPick(pressed ? "all" : t.tab)}
            className={`flex min-w-0 flex-col gap-1 rounded-md border bg-surface px-ds-4 py-ds-3 text-left shadow-sm hover:shadow-md ${FOCUS_RING} ${
              pressed ? "border-primary shadow-[0_0_0_1px_var(--primary)]" : "border-border"
            }`}
          >
            <span className={`text-caption ${t.tone}`}>{t.label}</span>
            {/* Key figure: 700 and the sans face (amounts are never the display face). Inline, because text-h2 is a font shorthand. */}
            <span
              style={{ fontFamily: "var(--font-sans)", fontWeight: 700 }}
              className="bb-tile-amount text-h2 whitespace-nowrap text-text [font-variant-numeric:tabular-nums_lining-nums]"
            >
              {t.amount === undefined ? "—" : `₹${formatRupees(t.amount)}`}
            </span>
            <span className="text-small text-text-muted">{t.note}</span>
          </button>
        );
      })}
    </div>
  );
}
