/**
 * HTTP for bill / expense OCR (R15). Two doors:
 *
 *  - `POST /bills/scan`  : a bill file in, a PROPOSAL out. It writes NOTHING (D1): no bill, no
 *    supplier, no attachment. A bad read leaves no trace.
 *  - `POST /bills/scan/save` : the owner has reviewed the proposal; this saves it as an ordinary
 *    DRAFT bill (or expense) and attaches the original file. It never finalizes - posting stays
 *    exactly as it is today. A supplier that is not on file is created only when the caller says
 *    `confirmNewSupplier: true` after being shown it (D2). Everything happens in ONE database
 *    transaction, so a failure at any step leaves no orphan supplier, bill, attachment row or file.
 *
 * Creation goes through the same functions as `POST /suppliers`, `POST /purchase-bills` and
 * `POST /expenses` (passed in by `buildApi`), so every existing rule applies unchanged.
 * Like attachments, the file travels as base64 inside JSON, so the same body limit is used.
 */
import fs from "node:fs";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  DEFAULT_MAX_ATTACHMENT_BYTES,
  getAttachmentPath,
  storeAttachment,
  type Attachment,
  type AttachmentEntityType,
} from "../attachments/attachments.js";
import { RepositoryValidationError, type AccountingRepository } from "../database/repository.js";
import { matchProposal } from "../ocr/match.js";
import type { ReadTextOptions } from "../ocr/read-text.js";
import { scanBill } from "../ocr/scan.js";
import { ATTACHMENT_BODY_LIMIT_BYTES, asRequestError, decodeStrictBase64 } from "./attachment-routes.js";

export interface OcrRoutesContext {
  readonly repository: AccountingRepository;
  /** Folder the attached files live in (the same one the attachment routes use). */
  readonly storageRoot: string;
  /** The `POST /suppliers` code path: validates the body and returns the new id. */
  readonly createSupplier: (body: unknown) => string;
  /** The `POST /purchase-bills` code path: validates the body and creates the DRAFT. */
  readonly createBill: (body: unknown) => { readonly id: string };
  /** The `POST /expenses` code path: validates the body and creates the DRAFT. */
  readonly createExpense: (body: unknown) => { readonly id: string };
  readonly readOptions?: ReadTextOptions;
}

const fileFields = {
  fileName: z.string(),
  mimeType: z.string(),
  contentBase64: z.string(),
};

const scanBody = z.object({ businessId: z.string().trim().min(1), ...fileFields }).strict();

const looseDocument = z.record(z.string(), z.unknown());

const saveBody = z
  .object({
    kind: z.enum(["bill", "expense"]),
    bill: looseDocument.optional(),
    expense: looseDocument.optional(),
    newSupplier: z
      .object({
        name: z.string().trim().min(1),
        gstin: z.string().trim().min(1).nullable().optional(),
        email: z.string().email().optional(),
        phone: z.string().trim().min(1).optional(),
        billingAddress: z.string().trim().min(1).optional(),
        shippingAddress: z.string().trim().min(1).optional(),
        internalNotes: z.string().trim().min(1).optional(),
      })
      .strict()
      .optional(),
    confirmNewSupplier: z.boolean().optional(),
    file: z.object(fileFields).strict(),
  })
  .strict();

function parseOrRefuse<T>(schema: z.ZodType<T>, body: unknown): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new RepositoryValidationError(
      parsed.error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`).join("; "),
    );
  }
  return parsed.data;
}

function companyOfBusiness(repository: AccountingRepository, businessId: unknown): string {
  if (typeof businessId !== "string" || businessId.trim() === "") {
    throw new RepositoryValidationError("businessId is required.");
  }
  const business = repository.listBusinesses().find((candidate) => candidate.id === businessId);
  if (business === undefined) throw new RepositoryValidationError(`Business ${businessId} was not found.`);
  return business.companyId;
}

function decodeFile(file: { fileName: string; mimeType: string; contentBase64: string }): Buffer {
  const content = decodeStrictBase64(file.contentBase64);
  if (content.length === 0) throw new RepositoryValidationError("The file is empty.");
  if (content.length > DEFAULT_MAX_ATTACHMENT_BYTES) {
    throw new RepositoryValidationError(
      `The file is too large (${content.length} bytes; the limit is ${DEFAULT_MAX_ATTACHMENT_BYTES} bytes).`,
    );
  }
  return content;
}

export function registerOcrRoutes(app: FastifyInstance, context: OcrRoutesContext): void {
  const { repository } = context;

  app.post("/bills/scan", { bodyLimit: ATTACHMENT_BODY_LIMIT_BYTES }, async (request) => {
    const input = parseOrRefuse(scanBody, request.body);
    const companyId = companyOfBusiness(repository, input.businessId);
    const content = decodeFile(input);
    const { text, source, proposal, warnings } = await scanBill(content, input.mimeType, context.readOptions);
    const matches = matchProposal(proposal, {
      suppliers: repository.listSuppliers(companyId).map((supplier) => ({
        id: supplier.id,
        name: supplier.name,
        gstin: supplier.gstin,
        active: supplier.active,
      })),
      items: repository.listItems(companyId).map((item) => ({ id: item.id, name: item.name, active: item.active })),
      findItemsByBarcode: (code) =>
        repository.findItemsByBarcode(companyId, code).map((item) => ({ id: item.id, name: item.name, active: item.active })),
    });
    return { proposal, matches, warnings, rawText: text, source };
  });

  app.post("/bills/scan/save", { bodyLimit: ATTACHMENT_BODY_LIMIT_BYTES }, async (request, reply) => {
    const input = parseOrRefuse(saveBody, request.body);
    const document = input.kind === "bill" ? input.bill : input.expense;
    if (document === undefined) {
      throw new RepositoryValidationError(`A ${input.kind} to save is required (field "${input.kind}").`);
    }
    if (input.newSupplier !== undefined && document["supplierId"] !== undefined) {
      throw new RepositoryValidationError("Give either supplierId or newSupplier, not both.");
    }
    // D2: the owner is shown the new supplier and confirms it BEFORE anything is created.
    if (input.newSupplier !== undefined && input.confirmNewSupplier !== true) {
      return reply.code(400).send({
        error:
          `The supplier "${input.newSupplier.name}" is not on file yet. Check its details and confirm ` +
          "(confirmNewSupplier) to create it and save the bill; nothing was created.",
        code: "CONFIRMATION_REQUIRED",
        details: { needs: ["NEW_SUPPLIER"], newSupplier: input.newSupplier },
        needsConfirmation: "newSupplier",
        newSupplier: input.newSupplier,
      });
    }
    const companyId = companyOfBusiness(repository, document["businessId"]);
    const content = decodeFile(input.file);
    const entityType: AttachmentEntityType = input.kind === "bill" ? "PURCHASE_BILL" : "EXPENSE";

    let stored: Attachment | null = null;
    try {
      const saved = repository.db.transaction(() => {
        let supplierId = document["supplierId"];
        let createdSupplier = false;
        if (input.newSupplier !== undefined) {
          const { gstin, ...rest } = input.newSupplier;
          supplierId = context.createSupplier({ companyId, ...rest, ...(gstin === null || gstin === undefined ? {} : { gstin }) });
          createdSupplier = true;
        }
        const body = { ...document, ...(supplierId === undefined ? {} : { supplierId }) };
        const created = input.kind === "bill" ? context.createBill(body) : context.createExpense(body);
        stored = asRequestError(() =>
          storeAttachment(repository.db, context.storageRoot, {
            entityType,
            entityId: created.id,
            originalFilename: input.file.fileName,
            mimeType: input.file.mimeType,
            content,
          }),
        );
        return { created, supplierId, createdSupplier };
      })();
      return reply.code(201).send({
        kind: input.kind,
        [input.kind]: saved.created,
        supplierId: saved.supplierId ?? null,
        createdSupplier: saved.createdSupplier,
        attachment: stored,
      });
    } catch (error) {
      // The transaction rolled the rows back; make sure the file is gone too (a commit failure
      // after the file was written is the only way it could remain).
      if (stored !== null) {
        try {
          fs.rmSync(getAttachmentPath(context.storageRoot, stored), { force: true });
        } catch {
          // best effort: the rows are already rolled back
        }
      }
      throw error;
    }
  });
}
