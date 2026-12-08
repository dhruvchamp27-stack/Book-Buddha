import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { formatRupees } from "../../lib/format.js";
import { plainError } from "../credit-notes/CreditNoteEditorPage.js";
import { useAppToday } from "../invoices/api.js";
import { postUndoUse, refreshAfterCredit, type CreditKind } from "./api.js";

/** Undo a use of credit by reversal on a date (today unless changed). The use stays in the history. */
export function UndoUseDialog(props: {
  use: { id: string; amountPaise: number; invoiceId: string };
  invoiceNumber: string;
  kind: CreditKind;
  noteId?: string | undefined;
  customerId?: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  const queryClient = useQueryClient();
  const today = useAppToday() ?? "";
  const confirm = usePostingConfirm();
  const [dateText, setDateText] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const date = dateText ?? today;

  const change = (next: boolean): void => {
    if (busy) return;
    if (!next) {
      setProblem(null);
      setDateText(null);
    }
    props.onOpenChange(next);
  };

  async function run(): Promise<void> {
    if (busy) return;
    if (date === "") {
      setProblem("Enter the date of the undo.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const done = await confirm.run((flags) => postUndoUse(props.kind, props.use.id, date, flags));
      if (done === undefined) return;
      void refreshAfterCredit(queryClient, { noteId: props.noteId, customerId: props.customerId, invoiceId: props.use.invoiceId });
      props.onOpenChange(false);
      toast.success("Use undone. A reversal was posted.");
    } catch (error) {
      setProblem(plainError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
    <Dialog open={props.open} onOpenChange={change}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Undo this use of credit?</DialogTitle>
          <DialogDescription>
            {`₹${formatRupees(props.use.amountPaise)} goes back to the credit and ${props.invoiceNumber} owes it again.`}
          </DialogDescription>
        </DialogHeader>
        <DateInput id="undo-use-date" label="Date of undo" required value={date} today={today} onChange={setDateText} />
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{problem}</p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={() => change(false)}>Keep it</Button>
          <Button type="button" variant="destructive" disabled={busy} onClick={() => void run()}>
            {busy ? "Undoing…" : "Undo use"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {confirm.dialog}
    </>
  );
}
