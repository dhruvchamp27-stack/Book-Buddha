import type Database from "better-sqlite3";

/**
 * Which DOCUMENT a journal entry really belongs to, so a ledger row can link to a screen.
 *
 * Why this exists: `journal_entries.source_type / source_id` say where an entry came from for the books, and
 * they are kept exactly as they are. They are not the document: a credit note's entries are filed under the
 * INVOICE (source_id = the invoice id), a purchase return and its supplier refund under the PURCHASE_BILL.
 *
 * Source of truth: there is no column or link table that stores "entry -> document", so this derives it from the
 * entry id the server's OWN posting code wrote (the patterns below, each noted with the function that writes it).
 * This is the ONE place that reads those ids for that purpose; callers never parse an id themselves. Where a real
 * link exists it is used: a refund entry names the refund, and `credit_note_refunds` / `supplier_refunds` say which
 * credit note / purchase return it belongs to. Reversal entries (`<original>-reversal`, `je-credit-note-cancel-<id>`)
 * resolve to the document of the entry they reverse. Read-only.
 */
export type DocumentType =
  | "INVOICE" | "CREDIT_NOTE" | "CREDIT_NOTE_REFUND" | "PURCHASE_BILL" | "PURCHASE_RETURN" | "SUPPLIER_REFUND"
  | "EXPENSE" | "SUPPLIER_PAYMENT" | "RECEIPT" | "MONEY_VOUCHER" | "INTERNAL_TRANSFER" | "OPENING_BALANCE" | "STOCK_MOVEMENT" | "CHALLAN";

/** What a ledger row can open: a document type, or an ITEM (stock entries open the item's page). */
export type OpenType = DocumentType | "ITEM";

export interface EntryDocument {
  readonly documentType: DocumentType | null;
  /** The document's own id (what its screen route takes), or null when there is no screen-level document. */
  readonly documentId: string | null;
  /** The number the app gave the document (e.g. "CN-001/25-26"), or null when it has none. */
  readonly documentNumber: string | null;
  /**
   * The screen this row OPENS, kept separate from documentType/documentId (which say what the entry IS and are used
   * elsewhere). Same as documentType/documentId where the document has its own screen; otherwise:
   *   RECEIPT (+ reversal)           -> INVOICE + the invoice id (the journal's source_id IS the invoice, as in the bank register)
   *   SUPPLIER_PAYMENT (+ reversal)  -> PURCHASE_BILL or EXPENSE + id (source_id, bill first, as in the bank register)
   *   OPENING_BALANCE                -> OPENING_BALANCE with openId null (the Opening balances page has no per-row id)
   *   STOCK_MOVEMENT (+ reversal)    -> ITEM + the item id, read from stock_movements (by movement id, or by write-down id)
   *   anything else                  -> null
   * A target is returned only when the thing it names really exists.
   */
  readonly openType: OpenType | null;
  readonly openId: string | null;
}

const NUMBER_SQL: Partial<Record<DocumentType, string>> = {
  INVOICE: "SELECT number FROM invoices WHERE id = ?",
  CREDIT_NOTE: "SELECT number FROM credit_notes WHERE id = ?",
  CREDIT_NOTE_REFUND: "SELECT number FROM credit_notes WHERE id = ?",
  PURCHASE_BILL: "SELECT number FROM purchase_bills WHERE id = ?",
  PURCHASE_RETURN: "SELECT number FROM purchase_returns WHERE id = ?",
  SUPPLIER_REFUND: "SELECT number FROM purchase_returns WHERE id = ?",
  EXPENSE: "SELECT number FROM expenses WHERE id = ?",
  MONEY_VOUCHER: "SELECT number FROM vouchers WHERE id = ?",
  INTERNAL_TRANSFER: "SELECT number FROM internal_transfers WHERE id = ?",
  CHALLAN: "SELECT number FROM challans WHERE id = ?",
};

/** id prefix written by the posting code -> the document type. `own` = the rest of the id is the document's id. */
const PREFIXES: ReadonlyArray<readonly [prefix: string, type: DocumentType]> = [
  ["je-purchase-return-", "PURCHASE_RETURN"], // repository: purchase return finalize (and `-reversal` on cancel)
  ["je-supplier-payment-", "SUPPLIER_PAYMENT"],
  ["je-payment-", "RECEIPT"],
  ["je-bill-", "PURCHASE_BILL"],
  ["je-expense-", "EXPENSE"],
  ["je-voucher-", "MONEY_VOUCHER"], // banking/vouchers.ts
  ["je-trf-", "INTERNAL_TRANSFER"], // banking/internal-transfers.ts
];

/** The `je-credit-note[-cancel][-inventory]-<note id>` family (finalize, its stock entry, and their cancellation). */
function creditNoteIdOf(entryId: string): string | null {
  const head = "je-credit-note-";
  if (!entryId.startsWith(head)) return null;
  let rest = entryId.slice(head.length);
  if (rest.startsWith("cancel-")) rest = rest.slice("cancel-".length);
  if (rest.startsWith("inventory-")) rest = rest.slice("inventory-".length);
  return rest === "" ? null : rest;
}

const stripReversal = (id: string): string => (id.endsWith("-reversal") ? id.slice(0, -"-reversal".length) : id);

export type EntryDocumentResolver = (entryId: string, sourceType: string, sourceId: string) => EntryDocument;

/** A resolver for one report run: the lookups are prepared once and remembered. */
export function createEntryDocumentResolver(db: Database.Database): EntryDocumentResolver {
  const numbers = new Map<string, string | null>();
  const numberOf = (type: DocumentType, id: string): string | null => {
    const sql = NUMBER_SQL[type];
    if (sql === undefined) return null;
    const key = `${type}|${id}`;
    if (!numbers.has(key)) numbers.set(key, (db.prepare(sql).get(id) as { number: string } | undefined)?.number ?? null);
    return numbers.get(key) ?? null;
  };
  const refundNote = db.prepare("SELECT credit_note_id AS id FROM credit_note_refunds WHERE id = ?");
  const refundReturn = db.prepare("SELECT purchase_return_id AS id FROM supplier_refunds WHERE id = ?");

  const itemOfMovement = db.prepare("SELECT item_id AS id FROM stock_movements WHERE id = ?");
  const itemOfWritedown = db.prepare("SELECT item_id AS id FROM stock_movements WHERE source_id = ? AND movement_type = 'ADJUSTMENT_OUT' LIMIT 1");

  /** The screen a row opens (see EntryDocument.openType). `sourceId` is the journal entry's own source_id. */
  const openOf = (type: DocumentType | null, id: string | null, sourceId: string): Pick<EntryDocument, "openType" | "openId"> => {
    const none = { openType: null, openId: null } as const;
    switch (type) {
      case null: return none;
      case "RECEIPT": return numberOf("INVOICE", sourceId) === null ? none : { openType: "INVOICE", openId: sourceId };
      case "SUPPLIER_PAYMENT":
        if (numberOf("PURCHASE_BILL", sourceId) !== null) return { openType: "PURCHASE_BILL", openId: sourceId };
        return numberOf("EXPENSE", sourceId) === null ? none : { openType: "EXPENSE", openId: sourceId };
      case "OPENING_BALANCE": return { openType: "OPENING_BALANCE", openId: null };
      case "STOCK_MOVEMENT": {
        const row = (itemOfMovement.get(sourceId) ?? itemOfWritedown.get(sourceId)) as { id: string } | undefined;
        return row === undefined ? none : { openType: "ITEM", openId: row.id };
      }
      default: return id === null ? none : { openType: type, openId: id };
    }
  };

  const done = (documentType: DocumentType | null, documentId: string | null, sourceId: string): EntryDocument => ({
    documentType, documentId, documentNumber: documentType === null || documentId === null ? null : numberOf(documentType, documentId),
    ...openOf(documentType, documentId, sourceId),
  });

  return (entryId, sourceType, sourceId) => {
    const noteId = creditNoteIdOf(entryId);
    if (noteId !== null) return done("CREDIT_NOTE", noteId, sourceId);
    // A refund entry carries the REFUND's id; the document the person opens is the credit note / purchase return.
    if (entryId.startsWith("je-refund-")) {
      const row = refundNote.get(stripReversal(entryId.slice("je-refund-".length))) as { id: string } | undefined;
      return done("CREDIT_NOTE_REFUND", row?.id ?? null, sourceId);
    }
    if (entryId.startsWith("je-supplier-refund-")) {
      const row = refundReturn.get(stripReversal(entryId.slice("je-supplier-refund-".length))) as { id: string } | undefined;
      return done("SUPPLIER_REFUND", row?.id ?? null, sourceId);
    }
    if (entryId.startsWith("je-opening-") || sourceType === "OPENING_BALANCE") return done("OPENING_BALANCE", null, sourceId);
    if (entryId.startsWith("je-stock-") || sourceType === "STOCK_MOVEMENT") return done("STOCK_MOVEMENT", null, sourceId);
    for (const [prefix, type] of PREFIXES) {
      if (entryId.startsWith(prefix)) return done(type, stripReversal(entryId.slice(prefix.length)), sourceId);
    }
    // `je-<invoice id>`, `je-inventory-<invoice id>` and their `-reversal`: source_id IS the invoice.
    if (sourceType === "CHALLAN") return done("CHALLAN", sourceId, sourceId);
    if (sourceType === "INVOICE") return done("INVOICE", sourceId, sourceId);
    if (sourceType === "PURCHASE_BILL") return done("PURCHASE_BILL", sourceId, sourceId);
    if (sourceType === "EXPENSE") return done("EXPENSE", sourceId, sourceId);
    if (sourceType === "SUPPLIER_PAYMENT") return done("SUPPLIER_PAYMENT", null, sourceId);
    return done(null, null, sourceId);
  };
}
