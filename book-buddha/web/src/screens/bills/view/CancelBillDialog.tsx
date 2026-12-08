import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "../../../lib/api.js";
import { useCancelBill } from "../api.js";

/**
 * Cancel with reversal and an optional reason. A refusal from the server (the bill has payments or returns)
 * is shown here, in the server's own words, and the dialog stays open.
 */
export function CancelBillDialog(props: { id: string; number: string; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  const cancel = useCancelBill(props.id);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const change = (open: boolean): void => {
    if (cancel.isPending) return;
    if (!open) setProblem(null);
    props.onOpenChange(open);
  };
  const run = (): void => {
    setProblem(null);
    cancel.mutate(reason, {
      onSuccess: () => {
        props.onOpenChange(false);
        setReason("");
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
          <DialogDescription>This posts a reversal dated today. The bill number is kept and never reused.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-ds-2">
          <Label htmlFor="cancel-bill-reason">Reason (optional)</Label>
          <Textarea id="cancel-bill-reason" value={reason} onChange={(e) => setReason(e.target.value)} disabled={cancel.isPending} />
        </div>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {problem}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={cancel.isPending} onClick={() => change(false)}>
            Keep bill
          </Button>
          <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={run}>
            {cancel.isPending ? "Cancelling…" : "Cancel bill"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
