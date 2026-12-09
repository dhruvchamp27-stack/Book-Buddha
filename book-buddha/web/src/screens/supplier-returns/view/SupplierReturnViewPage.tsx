import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { DocumentStatusChip } from "@/components/ui/status-chip";
import { ApiError } from "../../../lib/api.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useMoneyWords } from "../../invoices/view/api.js";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { finalizeReturn, plainError, refreshAfterReturn, useBill, usePurchaseReturn, useReturnBalance, type PurchaseReturn } from "../api.js";
import { CancelSupplierReturnDialog } from "../CancelSupplierReturnDialog.js";
import { SupplierRefundPanel } from "../SupplierRefundPanel.js";
import { SupplierReturnBand, useSupplierNames } from "../SupplierReturnBand.js";
import { SupplierReturnTabs } from "./SupplierReturnTabs.js";

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";
const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

function Skeleton(): ReactElement {
  return (
    <div className="flex flex-col gap-ds-4">
      <span role="status" className="sr-only">Loading debit note</span>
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
      <Link to="/bills" className="text-primary underline">Back to Bills</Link>
    </div>
  );
}

/**
 * /supplier-returns/:returnId. The number is shown exactly as the server returns it. A draft has a Post button;
 * a posted return has Refund and Cancel; a cancelled one is read-only.
 */
export function SupplierReturnViewPage(): ReactElement {
  const { returnId } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const ret = usePurchaseReturn(returnId);
  const data = ret.data;
  const bill = useBill(data?.billId);
  const suppliers = useSupplierNames();
  const words = useMoneyWords(companyId);
  const balance = useReturnBalance(returnId ?? "", data?.status === "FINALIZED");
  const confirm = usePostingConfirm();
  const [panel, setPanel] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [posting, setPosting] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const arrived = (location.state ?? {}) as { posted?: string; error?: string };

  if (ret.isError) {
    const status = ret.error instanceof ApiError ? ret.error.status : 0;
    if (status === 404 || status === 400) return <Notice>This debit note was not found.</Notice>;
    return <Notice retry={() => void ret.refetch()}>Could not open this debit note. Try again.</Notice>;
  }
  if (data === undefined) return <Skeleton />;

  const post = async (): Promise<void> => {
    if (posting) return;
    setPosting(true);
    setProblem(undefined);
    try {
      const done = await confirm.run((flags) => finalizeReturn(data.id, flags));
      if (done !== undefined) await refreshAfterReturn(queryClient);
    } catch (error) {
      setProblem(plainError(error));
    } finally {
      setPosting(false);
    }
  };

  const draft = data.status === "DRAFT";
  const cancelled = data.status === "CANCELLED";
  const left = balance.data?.outstandingPaise;
  const chip = <DocumentStatusChip status={draft ? "DRAFT" : cancelled ? "CANCELLED" : "ISSUED"} />;
  const notice = problem ?? arrived.error;
  const message = arrived.posted !== undefined ? `${arrived.posted} posted.` : undefined;
  const supplier = bill.data === undefined ? undefined : suppliers.get(bill.data.supplierId);

  return (
    <div className="flex flex-col gap-ds-4">
      <SupplierReturnBand number={data.number} chip={chip} note={draft ? "Not posted yet" : undefined} />
      {message !== undefined && notice === undefined && (
        <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-2 text-body">{message}</p>
      )}
      {notice !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{notice}</p>
      )}

      <div className="grid items-start gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <Document ret={data} billNumber={bill.data?.number} supplierName={supplier} />
        <aside aria-label="Debit note actions" data-print="hide" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4 lg:sticky lg:top-ds-4">
          <div className="flex flex-col rounded-md bg-surface-sunken p-ds-3">
            <span className="text-caption text-text-muted">Goods returned (before GST)</span>
            <span className="text-body-strong"><MoneyText paise={data.valuePaise} withSign /></span>
          </div>
          {data.status === "FINALIZED" && (
            <div className="flex flex-col rounded-md bg-surface-sunken p-ds-3" aria-label="Credit left">
              <span className="text-caption text-text-muted">Credit left</span>
              <span className="text-h1">{left === undefined ? "—" : <>₹ <MoneyText paise={left} /></>}</span>
              {balance.data !== undefined && left !== undefined && left <= 0 && (
                <span className="text-small text-text-muted">
                  Nothing to get back: this return reduced what you owed, or it has been refunded.
                </span>
              )}
            </div>
          )}
          {cancelled && <p className="m-0 text-small text-text-muted">Cancelled. A reversal was posted.</p>}
          {draft && (
            <Button type="button" disabled={posting} onClick={() => void post()}>
              {posting ? "Posting…" : "Post debit note"}
            </Button>
          )}
          {data.status === "FINALIZED" && (
            <>
              <Button type="button" disabled={left === undefined || left <= 0} onClick={() => setPanel(true)}>
                Refund
              </Button>
              <Button type="button" variant="outline" onClick={() => setCancelling(true)}>
                Cancel debit note…
              </Button>
            </>
          )}
          <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
          {panel && left !== undefined && (
            <SupplierRefundPanel source={{ returnId: data.id, label: data.number, leftPaise: left }} open onOpenChange={(o) => !o && setPanel(false)} />
          )}
          <CancelSupplierReturnDialog returnId={data.id} number={data.number} open={cancelling} onOpenChange={setCancelling} />
        </aside>
      </div>

      {data.status !== "DRAFT" && <SupplierReturnTabs returnId={data.id} billId={data.billId} accountWords={words.account} modeWords={words.mode} />}
      {confirm.dialog}
    </div>
  );
}

function Document(props: { ret: PurchaseReturn; billNumber: string | undefined; supplierName: string | undefined }): ReactElement {
  const { ret } = props;
  return (
    <article aria-label={`Debit note ${ret.number}`} className="flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
      <dl className="m-0 flex flex-wrap gap-ds-6">
        <Fact label="Against">
          <Link to={`/bills/${ret.billId}`} className="text-primary underline">{props.billNumber ?? "Open bill"}</Link>
        </Fact>
        <Fact label="Supplier">{props.supplierName ?? "—"}</Fact>
        <Fact label="Return date">{formatDateShort(ret.returnDate) || "—"}</Fact>
        <Fact label="Reason">{ret.reason}</Fact>
      </dl>
      <table className="w-full border-collapse">
        <caption className="sr-only">Lines on {ret.number}</caption>
        <thead>
          <tr>
            <th scope="col" className={`${TH} w-8`}>#</th>
            <th scope="col" className={TH}>Description</th>
            <th scope="col" className={`${TH} text-right`}>Qty</th>
            <th scope="col" className={`${TH} text-right`}>Rate</th>
          </tr>
        </thead>
        <tbody>
          {ret.lines.map((l, i) => (
            <tr key={`${l.itemId ?? "x"}-${i}`}>
              <td className={`${TD} text-text-muted`}>{i + 1}</td>
              <td className={TD}>{l.description}</td>
              <td className={`${TD} text-right tabular-nums`}>{l.quantity}</td>
              <td className={`${TD} text-right`}><MoneyText paise={l.unitPricePaise} /></td>
            </tr>
          ))}
        </tbody>
      </table>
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
