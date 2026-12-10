import { useEffect, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorText, postUndo, resultsOf, type PreviewReply, type QueueEntry } from "./api.js";
import { WillPostList } from "./post-flow.js";

const DEFAULT_REASON = "Undone from the bank review queue";

/**
 * Undo (Posted tab) and Restore (Excluded tab) use the same server door.
 * A line the feed posted is cancelled by a reversal: the server shows what it would post first, then we confirm in place.
 * A line that was only linked, or excluded, is just put back, which the server does at once, so we ask first in our own words.
 */
export function UndoDialog(props: {
  entry: QueueEntry;
  code: string;
  numbers: Map<string, string>;
  restore: boolean;
  onClose: () => void;
  onDone: (message: string) => void | Promise<void>;
}): ReactElement {
  const { entry } = props;
  const posted = entry.links.some((l) => l.postedByFeed);
  const [preview, setPreview] = useState<PreviewReply | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!posted) return;
    let live = true;
    postUndo(entry.line.id, { reason: DEFAULT_REASON, confirm: false })
      .then((r) => {
        if (live && !r.confirmed) setPreview(r);
      })
      .catch((e: unknown) => {
        if (live) setError(errorText(e));
      });
    return () => {
      live = false;
    };
  }, [posted, entry.line.id]);

  const confirm = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      await postUndo(entry.line.id, posted ? { reason: reason.trim() === "" ? DEFAULT_REASON : reason.trim(), confirm: true } : { confirm: true });
      await props.onDone("Line back in To review");
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const labels = resultsOf(entry.links.filter((l) => l.postedByFeed), props.code, props.numbers).map((r) => r.label);
  let sentence: string;
  if (posted) {
    sentence = `This cancels ${labels.length > 0 ? labels.join(" and ") : "what was posted"} by posting a reversal. The line goes back to To review.`;
  } else if (props.restore) {
    sentence = "The line goes back to To review. Nothing was posted for it, so nothing in your books changes.";
  } else {
    sentence = "This unlinks the line from the entry it was matched to. Nothing in your books changes. The line goes back to To review.";
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !busy) props.onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{props.restore ? "Restore this line?" : "Undo this line?"}</DialogTitle>
          <DialogDescription>{sentence}</DialogDescription>
        </DialogHeader>
        {posted && preview !== null && <WillPostList preview={preview} />}
        {posted && (
          <div className="flex flex-col gap-1">
            <label htmlFor="undo-reason" className="text-small text-text-muted">Reason (optional)</label>
            <Input id="undo-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
        {error !== null && <p role="alert" className="text-small text-danger">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onClose} disabled={busy}>Go back</Button>
          <Button type="button" onClick={() => void confirm()} disabled={busy || (posted && preview === null)}>
            {busy ? "Working…" : props.restore ? "Restore line" : "Undo line"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
