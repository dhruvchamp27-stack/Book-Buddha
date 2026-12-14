/**
 * HTTP for magazine subscriptions (spec 6): dated item prices, challans, the editors' helpers and the
 * Subscription reconciliation report. Every figure the screens show comes from here; the browser computes no money.
 *
 *   GET    /items/:id/prices                       -> ItemPriceRow[] (newest first)
 *   POST   /items/:id/prices                       { pricePaise, effectiveFrom }  -> 201 { id, frozenChallans }
 *   DELETE /items/:id/prices/:priceId              -> { ok: true }
 *   GET    /subscription-line-defaults?itemId&from&to  -> { frequency, issues, ratePaise }
 *   GET    /challans?businessId&customerId&invoiceId&invoiceLineId&status
 *   POST   /challans                               { businessId, customerId, invoiceId, challanDate, notes?, lines? }  (a `number` is refused)
 *   GET    /challans/:id   PUT /challans/:id       (a DRAFT only)
 *   POST   /challans/:id/finalize                  { confirmBackdatedMonth?, confirmBeforeOpening? }
 *   POST   /challans/:id/cancel                    { reason }
 *   GET    /invoices/:invoiceId/subscription       -> per subscription line { ordered, delivered, pending, challans[] }
 *   GET    /subscription-lines?customerId[&businessId] -> open lines for the "previous subscription balance" picker
 *   GET    /reports/subscription-reconciliation?asOf&businessId&customerId&itemId&status -> ReconRow[]
 *
 * Kept out of `server.ts`; the orchestrator wires `registerSubscriptionRoutes(app, { repository })`. Bad input is a
 * `RequestValidationError` / `RepositoryValidationError`, which the server's error handler maps to 400 (DEF-1).
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auditActor } from "../database/audit-log.js";
import { RepositoryNotFoundError, RepositoryValidationError } from "../database/errors.js";
import type { AccountingRepository } from "../database/repository.js";
import { subscriptionReconciliation } from "../subscriptions/reconciliation.js";
import { subscriptionLineDefaults } from "../subscriptions/subscription-invoice.js";
import type { Challan } from "../subscriptions/challans.js";
import { RequestValidationError } from "./error-envelope.js";

export interface SubscriptionRoutesContext {
  readonly repository: AccountingRepository;
}

const id = z.string().trim().min(1);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date written as YYYY-MM-DD.");
const lineId = z.number().int().positive();

const priceBody = z.object({ pricePaise: z.number().int().nonnegative(), effectiveFrom: date });
const defaultsQuery = z.object({ itemId: id, from: date, to: date }).strict();

const challanLineInput = z.object({ invoiceLineId: lineId, copies: z.number().int().positive().optional() });
const challanCreateBody = z.object({
  businessId: id,
  customerId: id,
  invoiceId: id,
  challanDate: date,
  notes: z.string().trim().optional(),
  lines: z.array(challanLineInput).optional(),
});
const challanUpdateBody = z.object({
  challanDate: date.optional(),
  notes: z.string().trim().nullable().optional(),
  lines: z.array(challanLineInput).optional(),
});
/** Same flag, same meaning as an invoice's finalize body. */
const finalizeBody = z.object({ confirmBackdatedMonth: z.boolean().optional(), confirmBeforeOpening: z.boolean().optional() }).optional();
const cancelBody = z.object({ reason: z.string().trim().min(1, "Say why the challan is cancelled.") });
const challanQuery = z.object({
  businessId: id.optional(),
  customerId: id.optional(),
  invoiceId: id.optional(),
  invoiceLineId: z.coerce.number().int().positive().optional(),
  status: z.enum(["DRAFT", "FINALIZED", "CANCELLED"]).optional(),
}).strict();
const linesQuery = z.object({ customerId: id, businessId: id.optional() }).strict();
const reportQuery = z.object({
  asOf: date.optional(),
  businessId: id.optional(),
  customerId: id.optional(),
  itemId: id.optional(),
  status: z.enum(["OPEN", "SETTLED", "ALL"]).optional(),
}).strict();

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new RequestValidationError(parsed.error.issues);
  return parsed.data;
}

/** The app numbers every challan (CH-001/26-27); a client-supplied number is refused, as on invoices. */
function refuseNumber(body: unknown): void {
  if (typeof body === "object" && body !== null && "number" in body) {
    throw new RepositoryValidationError("The app numbers this document; leave the number out.");
  }
}

/** The signed-in user (or "api" when auth is off in tests): the audit actor of a repository call. */
const actor = (): string => auditActor.getStore() ?? "api";

export function registerSubscriptionRoutes(app: FastifyInstance, context: SubscriptionRoutesContext): void {
  const { repository } = context;
  const db = repository.db;

  const requireRow = (table: "items" | "challans" | "invoices", rowId: string, label: string): void => {
    if (db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(rowId) === undefined) {
      throw new RepositoryNotFoundError(`${label} ${rowId} was not found.`, rowId);
    }
  };

  /** A challan as the screens want it: the stored challan plus the invoice number and customer name it shows. */
  const present = (challans: readonly Challan[]) => {
    const invoiceNumber = db.prepare("SELECT number FROM invoices WHERE id = ?");
    const customerName = db.prepare("SELECT name FROM customers WHERE id = ?");
    return challans.map((c) => ({
      ...c,
      invoiceNumber: (invoiceNumber.get(c.invoiceId) as { number: string } | undefined)?.number ?? null,
      customerName: (customerName.get(c.customerId) as { name: string } | undefined)?.name ?? null,
    }));
  };

  // ---- item prices
  app.get<{ Params: { id: string } }>("/items/:id/prices", async (request) => {
    requireRow("items", request.params.id, "Item");
    return repository.listItemPrices(request.params.id);
  });

  app.post<{ Params: { id: string } }>("/items/:id/prices", async (request, reply) => {
    requireRow("items", request.params.id, "Item");
    const input = parse(priceBody, request.body);
    return reply.code(201).send(repository.addItemPrice({ itemId: request.params.id, ...input }, actor()));
  });

  app.delete<{ Params: { id: string; priceId: string } }>("/items/:id/prices/:priceId", async (request) => {
    const row = db.prepare("SELECT item_id FROM item_prices WHERE id = ?").get(request.params.priceId) as { item_id: string } | undefined;
    if (row === undefined || row.item_id !== request.params.id) {
      throw new RepositoryNotFoundError(`Price ${request.params.priceId} was not found.`, request.params.priceId);
    }
    repository.removeItemPrice(request.params.priceId, actor());
    return { ok: true };
  });

  // ---- the invoice editor's prefill
  app.get("/subscription-line-defaults", async (request) => {
    const q = parse(defaultsQuery, request.query);
    return subscriptionLineDefaults(db, q.itemId, q.from, q.to);
  });

  // ---- challans
  app.get("/challans", async (request) => present(repository.listChallans(parse(challanQuery, request.query))));

  app.post("/challans", async (request, reply) => {
    refuseNumber(request.body);
    const input = parse(challanCreateBody, request.body);
    const challan = repository.createChallan({
      businessId: input.businessId, customerId: input.customerId, invoiceId: input.invoiceId, challanDate: input.challanDate,
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.lines === undefined ? {} : { lines: input.lines }),
    }, actor());
    return reply.code(201).send(present([challan])[0]);
  });

  app.get<{ Params: { id: string } }>("/challans/:id", async (request) => {
    requireRow("challans", request.params.id, "Challan");
    return present([repository.getChallan(request.params.id)])[0];
  });

  app.put<{ Params: { id: string } }>("/challans/:id", async (request) => {
    refuseNumber(request.body);
    requireRow("challans", request.params.id, "Challan");
    const input = parse(challanUpdateBody, request.body);
    const challan = repository.updateChallan(request.params.id, {
      ...(input.challanDate === undefined ? {} : { challanDate: input.challanDate }),
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.lines === undefined ? {} : { lines: input.lines }),
    }, actor());
    return present([challan])[0];
  });

  app.post<{ Params: { id: string } }>("/challans/:id/finalize", async (request) => {
    requireRow("challans", request.params.id, "Challan");
    const input = parse(finalizeBody, request.body);
    const challan = repository.finalizeChallan(request.params.id, actor(), {
      ...(input?.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {}),
      ...(input?.confirmBeforeOpening === true ? { confirmBeforeOpening: true } : {}),
    });
    return present([challan])[0];
  });

  app.post<{ Params: { id: string } }>("/challans/:id/cancel", async (request) => {
    requireRow("challans", request.params.id, "Challan");
    const input = parse(cancelBody, request.body);
    return present([repository.cancelChallan(request.params.id, input.reason, actor())])[0];
  });

  // ---- one invoice's ordered / delivered / pending, with its challans
  app.get<{ Params: { invoiceId: string } }>("/invoices/:invoiceId/subscription", async (request) => {
    requireRow("invoices", request.params.invoiceId, "Invoice");
    const lines = db.prepare(
      `SELECT l.id, l.item_id, COALESCE(it.name, l.description) AS item_name, l.copies_per_issue, l.issues
         FROM invoice_lines l LEFT JOIN items it ON it.id = l.item_id
        WHERE l.invoice_id = ? AND l.copies_per_issue IS NOT NULL ORDER BY l.id`,
    ).all(request.params.invoiceId) as Array<{ id: number; item_id: string | null; item_name: string; copies_per_issue: number; issues: number | null }>;
    const challansOf = db.prepare(
      `SELECT c.id, c.number, c.challan_date AS challanDate, cl.copies, c.status
         FROM challan_lines cl JOIN challans c ON c.id = cl.challan_id
        WHERE cl.invoice_line_id = ? ORDER BY c.challan_date, c.created_at, c.rowid`,
    );
    return lines.map((l) => {
      const challans = challansOf.all(l.id) as Array<{ id: string; number: string; challanDate: string; copies: number; status: string }>;
      const ordered = l.copies_per_issue * (l.issues ?? 0);
      const delivered = challans.filter((c) => c.status === "FINALIZED").reduce((sum, c) => sum + c.copies, 0);
      return { invoiceLineId: l.id, itemId: l.item_id, itemName: l.item_name, ordered, delivered, pending: ordered - delivered, challans };
    });
  });

  // ---- the settlement picker: a customer's open subscription lines at the stored "today"
  app.get("/subscription-lines", async (request) => {
    const q = parse(linesQuery, request.query);
    return subscriptionReconciliation(db, {
      asOf: repository.today(), customerId: q.customerId, status: "OPEN", ...(q.businessId === undefined ? {} : { businessId: q.businessId }),
    }).filter((r) => !r.unlinked).map((r) => ({
      invoiceLineId: r.invoiceLineId, invoiceId: r.invoiceId, invoiceNumber: r.invoiceNumber, itemId: r.itemId, itemName: r.itemName,
      periodFrom: r.periodFrom, periodTo: r.periodTo, toCollectOrPayBackPaise: r.toCollectOrPayBackPaise, balancePaise: r.balancePaise,
    }));
  });

  // ---- the report (read-only; posts nothing)
  app.get("/reports/subscription-reconciliation", async (request) => {
    const q = parse(reportQuery, request.query);
    return subscriptionReconciliation(db, {
      asOf: q.asOf ?? repository.today(),
      ...(q.businessId === undefined ? {} : { businessId: q.businessId }),
      ...(q.customerId === undefined ? {} : { customerId: q.customerId }),
      ...(q.itemId === undefined ? {} : { itemId: q.itemId }),
      ...(q.status === undefined ? {} : { status: q.status }),
    });
  });
}
