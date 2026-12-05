import type { ReactElement } from "react";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { ComingSoon } from "../../ui/ComingSoon.js";
import { PlusIcon, RetryIcon, UploadIcon, WarningIcon } from "../../ui/icons.js";

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

/** Skeleton: tab row, filter row and eight rows, all marked hidden; a status line tells screen readers. */
export function ListSkeleton(): ReactElement {
  return (
    <div>
      <span role="status" className="sr-only">
        Loading invoices
      </span>
      <div aria-hidden="true" className="flex flex-col gap-ds-3 border-b border-border p-ds-4">
        <div className="flex gap-1">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className={`h-8 w-24 rounded-pill ${bar}`} />
          ))}
        </div>
        <div className={`h-9 w-[300px] rounded-md ${bar}`} />
      </div>
      <div aria-hidden="true">
        <div className="h-9 border-b border-border bg-surface-sunken" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex h-10 items-center gap-ds-4 border-b border-border px-ds-3">
            <div className={`h-3 w-4 ${bar}`} />
            <div className={`h-3 w-20 ${bar}`} />
            <div className={`h-3 w-28 ${bar}`} />
            <div className={`h-3 flex-1 ${bar}`} />
            <div className={`h-3 w-20 ${bar}`} />
            <div className={`h-3 w-20 ${bar}`} />
            <div className={`h-3 w-20 ${bar}`} />
            <div className={`h-5 w-16 rounded-pill ${bar}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

/** First-time empty: no invoices at all (not "none match"). */
export function FirstTimeEmpty({ onNew }: { onNew: () => void }): ReactElement {
  return (
    <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
      <div className="flex size-24 items-center justify-center rounded-md bg-primary-tint text-primary">
        <svg
          viewBox="0 0 64 64"
          aria-hidden="true"
          focusable="false"
          className="size-14 fill-none stroke-current stroke-2 [stroke-linecap:round] [stroke-linejoin:round]"
        >
          <path d="M18 8h20l10 10v38H18z" />
          <path d="M38 8v10h10" />
          <path d="M25 30h16M25 38h16M25 46h9" />
          <circle cx="46" cy="48" r="9" fill="var(--primary-tint)" />
          <path d="M46 44v8M42 48h8" />
        </svg>
      </div>
      <h2 className="text-h2">No invoices yet</h2>
      <p className="text-body text-text-muted">
        Invoices you raise will appear here, with what has been paid and what is still owed. An invoice needs a customer
        and at least one item, and you can add both while you write it.
      </p>
      <div className="flex flex-wrap items-center justify-center gap-ds-2">
        <button
          type="button"
          onClick={onNew}
          className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-strong text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
        >
          <PlusIcon size={16} />
          New invoice
        </button>
        <ComingSoon label="Import from Excel" icon={<UploadIcon size={16} />} className="border border-border" />
      </div>
      <p className="text-small text-text-muted">The summary boxes and filters appear after your first invoice.</p>
    </div>
  );
}

/** The list could not be loaded. Fixed words, never the server's message. */
export function LoadError({ onRetry, retriedBefore }: { onRetry: () => void; retriedBefore: boolean }): ReactElement {
  return (
    <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-danger-tint text-danger">
        <WarningIcon size={20} className="size-7" />
      </div>
      <h2 className="text-h2">Couldn't load your invoices</h2>
      <p className="text-body text-text-muted">
        Your invoices are safe. Book Buddha couldn't read them just now. Check that the app is still running on this
        computer, then try again.
      </p>
      {retriedBefore && (
        <p className="text-small text-danger">
          Still not working. If this keeps happening, restart Book Buddha. Nothing you saved will be lost.
        </p>
      )}
      <button
        type="button"
        onClick={onRetry}
        className={`inline-flex h-9 items-center gap-2 rounded-md border border-border-strong bg-surface px-ds-4 text-body-strong shadow-sm hover:bg-surface-sunken ${FOCUS_RING}`}
      >
        <RetryIcon size={16} />
        Try again
      </button>
    </div>
  );
}

/** Some invoices exist but the tab or search shows none. */
export function NoMatch({ onClear }: { onClear: () => void }): ReactElement {
  return (
    <div className="flex h-[160px] flex-col items-center justify-center gap-ds-2 text-body text-text-muted">
      <p>No invoices match these filters.</p>
      <button
        type="button"
        onClick={onClear}
        className={`inline-flex h-7 items-center rounded-md px-ds-3 text-small font-bold text-primary hover:bg-primary-tint ${FOCUS_RING}`}
      >
        Clear filters
      </button>
    </div>
  );
}
