import type Database from "better-sqlite3";
import { isValidIsoDate } from "../accounting/recurrence.js";
import { AGEING_BANDS, ageingBandIndex } from "./ageing-bands.js";
import { RepositoryValidationError } from "./errors.js";
import { todayOf } from "./ist-date.js";
import { datedStockLayers, type StockLayerDateBasis } from "./stock-layers.js";

/**
 * Session 12, reports 4 and 5: stock ageing and inventory valuation detail.
 *
 * Both are the SAME FIFO replay as `getInventoryValuation` (they call the one `datedStockLayers`),
 * only grouped differently, so each ties to the valuation summary by construction and the tests
 * prove it. Integer paise only; every total is the sum of its own rows.
 *
 * WHAT `asAtDate` DOES (DEF-6). It is the date the stock is AS AT. The FIFO replay keeps only the
 * movements whose business date (invoice, bill, credit note, return, adjustment entry date) is on or
 * before it, in the SAME insertion order, so "as at 1 Oct" shows the lots held on 1 Oct, not today's.
 * A date of today or later (or none) replays everything, exactly as before. Ages are measured from the
 * date too. `futureDatedLayerCount` stays in the output for compatibility and is 0 whenever the date
 * is in the past, because a lot received after the date is no longer in the replay.
 *
 * LEDGER TIE-OUT. `ledgerInventoryPaise` is the Inventory account at the date and `differencePaise` is
 * stock value minus that. Costs are fixed when a movement is INSERTED, so a purchase back-dated behind
 * a later sale leaves the layers and the ledger apart; the difference makes that visible.
 *
 * NO PROJECT OR BUSINESS FILTER, deliberately. A layer has no business dimension (items belong to a
 * company, and `stock_movements.project_id` is a reporting tag that FIFO never reads); inventing one
 * here would be a second idea of which stock belongs to which project. See "Known limitations" in the
 * report definitions.
 */

export interface StockReportFilter {
  readonly asAtDate?: string;
}

export interface StockAgeingBucketTotal {
  /** One of AGEING_BANDS' labels: the same bands the customer and supplier ageing reports use. */
  readonly label: string;
  readonly quantity: number;
  readonly valuePaise: number;
}

export interface StockAgeingRow {
  readonly itemId: string;
  readonly itemName: string;
  readonly unit: string;
  readonly buckets: readonly StockAgeingBucketTotal[];
  readonly quantity: number;
  readonly valuePaise: number;
}

export interface StockAgeingReport {
  readonly asAtDate: string;
  /** Every stock-tracked item, in the order getInventoryValuation lists them, so the two line up row for row. */
  readonly rows: readonly StockAgeingRow[];
  readonly totals: {
    readonly buckets: readonly StockAgeingBucketTotal[];
    readonly quantity: number;
    readonly valuePaise: number;
  };
  /**
   * Layers whose date is only the day the row was inserted (a source-less PURCHASE posts no journal
   * entry, so nothing else dates it). They are in the buckets; this says how much to trust them.
   */
  readonly entryInstantLayerCount: number;
  /** Layers received AFTER `asAtDate`, aged as 0 days. Zero unless an as-at date in the past was asked for. */
  readonly futureDatedLayerCount: number;
  /** The Inventory account balance in the ledger at the as-at date. */
  readonly ledgerInventoryPaise: number;
  /** totals.valuePaise less ledgerInventoryPaise. Not 0 only where a back-dated entry was costed at insertion time. */
  readonly differencePaise: number;
  /** Stock movements no ledger entry could date (dated by their insertion day). */
  readonly entryInstantMovementCount: number;
}

export interface InventoryValuationDetailRow {
  readonly itemId: string;
  readonly itemName: string;
  readonly unit: string;
  readonly movementId: string;
  readonly receivedOn: string;
  readonly dateBasis: StockLayerDateBasis;
  /** Whole days from receivedOn to the as-at date, floored at 0. */
  readonly ageDays: number;
  readonly quantity: number;
  readonly unitCostPaise: number;
  /** quantity x unitCostPaise. */
  readonly valuePaise: number;
  readonly sourceId: string | null;
}

export interface InventoryValuationDetailReport {
  readonly asAtDate: string;
  readonly rows: readonly InventoryValuationDetailRow[];
  readonly totals: { readonly quantity: number; readonly valuePaise: number };
  readonly entryInstantLayerCount: number;
  readonly ledgerInventoryPaise: number;
  readonly differencePaise: number;
  readonly entryInstantMovementCount: number;
}

/** Same rule, same wording as the shared report-filter module's date check. */
function resolveAsAt(db: Database.Database, filter: StockReportFilter): string {
  if (filter.asAtDate === undefined) return todayOf(db);
  if (!isValidIsoDate(filter.asAtDate)) {
    throw new RepositoryValidationError("As-at date must be a real date written as YYYY-MM-DD.");
  }
  return filter.asAtDate;
}

/** Whole calendar days from one YYYY-MM-DD to another, computed in UTC so no clock change can shift a day. */
function daysBetween(fromDate: string, toDate: string): number {
  const toMs = (date: string): number => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return Math.round((toMs(toDate) - toMs(fromDate)) / 86_400_000);
}

/**
 * The Inventory account balance (debits less credits) of every entry dated on or before `asAtDate`.
 * Exported so the valuation summary can show the same tie-out.
 */
export function ledgerInventoryPaise(db: Database.Database, asAtDate: string): number {
  const row = db.prepare(
    `SELECT COALESCE(SUM(jl.debit_paise - jl.credit_paise), 0) AS balance
       FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE jl.account = 'INVENTORY' AND je.entry_date <= ?`,
  ).get(asAtDate) as { balance: number };
  return row.balance;
}

/**
 * Same item list and order as getInventoryValuation, with each item's surviving dated layers.
 * A past as-at date replays only what had happened by then; today, a future date or none replays all.
 */
function stockItemsWithLayers(db: Database.Database, asAtDate: string, filter: StockReportFilter) {
  const replayAsAt = filter.asAtDate !== undefined && asAtDate < todayOf(db) ? asAtDate : undefined;
  const stats = { entryInstantMovements: 0 };
  const items = db
    .prepare("SELECT id, name, unit FROM items WHERE track_stock = 1 ORDER BY name, rowid")
    .all() as Array<{ id: string; name: string; unit: string }>;
  return {
    stats,
    items: items.map((item) => ({ ...item, layers: datedStockLayers(db, item.id, replayAsAt, stats) })),
  };
}

export function stockAgeing(db: Database.Database, filter: StockReportFilter = {}): StockAgeingReport {
  const asAtDate = resolveAsAt(db, filter);
  let entryInstantLayerCount = 0;
  let futureDatedLayerCount = 0;
  const emptyTotals = (): Array<{ quantity: number; valuePaise: number }> => AGEING_BANDS.map(() => ({ quantity: 0, valuePaise: 0 }));
  const grandTotals = emptyTotals();

  const stock = stockItemsWithLayers(db, asAtDate, filter);
  const rows = stock.items.map((item): StockAgeingRow => {
    const itemTotals = emptyTotals();
    for (const layer of item.layers) {
      if (layer.dateBasis === "ENTRY_INSTANT") entryInstantLayerCount += 1;
      const rawAge = daysBetween(layer.receivedOn, asAtDate);
      if (rawAge < 0) futureDatedLayerCount += 1;
      // The bands run from 0 with an open top, so this cannot miss; guarded because a layer silently
      // dropped from an ageing report would break the tie-out to the valuation.
      const index = ageingBandIndex(Math.max(rawAge, 0));
      if (index === -1) throw new RepositoryValidationError(`No ageing band covers ${rawAge} days.`);
      const valuePaise = layer.quantity * layer.unitCostPaise;
      for (const totals of [itemTotals[index], grandTotals[index]]) {
        if (totals === undefined) continue;
        totals.quantity += layer.quantity;
        totals.valuePaise += valuePaise;
      }
    }
    const buckets = AGEING_BANDS.map((band, index): StockAgeingBucketTotal => ({
      label: band.label,
      quantity: itemTotals[index]?.quantity ?? 0,
      valuePaise: itemTotals[index]?.valuePaise ?? 0,
    }));
    return {
      itemId: item.id, itemName: item.name, unit: item.unit, buckets,
      quantity: buckets.reduce((sum, bucket) => sum + bucket.quantity, 0),
      valuePaise: buckets.reduce((sum, bucket) => sum + bucket.valuePaise, 0),
    };
  });

  const totalBuckets = AGEING_BANDS.map((band, index): StockAgeingBucketTotal => ({
    label: band.label,
    quantity: grandTotals[index]?.quantity ?? 0,
    valuePaise: grandTotals[index]?.valuePaise ?? 0,
  }));
  const stockValuePaise = totalBuckets.reduce((sum, bucket) => sum + bucket.valuePaise, 0);
  const ledgerPaise = ledgerInventoryPaise(db, asAtDate);
  return {
    asAtDate,
    rows,
    totals: {
      buckets: totalBuckets,
      quantity: totalBuckets.reduce((sum, bucket) => sum + bucket.quantity, 0),
      valuePaise: totalBuckets.reduce((sum, bucket) => sum + bucket.valuePaise, 0),
    },
    entryInstantLayerCount,
    futureDatedLayerCount,
    ledgerInventoryPaise: ledgerPaise,
    differencePaise: stockValuePaise - ledgerPaise,
    entryInstantMovementCount: stock.stats.entryInstantMovements,
  };
}

export function inventoryValuationDetail(db: Database.Database, filter: StockReportFilter = {}): InventoryValuationDetailReport {
  const asAtDate = resolveAsAt(db, filter);
  const rows: InventoryValuationDetailRow[] = [];
  const stock = stockItemsWithLayers(db, asAtDate, filter);
  for (const item of stock.items) {
    for (const layer of item.layers) {
      rows.push({
        itemId: item.id, itemName: item.name, unit: item.unit,
        movementId: layer.movementId, receivedOn: layer.receivedOn, dateBasis: layer.dateBasis,
        ageDays: Math.max(daysBetween(layer.receivedOn, asAtDate), 0),
        quantity: layer.quantity, unitCostPaise: layer.unitCostPaise,
        valuePaise: layer.quantity * layer.unitCostPaise,
        sourceId: layer.sourceId,
      });
    }
  }
  // Item name, then id (two items may share a name), then oldest first. Plain comparison, not
  // localeCompare, so the order cannot depend on the machine's locale.
  const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
  rows.sort((a, b) =>
    compare(a.itemName, b.itemName) || compare(a.itemId, b.itemId) || compare(a.receivedOn, b.receivedOn) || compare(a.movementId, b.movementId));
  const valuePaise = rows.reduce((sum, row) => sum + row.valuePaise, 0);
  const ledgerPaise = ledgerInventoryPaise(db, asAtDate);
  return {
    asAtDate,
    rows,
    totals: {
      quantity: rows.reduce((sum, row) => sum + row.quantity, 0),
      valuePaise,
    },
    entryInstantLayerCount: rows.filter((row) => row.dateBasis === "ENTRY_INSTANT").length,
    ledgerInventoryPaise: ledgerPaise,
    differencePaise: valuePaise - ledgerPaise,
    entryInstantMovementCount: stock.stats.entryInstantMovements,
  };
}
