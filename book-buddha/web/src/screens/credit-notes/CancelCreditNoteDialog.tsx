import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError, apiPost } from "../../lib/api.js";
import { refreshAfterPosting } from "./api.js";

/** Cancel with reversal, newest first. A refusal (refunds or uses stand) is shown in the server's own words. */
export function CancelCreditNoteDialog(props: {
  id: string;
  invoiceId: string;
  number: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const client = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);
  const cancel = useMutation({
    mutationFn: () => apiPost<{ journalEntry: unknown }>(`/credit-notes/${encodeURIComponent(props.id)}/cancel`, undefined),
    onSuccess: async () => {
      await refreshAfterPosting(client, props.invoiceId, props.id);
    },
  });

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
      onError: (error) => setProblem(error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again."),
    });
  };

  return (
    <Dialog open={props.open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel {props.number}?</DialogTitle>
          <DialogDescription>This posts a reversal dated today. The credit note number is kept and never reused.</DialogDescription>
        </DialogHeader>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {problem}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={cancel.isPending} onClick={() => change(false)}>
            Keep credit note
          </Button>
          <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={run}>
            {cancel.isPending ? "Cancelling…" : "Cancel credit note"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
