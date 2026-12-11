import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../../lib/date-entry.js";

/** One line in the confirm list. `amountPaise` is the signed amount exactly as the server sent it (- money out, + money in). */
export interface BatchLineView {
  lineId: string;
  txnDate: string;
  description: string;
  becomes: string;
  amountPaise: number;
}

const countWord = (n: number): string => `${n} ${n === 1 ? "line" : "lines"}`;

/**
 * The one confirm before "Post selected": every line with what it becomes, and how many lines. No money total is added up here.
 * A back-dated line shows the server's sentence and the button reads "Post anyway". A refusal stays here in words, nothing posted.
 */
export function BatchConfirmDialog(props: {
  open: boolean;
  lines: BatchLineView[];
  backdated: boolean;
  backdatedMessage: string | null;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o && !props.busy) props.onCancel(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Post these lines?</DialogTitle>
          <DialogDescription>{countWord(props.lines.length)}. All are posted together, or none are.</DialogDescription>
        </DialogHeader>
        {props.backdated && (
          <p role="alert" className="rounded-md border border-warning bg-warning-tint p-ds-3 text-body" data-testid="backdated-question">
            {props.backdatedMessage ?? "This line is dated in an earlier month than today. Posting it changes figures already reported."}
          </p>
        )}
        <ul className="m-0 flex list-none flex-col p-0" aria-label="Lines to post">
          {props.lines.map((l) => (
            <li key={l.lineId} className="flex items-baseline justify-between gap-ds-3 border-t border-border py-ds-2 text-small">
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-body-medium" title={l.description}>{formatDateShort(l.txnDate)} · {l.description}</span>
                <span className="truncate text-text-muted" title={l.becomes}>{l.becomes}</span>
              </span>
              <MoneyText paise={l.amountPaise} withSign />
            </li>
          ))}
        </ul>
        {props.error !== null && <p role="alert" className="text-small text-danger">{props.error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onCancel} disabled={props.busy}>Go back</Button>
          <Button type="button" onClick={props.onConfirm} disabled={props.busy}>{props.busy ? "Posting…" : props.backdated ? "Post anyway" : "Post"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** The small confirm before "Exclude selected". Nothing is posted. */
export function ExcludeConfirmDialog(props: {
  open: boolean;
  count: number;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o && !props.busy) props.onCancel(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exclude {countWord(props.count)}?</DialogTitle>
          <DialogDescription>They move to Excluded; nothing is posted.</DialogDescription>
        </DialogHeader>
        {props.error !== null && <p role="alert" className="text-small text-danger">{props.error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onCancel} disabled={props.busy}>Go back</Button>
          <Button type="button" onClick={props.onConfirm} disabled={props.busy}>{props.busy ? "Excluding…" : "Exclude"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
