import type { ReactElement } from "react";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { PlusIcon, RetryIcon, WarningIcon } from "../../ui/icons.js";

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

export function ItemSkeleton(): ReactElement {
  return (
    <div>
      <span role="status" className="sr-only">
        Loading items
      </span>
      <div aria-hidden="true" className="flex flex-col gap-ds-3 border-b border-border p-ds-4">
        <div className="flex gap-1">
          {Array.from({ length: 3 }, (_, i) => (
            <div key={i} className={`h-8 w-24 rounded-pill ${bar}`} />
          ))}
        </div>
        <div className={`h-9 w-[300px] rounded-md ${bar}`} />
      </div>
      <div aria-hidden="true">
        <div className="h-9 border-b border-border bg-surface-sunken" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex h-10 items-center gap-ds-4 border-b border-border px-ds-3">
            <div className={`h-3 flex-1 ${bar}`} />
            <div className={`h-3 w-16 ${bar}`} />
            <div className={`h-3 w-24 ${bar}`} />
            <div className={`h-3 w-24 ${bar}`} />
            <div className={`h-5 w-16 rounded-pill ${bar}`} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ItemFirstTimeEmpty({ onNew }: { onNew: () => void }): ReactElement {
  return (
    <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
      <h2 className="text-h2">No items yet</h2>
      <p className="text-body text-text-muted">
        Items are the books and products you sell. Add one and you can put it on an invoice.
      </p>
      <button
        type="button"
        onClick={onNew}
        className={`inline-flex h-9 items-center gap-2 rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}
      >
        <PlusIcon size={16} />
        Add your first item
      </button>
    </div>
  );
}

export function ItemLoadError({ onRetry, retriedBefore }: { onRetry: () => void; retriedBefore: boolean }): ReactElement {
  return (
    <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-full bg-danger-tint text-danger">
        <WarningIcon size={20} className="size-7" />
      </div>
      <h2 className="text-h2">Couldn't load your items</h2>
      <p className="text-body text-text-muted">
        Your items are safe. Book Buddha couldn't read them just now. Check that the app is still running on this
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
        className={`inline-flex h-9 items-center gap-2 rounded-md border border-border-strong bg-surface px-ds-4 text-body-medium shadow-sm hover:bg-surface-sunken ${FOCUS_RING}`}
      >
        <RetryIcon size={16} />
        Try again
      </button>
    </div>
  );
}

/** Items exist but the search or a filter shows none. */
export function ItemNoMatch({
  search,
  onClearSearch,
  onClearFilters,
}: {
  search: string;
  onClearSearch: () => void;
  /** Back to Active + All items + low stock off. */
  onClearFilters: () => void;
}): ReactElement {
  const button = `inline-flex h-7 items-center rounded-md px-ds-3 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`;
  const q = search.trim();
  return (
    <div className="flex h-[160px] flex-col items-center justify-center gap-ds-2 text-body text-text-muted">
      {q !== "" ? (
        <>
          <p>{`No items match “${q}”.`}</p>
          <button type="button" onClick={onClearSearch} className={button}>
            Clear search
          </button>
        </>
      ) : (
        <>
          <p>No items match these filters.</p>
          <button type="button" onClick={onClearFilters} className={button}>
            Show all items
          </button>
        </>
      )}
    </div>
  );
}
