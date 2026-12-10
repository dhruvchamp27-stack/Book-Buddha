import type { ReactElement } from "react";
import { Link, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { ChevronLeftIcon, RetryIcon } from "../../../ui/icons.js";
import { useBankAccountCards } from "../accounts/api.js";
import { errorText, useRecReport } from "./api.js";
import { LinesTable } from "./parts.js";

/** /banking/reconciliations/:id: the finished report. Every figure is the server's; Print uses the browser (no export yet). */
export function ReconcileReportPage(): ReactElement {
  const { id = "" } = useParams();
  const { companyId } = useCurrentBusiness();
  const banks = useBankAccountCards(companyId).data;
  const query = useRecReport(id);
  const r = query.data;

  if (query.isPending) return <p className="text-body text-text-muted" role="status">Loading the report…</p>;
  if (r === undefined) {
    return (
      <div className="flex flex-col items-start gap-ds-2" role="alert">
        <p className="text-body text-danger">{errorText(query.error)}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
          <RetryIcon size={16} />
          Try again
        </Button>
        <Link to="/banking/reconcile" className={`rounded-sm text-small text-primary hover:underline ${FOCUS_RING}`}>Back to Reconcile</Link>
      </div>
    );
  }
  const { header } = r;
  const name = banks?.find((b) => b.code === header.accountCode)?.name ?? header.accountCode;
  const figure = (label: string, paise: number, testId: string): ReactElement => (
    <div className="flex flex-col">
      <span className="text-small text-text-muted">{label}</span>
      <span className="text-body-medium" data-testid={testId}><MoneyText paise={paise} withSign /></span>
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-3">
        <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-1">
          <Link
            to={`/banking/${encodeURIComponent(header.accountCode)}/reconcile`}
            className={`inline-flex w-max items-center gap-1 rounded-sm text-small text-primary hover:underline ${FOCUS_RING}`}
          >
            <ChevronLeftIcon size={16} />
            Reconcile {name}
          </Link>
          <h1 className="truncate text-h1">Reconciliation report</h1>
          <p className="text-body text-text-muted">
            {name}, statement ending {formatDateShort(header.statementEndDate)}. Finished on {formatDateShort(header.finishedAt)}.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
      </div>

      <section aria-label="Summary" className="flex flex-wrap items-end gap-x-ds-4 gap-y-ds-3 rounded-md border border-border bg-surface p-ds-4 shadow-md">
        {figure("Beginning balance", r.beginningBalancePaise, "report-beginning")}
        <span aria-hidden="true" className="pb-[1px] text-body-medium text-text-muted">+</span>
        {figure("Money in cleared", r.clearedInPaise, "report-in")}
        <span aria-hidden="true" className="pb-[1px] text-body-medium text-text-muted">−</span>
        {figure("Money out cleared", r.clearedOutPaise, "report-out")}
        <span aria-hidden="true" className="pb-[1px] text-body-medium text-text-muted">=</span>
        {figure("Statement ending balance", r.endingBalancePaise, "report-ending")}
      </section>

      <section aria-labelledby="rep-cleared" className="flex flex-col gap-ds-2">
        <h2 id="rep-cleared" className="text-h2">Cleared lines ({r.clearedLines.length})</h2>
        <div className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
          <LinesTable caption="Lines cleared in this reconciliation" lines={r.clearedLines} empty="No lines were cleared." />
        </div>
      </section>

      <section aria-labelledby="rep-uncleared" className="flex flex-col gap-ds-2">
        <h2 id="rep-uncleared" className="text-h2">Not cleared ({r.unclearedLines.length})</h2>
        <p className="text-small text-text-muted">Lines dated on or before the statement end date that were still not on a statement when this was finished.</p>
        <div className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
          <LinesTable caption="Lines not cleared when this was finished" lines={r.unclearedLines} empty="Every line up to the statement date was cleared." />
        </div>
      </section>

      {r.changedAfterFinishing.length > 0 && (
        <section aria-labelledby="rep-changed" className="flex flex-col gap-ds-2">
          <h2 id="rep-changed" className="text-h2">Changed after finishing ({r.changedAfterFinishing.length})</h2>
          <p className="text-small text-text-muted">Entries added or cancelled since this was finished. The cleared figures above did not change.</p>
          <div className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
            <LinesTable
              caption="Changes after this reconciliation was finished"
              lines={r.changedAfterFinishing}
              empty=""
              extra={{
                header: "What happened",
                cell: (l) => ((r.changedAfterFinishing.find((c) => c.journalLineId === l.journalLineId)?.change ?? "ADDED") === "CANCELLED" ? "Cancelled later" : "Added later"),
              }}
            />
          </div>
        </section>
      )}
    </div>
  );
}
