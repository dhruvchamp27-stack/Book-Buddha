import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { reversalOf, requireReason } from "../banking/internal-transfers.js";
import type { JournalEntry } from "../accounting/types.js";
import { isValidIsoDate } from "../accounting/recurrence.js";
import { appendAuditEvent } from "../database/audit-log.js";
import { RepositoryValidationError } from "../database/errors.js";
import { priceOn } from "./item-prices.js";
import { isSubscriptionInvoice } from "./subscription-invoice.js";

export type ChallanStatus = "DRAFT" | "FINALIZED" | "CANCELLED";

export interface ChallanLine {
  readonly id: string;
  readonly invoiceLineId: number;
  readonly itemId: string;
  readonly itemName: string;
  readonly copies: number;
  /** Frozen at finalise; before that only a preview of the price on the challan date. */
  readonly ratePaise: number;
  readonly amountPaise: number;
}

export interface Challan {
  readonly id: string;
  readonly companyId: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly invoiceId: string;
  readonly number: string;
  readonly challanDate: string;
  readonly status: ChallanStatus;
  readonly notes: string | null;
  readonly cancelReason: string | null;
  readonly cancelledOn: string | null;
  readonly createdAt: string;
  readonly lines: readonly ChallanLine[];
  readonly totalPaise: number;
}

export interface ChallanLineInput {
  readonly invoiceLineId: number;
  /** Omitted: the line's copies per issue. */
  readonly copies?: number | undefined;
}

export interface CreateChallanInput {
  readonly businessId: string;
  readonly customerId: string;
  readonly invoiceId: string;
  readonly challanDate: string;
  readonly notes?: string | undefined;
  /** Omitted: every line of the invoice at its copies per issue. */
  readonly lines?: readonly ChallanLineInput[] | undefined;
}

export interface UpdateChallanInput {
  readonly challanDate?: string | undefined;
  readonly notes?: string | null | undefined;
  readonly lines?: readonly ChallanLineInput[] | undefined;
}

export interface ChallanFilter {
  readonly businessId?: string | undefined;
  readonly customerId?: string | undefined;
  readonly invoiceId?: string | undefined;
  /** Challans that deliver against this one invoice line (the report's drill-down). */
  readonly invoiceLineId?: number | undefined;
  readonly status?: ChallanStatus | undefined;
}

/** What a challan needs from the repository: its one clock, numbering, posting door, period rules and FIFO stock. */
export interface ChallanHost {
  today(): string;
  nextNumber(businessId: string, date: string): string;
  assertPostable(businessId: string, date: string, confirmed: boolean | undefined, noun: string, verb: string): void;
  /** S21-3: dated on or before the opening date needs the user's confirm (the opening balances already include it). */
  assertOverlapConfirmed(businessId: string, date: string, confirmed: boolean | undefined): void;
  assertMasterActive(kind: "customer" | "item", id: string, doing: string): void;
  postEntry(entry: JournalEntry, dims: { businessId: string; entryDate: string; projectId?: string }): void;
  isTracked(itemId: string): boolean;
  /** Takes `copies` out FIFO as SALE movements sourced by the challan; throws on insufficient stock. Returns the cost in paise. */
  consumeStock(itemId: string, copies: number, challanId: string, projectId: string | undefined): number;
  /** Puts back what the challan took, as SALE_REVERSAL movements. Returns the cost in paise. */
  restoreStock(challanId: string, projectId: string | undefined): number;
}

interface ChallanRow {
  id: string; company_id: string; business_id: string; customer_id: string; invoice_id: string; number: string;
  challan_date: string; status: ChallanStatus; notes: string | null; cancel_reason: string | null;
  cancelled_on: string | null; created_at: string;
}

interface InvoiceLineRow {
  id: number; item_id: string | null; description: string; copies_per_issue: number | null; issues: number | null;
}

interface InvoiceHead {
  id: string; business_id: string; customer_id: string; status: string; project_id: string | null;
  subscription_from: string | null;
}

function invoiceHead(db: Database.Database, invoiceId: string): InvoiceHead {
  const row = db.prepare(
    "SELECT id, business_id, customer_id, status, project_id, subscription_from FROM invoices WHERE id = ?",
  ).get(invoiceId) as InvoiceHead | undefined;
  if (row === undefined) throw new RepositoryValidationError(`Invoice ${invoiceId} was not found.`);
  return row;
}

const projectDim = (projectId: string | null): { projectId?: string } => (projectId === null ? {} : { projectId });

function assertDate(value: unknown): asserts value is string {
  if (typeof value !== "string" || !isValidIsoDate(value)) {
    throw new RepositoryValidationError("The challan date is not a valid date (use YYYY-MM-DD).");
  }
}

function lineRow(db: Database.Database, invoiceId: string, invoiceLineId: number): InvoiceLineRow {
  const row = db.prepare(
    "SELECT id, item_id, description, copies_per_issue, issues FROM invoice_lines WHERE id = ? AND invoice_id = ?",
  ).get(invoiceLineId, invoiceId) as InvoiceLineRow | undefined;
  if (row === undefined) throw new RepositoryValidationError("A challan line must come from the invoice it delivers against.");
  if (row.item_id === null || row.copies_per_issue === null) {
    throw new RepositoryValidationError(`${row.description}: this invoice line is not a magazine subscription line.`);
  }
  return row;
}

function readChallan(db: Database.Database, id: string): Challan {
  const row = db.prepare("SELECT * FROM challans WHERE id = ?").get(id) as ChallanRow | undefined;
  if (row === undefined) throw new RepositoryValidationError(`Challan ${id} was not found.`);
  return hydrate(db, row);
}

function hydrate(db: Database.Database, row: ChallanRow): Challan {
  const lines = (db.prepare(
    `SELECT l.id, l.invoice_line_id, l.item_id, i.name AS item_name, l.copies, l.rate_paise, l.amount_paise
       FROM challan_lines l JOIN items i ON i.id = l.item_id WHERE l.challan_id = ? ORDER BY l.rowid`,
  ).all(row.id) as Array<{
    id: string; invoice_line_id: number; item_id: string; item_name: string; copies: number; rate_paise: number; amount_paise: number;
  }>).map((l): ChallanLine => ({
    id: l.id, invoiceLineId: l.invoice_line_id, itemId: l.item_id, itemName: l.item_name,
    copies: l.copies, ratePaise: l.rate_paise, amountPaise: l.amount_paise,
  }));
  return {
    id: row.id, companyId: row.company_id, businessId: row.business_id, customerId: row.customer_id, invoiceId: row.invoice_id,
    number: row.number, challanDate: row.challan_date, status: row.status, notes: row.notes,
    cancelReason: row.cancel_reason, cancelledOn: row.cancelled_on, createdAt: row.created_at,
    lines, totalPaise: lines.reduce((sum, l) => sum + l.amountPaise, 0),
  };
}

export function getChallan(db: Database.Database, id: string): Challan {
  return readChallan(db, id);
}

export function listChallans(db: Database.Database, filter: ChallanFilter = {}): Challan[] {
  const where: string[] = [];
  const params: Array<string | number> = [];
  if (filter.businessId !== undefined) { where.push("business_id = ?"); params.push(filter.businessId); }
  if (filter.customerId !== undefined) { where.push("customer_id = ?"); params.push(filter.customerId); }
  if (filter.invoiceId !== undefined) { where.push("invoice_id = ?"); params.push(filter.invoiceId); }
  if (filter.invoiceLineId !== undefined) {
    where.push("id IN (SELECT challan_id FROM challan_lines WHERE invoice_line_id = ?)");
    params.push(filter.invoiceLineId);
  }
  if (filter.status !== undefined) { where.push("status = ?"); params.push(filter.status); }
  const rows = db.prepare(
    `SELECT * FROM challans ${where.length === 0 ? "" : `WHERE ${where.join(" AND ")}`} ORDER BY challan_date, created_at, rowid`,
  ).all(...params) as ChallanRow[];
  return rows.map((row) => hydrate(db, row));
}

/** Validates the requested lines against the invoice and returns them ready to store (copies defaulted). */
function resolveLines(
  db: Database.Database, invoiceId: string, requested: readonly ChallanLineInput[] | undefined, date: string,
): Array<{ invoiceLineId: number; itemId: string; copies: number; ratePaise: number }> {
  const inputs: readonly ChallanLineInput[] = requested ?? (db.prepare(
    "SELECT id FROM invoice_lines WHERE invoice_id = ? AND item_id IS NOT NULL AND copies_per_issue IS NOT NULL ORDER BY id",
  ).all(invoiceId) as Array<{ id: number }>).map((r) => ({ invoiceLineId: r.id }));
  if (inputs.length === 0) throw new RepositoryValidationError("A challan needs at least one line.");
  const seen = new Set<number>();
  return inputs.map((input) => {
    if (seen.has(input.invoiceLineId)) throw new RepositoryValidationError("Each invoice line can appear on a challan once.");
    seen.add(input.invoiceLineId);
    const line = lineRow(db, invoiceId, input.invoiceLineId);
    const copies = input.copies ?? (line.copies_per_issue as number);
    if (!Number.isSafeInteger(copies) || copies < 1) {
      throw new RepositoryValidationError(`${line.description}: copies must be a whole number, at least 1.`);
    }
    return { invoiceLineId: line.id, itemId: line.item_id as string, copies, ratePaise: priceOn(db, line.item_id as string, date) };
  });
}

function writeLines(
  db: Database.Database, challanId: string,
  lines: ReadonlyArray<{ invoiceLineId: number; itemId: string; copies: number; ratePaise: number }>,
): void {
  db.prepare("DELETE FROM challan_lines WHERE challan_id = ?").run(challanId);
  const insert = db.prepare(
    "INSERT INTO challan_lines (id, challan_id, invoice_line_id, item_id, copies, rate_paise, amount_paise) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  for (const l of lines) insert.run(randomUUID(), challanId, l.invoiceLineId, l.itemId, l.copies, l.ratePaise, l.copies * l.ratePaise);
}

function assertDeliverable(invoice: InvoiceHead, customerId: string, businessId: string): void {
  if (invoice.status !== "FINALIZED") throw new RepositoryValidationError("A challan can only deliver against a finalised invoice.");
  if (!isSubscriptionInvoice({ subscriptionFrom: invoice.subscription_from })) {
    throw new RepositoryValidationError("A challan can only deliver against a subscription invoice.");
  }
  if (invoice.customer_id !== customerId) throw new RepositoryValidationError("The challan's customer must be the invoice's customer.");
  if (invoice.business_id !== businessId) throw new RepositoryValidationError("The challan's business must be the invoice's business.");
}

/** A DRAFT challan against a finalised subscription invoice. Numbered at once (`CH-001/26-27`); a number is never accepted. */
export function createChallan(db: Database.Database, host: ChallanHost, actor: string, input: CreateChallanInput): Challan {
  assertDate(input.challanDate);
  return db.transaction(() => {
    const invoice = invoiceHead(db, input.invoiceId);
    assertDeliverable(invoice, input.customerId, input.businessId);
    const company = db.prepare("SELECT company_id FROM businesses WHERE id = ?").get(input.businessId) as { company_id: string } | undefined;
    if (company === undefined) throw new RepositoryValidationError(`Business ${input.businessId} was not found.`);
    const lines = resolveLines(db, input.invoiceId, input.lines, input.challanDate);
    const id = randomUUID();
    const number = host.nextNumber(input.businessId, input.challanDate);
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO challans (id, company_id, business_id, customer_id, invoice_id, number, challan_date, status, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?)`,
    ).run(id, company.company_id, input.businessId, input.customerId, input.invoiceId, number, input.challanDate, input.notes ?? null, now);
    writeLines(db, id, lines);
    appendAuditEvent(db, {
      action: "challan.created", entityId: id, entityType: "challan", actorId: actor, occurredAt: now,
      afterValues: { number, invoiceId: input.invoiceId, challanDate: input.challanDate },
    });
    return readChallan(db, id);
  })();
}

/** Edits a DRAFT only. A new date in another financial year gets a fresh number from that year's series. */
export function updateChallan(db: Database.Database, host: ChallanHost, actor: string, id: string, input: UpdateChallanInput): Challan {
  return db.transaction(() => {
    const current = readChallan(db, id);
    if (current.status !== "DRAFT") throw new RepositoryValidationError("Only a draft challan can be edited.");
    const date = input.challanDate ?? current.challanDate;
    assertDate(date);
    const lines = resolveLines(
      db, current.invoiceId,
      input.lines ?? current.lines.map((l) => ({ invoiceLineId: l.invoiceLineId, copies: l.copies })),
      date,
    );
    let number = current.number;
    if (date !== current.challanDate) {
      const next = host.nextNumber(current.businessId, date);
      if (next.slice(next.indexOf("/")) !== current.number.slice(current.number.indexOf("/"))) number = next;
    }
    const notes = input.notes === undefined ? current.notes : input.notes;
    db.prepare("UPDATE challans SET challan_date = ?, notes = ?, number = ? WHERE id = ?").run(date, notes, number, id);
    writeLines(db, id, lines);
    appendAuditEvent(db, {
      action: "challan.updated", entityId: id, entityType: "challan", actorId: actor, occurredAt: new Date().toISOString(),
      beforeValues: { challanDate: current.challanDate }, afterValues: { challanDate: date },
    });
    return readChallan(db, id);
  })();
}

/**
 * Posts the delivery: per line the rate is frozen at the price on the challan date; Dr UNEARNED_REVENUE / Cr SALES
 * moves that value out of the advance; a stock-tracked magazine also takes copies out FIFO (Dr COGS / Cr INVENTORY).
 * One transaction: a refusal (locked year, no stock, over-delivery) leaves nothing behind.
 */
export function finalizeChallan(
  db: Database.Database, host: ChallanHost, actor: string, id: string,
  options: { readonly confirmBackdatedMonth?: boolean | undefined; readonly confirmBeforeOpening?: boolean | undefined } = {},
): Challan {
  return db.transaction(() => {
    const challan = readChallan(db, id);
    if (challan.status !== "DRAFT") throw new RepositoryValidationError("Only a draft challan can be finalised.");
    const invoice = invoiceHead(db, challan.invoiceId);
    assertDeliverable(invoice, challan.customerId, challan.businessId);
    host.assertMasterActive("customer", challan.customerId, "finalise this challan");
    for (const line of challan.lines) host.assertMasterActive("item", line.itemId, "finalise this challan");
    host.assertOverlapConfirmed(challan.businessId, challan.challanDate, options.confirmBeforeOpening);
    host.assertPostable(challan.businessId, challan.challanDate, options.confirmBackdatedMonth, "challan", "finalise");

    // Over-delivery: what is already delivered on each invoice line, plus this challan, may not pass copies x issues.
    const delivered = db.prepare(
      `SELECT COALESCE(SUM(l.copies), 0) AS n FROM challan_lines l JOIN challans c ON c.id = l.challan_id
        WHERE l.invoice_line_id = ? AND c.status = 'FINALIZED' AND c.id <> ?`,
    );
    for (const line of challan.lines) {
      const source = lineRow(db, challan.invoiceId, line.invoiceLineId);
      const ordered = (source.copies_per_issue as number) * (source.issues ?? 0);
      const already = (delivered.get(line.invoiceLineId, id) as { n: number }).n;
      if (already + line.copies > ordered) {
        throw new RepositoryValidationError(
          `${line.itemName}: ${ordered} cop${ordered === 1 ? "y was" : "ies were"} ordered on this invoice and ${already} ${already === 1 ? "is" : "are"} already delivered, so ${line.copies} more cannot be delivered.`,
        );
      }
    }

    // Freeze the rate at the price on the challan date.
    const frozen = challan.lines.map((l) => ({
      invoiceLineId: l.invoiceLineId, itemId: l.itemId, copies: l.copies, ratePaise: priceOn(db, l.itemId, challan.challanDate),
    }));
    writeLines(db, id, frozen);
    db.prepare("UPDATE challans SET status = 'FINALIZED' WHERE id = ?").run(id);

    const dims = { businessId: challan.businessId, entryDate: challan.challanDate, ...projectDim(invoice.project_id) };
    const projectId = invoice.project_id ?? undefined;
    let costPaise = 0;
    for (const line of frozen) {
      if (host.isTracked(line.itemId)) costPaise += host.consumeStock(line.itemId, line.copies, id, projectId);
    }
    const totalPaise = frozen.reduce((sum, l) => sum + l.copies * l.ratePaise, 0);
    if (totalPaise > 0) {
      host.postEntry({
        id: `je-challan-${id}`, sourceId: id, sourceType: "CHALLAN", description: `Challan ${challan.number}`, isReversal: false,
        lines: [
          { account: "UNEARNED_REVENUE", debitPaise: totalPaise, creditPaise: 0 },
          { account: "SALES", debitPaise: 0, creditPaise: totalPaise },
        ],
      }, dims);
    }
    if (costPaise > 0) {
      host.postEntry({
        id: `je-challan-inventory-${id}`, sourceId: id, sourceType: "CHALLAN", description: `Inventory cost for challan ${challan.number}`,
        isReversal: false,
        lines: [
          { account: "COGS", debitPaise: costPaise, creditPaise: 0 },
          { account: "INVENTORY", debitPaise: 0, creditPaise: costPaise },
        ],
      }, dims);
    }
    appendAuditEvent(db, {
      action: "challan.finalized", entityId: id, entityType: "challan", actorId: actor, occurredAt: new Date().toISOString(),
      afterValues: { number: challan.number, challanDate: challan.challanDate, totalPaise },
    });
    return readChallan(db, id);
  })();
}

/**
 * Cancels a posted challan by reversal, dated the stored "today" (never the challan's own date). Stock goes back if it
 * moved. `cancelled_on` records the day so the reconciliation report can tell when the delivery stopped counting.
 */
export function cancelChallan(db: Database.Database, host: ChallanHost, actor: string, id: string, reason: unknown): Challan {
  const why = requireReason(reason).trim();
  return db.transaction(() => {
    const challan = readChallan(db, id);
    if (challan.status !== "FINALIZED") throw new RepositoryValidationError("Only a finalised challan can be cancelled.");
    const invoice = invoiceHead(db, challan.invoiceId);
    const today = host.today();
    const dims = { businessId: challan.businessId, entryDate: today, ...projectDim(invoice.project_id) };
    const posted = (entryId: string): boolean => db.prepare("SELECT 1 FROM journal_entries WHERE id = ?").get(entryId) !== undefined;
    const revenueId = `je-challan-${id}`;
    if (posted(revenueId)) {
      host.postEntry(reversalOf(db, revenueId, `${revenueId}-reversal`, id, "CHALLAN", `Reversal of challan ${challan.number}`), dims);
    }
    const costPaise = host.restoreStock(id, invoice.project_id ?? undefined);
    const inventoryId = `je-challan-inventory-${id}`;
    if (costPaise > 0 && posted(inventoryId)) {
      host.postEntry(
        reversalOf(db, inventoryId, `${inventoryId}-reversal`, id, "CHALLAN", `Reversal of inventory cost for challan ${challan.number}`),
        dims,
      );
    }
    db.prepare("UPDATE challans SET status = 'CANCELLED', cancel_reason = ?, cancelled_on = ? WHERE id = ?").run(why, today, id);
    appendAuditEvent(db, {
      action: "challan.cancelled", entityId: id, entityType: "challan", actorId: actor, occurredAt: new Date().toISOString(),
      reason: why, afterValues: { number: challan.number, cancelledOn: today },
    });
    return readChallan(db, id);
  })();
}
