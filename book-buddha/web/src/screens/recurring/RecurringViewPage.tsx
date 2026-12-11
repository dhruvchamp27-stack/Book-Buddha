import { useMemo, useState, type ReactElement } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { MoneyText } from "@/components/ui/money-text";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { ApiError } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { useAppToday } from "../invoices/api.js";
import { useCustomers, useProjects, useTotalsPreview } from "../invoices/editor/editor-api.js";
import { bpToPercent, TAX_TYPE_LABELS } from "../invoices/editor/form-state.js";
import { TotalsPanel } from "../invoices/editor/TotalsPanel.js";
import {
  everyLabel, nextRunDates, previewBodyOf, scheduleSentence, statusOf, useRecurringOne, useTemplateActions,
} from "./api.js";
import { ConfirmDialog, messageOf, TemplateStatusChip } from "./RecurringListPage.js";

const TH = "px-ds-3 py-ds-2 text-left text-small font-medium text-text-muted";
const TD = "h-9 px-ds-3 align-middle text-body";

/** /recurring/:id: what the template makes, and the few things the server lets you change. */
export function RecurringViewPage(): ReactElement {
  const { id } = useParams();
  const navigate = useNavigate();
  const { companyId, businessId } = useCurrentBusiness();
  const today = useAppToday();
  const one = useRecurringOne(id);
  const t = one.data;
  const customers = useCustomers(companyId).data ?? [];
  const projects = useProjects(companyId).data ?? [];
  const actions = useTemplateActions(businessId);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirming, setConfirming] = useState(false);
  const [dateEdit, setDateEdit] = useState<string | null>(null);

  const body = useMemo(() => (t === undefined ? null : previewBodyOf(t)), [t]);
  const preview = useTotalsPreview(body);
  const previewError = preview.error instanceof ApiError ? preview.error : null;

  if (one.isError) {
    const notFound = one.error instanceof ApiError && (one.error.status === 404 || one.error.status === 400);
    return (
      <div className="flex flex-col gap-ds-3">
        <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
          {notFound ? "This template was not found." : "Could not open this template. Try again."}
        </p>
        <Link to="/recurring" className="text-primary underline">Back to recurring invoices</Link>
      </div>
    );
  }
  if (t === undefined) return <p role="status" className="text-body text-text-muted">Loading…</p>;

  const status = statusOf(t);
  const customer = customers.find((c) => c.id === t.customerId)?.name ?? "Customer";
  const project = t.projectId === undefined ? undefined : projects.find((f) => f.id === t.projectId)?.name;
  const taxLabel = TAX_TYPE_LABELS.find(([k]) => k === t.taxType)?.[1] ?? t.taxType;
  const busy = actions.patch.isPending || actions.stop.isPending;
  const upcoming = t.active ? nextRunDates(t.nextRunDate, t.frequency, t.intervalCount, t.startDate, t.endDate) : [];
  const amounts = preview.data?.lines?.map((l) => l.amountPaise) ?? [];

  function saveDate(): void {
    if (dateEdit === null || dateEdit === "" || id === undefined) return;
    setError(undefined);
    actions.patch.mutate({ id, nextRunDate: dateEdit }, {
      onSuccess: () => setDateEdit(null),
      onError: (e) => setError(messageOf(e)),
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <header className="flex flex-wrap items-center justify-between gap-ds-3">
        <div className="flex flex-col gap-0.5">
          <Link to="/recurring" className="text-small text-primary underline">Recurring invoices</Link>
          <h1 className="text-h1">{customer}</h1>
        </div>
        <div className="flex items-center gap-ds-2">
          <TemplateStatusChip status={status} />
          {status !== "ENDED" && (
            <Button variant="outline" disabled={busy} onClick={() => {
              setError(undefined);
              actions.patch.mutate({ id: t.id, active: !t.active }, { onError: (e) => setError(messageOf(e)) });
            }}>
              {t.active ? "Pause" : "Resume"}
            </Button>
          )}
          {t.active && <Button variant="outline" disabled={busy} onClick={() => setConfirming(true)}>Stop</Button>}
        </div>
      </header>
      <p className="text-body text-text-muted">Invoices made this way are drafts. You issue them. To change the customer or lines, stop this template and make a new one.</p>
      {error !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{error}</p>}

      <section aria-label="Schedule" className="flex flex-col gap-ds-2 rounded-md border border-border p-ds-4">
        <h2 className="text-h2">Schedule</h2>
        <p className="text-body">{scheduleSentence(t.frequency, t.intervalCount, t.startDate, t.endDate)}</p>
        <p className="text-body">
          Every {everyLabel(t.frequency, t.intervalCount)}. Next run: {formatDateShort(t.nextRunDate)}.
          {upcoming.length > 1 && ` After that: ${upcoming.slice(1).map(formatDateShort).join(", ")}.`}
        </p>
        {dateEdit === null ? (
          <div><Button variant="outline" size="sm" disabled={busy} onClick={() => setDateEdit(t.nextRunDate)}>Change next run date</Button></div>
        ) : (
          <div className="flex flex-wrap items-end gap-ds-3">
            <DateInput id="rec-next" label="Next run date" required value={dateEdit} today={today ?? t.nextRunDate} min={t.startDate} onChange={setDateEdit} />
            <Button disabled={busy || dateEdit === ""} onClick={saveDate}>{actions.patch.isPending ? "Saving…" : "Save date"}</Button>
            <Button variant="ghost" disabled={busy} onClick={() => { setDateEdit(null); setError(undefined); }}>Cancel</Button>
          </div>
        )}
      </section>

      <section aria-label="What each invoice contains" className="flex flex-col gap-ds-3">
        <h2 className="text-h2">Each invoice</h2>
        <dl className="m-0 flex flex-wrap gap-x-ds-6 gap-y-ds-2 text-body">
          <div><dt className="text-small text-text-muted">Customer</dt><dd className="m-0">{customer}</dd></div>
          {project !== undefined && <div><dt className="text-small text-text-muted">Project</dt><dd className="m-0">{project}</dd></div>}
          <div><dt className="text-small text-text-muted">GST</dt><dd className="m-0">{taxLabel}{t.taxType !== "NONE" ? ` ${bpToPercent(t.taxRateBasisPoints)}%` : ""}</dd></div>
          <div><dt className="text-small text-text-muted">Payment</dt><dd className="m-0">{t.paymentAccount === "CASH" ? "Paid now (cash)" : "On credit"}</dd></div>
          {t.paymentTerms !== undefined && <div><dt className="text-small text-text-muted">Terms</dt><dd className="m-0">{t.paymentTerms}</dd></div>}
        </dl>
        <div className="grid items-start gap-ds-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <table className="w-full border-collapse">
            <caption className="sr-only">Lines on each invoice</caption>
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className={TH}>Description</th>
                <th scope="col" className={`${TH} text-right`}>Qty</th>
                <th scope="col" className={`${TH} text-right`}>Rate</th>
                <th scope="col" className={`${TH} text-right`}>GST %</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody>
              {t.lines.map((l, i) => (
                <tr key={i} className="border-b border-border">
                  <td className={TD}>{l.description}</td>
                  <td className={`${TD} text-right tabular-nums`}>{l.quantity}</td>
                  <td className={`${TD} text-right`}><MoneyText paise={l.unitPricePaise} /></td>
                  <td className={`${TD} text-right tabular-nums`}>{l.taxRateBasisPoints === undefined ? "" : bpToPercent(l.taxRateBasisPoints)}</td>
                  <td className={`${TD} text-right`}>{amounts[i] === undefined ? <span aria-label="Not worked out yet">—</span> : <MoneyText paise={amounts[i]} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <TotalsPanel
            totals={preview.data} loading={preview.isFetching}
            state={previewError?.status === 404 ? "unavailable" : previewError !== null ? "error" : "ok"}
            message={previewError?.message}
          />
        </div>
        {t.notes !== undefined && <p className="text-body"><span className="text-small text-text-muted">Notes: </span>{t.notes}</p>}
      </section>

      <ConfirmDialog
        open={confirming}
        title="Stop this template?"
        body="Stop this template? No more invoices will be made from it. You can start it again later with Resume."
        confirmLabel="Stop template"
        busy={actions.stop.isPending}
        onConfirm={() => {
          setError(undefined);
          actions.stop.mutate(t.id, { onError: (e) => setError(messageOf(e)), onSettled: () => setConfirming(false) });
        }}
        onCancel={() => setConfirming(false)}
      />
      <div><Button variant="ghost" onClick={() => void navigate("/recurring")}>Back to the list</Button></div>
    </div>
  );
}
