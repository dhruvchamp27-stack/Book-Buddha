import { inventoryValuationTotals, openItemTotals, projectSalesTotals, salesByItemTotals, stockMovementTotals, transactionListTotals, trialBalanceTotals } from "../database/report-totals.js";
import Fastify, { type FastifyContextConfig, type FastifyInstance } from "fastify";
import { randomUUID } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { z } from "zod";
import { registerToday } from "../database/ist-date.js";
import { mapError, RequestValidationError } from "./error-envelope.js";
import { barcodeWarnings } from "../database/barcode.js";
import { registerAttachmentRoutes } from "./attachment-routes.js";
import { registerOcrRoutes } from "./ocr-routes.js";
import type { ReadTextOptions } from "../ocr/read-text.js";
import { registerBackupRoutes } from "./backup-routes.js";
import { registerExportRoutes } from "./export-routes.js";
import { registerReportColumnsRoutes } from "./report-columns-routes.js";
import { registerSavedReportRoutes } from "./saved-reports-routes.js";
import { registerImportRoutes } from "./import-routes.js";
import { registerBankAccountRoutes } from "./bank-account-routes.js";
import { registerMoneyMovementRoutes } from "./money-movement-routes.js";
import { registerReconciliationRoutes } from "./reconciliation-routes.js";
import { registerStatementImportRoutes } from "./statement-import-routes.js";
import { registerBankRuleRoutes } from "./bank-rules-routes.js";
import { registerReviewQueueRoutes } from "./review-queue-routes.js";
import { registerCashFlowRoutes } from "./cash-flow-routes.js";
import { registerSubscriptionRoutes } from "./subscription-routes.js";
import { registerDashboardRoutes } from "./dashboard-routes.js";
import { registerDocumentReadRoutes } from "./document-read-routes.js";
import { invoiceWithTotals, listInvoiceRows, storedCreditNoteTotals, withPaymentModes } from "../database/document-reads.js";
import { suggestFor } from "../banking/bank-rules.js";
import type { InvoiceLine, NewCreditNote, NewInvoice } from "../accounting/types.js";
import { ACCOUNT_TYPES } from "../database/chart-accounts-schema.js";
import { auditActor, requireAuditActor } from "../database/audit-log.js";
import {
  AccountingRepository,
  AuthenticationError,
  CUSTOMER_CLASSIFICATIONS,
  CUSTOMER_NUMBERING_CATEGORIES,
  RepositoryValidationError,
} from "../database/repository.js";

const id = z.string().trim().min(1);
const name = z.string().trim().min(1);
const isoDateParam = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date written as YYYY-MM-DD.");
// The 0-100% range of a rate and the under-Rs-1 size of a round-off are checked in the repository, which owns
// the plain-English messages and answers 400 { error } through the same path as every other refusal.
/** I-Q1: a line's own GST rate in basis points (1800 = 18%); null / absent = the document's rate applies. */
const lineRate = z.number().int().nullable().optional();
/** I-Q6: a typed round-off on a bill or expense: whole paise, signed, under Rs 1 (default 0). */
const typedRoundOff = z.number().int().default(0);
const invoiceLine = z.object({
  itemId: id.optional(),
  description: name,
  quantity: z.number().int().positive(),
  unitPricePaise: z.number().int().nonnegative(),
  taxRateBasisPoints: lineRate,
});
/** I-2: a credit-note line may also name the invoice line it gives back. */
const creditNoteLine = invoiceLine.extend({ invoiceLineId: z.number().int().positive().optional() });
/** Magazine subscriptions: a "previous subscription balance" names one subscription invoice line (the repository checks the rest). */
const subscriptionSettlement = z.object({ invoiceLineId: z.number().int().positive(), amountPaise: z.number().int().refine((n) => n !== 0, "Enter a non-zero amount.") });
const subscriptionSettlements = z.array(subscriptionSettlement).optional();
/** Maps a parsed line to what the repository takes, dropping what the client left out. */
/** A preview body may leave the number out (the app numbers a document only when it is saved). */
const withPreviewNumber = (body: unknown): unknown =>
  typeof body === "object" && body !== null && !Array.isArray(body) && (body as Record<string, unknown>)["number"] === undefined ? { ...body, number: "PREVIEW" } : body;
const lineRateOf = (line: { taxRateBasisPoints?: number | null | undefined }): { taxRateBasisPoints?: number | null } =>
  line.taxRateBasisPoints === undefined ? {} : { taxRateBasisPoints: line.taxRateBasisPoints };

const companyInput = z.object({
  name,
  accountingBasis: z.enum(["CASH", "ACCRUAL"]).default("ACCRUAL"),
});
const businessInput = z.object({ companyId: id, name });
const businessPatchInput = z.object({ name: name.optional(), address: z.string().nullable().optional() }).strict();
/** P10-Q1. Any of these switches /audit-events to the timeline shape (newest first, paged). */
const auditTimelineQuery = z.object({
  fromDate: isoDateParam.optional(),
  toDate: isoDateParam.optional(),
  action: id.optional(),
  entityType: id.optional(),
  entityId: id.optional(),
  companyId: id.optional(),
  order: z.enum(["asc", "desc"]).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  before: z.coerce.number().int().min(1).optional(),
}).strict().transform((value) => definedOnly(value));
const booksCheckQuery = z.object({ companyId: id, businessId: id.optional() }).strict();
const optionalText = z.string().trim().min(1);
/**
 * R12b. WHERE money went (any CASH/BANK-role account, default CASH), HOW (a payment_modes code) and
 * the reference (UTR / cheque number). All optional; the repository validates them against the
 * company and answers 400 with a plain message when one is wrong.
 */
const moneyFields = {
  moneyAccount: id.optional(),
  paymentMode: id.optional(),
  paymentReference: z.string().trim().max(100).optional(),
};
const customerInput = z.object({
  companyId: id,
  name,
  email: z.string().email().optional(),
  phone: z.string().trim().min(1).optional(),
  classification: z.enum(CUSTOMER_CLASSIFICATIONS).optional(),
  gstin: optionalText.optional(),
  website: optionalText.optional(),
  phone2: optionalText.optional(),
  billingAddress: optionalText.optional(),
  shippingAddress: optionalText.optional(),
  internalNotes: optionalText.optional(),
  numberingCategory: z.enum(CUSTOMER_NUMBERING_CATEGORIES).optional(),
});
const nullableText = optionalText.nullable().optional();
const customerPatchInput = z.object({
  name: name.optional(),
  email: z.string().email().nullable().optional(),
  phone: nullableText,
  classification: z.enum(CUSTOMER_CLASSIFICATIONS).nullable().optional(),
  gstin: nullableText,
  website: nullableText,
  phone2: nullableText,
  billingAddress: nullableText,
  shippingAddress: nullableText,
  internalNotes: nullableText,
});
const itemInput = z.object({
  companyId: id,
  name,
  unit: name,
  trackStock: z.boolean().optional(),
  description: optionalText.optional(),
  sellingPricePaise: z.number().int().nonnegative().optional(),
  costPricePaise: z.number().int().nonnegative().optional(),
  mrpPaise: z.number().int().nonnegative().optional(),
  reorderThreshold: z.number().int().nonnegative().optional(),
  defaultTaxRateBasisPoints: z.number().int().optional(),
  barcode: z.string().nullable().optional(),
  /** Magazine items: how often an issue comes out. */
  issueFrequency: z.enum(["WEEKLY", "FORTNIGHTLY", "MONTHLY", "QUARTERLY"]).nullable().optional(),
});
const itemPatchInput = z.object({
  name: name.optional(),
  unit: name.optional(),
  description: nullableText,
  sellingPricePaise: z.number().int().nonnegative().nullable().optional(),
  costPricePaise: z.number().int().nonnegative().nullable().optional(),
  mrpPaise: z.number().int().nonnegative().nullable().optional(),
  reorderThreshold: z.number().int().nonnegative().nullable().optional(),
  defaultTaxRateBasisPoints: z.number().int().nullable().optional(),
  barcode: z.string().nullable().optional(),
  issueFrequency: z.enum(["WEEKLY", "FORTNIGHTLY", "MONTHLY", "QUARTERLY"]).nullable().optional(),
});
const activeInput = z.object({ active: z.boolean() });
// Chart of accounts (S2-1). No role, no normal side, no cash-view flag: control accounts are the
// engine's own and the rest is derived from the class.
const accountInput = z.object({
  companyId: id,
  code: z.string().trim().min(2).max(40),
  name: name,
  type: z.enum(ACCOUNT_TYPES),
  parentCode: id.optional(),
});
const accountRenameInput = z.object({ name: name });
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date written as YYYY-MM-DD");
const financialYearInput = z.object({ businessId: id, startsOn: isoDate, endsOn: isoDate });
const lockInput = z
  .object({ locked: z.boolean(), reason: z.string().trim().min(1).optional() })
  .superRefine((value, ctx) => {
    if (!value.locked && value.reason === undefined) {
      ctx.addIssue({ code: "custom", path: ["reason"], message: "Say why you are reopening this financial year." });
    }
  });
/** R8. Cancelling a payment: an optional reason, recorded on the row beside the reversal. */
const cancellationInput = z.object({ reason: z.string().trim().min(1).optional() })
  .strict().transform((value) => definedOnly(value));
const openingBalanceInput = z.object({
  businessId: id,
  asAt: isoDate,
  confirmBackdatedMonth: z.boolean().optional(),
  confirmOpeningOverlap: z.boolean().optional(),
  lines: z
    .array(z.object({ account: id, debitPaise: z.number().int().nonnegative(), creditPaise: z.number().int().nonnegative() }))
    .min(1),
});
const openingBalanceReverseInput = z.object({ reversedOn: isoDate, confirmBackdatedMonth: z.boolean().optional(), confirmOpeningOverlap: z.boolean().optional() });
const openingCustomerBalanceInput = z.object({
  businessId: id,
  customerId: id,
  asAt: isoDate,
  amountPaise: z.number().int().positive(),
  incomePaise: z.number().int().nonnegative().default(0),
  incomeAccount: id.optional(),
  confirmBackdatedMonth: z.boolean().optional(),
  confirmOpeningOverlap: z.boolean().optional(),
});
const openingSupplierBalanceInput = z.object({ businessId: id, supplierId: id, asAt: isoDate, amountPaise: z.number().int().positive(), confirmBackdatedMonth: z.boolean().optional(), confirmOpeningOverlap: z.boolean().optional() });
const openingReceiptInput = z.object({ amountPaise: z.number().int().positive(), receivedOn: isoDate, confirmBackdatedMonth: z.boolean().optional(), paymentAccount: z.enum(["CASH", "BANK"]).optional(), ...moneyFields });
const openingSettlementInput = z.object({ amountPaise: z.number().int().positive(), paidOn: isoDate, confirmBackdatedMonth: z.boolean().optional(), paymentAccount: z.enum(["CASH", "BANK"]).optional(), ...moneyFields });
// FIX-3c: opening CREDIT balances (customer in credit / supplier in debit) and their refunds / receipts.
const openingCustomerCreditInput = z.object({ businessId: id, customerId: id, asAt: isoDate, amountPaise: z.number().int().positive(), confirmBackdatedMonth: z.boolean().optional(), confirmOpeningOverlap: z.boolean().optional() });
const openingSupplierCreditInput = z.object({ businessId: id, supplierId: id, asAt: isoDate, amountPaise: z.number().int().positive(), confirmBackdatedMonth: z.boolean().optional(), confirmOpeningOverlap: z.boolean().optional() });
/** A2: a list route on an unknown parent answers 400 in plain words, not an empty list or a 500. */
function requireRow(
  repository: AccountingRepository,
  table: "credit_notes" | "opening_customer_credits" | "opening_supplier_credits",
  rowId: string,
  label: string,
): void {
  if (repository.db.prepare(`SELECT 1 FROM ${table} WHERE id = ?`).get(rowId) === undefined) {
    throw new RepositoryValidationError(`No ${label} ${rowId}.`);
  }
}
const openingCreditReverseInput =z.object({ reversedOn: isoDate, confirmBackdatedMonth: z.boolean().optional() });
const openingCreditRefundInput = z.object({ amountPaise: z.number().int().positive(), refundedOn: isoDate, confirmBackdatedMonth: z.boolean().optional(), paymentAccount: z.enum(["CASH", "BANK"]).optional(), ...moneyFields });
const openingCreditApplicationInput = z.object({ invoiceId: id, amountPaise: z.number().int().positive(), appliedOn: isoDate, confirmBackdatedMonth: z.boolean().optional() });
const openingSupplierCreditApplicationInput = z.object({ billId: id, amountPaise: z.number().int().positive(), appliedOn: isoDate, confirmBackdatedMonth: z.boolean().optional() });
const openingCreditReceiptInput = z.object({ amountPaise: z.number().int().positive(), receivedOn: isoDate, confirmBackdatedMonth: z.boolean().optional(), paymentAccount: z.enum(["CASH", "BANK"]).optional(), ...moneyFields });
const activeOnlyQuery = (value: string | undefined): boolean => value === "true" || value === "1";
/**
 * An invoice / quotation line. A subscription line (copiesPerIssue given) may leave quantity and rate out: the
 * repository works them out (issues from the item's frequency, quantity = copies x issues, the dated price on the
 * start date). Any other line must state both (checked in invoiceInput's superRefine).
 */
const subscriptionInvoiceLine = z.object({
  itemId: id.optional(),
  description: name,
  quantity: z.number().int().positive().optional(),
  unitPricePaise: z.number().int().nonnegative().optional(),
  taxRateBasisPoints: lineRate,
  copiesPerIssue: z.number().int().positive().optional(),
  issues: z.number().int().positive().optional(),
});
type ParsedInvoiceLine = z.infer<typeof subscriptionInvoiceLine>;
/** Maps a parsed invoice line to what the repository takes, dropping what the client left out. */
const invoiceLineOf = (line: ParsedInvoiceLine): InvoiceLine => ({
  ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
  description: line.description,
  // Absent on a subscription line only: prepareSubscriptionDocument fills them. Never defaulted to 0 here (a 0 rate would stick).
  ...definedOnly({ quantity: line.quantity, unitPricePaise: line.unitPricePaise }),
  ...lineRateOf(line),
  ...(line.copiesPerIssue === undefined ? {} : { copiesPerIssue: line.copiesPerIssue }),
  ...(line.issues === undefined ? {} : { issues: line.issues }),
}) as unknown as InvoiceLine;
const subscriptionFieldsOf = (input: {
  subscriptionFrom?: string | undefined; subscriptionTo?: string | undefined;
  subscriptionSettlements?: ReadonlyArray<{ invoiceLineId: number; amountPaise: number }> | undefined;
}): { subscriptionFrom?: string; subscriptionTo?: string; subscriptionSettlements?: ReadonlyArray<{ invoiceLineId: number; amountPaise: number }> } => ({
  ...(input.subscriptionFrom === undefined ? {} : { subscriptionFrom: input.subscriptionFrom }),
  ...(input.subscriptionTo === undefined ? {} : { subscriptionTo: input.subscriptionTo }),
  ...(input.subscriptionSettlements === undefined || input.subscriptionSettlements.length === 0 ? {} : { subscriptionSettlements: input.subscriptionSettlements }),
});
const invoiceInput = z.object({
  id: id.optional(),
  status: z.enum(["DRAFT", "QUOTATION"]).default("DRAFT"),
  businessId: id,
  customerId: id,
  paymentAccount: z.enum(["CASH", "RECEIVABLES"]),
  ...moneyFields,
  projectId: id.optional(),
  buyerName: name.optional(),
  buyerContact: z.string().trim().min(1).optional(),
  invoiceDate: z.string().date().optional(), // omitted: filled from the one clock at request time
  dueDate: z.string().date().optional(),
  discountPaise: z.number().int().nonnegative().default(0),
  extraChargePaise: z.number().int().nonnegative().default(0),
  notes: z.string().trim().optional(),
  paymentTerms: z.string().trim().optional(),
  taxType: z.enum(["NONE", "CGST_SGST", "IGST"]).default("NONE"),
  taxRateBasisPoints: z.number().int().min(0).max(10000).default(0),
  lines: z.array(subscriptionInvoiceLine),
  /** Magazine subscriptions: the period covered (the repository checks both are given and in order). */
  subscriptionFrom: isoDate.optional(),
  subscriptionTo: isoDate.optional(),
  subscriptionSettlements,
}).superRefine((input, context) => {
  input.lines.forEach((line, index) => {
    const message = "Invalid input: expected number, received undefined";
    if (line.quantity === undefined && line.copiesPerIssue === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["lines", index, "quantity"], message });
    if (line.unitPricePaise === undefined && line.copiesPerIssue === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["lines", index, "unitPricePaise"], message });
  });
  if (input.lines.length === 0 && (input.subscriptionSettlements ?? []).length === 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["lines"], message: "Add at least one line or a previous subscription balance." });
  }
  if (input.dueDate !== undefined && input.invoiceDate !== undefined && input.dueDate < input.invoiceDate) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["dueDate"],
      message: "Due date cannot be before the invoice date.",
    });
  }
  const subtotal = input.lines.reduce(
    (total, line) => total + (line.quantity ?? 0) * (line.unitPricePaise ?? 0),
    0,
  );
  // A subscription document has no subtotal here (its rate comes from the item's dated price), so the subtotal rule
  // does not apply to it: the subscription rules refuse a discount with their own message.
  const isSubscription = input.subscriptionFrom !== undefined || input.subscriptionTo !== undefined;
  if (!isSubscription && input.discountPaise > subtotal) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["discountPaise"],
      message: "Discount cannot exceed the invoice subtotal.",
    });
  }
  if (input.taxType === "NONE" && input.taxRateBasisPoints !== 0) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["taxType"], message: "A tax rate requires a tax type." });
  }
  // I-Q1: the document rate is only the fallback, so a taxed invoice is fine at document rate 0 as long
  // as some line states a positive rate of its own.
  if (input.taxType !== "NONE" && input.taxRateBasisPoints === 0 && !input.lines.some((line) => (line.taxRateBasisPoints ?? 0) > 0)) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ["taxRateBasisPoints"], message: "Tax rate must be positive for a taxable invoice." });
  }
});
const supplierInput = z.object({
  companyId: id,
  name,
  email: z.string().email().optional(),
  phone: optionalText.optional(),
  phone2: optionalText.optional(),
  classification: z.enum(CUSTOMER_CLASSIFICATIONS).optional(),
  gstin: optionalText.optional(),
  website: optionalText.optional(),
  billingAddress: optionalText.optional(),
  shippingAddress: optionalText.optional(),
  internalNotes: optionalText.optional(),
});
const supplierPatchInput = z.object({
  name: name.optional(),
  email: z.string().email().nullable().optional(),
  phone: nullableText,
  phone2: nullableText,
  classification: z.enum(CUSTOMER_CLASSIFICATIONS).nullable().optional(),
  gstin: nullableText,
  website: nullableText,
  billingAddress: nullableText,
  shippingAddress: nullableText,
  internalNotes: nullableText,
});
const purchaseTaxFields = {
  taxType: z.enum(["NONE", "CGST_SGST", "IGST"]).default("NONE"),
  taxRateBasisPoints: z.number().int().min(0).max(10000).default(0),
};
const purchaseBillInput = z.object({
  id: id.optional(),
  businessId: id,
  supplierId: id,
  projectId: id.optional(),
  number: name,
  supplierInvoiceNumber: optionalText.optional(),
  billDate: z.string().date().optional(),
  dueDate: z.string().date().optional(),
  notes: z.string().trim().optional(),
  paymentAccount: z.enum(["CASH", "PAYABLES"]),
  ...moneyFields,
  // R8 (v18). The same two header fields the invoice has had since the baseline, defaulted to 0
  // so every existing caller and every existing test keeps sending a valid body.
  discountPaise: z.number().int().nonnegative().default(0),
  extraChargePaise: z.number().int().nonnegative().default(0),
  ...purchaseTaxFields,
  roundOffPaise: typedRoundOff,
  lines: z.array(invoiceLine).min(1),
});
// S17-10: the bill-discount rules (not more than the stock value, none without stock lines) live in
// the repository, which owns the exact plain-English messages; it answers 400 through the same path.
const expenseCategoryInput = z.object({ companyId: id, name });
const expenseInput = z.object({
  id: id.optional(),
  businessId: id,
  supplierId: id.optional(),
  categoryId: id.optional(),
  projectId: id.optional(),
  number: name,
  expenseDate: z.string().date().optional(),
  description: name,
  amountPaise: z.number().int().positive(),
  paymentAccount: z.enum(["CASH", "PAYABLES"]),
  ...moneyFields,
  ...purchaseTaxFields,
  roundOffPaise: typedRoundOff,
});
const paidOn = z.string().date("Use a real date written as YYYY-MM-DD.").optional();
const supplierPaymentInput = z.object({
  billId: id.optional(),
  expenseId: id.optional(),
  amountPaise: z.number().int().positive(),
  settlementDiscountPaise: z.number().int().min(0).optional(),
  remainder: z.enum(["DISCOUNT", "STILL_OWED"]).optional(),
  paidOn,
  confirmBeforeOpening: z.boolean().optional(),
  confirmBackdatedMonth: z.boolean().optional(),
  ...moneyFields,
});
// S21-3: finalize bodies carrying the two date confirms - on or before the opening date, and a month already
// reported. (The "history" names are from F, which S21-3 replaced: such a document now posts.)
const finalizeHistoryInput = z.object({ confirmBeforeOpening: z.boolean().optional(), confirmBackdatedMonth: z.boolean().optional() }).optional();
const historyOptions = (
  input: { confirmBeforeOpening?: boolean | undefined; confirmBackdatedMonth?: boolean | undefined } | undefined,
): { confirmBeforeOpening?: boolean; confirmBackdatedMonth?: boolean } => ({
  ...(input?.confirmBeforeOpening === true ? { confirmBeforeOpening: true } : {}),
  ...(input?.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {}),
});
const documentStatus = (value: string | undefined): "DRAFT" | "FINALIZED" | "CANCELLED" | undefined => {
  if (value === undefined) return undefined;
  if (value !== "DRAFT" && value !== "FINALIZED" && value !== "CANCELLED") {
    throw new RepositoryValidationError("status must be DRAFT, FINALIZED or CANCELLED.");
  }
  return value;
};
const remainderInput = z.enum(["DISCOUNT", "STILL_OWED"]).optional();
const paymentInput = z.object({
  amountPaise: z.number().int().positive(),
  settlementDiscountPaise: z.number().int().min(0).optional(),
  remainder: remainderInput,
  paidOn,
  confirmBeforeOpening: z.boolean().optional(),
  confirmBackdatedMonth: z.boolean().optional(),
  ...moneyFields,
});
const projectStatus = z.enum(["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELED"]);
const projectInput = z.object({
  companyId: id,
  customerId: id,
  name,
  startsAt: z.string().date().optional(),
  endsAt: z.string().date().optional(),
  status: projectStatus.optional(),
  notes: z.string().nullable().optional(),
});
const projectPatchInput = z.object({
  name: name.optional(),
  customerId: id.optional(),
  startsAt: z.string().date().nullable().optional(),
  endsAt: z.string().date().nullable().optional(),
  status: projectStatus.optional(),
  notes: z.string().nullable().optional(),
}).strict();
/** P8-Q3: companyId required, basis defaults to ACCRUAL, projectId narrows to one project. */
const projectSummaryQuery = z.object({
  companyId: id,
  basis: z.enum(["CASH", "ACCRUAL"]).default("ACCRUAL"),
  projectId: id.optional(),
}).strict();
/** N2: `today: null` clears the stored date and goes back to the system date. */
const todaySettingInput = z.object({ today: isoDate.nullable(), reason: z.string().trim().min(1).optional() }).strict();
const stockMovementInput = z.object({
  itemId: id,
  quantity: z.number().int().positive(),
  unitCostPaise: z.number().int().nonnegative(),
  movementType: z.enum(["OPENING", "ADJUSTMENT"]),
  projectId: id.optional(),
  /** R4c: whose ledger an OPENING/ADJUSTMENT movement posts to. Optional only when there is one. */
  businessId: id.optional(),
  /** R4c: the date the journal entry carries. The stock layer itself stays append-only. */
  occurredOn: z.string().date().optional(),
  confirmBackdatedMonth: z.boolean().optional(),
});
/** S10-4: take stock out by hand (shrinkage, breakage). Strict: an unknown key is a 400, not ignored. */
const stockWriteDownInput = z.object({
  itemId: id,
  quantity: z.number().int().positive(),
  occurredOn: z.string().date().optional(),
  reason: z.string().trim().min(1).max(500).optional(),
  businessId: id.optional(),
  projectId: id.optional(),
  confirmBackdatedMonth: z.boolean().optional(),
}).strict();
/** S10-4: reverse a hand-entered movement or a whole write-down. */
const stockReverseInput = z.object({
  reason: z.string().trim().min(1).max(500).optional(),
}).strict();
/** R4c: posting the journal entries that hand-entered stock movements never got. */
const stockBackfillInput = z.object({
  businessId: id,
  /** Absent or false = DRY RUN. Nothing is written unless this is explicitly true. */
  apply: z.boolean().optional(),
  /** RC-10: needed to APPLY when any entry is dated in an earlier month than today. */
  confirmBackdatedMonth: z.boolean().optional(),
  /** RC-10 (S21-3): needed to APPLY when any entry is dated on or before the opening date. */
  confirmBeforeOpening: z.boolean().optional(),
});
const creditNoteInput = z.object({
  invoiceId: id,
  reason: name,
  noteDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date written as YYYY-MM-DD.").optional(),
  lines: z.array(creditNoteLine),
  subscriptionSettlements,
}).refine((input) => input.lines.length > 0 || (input.subscriptionSettlements ?? []).length > 0, {
  path: ["lines"], message: "Add at least one line or a previous subscription balance.",
});

/**
 * Discharging a credit note (S4-1, S4-5). The date is required on both, unlike a payment's
 * optional paidOn: a refund or an application is a deliberate, dated act, and defaulting it to
 * today would quietly drop the reduction into the wrong month of the cash P&L.
 */
/**
 * R8 purchase returns (v19) - the supplier mirror of a credit note. Shaped like creditNoteInput
 * on purpose; the only addition is a real document date, which a credit note still lacks (S8-4).
 */
const purchaseReturnInput = z.object({
  billId: id,
  reason: z.string().trim().min(1),
  returnDate: z.string().date("Use a real date written as YYYY-MM-DD.").optional(),
  lines: z.array(invoiceLine).min(1),
});
const supplierRefundInput = z.object({
  amountPaise: z.number().int().positive(),
  refundedOn: z.string().date("Use a real date written as YYYY-MM-DD."),
  // The old CASH | BANK choice is still accepted; `moneyAccount` names ANY cash/bank account. If both
  // are sent they must agree. Neither sent = refused (S21-2: the user picks; nothing is suggested).
  paymentAccount: z.enum(["CASH", "BANK"]).optional(),
  confirmBackdatedMonth: z.boolean().optional(),
  confirmBeforeOpening: z.boolean().optional(),
  ...moneyFields,
});

const creditNoteRefundInput = z.object({
  amountPaise: z.number().int().positive(),
  refundedOn: z.string().date("Use a real date written as YYYY-MM-DD."),
  // The old CASH | BANK choice is still accepted; `moneyAccount` names ANY cash/bank account. If both
  // are sent they must agree. Neither sent = refused (S21-2: the user picks; nothing is suggested).
  paymentAccount: z.enum(["CASH", "BANK"]).optional(),
  confirmBackdatedMonth: z.boolean().optional(),
  confirmBeforeOpening: z.boolean().optional(),
  ...moneyFields,
});

/** A2 slice 2: "Return and refund now": a credit note on a paid-at-once sale plus its refund, dated noteDate. */
const returnAndRefundInput = z.object({
  invoiceId: id,
  reason: name,
  noteDate: z.string().date("Use a real date written as YYYY-MM-DD."),
  lines: z.array(creditNoteLine),
  subscriptionSettlements,
  paymentAccount: z.enum(["CASH", "BANK"]).optional(),
  confirmBackdatedMonth: z.boolean().optional(),
  confirmBeforeOpening: z.boolean().optional(),
  ...moneyFields,
}).refine((input) => input.lines.length > 0 || (input.subscriptionSettlements ?? []).length > 0, {
  path: ["lines"], message: "Add at least one line or a previous subscription balance.",
});
/** The supplier mirror: a purchase return on a paid-at-once bill plus the supplier's refund, dated returnDate. */
const purchaseReturnAndRefundInput = z.object({
  billId: id,
  reason: z.string().trim().min(1),
  returnDate: z.string().date("Use a real date written as YYYY-MM-DD."),
  lines: z.array(invoiceLine).min(1),
  paymentAccount: z.enum(["CASH", "BANK"]).optional(),
  confirmBackdatedMonth: z.boolean().optional(),
  confirmBeforeOpening: z.boolean().optional(),
  ...moneyFields,
});

const creditNoteApplicationInput = z.object({
  invoiceId: id,
  amountPaise: z.number().int().positive(),
  appliedOn: z.string().date("Use a real date written as YYYY-MM-DD."),
  confirmBackdatedMonth: z.boolean().optional(),
  confirmBeforeOpening: z.boolean().optional(),
});

const recurringTemplateInput = z.object({
  id: id.optional(),
  businessId: id,
  customerId: id,
  paymentAccount: z.enum(["CASH", "RECEIVABLES"]),
  projectId: id.optional(),
  buyerName: name.optional(),
  buyerContact: z.string().trim().min(1).optional(),
  discountPaise: z.number().int().nonnegative().default(0),
  extraChargePaise: z.number().int().nonnegative().default(0),
  notes: z.string().trim().optional(),
  paymentTerms: z.string().trim().optional(),
  taxType: z.enum(["NONE", "CGST_SGST", "IGST"]).default("NONE"),
  taxRateBasisPoints: z.number().int().min(0).max(10000).default(0),
  frequency: z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]),
  intervalCount: z.number().int().positive().default(1),
  startDate: z.string().date(),
  nextRunDate: z.string().date().optional(),
  endDate: z.string().date().optional(),
  lines: z.array(invoiceLine).min(1),
});
const recurringTemplateUpdate = z.object({
  active: z.boolean().optional(),
  nextRunDate: z.string().date().optional(),
}).refine((value) => value.active !== undefined || value.nextRunDate !== undefined, {
  message: "Provide active and/or nextRunDate.",
});
const generateInput = z.object({
  asOfDate: z.string().date().optional(),
}).default({});

const authSetupInput = z.object({
  password: z.string().min(1),
  email: z.string().email().optional(),
  googleSub: z.string().trim().min(1).optional(),
});
const authLoginInput = z.object({ password: z.string().min(1) });
const authChangePasswordInput = z.object({ currentPassword: z.string().min(1), newPassword: z.string().min(1) });
// Recovery is by recovery code only (S6-3). The old googleSub/email identity match
// is gone: it was no secret at all, and it reset the password of anyone whose email
// address was known.
const authRecoverInput = z.object({
  recoveryCode: z.string().trim().min(1),
  newPassword: z.string().min(1),
});
const authRecoveryCodeInput = z.object({ currentPassword: z.string().min(1) });

const reportDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date written as YYYY-MM-DD.");
/** Period reports (P&L, General Ledger): optional business and date range. */
const periodReportQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  fromDate: reportDate.optional(),
  toDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/**
 * Profit and Loss: the period filters plus an optional basis. Omitted means the business's
 * company default (its stored accounting_basis), or ACCRUAL when no business is given.
 */
const profitAndLossQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  fromDate: reportDate.optional(),
  toDate: reportDate.optional(),
  basis: z.enum(["CASH", "ACCRUAL"]).optional(),
}).strict().transform((value) => definedOnly(value));
/** Balance Sheet: optional business and a single as-at date. No projectId (strict): there is no per-project Balance Sheet. */
const asAtReportQuery = z.object({
  businessId: id.optional(),
  asAtDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/**
 * Stock ageing and valuation detail take an as-at date and NOTHING else. Deliberately not
 * `asAtReportQuery`: that one also accepts `businessId`, and a FIFO lot has no business dimension,
 * so accepting one here would silently ignore it and quietly answer a different question.
 */
const stockReportQuery = z.object({
  asAtDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/** Trial Balance: the as-at filters plus an optional project. */
const trialBalanceQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  asAtDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));

/** R7b. The sales reports: period filters plus a customer. */
const salesReportQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  customerId: id.optional(),
  fromDate: reportDate.optional(),
  toDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/**
 * The credit-note and returns reports also take an item. The money reports refuse it by name
 * (sales are posted per invoice, not per item), which is why it is not on `salesReportQuery`.
 */
const creditNoteReportQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  customerId: id.optional(),
  itemId: id.optional(),
  fromDate: reportDate.optional(),
  toDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/** R7b. The day book and account detail. */
const transactionReportQuery = salesReportQuery;
/** Phase 9 Q4. Transaction detail alone also takes one account code (the day book above does not). */
const transactionDetailQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  customerId: id.optional(),
  fromDate: reportDate.optional(),
  toDate: reportDate.optional(),
  account: id.optional(),
}).strict().transform((value) => definedOnly(value));
/**
 * R7b. What is still owed, and its ageing. `asAtDate` is the date everything is aged against;
 * omitted means today. It is passed IN rather than read from the clock so the same books asked
 * the same question twice give the same answer.
 */
const customerOpenItemsQuery = z.object({
  businessId: id.optional(),
  customerId: id.optional(),
  asAtDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/**
 * `/reports/receivables` also takes a project, so Balance Detail under a project can be tied to it. A
 * separate schema, NOT a projectId on `customerOpenItemsQuery`: receivables-ageing shares that one and
 * its repository method has no project filter, so accepting one there would be silently ignored.
 */
const receivablesQuery = z.object({
  businessId: id.optional(),
  customerId: id.optional(),
  projectId: id.optional(),
  asAtDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/** Session 12. Customer Balance Detail and Collections: the open-items filters plus a project. */
const customerBalanceQuery = receivablesQuery;
/** Session 12. One customer's statement: the customer is required, there is no date. */
const customerStatementQuery = z.object({
  customerId: id,
  businessId: id.optional(),
  projectId: id.optional(),
}).strict().transform((value) => ({
  customerId: value.customerId,
  ...(value.businessId === undefined ? {} : { businessId: value.businessId }),
  ...(value.projectId === undefined ? {} : { projectId: value.projectId }),
}));
/** Session 12. Item profitability: period, project, business and an optional item. */
const itemProfitabilityQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  itemId: id.optional(),
  fromDate: reportDate.optional(),
  toDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/** The supplier mirror. */
const openItemsQuery = z.object({
  businessId: id.optional(),
  supplierId: id.optional(),
  asAtDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));
/** R7b. Stock movements, which are keyed on item rather than business. */
const stockMovementQuery = z.object({
  itemId: id.optional(),
  projectId: id.optional(),
  customerId: id.optional(),
  fromDate: reportDate.optional(),
  toDate: reportDate.optional(),
}).strict().transform((value) => definedOnly(value));

/** Drops keys whose value is undefined (keeps null, which means "clear"). */
function definedOnly<T extends object>(value: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };
}

/**
 * S17-4: the app numbers every document it originates (invoice, quotation, credit note, purchase
 * return). A client that sends a `number` is refused, not silently ignored.
 */
function refuseNumber(body: unknown): void {
  if (typeof body === "object" && body !== null && "number" in body) {
    throw new RepositoryValidationError("The app numbers this document; leave the number out.");
  }
}

function parseBody<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new RequestValidationError(result.error.issues);
  }
  return result.data;
}

/** One registered route, with the authentication decision that applies to it. */
export interface ApiRouteRecord {
  readonly method: string;
  readonly url: string;
  readonly isPublic: boolean;
}

/**
 * The exact wording the authentication hook refuses with. Exported so a test can
 * prove the HOOK did the refusing rather than a route handler that happens to
 * return the same status — `/auth/session`, `/auth/logout` and
 * `/auth/change-password` all answer 401 on their own account.
 */
export const AUTH_HOOK_MESSAGES = {
  notSetUp: "This Book Buddha database is not set up yet. Create the administrator first.",
  noToken: "Sign in required to use Book Buddha.",
  invalidSession: "Your session is no longer valid. Please sign in again.",
} as const;

declare module "fastify" {
  interface FastifyContextConfig {
    /**
     * Marks a route as reachable WITHOUT a session. Absence means NOT public, so
     * the default is deny and a newly added route is protected until someone
     * deliberately opens it here.
     */
    public?: boolean;
  }

  interface FastifyInstance {
    /**
     * Every route this instance registered, with the authentication decision that
     * applies to it. Collected by an `onRoute` hook inside `buildApi`, because
     * `onRoute` does not fire retroactively — a hook added after `buildApi`
     * returns sees nothing — and `printRoutes()` only yields a tree string that
     * would have to be parsed. `src/api/auth-enforcement.test.ts` derives its
     * route sweep from this, so a route added later is swept automatically
     * without anyone editing a list.
     */
    authRoutes: readonly ApiRouteRecord[];
  }
}

export interface BuildApiOptions {
  /**
   * Turns the authentication hook OFF so the API answers unauthenticated
   * requests. **TESTS ONLY — never set this anywhere a user's data can reach.**
   *
   * Why it exists: the test suite builds 28 API worlds whose repositories never
   * run `setupAdmin`, so a fail-closed API would answer all 208 of their injects
   * with 409. Signing in inside each world is not an option either — `setupAdmin`
   * and `login` write audit events and session rows, which would shift the
   * audit-chain sequence assertions and the fake-clock files.
   *
   * It is opt-in and defaults to OFF, so production is protected by default. It is
   * deliberately unreachable from `createApi` and from `src/api/main.ts`, and it is
   * read from no environment variable and no config file: a test has to pass it
   * here, in code, where a reader can see it.
   */
  readonly __unsafeDisableAuthForTests?: boolean;
  /**
   * G: the app's one settable "today" (ISO YYYY-MM-DD, IST), passed through to the repository's
   * clock. Omitted, the repository keeps the clock it was built with (default: the real IST date).
   */
  readonly today?: () => string;

  /**
   * Folder the attachment FILES live in (R9). The metadata rows live in the database like
   * everything else; only the bytes are on disk.
   *
   * Omitted, it is derived from the database's own location — `attachments/` beside the database
   * file — so a backup of the folder holding the database holds the documents too, which is what a
   * single-PC offline app needs. An in-memory database has no folder, so it falls back to
   * `attachments/` under the working directory; a test that stores anything should pass its own
   * temporary folder rather than rely on that.
   */
  readonly attachmentStorageRoot?: string;
  /**
   * Folder the BACKUPS live in (R11). Omitted, it is `backups/` beside the database file, for the
   * same reason attachments sit beside it. An in-memory database falls back to the OS temporary
   * folder — deliberately NOT the working directory, so no test can ever write a backup into the
   * repository.
   */
  readonly backupsRoot?: string;
  /** R15: where the OCR model lives / which models count as installed. Tests point this at a missing folder. */
  readonly ocrReadOptions?: ReadTextOptions;
}

/** Where backups go: the explicit option, then beside the database, then the OS temp folder. */
export function resolveBackupsRoot(databaseName: string, explicit?: string): string {
  if (explicit !== undefined) return path.resolve(explicit);
  if (databaseName === "" || databaseName === ":memory:") return path.join(os.tmpdir(), "book-buddha-memory-backups");
  return path.join(path.dirname(path.resolve(databaseName)), "backups");
}

/**
 * Where attachment files go. Kept as one function so the rule is in a single place: the explicit
 * option wins, then the database's own folder, then the working directory.
 *
 * `db.name` is better-sqlite3's own record of what the connection was opened with — the database
 * path for a file, the literal `:memory:` for an in-memory one.
 */
export function resolveAttachmentStorageRoot(databaseName: string, explicit?: string): string {
  if (explicit !== undefined) return path.resolve(explicit);
  if (databaseName === "" || databaseName === ":memory:") return path.resolve("attachments");
  return path.join(path.dirname(path.resolve(databaseName)), "attachments");
}

export function buildApi(
  repository: AccountingRepository,
  options: BuildApiOptions = {},
): FastifyInstance {
  const app = Fastify({ logger: false });
  if (options.today !== undefined) registerToday(repository.db, options.today);
  // A date the caller left out is "today" from the repository's one clock, read per request.
  const withToday = <T extends object, K extends string>(parsed: T, key: K): T & Record<K, string> => {
    const given = (parsed as Record<string, string | undefined>)[key];
    const filled = given ?? repository.today();
    const dueDate = (parsed as Record<string, string | undefined>)["dueDate"];
    // The schema cannot see the clock, so the "due date before the invoice date" check for a
    // defaulted invoice date is made here, with the same wording the schema uses.
    if (given === undefined && key === "invoiceDate" && dueDate !== undefined && dueDate < filled) {
      throw new RequestValidationError([{ code: "custom", path: ["dueDate"], message: "Due date cannot be before the invoice date." }]);
    }
    return { ...parsed, [key]: filled } as T & Record<K, string>;
  };

  // DEF-1 / DEF-2: every status and body comes from the one shared mapError (error-envelope.ts).
  app.setErrorHandler((error, request, reply) => {
    const { status, body } = mapError(error, { params: request.params });
    if (status >= 500) request.log.error(error);
    return reply.code(status).send(body);
  });

  // ---- Auth. Token transport: `Authorization: Bearer <token>` header only.
  // The raw token is returned once by /auth/login; the server stores only its hash.
  const bearerToken = (header: string | undefined, message = "Sign in required."): string => {
    const match = /^Bearer\s+(\S+)$/i.exec(header ?? "");
    if (match === null) throw new AuthenticationError(message, 401);
    return match[1] as string;
  };

  // ---- Authentication enforcement. FAIL CLOSED: a route is reachable without a
  // session only when it says so, in the open, with `config: { public: true }`.
  //
  // The decision is read from the matched route's own config and NEVER from the URL
  // string, so a route added later cannot slip through by resembling a public path.
  // An unmatched path carries no route config, so it is not public either and is
  // refused rather than told which paths exist.
  const isPublic = (config: FastifyContextConfig | undefined): boolean => config?.public === true;

  // Same predicate feeds the hook and the route table, so the two cannot drift.
  const authRoutes: ApiRouteRecord[] = [];
  app.decorate("authRoutes", authRoutes);
  app.addHook("onRoute", (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    for (const method of methods) {
      authRoutes.push({ method, url: route.url, isPublic: isPublic(route.config) });
    }
  });

  if (options.__unsafeDisableAuthForTests !== true) {
    // #17 (S21-1 (17)) "No sign-in = no entry, ever": with auth enforced, the database itself
    // refuses an audit event that carries no actor, so a write that lost its session fails closed.
    requireAuditActor(repository.db);
    const requestActors = new WeakMap<object, string>();
    app.addHook("onRequest", async (request) => {
      if (isPublic(request.routeOptions?.config)) return;

      // An unconfigured database refuses; it does not fall open and it does not
      // serve. 409 matches the convention `getAuthStatus`/`recoverPassword` already
      // use for "this database has no administrator yet".
      if (!repository.getAuthStatus().configured) {
        throw new AuthenticationError(AUTH_HOOK_MESSAGES.notSetUp, 409);
      }

      const token = bearerToken(request.headers.authorization, AUTH_HOOK_MESSAGES.noToken);
      const session = repository.validateSession(token);
      if (session === null) {
        throw new AuthenticationError(AUTH_HOOK_MESSAGES.invalidSession, 401);
      }
      requestActors.set(request, session.userId);
    });

    // Runs AFTER body parsing (async context can be lost across the parser), and scopes the
    // actor to this request's handler only, so a later request or public route never inherits it.
    app.addHook("preHandler", (request, _reply, done) => {
      const userId = requestActors.get(request);
      if (userId === undefined) done();
      else auditActor.run(userId, done);
    });
  }

  // ---- The complete public surface. Everything not marked here needs a session.
  app.get("/health", { config: { public: true } }, async () => ({ status: "ok" }));

  app.get("/auth/status", { config: { public: true } }, async () => repository.getAuthStatus());

  app.post("/auth/setup", { config: { public: true } }, async (request, reply) => {
    const input = parseBody(authSetupInput, request.body);
    const result = repository.setupAdmin({
      password: input.password,
      ...(input.email === undefined ? {} : { email: input.email }),
      ...(input.googleSub === undefined ? {} : { googleSub: input.googleSub }),
    });
    // The recovery code is returned here and never again: only its hash is stored.
    // The caller must show it to the owner to write down.
    return reply.code(201).send({ id: result.userId, recoveryCode: result.recoveryCode });
  });

  app.post("/auth/login", { config: { public: true } }, async (request) => {
    const input = parseBody(authLoginInput, request.body);
    const { token, expiresAt } = repository.login(input.password);
    return { token, expiresAt };
  });

  app.post("/auth/logout", async (request) => {
    repository.logout(bearerToken(request.headers.authorization));
    return { ok: true };
  });

  app.get("/auth/session", async (request) => {
    const session = repository.validateSession(bearerToken(request.headers.authorization));
    if (session === null) throw new AuthenticationError("Your session has expired. Please sign in again.", 401);
    return session;
  });

  app.post("/auth/change-password", async (request) => {
    const input = parseBody(authChangePasswordInput, request.body);
    repository.changePassword({
      token: bearerToken(request.headers.authorization),
      currentPassword: input.currentPassword,
      newPassword: input.newPassword,
    });
    return { ok: true };
  });

  // Public of necessity: someone who has forgotten the password has no session to
  // prove anything with, so the recovery code is the whole trust boundary (S6-3).
  // Using a code burns it; the replacement comes back once, here.
  app.post("/auth/recover", { config: { public: true } }, async (request) => {
    const input = parseBody(authRecoverInput, request.body);
    const result = repository.recoverPassword({
      recoveryCode: input.recoveryCode,
      newPassword: input.newPassword,
    });
    return { ok: true, recoveryCode: result.recoveryCode };
  });

  // NOT public: minting a recovery code needs a live session AND the current
  // password, so a stolen token alone cannot create a credential that outlives it.
  // This is also the only way a workspace set up before v16 can obtain a code.
  app.post("/auth/recovery-code", async (request) => {
    const input = parseBody(authRecoveryCodeInput, request.body);
    const result = repository.mintRecoveryCode({
      token: bearerToken(request.headers.authorization),
      currentPassword: input.currentPassword,
    });
    return { recoveryCode: result.recoveryCode };
  });

  app.get("/companies", async () => repository.listCompanies());

  app.get<{ Querystring: { companyId?: string } }>(
    "/businesses",
    async (request) => repository.listBusinesses(request.query.companyId),
  );

  app.get<{ Querystring: { companyId?: string; activeOnly?: string } }>(
    "/projects",
    async (request) =>
      repository.listProjects(request.query.companyId, { activeOnly: activeOnlyQuery(request.query.activeOnly) }),
  );

  // Registered before "/projects/:id" on purpose, so "summary" is never read as a project id.
  app.get("/projects/summary", async (request) => {
    const query = parseBody(projectSummaryQuery, request.query);
    return repository.getProjectSummaries(query.companyId, query.basis, query.projectId);
  });

  app.get<{ Params: { id: string } }>("/projects/:id", async (request) => repository.getProject(request.params.id));

  app.patch<{ Params: { id: string } }>("/projects/:id", async (request) => {
    const patch = parseBody(projectPatchInput, request.body);
    repository.updateProject(request.params.id, definedOnly(patch));
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/projects/:id/active", async (request) => {
    const input = parseBody(activeInput, request.body);
    repository.setProjectActive(request.params.id, input.active);
    return { ok: true };
  });

  app.get<{ Querystring: { companyId?: string; activeOnly?: string } }>(
    "/customers",
    async (request) =>
      repository.listCustomers(request.query.companyId, { activeOnly: activeOnlyQuery(request.query.activeOnly) }),
  );

  app.get<{ Querystring: { companyId?: string; name?: string; phone?: string; email?: string; gstin?: string } }>(
    "/customers/duplicates",
    async (request) => {
      const { companyId, name: dupName, phone, email, gstin } = request.query;
      if (companyId === undefined || companyId.trim() === "") {
        throw new RepositoryValidationError("companyId is required.");
      }
      return repository.findDuplicateCustomers({
        companyId,
        ...(dupName === undefined ? {} : { name: dupName }),
        ...(phone === undefined ? {} : { phone }),
        ...(email === undefined ? {} : { email }),
        ...(gstin === undefined ? {} : { gstin }),
      });
    },
  );

  app.get<{ Querystring: { companyId?: string; activeOnly?: string } }>(
    "/items",
    async (request) =>
      repository.listItems(request.query.companyId, { activeOnly: activeOnlyQuery(request.query.activeOnly) }),
  );

  // S23-2. Fixed paths; Fastify matches them before any parametric /items/:id route.
  app.get<{ Querystring: { companyId?: string; code?: string } }>("/items/by-barcode", async (request) => {
    const { companyId, code } = request.query;
    if (companyId === undefined || companyId.trim() === "") {
      throw new RepositoryValidationError("companyId is required.");
    }
    return repository.findItemsByBarcode(companyId, code ?? "");
  });

  app.get<{ Querystring: { companyId?: string; barcode?: string; excludeItemId?: string } }>("/items/duplicates", async (request) => {
    const { companyId, barcode, excludeItemId } = request.query;
    if (companyId === undefined || companyId.trim() === "") {
      throw new RepositoryValidationError("companyId is required.");
    }
    return repository.findDuplicateItems(companyId, {
      barcode: barcode ?? "",
      ...(excludeItemId === undefined || excludeItemId === "" ? {} : { excludeItemId }),
    });
  });

  app.post("/companies", async (request, reply) => {
    const input = parseBody(companyInput, request.body);
    const companyId = repository.createCompany(input);
    return reply.code(201).send({ id: companyId });
  });

  app.post("/businesses", async (request, reply) => {
    const input = parseBody(businessInput, request.body);
    const businessId = repository.createBusiness(input);
    return reply.code(201).send({ id: businessId });
  });

  app.patch<{ Params: { id: string } }>("/businesses/:id", async (request) => {
    const patch = parseBody(businessPatchInput, request.body);
    repository.updateBusiness(request.params.id, definedOnly(patch));
    return { ok: true };
  });

  app.post("/customers", async (request, reply) => {
    const input = parseBody(customerInput, request.body);
    const customerId = repository.createCustomer({
      companyId: input.companyId,
      name: input.name,
      ...(input.email === undefined ? {} : { email: input.email }),
      ...(input.phone === undefined ? {} : { phone: input.phone }),
      ...(input.classification === undefined ? {} : { classification: input.classification }),
      ...(input.gstin === undefined ? {} : { gstin: input.gstin }),
      ...(input.website === undefined ? {} : { website: input.website }),
      ...(input.phone2 === undefined ? {} : { phone2: input.phone2 }),
      ...(input.billingAddress === undefined ? {} : { billingAddress: input.billingAddress }),
      ...(input.shippingAddress === undefined ? {} : { shippingAddress: input.shippingAddress }),
      ...(input.internalNotes === undefined ? {} : { internalNotes: input.internalNotes }),
      ...(input.numberingCategory === undefined ? {} : { numberingCategory: input.numberingCategory }),
    });
    return reply.code(201).send({ id: customerId });
  });

  app.patch<{ Params: { id: string } }>("/customers/:id", async (request) => {
    const patch = parseBody(customerPatchInput, request.body);
    repository.updateCustomer(request.params.id, definedOnly(patch));
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/customers/:id/active", async (request) => {
    const input = parseBody(activeInput, request.body);
    repository.setCustomerActive(request.params.id, input.active);
    return { ok: true };
  });

  app.delete<{ Params: { id: string } }>("/customers/:id", async (request) => {
    repository.deleteCustomer(request.params.id);
    return { ok: true };
  });

  app.get<{ Querystring: { businessId?: string } }>("/financial-years", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.listFinancialYears(businessId);
  });

  app.post("/financial-years", async (request, reply) => {
    const input = parseBody(financialYearInput, request.body);
    const yearId = repository.createFinancialYear(input);
    return reply.code(201).send({ id: yearId });
  });

  app.post<{ Params: { id: string } }>("/financial-years/:id/lock", async (request) => {
    const input = parseBody(lockInput, request.body);
    repository.setFinancialYearLocked(request.params.id, input.locked, input.reason);
    return { ok: true };
  });

  /** Opening balances (R4a): one journal entry dated `asAt`, OPENING_BALANCE_EQUITY as the plug. */
  app.post("/opening-balances", async (request, reply) => {
    const input = parseBody(openingBalanceInput, request.body);
    const openingId = repository.saveOpeningBalances({ id: randomUUID(), ...input });
    return reply.code(201).send({ id: openingId });
  });

  app.get<{ Querystring: { businessId?: string } }>("/opening-balances", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.getOpeningBalances(businessId);
  });

  /** Correction is by reversal only: the original set and its journal entry are never edited or deleted. */
  app.post<{ Params: { id: string } }>("/opening-balances/:id/reverse", async (request) => {
    const input = parseBody(openingBalanceReverseInput, request.body);
    return { journalEntry: repository.reverseOpeningBalances({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth, confirmOpeningOverlap: input.confirmOpeningOverlap }) };
  });

  /**
   * Opening customer balances (R4b): one entry dated `asAt`. `incomePaise` is the part that is income
   * earned before the books began (0 = a balance-sheet movement only, S5-2); `incomeAccount` is
   * required exactly when it is above zero.
   */
  app.post("/opening-customer-balances", async (request, reply) => {
    const input = parseBody(openingCustomerBalanceInput, request.body);
    const balanceId = repository.saveOpeningCustomerBalance({
      id: randomUUID(),
      businessId: input.businessId,
      customerId: input.customerId,
      asAt: input.asAt,
      amountPaise: input.amountPaise,
      incomePaise: input.incomePaise,
      ...(input.incomeAccount === undefined ? {} : { incomeAccount: input.incomeAccount }),
      confirmBackdatedMonth: input.confirmBackdatedMonth,
      confirmOpeningOverlap: input.confirmOpeningOverlap,
    });
    return reply.code(201).send({ id: balanceId });
  });

  app.get<{ Querystring: { businessId?: string } }>("/opening-customer-balances", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.listOpeningCustomerBalances(businessId);
  });

  app.post<{ Params: { id: string } }>("/opening-customer-balances/:id/receipts", async (request, reply) => {
    const input = parseBody(openingReceiptInput, request.body);
    repository.recordOpeningBalanceReceipt({ id: randomUUID(), openingCustomerBalanceId: request.params.id, ...input });
    return reply.code(201).send({ ok: true });
  });

  /** Correction is by reversal only; refused once any money has been collected against the balance. */
  app.post<{ Params: { id: string } }>("/opening-customer-balances/:id/reverse", async (request) => {
    const input = parseBody(openingBalanceReverseInput, request.body);
    return { journalEntry: repository.reverseOpeningCustomerBalance({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth, confirmOpeningOverlap: input.confirmOpeningOverlap }) };
  });

  app.post("/opening-supplier-balances", async (request, reply) => {
    const input = parseBody(openingSupplierBalanceInput, request.body);
    return reply.code(201).send({ id: repository.saveOpeningSupplierBalance({ id: randomUUID(), ...input }) });
  });

  app.get<{ Querystring: { businessId?: string } }>("/opening-supplier-balances", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.listOpeningSupplierBalances(businessId);
  });

  app.post<{ Params: { id: string } }>("/opening-supplier-balances/:id/settlements", async (request, reply) => {
    const input = parseBody(openingSettlementInput, request.body);
    repository.recordOpeningBalanceSettlement({ id: randomUUID(), openingSupplierBalanceId: request.params.id, ...input });
    return reply.code(201).send({ ok: true });
  });

  app.post<{ Params: { id: string } }>("/opening-supplier-balances/:id/reverse", async (request) => {
    const input = parseBody(openingBalanceReverseInput, request.body);
    return { journalEntry: repository.reverseOpeningSupplierBalance({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth, confirmOpeningOverlap: input.confirmOpeningOverlap }) };
  });

  // FIX-3c: opening CREDIT balances. A customer we owe (Dr Opening Balance Equity / Cr Customer Credits)
  // and a supplier who owes us (Dr Supplier Credits / Cr Opening Balance Equity); refunded / received
  // later into an account the user picks. Correction is by reversal, refused once any money has moved.
  app.post("/opening-customer-credits", async (request, reply) => {
    const input = parseBody(openingCustomerCreditInput, request.body);
    return reply.code(201).send({ id: repository.saveOpeningCustomerCredit({ id: randomUUID(), ...input }) });
  });

  app.get<{ Querystring: { businessId?: string } }>("/opening-customer-credits", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.listOpeningCustomerCredits(businessId);
  });

  app.post<{ Params: { id: string } }>("/opening-customer-credits/:id/refunds", async (request, reply) => {
    const input = parseBody(openingCreditRefundInput, request.body);
    const refundId = randomUUID();
    repository.refundOpeningCustomerCredit({ id: refundId, openingCustomerCreditId: request.params.id, ...input });
    return reply.code(201).send({ ok: true, id: refundId });
  });

  // A2: the refunds paid on an opening customer credit (cancelled ones marked), and cancelling one by reversal.
  app.get<{ Params: { id: string } }>("/opening-customer-credits/:id/refunds", async (request) => {
    requireRow(repository, "opening_customer_credits", request.params.id, "opening customer credit");
    return repository.listOpeningCustomerCreditRefunds(request.params.id);
  });

  app.post<{ Params: { id: string } }>("/opening-customer-credit-refunds/:id/cancel", async (request) => {
    const input = parseBody(cancellationInput, request.body ?? {});
    return { reversalEntry: repository.cancelOpeningCustomerCreditRefund(request.params.id, input.reason) };
  });

  app.post<{ Params: { id: string } }>("/opening-customer-credits/:id/reverse", async (request) => {
    const input = parseBody(openingCreditReverseInput, request.body);
    return { journalEntry: repository.reverseOpeningCustomerCredit({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth }) };
  });

  // S22-3: use an opening customer credit on a later invoice of the same customer, and undo that use.
  app.post<{ Params: { id: string } }>("/opening-customer-credits/:id/applications", async (request, reply) => {
    const input = parseBody(openingCreditApplicationInput, request.body);
    const applicationId = randomUUID();
    const journalEntry = repository.applyOpeningCustomerCredit({ id: applicationId, openingCustomerCreditId: request.params.id, ...input });
    return reply.code(201).send({ id: applicationId, journalEntry });
  });

  app.get<{ Querystring: { businessId?: string } }>("/opening-credit-applications", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.listOpeningCreditApplications(businessId);
  });

  app.post<{ Params: { id: string } }>("/opening-credit-applications/:id/undo", async (request) => {
    const input = parseBody(openingCreditReverseInput, request.body);
    return { journalEntry: repository.unapplyOpeningCustomerCredit({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth }) };
  });

  app.post("/opening-supplier-credits", async (request, reply) => {
    const input = parseBody(openingSupplierCreditInput, request.body);
    return reply.code(201).send({ id: repository.saveOpeningSupplierCredit({ id: randomUUID(), ...input }) });
  });

  app.get<{ Querystring: { businessId?: string } }>("/opening-supplier-credits", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.listOpeningSupplierCredits(businessId);
  });

  app.post<{ Params: { id: string } }>("/opening-supplier-credits/:id/receipts", async (request, reply) => {
    const input = parseBody(openingCreditReceiptInput, request.body);
    const receiptId = randomUUID();
    repository.receiveOpeningSupplierCredit({ id: receiptId, openingSupplierCreditId: request.params.id, ...input });
    return reply.code(201).send({ ok: true, id: receiptId });
  });

  // A2: the receipts on an opening supplier credit (cancelled ones marked), and cancelling one by reversal.
  app.get<{ Params: { id: string } }>("/opening-supplier-credits/:id/receipts", async (request) => {
    requireRow(repository, "opening_supplier_credits", request.params.id, "opening supplier credit");
    return repository.listOpeningSupplierCreditReceipts(request.params.id);
  });

  app.post<{ Params: { id: string } }>("/opening-supplier-credit-receipts/:id/cancel", async (request) => {
    const input = parseBody(cancellationInput, request.body ?? {});
    return { reversalEntry: repository.cancelOpeningSupplierCreditReceipt(request.params.id, input.reason) };
  });

  // S23-1: use an opening supplier credit on a later purchase bill of the same supplier, and undo that use.
  app.post<{ Params: { id: string } }>("/opening-supplier-credits/:id/applications", async (request, reply) => {
    const input = parseBody(openingSupplierCreditApplicationInput, request.body);
    const applicationId = randomUUID();
    const journalEntry = repository.applyOpeningSupplierCredit({ id: applicationId, openingSupplierCreditId: request.params.id, ...input });
    return reply.code(201).send({ id: applicationId, journalEntry });
  });

  app.get<{ Querystring: { businessId?: string } }>("/opening-supplier-credit-applications", async (request) => {
    const businessId = request.query.businessId;
    if (businessId === undefined) throw new RepositoryValidationError("businessId is required.");
    return repository.listOpeningSupplierCreditApplications(businessId);
  });

  app.post<{ Params: { id: string } }>("/opening-supplier-credit-applications/:id/undo", async (request) => {
    const input = parseBody(openingCreditReverseInput, request.body);
    return { journalEntry: repository.unapplyOpeningSupplierCredit({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth }) };
  });

  app.post<{ Params: { id: string } }>("/opening-supplier-credits/:id/reverse", async (request) => {
    const input = parseBody(openingCreditReverseInput, request.body);
    return { journalEntry: repository.reverseOpeningSupplierCredit({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth }) };
  });

  app.get<{ Querystring: { companyId?: string; includeInactive?: string } }>("/accounts", async (request) => {
    const { companyId, includeInactive } = request.query;
    const accounts = repository.listAccounts({
      ...(companyId === undefined ? {} : { companyId }),
      ...(activeOnlyQuery(includeInactive) ? { includeInactive: true } : {}),
    });
    // P10-Q4: what PUT /chart-accounts/:code/cash-flow-section stored (null = derived). One read for the page.
    const sections = repository.accountCashFlowSections();
    return accounts.map((account) => ({ ...account, cashFlowSection: sections.get(account.code) ?? null }));
  });

  app.post("/accounts", async (request, reply) => {
    const input = parseBody(accountInput, request.body);
    const code = repository.createAccount({
      companyId: input.companyId,
      code: input.code,
      name: input.name,
      type: input.type,
      ...(input.parentCode === undefined ? {} : { parentCode: input.parentCode }),
    });
    return reply.code(201).send({ code });
  });

  app.patch<{ Params: { code: string } }>("/accounts/:code", async (request) => {
    const input = parseBody(accountRenameInput, request.body);
    repository.renameAccount(request.params.code, input.name);
    return { ok: true };
  });

  app.post<{ Params: { code: string } }>("/accounts/:code/active", async (request) => {
    const input = parseBody(activeInput, request.body);
    repository.setAccountActive(request.params.code, input.active);
    return { ok: true };
  });

  app.post("/items", async (request, reply) => {
    const input = parseBody(itemInput, request.body);
    const itemId = repository.createItem({
      companyId: input.companyId,
      name: input.name,
      unit: input.unit,
      ...(input.trackStock === undefined ? {} : { trackStock: input.trackStock }),
      ...(input.description === undefined ? {} : { description: input.description }),
      ...(input.sellingPricePaise === undefined ? {} : { sellingPricePaise: input.sellingPricePaise }),
      ...(input.costPricePaise === undefined ? {} : { costPricePaise: input.costPricePaise }),
      ...(input.mrpPaise === undefined ? {} : { mrpPaise: input.mrpPaise }),
      ...(input.reorderThreshold === undefined ? {} : { reorderThreshold: input.reorderThreshold }),
      ...(input.defaultTaxRateBasisPoints === undefined ? {} : { defaultTaxRateBasisPoints: input.defaultTaxRateBasisPoints }),
      ...(input.barcode === undefined ? {} : { barcode: input.barcode }),
      ...(input.issueFrequency === undefined ? {} : { issueFrequency: input.issueFrequency }),
    });

    // BF-8: a bad ISBN-10 check digit is saved as typed; the warning tells the screen to say so.
    const warnings = input.barcode == null ? [] : barcodeWarnings(input.barcode);
    return reply.code(201).send(warnings.length === 0 ? { id: itemId } : { id: itemId, warnings });
  });

  app.patch<{ Params: { id: string } }>("/items/:id", async (request) => {
    const patch = parseBody(itemPatchInput, request.body);
    repository.updateItem(request.params.id, definedOnly(patch));
    const warnings = patch.barcode == null ? [] : barcodeWarnings(patch.barcode);
    return warnings.length === 0 ? { ok: true } : { ok: true, warnings };
  });

  app.post<{ Params: { id: string } }>("/items/:id/active", async (request) => {
    const input = parseBody(activeInput, request.body);
    repository.setItemActive(request.params.id, input.active);
    return { ok: true };
  });

  app.post("/projects", async (request, reply) => {
    const input = parseBody(projectInput, request.body);
    const projectId = repository.createProject({
      companyId: input.companyId,
      customerId: input.customerId,
      name: input.name,
      ...(input.startsAt === undefined ? {} : { startsAt: input.startsAt }),
      ...(input.endsAt === undefined ? {} : { endsAt: input.endsAt }),
      ...(input.status === undefined ? {} : { status: input.status }),
      ...(input.notes === undefined ? {} : { notes: input.notes }),
    });

    return reply.code(201).send({ id: projectId });
  });

  app.post("/inventory/movements", async (request, reply) => {
    const input = parseBody(stockMovementInput, request.body);
    return reply.code(201).send(repository.addStockMovement({
      itemId: input.itemId,
      movementType: input.movementType,
      quantity: input.quantity,
      unitCostPaise: input.unitCostPaise,
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(input.businessId === undefined ? {} : { businessId: input.businessId }),
      ...(input.occurredOn === undefined ? {} : { occurredOn: input.occurredOn }),
      ...(input.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {}),
    }));
  });

  /** S10-4. Write stock down (FIFO, one posted entry). 400 for more than is on hand or a locked year. */
  app.post("/inventory/write-downs", async (request, reply) => {
    const input = parseBody(stockWriteDownInput, request.body);
    return reply.code(201).send(repository.writeDownStock({
      itemId: input.itemId,
      quantity: input.quantity,
      ...(input.occurredOn === undefined ? {} : { occurredOn: input.occurredOn }),
      ...(input.reason === undefined ? {} : { reason: input.reason }),
      ...(input.businessId === undefined ? {} : { businessId: input.businessId }),
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(input.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {}),
    }));
  });

  /** S10-4. Reverse a hand-entered movement, or a whole write-down (pass its id). Nothing is deleted. */
  app.post<{ Params: { id: string } }>("/inventory/movements/:id/reverse", async (request, reply) => {
    const input = parseBody(stockReverseInput, request.body ?? {});
    return reply.code(201).send(repository.reverseStockMovement(
      request.params.id,
      input.reason === undefined ? {} : { reason: input.reason },
    ));
  });

  /**
   * R4c. A DRY RUN by default: it reports what it would post and writes nothing. Only
   * `apply: true` posts, and even then it refuses movements dated inside a locked year and lists
   * them. Running it twice is safe - the second run finds nothing left to post.
   */
  app.post("/inventory/journal-backfill", async (request) => {
    const input = parseBody(stockBackfillInput, request.body);
    return repository.backfillStockJournals({
      businessId: input.businessId,
      dryRun: input.apply !== true,
      confirmBackdatedMonth: input.confirmBackdatedMonth,
      confirmBeforeOpening: input.confirmBeforeOpening,
    });
  });

  app.get<{ Querystring: { itemId?: string } }>(
    "/inventory/movements",
    async (request) => repository.listStockMovements(request.query.itemId),
  );

  app.get("/inventory/stock", async () => repository.getStockBalances());

  app.post("/invoices", async (request, reply) => {
    refuseNumber(request.body);
    const input = withToday(parseBody(invoiceInput, request.body), "invoiceDate");
    const invoice: NewInvoice = {
      id: input.id ?? randomUUID(),
      businessId: input.businessId,
      customerId: input.customerId,
      invoiceDate: input.invoiceDate,
      ...(input.dueDate === undefined ? {} : { dueDate: input.dueDate }),
      discountPaise: input.discountPaise,
      extraChargePaise: input.extraChargePaise,
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.paymentTerms === undefined ? {} : { paymentTerms: input.paymentTerms }),
      taxType: input.taxType,
      taxRateBasisPoints: input.taxRateBasisPoints,
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(input.buyerName === undefined ? {} : { buyerName: input.buyerName }),
      ...(input.buyerContact === undefined ? {} : { buyerContact: input.buyerContact }),
      paymentAccount: input.paymentAccount,
      ...definedOnly({ moneyAccount: input.moneyAccount, paymentMode: input.paymentMode, paymentReference: input.paymentReference }),
      status: input.status,
      lines: input.lines.map(invoiceLineOf),
      ...subscriptionFieldsOf(input),
    };
    const number = repository.saveDraft(invoice);
    const saved = repository.getInvoice(invoice.id);
    return reply.code(201).send({ ...invoice, number, roundOffPaise: saved.roundOffPaise, moneyAccount: saved.moneyAccount, paymentMode: saved.paymentMode, paymentReference: saved.paymentReference });
  });

  app.post("/credit-notes", async (request, reply) => {
    refuseNumber(request.body);
    const input = parseBody(creditNoteInput, request.body);
    const note: NewCreditNote = {
      id: randomUUID(),
      invoiceId: input.invoiceId,
      reason: input.reason,
      ...(input.noteDate === undefined ? {} : { noteDate: input.noteDate }),
      status: "DRAFT",
      lines: input.lines.map((line) => ({
        ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        ...lineRateOf(line),
        ...(line.invoiceLineId === undefined ? {} : { invoiceLineId: line.invoiceLineId }),
      })),
      ...(input.subscriptionSettlements === undefined || input.subscriptionSettlements.length === 0 ? {} : { subscriptionSettlements: input.subscriptionSettlements }),
    };
    const number = repository.saveCreditNote(note);
    return reply.code(201).send({ ...note, number });
  });

  /** A2 slice 2: one action for a paid-at-once sale: the credit note and its refund, together (all or nothing). */
  app.post("/credit-notes/return-and-refund", async (request, reply) => {
    refuseNumber(request.body);
    const input = parseBody(returnAndRefundInput, request.body);
    if ((input.subscriptionSettlements ?? []).length > 0) {
      throw new RepositoryValidationError("A previous subscription balance cannot be returned and refunded in one step. Save the credit note, then refund it.");
    }
    const creditNoteId = randomUUID();
    const refundId = randomUUID();
    const result = repository.returnAndRefundNow({
      id: creditNoteId,
      refundId,
      invoiceId: input.invoiceId,
      reason: input.reason,
      noteDate: input.noteDate,
      lines: input.lines.map((line) => ({
        ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        ...lineRateOf(line),
        ...(line.invoiceLineId === undefined ? {} : { invoiceLineId: line.invoiceLineId }),
      })),
      ...definedOnly({
        paymentAccount: input.paymentAccount, moneyAccount: input.moneyAccount, paymentMode: input.paymentMode,
        paymentReference: input.paymentReference, confirmBackdatedMonth: input.confirmBackdatedMonth,
        confirmBeforeOpening: input.confirmBeforeOpening,
      }),
    });
    return reply.code(201).send({ ...result, balance: repository.getCreditNoteBalance(creditNoteId) });
  });

  app.get<{ Querystring: { invoiceId?: string; status?: string; customerId?: string; projectId?: string } }>("/credit-notes", async (request) => {
    const { invoiceId, status, customerId, projectId } = request.query;
    if (status !== undefined && status !== "DRAFT" && status !== "FINALIZED" && status !== "CANCELLED") {
      throw new RepositoryValidationError("status must be DRAFT, FINALIZED or CANCELLED.");
    }
    return repository.listCreditNotes({
      ...(invoiceId === undefined ? {} : { invoiceId }),
      ...(status === undefined ? {} : { status }),
      ...(customerId === undefined ? {} : { customerId }),
      ...(projectId === undefined ? {} : { projectId }),
    });
  });

  app.get<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId", async (request) => ({
    ...repository.getCreditNote(request.params.creditNoteId),
    totals: storedCreditNoteTotals(repository, request.params.creditNoteId),
  }));

  // S11-21: a note dated in an earlier month is refused until the caller confirms it.
  const finalizeCreditNoteInput = z.object({ confirmBackdatedMonth: z.boolean().optional(), confirmBeforeOpening: z.boolean().optional() }).optional();
  app.post<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId/finalize", async (request) => {
    const input = parseBody(finalizeCreditNoteInput, request.body);
    return {
      journalEntry: repository.finalizeCreditNote(
        request.params.creditNoteId,
        { ...(input?.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {}), ...historyOptions(input) },
      ),
    };
  });

  /** What the note is worth back to the customer, and how much of it is still undischarged. */
  app.get<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId/balance", async (request) =>
    repository.getCreditNoteBalance(request.params.creditNoteId));

  /** Pay a credit note back in cash or from the bank (S4-1). */
  app.post<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId/refunds", async (request, reply) => {
    const input = parseBody(creditNoteRefundInput, request.body);
    const refundId = randomUUID();
    const journalEntry = repository.recordCreditNoteRefund({
      id: refundId,
      creditNoteId: request.params.creditNoteId,
      amountPaise: input.amountPaise,
      refundedOn: input.refundedOn,
      ...definedOnly(input),
    });
    return reply.code(201).send({ id: refundId, journalEntry, balance: repository.getCreditNoteBalance(request.params.creditNoteId) });
  });

  /** A2: the refunds paid on a credit note, cancelled ones marked; and cancelling one by reversal. */
  app.get<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId/refunds", async (request) => {
    requireRow(repository, "credit_notes", request.params.creditNoteId, "credit note");
    return repository.listCreditNoteRefunds(request.params.creditNoteId);
  });

  app.post<{ Params: { id: string } }>("/credit-note-refunds/:id/cancel", async (request) => {
    const input = parseBody(cancellationInput, request.body ?? {});
    return { reversalEntry: repository.cancelCreditNoteRefund(request.params.id, input.reason) };
  });

  /** A2: the uses of a credit note on invoices, undone ones marked; and undoing one by reversal. */
  app.get<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId/applications", async (request) => {
    requireRow(repository, "credit_notes", request.params.creditNoteId, "credit note");
    return repository.listCreditNoteApplications(request.params.creditNoteId);
  });

  app.post<{ Params: { id: string } }>("/credit-note-applications/:id/undo", async (request) => {
    const input = parseBody(openingCreditReverseInput, request.body);
    return { journalEntry: repository.unapplyCreditNote({ id: request.params.id, reversedOn: input.reversedOn, confirmBackdatedMonth: input.confirmBackdatedMonth }) };
  });

  /** Set a credit note against a later invoice for the same customer instead (S4-5). */
  app.post<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId/applications", async (request, reply) => {
    const input = parseBody(creditNoteApplicationInput, request.body);
    const applicationId = randomUUID();
    const journalEntry = repository.applyCreditNote({
      id: applicationId,
      creditNoteId: request.params.creditNoteId,
      invoiceId: input.invoiceId,
      amountPaise: input.amountPaise,
      appliedOn: input.appliedOn,
      ...(input.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {}),
      ...(input.confirmBeforeOpening === true ? { confirmBeforeOpening: true } : {}),
    });
    return reply.code(201).send({ id: applicationId, journalEntry, balance: repository.getCreditNoteBalance(request.params.creditNoteId) });
  });

  /** Undo a finalized credit note, newest first (S4-1). Reversal, never deletion. */
  app.post<{ Params: { creditNoteId: string } }>("/credit-notes/:creditNoteId/cancel", async (request) =>
    ({ journalEntry: repository.cancelCreditNote(request.params.creditNoteId) }));

  app.post("/quotations", async (request, reply) => {
    refuseNumber(request.body);
    const input = withToday(parseBody(invoiceInput, request.body), "invoiceDate");
    const quotation: NewInvoice = {
      id: input.id ?? randomUUID(),
      businessId: input.businessId,
      customerId: input.customerId,
      invoiceDate: input.invoiceDate,
      ...(input.dueDate === undefined ? {} : { dueDate: input.dueDate }),
      discountPaise: input.discountPaise,
      extraChargePaise: input.extraChargePaise,
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.paymentTerms === undefined ? {} : { paymentTerms: input.paymentTerms }),
      taxType: input.taxType,
      taxRateBasisPoints: input.taxRateBasisPoints,
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(input.buyerName === undefined ? {} : { buyerName: input.buyerName }),
      ...(input.buyerContact === undefined ? {} : { buyerContact: input.buyerContact }),
      paymentAccount: input.paymentAccount,
      ...definedOnly({ moneyAccount: input.moneyAccount, paymentMode: input.paymentMode, paymentReference: input.paymentReference }),
      status: "QUOTATION",
      lines: input.lines.map(invoiceLineOf),
      ...subscriptionFieldsOf(input),
    };
    const number = repository.saveDraft(quotation);
    const saved = repository.getInvoice(quotation.id);
    return reply.code(201).send({ ...quotation, number, moneyAccount: saved.moneyAccount, paymentMode: saved.paymentMode, paymentReference: saved.paymentReference });
  });

  // Rows carry their amounts and list status (document-reads.ts); optional ?status= and ?customerId= filters.
  app.get<{ Querystring: { businessId?: string; customerId?: string; projectId?: string; status?: string } }>(
    "/invoices",
    async (request) => listInvoiceRows(repository, request.query),
  );

  app.put<{ Params: { invoiceId: string } }>(
    "/invoices/:invoiceId",
    async (request) => {
      refuseNumber(request.body);
      const input = withToday(parseBody(invoiceInput, request.body), "invoiceDate");
      const invoice: NewInvoice = {
        id: request.params.invoiceId,
        businessId: input.businessId,
        customerId: input.customerId,
        invoiceDate: input.invoiceDate,
        ...(input.dueDate === undefined ? {} : { dueDate: input.dueDate }),
        discountPaise: input.discountPaise,
        extraChargePaise: input.extraChargePaise,
        ...(input.notes === undefined ? {} : { notes: input.notes }),
        ...(input.paymentTerms === undefined ? {} : { paymentTerms: input.paymentTerms }),
        taxType: input.taxType,
        taxRateBasisPoints: input.taxRateBasisPoints,
        ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
        ...(input.buyerName === undefined ? {} : { buyerName: input.buyerName }),
        ...(input.buyerContact === undefined ? {} : { buyerContact: input.buyerContact }),
        paymentAccount: input.paymentAccount,
        ...definedOnly({ moneyAccount: input.moneyAccount, paymentMode: input.paymentMode, paymentReference: input.paymentReference }),
        status: input.status,
        lines: input.lines.map(invoiceLineOf),
      ...subscriptionFieldsOf(input),
      };
      repository.updateDraft(invoice);
      return repository.getInvoice(invoice.id);
    },
  );

  app.get<{ Params: { invoiceId: string } }>("/invoices/:invoiceId", async (request) => {
    return invoiceWithTotals(repository, request.params.invoiceId);
  });

  // S17-4: the converted invoice gets the app's next INV number; the route takes no number.
  app.post<{ Params: { quotationId: string } }>(
    "/quotations/:quotationId/convert",
    async (request) => {
      refuseNumber(request.body);
      return repository.convertQuotation(request.params.quotationId);
    },
  );

  app.post<{ Params: { invoiceId: string } }>(
    "/invoices/:invoiceId/finalize",
    async (request) => ({
      journalEntry: repository.finalizeInvoice(request.params.invoiceId, historyOptions(parseBody(finalizeHistoryInput, request.body))),
    }),
  );

  app.post<{ Params: { invoiceId: string } }>(
    "/invoices/:invoiceId/payments",
    async (request, reply) => {
      const input = parseBody(paymentInput, request.body);
      return reply.code(201).send(repository.recordPayment(
        request.params.invoiceId, input.amountPaise, input.paidOn,
        definedOnly({ moneyAccount: input.moneyAccount, paymentMode: input.paymentMode, paymentReference: input.paymentReference }),
        {
          ...historyOptions(input),
          ...(input.settlementDiscountPaise === undefined ? {} : { settlementDiscountPaise: input.settlementDiscountPaise }),
          ...(input.remainder === undefined ? {} : { remainder: input.remainder }),
        },
      ));
    },
  );

  app.get<{ Params: { invoiceId: string } }>(
    "/invoices/:invoiceId/payments",
    async (request) => repository.listPayments(request.params.invoiceId),
  );

  /**
   * R8. Cancel a recorded payment. Nothing is deleted: the row is marked cancelled and a
   * reversing entry is posted beside the original, so the invoice goes back to outstanding.
   */
  app.post<{ Params: { paymentId: string } }>(
    "/payments/:paymentId/cancel",
    async (request) => {
      const input = parseBody(cancellationInput, request.body ?? {});
      return { reversalEntry: repository.cancelPayment(request.params.paymentId, input.reason) };
    },
  );

  app.post<{ Params: { paymentId: string } }>(
    "/supplier-payments/:paymentId/cancel",
    async (request) => {
      const input = parseBody(cancellationInput, request.body ?? {});
      return { reversalEntry: repository.cancelSupplierPayment(request.params.paymentId, input.reason) };
    },
  );

  app.post<{ Params: { invoiceId: string } }>(
    "/invoices/:invoiceId/cancel",
    async (request) => ({
      reversalEntry: repository.cancelInvoice(request.params.invoiceId),
    }),
  );

  app.post("/recurring-invoices", async (request, reply) => {
    const input = parseBody(recurringTemplateInput, request.body);
    const template = repository.createRecurringInvoiceTemplate({
      ...(input.id === undefined ? {} : { id: input.id }),
      businessId: input.businessId,
      customerId: input.customerId,
      paymentAccount: input.paymentAccount,
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(input.buyerName === undefined ? {} : { buyerName: input.buyerName }),
      ...(input.buyerContact === undefined ? {} : { buyerContact: input.buyerContact }),
      discountPaise: input.discountPaise,
      extraChargePaise: input.extraChargePaise,
      ...(input.notes === undefined ? {} : { notes: input.notes }),
      ...(input.paymentTerms === undefined ? {} : { paymentTerms: input.paymentTerms }),
      taxType: input.taxType,
      taxRateBasisPoints: input.taxRateBasisPoints,
      frequency: input.frequency,
      intervalCount: input.intervalCount,
      startDate: input.startDate,
      ...(input.nextRunDate === undefined ? {} : { nextRunDate: input.nextRunDate }),
      ...(input.endDate === undefined ? {} : { endDate: input.endDate }),
      lines: input.lines.map((line) => ({
        ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        ...lineRateOf(line),
      })),
    });
    return reply.code(201).send(template);
  });

  app.get<{ Querystring: { businessId?: string; active?: string } }>("/recurring-invoices", async (request) => {
    const { businessId, active } = request.query;
    if (active !== undefined && active !== "true" && active !== "false") {
      throw new RepositoryValidationError("active must be true or false.");
    }
    return repository.listRecurringInvoiceTemplates({
      ...(businessId === undefined ? {} : { businessId }),
      ...(active === undefined ? {} : { active: active === "true" }),
    });
  });

  app.post("/recurring-invoices/generate", async (request) => {
    const input = parseBody(generateInput, request.body);
    return repository.generateDueInvoices(input.asOfDate);
  });

  app.get<{ Params: { templateId: string } }>("/recurring-invoices/:templateId", async (request) =>
    repository.getRecurringInvoiceTemplate(request.params.templateId));

  app.patch<{ Params: { templateId: string } }>("/recurring-invoices/:templateId", async (request) => {
    const input = parseBody(recurringTemplateUpdate, request.body);
    return repository.updateRecurringInvoiceTemplate(request.params.templateId, {
      ...(input.active === undefined ? {} : { active: input.active }),
      ...(input.nextRunDate === undefined ? {} : { nextRunDate: input.nextRunDate }),
    });
  });

  app.post<{ Params: { templateId: string } }>("/recurring-invoices/:templateId/deactivate", async (request) =>
    repository.deactivateRecurringInvoiceTemplate(request.params.templateId));

  // ---- Slice 6: suppliers, purchase bills, expenses, supplier payments
  const createSupplierFromBody = (body: unknown): string => {
    const input = parseBody(supplierInput, body);
    const { companyId, name: supplierName, ...rest } = input;
    return repository.createSupplier({ companyId, name: supplierName, ...definedOnly(rest) });
  };
  app.post("/suppliers", async (request, reply) => reply.code(201).send({ id: createSupplierFromBody(request.body) }));

  app.get<{ Querystring: { companyId?: string; activeOnly?: string } }>(
    "/suppliers",
    async (request) =>
      repository.listSuppliers(request.query.companyId, { activeOnly: activeOnlyQuery(request.query.activeOnly) }),
  );

  app.patch<{ Params: { id: string } }>("/suppliers/:id", async (request) => {
    const patch = parseBody(supplierPatchInput, request.body);
    repository.updateSupplier(request.params.id, definedOnly(patch));
    return { ok: true };
  });

  app.post<{ Params: { id: string } }>("/suppliers/:id/active", async (request) => {
    const input = parseBody(activeInput, request.body);
    repository.setSupplierActive(request.params.id, input.active);
    return { ok: true };
  });

  app.post("/expense-categories", async (request, reply) => {
    const input = parseBody(expenseCategoryInput, request.body);
    return reply.code(201).send({ id: repository.createExpenseCategory(input) });
  });

  app.get<{ Querystring: { companyId?: string } }>(
    "/expense-categories",
    async (request) => repository.listExpenseCategories(request.query.companyId),
  );

  // R15: the bill-scan save route creates its documents through these same functions.
  const createBillFromBody = (body: unknown) => {
    const input = withToday(parseBody(purchaseBillInput, body), "billDate");
    const { lines, ...rest } = input;
    return repository.createPurchaseBill({
      ...definedOnly(rest),
      businessId: input.businessId,
      supplierId: input.supplierId,
      number: input.number,
      billDate: input.billDate,
      paymentAccount: input.paymentAccount,
      lines: lines.map((line) => ({
        ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        ...lineRateOf(line),
      })),
    });
  };
  app.post("/purchase-bills", async (request, reply) => reply.code(201).send(createBillFromBody(request.body)));

  // ---- R8 purchase returns: goods going BACK to a supplier, the mirror of a credit note. ----

  app.post("/purchase-returns", async (request, reply) => {
    refuseNumber(request.body);
    const input = parseBody(purchaseReturnInput, request.body);
    return reply.code(201).send(repository.createPurchaseReturn({
      billId: input.billId,
      reason: input.reason,
      ...(input.returnDate === undefined ? {} : { returnDate: input.returnDate }),
      lines: input.lines.map((line) => ({
        ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        ...lineRateOf(line),
      })),
    }));
  });

  /** A2 slice 2: a return on a paid-at-once bill and the supplier's refund, together (all or nothing). */
  app.post("/purchase-returns/return-and-refund", async (request, reply) => {
    refuseNumber(request.body);
    const input = parseBody(purchaseReturnAndRefundInput, request.body);
    const purchaseReturnId = randomUUID();
    const refundId = randomUUID();
    const result = repository.returnAndRefundNowOnBill({
      id: purchaseReturnId,
      refundId,
      billId: input.billId,
      reason: input.reason,
      returnDate: input.returnDate,
      lines: input.lines.map((line) => ({
        ...(line.itemId === undefined ? {} : { itemId: line.itemId }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unitPricePaise,
        ...lineRateOf(line),
      })),
      ...definedOnly({
        paymentAccount: input.paymentAccount, moneyAccount: input.moneyAccount, paymentMode: input.paymentMode,
        paymentReference: input.paymentReference, confirmBackdatedMonth: input.confirmBackdatedMonth,
        confirmBeforeOpening: input.confirmBeforeOpening,
      }),
    });
    return reply.code(201).send({ ...result, balance: repository.getPurchaseReturnBalance(purchaseReturnId) });
  });

  app.get<{ Querystring: { billId?: string } }>("/purchase-returns", async (request) =>
    repository.listPurchaseReturns(request.query.billId));

  app.get<{ Params: { returnId: string } }>("/purchase-returns/:returnId", async (request) =>
    repository.getPurchaseReturn(request.params.returnId));

  app.post<{ Params: { returnId: string } }>("/purchase-returns/:returnId/finalize", async (request) =>
    ({ journalEntry: repository.finalizePurchaseReturn(request.params.returnId, historyOptions(parseBody(finalizeHistoryInput, request.body))) }));

  app.post<{ Params: { returnId: string } }>("/purchase-returns/:returnId/cancel", async (request) =>
    ({ journalEntry: repository.cancelPurchaseReturn(request.params.returnId) }));

  /** What the supplier still owes on this return, and how much has already come back. */
  app.get<{ Params: { returnId: string } }>("/purchase-returns/:returnId/balance", async (request) =>
    repository.getPurchaseReturnBalance(request.params.returnId));

  /** The supplier hands money back (the mirror of a credit-note refund). */
  app.post<{ Params: { returnId: string } }>("/purchase-returns/:returnId/refunds", async (request, reply) => {
    const input = parseBody(supplierRefundInput, request.body);
    const refundId = randomUUID();
    const journalEntry = repository.recordSupplierRefund({
      id: refundId,
      purchaseReturnId: request.params.returnId,
      amountPaise: input.amountPaise,
      refundedOn: input.refundedOn,
      ...definedOnly(input),
    });
    return reply.code(201).send({ id: refundId, journalEntry, balance: repository.getPurchaseReturnBalance(request.params.returnId) });
  });

  /** A2: the refunds a supplier paid back on a return, cancelled ones marked; and cancelling one by reversal. */
  app.get<{ Params: { returnId: string } }>("/purchase-returns/:returnId/refunds", async (request) => {
    repository.getPurchaseReturn(request.params.returnId); // unknown id -> 400 in plain words
    return repository.listSupplierRefunds(request.params.returnId);
  });

  app.post<{ Params: { id: string } }>("/supplier-refunds/:id/cancel", async (request) => {
    const input = parseBody(cancellationInput, request.body ?? {});
    return { reversalEntry: repository.cancelSupplierRefund(request.params.id, input.reason) };
  });

  app.get<{ Querystring: { businessId?: string; supplierId?: string; projectId?: string; status?: string } }>("/purchase-bills", async (request) => {
    const status = documentStatus(request.query.status);
    return repository.listPurchaseBills({
      ...(request.query.businessId === undefined ? {} : { businessId: request.query.businessId }),
      ...(request.query.supplierId === undefined ? {} : { supplierId: request.query.supplierId }),
      ...(request.query.projectId === undefined ? {} : { projectId: request.query.projectId }),
      ...(status === undefined ? {} : { status }),
    });
  });

  app.get<{ Params: { id: string } }>("/purchase-bills/:id", async (request) =>
    repository.getPurchaseBill(request.params.id));

  app.post<{ Params: { id: string } }>("/purchase-bills/:id/finalize", async (request) =>
    ({ journalEntry: repository.finalizePurchaseBill(request.params.id, historyOptions(parseBody(finalizeHistoryInput, request.body))) }));

  app.post<{ Params: { id: string } }>("/purchase-bills/:id/cancel", async (request) => {
    const input = parseBody(cancellationInput, request.body ?? {});
    return { reversalEntry: repository.cancelPurchaseBill(request.params.id, input.reason) };
  });

  const createExpenseFromBody = (body: unknown) => {
    const input = withToday(parseBody(expenseInput, body), "expenseDate");
    return repository.createExpense({
      ...definedOnly(input),
      businessId: input.businessId,
      number: input.number,
      expenseDate: input.expenseDate,
      description: input.description,
      amountPaise: input.amountPaise,
      paymentAccount: input.paymentAccount,
    });
  };
  app.post("/expenses", async (request, reply) => reply.code(201).send(createExpenseFromBody(request.body)));

  app.get<{ Querystring: { businessId?: string; supplierId?: string; projectId?: string; status?: string } }>("/expenses", async (request) => {
    const status = documentStatus(request.query.status);
    return repository.listExpenses({
      ...(request.query.businessId === undefined ? {} : { businessId: request.query.businessId }),
      ...(request.query.supplierId === undefined ? {} : { supplierId: request.query.supplierId }),
      ...(request.query.projectId === undefined ? {} : { projectId: request.query.projectId }),
      ...(status === undefined ? {} : { status }),
    });
  });

  app.get<{ Params: { id: string } }>("/expenses/:id", async (request) => repository.getExpense(request.params.id));

  app.post<{ Params: { id: string } }>("/expenses/:id/finalize", async (request) =>
    ({ journalEntry: repository.finalizeExpense(request.params.id, historyOptions(parseBody(finalizeHistoryInput, request.body))) }));

  app.post<{ Params: { id: string } }>("/expenses/:id/cancel", async (request) => {
    const input = parseBody(cancellationInput, request.body ?? {});
    return { reversalEntry: repository.cancelExpense(request.params.id, input.reason) };
  });

  app.post("/supplier-payments", async (request, reply) => {
    const input = parseBody(supplierPaymentInput, request.body);
    return reply.code(201).send(repository.recordSupplierPayment({
      amountPaise: input.amountPaise,
      ...(input.settlementDiscountPaise === undefined ? {} : { settlementDiscountPaise: input.settlementDiscountPaise }),
      ...(input.remainder === undefined ? {} : { remainder: input.remainder }),
      ...(input.billId === undefined ? {} : { billId: input.billId }),
      ...(input.expenseId === undefined ? {} : { expenseId: input.expenseId }),
      ...(input.paidOn === undefined ? {} : { paidOn: input.paidOn }),
      ...(input.confirmBeforeOpening === true ? { confirmBeforeOpening: true } : {}),
      ...(input.confirmBackdatedMonth === true ? { confirmBackdatedMonth: true } : {}),
      ...definedOnly({ moneyAccount: input.moneyAccount, paymentMode: input.paymentMode, paymentReference: input.paymentReference }),
    }));
  });

  app.get<{ Querystring: { billId?: string; expenseId?: string; supplierId?: string } }>(
    "/supplier-payments",
    async (request) => repository.listSupplierPayments({
      ...(request.query.billId === undefined ? {} : { billId: request.query.billId }),
      ...(request.query.expenseId === undefined ? {} : { expenseId: request.query.expenseId }),
      ...(request.query.supplierId === undefined ? {} : { supplierId: request.query.supplierId }),
    }),
  );

  // 9.0d. Each row gains the supplier's name (additive); /totals sums the same rows.
  app.get("/reports/payables", async (request) => {
    const names = new Map(repository.listSuppliers().map((s) => [s.id, s.name]));
    return repository.getPayables(parseBody(openItemsQuery, request.query))
      .map((row) => ({ ...row, supplierName: names.get(row.supplierId) ?? "" }));
  });
  app.get("/reports/payables/totals", async (request) =>
    openItemTotals(repository.getPayables(parseBody(openItemsQuery, request.query))));
  // R7b. Ageing, read from the same open-items query as the two reports above, so what is
  // outstanding has ONE definition and cannot drift from the Balance Sheet control account.
  app.get("/reports/receivables-ageing", async (request) =>
    repository.getReceivablesAgeing(parseBody(customerOpenItemsQuery, request.query)));
  app.get("/reports/payables-ageing", async (request) =>
    repository.getPayablesAgeing(parseBody(openItemsQuery, request.query)));
  app.get<{ Querystring: { supplierId?: string } }>("/reports/supplier-statement", async (request) => {
    const supplierId = request.query.supplierId;
    if (supplierId === undefined || supplierId.trim() === "") throw new RepositoryValidationError("supplierId is required.");
    return repository.getSupplierStatement(supplierId);
  });

  /** N3. Walks the whole audit hash chain; read-only. */
  app.get("/audit/verify", async () => {
    const report = repository.verifyAuditChain();
    return report.ok
      ? { ok: true, checked: report.checked }
      : { ok: false, checked: report.checked, firstBrokenId: report.brokenAtId, failure: report.failure, message: report.message };
  });

  /** N2. The app's one settable "today". `source` says whether it is the stored override or the system date. */
  app.get("/settings/today", async () => repository.getTodaySetting());
  app.put("/settings/today", async (request) => {
    const input = parseBody(todaySettingInput, request.body);
    return repository.setTodaySetting(input.today, definedOnly({ reason: input.reason }));
  });

  /** N5. All customer payments (or supplier payments with kind=supplier), newest first, cancelled ones flagged. */
  app.get<{ Querystring: { companyId?: string; kind?: string } }>("/payments", async (request) => {
    const companyId = request.query.companyId;
    if (companyId === undefined || companyId.trim() === "") throw new RepositoryValidationError("companyId is required.");
    const kind = request.query.kind ?? "customer";
    if (kind !== "customer" && kind !== "supplier") throw new RepositoryValidationError("kind must be 'customer' or 'supplier'.");
    return withPaymentModes(repository, repository.listAllPayments(companyId, kind));
  });

  // P10-Q1. With nothing but ?entityId= (or no query) this is the old flat, oldest-first list that the
  // document history reads. Any other parameter gives the timeline: newest first, paged, who / why / before / after.
  app.get("/audit-events", async (request) => {
    const raw = (request.query ?? {}) as Record<string, unknown>;
    const keys = Object.keys(raw);
    if (keys.every((key) => key === "entityId")) {
      const entityId = raw["entityId"];
      return repository.listAuditEvents(typeof entityId === "string" ? entityId : undefined);
    }
    return repository.listAuditTimeline(parseBody(auditTimelineQuery, raw));
  });

  /** 10.0c. The entity types and actions that exist in this database, with plain labels, for the "What" filter lists. */
  app.get("/audit-events/types", async (request) => {
    parseBody(z.object({}).strict(), request.query ?? {});
    return repository.listAuditTypes();
  });

  /** P10-Q2. "Do the books tie?" Read-only. */
  app.get("/integrity-check", async (request) => {
    const q = parseBody(booksCheckQuery, request.query);
    return repository.runBooksCheck({ companyId: q.companyId, ...(q.businessId === undefined ? {} : { businessId: q.businessId }) });
  });

  app.get("/journal-entries", async () => repository.listJournalEntries());

  app.get("/reports/inventory-valuation", async () => repository.getInventoryValuation());
  // 9.0d. Totals siblings: same query as the report they sit beside, sums of that report's own rows.
  // /reports/low-stock has none: its rows are items below a threshold, of mixed units, with no money.
  app.get("/reports/inventory-valuation/totals", async () => inventoryValuationTotals(repository.getInventoryValuation()));
  // Session 12. The §13 reports that were specified and never built. Both are the valuation's own
  // FIFO replay grouped differently, so neither can disagree with /reports/inventory-valuation.
  app.get("/reports/stock-ageing", async (request) =>
    repository.getStockAgeing(parseBody(stockReportQuery, request.query)));
  app.get("/reports/inventory-valuation-detail", async (request) =>
    repository.getInventoryValuationDetail(parseBody(stockReportQuery, request.query)));
  // Session 12. The customer reports and item profitability. All read the shared open-items query
  // or the stock sub-ledger, so none can disagree with /reports/receivables or the valuation.
  app.get("/reports/customer-statement", async (request) =>
    repository.getCustomerStatement(parseBody(customerStatementQuery, request.query)));
  app.get("/reports/customer-balance-detail", async (request) =>
    repository.getCustomerBalanceDetail(parseBody(customerBalanceQuery, request.query)));
  app.get("/reports/collections", async (request) =>
    repository.getCollections(parseBody(customerBalanceQuery, request.query)));
  app.get("/reports/item-profitability", async (request) =>
    repository.getItemProfitability(parseBody(itemProfitabilityQuery, request.query)));
  app.get("/reports/low-stock", async () => repository.getLowStockItems());
  // Session 9. Both of these used to take no filters and ignore credit notes. sales-by-item takes
  // the credit-note query because an item filter IS meaningful on a per-item report.
  app.get("/reports/sales-by-item", async (request) =>
    repository.getSalesByItem(parseBody(creditNoteReportQuery, request.query)));
  app.get("/reports/sales-by-item/totals", async (request) =>
    salesByItemTotals(repository.getSalesByItem(parseBody(creditNoteReportQuery, request.query))));
  // Optional report filters. No query string = consolidated, all dates (unchanged behaviour).
  app.get("/reports/trial-balance", async (request) =>
    repository.getTrialBalance(parseBody(trialBalanceQuery, request.query)));
  app.get("/reports/trial-balance/totals", async (request) =>
    trialBalanceTotals(repository.getTrialBalance(parseBody(trialBalanceQuery, request.query))));
  app.get("/reports/profit-and-loss", async (request) =>
    repository.getProfitAndLoss(parseBody(profitAndLossQuery, request.query)));
  app.get("/reports/balance-sheet", async (request) =>
    repository.getBalanceSheet(parseBody(asAtReportQuery, request.query)));
  app.get("/reports/general-ledger", async (request) =>
    repository.getGeneralLedger(parseBody(periodReportQuery, request.query)));

  // R7b. reports-sales.ts and reports-transactions.ts had no caller outside their own tests, so
  // none of these could be reached from the running app. These are the routes that reach them.
  app.get("/reports/sales-by-customer", async (request) =>
    repository.getSalesByCustomer(parseBody(salesReportQuery, request.query)));
  app.get("/reports/sales-by-business", async (request) =>
    repository.getSalesByBusiness(parseBody(salesReportQuery, request.query)));
  app.get("/reports/sales-by-project", async (request) =>
    repository.getSalesByProjectReport(parseBody(salesReportQuery, request.query)));
  app.get("/reports/sales-by-tax", async (request) =>
    repository.getSalesByTax(parseBody(salesReportQuery, request.query)));
  app.get("/reports/credit-notes", async (request) =>
    repository.getCreditNoteReport(parseBody(creditNoteReportQuery, request.query)));
  app.get("/reports/sales-returns", async (request) =>
    repository.getSalesReturnReport(parseBody(creditNoteReportQuery, request.query)));
  app.get("/reports/transactions", async (request) =>
    repository.getTransactionList(parseBody(transactionReportQuery, request.query)));
  app.get("/reports/transactions/totals", async (request) =>
    transactionListTotals(repository.getTransactionList(parseBody(transactionReportQuery, request.query))));
  app.get("/reports/transaction-detail", async (request) =>
    repository.getTransactionDetailByAccount(parseBody(transactionDetailQuery, request.query)));
  app.get("/reports/supplier-balance-detail", async (request) =>
    repository.getSupplierBalanceDetail(parseBody(openItemsQuery, request.query)));
  app.get("/reports/stock-movements", async (request) =>
    repository.getStockMovementReport(parseBody(stockMovementQuery, request.query)));
  app.get("/reports/stock-movements/totals", async (request) =>
    stockMovementTotals(repository.getStockMovementReport(parseBody(stockMovementQuery, request.query))));
  // 9.0d. Each row gains the customer's name (additive); /totals sums the same rows.
  app.get("/reports/receivables", async (request) => {
    const names = new Map(repository.listCustomers().map((c) => [c.id, c.name]));
    return repository.getReceivables(parseBody(receivablesQuery, request.query))
      .map((row) => ({ ...row, customerName: names.get(row.customerId) ?? "" }));
  });
  app.get("/reports/receivables/totals", async (request) =>
    openItemTotals(repository.getReceivables(parseBody(receivablesQuery, request.query))));
  app.get("/reports/upcoming-recurring-invoices", async () => repository.getUpcomingRecurringInvoices());
  app.get("/reports/project-sales", async (request) =>
    repository.getProjectSales(parseBody(salesReportQuery, request.query)));
  app.get("/reports/project-sales/totals", async (request) =>
    projectSalesTotals(repository.getProjectSales(parseBody(salesReportQuery, request.query))));

  // ---- Attachments (R9). Their own file: they are the only routes that touch the file system.
  registerAttachmentRoutes(app, {
    db: repository.db,
    storageRoot: resolveAttachmentStorageRoot(repository.db.name, options.attachmentStorageRoot),
  });

  // ---- Bill / expense OCR (R15). Scan writes nothing; save goes through the normal create code.
  registerOcrRoutes(app, {
    repository,
    storageRoot: resolveAttachmentStorageRoot(repository.db.name, options.attachmentStorageRoot),
    createSupplier: createSupplierFromBody,
    createBill: createBillFromBody,
    createExpense: createExpenseFromBody,
    ...(options.ocrReadOptions === undefined ? {} : { readOptions: options.ocrReadOptions }),
  });

  // ---- Backups (R11). Create, list, verify. There is deliberately no restore route: restoring
  // replaces the open database, which belongs to the app shell (see src/backup/backup.ts).
  registerBackupRoutes(app, {
    db: repository.db,
    backupsRoot: resolveBackupsRoot(repository.db.name, options.backupsRoot),
    attachmentsRoot: resolveAttachmentStorageRoot(repository.db.name, options.attachmentStorageRoot),
  });

  // ---- Import and export (R10). CSV and JSON; inspect -> preview (rolled back) -> commit.
  registerImportRoutes(app, { repository });
  registerExportRoutes(app, { repository });
  registerReportColumnsRoutes(app, { repository });
  registerSavedReportRoutes(app, { repository });

  // ---- Banking (R12 set one). Bank accounts + payment modes + register (12a), Internal Transfers
  // and Receipt/Payment Vouchers (12c), bank reconciliation (12d). Each lives in its own file.
  registerBankAccountRoutes(app, { repository });
  registerMoneyMovementRoutes(app, { repository });
  registerReconciliationRoutes(app, { repository });
  // R12 set two: statement import (12e), the "For review" queue (12f) with bank-rule pre-fill (12g).
  registerStatementImportRoutes(app, { repository });
  registerBankRuleRoutes(app, { repository });
  registerReviewQueueRoutes(app, { repository, suggest: (line) => suggestFor(repository.db, line) });
  // R13 (S17-6): direct-method Cash Flow Statement + per-account cash-flow section.
  registerCashFlowRoutes(app, { repository });
  // Magazine subscriptions: item prices, challans, the reconciliation report and the editors' helpers.
  registerSubscriptionRoutes(app, { repository });
  // Slice 11.0: the Home screen's figures, one read-only route.
  registerDashboardRoutes(app, { repository });
  // Read-only document reads for the invoice / credit-note screens (previews, summary, returnable, customer credits).
  registerDocumentReadRoutes(app, {
    repository,
    parseInvoiceBody: (body) => withToday(parseBody(invoiceInput, body), "invoiceDate"),
    parseBillBody: (body) => {
      const input = withToday(parseBody(purchaseBillInput, withPreviewNumber(body)), "billDate");
      const { lines, ...rest } = input;
      return { ...definedOnly(rest), businessId: input.businessId, supplierId: input.supplierId, number: input.number, billDate: input.billDate, paymentAccount: input.paymentAccount, lines: lines.map((line) => ({ ...(line.itemId === undefined ? {} : { itemId: line.itemId }), description: line.description, quantity: line.quantity, unitPricePaise: line.unitPricePaise, ...lineRateOf(line) })) };
    },
    parseExpenseBody: (body) => withToday(parseBody(expenseInput, withPreviewNumber(body)), "expenseDate"),
    parseReturnBody: (body) => {
      const input = parseBody(purchaseReturnInput, typeof body === "object" && body !== null && !Array.isArray(body) && (body as Record<string, unknown>)["reason"] === undefined ? { ...body, reason: "Preview" } : body);
      return { billId: input.billId, ...(input.returnDate === undefined ? {} : { returnDate: input.returnDate }), lines: input.lines.map((line) => ({ ...(line.itemId === undefined ? {} : { itemId: line.itemId }), description: line.description, quantity: line.quantity, unitPricePaise: line.unitPricePaise, ...lineRateOf(line) })) };
    },
    parseCreditNoteBody: (body) => parseBody(creditNoteInput, body),
    // The preview takes the same body as save, so the totals include any previous subscription balance.
  });

  return app;
}

export function createApi(databasePath = "book-buddha.db"): {
  app: FastifyInstance;
  repository: AccountingRepository;
} {
  const repository = new AccountingRepository(databasePath);
  return { app: buildApi(repository), repository };
}
