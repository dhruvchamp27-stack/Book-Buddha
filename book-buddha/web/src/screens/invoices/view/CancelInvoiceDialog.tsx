import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "../../../lib/api.js";
import { useCancelInvoice } from "./api.js";

/** Cancel with reversal. A refusal from the server (payments or credits still stand) is shown here in the server's own words. */
export function CancelInvoiceDialog(props: { id: string; number: string; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  const cancel = useCancelInvoice(props.id);
  const [problem, setProblem] = useState<string | null>(null);

  const change = (open: boolean): void => {
    if (cancel.isPending) return;
    if (!open) setProblem(null);
    props.onOpenChange(open);
  };
  const run = (): void => {
    setProblem(null);
    cancel.mutate(undefined, {
      onSuccess: () => {
        props.onOpenChange(false);
        toast.success(`${props.number} cancelled. A reversal was posted.`);
      },
      onError: (error) => {
        setProblem(error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again.");
      },
    });
  };

  return (
    <Dialog open={props.open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel {props.number}?</DialogTitle>
          <DialogDescription>This posts a reversal dated today. The invoice number is kept and never reused.</DialogDescription>
        </DialogHeader>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {problem}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={cancel.isPending} onClick={() => change(false)}>
            Keep invoice
          </Button>
          <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={run}>
            {cancel.isPending ? "Cancelling…" : "Cancel invoice"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
