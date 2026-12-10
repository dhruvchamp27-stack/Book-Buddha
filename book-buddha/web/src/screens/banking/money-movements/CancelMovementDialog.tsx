import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "../../../lib/api.js";
import { useCancelMovement } from "./api.js";

/** Cancel with reversal. The reason is required. A refusal is shown here in the server's words. */
export function CancelMovementDialog(props: {
  kind: "voucher" | "transfer";
  id: string;
  number: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const word = props.kind === "voucher" ? "voucher" : "transfer";
  const cancel = useCancelMovement(props.kind, props.id);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const change = (open: boolean): void => {
    if (cancel.isPending) return;
    if (!open) setProblem(null);
    props.onOpenChange(open);
  };
  const run = (): void => {
    const trimmed = reason.trim();
    if (trimmed === "") {
      setProblem(`Give a reason for cancelling this ${word}. It is kept with the record.`);
      document.getElementById(`${props.kind}-cancel-reason`)?.focus();
      return;
    }
    setProblem(null);
    cancel.mutate(trimmed, {
      onSuccess: () => {
        props.onOpenChange(false);
        toast.success(`${props.number} cancelled. A reversal was posted.`);
      },
      onError: (error) => {
        setProblem(error instanceof ApiError && error.status < 500 && error.status !== 0 ? error.message : "Something went wrong. Try again.");
      },
    });
  };

  return (
    <Dialog open={props.open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel {props.number}?</DialogTitle>
          <DialogDescription>This posts a reversal dated today, so both accounts go back to how they were. The number is kept and never reused.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${props.kind}-cancel-reason`} className="text-small text-text-muted">Reason (required)</label>
          <Textarea
            id={`${props.kind}-cancel-reason`} rows={2} value={reason} required aria-required={true}
            aria-invalid={problem !== null && reason.trim() === ""} onChange={(e) => setReason(e.target.value)}
          />
        </div>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{problem}</p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={cancel.isPending} onClick={() => change(false)}>Keep {word}</Button>
          <Button type="button" variant="destructive" disabled={cancel.isPending} onClick={run}>
            {cancel.isPending ? "Cancelling…" : `Cancel ${word}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
