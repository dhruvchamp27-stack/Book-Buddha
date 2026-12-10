import type { ReactElement } from "react";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../../lib/date-entry.js";
import type { StatementRun } from "./api.js";

const TH = "h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted";
const THR = `${TH} text-right`;
const TD = "h-9 border-b border-border px-ds-2 text-body";
const TDR = `${TD} text-right [font-variant-numeric:tabular-nums_lining-nums]`;

function Figure({ label, children }: { label: string; children: ReactElement | string }): ReactElement {
  return (
    <div className="flex min-w-[160px] flex-col gap-0.5 rounded-md border border-border bg-surface px-ds-4 py-ds-3">
      <span className="text-small text-text-muted">{label}</span>
      <span className="text-h2 [font-variant-numeric:tabular-nums_lining-nums]">{children}</span>
    </div>
  );
}

const STATUS_WORDS = { ADDED: "Will be added", DUPLICATE: "Already imported", FAILED: "Can't be read" } as const;

/** Step 3: what the server would import. Every figure is the server's; nothing is saved yet. */
export function PreviewStep({ run }: { run: StatementRun }): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-wrap gap-ds-3" role="group" aria-label="Totals of the lines to import">
        <Figure label="Lines to add">{String(run.added)}</Figure>
        <Figure label="Money in"><MoneyText paise={run.totalInPaise} /></Figure>
        <Figure label="Money out"><MoneyText paise={run.totalOutPaise} /></Figure>
        <Figure label="Already imported">{String(run.duplicates)}</Figure>
      </div>

      {run.added === 0 && (
        <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-2 text-body">
          {run.duplicates > 0 ? "There is nothing new in this file: every line is already imported." : "There are no lines in this file that can be imported."}
        </p>
      )}
      {run.failed > 0 && (
        <p role="status" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">
          {run.failed} {run.failed === 1 ? "line can't" : "lines can't"} be read and will be left out. The reason is shown on its row. Go back to change the columns, or fix the file.
        </p>
      )}
      {run.balanceBreaks.length > 0 && (
        <p role="status" className="rounded-md border border-border-strong bg-surface-sunken px-ds-4 py-ds-2 text-body">
          The running balance does not follow on from the row before at row {run.balanceBreaks.join(", ")}. Check those lines against your statement. You can still import.
        </p>
      )}

      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse">
          <caption className="sr-only">The lines in the file</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>Row</th>
              <th scope="col" className={TH}>Date</th>
              <th scope="col" className={TH}>Description</th>
              <th scope="col" className={THR}>Money out</th>
              <th scope="col" className={THR}>Money in</th>
              <th scope="col" className={TH}>What happens</th>
            </tr>
          </thead>
          <tbody>
            {run.outcomes.map((o) => {
              const out = o.amountPaise !== undefined && o.amountPaise < 0 ? -o.amountPaise : null;
              const inn = o.amountPaise !== undefined && o.amountPaise > 0 ? o.amountPaise : null;
              return (
                <tr key={o.rowNumber} className={o.status === "ADDED" ? "" : "text-text-muted"}>
                  <td className={TD}>{o.rowNumber}</td>
                  <td className={TD}>{formatDateShort(o.txnDate)}</td>
                  <td className={TD}>{o.description ?? ""}</td>
                  <td className={TDR}>{out === null ? "" : <MoneyText paise={out} />}</td>
                  <td className={TDR}>{inn === null ? "" : <MoneyText paise={inn} />}</td>
                  <td className={TD}>
                    {STATUS_WORDS[o.status]}
                    {o.status === "FAILED" && o.message !== undefined && <span className="block text-small text-danger">{o.message}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
