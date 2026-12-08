import { useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { MoneyText } from "@/components/ui/money-text";
import { ComesNextDialog } from "../ComesNextDialog.js";
import type { InvoiceDetail } from "./api.js";
import { ReturnRefundPanel } from "../../credit-notes/ReturnRefundPanel.js";
import { CancelInvoiceDialog } from "./CancelInvoiceDialog.js";

/**
 * The right-hand column: balance due and the actions that make sense for this invoice's state.
 * Slice 5.1 passes `onReceivePayment` to open the real panel; until then the "comes next" dialog opens.
 */
export function InvoiceRail({
  invoice,
  onReceivePayment,
  onPrint,
}: {
  invoice: InvoiceDetail;
  onReceivePayment?: (() => void) | undefined;
  onPrint: () => void;
}): ReactElement {
  const navigate = useNavigate();
  const [comesNext, setComesNext] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [returning, setReturning] = useState(false);
  const cancelled = invoice.status === "CANCELLED";
  const issued = invoice.status === "FINALIZED";
  const open = invoice.listStatus === "ISSUED" || invoice.listStatus === "PARTLY_PAID";
  const canReceive = open && invoice.balanceDuePaise > 0;
  const paidAtOnce = issued && invoice.paymentAccount === "CASH";

  return (
    <aside aria-label="Invoice actions" data-print="hide" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4 lg:sticky lg:top-ds-4">
      <div className="flex flex-col">
        <span className="text-caption text-text-muted">Balance due</span>
        <span className="text-h1">
          <MoneyText paise={invoice.balanceDuePaise} withSign />
        </span>
      </div>
      {cancelled && <p className="m-0 text-small text-text-muted">Cancelled — a reversal was posted.</p>}
      {canReceive && (
        <Button type="button" id="invoice-receive-payment" onClick={() => (onReceivePayment ? onReceivePayment() : setComesNext("Receive payment"))}>
          Receive payment
        </Button>
      )}
      {issued && (
        <Button type="button" variant="outline" onClick={() => void navigate(`/credit-notes/new?invoiceId=${encodeURIComponent(invoice.id)}`)}>
          New credit note
        </Button>
      )}
      {paidAtOnce && (
        <Button type="button" variant="outline" onClick={() => setReturning(true)}>
          Return goods and refund now
        </Button>
      )}
      {issued && (
        <Button type="button" variant="outline" onClick={() => setCancelling(true)}>
          Cancel invoice…
        </Button>
      )}
      {!cancelled && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="outline">
              More
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => setComesNext("Duplicate")}>Duplicate</DropdownMenuItem>
            <DropdownMenuItem onSelect={onPrint}>Print</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
      <ComesNextDialog what={comesNext} onClose={() => setComesNext(null)} />
      <CancelInvoiceDialog id={invoice.id} number={invoice.number} open={cancelling} onOpenChange={setCancelling} />
      {paidAtOnce && <ReturnRefundPanel invoice={{ id: invoice.id, number: invoice.number }} open={returning} onOpenChange={setReturning} />}
    </aside>
  );
}
