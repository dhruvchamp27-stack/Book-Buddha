import { useRef, useState, type ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { formatRupees } from "../../../lib/format.js";
import { editRec, errorText, parseSignedRupees, type RecDetail, type RecHeader } from "./api.js";

export const OVERDRAFT_HINT =
  "Balances are money held. If the statement shows an overdraft or an amount you owe the bank, type a minus sign first, like -1,50,000.00.";

/** "Your difference isn't ₹0.00 yet": quotes the server's own sentence. Go back is the primary button; nothing can be adjusted and finished from here. */
export function FinishRefusedDialog(props: { message: string; code: string; onClose: () => void }): ReactElement {
  const back = useRef<HTMLButtonElement>(null);
  const isDifference = /difference/i.test(props.message);
  return (
    <Dialog open onOpenChange={(o) => { if (!o) props.onClose(); }}>
      <DialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          back.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{isDifference ? "Your difference isn't ₹0.00 yet" : "This can't be finished yet"}</DialogTitle>
          <DialogDescription>
            {isDifference
              ? "Your books and your statement don't agree yet, so there is nothing to finish. Tick the missing lines, or post the missing entry from the review queue and come back."
              : "Nothing was changed. Here is what the server said."}
          </DialogDescription>
        </DialogHeader>
        <p role="alert" className="rounded-md bg-warning-tint px-ds-3 py-ds-2 text-small text-text" data-testid="finish-refusal">
          {props.message}
        </p>
        <DialogFooter>
          <Button asChild variant="outline">
            <Link to={`/banking/${encodeURIComponent(props.code)}/review`}>Go to the review queue</Link>
          </Button>
          <Button ref={back} type="button" onClick={props.onClose}>Go back</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Close without saving: one plain sentence on what is lost, Go back is the safe primary button. */
export function DiscardDialog(props: { busy: boolean; error: string | null; onClose: () => void; onConfirm: () => void }): ReactElement {
  const back = useRef<HTMLButtonElement>(null);
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !props.busy) props.onClose(); }}>
      <DialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          back.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>Close without saving?</DialogTitle>
          <DialogDescription>Your ticks and this reconciliation will be thrown away. Nothing in your books changes.</DialogDescription>
        </DialogHeader>
        {props.error !== null && <p role="alert" className="text-small text-danger">{props.error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onConfirm} disabled={props.busy}>
            {props.busy ? "Working…" : "Close without saving"}
          </Button>
          <Button ref={back} type="button" onClick={props.onClose} disabled={props.busy}>Go back</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Undo the latest finished reconciliation. What the server really does (reconciliation.ts undoReconciliation):
 * the row is marked Undone and kept in history; its lines stop counting as reconciled, so they are offered again
 * in the next reconciliation; the beginning balance of the next one goes back to the one before. Nothing is posted or deleted.
 * It does NOT reopen this one for editing: you start a new one.
 */
export function UndoDialog(props: { rec: RecHeader; busy: boolean; error: string | null; onClose: () => void; onConfirm: (reason: string) => void }): ReactElement {
  const [reason, setReason] = useState("");
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !props.busy) props.onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Undo the reconciliation for {formatDateShort(props.rec.statementEndDate)}?</DialogTitle>
          <DialogDescription>
            It stays in your history as Undone, and its lines can be reconciled again in a new reconciliation. Nothing is posted or deleted.
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          <label htmlFor="undo-reason" className="text-small text-text-muted">
            Why are you undoing it? <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <Input id="undo-reason" required aria-required="true" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        {props.error !== null && <p role="alert" className="text-small text-danger">{props.error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onClose} disabled={props.busy}>Go back</Button>
          <Button type="button" onClick={() => props.onConfirm(reason.trim())} disabled={props.busy || reason.trim() === ""}>
            {props.busy ? "Working…" : "Undo reconciliation"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Edit info drawer: the statement end date and ending balance. The beginning balance is the server's and cannot be changed. */
export function EditInfoSheet(props: {
  header: RecHeader;
  accountName: string;
  today: string;
  onClose: () => void;
  onSaved: (detail: RecDetail) => void;
}): ReactElement {
  const { header } = props;
  const [endDate, setEndDate] = useState(header.statementEndDate);
  const [ending, setEnding] = useState(formatRupees(header.statementEndingBalancePaise));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const endingPaise = parseSignedRupees(ending);

  const save = async (): Promise<void> => {
    if (endDate === "" || endingPaise === null) return;
    const body: { statementEndDate?: string; statementEndingBalancePaise?: number } = {};
    if (endDate !== header.statementEndDate) body.statementEndDate = endDate;
    if (endingPaise !== header.statementEndingBalancePaise) body.statementEndingBalancePaise = endingPaise;
    if (Object.keys(body).length === 0) {
      props.onClose();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      props.onSaved(await editRec(header.id, body));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Sheet open onOpenChange={(o) => { if (!o && !busy) props.onClose(); }}>
      <SheetContent className="sm:w-[420px]">
        <SheetHeader>
          <SheetTitle>Edit info</SheetTitle>
          <Button type="button" variant="ghost" size="sm" onClick={props.onClose} disabled={busy} className={FOCUS_RING}>Cancel</Button>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-ds-6">
          <SheetDescription>Change the figures from your bank statement. Your ticks stay as they are.</SheetDescription>
          <dl className="m-0 flex flex-col gap-1">
            <dt className="text-small text-text-muted">Account</dt>
            <dd className="m-0 text-body">{props.accountName}</dd>
          </dl>
          <dl className="m-0 flex flex-col gap-1">
            <dt className="text-small text-text-muted">Beginning balance (set by your last finished reconciliation)</dt>
            <dd className="m-0 text-body" data-testid="edit-beginning"><MoneyText paise={header.beginningBalancePaise} withSign /></dd>
          </dl>
          <DateInput id="edit-end-date" label="Statement end date" value={endDate} onChange={setEndDate} today={props.today} required />
          <div className="flex flex-col gap-1">
            <label htmlFor="edit-ending" className="text-small text-text-muted">Statement ending balance (₹)</label>
            <Input
              id="edit-ending"
              inputMode="decimal"
              value={ending}
              onChange={(e) => setEnding(e.target.value)}
              aria-invalid={endingPaise === null}
              aria-describedby="edit-ending-hint"
              className="text-right tabular-nums"
            />
            <p id="edit-ending-hint" className="text-small text-text-muted">{OVERDRAFT_HINT}</p>
            {endingPaise === null && <p className="text-small text-danger">Enter rupees, like 150 or -150.50.</p>}
          </div>
          {error !== null && <p role="alert" className="text-small text-danger">{error}</p>}
        </SheetBody>
        <SheetFooter className="flex-row justify-end">
          <Button type="button" variant="outline" onClick={props.onClose} disabled={busy}>Cancel</Button>
          <Button type="button" onClick={() => void save()} disabled={busy || endDate === "" || endingPaise === null}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
