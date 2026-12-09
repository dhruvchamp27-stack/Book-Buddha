import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cancelReturn, plainError, refreshAfterReturn } from "./api.js";

/**
 * Cancel with reversal. A refusal (refunds still stand, a later period is closed) is shown in the server's own words.
 * No reason is asked: POST /purchase-returns/:id/cancel does not take one.
 */
export function CancelSupplierReturnDialog(props: {
  returnId: string;
  number: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const queryClient = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (open: boolean): void => {
    if (busy) return;
    if (!open) setProblem(null);
    props.onOpenChange(open);
  };

  async function run(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await cancelReturn(props.returnId);
      void refreshAfterReturn(queryClient);
      props.onOpenChange(false);
      toast.success(`${props.number} cancelled. A reversal was posted.`);
    } catch (error) {
      setProblem(plainError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={props.open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel {props.number}?</DialogTitle>
          <DialogDescription>This posts a reversal dated today. The number is kept and never reused.</DialogDescription>
        </DialogHeader>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{problem}</p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => change(false)}>Keep debit note</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void run()}>
            {busy ? "Cancelling…" : "Cancel debit note"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
