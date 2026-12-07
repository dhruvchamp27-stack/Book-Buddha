import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { confirmationOf, flagsFor, messageOf, OPENING_KEY, type ConfirmFlags } from "./api.js";

type Send = (flags: ConfirmFlags) => Promise<unknown>;

interface Run {
  /** Sends the write. Called once with no flags; again with flags ONLY if the server asked. */
  send: Send;
  /** Called after the write was saved (to clear what was typed). */
  onDone?: () => void;
  /** "Saved." or "Reversed." */
  doneText: string;
  /** Extra line for the confirm dialog (a batch: one confirmation covers every row). */
  confirmNote?: string;
}

interface Pending {
  run: Run;
  message: string;
  /** Null when the server asked for something this screen cannot confirm: the message is shown alone. */
  flags: ConfirmFlags | null;
}

export interface Writer {
  run(run: Run): void;
  busy: boolean;
  error: string | null;
  notice: string | null;
  clearMessages(): void;
}

const WriterContext = createContext<Writer | null>(null);

export function useWriter(): Writer {
  const w = useContext(WriterContext);
  if (w === null) throw new Error("useWriter must be used inside WriterProvider");
  return w;
}

/**
 * Every save and every reverse goes through here. One write is sent. Only when the server refuses it with
 * CONFIRMATION_REQUIRED (nothing is saved then) does a dialog show its own message; on "Confirm and save"
 * the SAME write is sent again with the flag for each thing the server named. Any other error is shown
 * inline and what was typed is kept.
 */
export function WriterProvider({ children }: { children: ReactNode }): ReactElement {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  // Set at once (not on the next render) so a fast double click cannot start two writes.
  const inFlight = useRef(false);

  const attempt = async (run: Run, flags: ConfirmFlags): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await run.send(flags);
      setPending(null);
      await qc.invalidateQueries({ queryKey: [OPENING_KEY] });
      run.onDone?.();
      setNotice(run.doneText);
    } catch (e) {
      const ask = confirmationOf(e);
      if (ask !== null) {
        setPending({ run, message: ask.message, flags: flagsFor(ask.needs) });
      } else {
        setPending(null);
        setError(messageOf(e));
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const writer: Writer = {
    run: (run) => void attempt(run, {}),
    busy,
    error,
    notice,
    clearMessages: () => {
      setError(null);
      setNotice(null);
    },
  };

  return (
    <WriterContext.Provider value={writer}>
      {children}
      <Dialog open={pending !== null} onOpenChange={(open) => !open && !busy && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Please confirm</DialogTitle>
            <DialogDescription>
              {pending?.message ?? ""}
              {pending?.flags != null && pending.run.confirmNote !== undefined ? ` ${pending.run.confirmNote}` : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setPending(null)}>
              {pending?.flags === null ? "Close" : "Cancel"}
            </Button>
            {pending !== null && pending.flags !== null && (
              <Button type="button" disabled={busy} onClick={() => void attempt(pending.run, pending.flags ?? {})}>
                {busy ? "Saving…" : "Confirm and save"}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </WriterContext.Provider>
  );
}
