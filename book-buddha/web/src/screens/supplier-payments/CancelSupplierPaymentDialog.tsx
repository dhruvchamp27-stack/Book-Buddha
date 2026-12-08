import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { formatRupees } from "../../lib/format.js";
import { useAppToday } from "../invoices/api.js";
import { useCancelSupplierPayment } from "./api.js";

export interface CancelSupplierPaymentDialogProps {
  payment: { id: string; amountPaise: number; paidAt: string; documentNumber: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCancelled?: () => void;
}

/** Cancel a supplier payment with a reversal dated today. A refusal from the server is shown here in its own words. */
export function CancelSupplierPaymentDialog({ payment, open, onOpenChange, onCancelled }: CancelSupplierPaymentDialogProps): ReactElement {
  const cancel = useCancelSupplierPayment();
  const today = useAppToday();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const change = (next: boolean): void => {
    if (cancel.isPending) return;
    if (!next) {
      setProblem(null);
      setReason("");
    }
    onOpenChange(next);
  };
  const run = (): void => {
    setProblem(null);
    const typed = reason.trim();
    cancel.mutate(typed === "" ? { paymentId: payment.id } : { paymentId: payment.id, reason: typed }, {
      onSuccess: () => {
        setReason("");
        onOpenChange(false);
        toast.success("Payment cancelled. A reversal was posted.");
        onCancelled?.();
      },
      onError: (error) => {
        setProblem(error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again.");
      },
    });
  };
  const todayText = today ? ` (${formatDateShort(today)})` : "";

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel this payment?</DialogTitle>
          <DialogDescription>
            {`₹${formatRupees(payment.amountPaise)} paid on ${formatDateShort(payment.paidAt)} for ${payment.documentNumber} goes back to owed. A reversal is posted dated today${todayText}. The payment stays in the history.`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          <label htmlFor="cancel-supplier-payment-reason" className="text-small text-text-muted">
            Reason (optional)
          </label>
          <Textarea id="cancel-supplier-payment-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} disabled={cancel.isPending} />
        </div>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {problem}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={cancel.isPending} onClick={() => change(false)}>
            Keep payment
          </Button>
          <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={run}>
            {cancel.isPending ? "Cancelling…" : "Cancel payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
