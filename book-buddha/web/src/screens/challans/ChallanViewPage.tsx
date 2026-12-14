import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { ApiError } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { finalizeChallan, plainError, refreshChallans, useChallan } from "./api.js";
import { CancelChallanDialog } from "./CancelChallanDialog.js";
import { ChallanStatusChip } from "./ChallanStatusChip.js";
import "./challan-print.css";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";
const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

function Notice(props: { children: ReactNode; retry?: (() => void) | undefined }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">{props.children}</p>
      {props.retry !== undefined && <Button type="button" variant="outline" size="sm" onClick={props.retry}>Try again</Button>}
      <Link to="/challans" className="text-primary underline">Back to Challans</Link>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="flex flex-col">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="m-0 text-body">{children}</dd>
    </div>
  );
}

/** /challans/:id. Read-only; a draft can be edited or finalised, a finalised challan printed or cancelled. Copies only: no rupee figure is shown or printed. */
export function ChallanViewPage(): ReactElement {
  const { id } = useParams();
  const location = useLocation();
  const client = useQueryClient();
  const challan = useChallan(id);
  const confirm = usePostingConfirm();
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const arrived = (location.state ?? {}) as { saved?: string; finalised?: string; error?: string };
  const data = challan.data;

  if (challan.isError) {
    const status = challan.error instanceof ApiError ? challan.error.status : 0;
    if (status === 404 || status === 400) return <Notice>This challan was not found.</Notice>;
    return <Notice retry={() => void challan.refetch()}>Could not open this challan. Try again.</Notice>;
  }
  if (data === undefined) {
    return (
      <div className="flex flex-col gap-ds-4">
        <span role="status" className="sr-only">Loading challan</span>
        <div aria-hidden="true" className={`h-8 w-64 ${bar}`} />
        <div aria-hidden="true" className={`h-[240px] ${bar}`} />
      </div>
    );
  }

  const finalise = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    try {
      const done = await confirm.run((flags) => finalizeChallan(data.id, flags));
      if (done !== undefined) await refreshChallans(client, data.invoiceId, data.id);
    } catch (error) {
      setProblem(plainError(error));
    } finally {
      setBusy(false);
    }
  };

  const draft = data.status === "DRAFT";
  const message = arrived.finalised !== undefined ? `${arrived.finalised} finalised.` : arrived.saved !== undefined ? `Draft saved as ${arrived.saved}. It has not been finalised.` : undefined;

  return (
    <div className="challan-view-page flex flex-col gap-ds-4">
      <Link data-print="hide" to="/challans" className={`w-fit rounded-sm text-small text-text-muted hover:text-text ${FOCUS_RING}`}>
        <span aria-hidden="true">‹ </span>Challans
      </Link>
      <div data-print="hide" className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">{data.number}</h1>
        <ChallanStatusChip status={data.status} />
      </div>
      {message !== undefined && problem === undefined && arrived.error === undefined && (
        <p data-print="hide" role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-2 text-body">{message}</p>
      )}
      {(problem ?? arrived.error) !== undefined && (
        <p data-print="hide" role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{problem ?? arrived.error}</p>
      )}

      <div className="grid items-start gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article aria-label={`Challan ${data.number}`} className="challan-print-doc flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
          <header className="flex flex-wrap items-start justify-between gap-ds-4">
            <div className="flex flex-col">
              <span className="text-caption text-text-muted">Delivery challan</span>
              <span className="text-h2">{data.number}</span>
            </div>
            <dl className="m-0 flex flex-wrap gap-ds-6">
              <Fact label="Date">{formatDateShort(data.challanDate) || "—"}</Fact>
              <Fact label="Status">{data.status === "FINALIZED" ? "Finalised" : data.status === "CANCELLED" ? "Cancelled" : "Draft"}</Fact>
            </dl>
          </header>
          <dl className="m-0 flex flex-wrap gap-ds-6">
            <Fact label="Customer">{data.customerName ?? "—"}</Fact>
            <Fact label="Invoice">
              <Link to={`/invoices/${data.invoiceId}`} className="text-primary underline">{data.invoiceNumber ?? "Open invoice"}</Link>
            </Fact>
          </dl>
          <table className="w-full border-collapse">
            <caption className="sr-only">Magazines delivered</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Magazine</th>
                <th scope="col" className={`${TH} text-right`}>Copies</th>
              </tr>
            </thead>
            <tbody>
              {data.lines.map((l) => (
                <tr key={l.id}>
                  <td className={TD}>{l.itemName}</td>
                  <td className={`${TD} text-right`}>{l.copies}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.notes !== null && data.notes !== "" && <p className="m-0 text-body">{data.notes}</p>}
          {data.status === "CANCELLED" && data.cancelReason !== null && <p className="m-0 text-body text-text-muted">Cancelled: {data.cancelReason}</p>}
        </article>

        <aside aria-label="Challan actions" data-print="hide" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4 lg:sticky lg:top-ds-4">
          {draft && (
            <>
              <Button type="button" disabled={busy} onClick={() => void finalise()}>{busy ? "Finalising…" : "Finalise"}</Button>
              <Button asChild variant="outline"><Link to={`/challans/${data.id}/edit`}>Edit</Link></Button>
            </>
          )}
          <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
          {data.status === "FINALIZED" && (
            <Button type="button" variant="outline" onClick={() => setCancelling(true)}>Cancel challan…</Button>
          )}
          {data.status === "CANCELLED" && <p className="m-0 text-small text-text-muted">Cancelled — a reversal was posted.</p>}
        </aside>
      </div>

      {cancelling && (
        <CancelChallanDialog
          id={data.id}
          invoiceId={data.invoiceId}
          number={data.number}
          open
          onOpenChange={(open) => {
            if (!open) setCancelling(false);
          }}
        />
      )}
      {confirm.dialog}
    </div>
  );
}
