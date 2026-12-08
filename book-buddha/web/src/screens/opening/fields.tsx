import { useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { reverseRecord, useToday, type RouteKey } from "./api.js";
import { useWriter } from "./writer.js";

export { ABOVE_ZERO, AMOUNT_ERROR, AmountBox, checkAmount } from "@/components/ui/amount-box";

/** "Reverse" with a plain explanation first. The reversal is dated today; the original stays on record. */
export function ReverseButton({ route, id, what }: { route: RouteKey; id: string; what: string }): ReactElement {
  const writer = useWriter();
  const today = useToday();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)} disabled={writer.busy} aria-label={`Reverse ${what}`}>
        Reverse
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reverse {what}?</DialogTitle>
            <DialogDescription>
              This adds a reversal dated today and cancels out the figures. The original stays on record, so you can always see what was
              entered and when it was reversed. You can then enter a corrected figure.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={today.data === undefined || writer.busy}
              onClick={() => {
                const reversedOn = today.data?.today;
                if (reversedOn === undefined) return;
                setOpen(false);
                writer.run({
                  send: (flags) => reverseRecord(route, id, { reversedOn, ...flags }),
                  doneText: "Reversed.",
                });
              }}
            >
              Reverse
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function StatusChip({ reversed }: { reversed: boolean }): ReactElement {
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-pill px-2 py-0.5 text-caption ${
        reversed ? "bg-neutral-tint text-neutral" : "bg-success-tint text-success"
      }`}
    >
      {reversed ? "Reversed" : "Live"}
    </span>
  );
}

export function SectionCard({ title, hint, children }: { title: string; hint?: string; children: ReactNode }): ReactElement {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6 shadow-md">
      <div className="flex flex-col gap-1">
        <h2 className="text-h2">{title}</h2>
        {hint !== undefined && <p className="text-small text-text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

export const TH = "px-ds-3 py-ds-2 text-left text-caption font-medium text-text-muted";
export const THR = "px-ds-3 py-ds-2 text-right text-caption font-medium text-text-muted";
export const TD = "px-ds-3 py-ds-2 text-body";
export const TDR = "px-ds-3 py-ds-2 text-right text-body tabular-nums";
