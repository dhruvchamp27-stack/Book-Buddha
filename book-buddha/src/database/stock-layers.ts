import type Database from "better-sqlite3";
import { istDateOf } from "./ist-date.js";

/**
 * Where a layer's `receivedOn` came from, so a report can say how firm the date is.
 *   BILL           the posted entry date of the purchase bill that brought the goods in;
 *   JOURNAL        the entry date of the stock movement's own journal entry (OPENING / ADJUSTMENT);
 *   CREDIT_NOTE    goods returned by a customer (SALE_REVERSAL): the entry date of the credit note;
 *   ENTRY_INSTANT  nothing dated the layer, so it is the IST date the row was INSERTED. Left for
 *                  the one genuine hole, a source-less PURCHASE (it posts no journal entry), so the
 *                  fallback count a report shows means something.
 */
export type StockLayerDateBasis = "BILL" | "JOURNAL" | "CREDIT_NOTE" | "ENTRY_INSTANT";

export interface DatedStockLayer {
  /** stock_movements.id of the movement that created the layer. */
  movementId: string;
  /** Mutated while the replay consumes it; what is returned is what survives. */
  quantity: number;
  unitCostPaise: number;
  sourceId: string | null;
  /** YYYY-MM-DD. A LABEL ONLY: FIFO order never looks at it. */
  receivedOn: string;
  dateBasis: StockLayerDateBasis;
}

/**
 * The surviving FIFO lots of one item, each carrying the date it should AGE from.
 *
 * THE REPLAY IS MOVED, NOT CHANGED. It used to live in AccountingRepository.getStockLayers and
 * everything that costs stock (invoicing, credit notes, bill cancellation, purchase returns,
 * valuation) still reads it through there, so its behaviour must be exactly what it was:
 * every positive movement opens a lot; PURCHASE_REVERSAL takes goods out of that purchase's OWN lot
 * (same source and cost), never the oldest; everything else consumes oldest-first.
 *
 * ORDER IS SACRED. `ORDER BY occurred_at, rowid` is what FIFO means here. `receivedOn` is NOT used
 * to sort anything: a back-dated opening layer must keep its place in the queue, otherwise COGS
 * already posted would be silently re-measured (addStockMovement's own comment explains why
 * `occurred_at` stays the insertion instant).
 *
 * WHY A SEPARATE DATE AT ALL. `occurred_at` is when the row was inserted, so ageing from it would
 * call opening stock entered today "today's stock", which is the one thing an ageing report must
 * not do. The dates are therefore looked up from the ledger - one query per kind for the whole item,
 * not one per lot.
 */
export function datedStockLayers(
  db: Database.Database, itemId: string, asAtDate?: string, stats?: { entryInstantMovements: number },
): DatedStockLayer[] {
  const allRows = db.prepare(
    "SELECT id, source_id, movement_type, quantity_delta, unit_cost_paise, occurred_at FROM stock_movements WHERE item_id = ? ORDER BY occurred_at, rowid",
  ).all(itemId) as Array<{
    id: string; source_id: string | null; movement_type: string; quantity_delta: number; unit_cost_paise: number; occurred_at: string;
  }>;

  // A purchase is dated by its bill. Joining purchase_bills means a PURCHASE whose source_id is not
  // a bill (a source-less one, or a stray id) is simply absent from the map and falls through to
  // ENTRY_INSTANT rather than being given a date nothing supports. MIN(entry_date) over the
  // non-reversal entries, as salesByItem does, so a cancelled bill's reversal never moves it.
  const billDates = new Map(
    (db.prepare(
      `SELECT pb.id AS bill_id, MIN(je.entry_date) AS entry_date
         FROM purchase_bills pb
         JOIN journal_entries je ON je.source_id = pb.id AND je.source_type = 'PURCHASE_BILL' AND je.is_reversal = 0
        WHERE pb.id IN (SELECT source_id FROM stock_movements WHERE item_id = ? AND movement_type = 'PURCHASE' AND source_id IS NOT NULL)
        GROUP BY pb.id`,
    ).all(itemId) as Array<{ bill_id: string; entry_date: string }>).map((row) => [row.bill_id, row.entry_date] as const),
  );
  // Hand-entered stock is dated by its own journal entry, whose id is derived from the movement id
  // (addStockMovement and the backfill both write `je-stock-movement-<id>`).
  const journalDates = new Map(
    (db.prepare(
      `SELECT sm.id AS movement_id, je.entry_date AS entry_date
         FROM stock_movements sm
         JOIN journal_entries je ON je.id = 'je-stock-movement-' || sm.id
        WHERE sm.item_id = ? AND sm.movement_type IN ('OPENING', 'ADJUSTMENT')`,
    ).all(itemId) as Array<{ movement_id: string; entry_date: string }>).map((row) => [row.movement_id, row.entry_date] as const),
  );

  // A returned-goods layer carries the CREDIT NOTE's id in source_id, but the note's journal entry
  // carries the INVOICE's id in its source_id - a deliberate asymmetry in this codebase. So match on
  // the entry's own id (`je-credit-note-<note id>`), never on its source_id.
  const creditNoteDates = new Map(
    (db.prepare(
      `SELECT sm.id AS movement_id, je.entry_date AS entry_date
         FROM stock_movements sm
         JOIN journal_entries je ON je.id = 'je-credit-note-' || sm.source_id
        WHERE sm.item_id = ? AND sm.movement_type = 'SALE_REVERSAL' AND sm.source_id IS NOT NULL`,
    ).all(itemId) as Array<{ movement_id: string; entry_date: string }>).map((row) => [row.movement_id, row.entry_date] as const),
  );

  // Goods put BACK by reversing a write-down open a new lot at the end of the queue; the lot is dated
  // by the reversal's own journal entry, whose id is derived from the write-down id every one of
  // those rows carries in source_id (reverseStockMovement writes `je-stock-writedown-<id>-reversal`).
  const writedownReversalDates = new Map(
    (db.prepare(
      `SELECT sm.id AS movement_id, je.entry_date AS entry_date
         FROM stock_movements sm
         JOIN journal_entries je ON je.id = 'je-stock-writedown-' || sm.source_id || '-reversal'
        WHERE sm.item_id = ? AND sm.movement_type = 'ADJUSTMENT_REVERSAL' AND sm.quantity_delta > 0 AND sm.source_id IS NOT NULL`,
    ).all(itemId) as Array<{ movement_id: string; entry_date: string }>).map((row) => [row.movement_id, row.entry_date] as const),
  );

  const dateOf = (row: (typeof allRows)[number]): { receivedOn: string; dateBasis: StockLayerDateBasis } => {
    if (row.movement_type === "ADJUSTMENT_REVERSAL") {
      const reversalDate = writedownReversalDates.get(row.id);
      if (reversalDate !== undefined) return { receivedOn: reversalDate, dateBasis: "JOURNAL" };
    }
    if (row.movement_type === "PURCHASE" && row.source_id !== null) {
      const billDate = billDates.get(row.source_id);
      if (billDate !== undefined) return { receivedOn: billDate, dateBasis: "BILL" };
    }
    if (row.movement_type === "OPENING" || row.movement_type === "ADJUSTMENT") {
      const journalDate = journalDates.get(row.id);
      if (journalDate !== undefined) return { receivedOn: journalDate, dateBasis: "JOURNAL" };
    }
    if (row.movement_type === "SALE_REVERSAL") {
      const noteDate = creditNoteDates.get(row.id);
      if (noteDate !== undefined) return { receivedOn: noteDate, dateBasis: "CREDIT_NOTE" };
    }
    return { receivedOn: istDateOf(row.occurred_at), dateBasis: "ENTRY_INSTANT" };
  };

  // Ids of the credit notes that returned THIS item, read once and only when a negative SALE row needs them.
  let creditNoteIds: Set<string> | undefined;
  const isCreditNoteId = (id: string): boolean => {
    creditNoteIds ??= new Set((db.prepare(
      "SELECT DISTINCT source_id FROM stock_movements WHERE item_id = ? AND movement_type = 'SALE_REVERSAL' AND source_id IN (SELECT id FROM credit_notes)",
    ).all(itemId) as Array<{ source_id: string }>).map((r) => r.source_id));
    return creditNoteIds.has(id);
  };

  // DEF-6. Only with a date: keep the movements that had HAPPENED by then, in the SAME order. Without
  // one nothing is filtered or looked up, so every costing path (which never passes a date) is untouched.
  const businessDateOf = asAtDate === undefined ? undefined : movementDateResolver(db, itemId, allRows, stats);
  const rows = businessDateOf === undefined || asAtDate === undefined ? allRows : allRows.filter(
    (row) => businessDateOf(row, dateOf(row)) <= asAtDate,
  );

  const layers: DatedStockLayer[] = [];
  for (const row of rows) {
    if (row.quantity_delta > 0) {
      layers.push({
        movementId: row.id, quantity: row.quantity_delta, unitCostPaise: row.unit_cost_paise, sourceId: row.source_id, ...dateOf(row),
      });
      continue;
    }
    let remaining = Math.abs(row.quantity_delta);
    if (row.movement_type === "ADJUSTMENT_REVERSAL") {
      // A NEGATIVE reversal undoes ONE hand-entered movement, so it takes THAT movement's own lot
      // out, matched by the movement id it carries in source_id - never the oldest lot, and never
      // by cost (two lots can share a cost). reverseStockMovement refuses unless the lot is whole.
      for (const layer of layers) {
        if (remaining === 0) break;
        if (layer.movementId !== row.source_id) continue;
        const removed = Math.min(remaining, layer.quantity);
        layer.quantity -= removed;
        remaining -= removed;
      }
      for (let index = layers.length - 1; index >= 0; index -= 1) {
        if (layers[index]?.quantity === 0) layers.splice(index, 1);
      }
      continue;
    }
    if (row.movement_type === "PURCHASE_REVERSAL") {
      // Removes this purchase's own lot (same source and cost), never the oldest lot.
      for (const layer of layers) {
        if (remaining === 0) break;
        if (layer.sourceId !== row.source_id || layer.unitCostPaise !== row.unit_cost_paise) continue;
        const removed = Math.min(remaining, layer.quantity);
        layer.quantity -= removed;
        remaining -= removed;
      }
      for (let index = layers.length - 1; index >= 0; index -= 1) {
        if (layers[index]?.quantity === 0) layers.splice(index, 1);
      }
      continue;
    }
    if (row.movement_type === "SALE" && row.source_id !== null && isCreditNoteId(row.source_id)) {
      // D5. cancelCreditNote sends a note's goods out again as a negative SALE carrying the NOTE's
      // id. It takes the note's OWN returned lot first (same source and cost), exactly like a
      // purchase return leaves from its bill's lot; only a remainder falls through to oldest-first.
      // An ordinary sale carries an INVOICE id, which is never a credit note id, so it never lands here.
      for (const layer of layers) {
        if (remaining === 0) break;
        if (layer.sourceId !== row.source_id || layer.unitCostPaise !== row.unit_cost_paise) continue;
        const removed = Math.min(remaining, layer.quantity);
        layer.quantity -= removed;
        remaining -= removed;
      }
      for (let index = layers.length - 1; index >= 0; index -= 1) {
        if (layers[index]?.quantity === 0) layers.splice(index, 1);
      }
    }
    while (remaining > 0 && layers.length > 0) {
      const layer = layers[0];
      if (layer === undefined) break;
      const consumed = Math.min(remaining, layer.quantity);
      layer.quantity -= consumed;
      remaining -= consumed;
      if (layer.quantity === 0) layers.shift();
    }
  }
  return layers;
}

type MovementRow = {
  id: string; source_id: string | null; movement_type: string; quantity_delta: number; unit_cost_paise: number; occurred_at: string;
};

/**
 * DEF-6. The BUSINESS day each movement of one item happened on, for "stock as at a date".
 *
 * Inflows keep the date `receivedOn` already uses (bill / journal / credit note). Outflows and the
 * undo rows are dated from the ledger entry that posted them, looked up by the entry ids the
 * repository derives from the movement's source id:
 *   SALE            the invoice's entry date; a negative SALE carrying a CREDIT NOTE id (the note was
 *                   cancelled) is dated by `je-credit-note-cancel-<note>`;
 *   SALE_REVERSAL   the credit note's entry (as today) or, when an invoice was cancelled, that
 *                   invoice's reversal entry;
 *   PURCHASE_REVERSAL / the PURCHASE that restores a cancelled return: the purchase return's entry (or
 *                   its reversal), or the bill's cancellation entry. A return stamps the BILL's id, so
 *                   when a bill has several the entry posted closest in time to the movement is used;
 *   ADJUSTMENT_OUT / ADJUSTMENT_REVERSAL   `je-stock-writedown-<id>` / `je-stock-movement-<id>-reversal`.
 * A movement no entry can date (a zero-value adjustment posts none) is dated by the IST day it was
 * inserted, and counted in `stats.entryInstantMovements`.
 *
 * Returns a function; every lookup is one query per kind for the whole item, never one per row.
 */
function movementDateResolver(
  db: Database.Database, itemId: string, rows: readonly MovementRow[], stats: { entryInstantMovements: number } | undefined,
): (row: MovementRow, base: { receivedOn: string; dateBasis: StockLayerDateBasis }) => string {

  const pairs = (sql: string, ...params: unknown[]): Map<string, string> =>
    new Map((db.prepare(sql).all(...params) as Array<{ k: string; d: string }>).map((r) => [r.k, r.d] as const));
  const sources = "SELECT source_id FROM stock_movements WHERE item_id = ? AND source_id IS NOT NULL";

  const invoiceDates = pairs(
    `SELECT source_id AS k, MIN(entry_date) AS d FROM journal_entries
      WHERE source_type = 'INVOICE' AND is_reversal = 0 AND source_id IN (${sources}) GROUP BY source_id`, itemId);
  const invoiceReversalDates = pairs(
    `SELECT source_id AS k, MIN(entry_date) AS d FROM journal_entries
      WHERE source_type = 'INVOICE' AND is_reversal = 1 AND source_id IN (${sources}) GROUP BY source_id`, itemId);
  // A challan (magazine delivery) is dated by the challan itself: its SALE rows by challan_date, its SALE_REVERSAL
  // rows by cancelled_on (the day the cancel posted). Back-dated challans therefore sit on their own date,
  // exactly as the ledger's Inventory does, not on the day they were finalised.
  const challanDates = pairs(`SELECT id AS k, challan_date AS d FROM challans WHERE id IN (${sources})`, itemId);
  const challanCancelDates = pairs(
    `SELECT id AS k, cancelled_on AS d FROM challans WHERE cancelled_on IS NOT NULL AND id IN (${sources})`, itemId);
  // Entries whose id is derived from a source id: id -> entry date.
  const entryDates = pairs(
    `SELECT id AS k, entry_date AS d FROM journal_entries
      WHERE id IN (SELECT 'je-credit-note-cancel-' || source_id FROM stock_movements WHERE item_id = ? AND movement_type = 'SALE' AND source_id IS NOT NULL
                   UNION SELECT 'je-stock-writedown-' || source_id FROM stock_movements WHERE item_id = ? AND movement_type = 'ADJUSTMENT_OUT' AND source_id IS NOT NULL
                   UNION SELECT 'je-stock-movement-' || source_id || '-reversal' FROM stock_movements WHERE item_id = ? AND movement_type = 'ADJUSTMENT_REVERSAL' AND source_id IS NOT NULL)`,
    itemId, itemId, itemId);

  // Purchase returns stamp the BILL's id, so entries are gathered per bill and the one posted nearest
  // in time to the movement wins. `kind` keeps a restore (return cancelled) apart from the return itself.
  type Posted = { date: string; at: number; kind: "OUT" | "BACK" };
  const postedByBill = new Map<string, Posted[]>();
  const addPosted = (sql: string, kind: Posted["kind"]): void => {
    for (const r of db.prepare(sql).all(itemId) as Array<{ bill_id: string; d: string; created_at: string }>) {
      const list = postedByBill.get(r.bill_id) ?? [];
      list.push({ date: r.d, at: Date.parse(r.created_at), kind });
      postedByBill.set(r.bill_id, list);
    }
  };
  addPosted(
    `SELECT pr.bill_id AS bill_id, je.entry_date AS d, je.created_at AS created_at FROM purchase_returns pr
       JOIN journal_entries je ON je.id = 'je-purchase-return-' || pr.id
      WHERE pr.bill_id IN (${sources})`, "OUT");
  addPosted(
    `SELECT pr.bill_id AS bill_id, je.entry_date AS d, je.created_at AS created_at FROM purchase_returns pr
       JOIN journal_entries je ON je.id = 'je-purchase-return-' || pr.id || '-reversal'
      WHERE pr.bill_id IN (${sources})`, "BACK");
  addPosted(
    `SELECT pb.id AS bill_id, je.entry_date AS d, je.created_at AS created_at FROM purchase_bills pb
       JOIN journal_entries je ON je.id = 'je-bill-' || pb.id || '-reversal'
      WHERE pb.id IN (${sources})`, "OUT");

  const nearest = (billId: string, kind: Posted["kind"], occurredAt: string): string | undefined => {
    const target = Date.parse(occurredAt);
    let best: Posted | undefined;
    for (const posted of postedByBill.get(billId) ?? []) {
      if (posted.kind !== kind) continue;
      if (best === undefined || Math.abs(posted.at - target) < Math.abs(best.at - target)) best = posted;
    }
    return best?.date;
  };

  // A PURCHASE row that follows a PURCHASE_REVERSAL of the same bill is a cancelled return putting goods back.
  const restoreIds = new Set<string>();
  const reversedBills = new Set<string>();
  for (const r of rows) {
    if (r.source_id === null) continue;
    if (r.movement_type === "PURCHASE_REVERSAL") reversedBills.add(r.source_id);
    else if (r.movement_type === "PURCHASE" && reversedBills.has(r.source_id)) restoreIds.add(r.id);
  }

  return (row, base) => {
    const source = row.source_id;
    let date: string | undefined;
    if (source !== null) {
      switch (row.movement_type) {
        case "SALE":
          date = invoiceDates.get(source) ?? challanDates.get(source) ?? entryDates.get(`je-credit-note-cancel-${source}`);
          break;
        case "SALE_REVERSAL":
          date = invoiceReversalDates.get(source) ?? challanCancelDates.get(source);
          break;
        case "PURCHASE_REVERSAL":
          date = nearest(source, "OUT", row.occurred_at);
          break;
        case "PURCHASE":
          if (restoreIds.has(row.id)) date = nearest(source, "BACK", row.occurred_at);
          break;
        case "ADJUSTMENT_OUT":
          date = entryDates.get(`je-stock-writedown-${source}`);
          break;
        case "ADJUSTMENT_REVERSAL":
          if (row.quantity_delta < 0) date = entryDates.get(`je-stock-movement-${source}-reversal`);
          break;
        default:
      }
    }
    if (date !== undefined) return date;
    // An inflow the ledger dated (a bill, a journal, a credit note) keeps that date.
    if (row.quantity_delta > 0 && base.dateBasis !== "ENTRY_INSTANT") return base.receivedOn;
    // Anything else is dated by the IST day the row was inserted, and counted as such.
    if (stats !== undefined) stats.entryInstantMovements += 1;
    return istDateOf(row.occurred_at);
  };
}
