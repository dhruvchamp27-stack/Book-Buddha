import { useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { billBalance, billState, type PurchaseBill } from "../api.js";
import { BillStatusChip } from "../BillStatusChip.js";
import { CancelBillDialog } from "./CancelBillDialog.js";

/** The right-hand column: status, total, paid, balance due and the actions that fit this bill's state. */
export function BillRail({
  bill,
  onPay,
  onNewReturn,
  onPrint,
}: {
  bill: PurchaseBill;
  onPay: () => void;
  onNewReturn: () => void;
  onPrint: () => void;
}): ReactElement {
  const [cancelling, setCancelling] = useState(false);
  const state = billState(bill);
  const posted = bill.status === "FINALIZED";
  const canPay = posted && billBalance(bill) > 0;

  return (
    <aside aria-label="Bill actions" data-print="hide" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4 lg:sticky lg:top-ds-4">
      <div className="flex">
        <BillStatusChip state={state} />
      </div>
      <dl className="m-0 flex flex-col gap-ds-2">
        <div className="flex items-baseline justify-between">
          <dt className="text-caption text-text-muted">Total</dt>
          <dd className="m-0 text-body">
            <MoneyText paise={bill.totalPaise} />
          </dd>
        </div>
        <div className="flex items-baseline justify-between">
          <dt className="text-caption text-text-muted">Paid</dt>
          <dd className="m-0 text-body">
            <MoneyText paise={bill.paidPaise} />
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-caption text-text-muted">Balance due</dt>
          <dd className="m-0 text-h1">
            <MoneyText paise={posted ? billBalance(bill) : 0} withSign />
          </dd>
        </div>
      </dl>
      {state === "CANCELLED" && <p className="m-0 text-small text-text-muted">Cancelled — a reversal was posted.</p>}
      {canPay && (
        <Button type="button" onClick={onPay}>
          Pay
        </Button>
      )}
      {posted && (
        <Button type="button" variant="outline" onClick={onNewReturn}>
          New return
        </Button>
      )}
      {posted && (
        <Button type="button" variant="outline" onClick={() => setCancelling(true)}>
          Cancel bill…
        </Button>
      )}
      <Button type="button" variant="outline" onClick={onPrint}>
        Print
      </Button>
      <CancelBillDialog id={bill.id} number={bill.number} open={cancelling} onOpenChange={setCancelling} />
    </aside>
  );
}
