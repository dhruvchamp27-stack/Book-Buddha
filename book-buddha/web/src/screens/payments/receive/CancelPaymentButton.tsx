import { useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { PaymentRow } from "../../invoices/view/api.js";
import { CancelPaymentDialog } from "../CancelPaymentDialog.js";

/** "Cancel payment…" on one live receipt of an invoice; opens the cancel dialog. Nothing for a cancelled receipt. */
export function CancelPaymentButton({ payment, invoiceNumber }: { payment: PaymentRow; invoiceNumber: string }): ReactElement | null {
  const [open, setOpen] = useState(false);
  if (payment.cancelledAt !== null) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Cancel payment…
      </Button>
      <CancelPaymentDialog
        payment={{ id: payment.id, amountPaise: payment.amountPaise, paidAt: payment.paidAt, documentNumber: invoiceNumber, documentId: payment.invoiceId }}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
