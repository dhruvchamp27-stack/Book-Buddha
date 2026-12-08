import { useState, type ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { ApiError } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { useAppToday } from "../invoices/api.js";
import { useCustomers } from "../invoices/editor/editor-api.js";
import {
  everyLabel, statusOf, useRecurringList, useTemplateActions,
  type GenerateResult, type RecurringTemplate, type TemplateStatus,
} from "./api.js";

const TH = "px-ds-3 py-ds-2 text-left text-small font-medium text-text-muted";
const TD = "h-9 px-ds-3 align-middle text-body";

const CHIP: Record<TemplateStatus, { word: string; tone: string }> = {
  ACTIVE: { word: "Active", tone: "bg-success-tint text-success" },
  PAUSED: { word: "Paused", tone: "bg-warning-tint text-warning" },
  ENDED: { word: "Ended", tone: "bg-neutral-tint text-neutral" },
};

export function TemplateStatusChip({ status }: { status: TemplateStatus }): ReactElement {
  const c = CHIP[status];
  return (
    <span data-slot="status-chip" className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${c.tone}`}>
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      {c.word}
    </span>
  );
}

export function messageOf(e: unknown): string {
  if (e instanceof ApiError) return e.status >= 500 ? "Something went wrong. Try again." : e.message;
  return "Something went wrong. Try again.";
}

/** A plain yes/no dialog. */
export function ConfirmDialog(props: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o && !props.busy) props.onCancel(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>{props.body}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" disabled={props.busy} onClick={props.onCancel}>Cancel</Button>
          <Button disabled={props.busy} onClick={props.onConfirm}>{props.busy ? "Working…" : props.confirmLabel}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ResultPanel(props: { result: GenerateResult; customerName: (id: string) => string; templates: readonly RecurringTemplate[]; onClose: () => void }): ReactElement {
  const { result } = props;
  const nameOfTemplate = (id: string): string => {
    const t = props.templates.find((x) => x.id === id);
    return t === undefined ? "A template" : props.customerName(t.customerId);
  };
  return (
    <section aria-label="Run result" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface-sunken p-ds-4">
      <div className="flex items-center justify-between gap-ds-3">
        <h2 className="text-h2">Run on {formatDateShort(result.asOfDate)}</h2>
        <Button variant="ghost" size="sm" onClick={props.onClose}>Close</Button>
      </div>
      {result.invoices.length === 0 && result.failures.length === 0 && (
        <p role="status" className="text-body">Nothing was due, so no invoices were made.</p>
      )}
      {result.invoices.length > 0 && (
        <div className="flex flex-col gap-1">
          <p role="status" className="text-body">
            {result.invoices.length === 1 ? "1 draft invoice was made." : `${result.invoices.length} draft invoices were made.`} Open each one to check it and issue it.
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {result.invoices.map((inv) => (
              <li key={inv.id} className="text-body">
                <Link to={`/invoices/${inv.id}/edit`} className="text-primary underline">{inv.number ?? "Draft invoice"}</Link>
                {" for "}{props.customerName(inv.customerId)}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.failures.length > 0 && (
        <div className="flex flex-col gap-1">
          <p role="alert" className="text-body text-danger">
            {result.failures.length === 1 ? "1 template could not make its invoice." : `${result.failures.length} templates could not make their invoices.`} They were left as they were. You can run again after fixing the reason.
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {result.failures.map((f) => (
              <li key={f.templateId} className="text-body">
                <Link to={`/recurring/${f.templateId}`} className="text-primary underline">{nameOfTemplate(f.templateId)}</Link>
                {": "}{f.error}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** /recurring */
export function RecurringListPage(): ReactElement {
  const navigate = useNavigate();
  const { companyId, businessId } = useCurrentBusiness();
  const today = useAppToday();
  const list = useRecurringList(businessId);
  const customers = useCustomers(companyId).data ?? [];
  const actions = useTemplateActions(businessId);
  const [stopping, setStopping] = useState<RecurringTemplate | null>(null);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<GenerateResult | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);

  const customerName = (id: string): string => customers.find((c) => c.id === id)?.name ?? "Customer";
  const rows = list.data ?? [];
  const busy = actions.patch.isPending || actions.stop.isPending || actions.generate.isPending;

  function toggle(t: RecurringTemplate): void {
    setError(undefined);
    actions.patch.mutate({ id: t.id, active: !t.active }, { onError: (e) => setError(messageOf(e)) });
  }
  function confirmStop(): void {
    if (stopping === null) return;
    setError(undefined);
    actions.stop.mutate(stopping.id, {
      onError: (e) => setError(messageOf(e)),
      onSettled: () => setStopping(null),
    });
  }
  function runNow(): void {
    setError(undefined);
    actions.generate.mutate(today, {
      onSuccess: (r) => setResult(r),
      onError: (e) => setError(messageOf(e)),
      onSettled: () => setRunning(false),
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <header className="flex flex-wrap items-center justify-between gap-ds-3">
        <h1 className="text-h1">Recurring invoices</h1>
        <div className="flex items-center gap-ds-2">
          <Button variant="outline" disabled={busy || today === undefined} onClick={() => setRunning(true)}>Run due now</Button>
          <Button onClick={() => void navigate("/recurring/new")}>New template</Button>
        </div>
      </header>
      <p className="text-body text-text-muted">Invoices made this way are drafts. You issue them.</p>

      {error !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{error}</p>}
      {result !== null && <ResultPanel result={result} customerName={customerName} templates={rows} onClose={() => setResult(null)} />}

      {list.isPending && <p role="status" className="text-body text-text-muted">Loading…</p>}
      {list.isError && <p role="alert" className="text-body text-danger">Could not load the templates. Try again.</p>}
      {list.isSuccess && rows.length === 0 && (
        <div className="flex flex-col gap-ds-2 rounded-md border border-border bg-surface-sunken p-ds-6">
          <h2 className="text-h2">No templates yet</h2>
          <p className="text-body">A template is an invoice you send again and again, such as a monthly fee. Set it up once, say how often, and Book Buddha makes a draft invoice each time it is due.</p>
        </div>
      )}
      {rows.length > 0 && (
        <table className="w-full border-collapse">
          <caption className="sr-only">Recurring invoice templates</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={TH}>Customer</th>
              <th scope="col" className={TH}>Every</th>
              <th scope="col" className={TH}>Next run</th>
              <th scope="col" className={TH}>Ends</th>
              <th scope="col" className={TH}>Status</th>
              <th scope="col" className={`${TH} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const status = statusOf(t);
              const name = customerName(t.customerId);
              return (
                <tr key={t.id} className="border-b border-border">
                  <td className={TD}><Link to={`/recurring/${t.id}`} className="text-primary underline">{name}</Link></td>
                  <td className={TD}>{everyLabel(t.frequency, t.intervalCount)}</td>
                  <td className={TD}>{formatDateShort(t.nextRunDate)}</td>
                  <td className={TD}>{t.endDate === undefined ? "No end" : formatDateShort(t.endDate)}</td>
                  <td className={TD}><TemplateStatusChip status={status} /></td>
                  <td className={`${TD} text-right`}>
                    <div className="flex justify-end gap-ds-2">
                      {status !== "ENDED" && (
                        <Button variant="ghost" size="sm" disabled={busy} aria-label={`${t.active ? "Pause" : "Resume"} ${name}`} onClick={() => toggle(t)}>
                          {t.active ? "Pause" : "Resume"}
                        </Button>
                      )}
                      {t.active && (
                        <Button variant="ghost" size="sm" disabled={busy} aria-label={`Stop ${name}`} onClick={() => setStopping(t)}>Stop</Button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      <ConfirmDialog
        open={stopping !== null}
        title="Stop this template?"
        body="Stop this template? No more invoices will be made from it. You can start it again later with Resume."
        confirmLabel="Stop template"
        busy={actions.stop.isPending}
        onConfirm={confirmStop}
        onCancel={() => setStopping(null)}
      />
      <ConfirmDialog
        open={running}
        title="Make the invoices that are due?"
        body={`Today is ${formatDateShort(today)}. A draft invoice is made for every template due on or before today. Drafts are not issued.`}
        confirmLabel="Run now"
        busy={actions.generate.isPending}
        onConfirm={runNow}
        onCancel={() => setRunning(false)}
      />
    </div>
  );
}
