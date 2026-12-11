import type { ReactElement } from "react";
import { Input } from "@/components/ui/input";
import { formatRupees, parseRupees } from "../../lib/format.js";

export const AMOUNT_ERROR = "Enter rupees, like 150 or 150.50.";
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
    <div className={`flex min-w-0 flex-col gap-1 ${props.className ?? "w-[140px]"}`}>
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
        // On a form it may be wider than the box; in a grid row (hideLabel) it wraps inside its own column.
        <p
          id={errorId}
          className={props.hideLabel === true ? "break-words text-caption leading-snug text-danger" : "w-max max-w-[320px] text-small text-danger"}
        >
          {props.error}
        </p>
      )}
    </div>
  );
}
