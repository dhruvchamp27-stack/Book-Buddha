import type { ReactElement } from "react";
import { Link } from "react-router";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import type { Section, DashboardAttention } from "./api.js";
import { Card, CardError, CardSkeleton } from "./cards.js";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

interface Row { key: string; to: string; text: string }

/** Only rows with something to do. Links go to the plain lists: none of them takes a filter in its address yet. */
export function attentionRows(a: DashboardAttention): Row[] {
  const rows: Row[] = [];
  const o = a.overdueInvoices;
  if (o.count > 0) {
    rows.push({
      key: "overdue-invoices",
      to: "/invoices",
      text: `${plural(o.count, "invoice is", "invoices are")} overdue${o.oldestDaysLate !== null ? `, oldest ${plural(o.oldestDaysLate, "day", "days")} late` : ""}`,
    });
  }
  const b = a.billsDue;
  if (b.overdueCount > 0) rows.push({ key: "bills-overdue", to: "/bills", text: `${plural(b.overdueCount, "bill is", "bills are")} overdue` });
  if (b.dueSoonCount > 0) rows.push({ key: "bills-soon", to: "/bills", text: `${plural(b.dueSoonCount, "bill is", "bills are")} due in the next 7 days` });
  for (const acct of a.bankToReview) {
    if (acct.count > 0) rows.push({ key: `bank-${acct.accountCode}`, to: `/banking/${encodeURIComponent(acct.accountCode)}/review`, text: `${acct.name}: ${acct.count} to review` });
  }
  if (a.draftInvoices.count > 0) rows.push({ key: "drafts", to: "/invoices", text: `${plural(a.draftInvoices.count, "draft invoice", "draft invoices")} not yet issued` });
  if (a.recurringDueSoon.count > 0) {
    rows.push({ key: "recurring", to: "/recurring", text: `${plural(a.recurringDueSoon.count, "recurring invoice", "recurring invoices")} due in the next 7 days` });
  }
  if (a.lowStock.count > 0) rows.push({ key: "low-stock", to: "/reports/low-stock", text: `${plural(a.lowStock.count, "item is", "items are")} running low` });
  return rows;
}

export function AttentionCard({ section, pending, onRetry }: { section: Section<DashboardAttention> | undefined; pending: boolean; onRetry: () => void }): ReactElement {
  if (pending || section === undefined) return <CardSkeleton label="Needs attention" lines={3} />;
  if (!section.ok) return <CardError label="Needs attention" onRetry={onRetry} />;
  const rows = attentionRows(section);
  return (
    <Card title="Needs attention">
      {rows.length === 0 ? (
        <p className="m-0 text-body text-text-muted">Nothing needs your attention.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((r) => (
            <li key={r.key} className="border-b border-border last:border-b-0">
              <Link to={r.to} className={`flex min-h-9 items-center py-ds-2 text-body text-primary hover:underline ${FOCUS_RING}`}>
                {r.text}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
