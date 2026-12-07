import { useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { formatRupees, parseRupees } from "../../lib/format.js";
import { reverseRecord, useToday, type RouteKey } from "./api.js";
import { useWriter } from "./writer.js";

export const AMOUNT_ERROR = "Enter an amount in rupees, like 150 or 150.50. It can't be negative or have more than two decimals.";
export const ABOVE_ZERO = "Enter an amount above zero.";

/** Typed amount -> paise, or the message to show. Blank, negative, over two decimals and zero are all refused. */
export function checkAmount(text: string): { paise: number } | { error: string } {
  const paise = parseRupees(text);
  if (paise === null) return { error: AMOUNT_ERROR };
  if (paise <= 0) return { error: ABOVE_ZERO };
  return { paise };
}

/** A rupee box: the sign inside on the left, digits right-aligned, tidied (10.5 -> 10.50) when you leave it. */
export function AmountBox(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  /** The label stays for screen readers only (a grid row). */
  hideLabel?: boolean;
  /** A fuller name for screen readers when the visible label is short. */
  accessibleName?: string;
  className?: string;
}): ReactElement {
  const errorId = `${props.id}-error`;
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${props.className ?? "w-[180px]"}`}>
      <label htmlFor={props.id} className={props.hideLabel === true ? "sr-only" : "text-small text-text-muted"}>
        {props.label}
      </label>
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body text-text-muted">
          ₹
        </span>
        <Input
          id={props.id}
          aria-label={props.accessibleName}
          type="text"
          inputMode="decimal"
          value={props.value}
          onChange={(e) => props.onChange(e.target.value)}
          onBlur={() => {
            const paise = parseRupees(props.value);
            if (paise !== null) {
              const tidy = formatRupees(paise);
              if (tidy !== props.value) props.onChange(tidy);
            }
          }}
          aria-invalid={props.error !== undefined}
          aria-describedby={props.error !== undefined ? errorId : undefined}
          className="pl-7 text-right tabular-nums"
        />
      </div>
      {props.error !== undefined && (
        <p id={errorId} className="text-small text-danger">
          {props.error}
        </p>
      )}
    </div>
  );
}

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
