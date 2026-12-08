import { useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { CancelSupplierPaymentDialog } from "./CancelSupplierPaymentDialog.js";

/** "Cancel payment…" on one live supplier payment (for the bill / expense pages); opens the cancel dialog. Nothing once cancelled. */
export function CancelSupplierPaymentButton({
  payment,
  documentNumber,
}: {
  payment: { id: string; amountPaise: number; paidAt: string; cancelledAt: string | null };
  documentNumber: string;
}): ReactElement | null {
  const [open, setOpen] = useState(false);
  if (payment.cancelledAt !== null) return null;
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        Cancel payment…
      </Button>
      <CancelSupplierPaymentDialog
        payment={{ id: payment.id, amountPaise: payment.amountPaise, paidAt: payment.paidAt, documentNumber }}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}
