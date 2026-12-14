import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { DocumentStatusChip } from "@/components/ui/status-chip";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { ApiError } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { useCustomerNames } from "../invoices/api.js";
import { RefundPanel } from "../credits/RefundPanel.js";
import { UseCreditPanel } from "../credits/UseCreditPanel.js";
import { useInvoiceDetail, useMoneyWords } from "../invoices/view/api.js";
import { settlementLabel } from "../invoices/view/settlement-label.js";
import { finalizeNote, refreshAfterPosting, useCreditBalance, useCreditNote, type CreditNoteDetail } from "./api.js";
import { CancelCreditNoteDialog } from "./CancelCreditNoteDialog.js";
import { CreditNoteBand, plainError } from "./CreditNoteEditorPage.js";
import { CreditNoteTabs } from "./CreditNoteTabs.js";
import { NoteTotalsPanel } from "./NoteTotalsPanel.js";

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

function Skeleton(): ReactElement {
  return (
    <div className="flex flex-col gap-ds-4">
      <span role="status" className="sr-only">Loading credit note</span>
      <div aria-hidden="true" className="flex flex-col gap-ds-4">
        <div className={`h-12 w-full ${bar}`} />
        <div className="grid gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className={`h-[320px] ${bar}`} />
          <div className={`h-40 ${bar}`} />
        </div>
      </div>
    </div>
  );
}

function Notice(props: { children: ReactNode; retry?: (() => void) | undefined }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">{props.children}</p>
      {props.retry !== undefined && <Button type="button" variant="outline" size="sm" onClick={props.retry}>Try again</Button>}
      <Link to="/credit-notes" className="text-primary underline">Back to Credit notes</Link>
    </div>
  );
}

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

/**
 * /credit-notes/:id. `onRefund` and `onUseCredit` can override the Refund and Use-on-an-invoice buttons;
 * by default each opens its panel. A draft is shown with an Issue button; an issued or cancelled note is read-only.
 */
export function CreditNoteViewPage({
  onRefund,
  onUseCredit,
}: {
  onRefund?: (() => void) | undefined;
  onUseCredit?: (() => void) | undefined;
} = {}): ReactElement {
  const { id } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const note = useCreditNote(id);
  const data = note.data;
  const invoice = useInvoiceDetail(data?.invoiceId);
  const customers = useCustomerNames(companyId);
  const words = useMoneyWords(companyId);
  const balance = useCreditBalance(id ?? "", data?.status === "FINALIZED");
  const confirm = usePostingConfirm();
  const [panel, setPanel] = useState<"refund" | "use" | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [issuing, setIssuing] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const arrived = (location.state ?? {}) as { saved?: string; issued?: string; error?: string };

  if (note.isError) {
    const status = note.error instanceof ApiError ? note.error.status : 0;
    if (status === 404 || status === 400) return <Notice>This credit note was not found.</Notice>;
    return <Notice retry={() => void note.refetch()}>Could not open this credit note. Try again.</Notice>;
  }
  if (data === undefined) return <Skeleton />;

  const issue = async (): Promise<void> => {
    if (issuing) return;
    setIssuing(true);
    setProblem(undefined);
    try {
      const done = await confirm.run((flags) => finalizeNote(data.id, flags));
      if (done !== undefined) await refreshAfterPosting(queryClient, data.invoiceId, data.id);
    } catch (error) {
      setProblem(plainError(error));
    } finally {
      setIssuing(false);
    }
  };

  const draft = data.status === "DRAFT";
  const cancelled = data.status === "CANCELLED";
  const chip = <DocumentStatusChip status={draft ? "DRAFT" : cancelled ? "CANCELLED" : "ISSUED"} />;
  const notice = problem ?? arrived.error;
  const message = arrived.issued !== undefined ? `${arrived.issued} issued.` : arrived.saved !== undefined ? `Draft saved as ${arrived.saved}. It has not been issued.` : undefined;
  const print = (): void => window.print();

  return (
    <div className="flex flex-col gap-ds-4">
      <CreditNoteBand number={data.number} chip={chip} note={draft ? "Not posted yet" : undefined} />
      {message !== undefined && notice === undefined && (
        <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-2 text-body">{message}</p>
      )}
      {notice !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{notice}</p>
      )}

      <div className="grid items-start gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Document note={data} invoiceNumber={invoice.data?.number} customerName={invoice.data ? customers.get(invoice.data.customerId) : undefined} />
        <aside aria-label="Credit note actions" data-print="hide" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4 lg:sticky lg:top-ds-4">
          {data.status === "FINALIZED" && (
            <div className="flex flex-col rounded-md bg-lotus-tint p-ds-3" aria-label="Credit left">
              <span className="text-caption text-text-muted">Credit left</span>
              <span className="text-h1 text-lotus-strong">
                {balance.data === undefined ? "—" : <>₹ <MoneyText paise={balance.data.outstandingPaise} /></>}
              </span>
            </div>
          )}
          {cancelled && <p className="m-0 text-small text-text-muted">Cancelled — a reversal was posted.</p>}
          {draft && (
            <Button type="button" disabled={issuing} onClick={() => void issue()}>
              {issuing ? "Issuing…" : "Issue credit note"}
            </Button>
          )}
          {data.status === "FINALIZED" && (
            <>
              <Button type="button" disabled={balance.data !== undefined && balance.data.outstandingPaise <= 0} onClick={() => (onRefund ? onRefund() : setPanel("refund"))}>
                Refund
              </Button>
              <Button type="button" variant="outline" disabled={balance.data !== undefined && balance.data.outstandingPaise <= 0} onClick={() => (onUseCredit ? onUseCredit() : setPanel("use"))}>
                Use on an invoice
              </Button>
              <Button type="button" variant="outline" onClick={() => setCancelling(true)}>
                Cancel credit note…
              </Button>
            </>
          )}
          <Button type="button" variant="outline" onClick={print}>Print</Button>
          {panel === "refund" && balance.data !== undefined && (
            <RefundPanel source={{ kind: "CREDIT_NOTE", id: data.id, label: data.number, leftPaise: balance.data.outstandingPaise, customerId: invoice.data?.customerId }} open onOpenChange={(o) => !o && setPanel(null)} />
          )}
          {panel === "use" && balance.data !== undefined && (
            <UseCreditPanel source={{ kind: "CREDIT_NOTE", id: data.id, label: data.number, leftPaise: balance.data.outstandingPaise, customerId: invoice.data?.customerId }} open onOpenChange={(o) => !o && setPanel(null)} />
          )}
          <CancelCreditNoteDialog id={data.id} invoiceId={data.invoiceId} number={data.number} open={cancelling} onOpenChange={setCancelling} />
        </aside>
      </div>

      {data.status !== "DRAFT" && <CreditNoteTabs noteId={data.id} accountWords={words.account} modeWords={words.mode} />}
      {confirm.dialog}
    </div>
  );
}

function Document(props: { note: CreditNoteDetail; invoiceNumber: string | undefined; customerName: string | undefined }): ReactElement {
  const { note } = props;
  const t = note.totals;
  return (
    <article aria-label={`Credit note ${note.number}`} className="flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
      <dl className="m-0 flex flex-wrap gap-ds-6">
        <Fact label="Against">
          <Link to={`/invoices/${note.invoiceId}`} className="text-primary underline">{props.invoiceNumber ?? "Open invoice"}</Link>
        </Fact>
        <Fact label="Customer">{props.customerName ?? "—"}</Fact>
        <Fact label="Note date">{formatDateShort(note.noteDate) || "—"}</Fact>
        <Fact label="Reason">{note.reason}</Fact>
      </dl>
      <table className="w-full border-collapse">
        <caption className="sr-only">Lines on {note.number}</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TH} w-8`}>#</th>
            <th scope="col" className={TH}>Description</th>
            <th scope="col" className={`${TH} text-right`}>Qty</th>
            <th scope="col" className={`${TH} text-right`}>Rate</th>
            <th scope="col" className={`${TH} text-right`}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {note.lines.map((l, i) => {
            const amount = t?.lines?.[i]?.amountPaise;
            return (
              <tr key={`${l.invoiceLineId ?? "x"}-${i}`}>
                <td className={`${TD} text-text-muted`}>{i + 1}</td>
                <td className={TD}>{l.description}</td>
                <td className={`${TD} text-right tabular-nums`}>{l.quantity}</td>
                <td className={`${TD} text-right`}><MoneyText paise={l.unitPricePaise} /></td>
                <td className={`${TD} text-right`}>{amount === undefined ? "—" : <MoneyText paise={amount} />}</td>
              </tr>
            );
          })}
          {(note.subscriptionSettlements ?? []).map((s, i) => (
            <tr key={`s${s.invoiceLineId}-${i}`}>
              <td colSpan={4} className={TD}>{settlementLabel(s)}</td>
              <td className={`${TD} text-right`}><MoneyText paise={s.amountPaise} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex justify-end">
        <NoteTotalsPanel totals={t} />
      </div>
    </article>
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
