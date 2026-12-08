import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatDate, formatRupees, parseRupees } from "../../lib/format.js";
import { CloseIcon, PlusIcon, RetryIcon } from "../../ui/icons.js";
import { ITEM_QUERY_KEYS, useItems, type ItemRow } from "../items/api.js";
import {
  confirmationOf,
  messageOf,
  reverseStockMovement,
  saveStockMovement,
  useStockMovements,
  type ConfirmFlags,
  type StockMovement,
} from "./api.js";
import { AmountBox } from "@/components/ui/amount-box";
import { SectionCard, StatusChip, TD, TDR, TH, THR } from "./fields.js";
import { useWriter } from "./writer.js";

interface Row {
  key: number;
  itemId: string;
  quantity: string;
  cost: string;
}

type RowErrors = { item?: string; quantity?: string; cost?: string };

let nextKey = 1;
const blankRow = (): Row => ({ key: nextKey++, itemId: "", quantity: "", cost: "" });

const QUANTITY_ERROR = "Enter a whole number above zero, like 300.";
const COST_ERROR = "Enter a cost in rupees, like 100 or 20.50. Zero is fine; it can't be negative.";

/** Typed quantity -> a whole number above zero, or null. */
function parseQuantity(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export interface StockLine {
  key: number;
  itemId: string;
  quantity: number;
  unitCostPaise: number;
}

/**
 * Typed rows -> the movements to send. A completely blank row is skipped; a half-filled, bad or duplicate
 * row is reported in `errors` and left out. Integer paise throughout.
 */
export function buildStockLines(rows: readonly Row[]): { lines: StockLine[]; errors: Record<number, RowErrors> } {
  const lines: StockLine[] = [];
  const errors: Record<number, RowErrors> = {};
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.itemId === "" && row.quantity.trim() === "" && row.cost.trim() === "") continue;
    const problem: RowErrors = {};
    if (row.itemId === "") problem.item = "Pick an item.";
    else if (seen.has(row.itemId)) problem.item = "This item is already in another row. Use one row per item.";
    const quantity = parseQuantity(row.quantity);
    if (quantity === null) problem.quantity = QUANTITY_ERROR;
    const cost = parseRupees(row.cost);
    if (cost === null) problem.cost = COST_ERROR;
    if (row.itemId !== "") seen.add(row.itemId);
    if (quantity === null || cost === null || problem.item !== undefined) {
      errors[row.key] = problem;
      continue;
    }
    lines.push({ key: row.key, itemId: row.itemId, quantity, unitCostPaise: cost });
  }
  return { lines, errors };
}

function ReverseStock({ id, what }: { id: string; what: string }): ReactElement {
  const writer = useWriter();
  const qc = useQueryClient();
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
              This takes the stock back out and cancels the amount in Inventory and Opening Balance Equity. The original stays on record. If some
              of it has already been sold or written down, the reversal is refused and you will be told why.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={writer.busy}
              onClick={() => {
                setOpen(false);
                writer.run({
                  send: async () => {
                    try {
                      await reverseStockMovement(id, "Opening stock entered wrongly");
                    } finally {
                      for (const k of ITEM_QUERY_KEYS) void qc.invalidateQueries({ queryKey: k });
                    }
                  },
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

export function StockTab({
  businessId,
  companyId,
  requireDate,
  dateReady,
}: {
  businessId: string;
  companyId: string | null;
  requireDate: () => string | null;
  /** True when the opening date above is set and readable. */
  dateReady: boolean;
}): ReactElement {
  const writer = useWriter();
  const qc = useQueryClient();
  const items = useItems(companyId);
  const movements = useStockMovements();
  const [rows, setRows] = useState<Row[]>(() => [blankRow()]);
  const [shown, setShown] = useState(false);
  const sending = useRef(false);

  const allItems = useMemo(() => items.data ?? [], [items.data]);
  const byId = useMemo(() => new Map(allItems.map((i) => [i.id, i])), [allItems]);
  const tracked = useMemo(() => allItems.filter((i) => i.trackStock && i.active), [allItems]);
  const built = buildStockLines(rows);
  const anyTyped = rows.some((r) => r.itemId !== "" || r.quantity.trim() !== "" || r.cost.trim() !== "");
  const noTracked = items.data !== undefined && tracked.length === 0;

  const update = (key: number, patch: Partial<Row>): void =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const refreshItems = (): void => {
    for (const k of ITEM_QUERY_KEYS) void qc.invalidateQueries({ queryKey: k });
  };

  const save = (): void => {
    setShown(true);
    if (Object.keys(built.errors).length > 0 || built.lines.length === 0) return;
    const occurredOn = requireDate();
    if (occurredOn === null) return;
    const batch = built.lines;
    const saved = new Set<number>();
    const nameOf = (itemId: string): string => byId.get(itemId)?.name ?? "This item";
    writer.run({
      confirmNote: batch.length > 1 ? "This one confirmation covers all the rows." : undefined,
      send: async (flags: ConfirmFlags) => {
        if (sending.current) return;
        sending.current = true;
        try {
          for (const line of batch) {
            if (saved.has(line.key)) continue;
            try {
              await saveStockMovement({
                itemId: line.itemId,
                quantity: line.quantity,
                unitCostPaise: line.unitCostPaise,
                movementType: "OPENING",
                businessId,
                occurredOn,
                ...flags,
              });
            } catch (e) {
              if (confirmationOf(e) !== null) throw e;
              if (saved.size === 0) throw new Error(`${nameOf(line.itemId)} was not saved: ${messageOf(e)}`);
              throw new Error(`${saved.size} of ${batch.length} saved. ${nameOf(line.itemId)} was not saved: ${messageOf(e)}`);
            }
            // Saved: take it out of the grid at once so it can never be sent again.
            saved.add(line.key);
            setRows((prev) => prev.filter((r) => r.key !== line.key));
          }
        } finally {
          sending.current = false;
          if (saved.size > 0) {
            setRows((prev) => (prev.length === 0 ? [blankRow()] : prev));
            refreshItems();
          }
        }
      },
      onDone: () => {
        setRows([blankRow()]);
        setShown(false);
      },
      doneText: "Saved.",
    });
  };

  // What the list shows: opening rows only, each marked when a reversal points back at it.
  const reversedIds = useMemo(
    () => new Set((movements.data ?? []).filter((m) => m.movementType === "ADJUSTMENT_REVERSAL" && m.sourceId !== null).map((m) => m.sourceId)),
    [movements.data],
  );
  const openingRows: StockMovement[] = useMemo(
    () => (movements.data ?? []).filter((m) => m.movementType === "OPENING"),
    [movements.data],
  );

  const itemOptions = (current: string): ItemRow[] => {
    const picked = byId.get(current);
    return picked !== undefined && !tracked.some((t) => t.id === picked.id) ? [...tracked, picked] : tracked;
  };

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <SectionCard title="Books and items on hand" hint="Pick each item and type how many you had, and what each one cost, on the opening date.">
        {!dateReady && (
          <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
            Set the opening date above first.
          </p>
        )}
        {items.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-ds-3 text-body">
            <span>Couldn't load the items.</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void items.refetch()}>
              <RetryIcon size={16} />
              Try again
            </Button>
          </div>
        ) : noTracked ? (
          <p className="text-body text-text-muted">
            {"No stock-tracked items yet. "}
            <Link to="/items/new" className="text-primary underline">
              Add an item
            </Link>
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-ds-3" aria-label="Opening stock rows">
              {rows.map((row, i) => {
                const err = shown ? built.errors[row.key] : undefined;
                const item = byId.get(row.itemId);
                const q = parseQuantity(row.quantity);
                const c = parseRupees(row.cost);
                const value = q !== null && c !== null ? `₹${formatRupees(q * c)}` : "—";
                return (
                  <li key={row.key} className="flex flex-wrap items-start gap-ds-3">
                    <div className="flex min-w-[220px] flex-1 flex-col gap-1">
                      <label htmlFor={`op-stock-item-${row.key}`} className="sr-only">{`Item ${i + 1}`}</label>
                      <Select
                        id={`op-stock-item-${row.key}`}
                        value={row.itemId}
                        disabled={items.data === undefined}
                        onChange={(e) => update(row.key, { itemId: e.target.value })}
                        aria-invalid={err?.item !== undefined}
                      >
                        <option value="">{items.data === undefined ? "Loading…" : "Select an item…"}</option>
                        {itemOptions(row.itemId).map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </Select>
                      {err?.item !== undefined && <p className="text-small text-danger">{err.item}</p>}
                    </div>
                    <div className="flex w-[160px] flex-col gap-1">
                      <label htmlFor={`op-stock-qty-${row.key}`} className="sr-only">{`Quantity for row ${i + 1}`}</label>
                      <div className="flex items-center gap-ds-2">
                        <Input
                          id={`op-stock-qty-${row.key}`}
                          type="text"
                          inputMode="numeric"
                          value={row.quantity}
                          onChange={(e) => update(row.key, { quantity: e.target.value })}
                          aria-invalid={err?.quantity !== undefined}
                          className="text-right tabular-nums"
                        />
                        {item !== undefined && <span className="whitespace-nowrap text-small text-text-muted">{item.unit}</span>}
                      </div>
                      {err?.quantity !== undefined && <p className="text-small text-danger">{err.quantity}</p>}
                    </div>
                    <AmountBox
                      id={`op-stock-cost-${row.key}`}
                      label={`Unit cost for row ${i + 1}`}
                      hideLabel
                      value={row.cost}
                      onChange={(v) => update(row.key, { cost: v })}
                      error={err?.cost}
                    />
                    <p aria-label={`Value for row ${i + 1}`} className="flex h-9 min-w-[130px] items-center justify-end text-body tabular-nums">
                      {value}
                    </p>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove row ${i + 1}`}
                      disabled={rows.length === 1 && !anyTyped}
                      onClick={() => setRows((prev) => (prev.length === 1 ? [blankRow()] : prev.filter((r) => r.key !== row.key)))}
                    >
                      <CloseIcon size={16} />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div>
              <Button type="button" variant="outline" onClick={() => setRows((prev) => [...prev, blankRow()])}>
                <PlusIcon size={16} />
                Add row
              </Button>
            </div>
            <p className="border-t border-border pt-ds-4 text-body text-text-muted">
              {dateReady
                ? "This adds the stock to Inventory and the same amount to Opening Balance Equity, dated the opening date above."
                : "This adds the stock to Inventory and the same amount to Opening Balance Equity, dated the opening date."}
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={save} disabled={writer.busy || !dateReady} className="min-w-[96px]">
                {writer.busy ? "Saving…" : "Save opening stock"}
              </Button>
            </div>
          </>
        )}
      </SectionCard>

      <SectionCard title="Recorded opening stock">
        <p className="text-small text-text-muted">Shows opening stock recorded for all businesses.</p>
        {movements.isPending ? (
          <p role="status" className="text-body text-text-muted">
            Loading opening stock…
          </p>
        ) : movements.isError ? (
          <div role="alert" className="flex flex-wrap items-center gap-ds-3 text-body">
            <span>Couldn't load the recorded opening stock.</span>
            <Button type="button" variant="outline" size="sm" onClick={() => void movements.refetch()}>
              <RetryIcon size={16} />
              Try again
            </Button>
          </div>
        ) : openingRows.length === 0 ? (
          <p className="text-body text-text-muted">No opening stock recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse" aria-label="Recorded opening stock">
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className={TH}>Item</th>
                  <th scope="col" className={THR}>Quantity</th>
                  <th scope="col" className={THR}>Unit cost</th>
                  <th scope="col" className={THR}>Value</th>
                  <th scope="col" className={TH}>Recorded on</th>
                  <th scope="col" className={TH}>Status</th>
                  <th scope="col" className={THR}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {openingRows.map((m) => {
                  const item = byId.get(m.itemId);
                  const reversed = reversedIds.has(m.id);
                  return (
                    <tr key={m.id} className="border-b border-border">
                      <td className={TD}>{item?.name ?? "Unknown item"}</td>
                      <td className={TDR}>{`${m.quantityDelta}${item !== undefined ? ` ${item.unit}` : ""}`}</td>
                      <td className={TDR}>{`₹${formatRupees(m.unitCostPaise)}`}</td>
                      <td className={TDR}>{`₹${formatRupees(m.quantityDelta * m.unitCostPaise)}`}</td>
                      <td className={TD}>{formatDate(m.occurredAt)}</td>
                      <td className={TD}>
                        <StatusChip reversed={reversed} />
                      </td>
                      <td className={TDR}>{!reversed && <ReverseStock id={m.id} what={`opening stock of ${item?.name ?? "this item"}`} />}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
