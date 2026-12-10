import { useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MoneyText } from "@/components/ui/money-text";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { formatDateShort } from "../../../lib/date-entry.js";
import { errorText, type PreviewReply, type ReviewReply } from "./api.js";

/** What a confirm dialog shows: the server's own list of what would post, in order. */
export function WillPostList({ preview }: { preview: PreviewReply }): ReactElement {
  return (
    <div className="flex flex-col gap-ds-3">
      {preview.willPost.map((entry, i) => (
        <div key={i} className="flex flex-col gap-1">
          <p className="text-body-medium">
            {entry.description} <span className="text-text-muted">on {formatDateShort(entry.entryDate)}</span>
          </p>
          <table className="w-full table-fixed text-small">
            <caption className="sr-only">Entry {i + 1}: accounts and amounts</caption>
            <thead>
              <tr className="text-left text-text-muted">
                <th scope="col" className="w-[56%] py-1 font-normal">Account</th>
                <th scope="col" className="w-[22%] py-1 text-right font-normal">Debit</th>
                <th scope="col" className="w-[22%] py-1 text-right font-normal">Credit</th>
              </tr>
            </thead>
            <tbody>
              {entry.lines.map((l, j) => (
                <tr key={j} className="border-t border-border">
                  <td className="truncate py-1" title={l.accountName}>{l.accountName}</td>
                  <td className="py-1 text-right">{l.debitPaise > 0 && <MoneyText paise={l.debitPaise} />}</td>
                  <td className="py-1 text-right">{l.creditPaise > 0 && <MoneyText paise={l.creditPaise} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

/** "Here is what will be posted. Confirm?" The back-dated question is the server's own sentence. */
export function PostConfirmDialog(props: {
  open: boolean;
  title: string;
  preview: PreviewReply | null;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}): ReactElement {
  const { preview } = props;
  const backdated = preview?.backdated === true;
  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o && !props.busy) props.onCancel(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>Nothing is posted until you confirm. This is what will be recorded.</DialogDescription>
        </DialogHeader>
        {backdated && (
          <p role="alert" className="rounded-md border border-warning bg-warning-tint p-ds-3 text-body" data-testid="backdated-question">
            {preview?.message ?? "This line is dated in an earlier month than today. Posting it changes figures already reported."}
          </p>
        )}
        {preview !== null && <WillPostList preview={preview} />}
        {props.children}
        {props.error !== null && <p role="alert" className="text-small text-danger">{props.error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={props.onCancel} disabled={props.busy}>Go back</Button>
          <Button type="button" onClick={props.onConfirm} disabled={props.busy}>
            {props.busy ? "Posting…" : backdated ? "Post anyway" : props.confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface Pending {
  preview: PreviewReply;
  send: (backdated: boolean) => Promise<ReviewReply>;
  title: string;
  confirmLabel: string;
  done: string;
}

/**
 * Preview first, then the person confirms, then the real call. `start` asks the server what would post (confirm:false);
 * the confirm dialog shows it; "Post" sends confirm:true (with confirmBackdatedMonth:true only when the preview said back-dated).
 * Every refusal's words go to `error`, to be shown beside the control.
 */
export function usePostFlow(onPosted: (message: string) => void | Promise<void>): {
  busy: boolean;
  error: string | null;
  clearError: () => void;
  start: (a: {
    getPreview: () => Promise<ReviewReply>;
    send: (backdated: boolean) => Promise<ReviewReply>;
    title: string;
    confirmLabel: string;
    done: string;
  }) => Promise<void>;
  dialog: ReactElement;
} {
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const flags = usePostingConfirm();

  const start: ReturnType<typeof usePostFlow>["start"] = async (a) => {
    setError(null);
    setBusy(true);
    try {
      const reply = await a.getPreview();
      if (reply.confirmed) {
        await onPosted(a.done);
      } else if (reply.balanced === false) {
        setError(reply.message ?? "The amounts do not add up to the bank line.");
      } else {
        setDialogError(null);
        setPending({ preview: reply, send: a.send, title: a.title, confirmLabel: a.confirmLabel, done: a.done });
      }
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const confirm = async (): Promise<void> => {
    if (pending === null) return;
    setBusy(true);
    setDialogError(null);
    try {
      const reply = await flags.run((f) => pending.send(pending.preview.backdated === true || f.confirmBackdatedMonth === true));
      if (reply !== undefined) {
        setPending(null);
        await onPosted(pending.done);
      }
    } catch (e) {
      setDialogError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <>
      <PostConfirmDialog
        open={pending !== null}
        title={pending?.title ?? ""}
        preview={pending?.preview ?? null}
        confirmLabel={pending?.confirmLabel ?? "Post"}
        busy={busy}
        error={dialogError}
        onConfirm={() => void confirm()}
        onCancel={() => setPending(null)}
      />
      {flags.dialog}
    </>
  );
  return { busy, error, clearError: () => setError(null), start, dialog };
}
