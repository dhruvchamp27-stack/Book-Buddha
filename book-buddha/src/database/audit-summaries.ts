import type Database from "better-sqlite3";

/**
 * Slice 10.0c. Plain-English sentences for the audit timeline, and a normalised entity type for every
 * event. Everything here is READ-TIME: it never writes, and it never touches a stored audit row or the
 * hash chain.
 *
 * One entry per action string the code writes (see ACTIONS). Each entry says which records it needs a
 * readable name for ("refs") and how to word the sentence once those names are known ("render"). The
 * timeline gathers the refs of a whole page and reads each kind of record ONCE (no N+1).
 */

type Rec = Record<string, unknown>;

export interface AuditEv {
  readonly action: string;
  readonly entityId: string;
  /** The NORMALISED entity type (never empty). */
  readonly entityType: string;
  readonly before: Rec | null;
  readonly after: Rec | null;
  readonly reason: string | null;
}

export interface Ref {
  readonly source: string;
  readonly id: string;
}

type Get = (ref: Ref) => string | undefined;
interface Plan {
  readonly refs: readonly Ref[];
  readonly render: (get: Get) => string;
}
type Planner = (e: AuditEv) => Plan;

// ---- words -------------------------------------------------------------------------------------------

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const SEP = "\u001f";

/** "BANK_LINE_UNDONE" / "gizmo.frobbed" -> "bank line undone" / "gizmo frobbed". Never a UUID. */
export function wordsOf(text: string): string {
  return text.replace(UUID, "").replace(/[_.\-\s]+/g, " ").trim().toLowerCase();
}
const sentence = (text: string): string => (text === "" ? text : text.charAt(0).toUpperCase() + text.slice(1));

const str = (rec: Rec | null | undefined, key: string): string | undefined => {
  const value = rec?.[key];
  return typeof value === "string" && value !== "" ? value : undefined;
};

/** 2025-10-08 -> 08/10/2025 */
function fmtDate(iso: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso;
}
/** 2025-10-08 -> 08/10/25 */
function shortDate(iso: string): string {
  return /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}` : iso;
}
/** Paise -> "23,600.00" (Indian grouping, sign dropped: the narration says which way it went). */
function money(paise: number): string {
  const abs = Math.abs(Math.round(paise));
  const whole = String(Math.floor(abs / 100));
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const grouped = rest === "" ? last3 : `${rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${last3}`;
  return `${grouped}.${String(abs % 100).padStart(2, "0")}`;
}
function yearLabel(startsOn: string, endsOn: string): string {
  const startYear = Number(startsOn.slice(0, 4));
  const endYear = Number(endsOn.slice(0, 4));
  if (endYear === startYear + 1 && startsOn.slice(5) !== "01-01") return `${startYear}-${String(endYear).slice(2)}`;
  if (endYear === startYear) return startYear.toString();
  return `${startsOn} to ${endsOn}`;
}

// ---- readable names, one query per kind of record per page -------------------------------------------

interface Source {
  readonly table: string;
  readonly key: string;
  /** SQL expression for the readable text; parts are joined with char(31). */
  readonly expr: string;
}

const CUSTOMER_OF = (col: string): string => `(SELECT name FROM customers c WHERE c.id = ${col})`;
const SUPPLIER_OF = (col: string): string => `(SELECT name FROM suppliers s WHERE s.id = ${col})`;

const SOURCES: Record<string, Source> = {
  invoice: { table: "invoices", key: "id", expr: "number" },
  bill: { table: "purchase_bills", key: "id", expr: "number" },
  credit_note: { table: "credit_notes", key: "id", expr: "number" },
  challan: { table: "challans", key: "id", expr: "number" },
  expense: { table: "expenses", key: "id", expr: "number" },
  purchase_return: { table: "purchase_returns", key: "id", expr: "number" },
  customer: { table: "customers", key: "id", expr: "name" },
  supplier: { table: "suppliers", key: "id", expr: "name" },
  item: { table: "items", key: "id", expr: "name" },
  project: { table: "projects", key: "id", expr: "name" },
  business: { table: "businesses", key: "id", expr: "name" },
  financial_year: { table: "financial_years", key: "id", expr: "starts_on || char(31) || ends_on" },
  voucher: { table: "vouchers", key: "id", expr: "number" },
  transfer: { table: "internal_transfers", key: "id", expr: "number" },
  bank_line: { table: "bank_statement_lines", key: "id", expr: "txn_date || char(31) || description || char(31) || amount_paise" },
  bank_import: { table: "bank_statement_imports", key: "id", expr: "file_name" },
  account: { table: "chart_accounts", key: "code", expr: "name" },
  payment_mode: { table: "payment_modes", key: "code", expr: "label" },
  bank_rule: { table: "bank_rules", key: "id", expr: "name" },
  expense_category: { table: "expense_categories", key: "id", expr: "name" },
  reconciliation: {
    table: "bank_reconciliations", key: "id",
    expr: "COALESCE((SELECT name FROM chart_accounts a WHERE a.code = account_code), '') || char(31) || statement_end_date",
  },
  recurring_template: { table: "recurring_invoice_templates", key: "id", expr: CUSTOMER_OF("customer_id") },
  credit_note_refund: { table: "credit_note_refunds", key: "id", expr: "(SELECT number FROM credit_notes n WHERE n.id = credit_note_id)" },
  supplier_refund: { table: "supplier_refunds", key: "id", expr: "(SELECT number FROM purchase_returns r WHERE r.id = purchase_return_id)" },
  stock_movement: { table: "stock_movements", key: "id", expr: "(SELECT name FROM items i WHERE i.id = item_id)" },
  stock_writedown: { table: "stock_movements", key: "source_id", expr: "(SELECT name FROM items i WHERE i.id = item_id)" },
  attachment: { table: "attachments", key: "id", expr: "original_filename" },
  // Opening balances: "<party> char(31) <as at date>" (children carry the party only).
  opening_balances: { table: "opening_balances", key: "id", expr: "'' || char(31) || as_at" },
  opening_customer_balance: { table: "opening_customer_balances", key: "id", expr: `COALESCE(${CUSTOMER_OF("customer_id")}, '') || char(31) || as_at` },
  opening_supplier_balance: { table: "opening_supplier_balances", key: "id", expr: `COALESCE(${SUPPLIER_OF("supplier_id")}, '') || char(31) || as_at` },
  opening_customer_credit: { table: "opening_customer_credits", key: "id", expr: `COALESCE(${CUSTOMER_OF("customer_id")}, '') || char(31) || as_at` },
  opening_supplier_credit: { table: "opening_supplier_credits", key: "id", expr: `COALESCE(${SUPPLIER_OF("supplier_id")}, '') || char(31) || as_at` },
  opening_balance_receipt: {
    table: "opening_balance_receipts", key: "id",
    expr: "COALESCE((SELECT c.name FROM opening_customer_balances b JOIN customers c ON c.id = b.customer_id WHERE b.id = opening_customer_balance_id), '') || char(31)",
  },
  opening_balance_settlement: {
    table: "opening_balance_settlements", key: "id",
    expr: "COALESCE((SELECT s.name FROM opening_supplier_balances b JOIN suppliers s ON s.id = b.supplier_id WHERE b.id = opening_supplier_balance_id), '') || char(31)",
  },
  opening_customer_credit_child: {
    table: "opening_customer_credit_refunds", key: "id",
    expr: "COALESCE((SELECT c.name FROM opening_customer_credits k JOIN customers c ON c.id = k.customer_id WHERE k.id = opening_customer_credit_id), '') || char(31)",
  },
  opening_customer_credit_application: {
    table: "opening_customer_credit_applications", key: "id",
    expr: "COALESCE((SELECT c.name FROM opening_customer_credits k JOIN customers c ON c.id = k.customer_id WHERE k.id = opening_customer_credit_id), '') || char(31)",
  },
  opening_supplier_credit_receipt: {
    table: "opening_supplier_credit_receipts", key: "id",
    expr: "COALESCE((SELECT s.name FROM opening_supplier_credits k JOIN suppliers s ON s.id = k.supplier_id WHERE k.id = opening_supplier_credit_id), '') || char(31)",
  },
  opening_supplier_credit_application: {
    table: "opening_supplier_credit_applications", key: "id",
    expr: "COALESCE((SELECT s.name FROM opening_supplier_credits k JOIN suppliers s ON s.id = k.supplier_id WHERE k.id = opening_supplier_credit_id), '') || char(31)",
  },
};

const refKey = (ref: Ref): string => `${ref.source}:${ref.id}`;
const CHUNK = 400;

/** One query per kind of record present on the page. A missing table or column just means no name. */
export function loadAuditLabels(db: Database.Database, wanted: ReadonlyMap<string, ReadonlySet<string>>): Map<string, string> {
  const labels = new Map<string, string>();
  for (const [source, ids] of wanted) {
    const spec = SOURCES[source];
    if (spec === undefined || ids.size === 0) continue;
    const all = [...ids];
    for (let at = 0; at < all.length; at += CHUNK) {
      const chunk = all.slice(at, at + CHUNK);
      try {
        const rows = db
          .prepare(`SELECT ${spec.key} AS k, ${spec.expr} AS v FROM ${spec.table} WHERE ${spec.key} IN (${chunk.map(() => "?").join(",")})`)
          .all(...chunk) as Array<{ k: unknown; v: unknown }>;
        for (const row of rows) {
          const text = row.v === null || row.v === undefined ? "" : String(row.v);
          if (text.replace(new RegExp(SEP, "g"), "") !== "" || (source.startsWith("opening_") && text !== "")) labels.set(`${source}:${String(row.k)}`, text);
        }
      } catch {
        // table or column absent on this database: no name, the sentence still reads.
      }
    }
  }
  return labels;
}

/** The raw looked-up text, tidied into what a person reads. */
function pretty(source: string, raw: string): string | undefined {
  const parts = raw.split(SEP);
  if (source === "financial_year") return parts.length >= 2 ? yearLabel(parts[0] as string, parts[1] as string) : undefined;
  if (source === "bank_line") {
    const [date = "", narration = "", amount = ""] = parts;
    const paise = Number(amount);
    return [shortDate(date), narration.trim(), Number.isFinite(paise) && amount !== "" ? money(paise) : ""].filter((p) => p !== "").join(" ");
  }
  if (source === "reconciliation") {
    const [account = "", end = ""] = parts;
    return `${account}${account !== "" && end !== "" ? " to " : ""}${end === "" ? "" : fmtDate(end)}`.trim() || undefined;
  }
  return raw === "" ? undefined : raw;
}

// ---- planners ----------------------------------------------------------------------------------------

/** "Saved report Monthly P&L updated": the name is read from the event's own values (a saved report has no other lookup). */
function savedReportSentence(e: AuditEv, verb: string): string {
  const name = str(e.after, "name") ?? str(e.before, "name");
  return name === undefined ? `Saved report ${verb}` : `Saved report ${name} ${verb}`;
}

const fixed = (text: string): Planner => () => ({ refs: [], render: () => text });

/** "<Noun> <name> <phrase>" with the name looked up from the entity id; without a name, "<Noun> <phrase>". */
const named = (source: string, noun: string, phrase: string): Planner => (e) => ({
  refs: [{ source, id: e.entityId }],
  render: (get) => {
    const name = get({ source, id: e.entityId });
    return name === undefined ? `${noun} ${phrase}` : `${noun} ${name} ${phrase}`;
  },
});

/** The same, but the thing named is somebody else's record ("Refund of credit note CN-1 cancelled"). */
const around = (source: string, before: string, after: string, bare: string): Planner => (e) => ({
  refs: [{ source, id: e.entityId }],
  render: (get) => {
    const name = get({ source, id: e.entityId });
    return name === undefined ? bare : `${before}${name}${after}`;
  },
});

const opening = (source: string, noun: string, verb: string): Planner => (e) => ({
  refs: [{ source, id: e.entityId }],
  render: (get) => {
    const raw = get({ source, id: e.entityId });
    const [party = "", date = ""] = (raw ?? "").split(SEP);
    return `${noun} ${verb}${party === "" ? "" : ` for ${party}`}${date === "" ? "" : ` as at ${fmtDate(date)}`}`;
  },
});

/** "Price 120.00 from 01/10/2026 for Magazine A added": amount and date from the event's own values, item name looked up. */
const itemPrice = (noun: string, verb: string): Planner => (e) => {
  const values = e.after ?? e.before;
  const itemId = str(values, "itemId");
  const paise = values?.["pricePaise"];
  const from = str(values, "effectiveFrom");
  return {
    refs: itemId === undefined ? [] : [{ source: "item", id: itemId }],
    render: (get) => {
      const name = itemId === undefined ? undefined : get({ source: "item", id: itemId });
      return `${noun}${typeof paise === "number" ? ` ${money(paise)}` : ""}${from === undefined ? "" : ` from ${fmtDate(from)}`}${name === undefined ? "" : ` for ${name}`} ${verb}`;
    },
  };
};

const bankLine = (verb: string): Planner => named("bank_line", "Bank line", verb);

/** Bill or expense: a supplier payment's entity is whichever document was paid. */
const supplierPayment = (verb: string): Planner => (e) => ({
  refs: [{ source: "bill", id: e.entityId }, { source: "expense", id: e.entityId }],
  render: (get) => {
    const bill = get({ source: "bill", id: e.entityId });
    if (bill !== undefined) return `Supplier payment on bill ${bill} ${verb}`;
    const expense = get({ source: "expense", id: e.entityId });
    return expense !== undefined ? `Supplier payment on expense ${expense} ${verb}` : `Supplier payment ${verb}`;
  },
});

/** An account by code, named in the sentence from the entity id. */
const accountOf = (verb: string, noun = "Account"): Planner => named("account", noun, verb);

const reconciliation = (verb: string): Planner => (e) => {
  const values = e.after ?? e.before;
  const code = str(values, "accountCode");
  const valueEnd = str(values, "statementEndDate");
  const refs: Ref[] = [{ source: "reconciliation", id: e.entityId }];
  if (code !== undefined) refs.push({ source: "account", id: code });
  return {
    refs,
    render: (get) => {
      const raw = get({ source: "reconciliation", id: e.entityId });
      const fromRow = raw === undefined ? undefined : pretty("reconciliation", raw);
      if (fromRow !== undefined) return `Reconciliation of ${fromRow} ${verb}`;
      const account = code === undefined ? undefined : get({ source: "account", id: code });
      const text = `${account ?? ""}${account !== undefined && valueEnd !== undefined ? " to " : ""}${valueEnd === undefined ? "" : fmtDate(valueEnd)}`.trim();
      return text === "" ? `Reconciliation ${verb}` : `Reconciliation of ${text} ${verb}`;
    },
  };
};

const FILE_NOUNS: Record<string, string> = {
  "opening-balances": "opening balance",
};
function singular(kindWords: string): string {
  if (/ies$/.test(kindWords)) return `${kindWords.slice(0, -3)}y`;
  return kindWords.replace(/s$/, "");
}

export const ACTIONS: Readonly<Record<string, Planner>> = {
  // sign-in
  "auth.admin_created": fixed("Administrator created"),
  "auth.recovery_code_issued": fixed("Recovery code issued"),
  "auth.login_blocked_locked": fixed("Sign-in blocked (account locked)"),
  "auth.account_locked": fixed("Account locked"),
  "auth.login_failed": fixed("Sign-in failed"),
  "auth.login_succeeded": fixed("Signed in"),
  "auth.logout": fixed("Signed out"),
  "auth.password_changed": fixed("Password changed"),
  "auth.password_recovered": fixed("Password recovered"),

  // settings, backups, imports, files
  "settings.today_changed": (e) => {
    const to = e.after !== null && "today" in e.after ? e.after["today"] : undefined;
    return {
      refs: [],
      render: () => (typeof to === "string" && to !== "" ? `Today's date set to ${fmtDate(to)}` : to === null ? "Today's date reset to the system date" : "Today's date changed"),
    };
  },
  "backup.created": fixed("Backup created"),
  "backup.restored": fixed("Backup restored"),
  "import.committed": (e) => ({
    refs: [],
    render: () => {
      const kind = str(e.after, "kind") ?? e.entityId;
      const file = str(e.after, "fileName");
      const created = typeof e.after?.["created"] === "number" ? (e.after["created"] as number) : undefined;
      const words = wordsOf(FILE_NOUNS[kind] ?? kind);
      const noun = created === 1 ? singular(words) : words;
      const what = created === undefined ? noun : `${created} ${noun}`;
      return `Imported ${what}${file === undefined ? "" : ` from ${file}`}`;
    },
  }),
  "attachment.uploaded": (e) => ({ refs: [], render: () => { const f = str(e.after, "filename"); return f === undefined ? "File attached" : `File ${f} attached`; } }),
  "attachment.deleted": (e) => ({ refs: [], render: () => { const f = str(e.before, "filename"); return f === undefined ? "Attachment removed" : `File ${f} removed`; } }),

  // sales
  "invoice.finalized": named("invoice", "Invoice", "posted"),
  "invoice.cancelled": named("invoice", "Invoice", "cancelled"),
  "invoice.draft_updated": named("invoice", "Invoice", "draft edited"),
  "invoice.payment_received": named("invoice", "Invoice", "payment received"),
  "invoice.payment_cancelled": named("invoice", "Invoice", "payment cancelled"),
  "invoice.generated_from_template": named("invoice", "Invoice", "created from a recurring template"),
  "quotation.converted": named("invoice", "Quotation", "converted to an invoice"),
  "credit_note.created": named("credit_note", "Credit note", "created"),
  "credit_note.finalized": named("credit_note", "Credit note", "posted"),
  "credit_note.refunded": named("credit_note", "Credit note", "refunded"),
  "credit_note.returned_and_refunded": named("credit_note", "Credit note", "returned and refunded"),
  "credit_note.refund_cancelled": around("credit_note_refund", "Refund of credit note ", " cancelled", "Credit note refund cancelled"),
  "credit_note.applied": named("credit_note", "Credit note", "applied to an invoice"),
  "credit_note.application_undone": named("credit_note", "Credit note", "application undone"),
  "credit_note.cancelled": named("credit_note", "Credit note", "cancelled"),
  "recurring_template.created": around("recurring_template", "Recurring invoice for ", " created", "Recurring template created"),
  "recurring_template.updated": around("recurring_template", "Recurring invoice for ", " updated", "Recurring template updated"),
  "recurring_template.deactivated": around("recurring_template", "Recurring invoice for ", " switched off", "Recurring template switched off"),
  "recurring_template.generated": around("recurring_template", "Recurring invoice for ", " generated", "Recurring template generated an invoice"),

  // purchases
  "purchase_bill.created": named("bill", "Bill", "created"),
  "purchase_bill.finalized": named("bill", "Bill", "posted"),
  "purchase_bill.cancelled": named("bill", "Bill", "cancelled"),
  "purchase_return.created": named("purchase_return", "Purchase return", "created"),
  "purchase_return.finalized": named("purchase_return", "Purchase return", "posted"),
  "purchase_return.cancelled": named("purchase_return", "Purchase return", "cancelled"),
  "purchase_return.refunded": named("purchase_return", "Purchase return", "refunded"),
  "purchase_return.returned_and_refunded": named("purchase_return", "Purchase return", "returned and refunded"),
  "purchase_return.refund_cancelled": around("supplier_refund", "Refund of purchase return ", " cancelled", "Purchase return refund cancelled"),
  "expense.created": named("expense", "Expense", "created"),
  "expense.finalized": named("expense", "Expense", "posted"),
  "expense.cancelled": named("expense", "Expense", "cancelled"),
  "expense_category.created": named("expense_category", "Expense category", "created"),
  "supplier.payment_made": supplierPayment("made"),
  "supplier.payment_cancelled": supplierPayment("cancelled"),

  // people, items, projects, businesses
  "customer.created": named("customer", "Customer", "created"),
  "customer.updated": named("customer", "Customer", "updated"),
  "customer.deleted": named("customer", "Customer", "deleted"),
  "customer.activated": named("customer", "Customer", "made active"),
  "customer.deactivated": named("customer", "Customer", "made inactive"),
  "supplier.created": named("supplier", "Supplier", "created"),
  "supplier.updated": named("supplier", "Supplier", "updated"),
  "supplier.activated": named("supplier", "Supplier", "made active"),
  "supplier.deactivated": named("supplier", "Supplier", "made inactive"),
  "item.created": named("item", "Item", "created"),
  "item.updated": named("item", "Item", "updated"),
  "item.activated": named("item", "Item", "made active"),
  "item.deactivated": named("item", "Item", "made inactive"),
  "challan.created": named("challan", "Challan", "created"),
  "challan.updated": named("challan", "Challan", "edited"),
  "challan.finalized": named("challan", "Challan", "posted"),
  "challan.cancelled": named("challan", "Challan", "cancelled"),
  "item.price_added": itemPrice("Price", "added"),
  "item.price_removed": itemPrice("Price", "removed"),
  "project.updated": named("project", "Project", "updated"),
  "project.status_changed": (e) => ({
    refs: [{ source: "project", id: e.entityId }],
    render: (get) => {
      const name = get({ source: "project", id: e.entityId });
      const subject = name === undefined ? "Project" : `Project ${name}`;
      const status = str(e.after, "status");
      const words = status === undefined ? "" : sentence(wordsOf(status));
      return words === "" ? `${subject} status changed` : `${subject} status changed to ${words}`;
    },
  }),
  "business.updated": named("business", "Business", "updated"),
  "saved_report.created": (e) => ({ refs: [], render: () => savedReportSentence(e, "saved") }),
  "saved_report.updated": (e) => ({ refs: [], render: () => savedReportSentence(e, "updated") }),
  "saved_report.renamed": (e) => ({ refs: [], render: () => savedReportSentence(e, "renamed") }),
  "saved_report.deleted": (e) => ({ refs: [], render: () => savedReportSentence(e, "deleted") }),

  // stock
  "stock.movement_added": (e) => stockSentence("item", e, "Stock movement recorded", "Stock movement recorded for item "),
  "stock.written_down": (e) => stockSentence("stock_writedown", e, "Stock written down", "Stock written down for item "),
  "stock.movement_reversed": (e) => stockSentence("stock_movement", e, "Stock movement reversed", "Stock movement reversed for item "),
  "stock.writedown_reversed": (e) => stockSentence("stock_writedown", e, "Stock write-down reversed", "Stock write-down reversed for item "),
  "stock.journal_backfilled": (e) => stockSentence("stock_movement", e, "Stock entry posted to the books", "Stock entry for item ", " posted to the books"),
  "stock.sale_consumed": around("invoice", "Stock taken out for invoice ", "", "Stock taken out for a sale"),
  "stock.sale_reversed": around("invoice", "Stock put back for invoice ", "", "Stock put back for a cancelled sale"),
  "stock.purchase_returned": around("purchase_return", "Stock sent back to the supplier on purchase return ", "", "Stock sent back to the supplier"),

  // money movements
  "VOUCHER_POSTED": named("voucher", "Voucher", "posted"),
  "VOUCHER_CANCELLED": named("voucher", "Voucher", "cancelled"),
  "INTERNAL_TRANSFER_POSTED": named("transfer", "Transfer", "posted"),
  "INTERNAL_TRANSFER_CANCELLED": named("transfer", "Transfer", "cancelled"),
  "PAYMENT_MODE_ADDED": named("payment_mode", "Payment mode", "added"),
  "PAYMENT_MODE_RENAMED": (e) => ({
    refs: [{ source: "payment_mode", id: e.entityId }],
    render: (get) => {
      const from = str(e.before, "label");
      const to = str(e.after, "label") ?? get({ source: "payment_mode", id: e.entityId });
      return from !== undefined && to !== undefined ? `Payment mode renamed from ${from} to ${to}` : to !== undefined ? `Payment mode ${to} renamed` : "Payment mode renamed";
    },
  }),
  "PAYMENT_MODE_ACTIVATED": named("payment_mode", "Payment mode", "made active"),
  "PAYMENT_MODE_DEACTIVATED": named("payment_mode", "Payment mode", "made inactive"),

  // bank
  "BANK_ACCOUNT_CREATED": accountOf("created", "Bank account"),
  "BANK_ACCOUNT_UPDATED": accountOf("updated", "Bank account"),
  "BANK_ACCOUNT_REACTIVATED": accountOf("made active", "Bank account"),
  "BANK_ACCOUNT_DEACTIVATED": accountOf("made inactive", "Bank account"),
  "BANK_RULE_CREATED": ruleSentence("created"),
  "BANK_RULE_UPDATED": ruleSentence("updated"),
  "BANK_RULE_DELETED": ruleSentence("deleted"),
  "BANK_RULE_ACTIVATED": ruleSentence("switched on"),
  "BANK_RULE_DEACTIVATED": ruleSentence("switched off"),
  "BANK_RULE_REORDERED": fixed("Bank rules reordered"),
  "BANK_STATEMENT_IMPORTED": (e) => ({
    refs: [],
    render: () => {
      const file = str(e.after, "fileName");
      const added = typeof e.after?.["added"] === "number" ? (e.after["added"] as number) : undefined;
      const tail = added === undefined ? "" : ` (${added} ${added === 1 ? "line" : "lines"} added)`;
      return `Bank statement${file === undefined ? "" : ` ${file}`} imported${tail}`;
    },
  }),
  "BANK_LINE_UPDATED": bankLine("updated"),
  "BANK_LINE_ADDED": bankLine("added to the books"),
  "BANK_LINE_TRANSFERRED": bankLine("recorded as a transfer"),
  "BANK_LINE_MATCHED": bankLine("matched to an entry"),
  "BANK_LINE_EXCLUDED": bankLine("excluded"),
  "BANK_LINE_UNDONE": bankLine("undone"),
  "RECONCILIATION_STARTED": reconciliation("started"),
  "RECONCILIATION_EDITED": reconciliation("edited"),
  "RECONCILIATION_DISCARDED": reconciliation("discarded"),
  "RECONCILIATION_FINISHED": reconciliation("finished"),
  "RECONCILIATION_UNDONE": reconciliation("undone"),

  // chart of accounts
  "ACCOUNT_CREATED": accountOf("created"),
  "ACCOUNT_REACTIVATED": accountOf("made active"),
  "ACCOUNT_DEACTIVATED": accountOf("made inactive"),
  "ACCOUNT_RENAMED": (e) => ({
    refs: [{ source: "account", id: e.entityId }],
    render: (get) => {
      const from = str(e.before, "name");
      const to = str(e.after, "name") ?? get({ source: "account", id: e.entityId });
      return from !== undefined && to !== undefined ? `Account renamed from ${from} to ${to}` : to !== undefined ? `Account ${to} renamed` : "Account renamed";
    },
  }),
  "CASH_FLOW_SECTION_SET": (e) => ({
    refs: [{ source: "account", id: e.entityId }],
    render: (get) => {
      const name = get({ source: "account", id: e.entityId });
      const section = str(e.after, "cashFlowSection");
      const subject = name === undefined ? "Cash-flow section of an account" : `Cash-flow section of account ${name}`;
      return section === undefined ? `${subject} reset to automatic` : `${subject} set to ${sentence(wordsOf(section))}`;
    },
  }),

  // financial years
  "FINANCIAL_YEAR_CREATED": named("financial_year", "Financial year", "created"),
  "FINANCIAL_YEAR_LOCKED": named("financial_year", "Financial year", "locked"),
  "FINANCIAL_YEAR_REOPENED": named("financial_year", "Financial year", "reopened"),

  // opening balances
  "OPENING_BALANCES_SAVED": opening("opening_balances", "Opening balances", "saved"),
  "OPENING_BALANCES_REVERSED": opening("opening_balances", "Opening balances", "reversed"),
  "OPENING_CUSTOMER_BALANCE_SAVED": opening("opening_customer_balance", "Opening customer balance", "saved"),
  "OPENING_CUSTOMER_BALANCE_REVERSED": opening("opening_customer_balance", "Opening customer balance", "reversed"),
  "OPENING_BALANCE_RECEIPT_RECORDED": opening("opening_balance_receipt", "Receipt against an opening customer balance", "recorded"),
  "OPENING_SUPPLIER_BALANCE_SAVED": opening("opening_supplier_balance", "Opening supplier balance", "saved"),
  "OPENING_SUPPLIER_BALANCE_REVERSED": opening("opening_supplier_balance", "Opening supplier balance", "reversed"),
  "OPENING_BALANCE_SETTLEMENT_RECORDED": opening("opening_balance_settlement", "Payment against an opening supplier balance", "recorded"),
  "OPENING_CUSTOMER_CREDIT_SAVED": opening("opening_customer_credit", "Opening customer credit", "saved"),
  "OPENING_CUSTOMER_CREDIT_REVERSED": opening("opening_customer_credit", "Opening customer credit", "reversed"),
  "OPENING_CUSTOMER_CREDIT_REFUNDED": opening("opening_customer_credit_child", "Opening customer credit", "refunded"),
  "OPENING_CUSTOMER_CREDIT_REFUND_CANCELLED": opening("opening_customer_credit_child", "Refund of opening customer credit", "cancelled"),
  "OPENING_CUSTOMER_CREDIT_APPLIED": opening("opening_customer_credit_application", "Opening customer credit", "applied to an invoice"),
  "OPENING_CUSTOMER_CREDIT_UNAPPLIED": opening("opening_customer_credit_application", "Opening customer credit application", "undone"),
  "OPENING_SUPPLIER_CREDIT_SAVED": opening("opening_supplier_credit", "Opening supplier credit", "saved"),
  "OPENING_SUPPLIER_CREDIT_REVERSED": opening("opening_supplier_credit", "Opening supplier credit", "reversed"),
  "OPENING_SUPPLIER_CREDIT_RECEIPT_CANCELLED": opening("opening_supplier_credit_receipt", "Receipt of opening supplier credit", "cancelled"),
  "OPENING_SUPPLIER_CREDIT_APPLIED": opening("opening_supplier_credit_application", "Opening supplier credit", "applied to a bill"),
  "OPENING_SUPPLIER_CREDIT_UNAPPLIED": opening("opening_supplier_credit_application", "Opening supplier credit application", "undone"),
  "OPENING_SUPPLIER_CREDIT_RECEIVED": opening("opening_supplier_credit_receipt", "Opening supplier credit", "received back"),
};

/** A bank rule by name; a deleted rule is no longer in the table, so its stored name is used. */
function ruleSentence(verb: string): Planner {
  return (e) => ({
    refs: [{ source: "bank_rule", id: e.entityId }],
    render: (get) => {
      const name = get({ source: "bank_rule", id: e.entityId }) ?? str(e.after, "name") ?? str(e.before, "name");
      return name === undefined ? `Bank rule ${verb}` : `Bank rule ${name} ${verb}`;
    },
  });
}

/** "<lead><item name><tail>" for the stock actions (the entity is a movement or write-down, named by its item). */
function stockSentence(source: string, e: AuditEv, bare: string, lead: string, tail = ""): Plan {
  return {
    refs: [{ source, id: e.entityId }],
    render: (get) => {
      const name = get({ source, id: e.entityId });
      return name === undefined ? bare : `${lead}${name}${tail}`;
    },
  };
}

/** Every action string the code writes that has its own sentence. */
export const KNOWN_AUDIT_ACTIONS: readonly string[] = Object.keys(ACTIONS);

/** For an action with no entry: what changed, in words, never an id and never an UPPER_SNAKE code. */
function fallback(e: AuditEv): Plan {
  const subject = sentence(wordsOf(e.entityType === "" ? "record" : e.entityType));
  const what = wordsOf(e.action);
  return { refs: [], render: () => `${subject} changed${what === "" ? "" : ` (${what})`}` };
}

export function planSummary(e: AuditEv): Plan {
  const planner = ACTIONS[e.action];
  return planner === undefined ? fallback(e) : planner(e);
}

export function renderSummary(plan: Plan, labels: ReadonlyMap<string, string>): string {
  return plan.render((ref) => {
    const raw = labels.get(refKey(ref));
    return raw === undefined ? undefined : pretty(ref.source, raw) ?? (ref.source.startsWith("opening_") ? raw : undefined);
  });
}

export function labelKeyOf(ref: Ref): string {
  return refKey(ref);
}

// ---- normalised entity types -------------------------------------------------------------------------

/** entity_type values stored under another name. */
const STORED_ALIASES: Record<string, string> = { fair: "project", bank_statement_line: "bank_line" };

/** Action prefixes (lower_snake, dots as underscores), longest-meaning first, for events stored with no type. */
const ACTION_TYPE_PREFIXES: ReadonlyArray<readonly [string, string]> = [
  ["invoice_payment_", "payment"],
  ["supplier_payment_", "supplier_payment"],
  ["quotation_", "quotation"],
  ["credit_note_", "credit_note"],
  ["challan_", "challan"],
  ["purchase_bill_", "purchase_bill"],
  ["purchase_return_", "purchase_return"],
  ["expense_category_", "expense_category"],
  ["expense_", "expense"],
  ["invoice_", "invoice"],
  ["customer_", "customer"],
  ["supplier_", "supplier"],
  ["item_", "item"],
  ["project_", "project"],
  ["fair_", "project"],
  ["business_", "business"],
  ["stock_", "stock"],
  ["settings_", "app_setting"],
  ["recurring_template_", "recurring_template"],
  ["auth_", "auth"],
  ["backup_", "backup"],
  ["import_", "import"],
  ["attachment_", "attachment"],
  ["bank_account_", "bank_account"],
  ["bank_rule_", "bank_rule"],
  ["bank_line_", "bank_line"],
  ["bank_statement_", "bank_statement_import"],
  ["reconciliation_", "bank_reconciliation"],
  ["voucher_", "voucher"],
  ["internal_transfer_", "internal_transfer"],
  ["payment_mode_", "payment_mode"],
  ["financial_year_", "financial_year"],
  ["cash_flow_section_", "chart_account"],
  ["account_", "chart_account"],
  ["opening_", "opening_balance"],
];

const snake = (text: string): string => text.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** The one lower_snake_case entity type an event is filed under, from what is stored. Read-time only. */
export function normaliseEntityType(action: string, storedType: string | null | undefined): string {
  const stored = storedType === null || storedType === undefined ? "" : snake(storedType);
  if (stored !== "") {
    if (stored.startsWith("opening_")) return "opening_balance";
    return STORED_ALIASES[stored] ?? stored;
  }
  const a = action.toLowerCase().replace(/[.\-\s]/g, "_");
  for (const [prefix, type] of ACTION_TYPE_PREFIXES) {
    if (a.startsWith(prefix)) return type;
  }
  const dotted = action.includes(".") ? snake(action.slice(0, action.indexOf("."))) : "";
  return dotted === "" ? "other" : dotted;
}

const TYPE_LABELS: Readonly<Record<string, string>> = {
  invoice: "Invoices",
  purchase_bill: "Bills",
  credit_note: "Credit notes",
  challan: "Challans",
  expense: "Expenses",
  purchase_return: "Purchase returns",
  quotation: "Quotations",
  payment: "Payments",
  supplier_payment: "Supplier payments",
  customer: "Customers",
  supplier: "Suppliers",
  item: "Items",
  stock: "Stock",
  project: "Projects",
  business: "Businesses",
  financial_year: "Financial years",
  chart_account: "Accounts",
  bank_account: "Bank accounts",
  bank_rule: "Bank rules",
  bank_reconciliation: "Reconciliations",
  bank_line: "Bank lines",
  bank_statement_import: "Bank statement imports",
  voucher: "Vouchers",
  internal_transfer: "Transfers",
  payment_mode: "Payment modes",
  recurring_template: "Recurring templates",
  expense_category: "Expense categories",
  opening_balance: "Opening balances",
  attachment: "Attachments",
  backup: "Backups",
  import: "Imports",
  app_setting: "Settings",
  auth: "Sign-in",
  other: "Other",
};

export function entityTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? sentence(wordsOf(type));
}

/** A short plain label for an action string alone (the sentence with no record named). */
export function actionLabel(action: string): string {
  const e: AuditEv = { action, entityId: "", entityType: normaliseEntityType(action, null), before: null, after: null, reason: null };
  return renderSummary(planSummary(e), new Map());
}

/**
 * The (action, stored type) pairs in this database whose normalised type is `wanted`. The timeline filters
 * on exactly these, so a derived type (an event stored with no type) is found too.
 */
export function pairsForEntityType(db: Database.Database, wanted: string): Array<{ action: string; storedType: string }> {
  const rows = db.prepare("SELECT DISTINCT action, COALESCE(entity_type, '') AS t FROM audit_events").all() as Array<{ action: string; t: string }>;
  return rows
    .filter((row) => normaliseEntityType(row.action, row.t) === wanted)
    .map((row) => ({ action: row.action, storedType: row.t }));
}

export interface AuditTypeOption {
  readonly value: string;
  readonly label: string;
}

/** The entity types and actions that exist in this database, with plain-English labels. */
export function listAuditTypes(db: Database.Database): { entityTypes: AuditTypeOption[]; actions: AuditTypeOption[] } {
  const rows = db.prepare("SELECT DISTINCT action, COALESCE(entity_type, '') AS t FROM audit_events").all() as Array<{ action: string; t: string }>;
  const types = new Set<string>();
  const actions = new Set<string>();
  for (const row of rows) {
    types.add(normaliseEntityType(row.action, row.t));
    actions.add(row.action);
  }
  const byLabel = (a: AuditTypeOption, b: AuditTypeOption): number => a.label.localeCompare(b.label) || a.value.localeCompare(b.value);
  return {
    entityTypes: [...types].map((value) => ({ value, label: entityTypeLabel(value) })).sort(byLabel),
    actions: [...actions].map((value) => ({ value, label: actionLabel(value) })).sort(byLabel),
  };
}
