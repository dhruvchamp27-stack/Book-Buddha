/**
 * Read-only routes for invoice / credit-note totals and the Phase 4-5 screens. Nothing here writes.
 *
 *   POST /invoices/preview            body = POST /invoices body; nothing saved -> InvoiceTotals
 *   POST /credit-notes/preview        body = POST /credit-notes body; nothing saved -> CreditNoteTotals
 *   GET  /invoices/summary            ?businessId&customerId&fairId&fromDate&toDate (strict)
 *   GET  /invoices/:invoiceId/returnable
 *   GET  /customers/:id               one customer
 *   GET  /customers/:id/credits       ?businessId&all=true
 *
 * (GET /invoices, GET /invoices/:id, GET /credit-notes[/:id] and GET /payments keep their own routes in
 * server.ts and call the helpers in database/document-reads.ts.) Auth is the server's onRequest hook.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { AccountingError } from "../accounting/engine.js";
import type { CreditNoteLine, Invoice } from "../accounting/types.js";
import { customerCredits, invoiceSummary, previewCreditNoteTotals, previewInvoiceTotals, returnableLines } from "../database/document-reads.js";
import { RepositoryNotFoundError } from "../database/errors.js";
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
  readonly lines: ReadonlyArray<{ readonly itemId?: string | undefined; readonly description: string; readonly quantity: number; readonly unitPricePaise: number; readonly taxRateBasisPoints?: number | null | undefined }>;
}
export interface ParsedCreditNoteBody {
  readonly invoiceId: string;
  readonly lines: ReadonlyArray<CreditNoteLine>;
}

export interface DocumentReadRoutesContext {
  readonly repository: AccountingRepository;
  readonly parseInvoiceBody: (body: unknown) => ParsedInvoiceBody;
  readonly parseCreditNoteBody: (body: unknown) => { invoiceId: string; lines: Array<{ itemId?: string | undefined; description: string; quantity: number; unitPricePaise: number; taxRateBasisPoints?: number | null | undefined; invoiceLineId?: number | undefined }> };
}

const summaryQuery = z.object({
  businessId: z.string().trim().min(1).optional(),
  customerId: z.string().trim().min(1).optional(),
  fairId: z.string().trim().min(1).optional(),
  fromDate: z.string().date().optional(),
  toDate: z.string().date().optional(),
}).strict();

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
        lines: input.lines.map((line) => ({
          ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
          description: line.description,
          quantity: line.quantity,
          unitPricePaise: line.unitPricePaise,
          ...(line.taxRateBasisPoints === undefined ? {} : { taxRateBasisPoints: line.taxRateBasisPoints }),
        })),
      };
      return previewInvoiceTotals(invoice);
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
      })));
    } catch (error) {
      const plain = asPlain400(error);
      if (plain === null) throw error;
      return reply.code(plain.status).send(plain.body);
    }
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
}
