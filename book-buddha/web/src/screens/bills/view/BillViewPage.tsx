import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import { dayDiff, useAppToday, useProjectNames } from "../../invoices/api.js";
import { useMoneyWords } from "../../invoices/view/api.js";
import { billState, finalizeBill, refreshAfterBillChange, useBill, useSupplierNames } from "../api.js";
import { BillStatusChip } from "../BillStatusChip.js";
import { BillDocument } from "./BillDocument.js";
import { BillRail } from "./BillRail.js";
import { BillTabs } from "./BillTabs.js";

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

function Skeleton(): ReactElement {
  return (
    <div className="flex flex-col gap-ds-4">
      <span role="status" className="sr-only">
        Loading bill
      </span>
      <div aria-hidden="true" className="flex flex-col gap-ds-4">
        <div className={`h-8 w-64 ${bar}`} />
        <div className="grid gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className={`h-[420px] ${bar}`} />
          <div className={`h-48 ${bar}`} />
        </div>
      </div>
    </div>
  );
}

function Notice(props: { children: ReactNode; retry?: (() => void) | undefined }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
        {props.children}
      </p>
      {props.retry !== undefined && (
        <Button type="button" variant="outline" size="sm" onClick={props.retry}>
          Try again
        </Button>
      )}
      <Link to="/bills" className="text-primary underline">
        Back to Bills
      </Link>
    </div>
  );
}

/** "Overdue by N days" / "Due today" / "Due in N days" for a bill that still owes money. */
function dueNote(dueDate: string | null, today: string | undefined): ReactElement | null {
  if (!dueDate || !today) return null;
  const left = dayDiff(today, dueDate);
  if (left < 0) return <span className="text-small text-danger">{`Overdue by ${-left} ${left === -1 ? "day" : "days"}`}</span>;
  return <span className="text-small text-text-muted">{left === 0 ? "Due today" : `Due in ${left} ${left === 1 ? "day" : "days"}`}</span>;
}

/**
 * /bills/:id. A posted, paid or cancelled bill is shown read-only; a draft shows "Not posted yet" with a Post button.
 * "Pay" and "New return" go to /bills/:id/pay and /bills/:id/return (later slices); `onPay` and `onNewReturn` can replace that.
 */
export function BillViewPage({
  onPay,
  onNewReturn,
}: {
  onPay?: (() => void) | undefined;
  onNewReturn?: (() => void) | undefined;
} = {}): ReactElement {
  const { id } = useParams();
  const navigate = useNavigate();
  const client = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const bill = useBill(id);
  const suppliers = useSupplierNames(companyId);
  const projects = useProjectNames(companyId);
  const today = useAppToday();
  const words = useMoneyWords(companyId);
  const posting = usePostingConfirm();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const data = bill.data;

  if (bill.isError) {
    const status = bill.error instanceof ApiError ? bill.error.status : 0;
    if (status === 404 || status === 400) return <Notice>This bill was not found.</Notice>;
    return <Notice retry={() => void bill.refetch()}>Could not open this bill. Try again.</Notice>;
  }
  if (data === undefined) return <Skeleton />;

  const state = billState(data);
  const owing = state === "UNPAID" || state === "PARTLY_PAID";
  const billId = encodeURIComponent(data.id);
  const print = (): void => window.print();

  const post = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const done = await posting.run((flags) => finalizeBill(data.id, flags));
      if (done !== undefined) {
        await refreshAfterBillChange(client, data.id);
        toast.success(`${data.number} posted.`);
      }
    } catch (error) {
      setProblem(error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bill-view-page flex flex-col gap-ds-4">
      {/* 11.3: every document page leads back to its list, in the same small style as Items & stock. */}
      <Link data-print="hide" to="/bills" className={`w-fit rounded-sm text-small text-text-muted hover:text-text ${FOCUS_RING}`}>
        <span aria-hidden="true">‹ </span>Bills
      </Link>
      <div data-print="hide" className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">{data.number}</h1>
        <BillStatusChip state={state} />
        {owing && data.balanceDuePaise > 0 && dueNote(data.dueDate, today)}
      </div>

      {state === "DRAFT" && (
        <div data-print="hide" className="flex flex-wrap items-center gap-ds-3 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3">
          <p className="m-0 text-body-medium">Not posted yet</p>
          <p className="m-0 text-small text-text-muted">Nothing is recorded in your books until you post this bill.</p>
          <Button type="button" className="ml-auto" disabled={busy} onClick={() => void post()}>
            {busy ? "Posting…" : "Post"}
          </Button>
        </div>
      )}
      {problem !== null && (
        <p role="alert" data-print="hide" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
          {problem}
        </p>
      )}

      <div className="grid items-start gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <BillDocument
          bill={data}
          supplierName={suppliers.get(data.supplierId)}
          projectName={data.projectId ? projects.get(data.projectId) : undefined}
          accountWords={words.account(data.moneyAccount)}
          modeWords={words.mode(data.paymentMode)}
        />
        <BillRail
          bill={data}
          onPay={onPay ?? (() => void navigate(`/bills/${billId}/pay`))}
          onNewReturn={onNewReturn ?? (() => void navigate(`/bills/${billId}/return`))}
          onPrint={print}
        />
      </div>

      <BillTabs billId={data.id} accountWords={words.account} modeWords={words.mode} />
      {posting.dialog}
    </div>
  );
}
