/**
 * Read-only routes for invoice / credit-note totals and the Phase 4-5 screens. Nothing here writes.
 *
 *   POST /invoices/preview            body = POST /invoices body; nothing saved -> InvoiceTotals
 *   POST /credit-notes/preview        body = POST /credit-notes body; nothing saved -> CreditNoteTotals
 *   GET  /invoices/summary            ?businessId&customerId&projectId&fromDate&toDate (strict)
 *   GET  /invoices/:invoiceId/returnable
 *   GET  /customers/:id               one customer
 *   GET  /customers/:id/credits       ?businessId&all=true
 *   POST /purchase-bills/preview      body = POST /purchase-bills body (number optional); nothing saved -> InvoiceTotals
 *   POST /expenses/preview            body = POST /expenses body (number optional); nothing saved -> InvoiceTotals
 *   GET  /purchase-bills/:id/totals   saved bill: InvoiceTotals + paid / returned / creditUsed / balanceDue (server figures)
 *   GET  /expenses/:id/totals         same for an expense
 *   GET  /purchase-bills/balances     ?businessId -> [{ id, paidPaise, returnedPaise, creditUsedPaise, balanceDuePaise }]
 *   GET  /expenses/balances           same for expenses
 *   POST /purchase-returns/preview    body = POST /purchase-returns body (reason optional); nothing saved -> PurchaseReturnFigures
 *   GET  /purchase-returns/:returnId/totals   the same figures for a saved return
 *   GET  /suppliers/:id               one supplier
 *   GET  /suppliers/:id/credits       ?businessId&all=true
 *
 * (GET /invoices, GET /invoices/:id, GET /credit-notes[/:id] and GET /payments keep their own routes in
 * server.ts and call the helpers in database/document-reads.ts.) Auth is the server's onRequest hook.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AccountingError } from "../accounting/engine.js";
import type { CreditNoteLine, Invoice, SubscriptionSettlement } from "../accounting/types.js";
import { prepareSubscriptionDocument } from "../subscriptions/subscription-invoice.js";
import { customerCredits, invoiceSummary, previewCreditNoteTotals, previewExpenseTotals, previewInvoiceTotals, previewPurchaseBillTotals, returnableLines, savedBillTotals, savedExpenseTotals, supplierCredits } from "../database/document-reads.js";
import { RepositoryNotFoundError, RepositoryValidationError } from "../database/errors.js";
import type { PurchaseBillInput } from "../database/purchasing-types.js";
import type { AccountingRepository } from "../database/repository.js";
import { RequestValidationError } from "./error-envelope.js";

/** The body the invoice and credit-note previews share with their create routes (parsed by server.ts's own schemas). */
export interface ParsedInvoiceBody {
  readonly id?: string | undefined;
  readonly status: "DRAFT" | "QUOTATION";
  readonly businessId: string;
  readonly customerId: string;
  readonly paymentAccount: "CASH" | "RECEIVABLES";
  readonly invoiceDate: string;
  readonly dueDate?: string | undefined;
  readonly discountPaise: number;
  readonly extraChargePaise: number;
  readonly taxType: "NONE" | "CGST_SGST" | "IGST";
  readonly taxRateBasisPoints: number;
  /** A subscription line may leave quantity and rate out; prepareSubscriptionDocument fills them (see the preview below). */
  readonly lines: ReadonlyArray<{
    readonly itemId?: string | undefined; readonly description: string; readonly quantity?: number | undefined; readonly unitPricePaise?: number | undefined;
    readonly taxRateBasisPoints?: number | null | undefined; readonly copiesPerIssue?: number | undefined; readonly issues?: number | undefined;
  }>;
  readonly subscriptionFrom?: string | undefined;
  readonly subscriptionTo?: string | undefined;
  readonly subscriptionSettlements?: ReadonlyArray<SubscriptionSettlement> | undefined;
}
export interface ParsedCreditNoteBody {
  readonly invoiceId: string;
  readonly lines: ReadonlyArray<CreditNoteLine>;
}

/** The bill / expense preview bodies: the create bodies, parsed by server.ts's own schemas (number defaulted, date defaulted). */
export type ParsedBillBody = Omit<PurchaseBillInput, "billDate"> & { readonly billDate?: string };
export interface ParsedExpenseBody {
  readonly amountPaise: number;
  readonly taxType?: "NONE" | "CGST_SGST" | "IGST" | undefined;
  readonly taxRateBasisPoints?: number | undefined;
  readonly roundOffPaise?: number | undefined;
}

export interface DocumentReadRoutesContext {
  readonly repository: AccountingRepository;
  readonly parseInvoiceBody: (body: unknown) => ParsedInvoiceBody;
  readonly parseBillBody: (body: unknown) => ParsedBillBody;
  readonly parseExpenseBody: (body: unknown) => ParsedExpenseBody;
  readonly parseReturnBody: (body: unknown) => { billId: string; returnDate?: string | undefined; lines: Array<{ itemId?: string | undefined; description: string; quantity: number; unitPricePaise: number; taxRateBasisPoints?: number | null | undefined }> };
  readonly parseCreditNoteBody: (body: unknown) => { invoiceId: string; subscriptionSettlements?: ReadonlyArray<SubscriptionSettlement> | undefined; lines: Array<{ itemId?: string | undefined; description: string; quantity: number; unitPricePaise: number; taxRateBasisPoints?: number | null | undefined; invoiceLineId?: number | undefined }> };
}

const summaryQuery = z.object({
  businessId: z.string().trim().min(1).optional(),
  customerId: z.string().trim().min(1).optional(),
  projectId: z.string().trim().min(1).optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
}).strict();

const balancesQuery = z.object({ businessId: z.string().trim().min(1).optional() }).strict();

const creditsQuery = z.object({
  businessId: z.string().trim().min(1).optional(),
  all: z.enum(["true", "false"]).optional(),
}).strict();

export function registerDocumentReadRoutes(app: FastifyInstance, context: DocumentReadRoutesContext): void {
  const { repository } = context;

  /** A refusal of the preview is a plain 400 `{ error }` carrying the first plain message. */
  const asPlain400 = (error: unknown): { status: number; body: Record<string, unknown> } | null => {
    if (error instanceof RequestValidationError) {
      const first = error.issues[0]?.message ?? error.message;
      return { status: 400, body: { error: first, code: "VALIDATION", issues: error.issues.map((i) => ({ path: i.path.filter((p) => typeof p !== "symbol"), message: i.message })) } };
    }
    if (error instanceof AccountingError) return { status: 400, body: { error: error.message, code: "VALIDATION" } };
    return null;
  };
  /** The purchase previews also refuse through the repository's own plain messages (same 400, same shape). */
  const asPurchasePlain400 = (error: unknown): { status: number; body: Record<string, unknown> } | null =>
    error instanceof RepositoryValidationError ? { status: 400, body: { error: error.message, code: "VALIDATION" } } : asPlain400(error);

  app.post("/invoices/preview", async (request, reply) => {
    try {
      const input = context.parseInvoiceBody(request.body);
      const invoice: Invoice = {
        id: input.id ?? "preview",
        number: "PREVIEW",
        businessId: input.businessId,
        customerId: input.customerId,
        invoiceDate: input.invoiceDate,
        ...(input.dueDate === undefined ? {} : { dueDate: input.dueDate }),
        discountPaise: input.discountPaise,
        extraChargePaise: input.extraChargePaise,
        taxType: input.taxType,
        taxRateBasisPoints: input.taxRateBasisPoints,
        paymentAccount: input.paymentAccount,
        status: input.status,
        ...(input.subscriptionFrom === undefined ? {} : { subscriptionFrom: input.subscriptionFrom }),
        ...(input.subscriptionTo === undefined ? {} : { subscriptionTo: input.subscriptionTo }),
        ...(input.subscriptionSettlements === undefined || input.subscriptionSettlements.length === 0 ? {} : { subscriptionSettlements: input.subscriptionSettlements }),
        lines: input.lines.map((line) => ({
          ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
          description: line.description,
          // Left out only on a subscription line, which prepareSubscriptionDocument fills in below.
          ...(line.quantity === undefined ? {} : { quantity: line.quantity }),
          ...(line.unitPricePaise === undefined ? {} : { unitPricePaise: line.unitPricePaise }),
          ...(line.taxRateBasisPoints === undefined ? {} : { taxRateBasisPoints: line.taxRateBasisPoints }),
          ...(line.copiesPerIssue === undefined ? {} : { copiesPerIssue: line.copiesPerIssue }),
          ...(line.issues === undefined ? {} : { issues: line.issues }),
        })),
      } as Invoice;
      // The same work saving does: issues, quantity and the dated rate. A normal invoice comes back untouched.
      return previewInvoiceTotals(prepareSubscriptionDocument(repository.db, invoice));
    } catch (error) {
      const plain = asPlain400(error);
      if (plain === null) throw error;
      return reply.code(plain.status).send(plain.body);
    }
  });

  app.post("/credit-notes/preview", async (request, reply) => {
    try {
      const input = context.parseCreditNoteBody(request.body);
      return previewCreditNoteTotals(repository, input.invoiceId, input.lines.map((line) => ({
        ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        ...(line.taxRateBasisPoints === undefined ? {} : { taxRateBasisPoints: line.taxRateBasisPoints }),
        ...(line.invoiceLineId === undefined ? {} : { invoiceLineId: line.invoiceLineId }),
      })), input.subscriptionSettlements ?? []);
    } catch (error) {
      const plain = asPlain400(error);
      if (plain === null) throw error;
      return reply.code(plain.status).send(plain.body);
    }
  });

  app.post("/purchase-bills/preview", async (request, reply) => {
    try {
      return previewPurchaseBillTotals(repository, context.parseBillBody(request.body));
    } catch (error) {
      const plain = asPurchasePlain400(error);
      if (plain === null) throw error;
      return reply.code(plain.status).send(plain.body);
    }
  });

  app.post("/expenses/preview", async (request, reply) => {
    try {
      return previewExpenseTotals(repository, context.parseExpenseBody(request.body));
    } catch (error) {
      const plain = asPurchasePlain400(error);
      if (plain === null) throw error;
      return reply.code(plain.status).send(plain.body);
    }
  });

  app.post("/purchase-returns/preview", async (request, reply) => {
    try {
      const input = context.parseReturnBody(request.body);
      return repository.previewPurchaseReturn({
        billId: input.billId,
        ...(input.returnDate === undefined ? {} : { returnDate: input.returnDate }),
        lines: input.lines.map((line) => ({
          ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
          description: line.description, quantity: line.quantity, unitPricePaise: line.unitPricePaise,
          ...(line.taxRateBasisPoints === undefined ? {} : { taxRateBasisPoints: line.taxRateBasisPoints }),
        })),
      });
    } catch (error) {
      const plain = asPurchasePlain400(error);
      if (plain === null) throw error;
      return reply.code(plain.status).send(plain.body);
    }
  });

  app.get<{ Params: { returnId: string } }>("/purchase-returns/:returnId/totals", async (request, reply) => {
    try {
      repository.getPurchaseReturn(request.params.returnId);
    } catch {
      throw new RepositoryNotFoundError(`Purchase return ${request.params.returnId} was not found.`, request.params.returnId);
    }
    try {
      return repository.getPurchaseReturnFigures(request.params.returnId);
    } catch (error) {
      const plain = asPurchasePlain400(error);
      if (plain === null) throw error;
      return reply.code(plain.status).send(plain.body);
    }
  });

  app.get<{ Params: { id: string } }>("/purchase-bills/:id/totals", async (request) => savedBillTotals(repository, request.params.id));
  app.get<{ Params: { id: string } }>("/expenses/:id/totals", async (request) => savedExpenseTotals(repository, request.params.id));

  app.get("/purchase-bills/balances", async (request) => {
    const parsed = balancesQuery.safeParse(request.query);
    if (!parsed.success) throw new RequestValidationError(parsed.error.issues);
    return repository.listPurchaseBillBalances(parsed.data.businessId === undefined ? {} : { businessId: parsed.data.businessId });
  });
  app.get("/expenses/balances", async (request) => {
    const parsed = balancesQuery.safeParse(request.query);
    if (!parsed.success) throw new RequestValidationError(parsed.error.issues);
    return repository.listExpenseBalances(parsed.data.businessId === undefined ? {} : { businessId: parsed.data.businessId });
  });

  app.get("/invoices/summary", async (request) => {
    const parsed = summaryQuery.safeParse(request.query);
    if (!parsed.success) throw new RequestValidationError(parsed.error.issues);
    return invoiceSummary(repository, parsed.data);
  });

  app.get<{ Params: { invoiceId: string } }>("/invoices/:invoiceId/returnable", async (request) =>
    returnableLines(repository, request.params.invoiceId));

  app.get<{ Params: { id: string } }>("/customers/:id", async (request) => {
    try {
      return repository.getCustomer(request.params.id);
    } catch {
      throw new RepositoryNotFoundError(`Customer ${request.params.id} was not found.`, request.params.id);
    }
  });

  app.get<{ Params: { id: string } }>("/customers/:id/credits", async (request) => {
    const parsed = creditsQuery.safeParse(request.query);
    if (!parsed.success) throw new RequestValidationError(parsed.error.issues);
    return customerCredits(repository, request.params.id, { businessId: parsed.data.businessId, all: parsed.data.all === "true" });
  });

  app.get<{ Params: { id: string } }>("/suppliers/:id", async (request) => {
    try {
      return repository.getSupplier(request.params.id);
    } catch {
      throw new RepositoryNotFoundError(`Supplier ${request.params.id} was not found.`, request.params.id);
    }
  });

  app.get<{ Params: { id: string } }>("/suppliers/:id/credits", async (request) => {
    const parsed = creditsQuery.safeParse(request.query);
    if (!parsed.success) throw new RequestValidationError(parsed.error.issues);
    return supplierCredits(repository, request.params.id, { businessId: parsed.data.businessId, all: parsed.data.all === "true" });
  });
}
