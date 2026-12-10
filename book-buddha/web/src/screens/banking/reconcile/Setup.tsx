import { useRef, useState, type ReactElement } from "react";
import { Link } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { Select } from "@/components/ui/select";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useAppToday } from "../../invoices/api.js";
import type { BankAccountCard } from "../accounts/api.js";
import { errorText, parseSignedRupees, startRec, undoRec, useRefreshAfterRec, type RecHeader } from "./api.js";
import { OVERDRAFT_HINT, UndoDialog } from "./Dialogs.js";
import { TH } from "./parts.js";

/** The setup page reads as a sentence, as QBO's does: pick the account, see where you start, add the two statement figures. */
export function Setup(props: {
  accounts: BankAccountCard[];
  code: string;
  onPick: (code: string) => void;
  recs: RecHeader[] | undefined;
  /** An unfinished one for this account (shown as Resume when the person chose Save for later). */
  inProgress: RecHeader | null;
  onResume: () => void;
  onStarted: () => void;
}): ReactElement {
  const { companyId } = useCurrentBusiness();
  const today = useAppToday() ?? "";
  const qc = useQueryClient();
  const refresh = useRefreshAfterRec(companyId, props.code);
  const [endDate, setEndDate] = useState("");
  const [ending, setEnding] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [undoing, setUndoing] = useState<RecHeader | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);

  const recs = props.recs ?? [];
  const lastFinished = recs.find((r) => r.status === "FINISHED") ?? null;
  const history = recs.filter((r) => r.status !== "IN_PROGRESS");
  const endingPaise = parseSignedRupees(ending);
  const chosen = props.code !== "";
  const ready = chosen && endDate !== "" && endingPaise !== null && companyId !== null;

  const start = async (): Promise<void> => {
    if (!ready || companyId === null || endingPaise === null) return;
    setBusy(true);
    setError(null);
    try {
      const detail = await startRec({ companyId, accountCode: props.code, statementEndDate: endDate, statementEndingBalancePaise: endingPaise });
      qc.setQueryData(["reconciliation", detail.header.id], detail);
      qc.setQueryData<RecHeader[]>(["reconciliations", companyId, props.code], (old) => [detail.header, ...(Array.isArray(old) ? old : [])]);
      props.onStarted();
      void refresh();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const undo = async (reason: string): Promise<void> => {
    if (undoing === null) return;
    setUndoBusy(true);
    setUndoError(null);
    try {
      await undoRec(undoing.id, reason);
      toast.success(`Reconciliation for ${formatDateShort(undoing.statementEndDate)} undone`);
      setUndoing(null);
      await refresh();
    } catch (e) {
      setUndoError(errorText(e));
    } finally {
      setUndoBusy(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h1">Reconcile</h1>
        <p className="text-body text-text-muted">Check your books against a bank statement. Nothing is posted by reconciling.</p>
      </div>

      <section aria-label="Start a reconciliation" className="flex max-w-[560px] flex-col gap-ds-6 rounded-md border border-border bg-surface p-ds-6 shadow-md">
        <div className="flex flex-col gap-1">
          <label htmlFor="rec-account" className="text-h3">Which account do you want to reconcile?</label>
          <Select id="rec-account" value={props.code} onChange={(e) => props.onPick(e.target.value)}>
            <option value="">Choose an account…</option>
            {props.accounts.map((a) => (
              <option key={a.code} value={a.code}>{a.name}</option>
            ))}
          </Select>
        </div>

        {chosen && props.inProgress !== null && (
          <div className="flex flex-col items-start gap-ds-3 rounded-md bg-warning-tint p-ds-4" data-testid="resume-card">
            <p className="text-body">
              You already have a reconciliation in progress for the statement ending {formatDateShort(props.inProgress.statementEndDate)}. Your ticks are saved.
            </p>
            <Button type="button" onClick={props.onResume}>Resume</Button>
          </div>
        )}

        {chosen && props.inProgress === null && (
          <>
            <dl className="m-0 flex flex-wrap gap-x-ds-8 gap-y-ds-3">
              <div className="flex flex-col">
                <dt className="text-small text-text-muted">Beginning balance</dt>
                <dd className="m-0 text-body-medium" data-testid="setup-beginning">
                  <MoneyText paise={lastFinished === null ? 0 : lastFinished.statementEndingBalancePaise} withSign />
                </dd>
                <dd className="m-0 text-small text-text-muted">{lastFinished === null ? "First reconciliation" : "From your last finished one"}</dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-small text-text-muted">Last reconciled</dt>
                <dd className="m-0 text-body-medium" data-testid="setup-last">{lastFinished === null ? "Never" : formatDateShort(lastFinished.statementEndDate)}</dd>
              </div>
            </dl>
            <p className="text-body">Add the following from your bank statement.</p>
            <div className="flex flex-wrap items-start gap-ds-6">
              <DateInput
                id="rec-end-date"
                label="Statement end date"
                value={endDate}
                onChange={setEndDate}
                today={today}
                required
                hint={lastFinished === null ? undefined : `After ${formatDateShort(lastFinished.statementEndDate)}.`}
              />
              <div className="flex w-[220px] min-w-0 flex-col gap-1">
                <label htmlFor="rec-ending" className="text-small text-text-muted">
                  Statement ending balance (₹) <span aria-hidden="true" className="text-danger">*</span>
                </label>
                <Input
                  id="rec-ending"
                  inputMode="decimal"
                  required
                  aria-required="true"
                  value={ending}
                  onChange={(e) => setEnding(e.target.value)}
                  aria-invalid={ending.trim() !== "" && endingPaise === null}
                  aria-describedby="rec-ending-hint"
                  className="text-right tabular-nums"
                />
                <p id="rec-ending-hint" className="text-small text-text-muted">{OVERDRAFT_HINT}</p>
                {ending.trim() !== "" && endingPaise === null && <p className="text-small text-danger">Enter rupees, like 150 or -150.50.</p>}
              </div>
            </div>
            {error !== null && <p role="alert" className="text-small text-danger">{error}</p>}
            <div>
              <Button type="button" onClick={() => void start()} disabled={!ready || busy}>
                {busy ? "Starting…" : "Start reconciling"}
              </Button>
            </div>
          </>
        )}
      </section>

      {chosen && (
        <section aria-labelledby="rec-history" className="flex flex-col gap-ds-3">
          <h2 id="rec-history" className="text-h2">History</h2>
          {history.length === 0 ? (
            <p className="text-body text-text-muted">Nothing reconciled yet. Finished reconciliations of this account will be listed here.</p>
          ) : (
            <div className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
              {/* Statement end 100 + Ending balance 140 + Status 90 + Finished on 100 + Actions 220 = 650; fits 719 (1024 window). */}
              <table className="w-full table-fixed border-collapse">
                <caption className="sr-only">Past reconciliations of this account</caption>
                <colgroup>
                  <col style={{ width: 100 }} />
                  <col style={{ width: 140 }} />
                  <col style={{ width: 90 }} />
                  <col style={{ width: 100 }} />
                  <col style={{ width: 220 }} />
                </colgroup>
                <thead className="bg-surface-sunken">
                  <tr>
                    <th scope="col" className={TH}>Statement end</th>
                    <th scope="col" className={`${TH} text-right`}>Ending balance</th>
                    <th scope="col" className={TH}>Status</th>
                    <th scope="col" className={TH}>Finished on</th>
                    <th scope="col" className={TH}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((r) => {
                    const latest = lastFinished !== null && r.id === lastFinished.id;
                    return (
                      <tr key={r.id} className="h-10 border-t border-border">
                        <td className="px-ds-3 text-body tabular-nums">{formatDateShort(r.statementEndDate)}</td>
                        <td className="px-ds-3 text-right text-body"><MoneyText paise={r.statementEndingBalancePaise} /></td>
                        <td className="px-ds-3 text-body" title={r.undoReason ?? undefined}>{r.status === "FINISHED" ? "Finished" : "Undone"}</td>
                        <td className="px-ds-3 text-body tabular-nums">{formatDateShort(r.finishedAt)}</td>
                        <td className="px-ds-3 text-right">
                          <span className="inline-flex items-center gap-ds-3">
                            {r.status === "FINISHED" && (
                              <Link
                                to={`/banking/reconciliations/${encodeURIComponent(r.id)}`}
                                aria-label={`View report for ${formatDateShort(r.statementEndDate)}`}
                                className={`rounded-sm text-small text-primary hover:underline ${FOCUS_RING}`}
                              >
                                View report
                              </Link>
                            )}
                            {latest && (
                              <Button
                                ref={undoButton}
                                type="button"
                                variant="outline"
                                size="sm"
                                aria-label={`Undo reconciliation for ${formatDateShort(r.statementEndDate)}`}
                                onClick={() => setUndoing(r)}
                              >
                                Undo
                              </Button>
                            )}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {history.length > 0 && <p className="text-small text-text-muted">Only the latest finished reconciliation can be undone.</p>}
        </section>
      )}

      {undoing !== null && (
        <UndoDialog
          rec={undoing}
          busy={undoBusy}
          error={undoError}
          onClose={() => {
            setUndoing(null);
            setUndoError(null);
            setTimeout(() => undoButton.current?.focus(), 0);
          }}
          onConfirm={(reason) => void undo(reason)}
        />
      )}
    </div>
  );
}
