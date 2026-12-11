import { useMemo, useState, type ReactElement, type ReactNode } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { useInvoiceSummary } from "../../invoices/api.js";
import { useChart } from "../../opening/api.js";
import { marginWords, useProjectProfitAndLoss, type Basis, type ProfitAndLossReport, type ProjectRecord, type ProjectSummaryRow, type ReportAccountRow } from "../api.js";

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function Card({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-ds-2 rounded-md border border-border bg-surface p-ds-4">
      <h3 className="m-0 text-small text-text-muted">{title}</h3>
      {children}
    </section>
  );
}

function BasisToggle({ basis, onBasis }: { basis: Basis; onBasis: (basis: Basis) => void }): ReactElement {
  return (
    <div role="group" aria-label="Basis" className="inline-flex items-center gap-ds-1">
      {(["ACCRUAL", "CASH"] as const).map((b) => (
        <Button key={b} type="button" size="sm" variant={basis === b ? "default" : "outline"} aria-pressed={basis === b} onClick={() => onBasis(b)}>
          {b === "ACCRUAL" ? "Accrual" : "Cash"}
        </Button>
      ))}
    </div>
  );
}

function Figure({ label, paise }: { label: string; paise: number | undefined }): ReactElement {
  return (
    <div className="flex items-baseline justify-between gap-ds-2">
      <span className="text-small text-text-muted">{label}</span>
      <MoneyText paise={paise} className="text-h3" />
    </div>
  );
}

function Box({ label, paise, sign }: { label: string; paise: number | undefined; sign?: string }): ReactElement {
  return (
    <div className="flex items-center gap-ds-4">
      {sign !== undefined && (
        <span aria-hidden="true" className="text-h2 text-text-muted">
          {sign}
        </span>
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-ds-1 rounded-md border border-border bg-surface p-ds-4">
        <span className="text-caption text-text-muted">{label}</span>
        <MoneyText paise={paise} className="text-h2" />
      </div>
    </div>
  );
}

/**
 * The server's `balancePaise` is debit − credit, so an income account (credit-normal) arrives negative.
 * A P&L reads income as a plain figure, so income rows show the server's amount with its sign turned
 * (display only: nothing is added or worked out here; the totals come from the server).
 */
const shown = (r: ReportAccountRow, credit: boolean): number => (credit ? -r.balancePaise : r.balancePaise);

function AccountRows({ rows, names, credit }: { rows: readonly ReportAccountRow[]; names: Map<string, string>; credit: boolean }): ReactElement {
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {rows.map((r) => (
        <li key={r.account} className="flex h-9 items-center justify-between gap-ds-4 border-b border-border text-body">
          <span className="min-w-0 truncate">{names.get(r.account) ?? r.account}</span>
          <MoneyText paise={shown(r, credit)} />
        </li>
      ))}
    </ul>
  );
}

function Group({ title, rows, names, start, credit = false }: { title: string; rows: readonly ReportAccountRow[]; names: Map<string, string>; start: { to: string; label: string; hint: string }; credit?: boolean }): ReactElement {
  return (
    <section aria-label={title} className="flex flex-col gap-ds-2">
      <h3 className="m-0 text-small font-semibold text-text-muted">{title}</h3>
      {rows.length > 0 ? (
        <AccountRows rows={rows} names={names} credit={credit} />
      ) : (
        <div className="flex flex-col items-start gap-ds-2 rounded-md border border-dashed border-border p-ds-4">
          <p className="m-0 text-body text-text-muted">{start.hint}</p>
          <Button asChild variant="outline" size="sm">
            <Link to={start.to}>{start.label}</Link>
          </Button>
        </div>
      )}
    </section>
  );
}

function Statement({ report, names }: { report: ProfitAndLossReport; names: Map<string, string> }): ReactElement {
  const line = (key: string, label: string, paise: number, strong = false): ReactElement => (
    <tr key={key}>
      <td className={`h-9 border-b border-border px-ds-2 text-body ${strong ? "font-semibold" : ""}`}>{label}</td>
      <td className={`h-9 border-b border-border px-ds-2 text-right text-body ${strong ? "font-semibold" : ""}`}>
        <MoneyText paise={paise} />
      </td>
    </tr>
  );
  return (
    <table aria-label="Project profitability" className="w-full border-collapse">
      <tbody>
        <tr>
          <th colSpan={2} className="h-9 px-ds-2 text-left text-small text-text-muted">
            Income
          </th>
        </tr>
        {report.income.map((r) => line(`i-${r.account}`, names.get(r.account) ?? r.account, shown(r, true)))}
        {line("ti", "Total income", report.totalIncomePaise, true)}
        <tr>
          <th colSpan={2} className="h-9 px-ds-2 text-left text-small text-text-muted">
            Expenses
          </th>
        </tr>
        {report.expenses.map((r) => line(`e-${r.account}`, names.get(r.account) ?? r.account, r.balancePaise))}
        {line("te", "Total expenses", report.totalExpensesPaise, true)}
        {line("np", "Net profit", report.netProfitPaise, true)}
      </tbody>
    </table>
  );
}

/** Overview: the project's P&L at a glance. Every figure is the server's; nothing is added up here. */
export function OverviewTab({
  project,
  basis,
  onBasis,
  summaryRow,
  summaryFailed,
}: {
  project: ProjectRecord;
  basis: Basis;
  onBasis: (basis: Basis) => void;
  summaryRow: ProjectSummaryRow | undefined;
  summaryFailed: boolean;
}): ReactElement {
  const { companyId } = useCurrentBusiness();
  const pnl = useProjectProfitAndLoss(project.id, basis);
  const invoices = useInvoiceSummary({ projectId: project.id });
  const chart = useChart(companyId);
  const [open, setOpen] = useState(false);
  const names = useMemo(() => new Map((chart.data ?? []).map((a) => [a.code, a.name])), [chart.data]);
  const id = encodeURIComponent(project.id);

  return (
    <div className="flex flex-col gap-ds-6">
      <div className="flex items-center justify-between gap-ds-4">
        <h2 className="m-0 text-h3">Overview</h2>
        <BasisToggle basis={basis} onBasis={onBasis} />
      </div>
      {summaryFailed && (
        <p role="alert" className="m-0 text-small text-danger">
          The money figures could not be loaded. Try again.
        </p>
      )}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-ds-4">
        <Card title="Income vs costs">
          <Figure label="Income" paise={summaryRow?.incomePaise} />
          <Figure label="Costs" paise={summaryRow?.costsPaise} />
        </Card>
        <Card title="Profit margin">
          <p className="m-0 text-h2 tabular-nums">{summaryRow ? marginWords(summaryRow.marginBasisPoints) : "—"}</p>
        </Card>
        <Card title="Not due yet">
          <MoneyText paise={invoices.data?.notDueYet.amountPaise} className="text-h2" />
          <p className="m-0 text-small text-text-muted">{invoices.data ? plural(invoices.data.notDueYet.count, "invoice", "invoices") : "—"}</p>
        </Card>
        <Card title="Overdue">
          <MoneyText paise={invoices.data?.overdue.amountPaise} className="text-h2 text-danger" />
          <p className="m-0 text-small text-text-muted">{invoices.data ? plural(invoices.data.overdue.count, "invoice", "invoices") : "—"}</p>
        </Card>
      </div>

      {pnl.isPending && (
        <p role="status" className="m-0 text-small text-text-muted">
          Loading the project's figures…
        </p>
      )}
      {pnl.isError && (
        <p role="alert" className="m-0 text-small text-danger">
          The profit and loss could not be loaded. Try again.
        </p>
      )}
      {pnl.data && (
        <>
          <div role="group" aria-label="Income minus costs equals profit" className="grid grid-cols-[1fr_1fr_1fr] gap-ds-4">
            <Box label="Income" paise={pnl.data.totalIncomePaise} />
            <Box label="Costs" paise={pnl.data.totalExpensesPaise} sign="−" />
            <Box label="Profit" paise={pnl.data.netProfitPaise} sign="=" />
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-ds-6">
            <Group
              title="Income by account"
              credit
              rows={pnl.data.income}
              names={names}
              start={{ to: `/invoices/new?projectId=${id}`, label: "Create invoice", hint: "No income yet. Start with an invoice." }}
            />
            <Group
              title="Costs by account"
              rows={pnl.data.expenses}
              names={names}
              start={{ to: `/expenses/new?projectId=${id}`, label: "Add expense", hint: "No costs yet. Add the first expense." }}
            />
          </div>
          <div className="flex flex-col gap-ds-3">
            <div>
              <Button type="button" variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                {open ? "Close profitability" : "Open profitability"}
              </Button>
            </div>
            {open && <Statement report={pnl.data} names={names} />}
          </div>
        </>
      )}
    </div>
  );
}
