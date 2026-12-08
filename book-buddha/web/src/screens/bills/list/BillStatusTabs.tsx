import { useRef, type KeyboardEvent, type ReactElement } from "react";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import { TAB_LABELS, type BillTabKey } from "../api.js";

export const TABPANEL_ID = "bill-list-panel";
export const tabId = (key: BillTabKey): string => `bill-tab-${key}`;

/** The status tabs. A real tablist: arrow keys, Home and End move and select; only the selected tab is in the Tab order. */
export function BillStatusTabs({
  value,
  counts,
  onChange,
}: {
  value: BillTabKey;
  counts: Record<BillTabKey, number>;
  onChange: (tab: BillTabKey) => void;
}): ReactElement {
  const refs = useRef(new Map<BillTabKey, HTMLButtonElement>());

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const keys = TAB_LABELS.map(([key]) => key);
    const i = keys.indexOf(value);
    let next: number | null = null;
    if (e.key === "ArrowRight") next = (i + 1) % keys.length;
    else if (e.key === "ArrowLeft") next = (i - 1 + keys.length) % keys.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = keys.length - 1;
    if (next === null) return;
    e.preventDefault();
    const key = keys[next] as BillTabKey;
    onChange(key);
    refs.current.get(key)?.focus();
  };

  return (
    <div role="tablist" aria-label="Filter by status" onKeyDown={onKeyDown} className="flex flex-wrap gap-1">
      {TAB_LABELS.map(([key, label]) => {
        const on = key === value;
        return (
          <button
            key={key}
            ref={(el) => {
              if (el) refs.current.set(key, el);
              else refs.current.delete(key);
            }}
            type="button"
            role="tab"
            id={tabId(key)}
            aria-selected={on}
            aria-controls={TABPANEL_ID}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(key)}
            className={`inline-flex h-8 items-center gap-2 rounded-pill px-3 ${FOCUS_RING} ${
              on ? "bg-text text-body-medium text-primary-contrast" : "text-body text-text-muted hover:bg-surface-sunken hover:text-text"
            }`}
          >
            {label}
            <span className="text-caption opacity-80">{counts[key]}</span>
          </button>
        );
      })}
    </div>
  );
}
