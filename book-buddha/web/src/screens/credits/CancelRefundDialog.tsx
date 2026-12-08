import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { formatDateShort } from "../../lib/date-entry.js";
import { formatRupees } from "../../lib/format.js";
import { plainError } from "../credit-notes/CreditNoteEditorPage.js";
import { postCancelRefund, refreshAfterCredit, type CreditKind } from "./api.js";

/** Cancel a refund by reversal dated today. The server's refusal, if any, is shown in its own words. */
export function CancelRefundDialog(props: {
  refund: { id: string; amountPaise: number; date: string };
  kind: CreditKind;
  /** The credit note, when the credit is one (so its screens refresh). */
  noteId?: string | undefined;
  customerId?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const queryClient = useQueryClient();
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const change = (next: boolean): void => {
    if (busy) return;
    if (!next) {
      setProblem(null);
      setReason("");
    }
    props.onOpenChange(next);
  };

  async function run(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      const typed = reason.trim();
      await postCancelRefund(props.kind, props.refund.id, typed === "" ? undefined : typed);
      void refreshAfterCredit(queryClient, { noteId: props.noteId, customerId: props.customerId });
      setReason("");
      props.onOpenChange(false);
      toast.success("Refund cancelled. A reversal was posted.");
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
          <DialogTitle>Cancel this refund?</DialogTitle>
          <DialogDescription>
            {`₹${formatRupees(props.refund.amountPaise)} paid back on ${formatDateShort(props.refund.date)} is reversed today and the credit becomes available again.`}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          <label htmlFor="cancel-refund-reason" className="text-small text-text-muted">Reason (optional)</label>
          <Textarea id="cancel-refund-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} />
        </div>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{problem}</p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => change(false)}>Keep refund</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void run()}>
            {busy ? "Cancelling…" : "Cancel refund"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
