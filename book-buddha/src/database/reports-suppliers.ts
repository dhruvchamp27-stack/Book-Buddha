import type Database from "better-sqlite3";
import { isValidIsoDate } from "../accounting/recurrence.js";
import { RepositoryValidationError } from "./errors.js";

/**
 * Supplier Balance Detail (Phase 9, Q3): the exact mirror of Customer Balance Detail.
 *
 * One group per supplier; under it every open bill, open expense on credit and open opening balance (the
 * SAME open-items rows `getPayables` reads, passed in by the repository so there is one definition of what
 * is owed), plus two kinds of MINUS line for money the supplier owes US:
 *   - OPENING_CREDIT: a supplier in debit at the opening date (S23-1), unused part only.
 *   - DEBIT_NOTE: a FINALIZED purchase return whose credit is still standing in Supplier Credits (not yet
 *     refunded by the supplier) - the supplier mirror of a credit note's unused credit.
 *
 * AS-AT carries the codebase's usual meaning: "what is outstanding NOW, excluding documents that did not yet
 * exist on that date" - not a historical balance. Figures are integer paise, no rounding.
 */

export interface SupplierBalanceFilter {
  readonly businessId?: string;
  readonly supplierId?: string;
  readonly asAtDate?: string;
}

/** One open item as the repository's shared supplier open-items query gives it. */
export interface SupplierOpenItemInput {
  readonly documentId: string;
  readonly kind: "BILL" | "EXPENSE" | "OPENING";
  readonly number: string;
  readonly date: string;
  readonly totalPaise: number;
  readonly settledPaise: number;
  readonly outstandingPaise: number;
  readonly supplierId: string;
}

export interface SupplierBalanceItem {
  readonly documentId: string;
  /**
   * OPENING_CREDIT: a supplier in debit at the opening date, shown as a MINUS line (total, settled and outstanding
   * are negative; outstanding is what is still unused). DEBIT_NOTE: the same minus line for a finalized purchase
   * return whose credit has not been refunded (number = the return's number).
   */
  readonly kind: "BILL" | "EXPENSE" | "OPENING" | "OPENING_CREDIT" | "DEBIT_NOTE";
  readonly number: string;
  readonly date: string;
  readonly dueDate: string | null;
  readonly totalPaise: number;
  readonly settledPaise: number;
  readonly outstandingPaise: number;
}

export interface SupplierBalanceGroup {
  readonly supplierId: string;
  readonly supplierName: string;
  readonly items: readonly SupplierBalanceItem[];
  /** The sum of this supplier's own items, minus lines included. */
  readonly subtotalPaise: number;
}

export interface SupplierBalanceDetail {
  /** The as-at the caller asked for, or null for "now". */
  readonly asAtDate: string | null;
  readonly groups: readonly SupplierBalanceGroup[];
  /**
   * The net of every line: `getPayables` for the same business, supplier and as-at, LESS the unused opening
   * supplier credits and the unused debit-note credits. Equals `getPayables` exactly when neither is open.
   */
  readonly totalPaise: number;
  /** The opening-credit minus lines in `totalPaise`, as a negative figure (0 when none). */
  readonly openingCreditsPaise: number;
  /** The debit-note minus lines in `totalPaise`, as a negative figure (0 when none). */
  readonly debitNoteCreditsPaise: number;
}

function assertAsAt(asAtDate: string | undefined): void {
  if (asAtDate !== undefined && !isValidIsoDate(asAtDate)) {
    throw new RepositoryValidationError("As-at date must be a real date written as YYYY-MM-DD.");
  }
}

export function buildSupplierBalanceDetail(
  db: Database.Database, openItems: readonly SupplierOpenItemInput[], filter: SupplierBalanceFilter = {},
): SupplierBalanceDetail {
  assertAsAt(filter.asAtDate);
  const bySupplier = new Map<string, SupplierBalanceItem[]>();
  const push = (supplierId: string, item: SupplierBalanceItem): void => {
    const list = bySupplier.get(supplierId) ?? [];
    list.push(item);
    bySupplier.set(supplierId, list);
  };

  const billDue = db.prepare("SELECT due_date FROM purchase_bills WHERE id = ?");
  for (const item of openItems) {
    // Same as-at rule as getPayables: a document dated after the as-at did not yet exist.
    if (filter.asAtDate !== undefined && item.date.slice(0, 10) > filter.asAtDate) continue;
    const dueDate = item.kind === "BILL"
      ? (billDue.get(item.documentId) as { due_date: string | null } | undefined)?.due_date ?? null
      : null;
    push(item.supplierId, {
      documentId: item.documentId, kind: item.kind, number: item.number, date: item.date, dueDate,
      totalPaise: item.totalPaise, settledPaise: item.settledPaise, outstandingPaise: item.outstandingPaise,
    });
  }

  const creditLines = openingCreditLines(db, filter);
  for (const { supplierId, item } of creditLines) push(supplierId, item);
  const noteLines = debitNoteLines(db, filter);
  for (const { supplierId, item } of noteLines) push(supplierId, item);

  const lookup = db.prepare("SELECT name FROM suppliers WHERE id = ?");
  const groups: SupplierBalanceGroup[] = [...bySupplier.entries()]
    .map(([supplierId, list]) => ({
      supplierId,
      supplierName: (lookup.get(supplierId) as { name: string } | undefined)?.name ?? "(unknown)",
      items: [...list].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.documentId.localeCompare(b.documentId))),
      subtotalPaise: list.reduce((sum, item) => sum + item.outstandingPaise, 0),
    }))
    .sort((a, b) => a.supplierName.localeCompare(b.supplierName) || a.supplierId.localeCompare(b.supplierId));
  return {
    asAtDate: filter.asAtDate ?? null,
    groups,
    totalPaise: groups.reduce((sum, group) => sum + group.subtotalPaise, 0),
    openingCreditsPaise: creditLines.reduce((sum, line) => sum + line.item.outstandingPaise, 0),
    debitNoteCreditsPaise: noteLines.reduce((sum, line) => sum + line.item.outstandingPaise, 0),
  };
}

/** Each live opening supplier credit with something still unused (not received back, not used on a bill), as a minus line. */
function openingCreditLines(
  db: Database.Database, filter: SupplierBalanceFilter,
): Array<{ supplierId: string; item: SupplierBalanceItem }> {
  const conditions = ["c.reversed_at IS NULL"];
  const params: string[] = [];
  if (filter.businessId !== undefined) { conditions.push("c.business_id = ?"); params.push(filter.businessId); }
  if (filter.supplierId !== undefined) { conditions.push("c.supplier_id = ?"); params.push(filter.supplierId); }
  if (filter.asAtDate !== undefined) { conditions.push("c.as_at <= ?"); params.push(filter.asAtDate); }
  const rows = db.prepare(
    `SELECT c.id, c.supplier_id, c.as_at, c.amount_paise,
            COALESCE((SELECT SUM(r.amount_paise) FROM opening_supplier_credit_receipts r WHERE r.opening_supplier_credit_id = c.id AND r.cancelled_on IS NULL), 0)
          + COALESCE((SELECT SUM(a.amount_paise) FROM opening_supplier_credit_applications a
                       WHERE a.opening_supplier_credit_id = c.id AND a.reversed_on IS NULL), 0) AS used_paise
       FROM opening_supplier_credits c
      WHERE ${conditions.join(" AND ")}
      ORDER BY c.created_at, c.rowid`,
  ).all(...params) as Array<{ id: string; supplier_id: string; as_at: string; amount_paise: number; used_paise: number }>;
  return rows
    .filter((r) => r.amount_paise - r.used_paise > 0)
    .map((r) => ({
      supplierId: r.supplier_id,
      item: {
        documentId: r.id, kind: "OPENING_CREDIT" as const, number: "Opening credit", date: r.as_at, dueDate: null,
        totalPaise: -r.amount_paise, settledPaise: -r.used_paise, outstandingPaise: -(r.amount_paise - r.used_paise),
      },
    }));
}

/**
 * Each FINALIZED purchase return with credit still standing: the SUPPLIER_CREDITS debit on its entry less its live
 * supplier refunds (the arithmetic of `billLiveSupplierCreditPaise`, per return). Business and supplier come through the
 * return's bill. An as-at leaves out a return dated after it and, like the open items, reads what is left NOW.
 */
function debitNoteLines(
  db: Database.Database, filter: SupplierBalanceFilter,
): Array<{ supplierId: string; item: SupplierBalanceItem }> {
  const conditions = ["pr.status = 'FINALIZED'", "pr.before_opening = 0"];
  const params: string[] = [];
  if (filter.businessId !== undefined) { conditions.push("b.business_id = ?"); params.push(filter.businessId); }
  if (filter.supplierId !== undefined) { conditions.push("b.supplier_id = ?"); params.push(filter.supplierId); }
  if (filter.asAtDate !== undefined) { conditions.push("pr.return_date <= ?"); params.push(filter.asAtDate); }
  const rows = db.prepare(
    `SELECT pr.id, pr.number, pr.return_date, b.supplier_id,
            COALESCE((SELECT SUM(jl.debit_paise) - SUM(jl.credit_paise) FROM journal_lines jl
                       WHERE jl.journal_entry_id = 'je-purchase-return-' || pr.id AND jl.account = 'SUPPLIER_CREDITS'), 0) AS credit_paise,
            COALESCE((SELECT SUM(sr.amount_paise) FROM supplier_refunds sr WHERE sr.purchase_return_id = pr.id AND sr.cancelled_on IS NULL), 0) AS refunded_paise
       FROM purchase_returns pr JOIN purchase_bills b ON b.id = pr.bill_id
      WHERE ${conditions.join(" AND ")}
      ORDER BY pr.return_date, pr.rowid`,
  ).all(...params) as Array<{ id: string; number: string; return_date: string; supplier_id: string; credit_paise: number; refunded_paise: number }>;
  return rows
    .filter((r) => r.credit_paise - r.refunded_paise > 0)
    .map((r) => ({
      supplierId: r.supplier_id,
      item: {
        documentId: r.id, kind: "DEBIT_NOTE" as const, number: r.number, date: r.return_date, dueDate: null,
        totalPaise: -r.credit_paise, settledPaise: -r.refunded_paise, outstandingPaise: -(r.credit_paise - r.refunded_paise),
      },
    }));
}
