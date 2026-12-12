import type { ReactElement } from "react";
import { Link } from "react-router";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { MoneyText } from "../../components/ui/money-text.js";
import { formatDate } from "../../lib/format.js";
import type { DashboardProfit, ProfitPeriod, Section } from "./api.js";
import { Card, CardError, CardSkeleton } from "./cards.js";
import { reportSearch } from "./links.js";

export const PERIODS: ReadonlyArray<readonly [ProfitPeriod, string]> = [
  ["this-month", "This month"],
  ["last-month", "Last month"],
  ["this-fy", "This financial year"],
];

export function ProfitCard({
  section,
  pending,
  fetching,
  period,
  onPeriod,
  businessId,
  onRetry,
}: {
  section: Section<DashboardProfit> | undefined;
  pending: boolean;
  fetching: boolean;
  period: ProfitPeriod;
  onPeriod: (p: ProfitPeriod) => void;
  businessId: string | null;
  onRetry: () => void;
}): ReactElement {
  if (pending || section === undefined) return <CardSkeleton label="Profit" lines={3} />;
  if (!section.ok) return <CardError label="Profit" onRetry={onRetry} />;
  return (
    <Card title="Profit">
      <div aria-busy={fetching} className="flex flex-col gap-ds-3">
        <div role="group" aria-label="Period" className="flex flex-wrap gap-ds-2">
          {PERIODS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={period === key}
              onClick={() => onPeriod(key)}
              className={`h-8 rounded-md border px-ds-3 text-body ${FOCUS_RING} ${
                period === key ? "border-primary bg-primary-tint text-body-medium text-primary" : "border-border bg-surface text-text hover:bg-hover-tint"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="m-0 text-small text-text-muted">
          {formatDate(section.fromDate)} to {formatDate(section.toDate)} · Accrual basis
        </p>
        <div className="flex flex-col gap-1">
          <span className="text-caption text-text-muted">Net profit</span>
          <span
            style={{ fontFamily: "var(--font-sans)", fontWeight: 700 }}
            className="text-h2 whitespace-nowrap text-text [font-variant-numeric:tabular-nums_lining-nums]"
          >
            ₹<MoneyText paise={section.netPaise} />
          </span>
        </div>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-ds-4 gap-y-ds-1 text-body">
          <dt className="text-text-muted">Income</dt>
          <dd className="m-0 text-right">
            <MoneyText paise={section.incomePaise} />
          </dd>
          <dt className="text-text-muted">Expenses</dt>
          <dd className="m-0 text-right">
            <MoneyText paise={section.expensesPaise} />
          </dd>
        </dl>
        <Link
          to={`/reports/profit-and-loss${reportSearch({ businessId, fromDate: section.fromDate, toDate: section.toDate, basis: "ACCRUAL" })}`}
          className={`w-fit text-body-medium text-primary hover:underline ${FOCUS_RING}`}
        >
          View Profit and Loss
        </Link>
      </div>
    </Card>
  );
}
