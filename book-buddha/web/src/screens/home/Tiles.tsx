import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { MoneyText } from "../../components/ui/money-text.js";
import { reportSearch } from "./links.js";
import type { Dashboard } from "./api.js";
import { CARD, CardError, CardSkeleton } from "./cards.js";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function Tile({ to, label, tone, amount, children }: { to: string; label: string; tone: string; amount: number; children: ReactNode }): ReactElement {
  return (
    <Link
      to={to}
      className={`flex min-w-0 flex-col gap-1 ${CARD} px-ds-4 py-ds-3 text-left shadow-sm hover:shadow-md ${FOCUS_RING}`}
    >
      <span className={`text-caption ${tone}`}>{label}</span>
      {/* Key figure: 700 and the sans face, as on the Invoices tiles. */}
      <span
        style={{ fontFamily: "var(--font-sans)", fontWeight: 700 }}
        className="text-h2 whitespace-nowrap text-text [font-variant-numeric:tabular-nums_lining-nums]"
      >
        ₹<MoneyText paise={amount} />
      </span>
      {children}
    </Link>
  );
}

const BAD = { ok: false, error: "" } as const;
const sub = "text-small text-text-muted";

/** The four tiles. Every figure is the server's, shown exactly (paise included); each tile opens its report. */
export function Tiles({ data, bad, pending, businessId, onRetry }: { data: Dashboard | undefined; bad: boolean; pending: boolean; businessId: string | null; onRetry: () => void }): ReactElement {
  const r = bad ? BAD : data?.receivables;
  const p = bad ? BAD : data?.payables;
  const c = bad ? BAD : data?.cash;
  const cell = (label: string, section: { ok: boolean } | undefined, node: () => ReactElement): ReactElement =>
    pending || section === undefined ? <CardSkeleton label={label} /> : section.ok ? node() : <CardError label={label} onRetry={onRetry} />;
  return (
    <div className="grid grid-cols-2 gap-ds-4 xl:grid-cols-4">
      {cell("Owed to you", r, () =>
        r?.ok ? (
          <Tile to={`/reports/receivables${reportSearch({ businessId })}`} label="Owed to you" tone="text-info" amount={r.owedPaise}>
            <span className={sub}>Unpaid invoices</span>
          </Tile>
        ) : (
          <></>
        ),
      )}
      {cell("Overdue", r, () =>
        r?.ok ? (
          <Tile to={`/reports/receivables${reportSearch({ businessId })}`} label="Overdue" tone={r.overduePaise > 0 ? "text-danger" : "text-neutral"} amount={r.overduePaise}>
            <span className={sub}>
              {r.overdueCount === 0
                ? "No overdue invoices"
                : `${plural(r.overdueCount, "invoice", "invoices")}${r.oldestDaysLate !== null ? `, oldest ${plural(r.oldestDaysLate, "day", "days")} late` : ""}`}
            </span>
          </Tile>
        ) : (
          <></>
        ),
      )}
      {cell("You owe", p, () =>
        p?.ok ? (
          <Tile to={`/reports/payables${reportSearch({ businessId })}`} label="You owe" tone="text-neutral" amount={p.owePaise}>
            <span className={sub}>
              {p.overdueCount === 0 && p.dueSoonCount === 0
                ? "Nothing overdue or due soon"
                : `${p.overdueCount} overdue, ${p.dueSoonCount} due in 7 days`}
            </span>
          </Tile>
        ) : (
          <></>
        ),
      )}
      {cell("Cash and bank", c, () =>
        c?.ok ? (
          <Tile to="/banking" label="Cash and bank" tone="text-success" amount={c.totalPaise}>
            {/* Accounts holding nothing (like the empty system "Bank") are left off the list; the total is the server's. */}
            {c.accounts.some((a) => a.balancePaise !== 0) && (
              <ul className="m-0 mt-ds-1 flex list-none flex-col gap-ds-1 p-0">
                {c.accounts.filter((a) => a.balancePaise !== 0).map((a) => (
                  <li key={a.code} className={`flex items-baseline justify-between gap-ds-2 ${sub}`}>
                    <span className="min-w-0 truncate">{a.name}</span>
                    <MoneyText paise={a.balancePaise} className="shrink-0" />
                  </li>
                ))}
              </ul>
            )}
          </Tile>
        ) : (
          <></>
        ),
      )}
    </div>
  );
}
