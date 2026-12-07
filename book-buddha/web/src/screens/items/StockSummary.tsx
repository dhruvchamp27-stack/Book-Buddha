import type { ReactElement, ReactNode } from "react";
import { formatRupees } from "../../lib/format.js";
import { useLowStock, useStock, type ItemRow } from "./api.js";

export const PANEL = "rounded-md border border-border bg-surface p-ds-6 shadow-md";
const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

export function Chip({ tone, hollow, children }: { tone: string; hollow?: boolean; children: ReactNode }): ReactElement {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${tone}`}>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${hollow === true ? "border-[1.5px] border-current" : "bg-current"}`} />
      {children}
    </span>
  );
}

function Figure({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="flex items-baseline justify-between gap-ds-3 border-b border-border py-ds-2 last:border-b-0">
      <dt className="text-small text-text-muted">{label}</dt>
      <dd className="text-right text-body-medium tabular-nums">{children}</dd>
    </div>
  );
}

/**
 * "Stock on hand" for an item that is tracked. Every figure is what the server says
 * (GET /inventory/stock and GET /reports/low-stock); nothing is added up here.
 */
export function StockSummary({ item }: { item: ItemRow }): ReactElement {
  const stock = useStock();
  const low = useLowStock();

  let body: ReactElement;
  if (stock.isPending || low.isPending) {
    body = (
      <div aria-hidden="true" className="flex flex-col gap-ds-3 pt-ds-2">
        <span role="status" className="sr-only">
          Loading stock
        </span>
        <div className={`h-4 w-full ${bar}`} />
        <div className={`h-4 w-2/3 ${bar}`} />
        <div className={`h-4 w-1/2 ${bar}`} />
      </div>
    );
  } else if (stock.isError || low.isError) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-ds-2 text-body">
        <p className="text-text-muted">Couldn't load the stock figures just now.</p>
        <button
          type="button"
          className="rounded-md border border-border-strong bg-surface px-ds-3 py-1 text-body-medium shadow-sm hover:bg-surface-sunken"
          onClick={() => {
            void stock.refetch();
            void low.refetch();
          }}
        >
          Retry
        </button>
      </div>
    );
  } else {
    const row = stock.data.find((r) => r.itemId === item.id);
    const isLow = low.data.some((r) => r.itemId === item.id);
    body =
      row === undefined ? (
        <p className="text-body text-text-muted">No stock has been recorded for this item yet.</p>
      ) : (
        <dl>
          <Figure label="Quantity on hand">{`${row.quantity} ${row.unit}`}</Figure>
          <Figure label="Stock value">₹{formatRupees(row.valuePaise)}</Figure>
          <Figure label="Reorder level">
            {item.reorderThreshold === null ? "Not set" : `${item.reorderThreshold} ${item.unit}`}
          </Figure>
          {isLow && (
            <div className="pt-ds-3">
              <Chip tone="bg-warning-tint text-warning">Low stock</Chip>
            </div>
          )}
        </dl>
      );
  }

  return (
    <section aria-labelledby="stock-on-hand" className={PANEL}>
      <h2 id="stock-on-hand" className="mb-ds-3 text-h2">
        Stock on hand
      </h2>
      {body}
    </section>
  );
}

/** Side panel when the item is saved but does not count stock. */
export function NotTrackedPanel(): ReactElement {
  return (
    <section aria-labelledby="stock-not-tracked" className={PANEL}>
      <h2 id="stock-not-tracked" className="mb-ds-2 text-h2">
        Stock is not tracked for this item
      </h2>
      <p className="text-body text-text-muted">
        Track stock is chosen when an item is created, so there are no stock figures to show here.
      </p>
    </section>
  );
}

/** Side panel on the new-item form. */
export function StockHelpPanel(): ReactElement {
  return (
    <section aria-labelledby="stock-help" className={PANEL}>
      <h2 id="stock-help" className="mb-ds-2 text-h2">
        How stock comes in
      </h2>
      <p className="text-body text-text-muted">
        Stock is added by a purchase bill, by opening stock, or by a stock adjustment. It is never typed on this page.
      </p>
      <p className="mt-ds-2 text-body text-text-muted">
        Track stock is chosen now and cannot be changed later.
      </p>
    </section>
  );
}
