import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { cancelChallan, plainError, refreshChallans } from "./api.js";

/** Cancel with reversal. A reason is required; a refusal from the server is shown here in its own words. */
export function CancelChallanDialog(props: {
  id: string;
  invoiceId: string;
  number: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const client = useQueryClient();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (open: boolean): void => {
    if (busy) return;
    if (!open) {
      setProblem(null);
      setReason("");
    }
    props.onOpenChange(open);
  };
  const run = async (): Promise<void> => {
    if (reason.trim() === "") {
      setProblem("Say why the challan is cancelled.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await cancelChallan(props.id, reason.trim());
      await refreshChallans(client, props.invoiceId, props.id);
      setReason("");
      props.onOpenChange(false);
      toast.success(`${props.number} cancelled. A reversal was posted.`);
    } catch (error) {
      setProblem(plainError(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={props.open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel {props.number}?</DialogTitle>
          <DialogDescription>This posts a reversal dated today. The challan number is kept and never reused.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-ds-1">
          <label htmlFor="challan-cancel-reason" className="text-small text-text-muted">
            Reason <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <Textarea
            id="challan-cancel-reason"
            rows={2}
            required
            aria-required="true"
            aria-invalid={problem !== null && reason.trim() === ""}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {problem}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => change(false)}>Keep challan</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void run()}>
            {busy ? "Cancelling…" : "Cancel challan"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
