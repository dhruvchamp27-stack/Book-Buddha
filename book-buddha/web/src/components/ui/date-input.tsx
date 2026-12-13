import { useEffect, useRef, useState, type ReactElement } from "react";
import { Input } from "@/components/ui/input";
import { formatDateShort, parseDateEntry } from "../../lib/date-entry.js";

export const DATE_ERROR = "Enter a date like 22/10/26, or just 2210.";

/** A compact date box: type 22/10/25 (or 22102025, 22-10, T = today, M = start of this month); tidied to DD/MM/YY when you leave it. */
export function DateInput(props: {
  id: string;
  label: string;
  /** ISO "YYYY-MM-DD" or "". */
  value: string;
  onChange: (iso: string) => void;
  /** ISO today, from the server. */
  today: string;
  error?: string | undefined;
  hint?: string | undefined;
  required?: boolean;
  min?: string;
  max?: string;
}): ReactElement {
  const { id, value, onChange, today, min, max } = props;
  const [text, setText] = useState(formatDateShort(value));
  // A click that gives the box focus selects what is in it, so typing replaces it instead of adding to it.
  const justFocused = useRef(false);
  const [own, setOwn] = useState<string | undefined>(undefined);

  // Follow outside changes (a form reset, a loaded record) without fighting what is being typed.
  useEffect(() => {
    if ((parseDateEntry(text, today) ?? "") !== value) setText(formatDateShort(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  function problem(iso: string | null): string | undefined {
    if (iso === null) return DATE_ERROR;
    if (min !== undefined && iso < min) return `Enter a date on or after ${formatDateShort(min)}.`;
    if (max !== undefined && iso > max) return `Enter a date on or before ${formatDateShort(max)}.`;
    return undefined;
  }

  const shown = props.error ?? own;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [shown !== undefined ? errorId : null, props.hint !== undefined ? hintId : null].filter(Boolean).join(" ");

  return (
    <div className="flex w-[140px] min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-small text-text-muted">
        {props.label}
        {props.required === true && (
          <span aria-hidden="true" className="text-danger">
            {" "}
            *
          </span>
        )}
      </label>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="DD/MM/YY"
        value={text}
        required={props.required}
        aria-required={props.required === true ? true : undefined}
        aria-invalid={shown !== undefined}
        aria-describedby={describedBy === "" ? undefined : describedBy}
        onFocus={(e) => {
          justFocused.current = true;
          e.currentTarget.select();
        }}
        onMouseUp={(e) => {
          if (justFocused.current) e.preventDefault();
          justFocused.current = false;
        }}
        onChange={(e) => {
          setText(e.target.value);
          setOwn(undefined);
          onChange(parseDateEntry(e.target.value, today) ?? "");
        }}
        onBlur={() => {
          if (text.trim() === "") {
            setOwn(undefined);
            return;
          }
          const iso = parseDateEntry(text, today);
          setOwn(problem(iso));
          if (iso !== null) {
            setText(formatDateShort(iso));
            if (iso !== value) onChange(iso);
          }
        }}
      />
      {props.hint !== undefined && (
        <p id={hintId} className="text-small text-text-muted">
          {props.hint}
        </p>
      )}
      {shown !== undefined && (
        <p id={errorId} className="w-max max-w-[320px] text-small text-danger">
          {shown}
        </p>
      )}
    </div>
  );
}
