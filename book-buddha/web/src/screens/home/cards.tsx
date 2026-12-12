import type { ReactElement, ReactNode } from "react";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { RetryIcon } from "../../ui/icons.js";

export const CARD = "rounded-lg border border-border bg-surface p-ds-4";
const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

/** A card's own loading state: a status line for screen readers and grey bars. */
export function CardSkeleton({ label, lines = 2 }: { label: string; lines?: number }): ReactElement {
  return (
    <div className={`${CARD} flex flex-col gap-ds-3`}>
      <span role="status" className="sr-only">
        Loading {label}
      </span>
      <div aria-hidden="true" className={`h-3 w-24 ${bar}`} />
      <div aria-hidden="true" className={`h-6 w-40 ${bar}`} />
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} aria-hidden="true" className={`h-3 w-32 ${bar}`} />
      ))}
    </div>
  );
}

/** A card whose figures could not be worked out: fixed plain words (never the server's message) and Retry. */
export function CardError({ label, onRetry }: { label: string; onRetry: () => void }): ReactElement {
  return (
    <div role="group" aria-label={label} className={`${CARD} flex flex-col items-start gap-ds-3`}>
      <h2 className="m-0 text-caption text-text-muted">{label}</h2>
      <p role="alert" className="m-0 text-body text-text">
        These figures could not be loaded just now.
      </p>
      <button
        type="button"
        onClick={onRetry}
        className={`inline-flex h-9 items-center gap-2 rounded-md border border-border-strong bg-surface px-ds-4 text-body-medium shadow-sm hover:bg-surface-sunken ${FOCUS_RING}`}
      >
        <RetryIcon size={16} />
        Retry
      </button>
    </div>
  );
}

export function Card({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <section aria-label={title} className={CARD}>
      <h2 className="m-0 mb-ds-3 text-h3">{title}</h2>
      {children}
    </section>
  );
}
