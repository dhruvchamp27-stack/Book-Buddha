import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import {
  AccountingError,
  allocateProportionally,
  assertTypedRoundOff,
  cancelInvoice,
  computeTaxBreakdown,
  effectiveLineRate,
  finalizeInvoice,
  inputTaxPaise,
  invoiceRoundOffPaise,
  spreadHeaderAdjustment,
  invoiceTotalsFor,
  NO_GST_TYPE_MESSAGE,
  purchaseEntry,
  reverseEntry,
  spreadBillDiscount,
  supplierPaymentEntry,
  validatePurchaseTax,
} from "../accounting/engine.js";
import type { DiscountedLot } from "../accounting/engine.js";
import type {
  AccountCode,
  AuditEvent,
  CreditNote,
  NewCreditNote,
  NewInvoice,
  CreditNoteLine,
  Invoice,
  InvoiceLine,
  InvoiceTaxType,
  JournalEntry,
  JournalSourceType,
  Payment,
  PurchaseBillLine,
  PurchaseDocumentStatus,
  PurchasePaymentAccount,
  SupplierPayment,
} from "../accounting/types.js";
import { isSubscriptionInvoice, prepareSubscriptionDocument, assertSubscriptionInvoiceCancellable } from "../subscriptions/subscription-invoice.js";
import { ACCOUNT_CODES, rateTagOf, withRateTag, type AccountingBasis } from "../accounting/types.js";
import { AGEING_BANDS } from "./ageing-bands.js";
import { addItemPrice, assertIssueFrequency, listItemPrices, priceOn, removeItemPrice, type ItemPriceRow } from "../subscriptions/item-prices.js";
import type { IssueFrequency } from "../subscriptions/issue-calendar.js";
import {
  cancelChallan, createChallan, finalizeChallan, getChallan, listChallans, updateChallan,
  type Challan, type ChallanFilter, type ChallanHost, type CreateChallanInput, type UpdateChallanInput,
} from "../subscriptions/challans.js";
import {
  assertSettlementsValid, readSettlements, replaceSettlements, settlementTotalPaise,
  type SubscriptionSettlement,
} from "../subscriptions/settlements.js";
import { assertBackdatedConfirmed, isBackdatedMonth, istDateOf, readableDate, registerToday, todayOf } from "./ist-date.js";
import { openCustomerItemRows, type OpenCustomerItem, type OpenCustomerItemRow } from "./open-items.js";

export type { OpenCustomerItem };
import {
  inventoryValuationDetail, stockAgeing,
  type InventoryValuationDetailReport, type StockAgeingReport, type StockReportFilter,
} from "./reports-stock.js";
import {
  buildCollectionsReport, buildCustomerBalanceDetail, buildCustomerStatement,
  type CollectionsReport, type CustomerBalanceDetail, type CustomerBalanceFilter,
  type CustomerStatement, type CustomerStatementFilter,
} from "./reports-customers.js";
import { itemProfitability, type ItemProfitabilityFilter, type ItemProfitabilityReport } from "./reports-profitability.js";
import { buildSupplierBalanceDetail, type SupplierBalanceDetail, type SupplierBalanceFilter } from "./reports-suppliers.js";
export type { SupplierBalanceDetail, SupplierBalanceFilter, SupplierBalanceGroup, SupplierBalanceItem } from "./reports-suppliers.js";
import { datedStockLayers, type DatedStockLayer } from "./stock-layers.js";
import { advanceRunDate, isValidIsoDate, type RecurrenceFrequency } from "../accounting/recurrence.js";
import { runMigrations } from "./migrations.js";
import { RepositoryNotFoundError, RepositoryValidationError } from "./errors.js";
import { normaliseBarcode } from "./barcode.js";
import { assertPeriodOpen, postJournalEntry } from "./ledger.js";
import { listAuditTypes, type AuditTypeOption } from "./audit-summaries.js";
import { listAuditTimeline, type AuditTimelinePage, type AuditTimelineQuery } from "./audit-timeline.js";
import { runBooksCheck, type BooksCheckReport } from "./books-check.js";
import { appendAuditEvent, UNAUTHENTICATED_ACTOR, verifyAuditChain, type AuditChainReport, type AuditEventInput } from "./audit-log.js";
import {
  assertMasterActive as assertMasterActiveRow, projectOpenReasons, inactivationRefusal, readMaster,
  MASTER_LABEL, type MasterKind,
} from "./master-status.js";
import { formatRupees } from "../accounting/format-rupees.js";
import { resolveMoneyFields, legacyAccountFor, DEFAULT_MONEY_ACCOUNT, type MoneyFields, type MoneyFieldsInput } from "./money-account-schema.js";
import { assertBankOrCashBalanceZero } from "../banking/bank-accounts.js";
import { financialYearLabel, nextNumberAfter } from "../banking/internal-transfers.js";
import { assertMoneyAccount } from "../banking/money-accounts.js";
import { assertNotOnBankLine } from "../banking/statement-lines.js";
import type { CreditApplicationRecord, RefundRecord } from "./refund-cancel-types.js";
export type { MoneyFields, MoneyFieldsInput } from "./money-account-schema.js";
import { assertReportProjectExists, reportConditions } from "./report-filters-sql.js";
import {
  salesByBusiness, salesByCustomer, salesByProject, salesByItem, salesByTax, creditNoteReport, salesReturnReport,
  type SalesReportFilter, type CreditNoteReportFilter, type SalesReport, type CreditNoteReport,
  type SalesByBusinessRow, type SalesByCustomerRow, type SalesByProjectRow, type SalesByItemRow,
  type SalesByTaxRow, type SalesReturnReport, type SalesTotals,
} from "./reports-sales.js";
import {
  transactionListByDate, transactionDetailByAccount, stockMovementReport,
  type TransactionReportFilter, type TransactionListRow, type TransactionDetailAccount,
  type StockMovementFilter, type StockMovementRow,
} from "./reports-transactions.js";
export type * from "./reports-sales.js";
export type * from "./reports-transactions.js";
import { ACCOUNT_TYPES, SETTLEMENT_ROLES, type AccountRole, type AccountType } from "./chart-accounts-schema.js";
import { PROJECT_STATUSES, type ProjectStatus } from "./project-status-schema.js";
import { OPENING_BALANCE_EQUITY_CODE, OPENING_CONTROL_ROLES } from "./opening-balances-schema.js";
import type {
  ExpenseCategoryRecord,
  ExpenseInput,
  ExpenseRecord,
  PayableRow,
  PurchaseBillInput,
  PurchaseBillRecord,
  PurchaseReturnBalance,
  PurchaseReturnInput,
  PurchaseReturnLine,
  PurchaseReturnRecord,
  SupplierInput,
  SupplierPatch,
  SupplierPaymentInput,
  SupplierRecord,
  SupplierStatement,
  SupplierStatementRow,
} from "./purchasing-types.js";
export type * from "./purchasing-types.js";
import { hashPassword, passwordPolicyProblem, verifyPassword } from "../auth/password.js";
import { generateRecoveryCode, normaliseRecoveryCode } from "../auth/recovery-code.js";
import {
  generateSessionToken,
  hashToken,
  isLocked,
  isSessionExpired,
  LOCKOUT_MS,
  MAX_FAILED_ATTEMPTS,
  sessionExpiryIso,
} from "../auth/session.js";

/** Spread helper: `{}` when there is no project, so a missing project is simply absent (stored NULL). */
function projectDim(projectId: string | undefined): { projectId?: string } {
  return projectId === undefined ? {} : { projectId };
}

/** Safety cap on catch-up drafts created for one template in a single generate call. */
const MAX_DRAFTS_PER_TEMPLATE_PER_RUN = 366;

export interface RecurringInvoiceTemplateInput {
  readonly id?: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly projectId?: string;
  readonly buyerName?: string;
  readonly buyerContact?: string;
  readonly paymentAccount: "CASH" | "RECEIVABLES";
  readonly taxType?: Invoice["taxType"];
  readonly taxRateBasisPoints?: number;
  readonly discountPaise?: number;
  readonly extraChargePaise?: number;
  readonly notes?: string;
  readonly paymentTerms?: string;
  readonly frequency: RecurrenceFrequency;
  readonly intervalCount?: number;
  readonly startDate: string;
  /** Defaults to startDate. */
  readonly nextRunDate?: string;
  readonly endDate?: string;
  readonly lines: readonly InvoiceLine[];
}

export interface RecurringInvoiceTemplate {
  readonly id: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly projectId?: string;
  readonly buyerName?: string;
  readonly buyerContact?: string;
  readonly paymentAccount: "CASH" | "RECEIVABLES";
  readonly taxType: NonNullable<Invoice["taxType"]>;
  readonly taxRateBasisPoints: number;
  readonly discountPaise: number;
  readonly extraChargePaise: number;
  readonly notes?: string;
  readonly paymentTerms?: string;
  readonly frequency: RecurrenceFrequency;
  readonly intervalCount: number;
  readonly startDate: string;
  readonly nextRunDate: string;
  readonly endDate?: string;
  readonly active: boolean;
  readonly createdAt: string;
  readonly lines: readonly InvoiceLine[];
}

export interface RecurringInvoiceTemplateUpdate {
  readonly active?: boolean;
  readonly nextRunDate?: string;
}

export interface UpcomingRecurringInvoiceRow {
  readonly templateId: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly customerName: string;
  readonly frequency: RecurrenceFrequency;
  readonly intervalCount: number;
  readonly nextRunDate: string;
  readonly endDate: string | null;
  /** Expected invoice total (incl. tax) for the next run, in paise. */
  readonly totalPaise: number;
}

export interface GenerationFailure {
  readonly templateId: string;
  readonly error: string;
}

export interface GenerateDueInvoicesResult {
  readonly asOfDate: string;
  readonly invoices: readonly Invoice[];
  /** Templates that could not generate; they are left untouched and can be retried. */
  readonly failures: readonly GenerationFailure[];
}

interface RecurringTemplateRow {
  id: string;
  business_id: string;
  customer_id: string;
  project_id: string | null;
  buyer_name: string | null;
  buyer_contact: string | null;
  payment_account: "CASH" | "RECEIVABLES";
  tax_type: NonNullable<Invoice["taxType"]>;
  tax_rate_basis_points: number;
  discount_paise: number;
  extra_charge_paise: number;
  notes: string | null;
  payment_terms: string | null;
  frequency: RecurrenceFrequency;
  interval_count: number;
  start_date: string;
  next_run_date: string;
  end_date: string | null;
  active: number;
  created_at: string;
}

function templateTotalPaise(template: RecurringInvoiceTemplate): number {
  // What the invoice it generates will be worth once finalized: per rate group (I-Q3) and rounded to the rupee (I-Q5).
  const { preRoundTotalPaise } = computeTaxBreakdown({
    lines: template.lines, discountPaise: template.discountPaise, extraChargePaise: template.extraChargePaise,
    taxType: template.taxType, documentRateBasisPoints: template.taxRateBasisPoints,
  });
  return preRoundTotalPaise + invoiceRoundOffPaise(preRoundTotalPaise);
}

interface InvoiceRow {
  id: string;
  number: string;
  business_id: string;
  customer_id: string;
  payment_account: AccountCode;
  money_account: string;
  payment_mode: string | null;
  payment_reference: string | null;
  status: Invoice["status"];
  project_id: string | null;
  buyer_name: string | null;
  buyer_contact: string | null;
  invoice_date: string | null;
  due_date: string | null;
  discount_paise: number;
  extra_charge_paise: number;
  notes: string | null;
  payment_terms: string | null;
  converted_invoice_id: string | null;
  source_quotation_id?: string | null;
  tax_type: Invoice["taxType"] | null;
  tax_rate_basis_points: number;
  round_off_paise: number;
  subscription_from?: string | null;
  subscription_to?: string | null;
  created_at?: string;
  before_opening?: number;
}

interface InvoiceLineRow {
  id?: number;
  tax_rate_basis_points?: number | null;
  item_id: string | null;
  description: string;
  quantity: number;
  unit_price_paise: number;
  copies_per_issue?: number | null;
  issues?: number | null;
  frequency_snapshot?: NonNullable<InvoiceLine["frequencySnapshot"]> | null;
}

interface JournalEntryRow {
  id: string;
  source_id: string;
  description: string;
  is_reversal: number;
  created_at?: string;
}

interface JournalLineRow {
  account: AccountCode;
  debit_paise: number;
  credit_paise: number;
  tax_rate_basis_points?: number | null;
}

export interface CompanyInput {
  readonly id?: string;
  readonly name: string;
  readonly accountingBasis?: AccountingBasis;
}

export interface BusinessInput {
  readonly id?: string;
  readonly companyId: string;
  readonly name: string;
}

export interface CustomerInput {
  readonly id?: string;
  readonly companyId: string;
  readonly name: string;
  readonly email?: string;
  readonly phone?: string;
  readonly classification?: string;
  readonly gstin?: string;
  readonly website?: string;
  readonly phone2?: string;
  readonly billingAddress?: string;
  readonly shippingAddress?: string;
  readonly internalNotes?: string;
  /** When set, a customer_number (e.g. SCH0001) is auto-allocated. Callers can never set the number directly. */
  readonly numberingCategory?: string;
}

/** Editable customer profile fields. `null` clears a value. customer_number is never editable. */
export interface CustomerPatch {
  readonly name?: string;
  readonly email?: string | null;
  readonly phone?: string | null;
  readonly classification?: string | null;
  readonly gstin?: string | null;
  readonly website?: string | null;
  readonly phone2?: string | null;
  readonly billingAddress?: string | null;
  readonly shippingAddress?: string | null;
  readonly internalNotes?: string | null;
}

export const CUSTOMER_CLASSIFICATIONS = [
  "Individual", "Business", "Company", "Partnership", "Trust", "Charity", "Government", "Other",
] as const;
export const CUSTOMER_NUMBERING_CATEGORIES = ["SCH", "LIB", "CLG", "RET", "GEN"] as const;

export interface DuplicateCustomerQuery {
  readonly companyId: string;
  readonly name?: string;
  readonly phone?: string;
  readonly email?: string;
  readonly gstin?: string;
}

export interface ItemInput {
  readonly id?: string;
  readonly companyId: string;
  readonly name: string;
  readonly unit: string;
  readonly trackStock?: boolean;
  readonly description?: string;
  readonly sellingPricePaise?: number;
  readonly costPricePaise?: number;
  readonly mrpPaise?: number;
  readonly reorderThreshold?: number;
  /** I-Q2: pre-fills a NEW line's GST rate only; never changes a posted document. 0..10000 basis points. */
  readonly defaultTaxRateBasisPoints?: number;
  /** S23-2: scanned/typed barcode (ISBN etc.). Stored normalised; a duplicate is allowed (warn-and-allow). */
  readonly barcode?: string | null;
  /** Magazine items: how often an issue comes out; null/absent for everything else. */
  readonly issueFrequency?: IssueFrequency | null;
}

/** Editable item fields. `null` clears an optional value. track_stock is not editable. */
export interface ItemPatch {
  readonly name?: string;
  readonly unit?: string;
  readonly description?: string | null;
  readonly sellingPricePaise?: number | null;
  readonly costPricePaise?: number | null;
  readonly mrpPaise?: number | null;
  readonly reorderThreshold?: number | null;
  readonly defaultTaxRateBasisPoints?: number | null;
  /** S23-2: `null` clears the barcode. Stored normalised. */
  readonly barcode?: string | null;
  /** `null` clears the frequency. */
  readonly issueFrequency?: IssueFrequency | null;
}

export interface InventoryValuationRow {
  readonly itemId: string;
  readonly itemName: string;
  readonly unit: string;
  readonly quantity: number;
  readonly valuePaise: number;
}

export interface LowStockRow {
  readonly itemId: string;
  readonly itemName: string;
  readonly unit: string;
  readonly quantity: number;
  readonly reorderThreshold: number;
}

export interface ProjectInput {
  readonly id?: string;
  readonly companyId: string;
  readonly customerId: string;
  readonly name: string;
  readonly startsAt?: string;
  readonly endsAt?: string;
  /** Default IN_PROGRESS. */
  readonly status?: ProjectStatus;
  readonly notes?: string | null;
}

export interface ProjectRecord {
  readonly id: string;
  readonly companyId: string;
  readonly customerId: string;
  readonly name: string;
  readonly startsAt: string | null;
  readonly endsAt: string | null;
  /** R14: Active / Inactive. Inactive is hidden and frozen; a project is made inactive only after it has ended. */
  readonly active: boolean;
  /** P8-Q2. `active` is true exactly when the status is NOT_STARTED or IN_PROGRESS. */
  readonly status: ProjectStatus;
  readonly notes: string | null;
}

export interface ProjectSummaryRow {
  readonly projectId: string;
  readonly incomePaise: number;
  readonly costsPaise: number;
  readonly profitPaise: number;
  /** Profit as basis points of income (2790 = 27.9 %), rounded; null when income is 0. */
  readonly marginBasisPoints: number | null;
}

export interface CreditNoteSummary {
  readonly id: string;
  readonly invoiceId: string;
  readonly invoiceNumber: string;
  readonly number: string;
  readonly reason: string;
  readonly status: CreditNote["status"];
  readonly createdAt: string;
  /** Legacy flag (v33 column). S21-3: new code never sets it; nothing is kept as history any more. */
  readonly beforeOpening: boolean;
  /** Taxable value of the returned lines, in paise. */
  readonly subtotalPaise: number;
  /** Tax reversed on the returned lines (each line at its own rate, per rate group), in paise. */
  readonly taxPaise: number;
  /** I-Q8: the invoice's round-off, carried only by the note that completes the invoice (0 otherwise). */
  readonly roundOffPaise: number;
  /** subtotalPaise + taxPaise + roundOffPaise: the amount credited back on finalize. */
  readonly totalPaise: number;
}

export interface TrialBalanceRow {
  /** A code from chart_accounts, which the user can extend at runtime - NOT a fixed union. */
  readonly account: string;
  /** The account's NET balance when it falls on the debit side, else 0 (S10-5). Never gross. */
  readonly debitPaise: number;
  /** The account's NET balance when it falls on the credit side, else 0 (S10-5). Never gross. */
  readonly creditPaise: number;
}

export interface ReportAccountRow {
  readonly account: string;
  readonly debitPaise: number;
  readonly creditPaise: number;
  readonly balancePaise: number;
}

/** A financial year for one business, and whether it is closed to new postings. */
export interface FinancialYear {
  readonly id: string;
  readonly businessId: string;
  readonly startsOn: string;
  readonly endsOn: string;
  readonly status: "OPEN" | "LOCKED";
  readonly lockedAt: string | null;
}

/** An account in the chart. `system` accounts are the engine's own, shared by every company. */
export interface ChartAccount {
  readonly code: string;
  readonly companyId: string | null;
  readonly name: string;
  readonly type: AccountType;
  /** The job this account does in the engine; only system accounts have one. */
  readonly role: AccountRole | null;
  readonly parentCode: string | null;
  readonly active: boolean;
  readonly system: boolean;
}

/**
 * A report row carrying its classification, JOINed from chart_accounts (decision S2-1).
 * Every report section is selected by `type` or `role`, never by a hardcoded list of codes, so
 * an account the user adds cannot be silently dropped from a report - which, for a
 * balance-sheet account, used to unbalance the sheet with no error at all.
 */
export interface ClassifiedReportAccountRow extends ReportAccountRow {
  readonly type: AccountType;
  readonly role: AccountRole | null;
}

/** Phase 9 Q5: the expense accounts shown as "Cost of sales" above gross profit. One place to extend. */
export const COST_OF_SALES_ACCOUNT_CODES: readonly string[] = ["COGS"];

export interface ProfitAndLossReport {
  readonly income: readonly ReportAccountRow[];
  readonly expenses: readonly ReportAccountRow[];
  readonly totalIncomePaise: number;
  readonly totalExpensesPaise: number;
  readonly netProfitPaise: number;
  /** Q5, added fields: the part of `expenses` whose code is in COST_OF_SALES_ACCOUNT_CODES (same rows, same basis rule). */
  readonly costOfSales: readonly ReportAccountRow[];
  readonly totalCostOfSalesPaise: number;
  /** totalIncomePaise less totalCostOfSalesPaise. */
  readonly grossProfitPaise: number;
  /** The rest of `expenses`; grossProfit less totalOtherExpenses = netProfit. */
  readonly otherExpenses: readonly ReportAccountRow[];
  readonly totalOtherExpensesPaise: number;
  /** Which view this report is: the books as posted (ACCRUAL) or the derived cash view (CASH). */
  readonly basis: AccountingBasis;
  /**
   * Gross sales including GST. Accrual: net sales + GST straight from the ledger.
   * Cash: the cash actually collected on invoices in the period (it can differ from
   * net + GST by a paise or two part-way through an invoice; exact once fully collected).
   */
  readonly grossSalesPaise: number;
  /** Output GST (CGST + SGST + IGST) on those sales, net of any credit-note reversal. */
  readonly gstOnSalesPaise: number;
}

/**
 * One slice of the derived cash view: a document's accrual line, recognised on the date the
 * cash moved. amountPaise is in the account's natural direction (credit - debit for SALES and
 * OUTPUT_* GST; debit - credit for COGS, EXPENSE, INVENTORY and INPUT_* GST).
 */
/** The one account the cash view uses for the paise between per-line rounding and the cash that moved. Signed. */
const ROUNDING_ACCOUNT = "ROUNDING";

/**
 * The per-allocation tolerance. `lineCount` is the number of lines in THAT allocation. A line's
 * cumulative target is off by at most half a paisa, so the running gap after any payment is at most
 * half the line count; one event is the DIFFERENCE of two running gaps, so it can reach the full line
 * count. A gap beyond it cannot come from rounding: the posted lines do not add up to the document
 * total, so this raises, naming the document and both figures, rather than absorbing it.
 * Never apply this to a report total: a report legitimately sums many small gaps.
 */
export function assertRoundingWithinTolerance(input: {
  documentType: string;
  documentId: string;
  cashPaise: number;
  recognisedPaise: number;
  lineCount: number;
}): void {
  const gapPaise = input.cashPaise - input.recognisedPaise;
  if (Math.abs(gapPaise) > input.lineCount) {
    throw new RepositoryValidationError(
      `Cash-basis rounding on ${input.documentType} ${input.documentId} is out of tolerance: ${input.cashPaise} paise moved but ${input.recognisedPaise} paise were recognised, a gap of ${gapPaise} paise against a limit of ${input.lineCount} paise for ${input.lineCount} lines. Per-line rounding cannot explain this; the posted lines do not add up to the document total.`,
    );
  }
}

export interface CashRecognitionRow {
  readonly date: string;
  /** A chart_accounts code, extensible at runtime - NOT a fixed union. */
  readonly account: string;
  readonly amountPaise: number;
  readonly documentType: "INVOICE" | "PURCHASE_BILL" | "EXPENSE" | "OPENING_BALANCE" | "MONEY_VOUCHER" | "CHALLAN";
  readonly documentId: string;
}

export interface CashViewDerivation {
  readonly recognitions: readonly CashRecognitionRow[];
  /** Cash received on invoices, by date: the "gross sales" of the cash view. */
  readonly invoiceCollections: ReadonlyArray<{ readonly date: string; readonly amountPaise: number }>;
}

/**
 * The derived retained-earnings figure cut at the financial-year boundary (R5).
 *
 * PRESENTATION ONLY. No closing entry is ever posted (S5-4) and `BalanceSheetReport.equity`
 * is untouched: it still carries the single derived RETAINED_EARNINGS row, and this split is
 * an extra reading of that same number. The cut is ONE date - the financial year's start - and
 * the upper bound is whatever bound the sheet itself used, so the two parts partition the
 * figure exactly and cannot quietly lose an entry between them.
 */
export interface RetainedEarningsSplit {
  readonly financialYearId: string;
  readonly startsOn: string;
  readonly endsOn: string;
  /** Profit for the year is measured from here: the financial year's first day. */
  readonly periodFrom: string;
  /**
   * ...to here: the sheet's own as-at date. `null` means the sheet had no as-at bound, so the
   * figure runs to the latest entry there is - which, if anything is dated after `endsOn`,
   * is MORE than the financial year. The dates are published so that is visible, not implied.
   */
  readonly periodTo: string | null;
  /** Everything earned before `periodFrom`: retained earnings brought forward. */
  readonly broughtForwardPaise: number;
  /** Everything earned from `periodFrom` to `periodTo`: profit for the year. */
  readonly profitForYearPaise: number;
}

/** The derived retained-earnings figure, and the year-boundary split of it when one is possible. */
export interface RetainedEarningsBreakdown {
  /** The single derived figure - identical to the RETAINED_EARNINGS row in `equity`. */
  readonly totalPaise: number;
  /** `null` when no financial year can be picked; `broughtForwardPaise + profitForYearPaise === totalPaise`. */
  readonly split: RetainedEarningsSplit | null;
  /** Plain English for the owner, non-null exactly when `split` is null. */
  readonly unsplitReason: string | null;
}

export interface BalanceSheetReport {
  readonly assets: readonly ReportAccountRow[];
  readonly liabilities: readonly ReportAccountRow[];
  readonly equity: readonly ReportAccountRow[];
  readonly totalAssetsPaise: number;
  readonly totalLiabilitiesPaise: number;
  readonly totalEquityPaise: number;
  /** R5: the derived retained earnings, split into brought forward and profit for the year. */
  readonly retainedEarnings: RetainedEarningsBreakdown;
}

export interface GeneralLedgerRow {
  readonly journalEntryId: string;
  readonly sourceId: string;
  readonly sourceType: JournalSourceType;
  /**
   * When the row was WRITTEN - a full timestamp, not a business date. It was called `date`
   * until R7b, which read as the transaction date and was rendered as one, so a back-dated
   * opening entry appeared under today. Nothing in a ledger column should be called "date"
   * unless it is `entryDate`.
   */
  readonly postedAt: string;
  /** Transaction date (YYYY-MM-DD, IST) — what the report is read, ordered and filtered by. */
  readonly entryDate: string;
  readonly description: string;
  readonly isReversal: boolean;
  readonly account: AccountCode;
  readonly debitPaise: number;
  readonly creditPaise: number;
}

/** The supplier mirror of OpenCustomerItem. See getOpenSupplierItems. */
export interface OpenSupplierItem {
  readonly documentId: string;
  readonly kind: "BILL" | "EXPENSE" | "OPENING";
  readonly date: string;
  readonly totalPaise: number;
  readonly settledPaise: number;
  readonly outstandingPaise: number;
  readonly supplierId: string;
  readonly businessId: string;
}

export interface OpeningCustomerBalanceRecord {
  readonly id: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly asAt: string;
  readonly amountPaise: number;
  /** The part of the balance that is income earned before the books began (S5-2). 0 = balance sheet only. */
  readonly incomePaise: number;
  readonly incomeAccount: string | null;
  readonly journalEntryId: string;
  readonly reversedAt: string | null;
  readonly createdAt: string;
  readonly receivedPaise: number;
}

export interface OpeningSupplierBalanceRecord {
  readonly id: string;
  readonly businessId: string;
  readonly supplierId: string;
  readonly asAt: string;
  readonly amountPaise: number;
  readonly journalEntryId: string;
  readonly reversedAt: string | null;
  readonly createdAt: string;
  readonly paidPaise: number;
}

/** FIX-3c: a customer IN CREDIT at the opening date (we owe them). `outstandingPaise` is 0 once reversed. */
export interface OpeningCustomerCreditRecord {
  readonly id: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly asAt: string;
  readonly amountPaise: number;
  readonly journalEntryId: string;
  readonly reversedAt: string | null;
  readonly createdAt: string;
  readonly refundedPaise: number;
  /** S22-3: the part used on later invoices (live applications only; an undone one gives it back). */
  readonly appliedPaise: number;
  readonly outstandingPaise: number;
}

/** S22-3: one use of an opening customer credit on a later invoice. `reversedOn` is set once undone. */
export interface OpeningCreditApplicationRecord {
  readonly id: string;
  readonly openingCustomerCreditId: string;
  readonly invoiceId: string;
  readonly amountPaise: number;
  readonly appliedOn: string;
  readonly journalEntryId: string;
  readonly reversedOn: string | null;
  readonly createdAt: string;
}

/**
 * Slice 6.0b: what a purchase return posts (or would post). `valuePaise` = goods net of the bill discount given back
 * (stock at its discounted lot cost); `totalPaise` = valuePaise + tax + roundOff = what the supplier owes back.
 * `fromPayablesPaise` reduces what is still owed on the bill; `toSupplierCreditsPaise` becomes supplier credit.
 * The two `shortfall*` figures are the rare completing-return case where the total is negative (both 0 otherwise).
 */
export interface PurchaseReturnFigures {
  readonly grossValuePaise: number;
  readonly valuePaise: number;
  readonly discountPaise: number;
  readonly taxPaise: number;
  readonly taxGroups: ReadonlyArray<{ readonly rateBasisPoints: number; readonly taxPaise: number; readonly cgstPaise: number; readonly sgstPaise: number; readonly igstPaise: number }>;
  readonly roundOffPaise: number;
  readonly totalPaise: number;
  readonly fromPayablesPaise: number;
  readonly toSupplierCreditsPaise: number;
  readonly shortfallFromPayablesPaise: number;
  readonly shortfallFromSupplierCreditsPaise: number;
}

/** Slice 6.0b: the server's own figures for what is paid, returned and still owed on one bill or expense. */
export interface PurchaseDocumentBalance {
  readonly id: string;
  readonly paidPaise: number;
  readonly returnedPaise: number;
  readonly creditUsedPaise: number;
  readonly balanceDuePaise: number;
}

/** FIX-3c: a supplier IN DEBIT at the opening date (they owe us). `outstandingPaise` is 0 once reversed. */
export interface OpeningSupplierCreditRecord {
  readonly id: string;
  readonly businessId: string;
  readonly supplierId: string;
  readonly asAt: string;
  readonly amountPaise: number;
  readonly journalEntryId: string;
  readonly reversedAt: string | null;
  readonly createdAt: string;
  readonly receivedPaise: number;
  /** S23-1: the part used on later bills (live applications only; an undone one gives it back). */
  readonly appliedPaise: number;
  readonly outstandingPaise: number;
}

/** S23-1: one use of an opening supplier credit on a later purchase bill. `reversedOn` is set once undone. */
export interface OpeningSupplierCreditApplicationRecord {
  readonly id: string;
  readonly openingSupplierCreditId: string;
  readonly billId: string;
  readonly amountPaise: number;
  readonly appliedOn: string;
  readonly journalEntryId: string;
  readonly reversedOn: string | null;
  readonly createdAt: string;
}

/**
 * R7b. One age band of what is owed. `toDays` null means "and older".
 * Ages are measured from the document's own date to the report's as-at date, INCLUSIVE of
 * neither end being guessed: the as-at date is passed in, never read from the clock, so the
 * same books asked the same question twice give the same answer.
 */
export interface AgeingBucket {
  readonly label: string;
  readonly fromDays: number;
  readonly toDays: number | null;
  readonly outstandingPaise: number;
  readonly documentCount: number;
}

/** What one customer or supplier owes, split into age bands. */
export interface AgeingPartyRow {
  readonly partyId: string;
  readonly partyName: string;
  readonly outstandingPaise: number;
  readonly buckets: readonly AgeingBucket[];
}

/**
 * R7b. Ageing of what is owed, read from the SAME open-items query as `getReceivables` and
 * `getOpenCustomerItems` (and their supplier mirrors), so there is one definition of what is
 * outstanding and these cannot drift apart from the Balance Sheet control account.
 */
export interface AgeingReport {
  /**
   * The date everything was aged against. Always present, even when the caller gave none.
   *
   * KNOWN LIMIT, say it plainly rather than imply otherwise: documents dated after this date
   * are excluded, but SETTLEMENT is counted as it stands today. So this answers "how old is
   * what is still owed, counted from this date", not "what was owed on this date". An invoice
   * raised in March and paid last week shows as settled even when asked as at April. Making it
   * a true as-at position needs the open-items query to date settlements too, which is a
   * change to that query and not to this report.
   */
  readonly asAtDate: string;
  readonly rows: readonly AgeingPartyRow[];
  /** The same bands, totalled across every party. */
  readonly buckets: readonly AgeingBucket[];
  readonly totalOutstandingPaise: number;
}

export interface ReceivableRow {
  /** INVOICE, or OPENING for an opening customer balance (then invoiceId is the opening balance's id). */
  readonly kind: "INVOICE" | "OPENING";
  readonly invoiceId: string;
  readonly invoiceNumber: string;
  readonly customerId: string;
  readonly invoiceDate: string;
  readonly totalPaise: number;
  readonly paidPaise: number;
  /** Tax-inclusive value of finalized credit notes on this invoice; reduces what is owed. */
  readonly creditedPaise: number;
  readonly outstandingPaise: number;
  readonly ageDays: number;
}

/**
 * One row per project. Session 9: the figures now come from `salesByProject`, which reads the POSTED
 * JOURNAL, so `/reports/project-sales`, `/reports/sales-by-project` and `/reports/profit-and-loss?projectId=`
 * finally give ONE answer. This report used to re-add the invoice lines itself, count GST as
 * sales and ignore credit notes entirely; measured on the worked example in
 * `project-sales-reconciliation.test.ts` it answered Rs 2,180 where the other two answered Rs 1,500.
 */
export interface ProjectSalesRow {
  readonly projectId: string;
  readonly projectName: string;
  /** Distinct FINALIZED invoices with sales posted in the period. */
  readonly invoiceCount: number;
  /**
   * Net sales: invoiced less credit notes, GST EXCLUDED. The same number as `netSalesPaise`,
   * kept under its old name so existing callers do not break. GST used to be added in; it is a
   * liability collected for the government, never the project's income.
   */
  readonly totalPaise: number;
  readonly invoicedPaise: number;
  readonly creditNotesPaise: number;
  readonly netSalesPaise: number;
  readonly creditNoteCount: number;
}

export type StockMovementType = "OPENING" | "PURCHASE" | "ADJUSTMENT";

/**
 * What a hand-entered stock movement credits, per the owner's ruling S5-3. INVENTORY is always the
 * debit. `PURCHASE` is `undefined` on purpose — NOT an oversight: a real purchase posts its GL on
 * the bill, so posting here too would double-count the stock (R4c).
 */
const STOCK_MOVEMENT_OFFSET_ACCOUNT: Readonly<Record<StockMovementType, string | undefined>> = {
  OPENING: OPENING_BALANCE_EQUITY_CODE,
  ADJUSTMENT: "STOCK_ADJUSTMENT",
  PURCHASE: undefined,
};

export interface StockMovement {
  readonly id: string;
  readonly itemId: string;
  readonly sourceId: string | null;
  /** Reporting tag only (one shared stock pool): the project this movement belongs to, if any. */
  readonly projectId?: string;
  /** The journal entry this movement posted, when it posted one (OPENING and ADJUSTMENT, R4c). */
  readonly journalEntryId?: string;
  readonly movementType: StockMovementType | "SALE" | "SALE_REVERSAL" | "PURCHASE_REVERSAL" | "ADJUSTMENT_OUT" | "ADJUSTMENT_REVERSAL";
  readonly quantityDelta: number;
  readonly unitCostPaise: number;
  readonly occurredAt: string;
}

/** What `writeDownStock` did (ruling S10-4). `journalEntryId` is absent only for a zero-cost write-down. */
export interface StockWriteDownResult {
  readonly writedownId: string;
  readonly itemId: string;
  readonly quantity: number;
  readonly valuePaise: number;
  /** One ADJUSTMENT_OUT row per FIFO layer eaten, oldest first. */
  readonly movementIds: readonly string[];
  readonly journalEntryId?: string;
}

/** What `reverseStockMovement` did (ruling S10-4). */
export interface StockReversalResult {
  /** The reversed movement id, or the write-down id when a whole write-down was reversed. */
  readonly reversedId: string;
  readonly kind: "MOVEMENT" | "WRITE_DOWN";
  readonly valuePaise: number;
  readonly movementIds: readonly string[];
  readonly journalEntryId?: string;
}

/** One hand-entered stock movement the R4c backfill would post, or has nothing to post for. */
/** N5 / RC-11: one row of the all-payments list. */
export interface PaymentListRow {
  readonly id: string; readonly kind: "customer" | "supplier";
  /** RC-11: DOCUMENT = paid against an invoice, bill or expense; OPENING_BALANCE = against an opening balance (never cancellable). */
  readonly source: "DOCUMENT" | "OPENING_BALANCE";
  readonly documentId: string; readonly documentNumber: string;
  readonly partyId: string | null; readonly partyName: string | null; readonly amountPaise: number; readonly moneyAccount: string;
  readonly paidAt: string; readonly cancelled: boolean; readonly cancelledAt: string | null; readonly cancellationReason: string | null;
}

export interface StockJournalBackfillRow {
  readonly movementId: string;
  readonly itemId: string;
  readonly itemName: string;
  readonly movementType: StockMovementType;
  readonly quantity: number;
  readonly unitCostPaise: number;
  /** quantity x unit cost: the ORIGINAL value of the layer, never what is left of it. */
  readonly valuePaise: number;
  /** The IST date of the movement, which is the date its journal entry carries. */
  readonly entryDate: string;
  readonly offsetAccount: string;
  readonly projectId?: string;
}

export interface StockJournalBackfillRefusal extends StockJournalBackfillRow {
  readonly reason: string;
}

export interface StockJournalBackfillPlan {
  readonly businessId: string;
  readonly toPost: readonly StockJournalBackfillRow[];
  readonly refused: readonly StockJournalBackfillRefusal[];
  /** Zero-value movements: nothing to post, not a refusal. */
  readonly nothingToPost: readonly StockJournalBackfillRow[];
  /** Source-less PURCHASE movements: inventory that moved with no journal entry and never will. */
  readonly uncoveredPurchaseMovements: number;
  readonly totalPaise: number;
  /** RC-10: entries to post dated in an earlier month than today (posting them needs `confirmBackdatedMonth`). */
  readonly backdatedCount: number;
  /** RC-10 (S21-3): entries to post dated on or before the opening date (posting them needs `confirmBeforeOpening`). */
  readonly beforeOpeningCount: number;
}

export interface StockJournalBackfillResult extends StockJournalBackfillPlan {
  readonly dryRun: boolean;
  readonly postedCount: number;
  readonly postedPaise: number;
}

export interface StockBalance {
  readonly itemId: string;
  readonly itemName: string;
  readonly unit: string;
  readonly quantity: number;
  readonly valuePaise: number;
}

export interface CompanyRecord {
  readonly id: string;
  readonly name: string;
  readonly accountingBasis: AccountingBasis;
}

export interface BusinessRecord {
  readonly id: string;
  readonly companyId: string;
  readonly name: string;
  readonly address: string | null;
}

export interface CustomerRecord {
  readonly id: string;
  readonly companyId: string;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly customerNumber: string | null;
  readonly classification: string | null;
  readonly gstin: string | null;
  readonly website: string | null;
  readonly phone2: string | null;
  readonly billingAddress: string | null;
  readonly shippingAddress: string | null;
  readonly internalNotes: string | null;
  readonly numberingCategory: string | null;
  readonly active: boolean;
}

export interface ItemRecord {
  readonly id: string;
  readonly companyId: string;
  readonly name: string;
  readonly unit: string;
  readonly trackStock: boolean;
  readonly description: string | null;
  readonly sellingPricePaise: number | null;
  readonly costPricePaise: number | null;
  readonly mrpPaise: number | null;
  readonly reorderThreshold: number | null;
  /** I-Q2: pre-fills a new line's GST rate only (basis points), or null. */
  readonly defaultTaxRateBasisPoints: number | null;
  /** S23-2: normalised barcode, or null. */
  readonly barcode: string | null;
  readonly active: boolean;
  readonly issueFrequency: IssueFrequency | null;
  /** The dated price in force on the app's "today" (falls back to the selling price, else 0). */
  readonly currentPricePaise: number;
}

/** S23-2: one row of a barcode scan lookup. `stockOnHand` is null for an item that does not track stock. */
export interface ItemScanMatch {
  readonly id: string;
  readonly name: string;
  readonly unit: string;
  readonly barcode: string | null;
  readonly sellingPricePaise: number | null;
  readonly costPricePaise: number | null;
  readonly mrpPaise: number | null;
  readonly defaultTaxRateBasisPoints: number | null;
  readonly stockOnHand: number | null;
  readonly active: boolean;
}

export interface InvoiceSummary {
  readonly id: string;
  readonly number: string;
  readonly businessId: string;
  readonly customerId: string;
  readonly paymentAccount: AccountCode;
  /** R12b. Which cash/bank account the money went through (meaningful when paid at once). */
  readonly moneyAccount: string;
  readonly paymentMode: string | null;
  readonly paymentReference: string | null;
  readonly status: Invoice["status"];
  /** Legacy flag (v33 column). S21-3: new code never sets it; nothing is kept as history any more. */
  readonly beforeOpening: boolean;
  readonly projectId?: string;
  readonly taxType: Invoice["taxType"];
  readonly taxRateBasisPoints: number;
  /** I-Q5: the stored rupee round-off (0 until finalized). */
  readonly roundOffPaise: number;
}

const CUSTOMER_SELECT =
  "SELECT id, company_id, name, email, phone, customer_number, classification, gstin, website, phone2, billing_address, shipping_address, internal_notes, numbering_category, active FROM customers";

interface CustomerRow {
  id: string; company_id: string; name: string; email: string | null; phone: string | null;
  customer_number: string | null; classification: string | null; gstin: string | null; website: string | null;
  phone2: string | null; billing_address: string | null; shipping_address: string | null;
  internal_notes: string | null; numbering_category: string | null; active: number;
}

function mapCustomerRow(row: CustomerRow): CustomerRecord {
  return {
    id: row.id,
    companyId: row.company_id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    customerNumber: row.customer_number,
    classification: row.classification,
    gstin: row.gstin,
    website: row.website,
    phone2: row.phone2,
    billingAddress: row.billing_address,
    shippingAddress: row.shipping_address,
    internalNotes: row.internal_notes,
    numberingCategory: row.numbering_category,
    active: row.active === 1,
  };
}

/** The richer dated layer flows through; the costing callers only read quantity, cost and source. */
type StockLayer = DatedStockLayer;

/** Optional filter for period reports (P&L, General Ledger). Omit everything for consolidated, all dates. */
export interface PeriodReportFilter {
  readonly businessId?: string;
  /** Only entries tagged with this project. Omitted = consolidated: every project AND untagged entries. */
  readonly projectId?: string;
  readonly fromDate?: string;
  readonly toDate?: string;
  /**
   * Profit and Loss only: the view to show. Omitted means the stored accounting_basis of the
   * given business's company, or ACCRUAL when there is no businessId (a consolidated report has
   * no single company preference). Posting is always accrual; CASH is derived, never posted.
   */
  readonly basis?: AccountingBasis;
}

/** Optional filter for as-at reports (Trial Balance, Balance Sheet): everything with entry_date <= asAtDate. */
export interface AsAtReportFilter {
  readonly businessId?: string;
  /** Trial Balance only. The Balance Sheet refuses it: there is no per-project balance sheet (Design Doc 12.1). */
  readonly projectId?: string;
  readonly asAtDate?: string;
}

// The IST conversion moved to ist-date.ts so the report modules share it without a circular import.
export { istDateOf };

export { RepositoryValidationError };

interface AuthUserRow {
  readonly id: string;
  readonly email: string | null;
  readonly google_sub: string | null;
  readonly password_hash: string;
  readonly failed_attempts: number;
  readonly locked_until: string | null;
  /** Null on an admin created before migration v16; see recoverPassword (S6-3). */
  readonly recovery_code_hash: string | null;
}

/** Auth failures that need a specific HTTP status (401 bad credentials/session, 409 not set up, 423 locked). */
export class AuthenticationError extends RepositoryValidationError {
  public readonly statusCode: 401 | 409 | 423;

  public constructor(message: string, statusCode: 401 | 409 | 423) {
    super(message);
    this.statusCode = statusCode;
    this.name = "AuthenticationError";
  }
}

/** One typed opening line: the owner supplies exactly one of the two sides. */
export interface OpeningBalanceLineInput {
  readonly account: string;
  readonly debitPaise: number;
  readonly creditPaise: number;
}

export interface OpeningBalanceSet {
  readonly id: string;
  readonly businessId: string;
  readonly asAt: string;
  readonly journalEntryId: string;
  /** The date the set was reversed, or null while it is live. */
  readonly reversedAt: string | null;
  readonly createdAt: string;
  /** What the owner typed. */
  readonly lines: readonly OpeningBalanceLineInput[];
  /** The OPENING_BALANCE_EQUITY line the system added to balance, or null when none was needed. */
  readonly balancingLine: OpeningBalanceLineInput | null;
}

export class AccountingRepository {
  public readonly db: Database.Database;

  /**
   * `options.today` is the app's one settable "today" (ISO YYYY-MM-DD, IST). Default: the real
   * IST date, read per call. EVERY "today" decision in the backend goes through it.
   */
  public constructor(databasePath = ":memory:", options: { readonly today?: () => string } = {}) {
    this.db = new Database(databasePath);
    // N2: no pinned clock (tests/server option) -> the stored settable "today" (app_settings), else the real IST date.
    registerToday(this.db, options.today ?? (() => this.storedToday() ?? istDateOf()));
    runMigrations(this.db);
  }

  /** N2: the stored "today" override (YYYY-MM-DD), or undefined. Never throws (table may not exist before v36). */
  private storedToday(): string | undefined {
    try {
      const row = this.db.prepare("SELECT value FROM app_settings WHERE key = 'today_override'").get() as { value: string } | undefined;
      return row?.value;
    } catch {
      return undefined;
    }
  }

  /** N2: today as the app sees it, and whether a stored override is in force ("set") or it is the system date. */
  public getTodaySetting(): { today: string; source: "system" | "set"; setAt: string | null } {
    const stored = this.storedToday();
    return { today: this.today(), source: stored === undefined ? "system" : "set", setAt: stored === undefined ? null : this.storedTodaySetAt() };
  }

  /** When the stored "today" override was last written (ISO time, from app_settings.updated_at), or null. */
  private storedTodaySetAt(): string | null {
    try {
      const row = this.db.prepare("SELECT updated_at FROM app_settings WHERE key = 'today_override'").get() as { updated_at: string | null } | undefined;
      return row?.updated_at ?? null;
    } catch {
      return null;
    }
  }

  /** N2: store (or clear with null) the settable "today". Audit-logged; survives restart. */
  public setTodaySetting(value: string | null, options: { readonly reason?: string | undefined; readonly actor?: string | undefined } = {}): { today: string; source: "system" | "set"; setAt: string | null } {
    if (value !== null) {
      const valid = /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`))
        && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
      if (!valid) throw new RepositoryValidationError("Today must be a real date written as YYYY-MM-DD.");
    }
    const before = this.storedToday() ?? null;
    const todayBefore = this.today();
    const now = new Date().toISOString();
    const reason = options.reason?.trim() === "" ? undefined : options.reason?.trim();
    this.db.transaction(() => {
      if (value === null) this.db.prepare("DELETE FROM app_settings WHERE key = 'today_override'").run();
      else this.db.prepare("INSERT INTO app_settings (key, value, updated_at) VALUES ('today_override', ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at").run(value, now);
      // RC-8 (S21-4 (3)): moving "today" earlier changes which entries count as back-dated, so it needs a
      // reason. Measured on the today the app ends up with, so clearing a future override counts too.
      // Thrown inside the transaction: a refusal leaves the setting as it was.
      const todayAfter = this.today();
      if (todayAfter < todayBefore && reason === undefined) {
        throw new RepositoryValidationError(
          `Moving today back from ${readableDate(todayBefore)} to ${readableDate(todayAfter)} changes which entries count as back-dated. Give a reason for the change.`,
        );
      }
      this.insertAuditEvent({
        action: "settings.today_changed", entityId: "today_override", entityType: "app_setting", occurredAt: now,
        ...(options.actor === undefined ? {} : { actorId: options.actor }),
        ...(reason === undefined ? {} : { reason }),
        beforeValues: { today: before }, afterValues: { today: value },
      });
    })();
    return this.getTodaySetting();
  }

  /** N3: walks the whole audit hash chain (read-only). */
  public verifyAuditChain(): AuditChainReport {
    return verifyAuditChain(this.db);
  }

  /** Today (IST, YYYY-MM-DD) as this app sees it: the one clock. */
  public today(): string {
    return todayOf(this.db);
  }

  /** Q12: is `date` in an EARLIER calendar month than today? (Posting such an entry needs `confirmBackdatedMonth`.) */
  public isBackdatedMonth(date: string): boolean {
    return isBackdatedMonth(this.db, date);
  }

  public close(): void {
    this.db.close();
  }

  // ---------------------------------------------------------------- R14: Active / Inactive masters
  // S18-2 / S19-3. INACTIVE = hidden and frozen: the record stays, but no work of any kind may name
  // it until it is reactivated. Two states only. Every way of switching the flag ends in
  // `setMasterActive`; every door that does work naming a master calls `assertMasterActive`.

  /** The door check: refuses with "<Kind> '<name>' is inactive. Reactivate it first to <doing>." */
  public assertMasterActive(kind: MasterKind, id: string, doing = "work on it"): void {
    assertMasterActiveRow(this.db, kind, id, doing);
  }

  /** A document's customer, project and item lines. `doing` completes "Reactivate it first to ...". */
  private assertDocumentMastersActive(
    doc: { readonly customerId?: string | null; readonly supplierId?: string | null; readonly projectId?: string | null | undefined; readonly lines?: ReadonlyArray<{ readonly itemId?: string | null | undefined }> },
    doing: string,
  ): void {
    if (doc.customerId) this.assertMasterActive("customer", doc.customerId, doing);
    if (doc.supplierId) this.assertMasterActive("supplier", doc.supplierId, doing);
    if (doc.projectId) this.assertMasterActive("project", doc.projectId, doing);
    for (const line of doc.lines ?? []) if (line.itemId) this.assertMasterActive("item", line.itemId, doing);
  }

  /** Every open thing that stops this master going inactive, in plain English. Empty means it may go. */
  private masterOpenReasons(kind: MasterKind, id: string): string[] {
    const reasons: string[] = [];
    const n = (sql: string, ...params: unknown[]): number => (this.db.prepare(sql).get(...params) as { n: number }).n;
    const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`;
    if (kind === "customer") {
      const owed = this.getReceivables({ customerId: id }).filter((row) => row.outstandingPaise !== 0);
      if (owed.length > 0) {
        reasons.push(`a balance of ${formatRupees(owed.reduce((sum, row) => sum + row.outstandingPaise, 0))} across ${plural(owed.length, "open invoice or opening balance", "open invoices or opening balances")}`);
      }
      const notes = this.db.prepare(
        "SELECT cn.id AS id FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id WHERE i.customer_id = ? AND cn.status = 'FINALIZED'",
      ).all(id) as Array<{ id: string }>;
      const credit = notes.map((note) => this.getCreditNoteBalance(note.id).outstandingPaise).filter((paise) => paise > 0);
      if (credit.length > 0) {
        reasons.push(`open credit of ${formatRupees(credit.reduce((sum, paise) => sum + paise, 0))} on ${plural(credit.length, "credit note", "credit notes")} still to be refunded or applied`);
      }
      const drafts = n("SELECT COUNT(*) AS n FROM invoices WHERE customer_id = ? AND status IN ('DRAFT', 'QUOTATION')", id)
        + n("SELECT COUNT(*) AS n FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id WHERE i.customer_id = ? AND cn.status = 'DRAFT'", id);
      if (drafts > 0) reasons.push(plural(drafts, "draft or quotation names it", "drafts or quotations name it"));
      const recurring = n("SELECT COUNT(*) AS n FROM recurring_invoice_templates WHERE customer_id = ? AND active = 1", id);
      if (recurring > 0) reasons.push(plural(recurring, "active recurring template names it", "active recurring templates name it"));
      const projects = this.db.prepare("SELECT name FROM projects WHERE customer_id = ? AND active = 1 ORDER BY name").all(id) as Array<{ name: string }>;
      if (projects.length > 0) {
        reasons.push(`it is the customer of ${plural(projects.length, "project that is still active", "projects that are still active")} (${projects.map((f) => `'${f.name}'`).join(", ")}); make ${projects.length === 1 ? "it" : "them"} inactive first`);
      }
    } else if (kind === "supplier") {
      const owing = this.getPayables({ supplierId: id }).filter((row) => row.outstandingPaise !== 0);
      if (owing.length > 0) {
        reasons.push(`a balance of ${formatRupees(owing.reduce((sum, row) => sum + row.outstandingPaise, 0))} across ${plural(owing.length, "open bill, expense or opening balance", "open bills, expenses or opening balances")}`);
      }
      const returns = this.db.prepare(
        "SELECT pr.id AS id FROM purchase_returns pr JOIN purchase_bills b ON b.id = pr.bill_id WHERE b.supplier_id = ? AND pr.status = 'FINALIZED'",
      ).all(id) as Array<{ id: string }>;
      const credit = returns.map((ret) => this.getPurchaseReturnBalance(ret.id).outstandingPaise).filter((paise) => paise > 0);
      if (credit.length > 0) {
        reasons.push(`open credit of ${formatRupees(credit.reduce((sum, paise) => sum + paise, 0))} on ${plural(credit.length, "purchase return", "purchase returns")} still to be refunded by the supplier`);
      }
      const drafts = n("SELECT COUNT(*) AS n FROM purchase_bills WHERE supplier_id = ? AND status = 'DRAFT'", id)
        + n("SELECT COUNT(*) AS n FROM expenses WHERE supplier_id = ? AND status = 'DRAFT'", id)
        + n("SELECT COUNT(*) AS n FROM purchase_returns pr JOIN purchase_bills b ON b.id = pr.bill_id WHERE b.supplier_id = ? AND pr.status = 'DRAFT'", id);
      if (drafts > 0) reasons.push(plural(drafts, "draft names it", "drafts name it"));
    } else if (kind === "item") {
      const onHand = this.listStockMovements(id).reduce((total, movement) => total + movement.quantityDelta, 0);
      if (onHand !== 0) reasons.push(`${onHand} in stock (stock on hand must be nil)`);
      const drafts = n("SELECT COUNT(DISTINCT l.invoice_id) AS n FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id WHERE l.item_id = ? AND i.status IN ('DRAFT', 'QUOTATION')", id)
        + n("SELECT COUNT(DISTINCT l.credit_note_id) AS n FROM credit_note_lines l JOIN credit_notes c ON c.id = l.credit_note_id WHERE l.item_id = ? AND c.status = 'DRAFT'", id)
        + n("SELECT COUNT(DISTINCT l.bill_id) AS n FROM purchase_bill_lines l JOIN purchase_bills b ON b.id = l.bill_id WHERE l.item_id = ? AND b.status = 'DRAFT'", id);
      if (drafts > 0) reasons.push(plural(drafts, "draft or quotation names it", "drafts or quotations name it"));
      const recurring = n("SELECT COUNT(DISTINCT l.template_id) AS n FROM recurring_invoice_template_lines l JOIN recurring_invoice_templates t ON t.id = l.template_id WHERE l.item_id = ? AND t.active = 1", id);
      if (recurring > 0) reasons.push(plural(recurring, "active recurring template names it", "active recurring templates name it"));
    } else if (kind === "project") {
      // P8-Q2: no "only after the end date" rule; an open-ended project can be closed. Open drafts and active
      // recurring templates still stop it.
      reasons.push(...projectOpenReasons(this.db, id));
    } else {
      const account = this.db.prepare("SELECT type, role FROM chart_accounts WHERE code = ?").get(id) as { type: string; role: string | null };
      // A balance-sheet account that still holds a balance is open. Income and expense accounts
      // always carry the year's total, which is history, not an open item. Bank and cash are
      // refused earlier by their own (existing) wording.
      if (account.type === "ASSET" || account.type === "LIABILITY" || account.type === "EQUITY") {
        const balance = (this.db.prepare("SELECT COALESCE(SUM(debit_paise - credit_paise), 0) AS balance FROM journal_lines WHERE account = ?").get(id) as { balance: number }).balance;
        if (balance !== 0) reasons.push(`a balance of ${formatRupees(balance)}`);
      }
    }
    return reasons;
  }

  /**
   * THE one guarded path for switching Active / Inactive (S18-2, S19-3), whatever route or import
   * asks. Reactivation is always allowed. Making a master inactive is REFUSED while anything is
   * open on it; the refusal names every open thing, with counts and amounts, in one message. Each
   * real change writes an audit event (the signed-in user is the actor; `reason` is optional).
   */
  public setMasterActive(kind: MasterKind, id: string, active: boolean, options: { readonly reason?: string | undefined } = {}): void {
    // A project's switch is its status (P8-Q2): inactive = COMPLETED, active = IN_PROGRESS.
    if (kind === "project") return this.setProjectStatus(id, active ? "IN_PROGRESS" : "COMPLETED", options);
    const master = readMaster(this.db, kind, id);
    if (master === undefined) throw new RepositoryValidationError(`${MASTER_LABEL[kind]} ${id} was not found.`);
    if (kind === "account" && !active) {
      // The guards the chart already had, kept with their own wording.
      if ((ACCOUNT_CODES as readonly string[]).includes(id)) {
        throw new RepositoryValidationError(
          `${id} is a built-in account that the engine posts to automatically, so it cannot be deactivated.`,
        );
      }
      const account = this.getAccount(id);
      if (master.active && (account.role === "BANK" || account.role === "CASH")) assertBankOrCashBalanceZero(this.db, account);
    }
    if (master.active === active) return;
    if (!active) {
      const reasons = this.masterOpenReasons(kind, id);
      if (reasons.length > 0) throw inactivationRefusal(kind, master.name, reasons);
    }
    const table = { customer: "customers", supplier: "suppliers", item: "items", project: "projects", account: "chart_accounts" }[kind];
    const key = kind === "account" ? "code" : "id";
    const now = new Date().toISOString();
    const reason = options.reason?.trim() === "" ? undefined : options.reason?.trim();
    const companyId = (this.db.prepare(`SELECT company_id FROM ${table} WHERE ${key} = ?`).get(id) as { company_id: string | null }).company_id;
    this.db.transaction(() => {
      if (kind === "account") {
        this.db.prepare("UPDATE chart_accounts SET active = ?, updated_at = ? WHERE code = ?").run(active ? 1 : 0, now, id);
      } else {
        this.db.prepare(`UPDATE ${table} SET active = ? WHERE id = ?`).run(active ? 1 : 0, id);
      }
      const action = kind === "account"
        ? (active ? "ACCOUNT_REACTIVATED" : "ACCOUNT_DEACTIVATED")
        : `${kind}.${active ? "activated" : "deactivated"}`;
      appendAuditEvent(this.db, {
        action,
        entityId: id,
        entityType: kind === "account" ? "chart_account" : kind,
        ...(companyId === null ? {} : { companyId }),
        occurredAt: now,
        ...(reason === undefined ? {} : { reason }),
        beforeValues: { active: master.active },
        afterValues: { active },
      });
    })();
  }

  /** Thin alias kept for the old switch: inactive = COMPLETED, active = IN_PROGRESS. */
  public setProjectActive(projectId: string, active: boolean, options: { readonly reason?: string | undefined } = {}): void {
    this.setProjectStatus(projectId, active ? "IN_PROGRESS" : "COMPLETED", options);
  }

  /**
   * P8-Q2. Move a project to one of its four statuses and keep `active` in step (active = NOT_STARTED or
   * IN_PROGRESS). Reopening is always allowed. Going from open to COMPLETED / CANCELED is refused while a
   * draft, quotation or active recurring template names the project (no end-date rule). Each real change
   * writes an audit event with before and after.
   */
  public setProjectStatus(projectId: string, status: ProjectStatus, options: { readonly reason?: string | undefined } = {}): void {
    if (!(PROJECT_STATUSES as readonly string[]).includes(status)) {
      throw new RepositoryValidationError("Status must be NOT_STARTED, IN_PROGRESS, COMPLETED or CANCELED.");
    }
    const project = this.getProject(projectId);
    if (project.status === status) return;
    const active = status === "NOT_STARTED" || status === "IN_PROGRESS";
    if (project.active && !active) {
      const reasons = this.masterOpenReasons("project", projectId);
      if (reasons.length > 0) throw inactivationRefusal("project", project.name, reasons);
    }
    const reason = options.reason?.trim() === "" ? undefined : options.reason?.trim();
    this.db.transaction(() => {
      this.db.prepare("UPDATE projects SET status = ?, active = ? WHERE id = ?").run(status, active ? 1 : 0, projectId);
      this.insertAuditEvent({
        action: "project.status_changed", entityId: projectId, entityType: "project", companyId: project.companyId,
        occurredAt: new Date().toISOString(), ...(reason === undefined ? {} : { reason }),
        beforeValues: { status: project.status, active: project.active },
        afterValues: { status, active },
      });
    })();
  }

  public getCustomer(customerId: string): CustomerRecord {
    const row = this.db.prepare(`${CUSTOMER_SELECT} WHERE id = ?`).get(customerId) as CustomerRow | undefined;
    if (row === undefined) throw new RepositoryValidationError(`Customer ${customerId} was not found.`);
    return mapCustomerRow(row);
  }

  public getSupplier(supplierId: string): SupplierRecord {
    const found = this.listSuppliers().find((supplier) => supplier.id === supplierId);
    if (found === undefined) throw new RepositoryValidationError(`Supplier ${supplierId} was not found.`);
    return found;
  }

  /** An item the way a person names it in a refusal: its quoted name, or the id when it has none. */
  private itemLabel(itemId: string | undefined): string {
    if (itemId === undefined) return "this item";
    const row = this.db.prepare("SELECT name FROM items WHERE id = ?").get(itemId) as { name: string } | undefined;
    return row === undefined ? `item ${itemId}` : `"${row.name}"`;
  }

  public getItem(itemId: string): ItemRecord {
    const found = this.listItems().find((item) => item.id === itemId);
    if (found === undefined) throw new RepositoryValidationError(`Item ${itemId} was not found.`);
    return found;
  }

  /**
   * N5 / P8-Q2. Edit a project's name, dates, customer, status or notes. A COMPLETED or CANCELED project may
   * change only its status and notes: any other change is refused until it is reopened (a patch that reopens it
   * and edits it at once is fine). Also refused: a new customer that is inactive or from another company, and an
   * end before the start. A null date clears it. Status changes follow `setProjectStatus`.
   */
  public updateProject(
    projectId: string,
    patch: {
      readonly name?: string; readonly customerId?: string; readonly startsAt?: string | null; readonly endsAt?: string | null;
      readonly status?: ProjectStatus; readonly notes?: string | null;
    },
  ): void {
    const project = this.getProject(projectId);
    if (patch.status !== undefined && !(PROJECT_STATUSES as readonly string[]).includes(patch.status)) {
      throw new RepositoryValidationError("Status must be NOT_STARTED, IN_PROGRESS, COMPLETED or CANCELED.");
    }
    const reopens = patch.status === "NOT_STARTED" || patch.status === "IN_PROGRESS";
    const editsFields = patch.name !== undefined || patch.customerId !== undefined || patch.startsAt !== undefined || patch.endsAt !== undefined;
    if (!project.active && !reopens && editsFields) throw new RepositoryValidationError("Reopen the project to change it.");
    if (patch.name !== undefined && patch.name.trim() === "") throw new RepositoryValidationError("Project name cannot be empty.");
    const startsAt = patch.startsAt === undefined ? project.startsAt : patch.startsAt;
    const endsAt = patch.endsAt === undefined ? project.endsAt : patch.endsAt;
    if (startsAt !== null && endsAt !== null && endsAt < startsAt) {
      throw new RepositoryValidationError("A project cannot end before it starts.");
    }
    if (patch.customerId !== undefined && patch.customerId !== project.customerId) {
      const customer = this.db.prepare("SELECT company_id FROM customers WHERE id = ?").get(patch.customerId) as { company_id: string } | undefined;
      if (customer === undefined) throw new RepositoryValidationError(`Customer ${patch.customerId} was not found.`);
      if (customer.company_id !== project.companyId) throw new RepositoryValidationError("Project's customer must belong to the project's company.");
      this.assertMasterActive("customer", patch.customerId, "be the customer of a project");
    }
    const notes = patch.notes === undefined ? undefined : (patch.notes === null || patch.notes.trim() === "" ? null : patch.notes.trim());
    const columns: Array<[string, string | null | undefined]> = [
      ["name", patch.name], ["customer_id", patch.customerId], ["starts_at", patch.startsAt], ["ends_at", patch.endsAt], ["notes", notes],
    ];
    const changed = columns.filter(([, value]) => value !== undefined);
    this.db.transaction(() => {
      // Reopen first so the edit below sees an open project; close last so the edit lands before the freeze.
      if (patch.status !== undefined && reopens) this.setProjectStatus(projectId, patch.status);
      if (changed.length > 0) {
        this.db.prepare(`UPDATE projects SET ${changed.map(([column]) => `${column} = ?`).join(", ")} WHERE id = ?`)
          .run(...changed.map(([, value]) => value as string | null), projectId);
        this.insertAuditEvent({
          action: "project.updated", entityId: projectId, entityType: "project", companyId: project.companyId, occurredAt: new Date().toISOString(),
          beforeValues: { name: project.name, customerId: project.customerId, startsAt: project.startsAt, endsAt: project.endsAt, notes: project.notes },
          afterValues: { name: patch.name ?? project.name, customerId: patch.customerId ?? project.customerId, startsAt, endsAt, notes: notes === undefined ? project.notes : notes },
        });
      }
      if (patch.status !== undefined && !reopens) this.setProjectStatus(projectId, patch.status);
    })();
  }

  /**
   * N5. Every customer payment (or supplier payment) of a company, newest first, cancelled ones included and
   * flagged. Read-only. Money is integer paise.
   * RC-11: also lists money received against an opening customer balance (and, for suppliers, paid against
   * an opening supplier balance), tagged `source: "OPENING_BALANCE"`; these cannot be cancelled. An unknown
   * company is an error, not an empty list.
   */
  public listAllPayments(companyId: string, kind: "customer" | "supplier" = "customer"): ReadonlyArray<PaymentListRow> {
    this.requireCompany(companyId);
    type Row = { id: string; document_id: string; number: string; party_id: string | null; party_name: string | null; amount_paise: number; money_account: string; paid_at: string; cancelled_at: string | null; cancellation_reason: string | null };
    const toRow = (source: PaymentListRow["source"]) => (r: Row): PaymentListRow => ({
      id: r.id, kind, source, documentId: r.document_id, documentNumber: r.number, partyId: r.party_id, partyName: r.party_name,
      amountPaise: r.amount_paise, moneyAccount: r.money_account, paidAt: r.paid_at, cancelled: r.cancelled_at !== null,
      cancelledAt: r.cancelled_at, cancellationReason: r.cancellation_reason,
    });
    const documents = kind === "customer"
      ? this.db.prepare(
        `SELECT p.id, p.invoice_id AS document_id, i.number, c.id AS party_id, c.name AS party_name, p.amount_paise, p.money_account, p.paid_at, p.cancelled_at, p.cancellation_reason
           FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN businesses b ON b.id = i.business_id JOIN customers c ON c.id = i.customer_id
          WHERE b.company_id = ? ORDER BY p.paid_at DESC, p.rowid DESC`,
      ).all(companyId) as Row[]
      : this.db.prepare(
        `SELECT sp.id, COALESCE(sp.bill_id, sp.expense_id) AS document_id, COALESCE(pb.number, e.number) AS number, s.id AS party_id, s.name AS party_name,
                sp.amount_paise, sp.money_account, sp.paid_at, sp.cancelled_at, sp.cancellation_reason
           FROM supplier_payments sp
           LEFT JOIN purchase_bills pb ON pb.id = sp.bill_id
           LEFT JOIN expenses e ON e.id = sp.expense_id
           JOIN businesses b ON b.id = COALESCE(pb.business_id, e.business_id)
           LEFT JOIN suppliers s ON s.id = sp.supplier_id
          WHERE b.company_id = ? ORDER BY sp.paid_at DESC, sp.rowid DESC`,
      ).all(companyId) as Row[];
    const openings = kind === "customer"
      ? this.db.prepare(
        `SELECT r.id, r.opening_customer_balance_id AS document_id, 'Opening balance' AS number, c.id AS party_id, c.name AS party_name,
                r.amount_paise, r.money_account, r.received_on AS paid_at, NULL AS cancelled_at, NULL AS cancellation_reason
           FROM opening_balance_receipts r JOIN opening_customer_balances ob ON ob.id = r.opening_customer_balance_id
           JOIN businesses b ON b.id = ob.business_id JOIN customers c ON c.id = ob.customer_id
          WHERE b.company_id = ? ORDER BY r.received_on DESC, r.rowid DESC`,
      ).all(companyId) as Row[]
      : this.db.prepare(
        `SELECT st.id, st.opening_supplier_balance_id AS document_id, 'Opening balance' AS number, s.id AS party_id, s.name AS party_name,
                st.amount_paise, st.money_account, st.paid_on AS paid_at, NULL AS cancelled_at, NULL AS cancellation_reason
           FROM opening_balance_settlements st JOIN opening_supplier_balances ob ON ob.id = st.opening_supplier_balance_id
           JOIN businesses b ON b.id = ob.business_id JOIN suppliers s ON s.id = ob.supplier_id
          WHERE b.company_id = ? ORDER BY st.paid_on DESC, st.rowid DESC`,
      ).all(companyId) as Row[];
    // Newest first across both sources; Array.prototype.sort is stable, so each source keeps its own order on a tie.
    return [...documents.map(toRow("DOCUMENT")), ...openings.map(toRow("OPENING_BALANCE"))]
      .sort((a, b) => (a.paidAt.slice(0, 10) < b.paidAt.slice(0, 10) ? 1 : a.paidAt.slice(0, 10) > b.paidAt.slice(0, 10) ? -1 : 0));
  }

  /**
   * P8-Q3. One income / costs / profit / margin row per project of a company (every status), or just the one
   * asked. Each row IS `getProfitAndLoss({ projectId, basis })`, so the list can never disagree with the report.
   * Margin = profit / income in whole basis points (rounded); null when income is 0.
   */
  public getProjectSummaries(companyId: string, basis: AccountingBasis, projectId?: string): ReadonlyArray<ProjectSummaryRow> {
    this.requireCompany(companyId);
    let projects = this.listProjects(companyId);
    if (projectId !== undefined) {
      const one = projects.find((p) => p.id === projectId);
      if (one === undefined) throw new RepositoryValidationError(`Project ${projectId} was not found.`);
      projects = [one];
    }
    return projects.map((project) => {
      const report = this.getProfitAndLoss({ projectId: project.id, basis });
      const incomePaise = report.totalIncomePaise;
      const profitPaise = report.netProfitPaise;
      return {
        projectId: project.id,
        incomePaise,
        costsPaise: report.totalExpensesPaise,
        profitPaise,
        marginBasisPoints: incomePaise === 0 ? null : Math.round((profitPaise * 10000) / incomePaise),
      };
    });
  }

  public getProject(projectId: string): ProjectRecord {
    const found = this.listProjects().find((project) => project.id === projectId);
    if (found === undefined) throw new RepositoryValidationError(`Project ${projectId} was not found.`);
    return found;
  }

  public createCompany(input: CompanyInput): string {
    const id = input.id ?? randomUUID();
    this.db
      .prepare(
        "INSERT INTO companies (id, name, accounting_basis, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(id, input.name, input.accountingBasis ?? "ACCRUAL", new Date().toISOString());
    return id;
  }

  public createBusiness(input: BusinessInput): string {
    this.requireCompany(input.companyId);
    const id = input.id ?? randomUUID();
    this.db
      .prepare(
        "INSERT INTO businesses (id, company_id, name, created_at) VALUES (?, ?, ?, ?)",
      )
      .run(id, input.companyId, input.name, new Date().toISOString());
    return id;
  }

  public createCustomer(input: CustomerInput): string {
    this.requireCompany(input.companyId);
    this.validateClassification(input.classification);
    this.validateNumberingCategory(input.numberingCategory);
    const id = input.id ?? randomUUID();
    this.db.transaction(() => {
      const customerNumber = input.numberingCategory === undefined
        ? null
        : this.allocateCustomerNumber(input.companyId, input.numberingCategory);
      this.db
        .prepare(
          `INSERT INTO customers (id, company_id, name, email, phone, created_at, customer_number, classification, gstin,
             website, phone2, billing_address, shipping_address, internal_notes, numbering_category)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.companyId,
          input.name,
          input.email ?? null,
          input.phone ?? null,
          new Date().toISOString(),
          customerNumber,
          input.classification ?? null,
          input.gstin ?? null,
          input.website ?? null,
          input.phone2 ?? null,
          input.billingAddress ?? null,
          input.shippingAddress ?? null,
          input.internalNotes ?? null,
          input.numberingCategory ?? null,
        );
      this.insertAuditEvent({ action: "customer.created", entityId: id, occurredAt: new Date().toISOString() });
    })();
    return id;
  }

  /** Atomically takes the next sequence for (company, category). Must run inside a transaction. */
  private allocateCustomerNumber(companyId: string, category: string): string {
    this.db
      .prepare("INSERT INTO customer_number_counters (company_id, category, next_seq) VALUES (?, ?, 1) ON CONFLICT(company_id, category) DO NOTHING")
      .run(companyId, category);
    const row = this.db
      .prepare("SELECT next_seq FROM customer_number_counters WHERE company_id = ? AND category = ?")
      .get(companyId, category) as { next_seq: number };
    this.db
      .prepare("UPDATE customer_number_counters SET next_seq = next_seq + 1 WHERE company_id = ? AND category = ?")
      .run(companyId, category);
    return `${category}${String(row.next_seq).padStart(4, "0")}`;
  }

  private validateClassification(value: string | null | undefined): void {
    if (value === undefined || value === null) return;
    if (!(CUSTOMER_CLASSIFICATIONS as readonly string[]).includes(value)) {
      throw new RepositoryValidationError(`Classification must be one of: ${CUSTOMER_CLASSIFICATIONS.join(", ")}.`);
    }
  }

  private validateNumberingCategory(value: string | undefined): void {
    if (value === undefined) return;
    if (!(CUSTOMER_NUMBERING_CATEGORIES as readonly string[]).includes(value)) {
      throw new RepositoryValidationError(`Numbering category must be one of: ${CUSTOMER_NUMBERING_CATEGORIES.join(", ")}.`);
    }
  }

  private validateOptionalPaise(label: string, value: number | null | undefined): void {
    if (value === undefined || value === null) return;
    if (!Number.isInteger(value) || value < 0) {
      throw new RepositoryValidationError(`${label} must be a non-negative whole number of paise.`);
    }
  }

  private validateDefaultTaxRate(value: number | null | undefined): void {
    if (value === undefined || value === null) return;
    if (!Number.isInteger(value) || value < 0 || value > 10000) {
      throw new RepositoryValidationError("Tax rate must be a whole number between 0% and 100%.");
    }
  }

  private validateReorderThreshold(value: number | null | undefined): void {
    if (value === undefined || value === null) return;
    if (!Number.isInteger(value) || value < 0) {
      throw new RepositoryValidationError("Reorder threshold must be a non-negative whole number.");
    }
  }

  public updateCustomer(customerId: string, patch: CustomerPatch): void {
    this.requireCustomer(customerId);
    this.assertMasterActive("customer", customerId, "edit it");
    this.validateClassification(patch.classification);
    if (patch.name !== undefined && patch.name.trim() === "") {
      throw new RepositoryValidationError("Customer name cannot be empty.");
    }
    const columns: Array<[string, string | null | undefined]> = [
      ["name", patch.name], ["email", patch.email], ["phone", patch.phone],
      ["classification", patch.classification], ["gstin", patch.gstin], ["website", patch.website],
      ["phone2", patch.phone2], ["billing_address", patch.billingAddress],
      ["shipping_address", patch.shippingAddress], ["internal_notes", patch.internalNotes],
    ];
    const changed = columns.filter(([, value]) => value !== undefined);
    if (changed.length === 0) return;
    this.db.transaction(() => {
      this.db
        .prepare(`UPDATE customers SET ${changed.map(([column]) => `${column} = ?`).join(", ")} WHERE id = ?`)
        .run(...changed.map(([, value]) => value as string | null), customerId);
      this.insertAuditEvent({ action: "customer.updated", entityId: customerId, occurredAt: new Date().toISOString() });
    })();
  }

  /** Non-blocking duplicate signal (warn-and-allow): createCustomer never refuses on a match. */
  public findDuplicateCustomers(query: DuplicateCustomerQuery): readonly CustomerRecord[] {
    const conditions: string[] = [];
    const params: string[] = [];
    if (query.name !== undefined && query.name.trim() !== "") {
      conditions.push("LOWER(TRIM(name)) = ?");
      params.push(query.name.trim().toLowerCase());
    }
    if (query.phone !== undefined && query.phone.trim() !== "") {
      conditions.push("(TRIM(phone) = ? OR TRIM(phone2) = ?)");
      params.push(query.phone.trim(), query.phone.trim());
    }
    if (query.email !== undefined && query.email.trim() !== "") {
      conditions.push("LOWER(TRIM(email)) = ?");
      params.push(query.email.trim().toLowerCase());
    }
    if (query.gstin !== undefined && query.gstin.trim() !== "") {
      conditions.push("UPPER(TRIM(gstin)) = ?");
      params.push(query.gstin.trim().toUpperCase());
    }
    if (conditions.length === 0) return [];
    const rows = this.db
      .prepare(`${CUSTOMER_SELECT} WHERE company_id = ? AND (${conditions.join(" OR ")}) ORDER BY name, rowid`)
      .all(query.companyId, ...params) as CustomerRow[];
    return rows.map(mapCustomerRow);
  }

  public setCustomerActive(customerId: string, active: boolean, options: { readonly reason?: string | undefined } = {}): void {
    this.setMasterActive("customer", customerId, active, options);
  }

  public deleteCustomer(customerId: string): void {
    this.requireCustomer(customerId);
    const linked = this.db
      .prepare(
        `SELECT
           (SELECT COUNT(*) FROM invoices WHERE customer_id = @id)
         + (SELECT COUNT(*) FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id WHERE i.customer_id = @id)
         + (SELECT COUNT(*) FROM payments p JOIN invoices i ON i.id = p.invoice_id WHERE i.customer_id = @id)
         + (SELECT COUNT(*) FROM recurring_invoice_templates WHERE customer_id = @id)
         + (SELECT COUNT(*) FROM projects WHERE customer_id = @id) AS total`,
      )
      .get({ id: customerId }) as { total: number };
    if (linked.total > 0) {
      throw new RepositoryValidationError(
        "This customer has linked invoices, credit notes, payments, recurring templates or projects and cannot be deleted. Mark the customer inactive instead.",
      );
    }
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM customers WHERE id = ?").run(customerId);
      this.insertAuditEvent({ action: "customer.deleted", entityId: customerId, occurredAt: new Date().toISOString() });
    })();
  }

  private requireCustomer(customerId: string): void {
    if (this.db.prepare("SELECT 1 FROM customers WHERE id = ?").get(customerId) === undefined) {
      throw new RepositoryValidationError(`Customer ${customerId} was not found.`);
    }
  }

  private requireItem(itemId: string): void {
    if (this.db.prepare("SELECT 1 FROM items WHERE id = ?").get(itemId) === undefined) {
      throw new RepositoryValidationError(`Item ${itemId} was not found.`);
    }
  }

  public createItem(input: ItemInput): string {
    this.requireCompany(input.companyId);
    this.validateOptionalPaise("Selling price", input.sellingPricePaise);
    this.validateOptionalPaise("Cost price", input.costPricePaise);
    this.validateOptionalPaise("MRP", input.mrpPaise);
    this.validateReorderThreshold(input.reorderThreshold);
    this.validateDefaultTaxRate(input.defaultTaxRateBasisPoints);
    assertIssueFrequency(input.issueFrequency);
    const barcode = input.barcode === undefined || input.barcode === null ? null : normaliseBarcode(input.barcode);
    const id = input.id ?? randomUUID();
    this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO items (id, company_id, name, unit, track_stock, created_at, description, selling_price_paise,
             cost_price_paise, mrp_paise, reorder_threshold, default_tax_rate_basis_points, barcode, issue_frequency)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id,
          input.companyId,
          input.name,
          input.unit,
          input.trackStock === true ? 1 : 0,
          new Date().toISOString(),
          input.description ?? null,
          input.sellingPricePaise ?? null,
          input.costPricePaise ?? null,
          input.mrpPaise ?? null,
          input.reorderThreshold ?? null,
          input.defaultTaxRateBasisPoints ?? null,
          barcode,
          input.issueFrequency ?? null,
        );
      this.insertAuditEvent({ action: "item.created", entityId: id, occurredAt: new Date().toISOString() });
    })();
    return id;
  }

  public updateItem(itemId: string, patch: ItemPatch): void {
    this.requireItem(itemId);
    this.assertMasterActive("item", itemId, "edit it");
    this.validateOptionalPaise("Selling price", patch.sellingPricePaise);
    this.validateOptionalPaise("Cost price", patch.costPricePaise);
    this.validateOptionalPaise("MRP", patch.mrpPaise);
    this.validateReorderThreshold(patch.reorderThreshold);
    this.validateDefaultTaxRate(patch.defaultTaxRateBasisPoints);
    assertIssueFrequency(patch.issueFrequency);
    if (patch.name !== undefined && patch.name.trim() === "") throw new RepositoryValidationError("Item name cannot be empty.");
    if (patch.unit !== undefined && patch.unit.trim() === "") throw new RepositoryValidationError("Item unit cannot be empty.");
    const barcode = patch.barcode === undefined || patch.barcode === null ? patch.barcode : normaliseBarcode(patch.barcode);
    const columns: Array<[string, string | number | null | undefined]> = [
      ["name", patch.name], ["unit", patch.unit], ["description", patch.description],
      ["selling_price_paise", patch.sellingPricePaise], ["cost_price_paise", patch.costPricePaise],
      ["mrp_paise", patch.mrpPaise], ["reorder_threshold", patch.reorderThreshold],
      ["default_tax_rate_basis_points", patch.defaultTaxRateBasisPoints], ["barcode", barcode],
      ["issue_frequency", patch.issueFrequency],
    ];
    const changed = columns.filter(([, value]) => value !== undefined);
    if (changed.length === 0) return;
    this.db.transaction(() => {
      this.db
        .prepare(`UPDATE items SET ${changed.map(([column]) => `${column} = ?`).join(", ")} WHERE id = ?`)
        .run(...changed.map(([, value]) => value as string | number | null), itemId);
      this.insertAuditEvent({ action: "item.updated", entityId: itemId, occurredAt: new Date().toISOString() });
    })();
  }

  public setItemActive(itemId: string, active: boolean, options: { readonly reason?: string | undefined } = {}): void {
    this.setMasterActive("item", itemId, active, options);
  }

  /**
   * Quantity on hand and FIFO stock value per stock-tracked item, from the FIFO stock sub-ledger
   * (remaining lot qty x lot unit cost). Read-only: posts no journal. This may differ from the GL
   * INVENTORY balance until purchasing/opening-balance GL posting is designed (out of scope here).
   */
  public getInventoryValuation(): readonly InventoryValuationRow[] {
    const items = this.db
      .prepare("SELECT id, name, unit FROM items WHERE track_stock = 1 ORDER BY name, rowid")
      .all() as Array<{ id: string; name: string; unit: string }>;
    return items.map((item) => {
      const layers = this.getStockLayers(item.id);
      return {
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        quantity: layers.reduce((total, layer) => total + layer.quantity, 0),
        valuePaise: layers.reduce((total, layer) => total + layer.quantity * layer.unitCostPaise, 0),
      };
    });
  }

  /**
   * Session 12. How long the stock on the shelf has been sitting there, in the SAME age bands the
   * customer and supplier ageing reports use. It is the same FIFO replay `getInventoryValuation`
   * runs, only grouped by age, so the buckets sum to the valuation by construction.
   */
  public getStockAgeing(filter: StockReportFilter = {}): StockAgeingReport {
    return stockAgeing(this.db, { ...filter, asAtDate: filter.asAtDate ?? this.today() });
  }

  /**
   * Session 12. The valuation summary opened up: one row per surviving FIFO lot, with the date it
   * came in and how firm that date is. `getInventoryValuation` is this grouped by item.
   */
  public getInventoryValuationDetail(filter: StockReportFilter = {}): InventoryValuationDetailReport {
    return inventoryValuationDetail(this.db, { ...filter, asAtDate: filter.asAtDate ?? this.today() });
  }

  /** Session 12, report 1. One customer's account with a running balance. See reports-customers.ts. */
  public getCustomerStatement(filter: CustomerStatementFilter): CustomerStatement {
    return buildCustomerStatement(this.db, filter);
  }

  /** Session 12, report 2. Every customer's unpaid documents; its total equals `getReceivables`. */
  public getCustomerBalanceDetail(filter: CustomerBalanceFilter = {}): CustomerBalanceDetail {
    return buildCustomerBalanceDetail(this.db, filter);
  }

  /** Session 12, report 3. The overdue subset of Customer Balance Detail, with contact details. */
  public getCollections(filter: CustomerBalanceFilter = {}): CollectionsReport {
    return buildCollectionsReport(this.db, { ...filter, asAtDate: filter.asAtDate ?? this.today() });
  }

  /** Session 12, report 6. Revenue less cost of goods, per item. See reports-profitability.ts. */
  public getItemProfitability(filter: ItemProfitabilityFilter = {}): ItemProfitabilityReport {
    return itemProfitability(this.db, filter);
  }

  /** Stock-tracked items at or below their reorder threshold. Items with no threshold are skipped. */
  public getLowStockItems(): readonly LowStockRow[] {
    const items = this.db
      .prepare(
        `SELECT i.id, i.name, i.unit, i.reorder_threshold,
                COALESCE((SELECT SUM(quantity_delta) FROM stock_movements WHERE item_id = i.id), 0) AS quantity
         FROM items i
         WHERE i.track_stock = 1 AND i.reorder_threshold IS NOT NULL
         ORDER BY i.name, i.rowid`,
      )
      .all() as Array<{ id: string; name: string; unit: string; reorder_threshold: number; quantity: number }>;
    return items
      .filter((item) => item.quantity <= item.reorder_threshold)
      .map((item) => ({
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        quantity: item.quantity,
        reorderThreshold: item.reorder_threshold,
      }));
  }

  /**
   * Quantity and line amount per item, gross and net of returns. See `salesByItem` for what the
   * figures mean and why this one report reads document lines rather than the journal.
   */
  public getSalesByItem(filter: CreditNoteReportFilter = {}): readonly SalesByItemRow[] {
    return salesByItem(this.db, filter);
  }

  public createProject(input: ProjectInput): string {
    this.requireCompany(input.companyId);
    const customer = this.db
      .prepare("SELECT company_id FROM customers WHERE id = ?")
      .get(input.customerId) as { company_id: string } | undefined;
    if (customer === undefined) {
      throw new RepositoryValidationError(`Customer ${input.customerId} was not found.`);
    }

    if (customer.company_id !== input.companyId) {
      throw new RepositoryValidationError("Project's customer must belong to the project company.");
    }
    this.assertMasterActive("customer", input.customerId, "create a project for it");
    const id = input.id ?? randomUUID();
    const status = input.status ?? "IN_PROGRESS";
    if (!(PROJECT_STATUSES as readonly string[]).includes(status)) {
      throw new RepositoryValidationError("Status must be NOT_STARTED, IN_PROGRESS, COMPLETED or CANCELED.");
    }
    const notes = input.notes === undefined || input.notes === null || input.notes.trim() === "" ? null : input.notes.trim();
    this.db.prepare(
      "INSERT INTO projects (id, company_id, customer_id, name, starts_at, ends_at, created_at, status, active, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(id, input.companyId, input.customerId, input.name, input.startsAt ?? null, input.endsAt ?? null, new Date().toISOString(),
      status, status === "NOT_STARTED" || status === "IN_PROGRESS" ? 1 : 0, notes);
    return id;
  }

  public listProjects(companyId?: string, options: { activeOnly?: boolean } = {}): readonly ProjectRecord[] {
    const conditions: string[] = [];
    const params: string[] = [];
    if (companyId !== undefined) { conditions.push("company_id = ?"); params.push(companyId); }
    if (options.activeOnly === true) conditions.push("active = 1");
    const rows = this.db.prepare(
      `SELECT id, company_id, customer_id, name, starts_at, ends_at, active, status, notes FROM projects${conditions.length === 0 ? "" : ` WHERE ${conditions.join(" AND ")}`} ORDER BY name, id`,
    ).all(...params) as Array<{
      id: string; company_id: string; customer_id: string; name: string; starts_at: string | null; ends_at: string | null; active: number; status: ProjectStatus; notes: string | null;
    }>;
    return rows.map((row) => ({
      id: row.id, companyId: row.company_id, customerId: row.customer_id,
      name: row.name, startsAt: row.starts_at, endsAt: row.ends_at, active: row.active === 1,
      status: row.status, notes: row.notes,
    }));
  }

  /**
   * Stock entered by hand (R4c). OPENING and ADJUSTMENT movements now post a journal entry, which
   * retires the standing carry-over that hand-entered stock changed inventory with NO GL effect.
   *
   * S5-3 (owner ruling): opening stock is EQUITY (`Dr INVENTORY / Cr OPENING_BALANCE_EQUITY`),
   * because it was bought before the books began; a mid-year ADJUSTMENT is a CURRENT-YEAR event
   * (`Dr INVENTORY / Cr STOCK_ADJUSTMENT`, the expense account seeded at v13), so a recount
   * reaches this year's P&L instead of sitting in equity for ever.
   *
   * A bare `PURCHASE` through this door still posts NOTHING, deliberately and unchanged: real
   * purchases carry their GL on the BILL (`finalizePurchaseBill`), so posting here as well would
   * double-count the inventory. A source-less PURCHASE movement is therefore the one remaining
   * way inventory can move without a journal entry; `planStockJournalBackfill` counts those rows
   * separately so nobody is told the ledger ties when it does not.
   *
   * DATE. `occurredOn` dates the JOURNAL ENTRY only. `stock_movements.occurred_at` stays the real
   * insertion instant, because FIFO consumes layers `ORDER BY occurred_at` (`getStockLayers`): a
   * back-dated layer would jump ahead of layers already consumed and silently re-measure COGS
   * that is already posted. So the ledger can be dated truthfully while the stock layers stay
   * strictly append-only. The financial-year lock applies through the door, on `occurredOn`.
   */
  public addStockMovement(input: {
    itemId: string;
    movementType: StockMovementType;
    quantity: number;
    unitCostPaise: number;
    /** Reporting tag only; OPENING and ADJUSTMENT movements only. Never affects FIFO or quantity. */
    projectId?: string;
    /**
     * Which business's ledger this posts to. Items belong to a COMPANY, not a business, so this
     * cannot be derived from the item alone. Omitted, it is resolved by
     * `resolveStockMovementBusiness` — which only succeeds when the company has exactly one.
     */
    businessId?: string;
    /** The date the journal entry carries (YYYY-MM-DD, IST). Defaults to today. */
    occurredOn?: string;
    /** Q12: confirm a movement dated in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
  }): StockMovement {
    if (input.movementType === "PURCHASE") {
      throw new RepositoryValidationError("Stock comes in through a purchase bill, opening stock, or a stock adjustment.");
    }
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new RepositoryValidationError("Stock quantity must be a positive whole number.");
    }
    if (!Number.isInteger(input.unitCostPaise) || input.unitCostPaise < 0) {
      throw new RepositoryValidationError("Stock cost must be a non-negative whole number of paise.");
    }
    const item = this.db.prepare("SELECT track_stock, company_id FROM items WHERE id = ?").get(input.itemId) as
      | { track_stock: number; company_id: string }
      | undefined;
    if (item === undefined) {
      throw new RepositoryValidationError(`Item ${input.itemId} was not found.`);
    }
    if (item.track_stock !== 1) {
      throw new RepositoryValidationError("Stock movements require an item with stock tracking enabled.");
    }
    // FIX-4 RB-3: no stock movement for an inactive item or project.
    this.assertDocumentMastersActive({ projectId: input.projectId, lines: [{ itemId: input.itemId }] }, "record a stock movement");
    if (input.occurredOn !== undefined) this.assertIsoDate("The stock movement date", input.occurredOn);
    if (input.projectId !== undefined) this.assertProjectExists(input.projectId);

    const valuePaise = input.quantity * input.unitCostPaise;
    const offsetAccount = STOCK_MOVEMENT_OFFSET_ACCOUNT[input.movementType];
    // Nothing to post for a bare PURCHASE (the bill posts it) or for a zero-value movement: the
    // door rightly refuses a line with neither a debit nor a credit above zero.
    const posts = offsetAccount !== undefined && valuePaise > 0;
    const businessId = posts
      ? this.resolveStockMovementBusiness(item.company_id, input.businessId, input.movementType)
      : undefined;
    const entryDate = input.occurredOn ?? this.today();
    if (businessId === undefined) this.assertStockDateOpen(item.company_id, input.businessId, entryDate);
    else this.assertPostable(businessId, entryDate, input.confirmBackdatedMonth, "stock movement", "record");
    const movementId = randomUUID();
    const journalEntryId = `je-stock-movement-${movementId}`;
    const movement: StockMovement = {
      id: movementId,
      itemId: input.itemId,
      sourceId: null,
      movementType: input.movementType,
      quantityDelta: input.quantity,
      unitCostPaise: input.unitCostPaise,
      occurredAt: new Date().toISOString(),
      ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
      ...(posts ? { journalEntryId } : {}),
    };
    // One transaction: either the movement AND its journal entry land, or neither does. A door
    // refusal (a locked year, a deactivated account) must leave no stock row behind.
    return this.db.transaction(() => {
      this.db.prepare(
        "INSERT INTO stock_movements (id, item_id, source_id, movement_type, quantity_delta, unit_cost_paise, occurred_at, project_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(movement.id, movement.itemId, null, movement.movementType, movement.quantityDelta, movement.unitCostPaise, movement.occurredAt, input.projectId ?? null);
      if (posts && offsetAccount !== undefined && businessId !== undefined) {
        this.insertJournalEntry(
          {
            id: journalEntryId,
            sourceId: movement.id,
            sourceType: "STOCK_MOVEMENT",
            description: `${input.movementType === "OPENING" ? "Opening stock" : "Stock adjustment"} as at ${entryDate}`,
            isReversal: false,
            lines: [
              { account: "INVENTORY", debitPaise: valuePaise, creditPaise: 0 },
              { account: offsetAccount, debitPaise: 0, creditPaise: valuePaise },
            ],
          },
          { businessId, entryDate, ...projectDim(input.projectId) },
        );
      }
      this.insertAuditEvent({ action: "stock.movement_added", entityId: movement.itemId, occurredAt: movement.occurredAt });
      return movement;
    })();
  }

  /**
   * Ruling S10-4. Takes stock OUT by hand: shrinkage, breakage, a recount that found less.
   *
   * It consumes the FIFO queue exactly as a sale does - oldest layer first, one `ADJUSTMENT_OUT`
   * row per layer eaten, each at THAT layer's own unit cost, negative delta - and posts ONE entry,
   * `Dr STOCK_ADJUSTMENT / Cr INVENTORY`, for the summed layer cost. Every row carries the same
   * `source_id`, the write-down id minted here, so the whole write-down can be reversed as a unit.
   *
   * It refuses more than the layers hold (the item would go negative), zero, a negative or
   * fractional quantity, and an item that does not track stock. Like every other posting it goes
   * through the one door, so a locked financial year refuses it and rolls the rows back too.
   *
   * DATE. `occurredOn` dates the ENTRY only (default: today, IST). The rows keep `occurred_at` =
   * the insertion instant, because FIFO order is `occurred_at, rowid` and the ledger is dated
   * truthfully while the layers stay append-only - the same rule as `addStockMovement`.
   */
  public writeDownStock(input: {
    itemId: string;
    quantity: number;
    occurredOn?: string;
    reason?: string;
    businessId?: string;
    projectId?: string;
    /** Q12: confirm a write-down dated in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
  }): StockWriteDownResult {
    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      throw new RepositoryValidationError("A write-down quantity must be a positive whole number.");
    }
    const item = this.db.prepare("SELECT name, track_stock, company_id FROM items WHERE id = ?").get(input.itemId) as
      | { name: string; track_stock: number; company_id: string }
      | undefined;
    if (item === undefined) throw new RepositoryValidationError(`Item ${input.itemId} was not found.`);
    if (item.track_stock !== 1) {
      throw new RepositoryValidationError("Stock can only be written down for an item with stock tracking enabled.");
    }
    // FIX-4 RB-3: no write-down for an inactive item or project.
    this.assertDocumentMastersActive({ projectId: input.projectId, lines: [{ itemId: input.itemId }] }, "write down its stock");
    if (input.occurredOn !== undefined) this.assertIsoDate("The write-down date", input.occurredOn);
    if (input.projectId !== undefined) this.assertProjectExists(input.projectId);
    const reason = input.reason?.trim() === "" ? undefined : input.reason?.trim();

    const layers = this.getStockLayers(input.itemId);
    const onHand = layers.reduce((total, layer) => total + layer.quantity, 0);
    if (input.quantity > onHand) {
      throw new RepositoryValidationError(
        `Only ${onHand} of ${item.name} ${onHand === 1 ? "is" : "are"} on hand, so ${input.quantity} cannot be written down.`,
      );
    }
    // The plan: which layers are eaten, and at what cost. Nothing is written until it is complete.
    const eaten: Array<{ quantity: number; unitCostPaise: number }> = [];
    let remaining = input.quantity;
    for (const layer of layers) {
      if (remaining === 0) break;
      const quantity = Math.min(remaining, layer.quantity);
      eaten.push({ quantity, unitCostPaise: layer.unitCostPaise });
      remaining -= quantity;
    }
    const valuePaise = eaten.reduce((total, part) => total + part.quantity * part.unitCostPaise, 0);
    const businessId = valuePaise > 0
      ? this.resolveStockMovementBusiness(item.company_id, input.businessId, "ADJUSTMENT")
      : undefined;
    const entryDate = input.occurredOn ?? this.today();
    if (businessId === undefined) this.assertStockDateOpen(item.company_id, input.businessId, entryDate);
    else this.assertPostable(businessId, entryDate, input.confirmBackdatedMonth, "stock write-down", "record");
    const writedownId = randomUUID();
    const journalEntryId = `je-stock-writedown-${writedownId}`;

    return this.db.transaction(() => {
      const movementIds: string[] = [];
      for (const part of eaten) {
        movementIds.push(this.insertStockMovement({
          itemId: input.itemId, sourceId: writedownId, movementType: "ADJUSTMENT_OUT",
          quantityDelta: -part.quantity, unitCostPaise: part.unitCostPaise, ...projectDim(input.projectId),
        }));
      }
      if (businessId !== undefined) {
        this.insertJournalEntry(
          {
            id: journalEntryId,
            sourceId: writedownId,
            sourceType: "STOCK_MOVEMENT",
            description: `Stock write-down of ${input.quantity} ${item.name} as at ${entryDate}${reason === undefined ? "" : `: ${reason}`}`,
            isReversal: false,
            lines: [
              { account: "STOCK_ADJUSTMENT", debitPaise: valuePaise, creditPaise: 0 },
              { account: "INVENTORY", debitPaise: 0, creditPaise: valuePaise },
            ],
          },
          { businessId, entryDate, ...projectDim(input.projectId) },
        );
      }
      this.insertAuditEvent({
        action: "stock.written_down", entityId: writedownId, occurredAt: new Date().toISOString(),
        ...(reason === undefined ? {} : { reason }),
      });
      return {
        writedownId,
        itemId: input.itemId,
        quantity: input.quantity,
        valuePaise,
        movementIds,
        ...(businessId === undefined ? {} : { journalEntryId }),
      };
    })();
  }

  /**
   * Ruling S10-4. Undoes a hand-entered stock movement without deleting anything: a reversing
   * movement is added beside it and the ledger gets the mirror entry, dated TODAY (S11-3 - the
   * period it happens in, never the original's date), so a locked year refuses it only when TODAY
   * is locked. A reversal is NOT a back-dated layer (S10-2).
   *
   * `id` is either a hand-entered `OPENING`/`ADJUSTMENT` movement, or a write-down (its id, or the
   * id of any one of its rows) - a write-down is always reversed whole.
   *
   *  - OPENING / ADJUSTMENT: that movement's OWN lot comes out (never the oldest), as one negative
   *    `ADJUSTMENT_REVERSAL` row whose `source_id` is the reversed movement's id. Refused if any of
   *    the lot has already gone out - the goods are gone, so the honest correction is a write-down.
   *  - Write-down: the goods go back as positive `ADJUSTMENT_REVERSAL` rows, one per row, each at
   *    that row's unit cost. They open new lots at the END of the queue: restoring stock never
   *    jumps ahead of lots already waiting.
   *
   * Refused: reversing twice, reversing a reversal, a sale or credit-note or bill-reversal
   * movement, a purchase that has a bill (the bill has its own cancel), and a bare source-less
   * purchase (it posted nothing, so reversing it would drive the stock further from the ledger).
   */
  public reverseStockMovement(id: string, options: { reason?: string } = {}): StockReversalResult {
    const reason = options.reason?.trim() === "" ? undefined : options.reason?.trim();
    const row = this.db.prepare(
      "SELECT id, item_id, source_id, movement_type, quantity_delta, unit_cost_paise, project_id FROM stock_movements WHERE id = ?",
    ).get(id) as
      | { id: string; item_id: string; source_id: string | null; movement_type: string; quantity_delta: number; unit_cost_paise: number; project_id: string | null }
      | undefined;

    let writedownId: string | undefined;
    if (row === undefined) {
      const isWritedown = this.db.prepare(
        "SELECT 1 FROM stock_movements WHERE source_id = ? AND movement_type = 'ADJUSTMENT_OUT' LIMIT 1",
      ).get(id) !== undefined;
      if (!isWritedown) throw new RepositoryValidationError(`Stock movement ${id} was not found.`);
      writedownId = id;
    } else {
      switch (row.movement_type) {
        case "ADJUSTMENT_REVERSAL":
          throw new RepositoryValidationError("That movement is itself a reversal. To take the stock out again, write it down.");
        case "SALE":
        case "SALE_REVERSAL":
          throw new RepositoryValidationError("That movement belongs to an invoice or credit note. Cancel the document instead.");
        case "PURCHASE_REVERSAL":
          throw new RepositoryValidationError("That movement belongs to a cancelled bill or a purchase return and cannot be reversed here.");
        case "PURCHASE":
          throw new RepositoryValidationError(
            row.source_id === null
              ? "This purchase was entered without a bill and posted nothing to the ledger, so reversing it would put the stock further out of step with the books. Write the stock down instead."
              : "This purchase belongs to a bill. Cancel the bill instead.",
          );
        case "ADJUSTMENT_OUT":
          if (row.source_id === null) throw new RepositoryValidationError("This write-down row has no write-down id and cannot be reversed.");
          writedownId = row.source_id;
          break;
        default:
          break;
      }
    }

    const reversalKey = writedownId ?? id;
    if (this.db.prepare("SELECT 1 FROM stock_movements WHERE movement_type = 'ADJUSTMENT_REVERSAL' AND source_id = ? LIMIT 1").get(reversalKey) !== undefined) {
      throw new RepositoryValidationError("That has already been reversed.");
    }

    if (writedownId !== undefined) return this.reverseWriteDown(writedownId, reason);
    if (row === undefined) throw new RepositoryValidationError(`Stock movement ${id} was not found.`);

    // OPENING or ADJUSTMENT: take that movement's own lot back out.
    const layer = this.getStockLayers(row.item_id).find((candidate) => candidate.movementId === row.id);
    if (layer === undefined || layer.quantity < row.quantity_delta) {
      const left = layer?.quantity ?? 0;
      throw new RepositoryValidationError(
        `${row.quantity_delta - left} of the ${row.quantity_delta} units from this entry have already gone out (sold or written down), so it cannot be reversed. Write down what is left instead.`,
      );
    }
    const valuePaise = row.quantity_delta * row.unit_cost_paise;
    const originalEntryId = `je-stock-movement-${row.id}`;
    const original = this.db.prepare("SELECT business_id, project_id FROM journal_entries WHERE id = ?").get(originalEntryId) as
      | { business_id: string; project_id: string | null }
      | undefined;
    if (valuePaise > 0 && original === undefined) {
      throw new RepositoryValidationError(
        "This entry has no ledger entry to reverse (it pre-dates stock posting). Run the stock journal backfill first, then reverse it.",
      );
    }
    const entryDate = this.today();
    const kind = row.movement_type === "OPENING" ? "opening stock" : "stock adjustment";
    return this.db.transaction(() => {
      const movementId = this.insertStockMovement({
        itemId: row.item_id, sourceId: row.id, movementType: "ADJUSTMENT_REVERSAL",
        quantityDelta: -row.quantity_delta, unitCostPaise: row.unit_cost_paise,
        ...projectDim(row.project_id ?? undefined),
      });
      let journalEntryId: string | undefined;
      if (valuePaise > 0 && original !== undefined) {
        journalEntryId = `${originalEntryId}-reversal`;
        const mirror = this.reversalOfPostedEntry(
          originalEntryId, journalEntryId, row.id,
          `Reversal of ${kind}${reason === undefined ? "" : `: ${reason}`}`,
        );
        this.insertJournalEntry(
          { ...mirror, sourceType: "STOCK_MOVEMENT" },
          { businessId: original.business_id, entryDate, ...projectDim(original.project_id ?? undefined) },
        );
      }
      this.insertAuditEvent({
        action: "stock.movement_reversed", entityId: row.id, occurredAt: new Date().toISOString(),
        ...(reason === undefined ? {} : { reason }),
      });
      return {
        reversedId: row.id, kind: "MOVEMENT" as const, valuePaise, movementIds: [movementId],
        ...(journalEntryId === undefined ? {} : { journalEntryId }),
      };
    })();
  }

  private reverseWriteDown(writedownId: string, reason: string | undefined): StockReversalResult {
    const rows = this.db.prepare(
      "SELECT item_id, quantity_delta, unit_cost_paise, project_id FROM stock_movements WHERE source_id = ? AND movement_type = 'ADJUSTMENT_OUT' ORDER BY rowid",
    ).all(writedownId) as Array<{ item_id: string; quantity_delta: number; unit_cost_paise: number; project_id: string | null }>;
    const valuePaise = rows.reduce((total, row) => total + Math.abs(row.quantity_delta) * row.unit_cost_paise, 0);
    const originalEntryId = `je-stock-writedown-${writedownId}`;
    const original = this.db.prepare("SELECT business_id, project_id FROM journal_entries WHERE id = ?").get(originalEntryId) as
      | { business_id: string; project_id: string | null }
      | undefined;
    if (valuePaise > 0 && original === undefined) {
      throw new RepositoryValidationError("This write-down has no ledger entry to reverse.");
    }
    const entryDate = this.today();
    return this.db.transaction(() => {
      const movementIds = rows.map((row) => this.insertStockMovement({
        itemId: row.item_id, sourceId: writedownId, movementType: "ADJUSTMENT_REVERSAL",
        quantityDelta: Math.abs(row.quantity_delta), unitCostPaise: row.unit_cost_paise,
        ...projectDim(row.project_id ?? undefined),
      }));
      let journalEntryId: string | undefined;
      if (valuePaise > 0 && original !== undefined) {
        journalEntryId = `${originalEntryId}-reversal`;
        const mirror = this.reversalOfPostedEntry(
          originalEntryId, journalEntryId, writedownId,
          `Reversal of stock write-down${reason === undefined ? "" : `: ${reason}`}`,
        );
        this.insertJournalEntry(
          { ...mirror, sourceType: "STOCK_MOVEMENT" },
          { businessId: original.business_id, entryDate, ...projectDim(original.project_id ?? undefined) },
        );
      }
      this.insertAuditEvent({
        action: "stock.writedown_reversed", entityId: writedownId, occurredAt: new Date().toISOString(),
        ...(reason === undefined ? {} : { reason }),
      });
      return {
        reversedId: writedownId, kind: "WRITE_DOWN" as const, valuePaise, movementIds,
        ...(journalEntryId === undefined ? {} : { journalEntryId }),
      };
    })();
  }

  /**
   * The ONE place a hand-entered stock movement's business is decided, live and in the backfill,
   * so reversing this rule is a one-line change. Items belong to a company; journal entries need
   * a business. Named explicitly, the business must exist and belong to the item's own company.
   * Omitted, it is derived ONLY when the company has exactly one business — with two or more there
   * is no honest guess to make, so it refuses and names them.
   */
  private resolveStockMovementBusiness(companyId: string, businessId: string | undefined, movementType: string): string {
    if (businessId !== undefined) {
      const { companyId: ownerCompanyId } = this.requireBusinessCompany(businessId);
      if (ownerCompanyId !== companyId) {
        throw new RepositoryValidationError("That business belongs to another company than the item.");
      }
      return businessId;
    }
    const businesses = this.db
      .prepare("SELECT id, name FROM businesses WHERE company_id = ? ORDER BY name, id")
      .all(companyId) as Array<{ id: string; name: string }>;
    const only = businesses[0];
    if (businesses.length === 1 && only !== undefined) return only.id;
    if (businesses.length === 0) {
      throw new RepositoryValidationError(
        `A ${movementType === "OPENING" ? "opening stock" : "stock adjustment"} movement posts to the ledger, so this company needs a business first.`,
      );
    }
    throw new RepositoryValidationError(
      `This company has ${businesses.length} businesses (${businesses.map((b) => b.name).join(", ")}), so say which one this stock belongs to.`,
    );
  }

  /**
   * Owner ruling S17. A stock row that posts nothing (zero cost) still honours the financial-year
   * lock. Business named or the company has just one: that business's lock. Several businesses and
   * none named: refuse when the date is locked for ANY of the company's businesses.
   */
  private assertStockDateOpen(companyId: string, businessId: string | undefined, date: string): void {
    if (businessId !== undefined) {
      assertPeriodOpen(this.db, this.resolveStockMovementBusiness(companyId, businessId, "ADJUSTMENT"), date);
      return;
    }
    const ids = this.db.prepare("SELECT id FROM businesses WHERE company_id = ? ORDER BY id").all(companyId) as Array<{ id: string }>;
    for (const row of ids) assertPeriodOpen(this.db, row.id, date);
  }

  // ---------------------------------------------------------------------------
  // The R4c backfill: give the OPENING and ADJUSTMENT movements already in a live database the
  // journal entry they were never given. It goes through the ONE door like everything else, is
  // IDEMPOTENT (a movement is "done" exactly when a STOCK_MOVEMENT entry carries its id, so a
  // second run posts nothing), and REFUSES rather than forces a movement whose date falls in a
  // locked financial year — listing each refusal instead of stopping at the first.
  //
  // Old movements have nothing to attribute them to: `stock_movements` has no business column and
  // items belong to a company. So the caller NAMES the business, and only movements whose item
  // belongs to that business's company are touched.
  // ---------------------------------------------------------------------------

  public planStockJournalBackfill(input: { businessId: string }): StockJournalBackfillPlan {
    const { companyId } = this.requireBusinessCompany(input.businessId);
    const rows = this.db
      .prepare(
        `SELECT m.id, m.item_id, m.movement_type, m.quantity_delta, m.unit_cost_paise, m.occurred_at, m.project_id,
                i.name AS item_name, i.company_id
           FROM stock_movements m JOIN items i ON i.id = m.item_id
          WHERE m.movement_type IN ('OPENING', 'ADJUSTMENT')
            AND NOT EXISTS (
                  SELECT 1 FROM journal_entries je
                   WHERE je.source_type = 'STOCK_MOVEMENT' AND je.source_id = m.id)
          ORDER BY m.occurred_at, m.rowid`,
      )
      .all() as Array<{
        id: string; item_id: string; movement_type: string; quantity_delta: number; unit_cost_paise: number;
        occurred_at: string; project_id: string | null; item_name: string; company_id: string;
      }>;
    const toPost: StockJournalBackfillRow[] = [];
    const refused: StockJournalBackfillRefusal[] = [];
    const nothingToPost: StockJournalBackfillRow[] = [];
    for (const row of rows) {
      const valuePaise = row.quantity_delta * row.unit_cost_paise;
      const entryDate = istDateOf(row.occurred_at);
      const offsetAccount = STOCK_MOVEMENT_OFFSET_ACCOUNT[row.movement_type as StockMovementType];
      const planned: StockJournalBackfillRow = {
        movementId: row.id,
        itemId: row.item_id,
        itemName: row.item_name,
        movementType: row.movement_type as StockMovementType,
        quantity: row.quantity_delta,
        unitCostPaise: row.unit_cost_paise,
        valuePaise,
        entryDate,
        offsetAccount: offsetAccount ?? "",
        ...(row.project_id === null ? {} : { projectId: row.project_id }),
      };
      if (row.company_id !== companyId) {
        // Another company's stock: not this business's to post, and silently posting it would put
        // one company's inventory into another's ledger.
        refused.push({ ...planned, reason: "The item belongs to another company than this business." });
        continue;
      }
      if (offsetAccount === undefined) {
        refused.push({ ...planned, reason: `A ${row.movement_type} movement has no offset account.` });
        continue;
      }
      // A zero-value movement is not a refusal: there is simply no entry to post, now or ever.
      if (valuePaise === 0) {
        nothingToPost.push(planned);
        continue;
      }
      if (!this.isPeriodOpen(input.businessId, entryDate)) {
        refused.push({ ...planned, reason: `The financial year covering ${readableDate(entryDate)} is locked.` });
        continue;
      }
      toPost.push(planned);
    }
    // Source-less PURCHASE movements are the one way inventory still moves with no journal entry
    // (they are not bill-sourced, so nothing posted them). Counted, never posted, so a tie-out
    // report can never claim the ledger agrees with the stock when it does not.
    const uncovered = this.db
      .prepare(
        `SELECT COUNT(*) AS count FROM stock_movements m JOIN items i ON i.id = m.item_id
          WHERE m.movement_type = 'PURCHASE' AND m.source_id IS NULL AND i.company_id = ?`,
      )
      .get(companyId) as { count: number };
    const opening = this.openingDateOf(input.businessId);
    return {
      businessId: input.businessId,
      toPost,
      refused,
      nothingToPost,
      uncoveredPurchaseMovements: uncovered.count,
      totalPaise: toPost.reduce((sum, row) => sum + row.valuePaise, 0),
      backdatedCount: toPost.filter((row) => this.isBackdatedMonth(row.entryDate)).length,
      beforeOpeningCount: opening === undefined ? 0 : toPost.filter((row) => row.entryDate <= opening).length,
    };
  }

  /**
   * Posts the plan above. `dryRun` defaults to TRUE: calling this without saying otherwise changes
   * nothing and only reports what WOULD be posted.
   */
  public backfillStockJournals(input: {
    businessId: string;
    dryRun?: boolean;
    /** RC-10 (Q12): confirm entries dated in an earlier month than today change figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** RC-10 (S21-3): confirm entries dated on or before the opening date will be counted twice. */
    confirmBeforeOpening?: boolean | undefined;
  }): StockJournalBackfillResult {
    const plan = this.planStockJournalBackfill({ businessId: input.businessId });
    const dryRun = input.dryRun !== false;
    if (dryRun || plan.toPost.length === 0) return { ...plan, dryRun, postedCount: 0, postedPaise: 0 };
    // RC-10: the backfill posts past-dated entries in one go, so it asks the same two confirms every
    // dated entry asks - once for the whole batch, naming how many entries each one covers.
    if (plan.backdatedCount > 0 && input.confirmBackdatedMonth !== true) {
      throw new RepositoryValidationError(
        `${plan.backdatedCount} of the ${plan.toPost.length} stock entries to post are dated in an earlier month than today, so they change figures already reported. Confirm to post them.`,
        { code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"], count: plan.backdatedCount } },
      );
    }
    if (plan.beforeOpeningCount > 0 && input.confirmBeforeOpening !== true) {
      throw new RepositoryValidationError(
        `${plan.beforeOpeningCount} of the ${plan.toPost.length} stock entries to post are dated on or before your opening date (${readableDate(this.openingDateOf(input.businessId) ?? "")}). Your opening balances already include everything up to that date, so posting them will count them twice — unless you move your opening date back. Confirm to post them anyway.`,
        { code: "CONFIRMATION_REQUIRED", details: { needs: ["BEFORE_OPENING"], count: plan.beforeOpeningCount } },
      );
    }
    const now = new Date().toISOString();
    this.db.transaction(() => {
      for (const row of plan.toPost) {
        this.insertJournalEntry(
          {
            id: `je-stock-movement-${row.movementId}`,
            sourceId: row.movementId,
            sourceType: "STOCK_MOVEMENT",
            description: `${row.movementType === "OPENING" ? "Opening stock" : "Stock adjustment"} as at ${row.entryDate} (backfilled)`,
            isReversal: false,
            lines: [
              { account: "INVENTORY", debitPaise: row.valuePaise, creditPaise: 0 },
              { account: row.offsetAccount, debitPaise: 0, creditPaise: row.valuePaise },
            ],
          },
          { businessId: input.businessId, entryDate: row.entryDate, ...projectDim(row.projectId) },
        );
        this.insertAuditEvent({ action: "stock.journal_backfilled", entityId: row.movementId, occurredAt: now });
      }
    })();
    return { ...plan, dryRun: false, postedCount: plan.toPost.length, postedPaise: plan.totalPaise };
  }

  public listStockMovements(itemId?: string): readonly StockMovement[] {
    const statement = itemId === undefined
      ? this.db.prepare("SELECT id, item_id, source_id, movement_type, quantity_delta, unit_cost_paise, occurred_at, project_id FROM stock_movements ORDER BY occurred_at, rowid")
      : this.db.prepare("SELECT id, item_id, source_id, movement_type, quantity_delta, unit_cost_paise, occurred_at, project_id FROM stock_movements WHERE item_id = ? ORDER BY occurred_at, rowid");
    const rows = (itemId === undefined ? statement.all() : statement.all(itemId)) as Array<{
      id: string; item_id: string; source_id: string | null; movement_type: StockMovement["movementType"];
      quantity_delta: number; unit_cost_paise: number; occurred_at: string; project_id: string | null;
    }>;
    return rows.map((row) => ({
      id: row.id, itemId: row.item_id, sourceId: row.source_id, movementType: row.movement_type,
      quantityDelta: row.quantity_delta, unitCostPaise: row.unit_cost_paise, occurredAt: row.occurred_at,
      ...(row.project_id === null ? {} : { projectId: row.project_id }),
    }));
  }

  public getStockBalances(): readonly StockBalance[] {
    const items = this.db.prepare(
      "SELECT id, name, unit FROM items WHERE track_stock = 1 ORDER BY name, id",
    ).all() as Array<{ id: string; name: string; unit: string }>;
    return items.map((item) => {
      const movements = this.listStockMovements(item.id);
      return {
        itemId: item.id,
        itemName: item.name,
        unit: item.unit,
        quantity: movements.reduce((total, movement) => total + movement.quantityDelta, 0),
        valuePaise: movements.reduce((total, movement) => total + movement.quantityDelta * movement.unitCostPaise, 0),
      };
    });
  }

  public listCompanies(): readonly CompanyRecord[] {
    const rows = this.db
      .prepare("SELECT id, name, accounting_basis FROM companies ORDER BY name, id")
      .all() as Array<{ id: string; name: string; accounting_basis: AccountingBasis }>;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      accountingBasis: row.accounting_basis,
    }));
  }

  public listBusinesses(companyId?: string): readonly BusinessRecord[] {
    const statement = companyId === undefined
      ? this.db.prepare("SELECT id, company_id, name, address FROM businesses ORDER BY name, id")
      : this.db.prepare("SELECT id, company_id, name, address FROM businesses WHERE company_id = ? ORDER BY name, id");
    const rows = (companyId === undefined ? statement.all() : statement.all(companyId)) as Array<{
      id: string;
      company_id: string;
      name: string;
      address: string | null;
    }>;
    return rows.map((row) => ({ id: row.id, companyId: row.company_id, name: row.name, address: row.address }));
  }

  /** P10-Q3. Edit a business's name and address. Audited (`business.updated`, before and after). */
  public updateBusiness(businessId: string, patch: { readonly name?: string; readonly address?: string | null }): void {
    const business = this.db
      .prepare("SELECT id, company_id, name, address FROM businesses WHERE id = ?")
      .get(businessId) as { id: string; company_id: string; name: string; address: string | null } | undefined;
    if (business === undefined) throw new RepositoryValidationError(`Business ${businessId} was not found.`);
    if (patch.name === undefined && patch.address === undefined) throw new RepositoryValidationError("Nothing to change: give a name or an address.");
    const name = patch.name === undefined ? business.name : patch.name.trim();
    if (name === "") throw new RepositoryValidationError("Business name cannot be empty.");
    const address = patch.address === undefined ? business.address : (patch.address === null || patch.address.trim() === "" ? null : patch.address.trim());
    if (name === business.name && address === business.address) return;
    const clash = this.db
      .prepare("SELECT 1 FROM businesses WHERE company_id = ? AND name = ? AND id <> ?")
      .get(business.company_id, name, businessId);
    if (clash !== undefined) throw new RepositoryValidationError(`Another business in this company is already called "${name}".`);
    this.db.transaction(() => {
      this.db.prepare("UPDATE businesses SET name = ?, address = ? WHERE id = ?").run(name, address, businessId);
      this.insertAuditEvent({
        action: "business.updated", entityId: businessId, entityType: "business", companyId: business.company_id,
        occurredAt: new Date().toISOString(),
        beforeValues: { name: business.name, address: business.address },
        afterValues: { name, address },
      });
    })();
  }

  /** P10-Q1. The audit timeline: filtered, newest first, paged, with who / why / before / after and a plain sentence. */
  public listAuditTypes(): { entityTypes: AuditTypeOption[]; actions: AuditTypeOption[] } {
    return listAuditTypes(this.db);
  }

  public listAuditTimeline(query: AuditTimelineQuery): AuditTimelinePage {
    return listAuditTimeline(this.db, query);
  }

  /** P10-Q2. "Do the books tie?" Read-only; writes nothing. */
  public runBooksCheck(filter: { companyId: string; businessId?: string }): BooksCheckReport {
    this.requireCompany(filter.companyId);
    const businesses = this.listBusinesses(filter.companyId);
    if (filter.businessId !== undefined && !businesses.some((business) => business.id === filter.businessId)) {
      throw new RepositoryValidationError(`Business ${filter.businessId} was not found in this company.`);
    }
    const businessIds = filter.businessId === undefined ? businesses.map((business) => business.id) : [filter.businessId];
    return runBooksCheck(this, { companyId: filter.companyId, businessIds });
  }

  public listCustomers(companyId?: string, options: { activeOnly?: boolean } = {}): readonly CustomerRecord[] {
    const conditions: string[] = [];
    const params: string[] = [];
    if (companyId !== undefined) {
      conditions.push("company_id = ?");
      params.push(companyId);
    }
    if (options.activeOnly === true) conditions.push("active = 1");
    const where = conditions.length === 0 ? "" : ` WHERE ${conditions.join(" AND ")}`;
    const rows = this.db.prepare(`${CUSTOMER_SELECT}${where} ORDER BY name, id`).all(...params) as CustomerRow[];
    return rows.map(mapCustomerRow);
  }

  public listItems(companyId?: string, options: { activeOnly?: boolean } = {}): readonly ItemRecord[] {
    const conditions: string[] = [];
    const params: string[] = [];
    if (companyId !== undefined) {
      conditions.push("company_id = ?");
      params.push(companyId);
    }
    if (options.activeOnly === true) conditions.push("active = 1");
    const where = conditions.length === 0 ? "" : ` WHERE ${conditions.join(" AND ")}`;
    const rows = this.db.prepare(
      `SELECT id, company_id, name, unit, track_stock, description, selling_price_paise, cost_price_paise,
              mrp_paise, reorder_threshold, default_tax_rate_basis_points, barcode, active, issue_frequency FROM items${where} ORDER BY name, id`,
    ).all(...params) as Array<{
      id: string; company_id: string; name: string; unit: string; track_stock: number; description: string | null;
      selling_price_paise: number | null; cost_price_paise: number | null; mrp_paise: number | null;
      reorder_threshold: number | null; default_tax_rate_basis_points: number | null; barcode: string | null; active: number;
      issue_frequency: IssueFrequency | null;
    }>;
    const today = this.today();
    return rows.map((row) => ({
      id: row.id,
      companyId: row.company_id,
      name: row.name,
      unit: row.unit,
      trackStock: row.track_stock === 1,
      description: row.description,
      sellingPricePaise: row.selling_price_paise,
      costPricePaise: row.cost_price_paise,
      mrpPaise: row.mrp_paise,
      reorderThreshold: row.reorder_threshold,
      defaultTaxRateBasisPoints: row.default_tax_rate_basis_points,
      barcode: row.barcode,
      active: row.active === 1,
      issueFrequency: row.issue_frequency,
      currentPricePaise: priceOn(this.db, row.id, today),
    }));
  }

  /** Magazine subscriptions: the item's dated price list, newest first. */
  public listItemPrices(itemId: string): ItemPriceRow[] {
    this.requireItem(itemId);
    return listItemPrices(this.db, itemId);
  }

  public addItemPrice(input: { readonly itemId: string; readonly pricePaise: number; readonly effectiveFrom: string }, actor: string): { id: string; frozenChallans: number } {
    this.assertMasterActive("item", input.itemId, "change its price");
    return addItemPrice(this.db, actor, input);
  }

  public removeItemPrice(id: string, actor: string): void {
    removeItemPrice(this.db, actor, id);
  }

  // ---------------------------------------------------------------- Challans (magazine subscriptions)

  /** What a challan borrows from this repository: the one clock, numbering, the posting door, the period rules and FIFO stock. */
  private challanHost(): ChallanHost {
    return {
      today: () => this.today(),
      nextNumber: (businessId, date) => this.nextBusinessNumber("CH", businessId, date),
      assertPostable: (businessId, date, confirmed, noun, verb) => this.assertPostable(businessId, date, confirmed, noun, verb),
      assertOverlapConfirmed: (businessId, date, confirmed) => this.assertOverlapConfirmed(businessId, date, confirmed),
      assertMasterActive: (kind, id, doing) => this.assertMasterActive(kind, id, doing),
      postEntry: (entry, dims) => this.insertJournalEntry(entry, dims),
      isTracked: (itemId) => this.isTrackedItem(itemId),
      consumeStock: (itemId, copies, challanId, projectId) => {
        let remaining = copies;
        let cost = 0;
        for (const layer of this.getStockLayers(itemId)) {
          if (remaining === 0) break;
          const quantity = Math.min(remaining, layer.quantity);
          // sourceId = the challan, so the movement report can tell it from an invoice SALE.
          this.insertStockMovement({
            itemId, sourceId: challanId, movementType: "SALE", quantityDelta: -quantity,
            unitCostPaise: layer.unitCostPaise, ...projectDim(projectId),
          });
          cost += quantity * layer.unitCostPaise;
          remaining -= quantity;
        }
        if (remaining > 0) throw new RepositoryValidationError(`Insufficient stock for ${this.itemLabel(itemId)}.`);
        return cost;
      },
      restoreStock: (challanId, projectId) => this.restoreInvoiceStock(challanId, projectId),
    };
  }

  public createChallan(input: CreateChallanInput, actor: string): Challan {
    return createChallan(this.db, this.challanHost(), actor, input);
  }

  public updateChallan(id: string, input: UpdateChallanInput, actor: string): Challan {
    return updateChallan(this.db, this.challanHost(), actor, id, input);
  }

  public finalizeChallan(id: string, actor: string, options: { readonly confirmBackdatedMonth?: boolean; readonly confirmBeforeOpening?: boolean } = {}): Challan {
    return finalizeChallan(this.db, this.challanHost(), actor, id, options);
  }

  public cancelChallan(id: string, reason: string, actor: string): Challan {
    return cancelChallan(this.db, this.challanHost(), actor, id, reason);
  }

  public getChallan(id: string): Challan {
    return getChallan(this.db, id);
  }

  public listChallans(filter: ChallanFilter = {}): Challan[] {
    return listChallans(this.db, filter);
  }

  /**
   * S23-2. Barcode-gun lookup. The scanned text is normalised first (so an old ISBN-10 finds the ISBN-13
   * item). Returns every match in the company, active ones first. A blank or unusable scan returns nothing.
   */
  public findItemsByBarcode(companyId: string, rawCode: string): readonly ItemScanMatch[] {
    let code: string | null;
    try {
      code = normaliseBarcode(rawCode);
    } catch {
      return [];
    }
    if (code === null) return [];
    return this.listItems(companyId)
      .filter((item) => item.barcode === code)
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
      .map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
        barcode: item.barcode,
        sellingPricePaise: item.sellingPricePaise,
        costPricePaise: item.costPricePaise,
        mrpPaise: item.mrpPaise,
        defaultTaxRateBasisPoints: item.defaultTaxRateBasisPoints,
        stockOnHand: item.trackStock
          ? this.listStockMovements(item.id).reduce((total, movement) => total + movement.quantityDelta, 0)
          : null,
        active: item.active,
      }));
  }

  /** S23-2. Non-blocking duplicate signal (warn-and-allow): createItem/updateItem never refuse a shared barcode. */
  public findDuplicateItems(companyId: string, query: { readonly barcode: string; readonly excludeItemId?: string }): readonly ItemRecord[] {
    const code = normaliseBarcode(query.barcode);
    if (code === null) return [];
    return this.listItems(companyId).filter((item) => item.barcode === code && item.id !== query.excludeItemId);
  }

  public listInvoices(businessId?: string): readonly InvoiceSummary[] {
    const statement = businessId === undefined
      ? this.db.prepare(
          "SELECT * FROM invoices ORDER BY created_at DESC, id DESC",
        )
      : this.db.prepare(
          "SELECT * FROM invoices WHERE business_id = ? ORDER BY created_at DESC, id DESC",
        );
    const rows = (businessId === undefined
      ? statement.all()
      : statement.all(businessId)) as InvoiceRow[];
    return rows.map((row) => ({
      id: row.id,
      number: row.number,
      businessId: row.business_id,
      customerId: row.customer_id,
      invoiceDate: row.invoice_date ?? row.created_at ?? new Date().toISOString(),
      ...(row.due_date === null ? {} : { dueDate: row.due_date }),
      discountPaise: row.discount_paise,
      extraChargePaise: row.extra_charge_paise,
      ...(row.notes === null ? {} : { notes: row.notes }),
      ...(row.payment_terms === null ? {} : { paymentTerms: row.payment_terms }),
      taxType: row.tax_type ?? "NONE",
      taxRateBasisPoints: row.tax_rate_basis_points,
      roundOffPaise: row.round_off_paise,
      ...(row.converted_invoice_id === null ? {} : { convertedInvoiceId: row.converted_invoice_id }),
      paymentAccount: row.payment_account,
      moneyAccount: row.money_account,
      paymentMode: row.payment_mode,
      paymentReference: row.payment_reference,
      status: row.status,
      beforeOpening: row.before_opening === 1,
      ...(row.project_id === null ? {} : { projectId: row.project_id }),
    }));
  }

  /**
   * R12b. Validates the money fields of a document and returns what to store. ONLY a document paid
   * at once (payment_account 'CASH') has a money account; one sold or bought on credit has none until
   * a payment is recorded against it, so naming one there is refused rather than silently dropped.
   */
  private resolveDocumentMoney(businessId: string, paymentAccount: string, input: MoneyFieldsInput): MoneyFields {
    if (paymentAccount !== "CASH") {
      const named = (input.moneyAccount !== undefined && input.moneyAccount !== DEFAULT_MONEY_ACCOUNT)
        || (input.paymentMode !== undefined && input.paymentMode !== null)
        || (input.paymentReference !== undefined && input.paymentReference !== null && input.paymentReference.trim() !== "");
      if (named) {
        throw new RepositoryValidationError(
          "A money account, payment mode or reference belongs to a document paid at once. For a document on credit, name them on each payment instead.",
        );
      }
      return { moneyAccount: DEFAULT_MONEY_ACCOUNT, paymentMode: null, paymentReference: null };
    }
    return resolveMoneyFields(this.db, this.requireBusinessCompany(businessId).companyId, input);
  }

  /**
   * S17 keep-on-edit: any of moneyAccount / paymentMode / paymentReference left out of an edit keeps
   * the stored value. DEF-9, the one exception: a SENT cash account that differs from the stored one
   * clears a mode / reference that was NOT sent (a cash receipt has no NEFT/UPI mode or bank
   * reference). Sending them explicitly still wins.
   */
  private mergeKeptMoney(
    businessId: string,
    stored: { money_account: string; payment_mode: string | null; payment_reference: string | null },
    sent: MoneyFieldsInput,
  ): MoneyFieldsInput {
    let switchedToCash = false;
    if (sent.moneyAccount !== undefined && sent.moneyAccount !== stored.money_account) {
      const role = this.db
        .prepare("SELECT role FROM chart_accounts WHERE code = ? AND (company_id IS NULL OR company_id = ?)")
        .get(sent.moneyAccount, this.requireBusinessCompany(businessId).companyId) as { role: string | null } | undefined;
      switchedToCash = role?.role === "CASH";
    }
    return {
      moneyAccount: sent.moneyAccount ?? stored.money_account,
      paymentMode: sent.paymentMode === undefined ? (switchedToCash ? null : stored.payment_mode) : sent.paymentMode,
      paymentReference: sent.paymentReference === undefined ? (switchedToCash ? null : stored.payment_reference) : sent.paymentReference,
    };
  }

  /** R12b. The account a document paid at once settled through (CASH unless a bank was named). */
  private invoiceSettlementAccount(invoice: Invoice): string {
    if (invoice.paymentAccount !== "CASH") return invoice.paymentAccount;
    const row = this.db.prepare("SELECT money_account FROM invoices WHERE id = ?").get(invoice.id) as { money_account: string } | undefined;
    return row?.money_account ?? DEFAULT_MONEY_ACCOUNT;
  }

  private billSettlementAccount(bill: PurchaseBillRecord): string {
    if (bill.paymentAccount !== "CASH") return bill.paymentAccount;
    const row = this.db.prepare("SELECT money_account FROM purchase_bills WHERE id = ?").get(bill.id) as { money_account: string } | undefined;
    return row?.money_account ?? DEFAULT_MONEY_ACCOUNT;
  }

  /**
   * D11 (owner ruling S16-7). An invoice number is unique PER BUSINESS and a CANCELLED invoice keeps
   * its number for good. Quotations are a separate series and are neither checked nor counted.
   * Enforced here, not by a DB index; idx_invoices_business keeps the lookup to one business's rows.
   */
  private assertInvoiceNumberFree(businessId: string, number: string, excludeId?: string): void {
    const clash = this.db
      .prepare("SELECT 1 FROM invoices WHERE business_id = ? AND number = ? AND status <> 'QUOTATION' AND id <> ? LIMIT 1")
      .get(businessId, number, excludeId ?? "") !== undefined;
    if (clash) {
      throw new RepositoryValidationError(`Invoice number ${number} is already used in this business. A cancelled invoice keeps its number, so pick a different one.`);
    }
  }

  /**
   * S17-4: the app numbers every document it originates, at first save: `INV-001/25-26`, one series
   * per BUSINESS, prefix and financial year (of the document's own date). Highest ever + 1, so a
   * cancelled document keeps its number. Invoices (INV) read only non-quotation rows, quotations
   * (QUO) only quotations, though both live in `invoices`.
   */
  private nextBusinessNumber(kind: "INV" | "QUO" | "CN" | "PR" | "CH", businessId: string, date: string): string {
    const label = financialYearLabel(date);
    const like = `${kind}-%/${label}`;
    const sql = {
      INV: "SELECT number FROM invoices WHERE business_id = ? AND status <> 'QUOTATION' AND number LIKE ?",
      QUO: "SELECT number FROM invoices WHERE business_id = ? AND status = 'QUOTATION' AND number LIKE ?",
      CN: "SELECT cn.number FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id WHERE i.business_id = ? AND cn.number LIKE ?",
      PR: "SELECT pr.number FROM purchase_returns pr JOIN purchase_bills b ON b.id = pr.bill_id WHERE b.business_id = ? AND pr.number LIKE ?",
      CH: "SELECT number FROM challans WHERE business_id = ? AND number LIKE ?",
    }[kind];
    const rows = this.db.prepare(sql).all(businessId, like) as Array<{ number: string }>;
    return nextNumberAfter(rows.map((r) => r.number), kind, label);
  }

  /** Saves a draft invoice or quotation and returns its number (the app's, unless the import path gave one). */
  public saveDraft(invoice: NewInvoice & MoneyFieldsInput): string {
    return this.db.transaction((): string => {
      const date = invoice.invoiceDate ?? this.today();
      const number = invoice.number
        ?? this.nextBusinessNumber(invoice.status === "QUOTATION" ? "QUO" : "INV", invoice.businessId, date);
      this.saveDraftNumbered({ ...invoice, number });
      return number;
    })();
  }

  private saveDraftNumbered(input: Invoice & MoneyFieldsInput & { readonly sourceQuotationId?: string | null }): void {
    const transaction = this.db.transaction(() => {
      // Magazine subscriptions: works out issues / quantity / rate and refuses what a subscription may not carry.
      // A normal document comes back as the very same object.
      const invoice = prepareSubscriptionDocument(this.db, input);
      if (invoice.status !== "QUOTATION") this.assertInvoiceNumberFree(invoice.businessId, invoice.number);
      this.assertLineRates(invoice.taxType ?? "NONE", invoice.lines);
      this.validateInvoiceReferences(invoice);
      this.assertInvoiceSettlements(invoice);
      const money = this.resolveDocumentMoney(invoice.businessId, invoice.paymentAccount, invoice);
      this.db
        .prepare(
          "INSERT INTO invoices (id, business_id, customer_id, project_id, buyer_name, buyer_contact, number, invoice_date, due_date, discount_paise, extra_charge_paise, notes, payment_terms, tax_type, tax_rate_basis_points, payment_account, status, converted_invoice_id, created_at, money_account, payment_mode, payment_reference, source_quotation_id, subscription_from, subscription_to) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          invoice.id,
          invoice.businessId,
          invoice.customerId,
          invoice.projectId ?? null,
          invoice.buyerName ?? null,
          invoice.buyerContact ?? null,
          invoice.number,
          // Today in IST, not the UTC calendar date. Slicing an ISO string dated an invoice
          // entered between 00:00 and 05:29 IST to the PREVIOUS day, and that wrong date was
          // then read back by invoiceEntryDate and posted to the journal, so the document, the
          // P&L period and the General Ledger all carried it. The rest of the app has always
          // used IST for a business date (see journal-dimensions-schema.ts).
          invoice.invoiceDate ?? this.today(),
          invoice.dueDate ?? null,
          invoice.discountPaise ?? 0,
          invoice.extraChargePaise ?? 0,
          invoice.notes ?? null,
          invoice.paymentTerms ?? null,
          invoice.taxType ?? "NONE",
          invoice.taxRateBasisPoints ?? 0,
          invoice.paymentAccount,
          invoice.status,
          invoice.convertedInvoiceId ?? null,
          new Date().toISOString(),
          money.moneyAccount,
          money.paymentMode,
          money.paymentReference,
          invoice.sourceQuotationId ?? null,
          invoice.subscriptionFrom ?? null,
          invoice.subscriptionTo ?? null,
        );
      const lineStatement = this.db.prepare(
        "INSERT INTO invoice_lines (invoice_id, item_id, description, quantity, unit_price_paise, tax_rate_basis_points, copies_per_issue, issues, frequency_snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      );
      for (const line of invoice.lines) {
        lineStatement.run(
          invoice.id,
          line.itemId ?? null,
          line.description,
          line.quantity,
          line.unitPricePaise,
          line.taxRateBasisPoints ?? null,
          line.copiesPerIssue ?? null,
          line.issues ?? null,
          line.frequencySnapshot ?? null,
        );
      }
      replaceSettlements(this.db, "INVOICE", invoice.id, invoice.subscriptionSettlements);
    });
    transaction();
  }

  /** Previous subscription balances on an invoice: the shared rules, checked at save and again at finalise. */
  private assertInvoiceSettlements(invoice: Invoice): void {
    assertSettlementsValid(this.db, {
      type: "INVOICE",
      customerId: invoice.customerId,
      businessId: invoice.businessId,
      settlements: invoice.subscriptionSettlements,
      carrierInvoiceId: invoice.id,
      carrierIsQuotation: invoice.status === "QUOTATION",
    });
  }

  /**
   * I-Q1 / call (d): a line's rate must be a whole number of basis points between 0 and 10000, and a
   * NONZERO line rate on a document whose tax type is NONE is refused. Runs on create and update, so
   * a nonsense draft never reaches finalize.
   */
  private assertLineRates(taxType: InvoiceTaxType, lines: ReadonlyArray<{ readonly taxRateBasisPoints?: number | null }>): void {
    for (const line of lines) {
      const rate = line.taxRateBasisPoints;
      if (rate === undefined || rate === null) continue;
      if (!Number.isInteger(rate) || rate < 0 || rate > 10000) {
        throw new RepositoryValidationError("Tax rate must be a whole number between 0% and 100%.");
      }
      if (taxType === "NONE" && rate !== 0) throw new RepositoryValidationError(NO_GST_TYPE_MESSAGE);
    }
  }

  /** S17-4: editing a draft never changes its number; any `number` passed in is ignored. */
  public updateDraft(input: NewInvoice & MoneyFieldsInput): void {
    if (input.status !== "DRAFT" && input.status !== "QUOTATION") {
      throw new RepositoryValidationError("Only draft invoices and quotations can be edited.");
    }
    const transaction = this.db.transaction(() => {
      const current = this.getInvoice(input.id);
      if (current.status !== "DRAFT" && current.status !== "QUOTATION") {
        throw new RepositoryValidationError("Only draft invoices and quotations can be edited.");
      }
      // Owner ruling S17-4: an edit never changes a document between quotation and invoice.
      if (current.status === "QUOTATION" && input.status === "DRAFT") {
        throw new RepositoryValidationError(
          "Use Convert to turn a quotation into an invoice; editing cannot change a quotation into an invoice.",
        );
      }
      if (current.status === "DRAFT" && input.status === "QUOTATION") {
        throw new RepositoryValidationError(
          "An invoice cannot be changed into a quotation by editing. Create a new quotation instead.",
        );
      }
      // S25-1 (D2): the number follows the financial year of the document's date. A draft re-dated
      // into another year gets that year's next number; inside one year it never changes. A number
      // not in the app's own format (an imported one) is kept. The old number is not reused.
      let number = current.number;
      const prefix = current.status === "QUOTATION" ? "QUO" : "INV";
      const newDate = input.invoiceDate ?? this.today();
      const ownFormat = new RegExp(`^${prefix}-[0-9]{3,}/([0-9]{2}-[0-9]{2})$`).exec(current.number);
      if (ownFormat !== null && ownFormat[1] !== financialYearLabel(newDate)) {
        number = this.nextBusinessNumber(prefix, input.businessId, newDate);
      }
      const invoice = prepareSubscriptionDocument(this.db, { ...input, number });
      this.assertLineRates(invoice.taxType ?? "NONE", invoice.lines);
      this.validateInvoiceReferences(invoice);
      this.assertInvoiceSettlements(invoice);
      // Owner ruling S17: an edit never changes the money account / mode / reference unless the
      // user sends a new one (CASH included, which is then a new choice). Anything left out keeps
      // the stored value. A document edited into a credit one gets what saveDraft stores for it.
      let moneyInput: MoneyFieldsInput = invoice;
      let money: MoneyFields;
      if (invoice.paymentAccount === "CASH") {
        const stored = this.db
          .prepare("SELECT money_account, payment_mode, payment_reference FROM invoices WHERE id = ?")
          .get(invoice.id) as { money_account: string; payment_mode: string | null; payment_reference: string | null };
        if (invoice.moneyAccount === undefined && invoice.paymentMode === undefined && invoice.paymentReference === undefined) {
          money = { moneyAccount: stored.money_account, paymentMode: stored.payment_mode, paymentReference: stored.payment_reference };
        } else {
          moneyInput = this.mergeKeptMoney(invoice.businessId, stored, invoice);
          money = this.resolveDocumentMoney(invoice.businessId, invoice.paymentAccount, moneyInput);
        }
      } else {
        money = this.resolveDocumentMoney(invoice.businessId, invoice.paymentAccount, moneyInput);
      }
      this.db
        .prepare(
          "UPDATE invoices SET business_id = ?, customer_id = ?, project_id = ?, buyer_name = ?, buyer_contact = ?, number = ?, invoice_date = ?, due_date = ?, discount_paise = ?, extra_charge_paise = ?, notes = ?, payment_terms = ?, tax_type = ?, tax_rate_basis_points = ?, payment_account = ?, status = ?, money_account = ?, payment_mode = ?, payment_reference = ?, subscription_from = ?, subscription_to = ? WHERE id = ?",
        )
        .run(
          invoice.businessId,
          invoice.customerId,
          invoice.projectId ?? null,
          invoice.buyerName ?? null,
          invoice.buyerContact ?? null,
          invoice.number,
          // Today in IST, not the UTC calendar date. Slicing an ISO string dated an invoice
          // entered between 00:00 and 05:29 IST to the PREVIOUS day, and that wrong date was
          // then read back by invoiceEntryDate and posted to the journal, so the document, the
          // P&L period and the General Ledger all carried it. The rest of the app has always
          // used IST for a business date (see journal-dimensions-schema.ts).
          invoice.invoiceDate ?? this.today(),
          invoice.dueDate ?? null,
          invoice.discountPaise ?? 0,
          invoice.extraChargePaise ?? 0,
          invoice.notes ?? null,
          invoice.paymentTerms ?? null,
          invoice.taxType ?? "NONE",
          invoice.taxRateBasisPoints ?? 0,
          invoice.paymentAccount,
          invoice.status,
          money.moneyAccount,
          money.paymentMode,
          money.paymentReference,
          invoice.subscriptionFrom ?? null,
          invoice.subscriptionTo ?? null,
          invoice.id,
        );
      this.db
        .prepare("DELETE FROM invoice_lines WHERE invoice_id = ?")
        .run(invoice.id);
      const lineStatement = this.db.prepare(
        "INSERT INTO invoice_lines (invoice_id, item_id, description, quantity, unit_price_paise, tax_rate_basis_points, copies_per_issue, issues, frequency_snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      );
      for (const line of invoice.lines) {
        lineStatement.run(
          invoice.id,
          line.itemId ?? null,
          line.description,
          line.quantity,
          line.unitPricePaise,
          line.taxRateBasisPoints ?? null,
          line.copiesPerIssue ?? null,
          line.issues ?? null,
          line.frequencySnapshot ?? null,
        );
      }
      replaceSettlements(this.db, "INVOICE", invoice.id, invoice.subscriptionSettlements);
      this.insertAuditEvent({
        action: "invoice.draft_updated",
        entityId: invoice.id,
        occurredAt: new Date().toISOString(),
        ...(number === current.number ? {} : { beforeValues: { number: current.number }, afterValues: { number }, reason: "S25-1: re-dated into another financial year" }),
      });
    });
    transaction();
  }

  /**
   * Owner ruling S17-4/S17-8: a converted quotation gets the app's NEXT invoice number (INV series,
   * never the quotation's QUO number) and keeps a link both ways: the invoice's `sourceQuotationId`
   * and the quotation's `convertedInvoiceIds`. The route takes no number.
   */
  public convertQuotation(quotationId: string): Invoice {
    const quotation = this.getInvoice(quotationId);
    if (quotation.status !== "QUOTATION") {
      throw new RepositoryValidationError("Only quotations can be converted into invoices.");
    }

    if (quotation.convertedInvoiceId !== undefined) {
      throw new RepositoryValidationError("This quotation has already been converted.");
    }
    const { number: _quotationNumber, convertedInvoiceIds: _ids, ...rest } = quotation;
    // S25-1 (D3): the invoice is dated the day of conversion (and numbered from that day's financial
    // year); a due date keeps the quotation's payment terms (same number of days after the new date).
    const today = this.today();
    let dueDate: string | undefined;
    if (quotation.dueDate !== undefined && quotation.dueDate !== null) {
      const days = Math.round((Date.parse(`${quotation.dueDate}T00:00:00Z`) - Date.parse(`${quotation.invoiceDate}T00:00:00Z`)) / 86400000);
      dueDate = new Date(Date.parse(`${today}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
    }
    const { dueDate: _oldDue, ...restNoDue } = rest;
    const invoice: NewInvoice = {
      ...restNoDue,
      ...(dueDate === undefined ? {} : { dueDate }),
      invoiceDate: today,
      id: randomUUID(),
      status: "DRAFT",
      sourceQuotationId: quotationId,
    };
    this.saveDraft(invoice);
    this.db.transaction(() => {
      this.db
        .prepare("UPDATE invoices SET converted_invoice_id = ? WHERE id = ?")
        .run(invoice.id, quotationId);
      this.insertAuditEvent({
        action: "quotation.converted",
        entityId: quotationId,
        occurredAt: new Date().toISOString(),
      });
    })();
    return this.getInvoice(invoice.id);
  }

  /** Saves a draft credit note and returns its number (the app's CN-001/25-26, unless the import path gave one). */
  public saveCreditNote(note: NewCreditNote): string {
    const invoice = this.getInvoice(note.invoiceId);
    this.assertDocumentMastersActive({ customerId: invoice.customerId, projectId: invoice.projectId, lines: note.lines }, "raise a credit note");
    if (invoice.status !== "FINALIZED") throw new RepositoryValidationError("Credit notes require a finalized invoice.");
    if (note.status !== "DRAFT" || (note.lines.length === 0 && (note.subscriptionSettlements ?? []).length === 0)) throw new RepositoryValidationError("Credit notes must start as non-empty drafts.");
    this.validateCreditNoteLines(invoice, note.lines);
    this.assertCreditNoteSettlements(invoice, note);
    // S11-20: NULL when no date is given. The date is SPECIFIED, never guessed from "today at save".
    const noteDate = note.noteDate ?? null;
    if (noteDate !== null) this.assertIsoDate("Credit note date", noteDate);
    const transaction = this.db.transaction((): string => {
      const number = note.number ?? this.nextBusinessNumber("CN", invoice.businessId, noteDate ?? this.today());
      this.db.prepare("INSERT INTO credit_notes (id, invoice_id, number, reason, note_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(note.id, note.invoiceId, number, note.reason, noteDate, note.status, new Date().toISOString());
      const statement = this.db.prepare("INSERT INTO credit_note_lines (credit_note_id, item_id, description, quantity, unit_price_paise, tax_rate_basis_points, invoice_line_id) VALUES (?, ?, ?, ?, ?, ?, ?)");
      for (const line of note.lines) {
        statement.run(note.id, line.itemId ?? null, line.description, line.quantity, line.unitPricePaise, line.taxRateBasisPoints ?? null, line.invoiceLineId ?? null);
      }
      replaceSettlements(this.db, "CREDIT_NOTE", note.id, note.subscriptionSettlements);
      this.insertAuditEvent({ action: "credit_note.created", entityId: note.id, occurredAt: new Date().toISOString() });
      return number;
    });
    return transaction();
  }

  /** A credit note's previous subscription balances: the shared rules, raised against the invoice of the line it settles. */
  private assertCreditNoteSettlements(invoice: Invoice, note: { readonly subscriptionSettlements?: readonly SubscriptionSettlement[] | undefined }): void {
    assertSettlementsValid(this.db, {
      type: "CREDIT_NOTE",
      customerId: invoice.customerId,
      businessId: invoice.businessId,
      settlements: note.subscriptionSettlements,
      creditNoteInvoiceId: invoice.id,
    });
  }

  public finalizeCreditNote(creditNoteId: string, options: { readonly confirmBackdatedMonth?: boolean | undefined; readonly confirmBeforeOpening?: boolean } = {}): JournalEntry {
    return this.db.transaction(() => {
      const note = this.getCreditNote(creditNoteId);
      if (note.status !== "DRAFT") throw new RepositoryValidationError("Only draft credit notes can be finalized.");
      const invoice = this.getInvoice(note.invoiceId);
      this.assertDocumentMastersActive({ customerId: invoice.customerId, projectId: invoice.projectId, lines: note.lines }, "finalize this credit note");
      // D6: a draft note cannot be posted against an invoice that has since been cancelled (or was never finalized).
      if (invoice.status !== "FINALIZED") {
        throw new RepositoryValidationError(`Invoice ${invoice.number} is ${invoice.status.toLowerCase()}, so credit note ${note.number} cannot be finalized against it.`);
      }
      // S21-3: dated (or, undated, posting today) on or before the opening date: confirm the double count.
      this.assertOverlapConfirmed(invoice.businessId, note.noteDate ?? this.today(), options.confirmBeforeOpening);
      if (note.noteDate !== undefined) {
        // S11-20/S11-21. The financial-year lock is checked FIRST and is absolute: no confirmation
        // can override it. The month guard only governs an earlier month inside an OPEN year.
        this.assertPostable(invoice.businessId, note.noteDate, options.confirmBackdatedMonth, "credit note", "finalize");
      }
      this.validateCreditNoteLines(invoice, note.lines);
      this.assertCreditNoteSettlements(invoice, note);
      // One place decides the sales and GST lines, per rate group, capped per account and rate and
      // sweeping what is left on a full return (see creditNotePostings). A settlement-only note (the
      // only kind a subscription invoice takes) has no item lines, no tax and no round-off to carry.
      const settledPaise = settlementTotalPaise(note.subscriptionSettlements);
      const settlementOnly = note.lines.length === 0;
      const posted = settlementOnly
        ? { taxablePaise: 0, sales: [] as JournalEntry["lines"], tax: [] as Array<{ account: string; debitPaise: number; creditPaise: number }> }
        : this.creditNotePostings(invoice, note.lines);
      const { taxablePaise, tax: taxLines } = posted;
      // Previous subscription balances come out of Unearned Revenue, never Sales.
      const sales: JournalEntry["lines"] = settledPaise > 0
        ? [...posted.sales, { account: "UNEARNED_REVENUE", debitPaise: settledPaise, creditPaise: 0 }]
        : posted.sales;
      // The settlement credit follows the tax ACTUALLY posted, or the caps would unbalance the
      // entry and the door would reject it.
      const postedTaxPaise = taxLines.reduce((sum, line) => sum + line.debitPaise, 0);
      // I-Q8 / call (c): only the note that COMPLETES the invoice (its pre-round total, less every
      // live note's, comes to exactly nothing) gives back the invoice's round-off.
      const roundOffPaise = settlementOnly ? 0 : this.creditNoteCarriedRoundOff(invoice, taxablePaise + postedTaxPaise);
      const roundOffLines: JournalEntry["lines"] = roundOffPaise > 0
        ? [{ account: "ROUND_OFF", debitPaise: roundOffPaise, creditPaise: 0 }]
        : roundOffPaise < 0 ? [{ account: "ROUND_OFF", debitPaise: 0, creditPaise: -roundOffPaise }] : [];
      const noteInclusivePaise = taxablePaise + postedTaxPaise + roundOffPaise + settledPaise;
      // S4-1: the settlement credit SPLITS. Up to what the invoice still owes, the note reduces
      // the customer's bill. Anything beyond that is money owed BACK to them, which is a
      // LIABILITY, not a negative asset - so receivables land on zero instead of going negative
      // and hiding behind getReceivables' "outstanding > 0" filter.
      //
      // A paid-at-once (CASH) invoice has no open balance, so outstanding is 0: nothing to offset,
      // and the note's whole value is credit owed back (CUSTOMER_CREDITS). S25-2 (2): a note never
      // means money moved. Cash/Bank drops only when a refund is recorded, as its own document.
      const outstandingPaise =
        invoice.paymentAccount === "CASH"
          ? 0
          : Math.max(0, this.invoiceTotal(invoice) - this.invoiceCreditedPaise(invoice) - this.invoiceSettledPaise(invoice.id));
      const offsetPaise = Math.min(noteInclusivePaise, outstandingPaise);
      const refundablePaise = noteInclusivePaise - offsetPaise;
      const settlementLines: Array<JournalEntry["lines"][number]> = [];
      if (offsetPaise > 0) settlementLines.push({ account: this.invoiceSettlementAccount(invoice), debitPaise: 0, creditPaise: offsetPaise });
      if (refundablePaise > 0) settlementLines.push({ account: "CUSTOMER_CREDITS", debitPaise: 0, creditPaise: refundablePaise });
      const entry: JournalEntry = {
        id: `je-credit-note-${note.id}`,
        sourceId: invoice.id,
        description: `Credit note ${note.number} for invoice ${invoice.number}`,
        isReversal: false,
        lines: [
          ...sales,
          ...taxLines,
          ...roundOffLines,
          ...settlementLines,
        ],
      };
      const inventoryCost = this.restoreCreditNoteStock(note, invoice.projectId);
      // S11-4 / S11-20 / S11-21 (owner, 2026-11-18). A credit note may carry ITS OWN transaction
      // date, the day the goods came back, and then posts on that date, not on the day it is
      // finalized. The date is SPECIFIED by the owner, never guessed: a note saved with no date
      // keeps note_date NULL and posts on the day it is FINALIZED, exactly as S4-8 ruled, so
      // `note.noteDate ?? this.today()` below is load-bearing, not dead code.
      //
      // Why the date matters: two payments of 3,000 on 20 and 30 January and a freight note raised
      // 25 January and finalized 10 February. Finalize-date posting puts the note in February
      // although the goods came back in January. Given noteDate 25 January it posts in JANUARY
      // and February is untouched. created_at drives nothing here. A purchase return does this
      // with returnDate.
      //
      // Back-dating into an already-reported month rewrites that month's figures, so a date in
      // an earlier month is refused above unless the caller passes confirmBackdatedMonth. The
      // financial-year lock is separate and absolute: the posting door refuses a locked year
      // whatever was confirmed. Cancellation is unchanged: its reversal is dated today.
      const dims = {
        businessId: invoice.businessId,
        entryDate: note.noteDate ?? this.today(),
        ...projectDim(invoice.projectId),
      };
      this.insertJournalEntry(entry, dims);
      if (inventoryCost > 0) {
        this.insertJournalEntry({
          id: `je-credit-note-inventory-${note.id}`,
          sourceId: invoice.id,
          description: `Inventory returned for credit note ${note.number}`,
          lines: [{ account: "INVENTORY", debitPaise: inventoryCost, creditPaise: 0 }, { account: "COGS", debitPaise: 0, creditPaise: inventoryCost }],
          isReversal: false,
        }, dims);
      }
      // Persisted, never recomputed later: the walk sorts notes BEFORE payments on the same day,
      // so a walk that re-derived the split would disagree with the ledger whenever a payment and
      // a note share a date (pay 14,000 in the morning, credit 5,000 that afternoon - the books
      // say 1,000 offset, a recomputing walk would say 5,000).
      this.db.prepare("UPDATE credit_notes SET status = 'FINALIZED', refundable_paise = ?, round_off_paise = ? WHERE id = ?").run(refundablePaise, roundOffPaise, note.id);
      this.insertAuditEvent({ action: "credit_note.finalized", entityId: note.id, occurredAt: new Date().toISOString() });
      return entry;
    })();
  }

  /**
   * The date a credit note actually took effect: the date on its posted journal entry, set when
   * it was FINALIZED (S4-8). Never created_at, which is when the draft was saved - the gap
   * between the two is exactly what let a February note rewrite January.
   */
  private creditNoteEntryDate(creditNoteId: string): string {
    const row = this.db
      .prepare("SELECT entry_date FROM journal_entries WHERE id = ?")
      .get(`je-credit-note-${creditNoteId}`) as { entry_date: string } | undefined;
    if (row === undefined) {
      throw new RepositoryValidationError(`Credit note ${creditNoteId} has no posted entry to date from.`);
    }
    return row.entry_date;
  }

  /**
   * How much of a credit note has already been discharged - refunded in cash, or set against a
   * later invoice (S4-5). One figure for both routes, because they draw on the same pot.
   */
  private creditNoteDischargedPaise(creditNoteId: string): number {
    const refunded = this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM credit_note_refunds WHERE credit_note_id = ? AND cancelled_on IS NULL")
      .get(creditNoteId) as { total: number };
    const applied = this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM credit_note_applications WHERE credit_note_id = ? AND reversed_on IS NULL")
      .get(creditNoteId) as { total: number };
    return refunded.total + applied.total;
  }

  /** What a credit note is worth back to the customer, and how much of it is still undischarged. */
  public getCreditNoteBalance(creditNoteId: string): {
    refundablePaise: number;
    dischargedPaise: number;
    outstandingPaise: number;
  } {
    const row = this.db.prepare("SELECT refundable_paise, status FROM credit_notes WHERE id = ?").get(creditNoteId) as
      | { refundable_paise: number; status: CreditNote["status"] }
      | undefined;
    if (row === undefined) throw new RepositoryValidationError(`No credit note ${creditNoteId}.`);
    const dischargedPaise = this.creditNoteDischargedPaise(creditNoteId);
    // refundable_paise stays as the historical record of what the note was worth, but a CANCELLED
    // note owes nothing: its entries have been reversed, so the ledger carries none of it either.
    // Reporting the old figure would make this sub-ledger disagree with the books.
    const outstandingPaise = row.status === "CANCELLED" ? 0 : row.refundable_paise - dischargedPaise;
    return { refundablePaise: row.refundable_paise, dischargedPaise, outstandingPaise };
  }

  /**
   * Pay a credit note back to the customer in cash or from the bank (S4-1).
   *
   * Dr CUSTOMER_CREDITS / Cr CASH|BANK on the refund's OWN date, which is what makes S1-6 work:
   * the cash P&L falls in the month the money actually left, never in the month the goods came
   * back. Its own table, so the `CHECK IN ('CASH')` still on payments.payment_account - which
   * would otherwise make BANK unusable - is not in the way.
   */
  public recordCreditNoteRefund(input: {
    id: string;
    creditNoteId: string;
    amountPaise: number;
    refundedOn: string;
    /** Q12: confirm a refund dated in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** S21-3: confirm a refund dated on or before the opening date (it is counted twice unless the opening date moves). */
    confirmBeforeOpening?: boolean | undefined;
    /** The old CASH | BANK choice; still accepted. Same as `moneyAccount`; the two must agree. */
    paymentAccount?: "CASH" | "BANK" | undefined;
  } & MoneyFieldsInput): JournalEntry {
    return this.db.transaction(() => {
      const note = this.getCreditNote(input.creditNoteId);
      this.assertMasterActive("customer", this.getInvoice(note.invoiceId).customerId, "refund this credit note");
      if (note.status !== "FINALIZED") {
        throw new RepositoryValidationError("Only a finalized credit note can be refunded.");
      }
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("A refund must be a whole number of paise above zero.");
      }
      const invoice = this.getInvoice(note.invoiceId);
      // S21-2: no suggested account. The refund is recorded from the account the money really left.
      if (input.moneyAccount === undefined && input.paymentAccount === undefined) {
        throw new RepositoryValidationError("Pick the account the refund was paid from.");
      }
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(invoice.businessId).companyId, input, input.paymentAccount);
      // Validated as a real date, not merely string-compared: "garbage" sorts after every ISO
      // date, so it would clear the check below and land straight in entryDate.
      this.assertIsoDate("Refund date", input.refundedOn);
      const noteDate = this.creditNoteEntryDate(note.id);
      if (input.refundedOn < noteDate) {
        throw new RepositoryValidationError(`A refund cannot predate its credit note (${readableDate(noteDate)}).`);
      }
      this.assertOverlapConfirmed(invoice.businessId, input.refundedOn, input.confirmBeforeOpening);
      this.assertPostable(invoice.businessId, input.refundedOn, input.confirmBackdatedMonth, "refund", "record");
      const balance = this.getCreditNoteBalance(note.id);
      if (input.amountPaise > balance.outstandingPaise) {
        throw new RepositoryValidationError(
          `Credit note ${note.number} has ${formatRupees(balance.outstandingPaise)} left to give back; a refund of ${formatRupees(input.amountPaise)} exceeds it.`,
        );
      }
      const entry: JournalEntry = {
        // Deliberately NOT a `je-credit-note-` id: that prefix belongs to the note's own two
        // entries, which the cash-view walk matches by exact id.
        id: `je-refund-${input.id}`,
        sourceId: invoice.id,
        description: `Refund of credit note ${note.number}`,
        isReversal: false,
        lines: [
          { account: "CUSTOMER_CREDITS", debitPaise: input.amountPaise, creditPaise: 0 },
          { account: money.moneyAccount, debitPaise: 0, creditPaise: input.amountPaise },
        ],
      };
      this.insertJournalEntry(entry, {
        businessId: invoice.businessId,
        entryDate: input.refundedOn,
        ...projectDim(invoice.projectId),
      });
      this.db
        .prepare(
          "INSERT INTO credit_note_refunds (id, credit_note_id, amount_paise, refunded_on, payment_account, created_at, money_account, payment_mode, payment_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(
          input.id, note.id, input.amountPaise, input.refundedOn, legacyAccountFor(this.db, money.moneyAccount), new Date().toISOString(),
          money.moneyAccount, money.paymentMode, money.paymentReference,
        );
      this.insertAuditEvent({ action: "credit_note.refunded", entityId: input.id, occurredAt: new Date().toISOString() });
      return entry;
    })();
  }

  /**
   * A2 slice 2: "Return and refund now" at the counter. One action for a paid-at-once (CASH) sale:
   * the credit note, finalized, and the refund of its whole value, both dated `noteDate`.
   *
   * It composes saveCreditNote -> finalizeCreditNote -> recordCreditNoteRefund inside ONE outer
   * transaction (the inner ones nest as savepoints), so a refusal anywhere leaves nothing behind:
   * no draft note, no entry, no audit event. The refund account is checked first (S21-2: the user
   * always picks it). On a credit invoice the note first reduces what is owed, so the counter
   * action does not apply there.
   */
  public returnAndRefundNow(input: {
    id: string;
    invoiceId: string;
    reason: string;
    noteDate: string;
    number?: string | undefined;
    lines: NewCreditNote["lines"];
    refundId: string;
    paymentAccount?: "CASH" | "BANK" | undefined;
    confirmBackdatedMonth?: boolean | undefined;
    confirmBeforeOpening?: boolean | undefined;
  } & MoneyFieldsInput): { creditNoteId: string; refundId: string; noteEntry: JournalEntry; refundEntry: JournalEntry } {
    return this.db.transaction(() => {
      if (this.db.prepare("SELECT 1 FROM invoices WHERE id = ?").get(input.invoiceId) === undefined) {
        throw new RepositoryValidationError(`No invoice ${input.invoiceId}.`);
      }
      const invoice = this.getInvoice(input.invoiceId);
      if (invoice.paymentAccount !== "CASH") {
        throw new RepositoryValidationError("This sale was on credit: make the credit note, then refund what is left.");
      }
      if (input.moneyAccount === undefined && input.paymentAccount === undefined) {
        throw new RepositoryValidationError("Pick the account the refund was paid from.");
      }
      this.assertIsoDate("Credit note date", input.noteDate);
      const history = {
        ...(input.confirmBackdatedMonth === undefined ? {} : { confirmBackdatedMonth: input.confirmBackdatedMonth }),
        ...(input.confirmBeforeOpening === undefined ? {} : { confirmBeforeOpening: input.confirmBeforeOpening }),
      };
      this.saveCreditNote({
        id: input.id, invoiceId: input.invoiceId, reason: input.reason, noteDate: input.noteDate,
        status: "DRAFT", lines: input.lines, ...(input.number === undefined ? {} : { number: input.number }),
      });
      const noteEntry = this.finalizeCreditNote(input.id, history);
      const refundable = this.getCreditNoteBalance(input.id).outstandingPaise;
      const refundEntry = this.recordCreditNoteRefund({
        id: input.refundId, creditNoteId: input.id, amountPaise: refundable, refundedOn: input.noteDate,
        paymentAccount: input.paymentAccount, moneyAccount: input.moneyAccount,
        paymentMode: input.paymentMode, paymentReference: input.paymentReference, ...history,
      });
      this.insertAuditEvent({
        action: "credit_note.returned_and_refunded", entityId: input.id, occurredAt: new Date().toISOString(),
        afterValues: { refundId: input.refundId },
      });
      return { creditNoteId: input.id, refundId: input.refundId, noteEntry, refundEntry };
    })();
  }

  /**
   * A2 - cancel a credit-note refund by reversal. The money goes back to being owed to the customer.
   *
   * The row and its entry stay; a reversing entry is posted beside it dated TODAY (as cancelPayment),
   * so a month already reported never moves. The `-reversal` id lets the bank-line guard and
   * reconciliation pair the two entries.
   */
  public cancelCreditNoteRefund(refundId: string, reason?: string): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare("SELECT id, credit_note_id, refunded_on, cancelled_on FROM credit_note_refunds WHERE id = ?")
        .get(refundId) as { id: string; credit_note_id: string; refunded_on: string; cancelled_on: string | null } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`No refund ${refundId}.`);
      if (row.cancelled_on !== null) {
        throw new RepositoryValidationError(`This refund was already cancelled on ${readableDate(row.cancelled_on)}.`);
      }
      const note = this.getCreditNote(row.credit_note_id);
      const invoice = this.getInvoice(note.invoiceId);
      this.assertMasterActive("customer", invoice.customerId, "cancel this refund");
      const originalId = `je-refund-${row.id}`;
      assertNotOnBankLine(this.db, originalId, "This refund");
      const cancelledOn = this.today();
      if (cancelledOn < row.refunded_on) {
        throw new RepositoryValidationError(`This refund is dated ${readableDate(row.refunded_on)}; it can be cancelled from that date.`);
      }
      assertPeriodOpen(this.db, invoice.businessId, cancelledOn);
      const reversal = this.reversalOfPostedEntry(
        originalId, `${originalId}-reversal`, invoice.id, `Cancellation of refund of credit note ${note.number}`,
      );
      this.insertJournalEntry(reversal, { businessId: invoice.businessId, entryDate: cancelledOn, ...projectDim(invoice.projectId) });
      const trimmed = reason === undefined ? "" : reason.trim();
      this.db
        .prepare("UPDATE credit_note_refunds SET cancelled_on = ?, cancellation_reason = ?, reversal_entry_id = ? WHERE id = ?")
        .run(cancelledOn, trimmed === "" ? null : trimmed, reversal.id, row.id);
      this.insertAuditEvent({
        action: "credit_note.refund_cancelled", entityId: row.id, occurredAt: new Date().toISOString(),
        ...(trimmed === "" ? {} : { reason: trimmed }),
      });
      return reversal;
    })();
  }

  /** The refunds paid on a credit note, oldest first, cancelled ones included and marked. */
  public listCreditNoteRefunds(creditNoteId: string): readonly RefundRecord[] {
    return this.refundRecords("credit_note_refunds", "credit_note_id", creditNoteId);
  }

  private refundRecords(
    table: "credit_note_refunds" | "supplier_refunds" | "opening_customer_credit_refunds" | "opening_supplier_credit_receipts",
    parentColumn: string,
    parentId: string,
    dateColumn: "refunded_on" | "received_on" = "refunded_on",
  ): readonly RefundRecord[] {
    const moneyColumn = dateColumn === "refunded_on" && !table.startsWith("opening_") ? "COALESCE(money_account, payment_account)" : "money_account";
    const rows = this.db
      .prepare(
        `SELECT id, amount_paise, ${dateColumn} AS refunded_on, ${moneyColumn} AS money_account,
                payment_mode, payment_reference, cancelled_on, cancellation_reason
           FROM ${table} WHERE ${parentColumn} = ? ORDER BY ${dateColumn}, rowid`,
      )
      .all(parentId) as Array<{
        id: string; amount_paise: number; refunded_on: string; money_account: string;
        payment_mode: string | null; payment_reference: string | null; cancelled_on: string | null; cancellation_reason: string | null;
      }>;
    return rows.map((r): RefundRecord => ({
      id: r.id, amountPaise: r.amount_paise, date: r.refunded_on, moneyAccount: r.money_account,
      paymentMode: r.payment_mode, paymentReference: r.payment_reference,
      cancelledOn: r.cancelled_on, cancellationReason: r.cancellation_reason,
    }));
  }

  /**
   * Set a credit note against a LATER invoice instead of refunding it (S4-5).
   *
   * Dr CUSTOMER_CREDITS / Cr RECEIVABLES on the application's own date. For the target invoice
   * this is a settlement exactly like cash, which is why invoiceSettledPaise counts it: it caps
   * further payments, it keeps the invoice off the receivables list, and it blocks cancellation.
   * Per S1-6 the reduction is recognised when the credit is USED, not when the note was raised.
   * A use can be undone by reversal: see unapplyCreditNote.
   */
  public applyCreditNote(input: {
    id: string;
    creditNoteId: string;
    invoiceId: string;
    amountPaise: number;
    appliedOn: string;
    /** Q12: confirm an application dated in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** S21-3: confirm an application dated on or before the opening date. */
    confirmBeforeOpening?: boolean | undefined;
  }): JournalEntry {
    return this.db.transaction(() => {
      const note = this.getCreditNote(input.creditNoteId);
      this.assertMasterActive("customer", this.getInvoice(note.invoiceId).customerId, "apply this credit note");
      this.assertMasterActive("customer", this.getInvoice(input.invoiceId).customerId, "apply a credit note to its invoice");
      if (note.status !== "FINALIZED") {
        throw new RepositoryValidationError("Only a finalized credit note can be applied.");
      }
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("An applied credit must be a whole number of paise above zero.");
      }
      if (input.invoiceId === note.invoiceId) {
        throw new RepositoryValidationError(
          "A credit note cannot be applied to its own invoice: whatever it could take off that bill it already has.",
        );
      }
      const source = this.getInvoice(note.invoiceId);
      const target = this.getInvoice(input.invoiceId);
      if (target.status !== "FINALIZED") {
        throw new RepositoryValidationError("A credit can only be applied to a finalized invoice.");
      }
      if (target.paymentAccount !== "RECEIVABLES") {
        throw new RepositoryValidationError("A credit can only be applied to a receivable invoice.");
      }
      // The credit belongs to one customer; applying it to another would move money between two
      // people's accounts with nothing to show for it.
      if (target.customerId !== source.customerId) {
        throw new RepositoryValidationError("A credit can only be applied to an invoice for the same customer.");
      }
      // Entry dimensions are per entry, so a cross-business application would credit one
      // business's receivables against another's liability and misstate both in a filtered report.
      if (target.businessId !== source.businessId) {
        throw new RepositoryValidationError("A credit can only be applied to an invoice in the same business.");
      }
      this.assertIsoDate("Application date", input.appliedOn);
      const noteDate = this.creditNoteEntryDate(note.id);
      if (input.appliedOn < noteDate) {
        throw new RepositoryValidationError(`A credit cannot be applied before its credit note (${readableDate(noteDate)}).`);
      }
      const targetDate = target.invoiceDate ?? noteDate;
      if (input.appliedOn < targetDate) {
        throw new RepositoryValidationError(`A credit cannot be applied before the invoice it settles (${readableDate(targetDate)}).`);
      }
      this.assertOverlapConfirmed(target.businessId, input.appliedOn, input.confirmBeforeOpening);
      this.assertPostable(target.businessId, input.appliedOn, input.confirmBackdatedMonth, "credit application", "apply");
      const balance = this.getCreditNoteBalance(note.id);
      if (input.amountPaise > balance.outstandingPaise) {
        throw new RepositoryValidationError(
          `Credit note ${note.number} has ${formatRupees(balance.outstandingPaise)} left to give back; applying ${formatRupees(input.amountPaise)} exceeds it.`,
        );
      }
      const targetOutstandingPaise = this.invoiceOutstandingPaise(target);
      if (input.amountPaise > targetOutstandingPaise) {
        throw new RepositoryValidationError(
          `Invoice ${target.number} only owes ${formatRupees(targetOutstandingPaise)}; applying ${formatRupees(input.amountPaise)} would take it past settled.`,
        );
      }
      // S5-11: journal dimensions are per ENTRY, so one entry cannot carry two projects. When the
      // note's project and the invoice's project differ, post TWO single-project entries that meet in
      // INTER_PROJECT_CLEARING, so CUSTOMER_CREDITS nets to zero inside the project that created it and
      // RECEIVABLES nets inside the project whose invoice was settled. Untagged counts as different
      // from tagged (null vs non-null splits); null vs null, or the same project, stays ONE entry.
      // `?? null` first: a missing project may read back as undefined or null, and they are the same.
      const sourceProject = source.projectId ?? null;
      const targetProject = target.projectId ?? null;
      const description = `Credit note ${note.number} applied to invoice ${target.number}`;
      // None of these ids may begin `je-credit-note-`: that prefix belongs to a note's own two
      // entries, which the cash-view walk matches by exact id and which invoiceCreditedPaise sums
      // by prefix. They are sourced at the TARGET invoice, whose receivable they settle.
      let entry: JournalEntry;
      if (sourceProject === targetProject) {
        entry = {
          id: `je-credit-apply-${input.id}`,
          sourceId: target.id,
          description,
          isReversal: false,
          lines: [
            { account: "CUSTOMER_CREDITS", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "RECEIVABLES", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        this.insertJournalEntry(entry, {
          businessId: target.businessId,
          entryDate: input.appliedOn,
          ...projectDim(target.projectId),
        });
      } else {
        const sourceEntry: JournalEntry = {
          id: `je-credit-apply-${input.id}-source`,
          sourceId: target.id,
          description,
          isReversal: false,
          lines: [
            { account: "CUSTOMER_CREDITS", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "INTER_PROJECT_CLEARING", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        entry = {
          id: `je-credit-apply-${input.id}-target`,
          sourceId: target.id,
          description,
          isReversal: false,
          lines: [
            { account: "INTER_PROJECT_CLEARING", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "RECEIVABLES", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        this.insertJournalEntry(sourceEntry, {
          businessId: target.businessId,
          entryDate: input.appliedOn,
          ...projectDim(source.projectId),
        });
        this.insertJournalEntry(entry, {
          businessId: target.businessId,
          entryDate: input.appliedOn,
          ...projectDim(target.projectId),
        });
      }
      this.db
        .prepare(
          "INSERT INTO credit_note_applications (id, credit_note_id, invoice_id, amount_paise, applied_on, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(input.id, note.id, target.id, input.amountPaise, input.appliedOn, new Date().toISOString());
      this.insertAuditEvent({ action: "credit_note.applied", entityId: input.id, occurredAt: new Date().toISOString() });
      return entry;
    })();
  }

  /**
   * A2: undo a use of a credit note on another invoice. Correction by REVERSAL, never deletion: the
   * posting(s) are negated on `reversedOn` with the same business and project, the row is marked, and
   * the credit is free to use, refund or cancel again. The invoice owes that amount again from the
   * undo date; the month the credit was used never moves.
   */
  public unapplyCreditNote(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined }): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare("SELECT id, credit_note_id, invoice_id, applied_on, reversed_on FROM credit_note_applications WHERE id = ?")
        .get(input.id) as { id: string; credit_note_id: string; invoice_id: string; applied_on: string; reversed_on: string | null } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`No credit-note application ${input.id}.`);
      if (row.reversed_on !== null) {
        throw new RepositoryValidationError(`This credit use was already undone on ${readableDate(row.reversed_on)}.`);
      }
      const note = this.getCreditNote(row.credit_note_id);
      const target = this.getInvoice(row.invoice_id);
      this.assertMasterActive("customer", target.customerId, "undo this credit use");
      this.assertIsoDate("Undo date", input.reversedOn);
      if (input.reversedOn < row.applied_on) {
        throw new RepositoryValidationError(`The undo date cannot be before the credit was used (${readableDate(row.applied_on)}).`);
      }
      this.assertPostable(target.businessId, input.reversedOn, input.confirmBackdatedMonth, "undo", "record");
      const base = `je-credit-apply-${row.id}`;
      const single = this.db.prepare("SELECT id FROM journal_entries WHERE id = ?").get(base) as { id: string } | undefined;
      // Ids deliberately do not end "-reversal": the cash-view walk reads that suffix as a document's own cancellation.
      const pairs: Array<{ original: string; reversalId: string }> =
        single !== undefined
          ? [{ original: base, reversalId: `je-credit-unapply-${row.id}` }]
          : [
              { original: `${base}-source`, reversalId: `je-credit-unapply-${row.id}-source` },
              { original: `${base}-target`, reversalId: `je-credit-unapply-${row.id}-target` },
            ];
      let result: JournalEntry | undefined;
      for (const p of pairs) {
        const posted = this.db
          .prepare("SELECT business_id, project_id FROM journal_entries WHERE id = ?")
          .get(p.original) as { business_id: string; project_id: string | null } | undefined;
        if (posted === undefined) throw new RepositoryValidationError(`This credit use has no posting to undo.`);
        const reversal = this.reversalOfPostedEntry(
          p.original, p.reversalId, target.id, `Undo: credit note ${note.number} applied to invoice ${target.number}`,
        );
        this.insertJournalEntry(reversal, { businessId: posted.business_id, entryDate: input.reversedOn, ...projectDim(posted.project_id ?? undefined) });
        result = reversal;
      }
      const final = result as JournalEntry;
      this.db
        .prepare("UPDATE credit_note_applications SET reversed_on = ?, reversal_entry_id = ? WHERE id = ?")
        .run(input.reversedOn, final.id, row.id);
      this.insertAuditEvent({ action: "credit_note.application_undone", entityId: row.id, occurredAt: new Date().toISOString() });
      return final;
    })();
  }

  /** The uses of a credit note on other invoices, oldest first, undone ones included and marked. */
  public listCreditNoteApplications(creditNoteId: string): readonly CreditApplicationRecord[] {
    return (
      this.db
        .prepare(
          "SELECT id, invoice_id, amount_paise, applied_on, reversed_on FROM credit_note_applications WHERE credit_note_id = ? ORDER BY applied_on, rowid",
        )
        .all(creditNoteId) as Array<{ id: string; invoice_id: string; amount_paise: number; applied_on: string; reversed_on: string | null }>
    ).map((r) => ({ id: r.id, invoiceId: r.invoice_id, amountPaise: r.amount_paise, appliedOn: r.applied_on, reversedOn: r.reversed_on }));
  }

  /**
   * Undo a finalized credit note (S4-1). Until this existed, `CreditNoteStatus.CANCELLED` was a
   * value nothing ever set, so a note could never be undone - and because an invoice carrying a
   * note cannot be cancelled either, one mistaken note froze that invoice for good.
   *
   * Correction by REVERSAL, never deletion: both of the note entries are negated on today date
   * and the restored stock goes back out. Nothing earlier is rewritten, so a month already
   * reported stays exactly as it was (S1-6).
   */
  public cancelCreditNote(creditNoteId: string): JournalEntry {
    return this.db.transaction(() => {
      const note = this.getCreditNote(creditNoteId);
      if (note.status !== "FINALIZED") {
        throw new RepositoryValidationError("Only a finalized credit note can be cancelled.");
      }
      const invoice = this.getInvoice(note.invoiceId);
      this.assertDocumentMastersActive({ customerId: invoice.customerId, projectId: invoice.projectId, lines: note.lines }, "cancel this credit note");
      const balance = this.getCreditNoteBalance(note.id);
      if (balance.dischargedPaise > 0) {
        throw new RepositoryValidationError(
          `Credit note ${note.number} has ${formatRupees(balance.dischargedPaise)} already refunded or applied to another invoice. Cancelling it would leave that money unaccounted for, and the way back is to cancel the refund or undo the use first.`,
        );
      }
      // NEWEST FIRST, and newest means LAST FINALIZED - never last drafted. Each note split was
      // worked out against the balance outstanding AT THE MOMENT IT WAS FINALIZED, so that is the
      // order the splits depend on. created_at is set when the DRAFT is saved, and the two orders
      // come apart the moment anyone drafts two notes and finalizes them the other way round:
      // the guard then refuses the note finalized last and waves through the one whose split
      // everything else was measured against, leaving RECEIVABLES and CUSTOMER_CREDITS on one
      // invoice carrying figures the surviving notes no longer justify - exactly the state this
      // guard exists to prevent. journal_lines.id is INTEGER PRIMARY KEY AUTOINCREMENT, so the
      // first line of a note value entry is a strictly monotonic stamp of when it posted.
      const latest = this.db
        .prepare(
          `SELECT cn.id, cn.number,
                  (SELECT MIN(jl.id) FROM journal_lines jl
                    WHERE jl.journal_entry_id = 'je-credit-note-' || cn.id) AS posted_seq
             FROM credit_notes cn
            WHERE cn.invoice_id = ? AND cn.status = 'FINALIZED' AND cn.before_opening = 0
            ORDER BY posted_seq DESC
            LIMIT 1`,
        )
        .get(note.invoiceId) as { id: string; number: string } | undefined;
      if (latest !== undefined && latest.id !== note.id) {
        throw new RepositoryValidationError(
          `Credit note ${note.number} is not the latest on invoice ${invoice.number}: cancel ${latest.number} first. Each note was split against what was outstanding when it was finalized, so undoing an earlier one first would leave the later splits wrong.`,
        );
      }

      // The stock this note put back has to still be there to go out again. If it has since been
      // sold on, cancelling would drive the item negative.
      const restored = this.db
        .prepare(
          "SELECT item_id, quantity_delta, unit_cost_paise FROM stock_movements WHERE source_id = ? AND movement_type = 'SALE_REVERSAL' ORDER BY rowid",
        )
        .all(note.id) as Array<{ item_id: string; quantity_delta: number; unit_cost_paise: number }>;
      // D5: the note's OWN lot (this note, this cost) must still be on hand - total stock is not
      // enough, because the going-out below takes that lot and nothing else.
      const neededByLot = new Map<string, { itemId: string; unitCostPaise: number; quantity: number }>();
      for (const row of restored) {
        const key = `${row.item_id}|${row.unit_cost_paise}`;
        const lot = neededByLot.get(key) ?? { itemId: row.item_id, unitCostPaise: row.unit_cost_paise, quantity: 0 };
        lot.quantity += row.quantity_delta;
        neededByLot.set(key, lot);
      }
      for (const lot of neededByLot.values()) {
        const onHand = this.getStockLayers(lot.itemId)
          .filter((layer) => layer.sourceId === note.id && layer.unitCostPaise === lot.unitCostPaise)
          .reduce((sum, layer) => sum + layer.quantity, 0);
        if (onHand < lot.quantity) {
          throw new RepositoryValidationError(
            `Cancelling credit note ${note.number} needs ${lot.quantity} of ${this.itemLabel(lot.itemId)} back, but only ${onHand} of the returned goods are still on hand: they have already gone out again.`,
          );
        }
      }
      for (const row of restored) {
        this.insertStockMovement({
          itemId: row.item_id,
          sourceId: note.id,
          movementType: "SALE",
          quantityDelta: -row.quantity_delta,
          unitCostPaise: row.unit_cost_paise,
          ...projectDim(invoice.projectId),
        });
      }

      const dims = { businessId: invoice.businessId, entryDate: this.today(), ...projectDim(invoice.projectId) };
      const reverse = (sourceEntryId: string, id: string, description: string): JournalEntry | undefined => {
        const lines = this.db
          .prepare("SELECT account, debit_paise, credit_paise, tax_rate_basis_points FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
          .all(sourceEntryId) as Array<{ account: string; debit_paise: number; credit_paise: number; tax_rate_basis_points: number | null }>;
        if (lines.length === 0) return undefined;
        return {
          id,
          sourceId: invoice.id,
          description,
          isReversal: true,
          lines: lines.map((line) => withRateTag({
            account: line.account,
            debitPaise: line.credit_paise,
            creditPaise: line.debit_paise,
          }, line.tax_rate_basis_points)),
        };
      };
      // These ids keep the `je-credit-note-` prefix deliberately. invoiceCreditedPaise sums that
      // prefix against the settlement account, so the reversal nets this note credit back to zero
      // there with no special case - which is precisely what frees the invoice to be cancelled.
      const valueReversal = reverse(
        `je-credit-note-${note.id}`,
        `je-credit-note-cancel-${note.id}`,
        `Cancellation of credit note ${note.number}`,
      );
      if (valueReversal === undefined) {
        throw new Error(`Credit note ${note.id} is finalized but has no journal entry to reverse.`);
      }
      this.insertJournalEntry(valueReversal, dims);
      const stockReversal = reverse(
        `je-credit-note-inventory-${note.id}`,
        `je-credit-note-cancel-inventory-${note.id}`,
        `Stock sent out again for cancelled credit note ${note.number}`,
      );
      if (stockReversal !== undefined) this.insertJournalEntry(stockReversal, dims);

      this.db.prepare("UPDATE credit_notes SET status = 'CANCELLED' WHERE id = ?").run(note.id);
      this.insertAuditEvent({ action: "credit_note.cancelled", entityId: note.id, occurredAt: new Date().toISOString() });
      return valueReversal;
    })();
  }

  public listCreditNotes(filter: { invoiceId?: string; status?: CreditNote["status"]; customerId?: string; businessId?: string; projectId?: string } = {}): readonly CreditNoteSummary[] {
    const conditions: string[] = [];
    const params: string[] = [];
    if (filter.invoiceId !== undefined) { conditions.push("cn.invoice_id = ?"); params.push(filter.invoiceId); }
    if (filter.customerId !== undefined) { conditions.push("i.customer_id = ?"); params.push(filter.customerId); }
    if (filter.businessId !== undefined) { conditions.push("i.business_id = ?"); params.push(filter.businessId); }
    // A credit note belongs to the project of the invoice it is linked to.
    if (filter.projectId !== undefined) { conditions.push("i.project_id = ?"); params.push(filter.projectId); }
    if (filter.status !== undefined) { conditions.push("cn.status = ?"); params.push(filter.status); }
    const where = conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`;
    const rows = this.db.prepare(
      `SELECT cn.id, cn.invoice_id, i.number AS invoice_number, cn.number, cn.reason, cn.status, cn.created_at,
              cn.before_opening, cn.round_off_paise
         FROM credit_notes cn JOIN invoices i ON i.id = cn.invoice_id
         ${where}
         ORDER BY cn.created_at DESC, cn.id DESC`,
    ).all(...params) as Array<{
      id: string; invoice_id: string; invoice_number: string; number: string; reason: string;
      status: CreditNote["status"]; created_at: string; before_opening: number; round_off_paise: number;
    }>;
    return rows.map((row) => {
      const note = this.getCreditNote(row.id);
      const subtotalPaise = note.lines.reduce((sum, line) => sum + line.quantity * line.unitPricePaise, 0) + settlementTotalPaise(note.subscriptionSettlements);
      // A note that was posted shows the tax actually POSTED (clamped, swept on completion); a draft
      // (or a history note) shows what it would charge, each line at its own rate, per rate group.
      const posted = this.db.prepare(
        `SELECT COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS tax
           FROM journal_lines jl WHERE jl.journal_entry_id = ? AND jl.account LIKE 'OUTPUT_%'`,
      ).get(`je-credit-note-${row.id}`) as { tax: number };
      const hasEntry = this.db.prepare("SELECT 1 FROM journal_entries WHERE id = ?").get(`je-credit-note-${row.id}`) !== undefined;
      const taxPaise = hasEntry ? posted.tax : this.creditNoteWouldTax(this.getInvoice(row.invoice_id), note.lines);
      return {
        id: row.id,
        invoiceId: row.invoice_id,
        invoiceNumber: row.invoice_number,
        number: row.number,
        reason: row.reason,
        status: row.status,
        createdAt: row.created_at,
        beforeOpening: row.before_opening === 1,
        subtotalPaise,
        taxPaise,
        roundOffPaise: row.round_off_paise,
        totalPaise: subtotalPaise + taxPaise + row.round_off_paise,
      };
    });
  }

  /**
   * READ ONLY. Adds the words a printed "previous subscription balance" row needs to each settlement:
   * the number of the invoice the settled line is on and the magazine's name (the line's description when it has no item).
   */
  public labelSettlements(settlements: readonly SubscriptionSettlement[]): Array<SubscriptionSettlement & { invoiceNumber: string; itemName: string }> {
    const stmt = this.db.prepare(
      `SELECT i.number AS number, COALESCE(it.name, l.description) AS name
         FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id LEFT JOIN items it ON it.id = l.item_id WHERE l.id = ?`,
    );
    return settlements.map((s) => {
      const found = stmt.get(s.invoiceLineId) as { number: string; name: string } | undefined;
      return { ...s, invoiceNumber: found?.number ?? "", itemName: found?.name ?? "" };
    });
  }

  public getCreditNote(creditNoteId: string): CreditNote {
    const row = this.db.prepare("SELECT id, invoice_id, number, reason, status, note_date, before_opening, round_off_paise FROM credit_notes WHERE id = ?")
      .get(creditNoteId) as { id: string; invoice_id: string; number: string; reason: string; status: CreditNote["status"]; note_date: string | null; before_opening: number; round_off_paise: number } | undefined;
    if (row === undefined) throw new RepositoryNotFoundError(`Credit note ${creditNoteId} was not found.`, creditNoteId);
    const lines = this.db.prepare("SELECT item_id, description, quantity, unit_price_paise, tax_rate_basis_points, invoice_line_id FROM credit_note_lines WHERE credit_note_id = ? ORDER BY id")
      .all(creditNoteId) as Array<{ item_id: string | null; description: string; quantity: number; unit_price_paise: number; tax_rate_basis_points: number | null; invoice_line_id: number | null }>;
    const settlementRows = readSettlements(this.db, "CREDIT_NOTE", creditNoteId);
    return {
      id: row.id, invoiceId: row.invoice_id, number: row.number, reason: row.reason,
      ...(row.note_date === null ? {} : { noteDate: row.note_date }), status: row.status,
      beforeOpening: row.before_opening === 1,
      roundOffPaise: row.round_off_paise,
      ...(settlementRows.length === 0 ? {} : { subscriptionSettlements: this.labelSettlements(settlementRows) }),
      lines: lines.map((line) => ({
        ...(line.item_id === null ? {} : { itemId: line.item_id }), description: line.description, quantity: line.quantity, unitPricePaise: line.unit_price_paise,
        ...(line.tax_rate_basis_points === null ? {} : { taxRateBasisPoints: line.tax_rate_basis_points }),
        ...(line.invoice_line_id === null ? {} : { invoiceLineId: line.invoice_line_id }),
      })),
    };
  }

  /** S17-8: the invoices made from a quotation (those whose source_quotation_id is it), oldest first. */
  private convertedInvoiceIdsOf(quotationId: string): string[] {
    return (this.db
      .prepare("SELECT id FROM invoices WHERE source_quotation_id = ? ORDER BY created_at, rowid")
      .all(quotationId) as Array<{ id: string }>).map((r) => r.id);
  }

  public getInvoice(invoiceId: string): Invoice & MoneyFields {
    const row = this.db
      .prepare("SELECT * FROM invoices WHERE id = ?")
      .get(invoiceId) as InvoiceRow | undefined;
    if (row === undefined) {
      throw new RepositoryNotFoundError(`Invoice ${invoiceId} was not found.`, invoiceId);
    }

    const lines = this.db
      .prepare(
        "SELECT id, item_id, description, quantity, unit_price_paise, tax_rate_basis_points, copies_per_issue, issues, frequency_snapshot FROM invoice_lines WHERE invoice_id = ? ORDER BY id",
      )
      .all(invoiceId) as InvoiceLineRow[];
    const readLines = lines.map((line): InvoiceLine => ({
      ...(line.id === undefined ? {} : { id: line.id }),
      ...(line.item_id === null ? {} : { itemId: line.item_id }),
      description: line.description,
      quantity: line.quantity,
      unitPricePaise: line.unit_price_paise,
      ...(line.tax_rate_basis_points === null || line.tax_rate_basis_points === undefined ? {} : { taxRateBasisPoints: line.tax_rate_basis_points }),
      ...(line.copies_per_issue === null || line.copies_per_issue === undefined ? {} : { copiesPerIssue: line.copies_per_issue }),
      ...(line.issues === null || line.issues === undefined ? {} : { issues: line.issues }),
      ...(line.frequency_snapshot === null || line.frequency_snapshot === undefined ? {} : { frequencySnapshot: line.frequency_snapshot }),
    }));
    const settlements = readSettlements(this.db, "INVOICE", invoiceId);
    // I-Q5 / call (g): a finalized (or cancelled) invoice carries the round-off STORED when it was
    // finalized and never recomputed (I-Q10); a draft or quotation shows what finalizing would store.
    let roundOffPaise = row.round_off_paise;
    // A subscription invoice is never rounded (it must credit Unearned Revenue exactly).
    if ((row.status === "DRAFT" || row.status === "QUOTATION") && row.subscription_from == null) {
      try {
        roundOffPaise = invoiceTotalsFor({
          id: row.id, number: row.number, businessId: row.business_id, customerId: row.customer_id,
          discountPaise: row.discount_paise, extraChargePaise: row.extra_charge_paise,
          taxType: row.tax_type ?? "NONE", taxRateBasisPoints: row.tax_rate_basis_points,
          lines: readLines, paymentAccount: row.payment_account, status: row.status,
          ...(settlements.length === 0 ? {} : { subscriptionSettlements: settlements }),
        }).roundOffPaise;
      } catch {
        roundOffPaise = 0; // an invalid draft cannot be totalled; finalizing it says why
      }
    }
    return {
      id: row.id,
      number: row.number,
      businessId: row.business_id,
      customerId: row.customer_id,
      invoiceDate: row.invoice_date ?? new Date().toISOString(),
      ...(row.due_date === null ? {} : { dueDate: row.due_date }),
      discountPaise: row.discount_paise,
      extraChargePaise: row.extra_charge_paise,
      ...(row.notes === null ? {} : { notes: row.notes }),
      ...(row.payment_terms === null ? {} : { paymentTerms: row.payment_terms }),
      taxType: row.tax_type ?? "NONE",
      taxRateBasisPoints: row.tax_rate_basis_points,
      roundOffPaise,
      ...(row.converted_invoice_id === null ? {} : { convertedInvoiceId: row.converted_invoice_id }),
      sourceQuotationId: row.source_quotation_id ?? null,
      ...(row.status === "QUOTATION" ? { convertedInvoiceIds: this.convertedInvoiceIdsOf(row.id) } : {}),
      ...(row.subscription_from == null ? {} : { subscriptionFrom: row.subscription_from }),
      ...(row.subscription_to == null ? {} : { subscriptionTo: row.subscription_to }),
      ...(row.project_id === null ? {} : { projectId: row.project_id }),
      ...(row.buyer_name === null ? {} : { buyerName: row.buyer_name }),
      ...(row.buyer_contact === null ? {} : { buyerContact: row.buyer_contact }),
      paymentAccount: row.payment_account,
      moneyAccount: row.money_account,
      paymentMode: row.payment_mode,
      paymentReference: row.payment_reference,
      status: row.status,
      beforeOpening: row.before_opening === 1,
      lines: readLines,
      ...(settlements.length === 0 ? {} : { subscriptionSettlements: settlements }),
    };
  }

  // ===========================================================================================
  // S21-3 (QuickBooks-style posting): EVERY document and payment posts, whatever its date. Nothing is
  // ever "kept as history". When something is dated on or before the business's opening date it would
  // be counted twice beside the opening balances, so the door asks for `confirmBeforeOpening` first.
  // The user moves the opening date back and re-enters the opening balances by hand; the app never
  // adjusts an opening balance itself. `openingDateOf` is the ONE place that decides the date.
  // ===========================================================================================

  /** The business's ONE opening date: the as-at of its live (un-reversed) opening sets (S21-2, RB-2). */
  public openingDateOf(businessId: string): string | undefined {
    const dates = [
      ...this.getOpeningBalances(businessId).filter((s) => s.reversedAt === null).map((s) => s.asAt),
      ...this.listOpeningCustomerBalances(businessId).filter((s) => s.reversedAt === null).map((s) => s.asAt),
      ...this.listOpeningSupplierBalances(businessId).filter((s) => s.reversedAt === null).map((s) => s.asAt),
      // FIX-3c: a business whose only opening set is a credit (customer in credit / supplier in debit) still has an opening date.
      ...this.listOpeningCustomerCredits(businessId).filter((s) => s.reversedAt === null).map((s) => s.asAt),
      ...this.listOpeningSupplierCredits(businessId).filter((s) => s.reversedAt === null).map((s) => s.asAt),
    ];
    // Saving a set refuses a different date, so every live set shares one; the earliest is the safe read.
    return dates.reduce<string | undefined>((first, d) => (first === undefined || d < first ? d : first), undefined);
  }

  /** True when `date` is on or before the business's opening date. No live opening set: no rule applies. */
  public isBeforeOpening(businessId: string, date: string): boolean {
    const opening = this.openingDateOf(businessId);
    return opening !== undefined && date.slice(0, 10) <= opening;
  }

  /**
   * Q12. Financial-year lock FIRST (absolute), then the back-dated-month confirm.
   */
  private assertPostable(businessId: string, date: string, confirmed: boolean | undefined, noun: string, verb: string): void {
    assertPeriodOpen(this.db, businessId, date);
    assertBackdatedConfirmed(this.db, date, confirmed, noun, verb);
  }

  /**
   * S21-3: something dated on or before the opening date still POSTS, but the opening balances already
   * include everything up to that date, so it is counted twice unless the user moves the opening date
   * back. Refuse until the caller confirms. No live opening set: no rule applies.
   */
  private assertOverlapConfirmed(businessId: string, date: string, confirmed: boolean | undefined): void {
    const opening = this.openingDateOf(businessId);
    const day = date.slice(0, 10);
    if (opening === undefined || day > opening || confirmed === true) return;
    throw new RepositoryValidationError(
      `This is dated ${readableDate(day)}, on or before your opening date (${readableDate(opening)}). Your opening balances already include everything up to that date, so posting this will count it twice — unless you move your opening date back and re-enter your opening balances. Confirm to post it anyway.`,
      { code: "CONFIRMATION_REQUIRED", details: { needs: ["BEFORE_OPENING"], openingDate: opening } },
    );
  }

  public finalizeInvoice(invoiceId: string, options: { readonly confirmBeforeOpening?: boolean; readonly confirmBackdatedMonth?: boolean } = {}): JournalEntry {
    const finalized = this.db.transaction(() => {
      const drafted = this.getInvoice(invoiceId);
      // S25-1 (D1): a plain refusal (400) instead of the engine's internal error.
      if ((drafted.status as string) !== "DRAFT") throw new RepositoryValidationError("Only draft invoices can be finalized.");
      this.assertDocumentMastersActive(drafted, "finalize this invoice");
      this.assertInvoiceSettlements(drafted); // the target may have been cancelled since the draft was saved
      if (drafted.status !== "QUOTATION") this.assertInvoiceNumberFree(drafted.businessId, drafted.number, drafted.id); // safety net (D11)
      // I-Q5 / call (g): the rupee round-off is worked out here, ONCE, stored on the invoice, and
      // never recomputed. The engine validates the invoice (a bad draft fails before anything is stored).
      const subscription = isSubscriptionInvoice(drafted);
      const roundOffPaise = drafted.status === "DRAFT" && !subscription ? invoiceTotalsFor(drafted).roundOffPaise : 0;
      const invoice = { ...drafted, roundOffPaise };
      const result = finalizeInvoice(invoice);
      // S21-3: dated on or before the opening date it still posts, once the user confirms the double count.
      this.assertOverlapConfirmed(invoice.businessId, this.invoiceEntryDate(invoiceId), options.confirmBeforeOpening);
      this.assertPostable(invoice.businessId, this.invoiceEntryDate(invoiceId), options.confirmBackdatedMonth, "invoice", "finalize");
      // R12b. A document paid at once debits the cash/bank account it was paid into. The engine
      // posts the settlement line to `paymentAccount` ('CASH' = paid at once), so that one line is
      // pointed at the chosen account here. The default (CASH) is the identical entry as before.
      let journalEntry = result.journalEntry;
      if (invoice.paymentAccount === "CASH" && invoice.moneyAccount !== DEFAULT_MONEY_ACCOUNT) {
        assertMoneyAccount(this.db, invoice.moneyAccount, this.requireBusinessCompany(invoice.businessId).companyId);
        journalEntry = {
          ...journalEntry,
          lines: journalEntry.lines.map((line, index) => (index === 0 ? { ...line, account: invoice.moneyAccount } : line)),
        };
      }
      // A subscription invoice is money in advance: nothing is delivered yet, so no stock moves.
      const inventoryCostPaise = subscription ? 0 : this.consumeInvoiceStock(invoice);
      this.db
        .prepare("UPDATE invoices SET status = ?, round_off_paise = ? WHERE id = ?")
        .run(result.invoice.status, roundOffPaise, invoiceId);
      const dims = { businessId: invoice.businessId, entryDate: this.invoiceEntryDate(invoiceId), ...projectDim(invoice.projectId) };
      this.insertJournalEntry(journalEntry, dims);
      if (inventoryCostPaise > 0) {
        this.insertJournalEntry(this.inventoryJournalEntry(invoice, inventoryCostPaise, false), dims);
      }
      this.insertAuditEvent(result.auditEvent);
      return journalEntry;
    })();
    return finalized;
  }

  public cancelInvoice(invoiceId: string): JournalEntry {
    const cancelled = this.db.transaction(() => {
      const invoice = this.getInvoice(invoiceId);
      this.assertDocumentMastersActive(invoice, "cancel this invoice");
      if (isSubscriptionInvoice(invoice)) assertSubscriptionInvoiceCancellable(this.db, invoiceId);
      // Symmetry with bills and expenses: a document with money against it cannot be
      // cancelled. Reversing the whole invoice while the receipt stands would drive
      // RECEIVABLES negative and leave the cash with nowhere to go (there is no refund
      // path yet). Refund or reverse the payment first.
      // Applied credits count here too (S4-5): an invoice settled by a credit note from another
      // invoice is just as settled as one paid in cash, and cancelling it would reverse the whole
      // invoice while the credit stood.
      if (this.invoiceSettledPaise(invoiceId) > 0) {
        throw new RepositoryValidationError("An invoice with recorded payments or applied credits cannot be cancelled.");
      }
      // A finalized credit note is money against the invoice for exactly the same reason, and the
      // guard above missed it. Cancellation reverses the ORIGINAL entry in full, so on a 1000
      // invoice carrying a 400 note it reversed 1000 of SALES that only stood at 600 — leaving
      // SALES with a 400 DEBIT balance and RECEIVABLES at -400, silently.
      //
      // THE DEAD END IS CLOSED. This used to be terminal: CreditNoteStatus had a CANCELLED value
      // that nothing ever set, so a note could not be undone and one mistaken note froze its
      // invoice for good. cancelCreditNote now exists, and because its reversal keeps the
      // `je-credit-note-` prefix, the sum below nets back to zero with no special case here.
      const creditedPaise = this.invoiceCreditedPaise(invoice);
      if (creditedPaise > 0) {
        throw new RepositoryValidationError(
          `This invoice has ${formatRupees(creditedPaise)} of credit notes against it and cannot be cancelled: the cancellation would reverse more than the invoice still owes. Cancel its credit notes first, newest first.`,
        );
      }
      // R8 — the guard above counts credit notes against the SETTLEMENT account, and on an
      // invoice that was already paid in full a note does not go there: it posts to
      // CUSTOMER_CREDITS instead, so that sum reads nil and this slipped straight through.
      // Before R8 the path was unreachable, because a paid invoice could not be cancelled and
      // the payment could not be undone. cancelPayment opens it, so it has to be closed here.
      // Measured: pay 100,000, credit 40,000, cancel the payment, cancel the invoice -- SALES
      // ended on a 40,000 DEBIT balance while CUSTOMER_CREDITS still owed the customer 40,000.
      const liveNotes = this.listCreditNotes({ invoiceId, status: "FINALIZED" });
      if (liveNotes.length > 0) {
        throw new RepositoryValidationError(
          `This invoice has ${liveNotes.length} finalized credit note${liveNotes.length === 1 ? "" : "s"} against it and cannot be cancelled: the cancellation would reverse the whole invoice while the credit still stands. Cancel ${liveNotes.length === 1 ? "it" : "them"} first, newest first.`,
        );
      }
      const originalEntry = this.getOriginalJournalEntry(invoiceId);
      const result = cancelInvoice(invoice, originalEntry);
      const inventoryCostPaise = this.restoreInvoiceStock(invoiceId, invoice.projectId);
      this.db
        .prepare("UPDATE invoices SET status = ? WHERE id = ?")
        .run(result.invoice.status, invoiceId);
      // A cancellation is its own event, dated the day it happens (never the invoice's date).
      const dims = { businessId: invoice.businessId, entryDate: this.today(), ...projectDim(invoice.projectId) };
      this.insertJournalEntry(result.reversalEntry, dims);
      if (inventoryCostPaise > 0) {
        this.insertJournalEntry(this.inventoryJournalEntry(invoice, inventoryCostPaise, true), dims);
      }
      this.insertAuditEvent(result.auditEvent);
      return result.reversalEntry;
    })();
    return cancelled;
  }

  /**
   * Stored `paid_at` for a payment. No date given: the instant of recording. A business date (YYYY-MM-DD):
   * noon IST on that day, still a full ISO instant so the column stays one format; noon keeps the date
   * stable under both IST conversion and a plain UTC slice.
   */
  private paymentInstant(paidOn: string | undefined): string {
    if (paidOn === undefined) {
      // No date given: "today" from the one clock. The real instant when the clock is the real
      // one (keeps the time of day); noon IST of the pinned day when "today" has been set.
      const now = new Date().toISOString();
      return istDateOf(now) === this.today() ? now : new Date(`${this.today()}T12:00:00+05:30`).toISOString();
    }
    this.assertIsoDate("Payment date", paidOn);
    return new Date(`${paidOn}T12:00:00+05:30`).toISOString();
  }

  public recordPayment(
    invoiceId: string, amountPaise: number, paidOn?: string, moneyInput: MoneyFieldsInput = {},
    options: {
      readonly confirmBeforeOpening?: boolean;
      readonly confirmBackdatedMonth?: boolean;
      /** S21-2: a discount allowed at settlement (whole paise, >= 0). Settles the invoice with the cash; only the cash is received. */
      readonly settlementDiscountPaise?: number;
      /** S21-4(4): what becomes of what is left: "DISCOUNT" = all of it is settlement discount; "STILL_OWED" (default) = it stays owed. */
      readonly remainder?: "DISCOUNT" | "STILL_OWED";
    } = {},
  ): Payment & MoneyFields {
    const payment = this.db.transaction(() => {
      const paidAt = this.paymentInstant(paidOn);
      const invoice = this.getInvoice(invoiceId);
      this.assertMasterActive("customer", invoice.customerId, "record a payment");
      if (invoice.status !== "FINALIZED") {
        throw new RepositoryValidationError("Only finalized invoices can receive payments.");
      }
      if (invoice.paymentAccount !== "RECEIVABLES") {
        throw new RepositoryValidationError("Only receivable invoices can receive payments.");
      }
      if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
        throw new RepositoryValidationError("Payment amount must be a positive whole number of paise.");
      }
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(invoice.businessId).companyId, moneyInput);
      // S21-3: dated on or before the opening date it still posts, once the user confirms the double count.
      this.assertOverlapConfirmed(invoice.businessId, istDateOf(paidAt), options.confirmBeforeOpening);
      this.assertPostable(invoice.businessId, istDateOf(paidAt), options.confirmBackdatedMonth, "payment", "record");
      // DEFECT FIXED: this capped against the ORIGINAL invoice total and counted only the
      // `payments` table, so a credit note did not reduce what the customer could still pay.
      // On a credited invoice they could overpay, driving RECEIVABLES NEGATIVE with no error
      // and no refund path to put it right.
      const outstandingPaise = this.invoiceOutstandingPaise(invoice);
      if (amountPaise > outstandingPaise) {
        throw new RepositoryValidationError(
          `Payment cannot exceed the invoice outstanding balance of ${formatRupees(outstandingPaise)}.`,
        );
      }
      const settlementDiscountPaise = this.resolveSettlementDiscount(
        options.settlementDiscountPaise, options.remainder, amountPaise, outstandingPaise,
      );
      if (amountPaise + settlementDiscountPaise > outstandingPaise) {
        throw new RepositoryValidationError(
          `Payment plus settlement discount cannot exceed the invoice outstanding balance of ${formatRupees(outstandingPaise)}.`,
        );
      }
      const result: Payment & MoneyFields = {
        id: randomUUID(),
        invoiceId,
        amountPaise,
        settlementDiscountPaise,
        paymentAccount: "CASH",
        paidAt,
        cancelledAt: null,
        cancellationReason: null,
        beforeOpening: false,
        ...money,
      };
      this.db
        .prepare("INSERT INTO payments (id, invoice_id, amount_paise, payment_account, paid_at, money_account, payment_mode, payment_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .run(result.id, result.invoiceId, result.amountPaise, result.paymentAccount, result.paidAt, money.moneyAccount, money.paymentMode, money.paymentReference);
      const paymentLines = [
        { account: money.moneyAccount, debitPaise: amountPaise, creditPaise: 0 },
        ...(settlementDiscountPaise > 0 ? [{ account: "DISCOUNT_ALLOWED" as const, debitPaise: settlementDiscountPaise, creditPaise: 0 }] : []),
        { account: "RECEIVABLES" as const, debitPaise: 0, creditPaise: amountPaise + settlementDiscountPaise },
      ];
      this.insertJournalEntry({
        id: `je-payment-${result.id}`,
        sourceId: invoiceId,
        description: `Payment for invoice ${invoice.number}${this.discountNote(settlementDiscountPaise)}`,
        isReversal: false,
        lines: paymentLines,
      }, { businessId: invoice.businessId, entryDate: istDateOf(result.paidAt), ...projectDim(invoice.projectId) });
      this.insertAuditEvent({
        action: "invoice.payment_received",
        entityId: invoiceId,
        occurredAt: new Date().toISOString(),
      });
      return result;
    })();
    return payment;
  }

  /** S21-2: the settlement discount (Dr DISCOUNT_ALLOWED) on one customer receipt's own entry. Not stored anywhere else. */
  private receiptDiscountOfPayment(paymentId: string): number {
    const row = this.db.prepare(
      "SELECT COALESCE(SUM(debit_paise), 0) AS total FROM journal_lines WHERE journal_entry_id = ? AND account = 'DISCOUNT_ALLOWED'",
    ).get(`je-payment-${paymentId}`) as { total: number };
    return row.total;
  }

  /** " (settlement discount Rs 20.00)" for a description, or "" when there is none. */
  private discountNote(discountPaise: number): string {
    if (discountPaise <= 0) return "";
    return ` (settlement discount Rs ${Math.floor(discountPaise / 100)}.${String(discountPaise % 100).padStart(2, "0")})`;
  }

  /**
   * S21-2 / S21-4(4): the settlement discount of a payment, shared by the customer and supplier
   * sides. "DISCOUNT" writes off everything left after the cash (outstanding - amount) and needs
   * something left and no different explicit figure; "STILL_OWED" (the default) takes the explicit
   * figure or none. The cap (amount + discount <= outstanding) is the caller's.
   */
  private resolveSettlementDiscount(
    explicit: number | undefined, remainder: "DISCOUNT" | "STILL_OWED" | undefined,
    amountPaise: number, outstandingPaise: number,
  ): number {
    if (explicit !== undefined && (!Number.isInteger(explicit) || explicit < 0)) {
      throw new RepositoryValidationError("A settlement discount must be a non-negative whole number of paise.");
    }
    if (remainder !== undefined && remainder !== "DISCOUNT" && remainder !== "STILL_OWED") {
      throw new RepositoryValidationError("The remainder must be DISCOUNT or STILL_OWED.");
    }
    if (remainder !== "DISCOUNT") return explicit ?? 0;
    const left = outstandingPaise - amountPaise;
    if (left <= 0) {
      throw new RepositoryValidationError("Nothing is left after this payment, so there is no remainder to give as a settlement discount.");
    }
    if (explicit !== undefined && explicit !== left) {
      throw new RepositoryValidationError("The settlement discount given does not match what is left after the payment; give one or the other.");
    }
    return left;
  }

  /**
   * The reversal of an entry that was ACTUALLY POSTED: its own lines, flipped.
   *
   * Deliberately not re-derived from the document. recordPayment hardcodes CASH today (S5-8),
   * and the day that becomes a choice of account, a reversal rebuilt from the document would
   * credit the wrong one and leave the books out by the payment. Flipping what is on the
   * ledger cannot drift from it.
   */
  private reversalOfPostedEntry(
    postedEntryId: string, reversalId: string, sourceId: string, description: string,
  ): JournalEntry {
    const lines = this.db
      .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
      .all(postedEntryId) as Array<{ account: string; debit_paise: number; credit_paise: number }>;
    if (lines.length === 0) {
      throw new RepositoryValidationError(`Journal entry ${postedEntryId} has no lines to reverse.`);
    }
    return {
      id: reversalId,
      sourceId,
      description,
      isReversal: true,
      lines: lines.map((line) => ({
        account: line.account,
        debitPaise: line.credit_paise,
        creditPaise: line.debit_paise,
      })),
    };
  }

  /**
   * R8 — cancel a customer payment by reversal. The money goes back to being owed.
   *
   * Until now a payment could not be undone at all: the only ways out were to delete the row,
   * destroying the record, or to leave a wrong receipt standing for good. Both sit badly
   * against cancel-with-reversal, a fixed rule here.
   *
   * NOTHING IS DELETED and the original entry is never touched. The row is marked cancelled,
   * a reversing entry is posted beside the original dated TODAY (never the payment's own date,
   * which would rewrite a settled period), and every sum of what has been paid skips the
   * cancelled row — so the invoice goes straight back to outstanding and the receivables
   * ageing follows without a special case.
   */
  public cancelPayment(paymentId: string, reason?: string): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare("SELECT id, invoice_id, amount_paise, paid_at, cancelled_at, before_opening FROM payments WHERE id = ?")
        .get(paymentId) as { id: string; invoice_id: string; amount_paise: number; paid_at: string; cancelled_at: string | null; before_opening: number } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`Payment ${paymentId} was not found.`);
      if (row.cancelled_at !== null) {
        throw new RepositoryValidationError("This payment has already been cancelled.");
      }
      this.assertMasterActive("customer", this.getInvoice(row.invoice_id).customerId, "cancel this payment");
      assertNotOnBankLine(this.db, `je-payment-${row.id}`, "This payment");
      const invoice = this.getInvoice(row.invoice_id);
      // The cancellation is dated today, so TODAY is the period that has to be open. The
      // original payment's own period stays untouched, which is the point of reversing.
      const cancelledOn = this.today();
      assertPeriodOpen(this.db, invoice.businessId, cancelledOn);

      const reversal = this.reversalOfPostedEntry(
        `je-payment-${row.id}`,
        `je-payment-${row.id}-reversal`,
        invoice.id,
        `Cancelled payment for invoice ${invoice.number}`,
      );
      this.db
        .prepare("UPDATE payments SET cancelled_at = ?, cancellation_reason = ? WHERE id = ?")
        .run(new Date().toISOString(), reason ?? null, row.id);
      this.insertJournalEntry(reversal, {
        businessId: invoice.businessId, entryDate: cancelledOn, ...projectDim(invoice.projectId),
      });
      this.insertAuditEvent({
        action: "invoice.payment_cancelled",
        entityId: invoice.id,
        occurredAt: new Date().toISOString(),
        ...(reason === undefined || reason.trim() === "" ? {} : { reason: reason.trim() }),
      });
      return reversal;
    })();
  }

  /** R8 — the supplier mirror of cancelPayment. What was paid goes back to being owed. */
  public cancelSupplierPayment(paymentId: string, reason?: string): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare("SELECT id, bill_id, expense_id, amount_paise, cancelled_at FROM supplier_payments WHERE id = ?")
        .get(paymentId) as { id: string; bill_id: string | null; expense_id: string | null; amount_paise: number; cancelled_at: string | null } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`Supplier payment ${paymentId} was not found.`);
      if (row.cancelled_at !== null) {
        throw new RepositoryValidationError("This supplier payment has already been cancelled.");
      }
      {
        const payer = row.bill_id !== null
          ? this.getPurchaseBill(row.bill_id).supplierId
          : this.getExpense(row.expense_id as string).supplierId;
        if (payer !== null) this.assertMasterActive("supplier", payer, "cancel this supplier payment");
      }
      assertNotOnBankLine(this.db, `je-supplier-payment-${row.id}`, "This supplier payment");
      const document = row.bill_id !== null
      
        ? (() => { const bill = this.getPurchaseBill(row.bill_id as string); return { id: bill.id, businessId: bill.businessId, projectId: bill.projectId, number: bill.number }; })()
        : (() => { const expense = this.getExpense(row.expense_id as string); return { id: expense.id, businessId: expense.businessId, projectId: expense.projectId, number: expense.number }; })();

      const cancelledOn = this.today();
      assertPeriodOpen(this.db, document.businessId, cancelledOn);

      const reversal = this.reversalOfPostedEntry(
        `je-supplier-payment-${row.id}`,
        `je-supplier-payment-${row.id}-reversal`,
        document.id,
        `Cancelled supplier payment for ${document.number}`,
      );
      this.db
        .prepare("UPDATE supplier_payments SET cancelled_at = ?, cancellation_reason = ? WHERE id = ?")
        .run(new Date().toISOString(), reason ?? null, row.id);
      this.insertJournalEntry(reversal, {
        businessId: document.businessId, entryDate: cancelledOn, ...projectDim(document.projectId),
      });
      this.insertAuditEvent({
        action: "supplier.payment_cancelled",
        entityId: document.id,
        occurredAt: new Date().toISOString(),
        ...(reason === undefined || reason.trim() === "" ? {} : { reason: reason.trim() }),
      });
      return reversal;
    })();
  }

  public listPayments(invoiceId: string): ReadonlyArray<Payment & MoneyFields> {
    const rows = this.db
      .prepare("SELECT id, invoice_id, amount_paise, payment_account, paid_at, cancelled_at, cancellation_reason, money_account, payment_mode, payment_reference, before_opening FROM payments WHERE invoice_id = ? ORDER BY paid_at, id")
      .all(invoiceId) as Array<{ id: string; invoice_id: string; amount_paise: number; payment_account: "CASH"; paid_at: string; cancelled_at: string | null; cancellation_reason: string | null; money_account: string; payment_mode: string | null; payment_reference: string | null; before_opening: number }>;
    return rows.map((row) => ({
      id: row.id,
      invoiceId: row.invoice_id,
      amountPaise: row.amount_paise,
      settlementDiscountPaise: this.receiptDiscountOfPayment(row.id),
      paymentAccount: row.payment_account,
      paidAt: row.paid_at,
      cancelledAt: row.cancelled_at,
      cancellationReason: row.cancellation_reason,
      beforeOpening: row.before_opening === 1,
      moneyAccount: row.money_account,
      paymentMode: row.payment_mode,
      paymentReference: row.payment_reference,
    }));
  }

  /**
   * R7b: this took NO filters and aged against the wall clock, so it could not answer "what was
   * owed at the year end" and gave a different answer each day it was run. It now takes the same
   * filters as the open-items query it reads, and ages against `asAtDate` (today when omitted),
   * which is passed in rather than read from the clock.
   */
  public getReceivables(filter: { businessId?: string; customerId?: string; projectId?: string; asAtDate?: string } = {}): readonly ReceivableRow[] {
    // A project that does not exist is an error, not an empty list (R5). Opening balances belong to no
    // project, so under a projectId they are left out, exactly as Customer Balance Detail does.
    assertReportProjectExists(this.db, filter.projectId);
    // One definition of "what a customer still owes": the shared open-items query, which reads
    // invoices (less payments, applied credit and credit notes from the POSTED journal) and
    // opening balances alike. This method only reshapes its rows.
    const asAtDate = this.asAtOrToday(filter.asAtDate);
    const now = Date.parse(`${asAtDate}T00:00:00.000Z`);
    return this.openCustomerItemRows({
      ...(filter.businessId === undefined ? {} : { businessId: filter.businessId }),
      ...(filter.customerId === undefined ? {} : { customerId: filter.customerId }),
      ...(filter.projectId === undefined ? {} : { projectId: filter.projectId }),
      // Same rule as the ageing report, so the two cannot disagree on what is outstanding:
      // a document dated after the as-at date did not exist then.
    }).filter((item) => filter.asAtDate === undefined || item.date.slice(0, 10) <= asAtDate).map((item) => ({
      kind: item.kind,
      invoiceId: item.documentId,
      invoiceNumber: item.number,
      customerId: item.customerId,
      invoiceDate: item.date,
      totalPaise: item.totalPaise,
      paidPaise: item.paidPaise,
      creditedPaise: item.creditedPaise,
      outstandingPaise: item.outstandingPaise,
      ageDays: Math.max(0, Math.floor((now - Date.parse(`${item.date}T00:00:00.000Z`)) / 86400000)),
    }));
  }

  /** The as-at date a report should use: the caller's, validated, or today in IST. */
  private asAtOrToday(asAtDate?: string): string {
    if (asAtDate === undefined) return this.today();
    if (!isValidIsoDate(asAtDate)) {
      throw new RepositoryValidationError("As-at date must be a real date written as YYYY-MM-DD.");
    }
    return asAtDate;
  }

  /**
   * Age a set of open documents into bands and group them by party. Shared by the customer and
   * supplier reports so the two cannot drift apart.
   */
  private buildAgeingReport(
    asAtDate: string,
    documents: ReadonlyArray<{ partyId: string; date: string; outstandingPaise: number }>,
    names: ReadonlyMap<string, string>,
    /**
     * Whether the caller ASKED for that date. Only then does a document dated after it get
     * dropped: "as at 1 January" genuinely excludes June's invoice. With no date asked for the
     * report means "what is owed now", and an invoice dated tomorrow is owed now just the same -
     * dropping it would hide a real debt. Its age then clamps at nil days rather than going
     * negative and falling outside every band.
     */
    excludeAfter: boolean,
  ): AgeingReport {
    const asAtMs = Date.parse(`${asAtDate}T00:00:00.000Z`);
    // Open items come from several tables (invoices, opening balances, bills, expenses). Take the
    // date part only: one of them carrying a full timestamp would make every age NaN, and the
    // band guard below would then throw for the whole report rather than for that one row.
    const dayOf = (value: string): string => value.slice(0, 10);
    const emptyBuckets = (): AgeingBucket[] =>
      AGEING_BANDS.map((band) => ({ ...band, outstandingPaise: 0, documentCount: 0 }));
    const byParty = new Map<string, AgeingBucket[]>();
    const totals = emptyBuckets();

    for (const document of documents) {
      if (document.outstandingPaise === 0) continue;
      // A document dated after the as-at date did not exist then, so it cannot be owed then.
      // Without this an ageing report run as at January listed June's invoices at nil days old.
      const documentDay = dayOf(document.date);
      if (excludeAfter && documentDay > asAtDate) continue;
      const ageDays = Math.max(0, Math.floor((asAtMs - Date.parse(`${documentDay}T00:00:00.000Z`)) / 86400000));
      const index = AGEING_BANDS
        .findIndex((band) => ageDays >= band.fromDays && (band.toDays === null || ageDays <= band.toDays));
      // The bands run contiguously from 0 with an open top, so this cannot miss. Guarded anyway:
      // a document silently dropped from an ageing report is the worst thing it could do.
      if (index === -1) throw new AccountingError(`No ageing band covers ${ageDays} days.`);
      let buckets = byParty.get(document.partyId);
      if (buckets === undefined) { buckets = emptyBuckets(); byParty.set(document.partyId, buckets); }
      const bucket = buckets[index] as AgeingBucket;
      buckets[index] = { ...bucket, outstandingPaise: bucket.outstandingPaise + document.outstandingPaise, documentCount: bucket.documentCount + 1 };
      const total = totals[index] as AgeingBucket;
      totals[index] = { ...total, outstandingPaise: total.outstandingPaise + document.outstandingPaise, documentCount: total.documentCount + 1 };
    }

    const rows: AgeingPartyRow[] = [...byParty.entries()]
      .map(([partyId, buckets]) => ({
        partyId,
        partyName: names.get(partyId) ?? "(unknown)",
        outstandingPaise: buckets.reduce((sum, bucket) => sum + bucket.outstandingPaise, 0),
        buckets,
      }))
      .sort((left, right) => left.partyName.localeCompare(right.partyName) || left.partyId.localeCompare(right.partyId));

    return {
      asAtDate,
      rows,
      buckets: totals,
      totalOutstandingPaise: totals.reduce((sum, bucket) => sum + bucket.outstandingPaise, 0),
    };
  }

  /** R7b. What customers owe, aged. Reads the same open items as `getReceivables`. */
  public getReceivablesAgeing(filter: { businessId?: string; customerId?: string; asAtDate?: string } = {}): AgeingReport {
    const items = this.openCustomerItemRows({
      ...(filter.businessId === undefined ? {} : { businessId: filter.businessId }),
      ...(filter.customerId === undefined ? {} : { customerId: filter.customerId }),
    });
    const names = new Map(
      (this.db.prepare("SELECT id, name FROM customers").all() as Array<{ id: string; name: string }>)
        .map((row) => [row.id, row.name] as const),
    );
    return this.buildAgeingReport(
      this.asAtOrToday(filter.asAtDate),
      items.map((item) => ({ partyId: item.customerId, date: item.date, outstandingPaise: item.outstandingPaise })),
      names,
      filter.asAtDate !== undefined,
    );
  }

  /** R7b. The supplier mirror: what is owed to suppliers, aged, from the same open-items query. */
  public getPayablesAgeing(filter: { businessId?: string; supplierId?: string; asAtDate?: string } = {}): AgeingReport {
    const items = this.openSupplierItemRows({
      ...(filter.businessId === undefined ? {} : { businessId: filter.businessId }),
      ...(filter.supplierId === undefined ? {} : { supplierId: filter.supplierId }),
    });
    const names = new Map(
      (this.db.prepare("SELECT id, name FROM suppliers").all() as Array<{ id: string; name: string }>)
        .map((row) => [row.id, row.name] as const),
    );
    return this.buildAgeingReport(
      this.asAtOrToday(filter.asAtDate),
      items.map((item) => ({ partyId: item.supplierId, date: item.date, outstandingPaise: item.outstandingPaise })),
      names,
      filter.asAtDate !== undefined,
    );
  }

  /**
   * Sales per project, from the journal via `salesByProject`, so this cannot drift from the other two
   * routes that answer the same question. Every project is still listed, including one with nothing
   * posted against it, which is why this is not simply `getSalesByProjectReport`: that report only
   * returns groups the journal actually contains, and adds a "(No project)" row this one has never
   * had. The filters (business, project, customer, dates) are the ordinary sales-report filters;
   * with none, the answer is consolidated over all dates, as before.
   */
  public getProjectSales(filter: SalesReportFilter = {}): readonly ProjectSalesRow[] {
    const posted = new Map<string, SalesTotals>();
    for (const row of salesByProject(this.db, filter).rows) {
      if (row.projectId !== null) posted.set(row.projectId, row);
    }
    const statement = filter.projectId === undefined
      ? this.db.prepare("SELECT id, name FROM projects ORDER BY name, id")
      : this.db.prepare("SELECT id, name FROM projects WHERE id = ? ORDER BY name, id");
    const projects = (filter.projectId === undefined ? statement.all() : statement.all(filter.projectId)) as Array<{ id: string; name: string }>;
    return projects.map((project): ProjectSalesRow => {
      const totals = posted.get(project.id);
      return {
        projectId: project.id,
        projectName: project.name,
        invoiceCount: totals?.invoiceCount ?? 0,
        totalPaise: totals?.netSalesPaise ?? 0,
        invoicedPaise: totals?.invoicedPaise ?? 0,
        creditNotesPaise: totals?.creditNotesPaise ?? 0,
        netSalesPaise: totals?.netSalesPaise ?? 0,
        creditNoteCount: totals?.creditNoteCount ?? 0,
      };
    });
  }

  public listAuditEvents(entityId?: string): readonly AuditEvent[] {
    const statement =
      entityId === undefined
        ? this.db.prepare(
            "SELECT action, entity_id, occurred_at FROM audit_events ORDER BY id",
          )
        : this.db.prepare(
            "SELECT action, entity_id, occurred_at FROM audit_events WHERE entity_id = ? ORDER BY id",
          );
    const rows = (entityId === undefined
      ? statement.all()
      : statement.all(entityId)) as Array<{
      action: string;
      entity_id: string;
      occurred_at: string;
    }>;
    return rows.map((row) => ({
      action: row.action,
      entityId: row.entity_id,
      occurredAt: row.occurred_at,
    }));
  }

  public listJournalEntries(): readonly JournalEntry[] {
    const rows = this.db
      .prepare(
        "SELECT id, source_id, description, is_reversal FROM journal_entries ORDER BY created_at, id",
      )
      .all() as JournalEntryRow[];
    return rows.map((row) => this.getJournalEntry(row));
  }

  /**
   * A trial balance of BALANCES, not of totals (owner ruling S10-5, 2026-11-18).
   *
   * Each account appears ONCE, on the side its net balance falls. `getReportAccountRows` returns
   * the GROSS sums per account, and passing those straight through inflated BOTH totals by every
   * amount an account carried on both sides. On the R4c scenario INVENTORY read Dr 11,250 and
   * Cr 2,500 - its full movement rather than the Rs 8,750 actually held - and the totals came to
   * Rs 17,750 a side instead of Rs 15,250. The books balanced either way, which is exactly why it
   * survived: no totals assertion could see it.
   *
   * An account whose balance nets to exactly nil is KEPT, at 0/0, so the report still shows that
   * it had activity in the period.
   *
   * This is presentation only. No posting, no other report and no stored figure changes: the P&L
   * already nets (`creditPaise - debitPaise`), the balance sheet works from `balancePaise`, and the
   * UI's R4c inventory tie-out computes `debitPaise - creditPaise`, which is identical before and
   * after.
   */
  public getTrialBalance(filter: AsAtReportFilter = {}): readonly TrialBalanceRow[] {
    return this.getReportAccountRows(filter).map((row) => {
      const balancePaise = row.debitPaise - row.creditPaise;
      return {
        account: row.account as AccountCode,
        debitPaise: balancePaise > 0 ? balancePaise : 0,
        creditPaise: balancePaise < 0 ? -balancePaise : 0,
      };
    });
  }

  public getProfitAndLoss(filter: PeriodReportFilter = {}): ProfitAndLossReport {
    const { basis: requestedBasis, ...rangeFilter } = filter;
    const basis = requestedBasis ?? this.defaultReportBasis(rangeFilter.businessId);
    if (basis !== "CASH" && basis !== "ACCRUAL") {
      throw new RepositoryValidationError("Basis must be CASH or ACCRUAL.");
    }
    // Derive the cash view ONCE: both the account rows and gross sales come out of it.
    const derivation = basis === "CASH" ? this.deriveCashView(rangeFilter) : undefined;
    const rows = derivation === undefined ? this.getReportAccountRows(rangeFilter) : this.cashViewAccountRows(derivation);
    // Grouped by CLASS, never by a list of codes: an income or expense account the user adds
    // appears here automatically.
    const income = rows.filter((row) => row.type === "INCOME");
    const expenses = rows.filter((row) => row.type === "EXPENSE");
    const totalIncomePaise = income.reduce((total, row) => total + row.creditPaise - row.debitPaise, 0);
    const totalExpensesPaise = expenses.reduce((total, row) => total + row.debitPaise - row.creditPaise, 0);
    // GST on sales is a ROLE, not a class: these are liabilities, and `type` cannot single them out.
    // D10: a Money Voucher that PAYS the GST over (Dr OUTPUT_CGST/SGST) is a settlement of the
    // liability, not a reversal of a sale, so MONEY_VOUCHER entries are left out on BOTH bases.
    // Credit-note reversals are not vouchers and stay in.
    const classesForGst = this.accountClasses();
    const gstOnSalesPaise = derivation === undefined
      ? this.accrualGstOnSalesPaise(rangeFilter)
      : derivation.recognitions
        .filter((row) => row.documentType !== "MONEY_VOUCHER" && classesForGst.get(row.account)?.role === "OUTPUT_GST")
        .reduce((total, row) => total + row.amountPaise, 0);
    const grossSalesPaise = derivation === undefined
      ? totalIncomePaise + gstOnSalesPaise
      : derivation.invoiceCollections.reduce((total, row) => total + row.amountPaise, 0);
    const costOfSales = expenses.filter((row) => COST_OF_SALES_ACCOUNT_CODES.includes(row.account));
    const otherExpenses = expenses.filter((row) => !COST_OF_SALES_ACCOUNT_CODES.includes(row.account));
    const totalCostOfSalesPaise = costOfSales.reduce((total, row) => total + row.debitPaise - row.creditPaise, 0);
    return {
      income,
      expenses,
      totalIncomePaise,
      totalExpensesPaise,
      netProfitPaise: totalIncomePaise - totalExpensesPaise,
      costOfSales,
      totalCostOfSalesPaise,
      grossProfitPaise: totalIncomePaise - totalCostOfSalesPaise,
      otherExpenses,
      totalOtherExpensesPaise: totalExpensesPaise - totalCostOfSalesPaise,
      basis,
      grossSalesPaise,
      gstOnSalesPaise,
    };
  }

  /** Net output GST on the accrual basis, with the report's own filters, leaving out Money Voucher entries (D10). */
  private accrualGstOnSalesPaise(filter: { businessId?: string; projectId?: string; fromDate?: string; toDate?: string }): number {
    const { where, params } = this.reportConditions(filter);
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(jl.credit_paise), 0) - COALESCE(SUM(jl.debit_paise), 0) AS net
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.journal_entry_id
           JOIN chart_accounts ca ON ca.code = jl.account
          ${where === "" ? "WHERE" : `${where} AND`} ca.role = 'OUTPUT_GST' AND je.source_type <> 'MONEY_VOUCHER'`,
      )
      .get(...params) as { net: number };
    return row.net;
  }

  /** Company preference for a business (its stored accounting_basis); ACCRUAL for consolidated or an unknown business. */
  private defaultReportBasis(businessId: string | undefined): AccountingBasis {
    if (businessId === undefined) return "ACCRUAL";
    const row = this.db
      .prepare("SELECT c.accounting_basis AS basis FROM businesses b JOIN companies c ON c.id = b.company_id WHERE b.id = ?")
      .get(businessId) as { basis: AccountingBasis } | undefined;
    return row?.basis ?? "ACCRUAL";
  }

  /**
   * An already-computed cash view, shaped like the ledger rows the accrual P&L uses
   * (net per account). Takes the derivation rather than a filter so a cash P&L derives once.
   */
  private cashViewAccountRows(derivation: CashViewDerivation): readonly ClassifiedReportAccountRow[] {
    const classes = this.accountClasses();
    const totals = new Map<string, number>();
    for (const row of derivation.recognitions) {
      totals.set(row.account, (totals.get(row.account) ?? 0) + row.amountPaise);
    }
    const rows: ClassifiedReportAccountRow[] = [];
    for (const [account, natural] of [...totals.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      if (natural === 0) continue;
      const classification = classes.get(account);
      if (classification === undefined) {
        throw new AccountingError(`Account "${account}" is recognised in the cash view but has no row in chart_accounts.`);
      }
      const creditNormal = AccountingRepository.creditNormal(classification.type);
      const debitPaise = creditNormal ? (natural < 0 ? -natural : 0) : (natural > 0 ? natural : 0);
      const creditPaise = creditNormal ? (natural > 0 ? natural : 0) : (natural < 0 ? -natural : 0);
      rows.push({
        account,
        type: classification.type,
        role: classification.role,
        debitPaise,
        creditPaise,
        balancePaise: debitPaise - creditPaise,
      });
    }
    return rows;
  }

  /**
   * The cash view of the books, DERIVED and READ-ONLY: it inserts, updates and deletes nothing
   * (no journal entry or line is ever written for it). Public so the figures behind the cash
   * Profit and Loss (inventory, input GST/ITC) can be inspected.
   *
   * One uniform rule for every document (invoice, purchase bill, expense). With T the document
   * total and sum-p the cash allocated to it so far, each posted accrual line of the document is
   * recognised in proportion sum-p / T, each increment dated to the payment that caused it
   * (its IST date), using the cumulative-target allocator so a fully paid document lands on its
   * accrual amounts exactly.
   *
   * Which lines: every journal entry with the document's source_type + source_id, so the
   * invoice entry, its separate COGS/inventory entry, any reversal and any credit note are all
   * gathered together (payment entries share the invoice's source_id, but carry only CASH and
   * RECEIVABLES/PAYABLES lines, which are balance-sheet accounts and are ignored here). Lines of the
   * same account are netted. Only SALES, COGS, EXPENSE, INVENTORY and the GST accounts are kept.
   *
   * Documents paid at once (payment_account CASH) have no payment rows: the cash moved when
   * each entry was posted, so every entry is recognised in full (ratio 1) on its own entry_date.
   * That includes a reversal (it fully negates) and a credit note. Credit documents (RECEIVABLES /
   * PAYABLES) can only be cancelled while unpaid, so a reversal there carries ratio 0 and nets to
   * nothing; this falls out of the same rule rather than being special-cased.
   *
   * CREDIT NOTES on a credit invoice (outcome of the uniform rule, pinned by a test, NOT a design
   * choice): the note's lines are part of the invoice's lines, so they are recognised pro rata
   * with the collections, measured against the ORIGINAL invoice total, and dated to the PAYMENT
   * dates, not the note's own date. Consequences: (1) a note reduces cash-view sales/GST/COGS only
   * as collections arrive; (2) a note raised AFTER the invoice was fully collected restates the
   * earlier collection periods retroactively (the cash view then converges on the net-of-note
   * accrual figure but a closed period changes); (3) because the receivable falls by the note but
   * the payment cap and ratio still use the original total, cash-view gross (cash received) no
   * longer equals net + GST. No refund is modelled. Whether a refund should instead be recognised
   * on the refund date is an owner decision.
   *
   * Period: from/to filter on the recognition date (the payment's IST date, or the entry date
   * for paid-at-once documents), with the same inclusive semantics as the accrual reports.
   * The business filter is the document's business.
   */
  public deriveCashView(filter: { businessId?: string; projectId?: string; fromDate?: string; toDate?: string } = {}): CashViewDerivation {
    // Validates dates and ordering exactly as the accrual reports do.
    this.reportConditions(filter);
    const inPeriod = (date: string): boolean =>
      (filter.fromDate === undefined || date >= filter.fromDate) && (filter.toDate === undefined || date <= filter.toDate);

    type Natural = { account: string; amountPaise: number };
    const classes = this.accountClasses();
    // EXCLUSION, not an inclusion list. The old list named the ten accounts to include, so any
    // account added later was silently dropped from the cash P&L. What actually belongs out is
    // settlement - how a document was paid (cash, bank) and what was owed (receivables,
    // payables). Everything else a document posts is performance and is recognised as cash lands.
    const creditNormal = (account: string): boolean => {
      const classification = classes.get(account);
      if (classification === undefined) {
        throw new AccountingError(`Account "${account}" appears in the ledger but has no row in chart_accounts.`);
      }
      return AccountingRepository.creditNormal(classification.type);
    };

    // Posted lines of the P&L-side accounts, grouped by document and by entry.
    const lineRows = this.db
      .prepare(
        `SELECT je.id AS entry_id, je.source_type, je.source_id, je.business_id, je.project_id,
                COALESCE(je.entry_date, date(je.created_at, '+330 minutes')) AS entry_date,
                jl.account, jl.debit_paise, jl.credit_paise
           FROM journal_lines jl
           JOIN journal_entries je ON je.id = jl.journal_entry_id
           JOIN chart_accounts ca ON ca.code = jl.account
          WHERE (ca.role IS NULL OR ca.role NOT IN (${SETTLEMENT_ROLES.map(() => "?").join(",")}))
            AND jl.account <> 'SUPPLIER_CREDITS'
            -- S21-2: a receipt's settlement discount is recognised on its own, on the receipt date,
            -- like the supplier side's PURCHASE_DISCOUNT (which lives on a SUPPLIER_PAYMENT entry
            -- and so never reaches a document). Left in, it would join the invoice's own lines.
            AND NOT (jl.account = 'DISCOUNT_ALLOWED' AND je.id LIKE 'je-payment-%')
          ORDER BY je.rowid, jl.id`,
      )
      .all(...SETTLEMENT_ROLES) as Array<{
      entry_id: string; source_type: string; source_id: string; business_id: string | null; project_id: string | null;
      entry_date: string; account: string; debit_paise: number; credit_paise: number;
    }>;
    const byDocument = new Map<string, Array<(typeof lineRows)[number]>>();
    for (const row of lineRows) {
      const key = `${row.source_type}|${row.source_id}`;
      const list = byDocument.get(key);
      if (list === undefined) byDocument.set(key, [row]); else list.push(row);
    }
    const natural = (row: (typeof lineRows)[number]): number =>
      creditNormal(row.account) ? row.credit_paise - row.debit_paise : row.debit_paise - row.credit_paise;

    // Cash allocated to credit documents, in payment order. A CANCELLED payment is kept (D16, owner
    // ruling S16-7(3), replacing S8-1): it was cash on its own date and stays recognised there, and
    // `cancelledOn` - the date of its reversal journal entry - takes it back, so a closed month never
    // changes and the correction lands in the month the cancellation was made.
    // S17-7: `discountPaise` is a supplier settlement discount that rode along with the payment.
    // `amountPaise` already includes it (it settles the bill like cash), and the discount income
    // itself is recognised separately, on the payment's date, below.
    const paymentsOf = new Map<string, Array<{ id?: string; amountPaise: number; paidAt: string; cancelledOn?: string; discountPaise?: number }>>();
    const addPayment = (key: string, amountPaise: number, paidAt: string, extra: { id?: string; cancelledOn?: string; discountPaise?: number } = {}): void => {
      const entry = { amountPaise, paidAt, ...extra };
      const list = paymentsOf.get(key);
      if (list === undefined) paymentsOf.set(key, [entry]); else list.push(entry);
    };
    const reversalDate = (entryId: string, cancelledAt: string): string => {
      const found = this.db.prepare("SELECT COALESCE(entry_date, date(created_at, '+330 minutes')) AS d FROM journal_entries WHERE id = ?").get(entryId) as { d: string } | undefined;
      return found?.d ?? istDateOf(cancelledAt);
    };
    for (const p of this.db.prepare("SELECT id, invoice_id, amount_paise, paid_at, cancelled_at FROM payments WHERE before_opening = 0 ORDER BY paid_at, rowid").all() as Array<{ id: string; invoice_id: string; amount_paise: number; paid_at: string; cancelled_at: string | null }>) {
      // S21-2: the receipt's discount settles the invoice with the cash (so a fully discounted-settled
      // invoice is closed and fully recognised) but is NOT cash: gross collections count it as settled
      // income + GST, and the Discount Allowed expense is recognised separately below.
      const discountPaise = this.receiptDiscountOfPayment(p.id);
      addPayment(`INVOICE|${p.invoice_id}`, p.amount_paise + discountPaise, p.paid_at, {
        id: p.id, ...(discountPaise > 0 ? { discountPaise } : {}), ...(p.cancelled_at === null ? {} : { cancelledOn: reversalDate(`je-payment-${p.id}-reversal`, p.cancelled_at) }),
      });
    }
    for (const p of this.db.prepare("SELECT id, bill_id, expense_id, amount_paise, paid_at, cancelled_at FROM supplier_payments WHERE before_opening = 0 ORDER BY paid_at, rowid").all() as Array<{ id: string; bill_id: string | null; expense_id: string | null; amount_paise: number; paid_at: string; cancelled_at: string | null }>) {
      const discountPaise = this.settlementDiscountOfPayment(p.id);
      addPayment(p.bill_id !== null ? `PURCHASE_BILL|${p.bill_id}` : `EXPENSE|${p.expense_id}`, p.amount_paise + discountPaise, p.paid_at, {
        id: p.id, ...(discountPaise > 0 ? { discountPaise } : {}), ...(p.cancelled_at === null ? {} : { cancelledOn: reversalDate(`je-supplier-payment-${p.id}-reversal`, p.cancelled_at) }),
      });
    }

    // Credit notes per invoice, read from the TABLE rather than inferred from entry-id prefixes.
    // One note is TWO journal entries - `je-credit-note-<id>` (its sales and GST) and
    // `je-credit-note-inventory-<id>` (the stock going back) - and they have to be ONE event. As
    // two, anything that acts on a note (the settlement true-up, a refund split) can catch one
    // entry and not the other, stranding COGS on a different date from the sales it belongs to.
    // CANCELLED notes are loaded as well as finalized ones. Their original entries are still in
    // the ledger, and if they were not claimed here they would fall into baseRows, become part of
    // the invoice from day one and re-measure months already reported - the S3-5 defect.
    const notesOf = new Map<string, Array<{ id: string; refundablePaise: number }>>();
    for (const n of this.db.prepare(
      "SELECT id, invoice_id, refundable_paise FROM credit_notes WHERE status IN ('FINALIZED', 'CANCELLED') AND before_opening = 0 ORDER BY created_at, rowid",
    ).all() as Array<{ id: string; invoice_id: string; refundable_paise: number }>) {
      const entry = { id: n.id, refundablePaise: n.refundable_paise };
      const list = notesOf.get(n.invoice_id);
      if (list === undefined) notesOf.set(n.invoice_id, [entry]); else list.push(entry);
    }

    // PURCHASE RETURNS (D9, owner ruling S16-7(1)) are the supplier-side mirror of credit notes and
    // run through exactly the same machinery. A return is ONE journal entry
    // (`je-purchase-return-<id>`: Dr PAYABLES and/or SUPPLIER_CREDITS, Cr EXPENSE/INVENTORY/input
    // GST, Dr PURCHASE_DISCOUNT), cancelled by `-reversal`. The part set against the open bill
    // (the PAYABLES debit) lowers what is still owed from the return date; the part already paid
    // (the SUPPLIER_CREDITS debit, read off the posted entry) is recognised, negatively, on the
    // date the supplier REFUNDS it. SUPPLIER_CREDITS itself is a settlement account and never a
    // performance line, so it is kept out of the cash rows (see the lineRows query).
    const returnsOf = new Map<string, Array<{ id: string; refundablePaise: number }>>();
    const supplierCreditOf = new Map<string, number>();
    for (const r of this.db.prepare(
      `SELECT je.id AS entry_id, COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS credit
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE jl.account = 'SUPPLIER_CREDITS' AND je.id LIKE 'je-purchase-return-%' GROUP BY je.id`,
    ).all() as Array<{ entry_id: string; credit: number }>) {
      supplierCreditOf.set(r.entry_id, r.credit);
    }
    for (const r of this.db.prepare(
      "SELECT id, bill_id FROM purchase_returns WHERE status IN ('FINALIZED', 'CANCELLED') AND before_opening = 0 ORDER BY created_at, rowid",
    ).all() as Array<{ id: string; bill_id: string }>) {
      const entry = { id: r.id, refundablePaise: supplierCreditOf.get(`je-purchase-return-${r.id}`) ?? 0 };
      const list = returnsOf.get(r.bill_id);
      if (list === undefined) returnsOf.set(r.bill_id, [entry]); else list.push(entry);
    }
    type Discharge = { dischargeId: string; amountPaise: number; date: string; cancelledOn?: string };
    const refundsOf = new Map<string, Discharge[]>();
    for (const r of this.db.prepare(
      "SELECT id, purchase_return_id, amount_paise, refunded_on, cancelled_on FROM supplier_refunds ORDER BY refunded_on, rowid",
    ).all() as Array<{ id: string; purchase_return_id: string; amount_paise: number; refunded_on: string; cancelled_on: string | null }>) {
      const list = refundsOf.get(r.purchase_return_id);
      // A cancelled refund stays at its own date; the walk takes it back on the cancel date.
      const entry: Discharge = {
        dischargeId: `supplier-refund:${r.id}`, amountPaise: r.amount_paise, date: r.refunded_on,
        ...(r.cancelled_on === null ? {} : { cancelledOn: r.cancelled_on }),
      };
      if (list === undefined) refundsOf.set(r.purchase_return_id, [entry]); else list.push(entry);
    }

    // Refunds, by the note they discharge (S4-1). A refund is the CASH event for the part of a
    // note that was never set against an open balance: S1-6 puts the reduction in the month the
    // money left, not the month the goods came back.
    const dischargesOf = new Map<string, Discharge[]>();
    const addDischarge = (noteId: string, dischargeId: string, amountPaise: number, date: string, cancelledOn: string | null): void => {
      const entry: Discharge = { dischargeId, amountPaise, date, ...(cancelledOn === null ? {} : { cancelledOn }) };
      const list = dischargesOf.get(noteId);
      if (list === undefined) dischargesOf.set(noteId, [entry]); else list.push(entry);
    };
    for (const r of this.db.prepare(
      "SELECT id, credit_note_id, amount_paise, refunded_on, cancelled_on FROM credit_note_refunds ORDER BY refunded_on, rowid",
    ).all() as Array<{ id: string; credit_note_id: string; amount_paise: number; refunded_on: string; cancelled_on: string | null }>) {
      addDischarge(r.credit_note_id, `refund:${r.id}`, r.amount_paise, r.refunded_on, r.cancelled_on);
    }
    // An application discharges the SOURCE note exactly as a refund does - S1-6 recognises it
    // when the credit is USED - and at the same moment settles the TARGET invoice, where it
    // behaves as a payment. One row, two documents. An undone use stays at its own date on both
    // sides and is taken back on the undo date (UNDISCHARGE on the note, UNPAY on the invoice).
    for (const a of this.db.prepare(
      "SELECT id, credit_note_id, invoice_id, amount_paise, applied_on, reversed_on FROM credit_note_applications ORDER BY applied_on, rowid",
    ).all() as Array<{ id: string; credit_note_id: string; invoice_id: string; amount_paise: number; applied_on: string; reversed_on: string | null }>) {
      addDischarge(a.credit_note_id, `apply:${a.id}`, a.amount_paise, a.applied_on, a.reversed_on);
      addPayment(`INVOICE|${a.invoice_id}`, a.amount_paise, a.applied_on, {
        id: `credit-apply:${a.id}`, ...(a.reversed_on === null ? {} : { cancelledOn: a.reversed_on }),
      });
    }
    // S22-3: an opening credit used on an invoice settles it on the day it is used, like a receipt
    // (the money came in before the opening date, so the sale is recognised when the credit is USED).
    // An undone use stays at its own date and is taken back on the undo date, as a cancelled receipt is.
    for (const a of this.db.prepare(
      "SELECT id, invoice_id, amount_paise, applied_on, reversed_on FROM opening_customer_credit_applications ORDER BY applied_on, rowid",
    ).all() as Array<{ id: string; invoice_id: string; amount_paise: number; applied_on: string; reversed_on: string | null }>) {
      // The id is what lets the walk take an undone use back (UNPAY); prefixed so it can never meet a receipt's id.
      addPayment(`INVOICE|${a.invoice_id}`, a.amount_paise, a.applied_on, {
        id: `opening-credit-use:${a.id}`, ...(a.reversed_on === null ? {} : { cancelledOn: a.reversed_on }),
      });
    }
    // S23-1: the supplier mirror. An opening supplier credit used on a bill settles it on the day it is used,
    // like a supplier payment; an undone use is taken back on the undo date.
    for (const a of this.db.prepare(
      "SELECT id, bill_id, amount_paise, applied_on, reversed_on FROM opening_supplier_credit_applications ORDER BY applied_on, rowid",
    ).all() as Array<{ id: string; bill_id: string; amount_paise: number; applied_on: string; reversed_on: string | null }>) {
      addPayment(`PURCHASE_BILL|${a.bill_id}`, a.amount_paise, a.applied_on, {
        id: `opening-supplier-credit-use:${a.id}`, ...(a.reversed_on === null ? {} : { cancelledOn: a.reversed_on }),
      });
    }

    // The document's own business and project (documents carry project_id, as the entries do).
    const businessClause = (filter.businessId === undefined ? "" : " AND business_id = ?") + (filter.projectId === undefined ? "" : " AND project_id = ?");
    const businessParams = [...(filter.businessId === undefined ? [] : [filter.businessId]), ...(filter.projectId === undefined ? [] : [filter.projectId])];
    const documents: Array<{ type: "INVOICE" | "PURCHASE_BILL" | "EXPENSE"; id: string; paidAtOnce: boolean; totalPaise: () => number }> = [];
    for (const row of this.db.prepare(`SELECT id, payment_account FROM invoices WHERE status IN ('FINALIZED', 'CANCELLED') AND before_opening = 0${businessClause} ORDER BY created_at, rowid`).all(...businessParams) as Array<{ id: string; payment_account: string }>) {
      documents.push({ type: "INVOICE", id: row.id, paidAtOnce: row.payment_account === "CASH", totalPaise: () => this.invoiceTotal(this.getInvoice(row.id)) });
    }
    for (const row of this.db.prepare(`SELECT id, payment_account FROM purchase_bills WHERE status IN ('FINALIZED', 'CANCELLED') AND before_opening = 0${businessClause} ORDER BY created_at, rowid`).all(...businessParams) as Array<{ id: string; payment_account: string }>) {
      documents.push({ type: "PURCHASE_BILL", id: row.id, paidAtOnce: row.payment_account === "CASH", totalPaise: () => this.getPurchaseBill(row.id).totalPaise });
    }
    for (const row of this.db.prepare(`SELECT id, payment_account FROM expenses WHERE status IN ('FINALIZED', 'CANCELLED') AND before_opening = 0${businessClause} ORDER BY created_at, rowid`).all(...businessParams) as Array<{ id: string; payment_account: string }>) {
      documents.push({ type: "EXPENSE", id: row.id, paidAtOnce: row.payment_account === "CASH", totalPaise: () => this.getExpense(row.id).totalPaise });
    }

    const recognitions: CashRecognitionRow[] = [];
    const invoiceCollections: Array<{ date: string; amountPaise: number }> = [];
    const sumByAccount = (rows: ReadonlyArray<(typeof lineRows)[number]>): Natural[] => {
      const sums = new Map<string, number>();
      for (const row of rows) sums.set(row.account, (sums.get(row.account) ?? 0) + natural(row));
      return [...sums.entries()].map(([account, amountPaise]) => ({ account, amountPaise }));
    };

    // ROUNDING. Each line of an allocation is rounded on its own, so the shares need not sum to
    // the cash that moved (Rs 118 invoice, Rs 50 paid: 4,237 + 381 + 381 = 4,999 against 5,000).
    // `roundingFor` returns the ROUNDING recognition that makes this one event sum to the cash
    // EXACTLY (0 when there is no gap).
    //
    // Direction: an invoice is measured credit-positive (SALES and OUTPUT GST are credits that add
    // up to what the customer owes); a bill or expense debit-positive. ROUNDING is a credit-normal
    // INCOME account, so on an invoice its natural amount equals the gap, and on a bill it is the
    // NEGATIVE of the gap - a bill whose expense shares came in a paisa under what was paid shows
    // ROUNDING as a paisa of expense. One signed account, never an income side and an expense side.
    //
    // It carries the date and document of the event that caused it, so a reported month never
    // moves. It is deliberately NOT added to `recognised` or `current`: the settlement true-up
    // would then "correct" it away, and it is an artefact of the cash, not a line of the document.
    //
    // TOLERANCE, checked PER ALLOCATION and never on a report total (see
    // assertRoundingWithinTolerance). `lineCount` is the bound for THIS allocation.
    const unearnedShareOf = (shares: ReadonlyArray<{ account: string; amountPaise: number }>): number =>
      shares.reduce((total, share) => total + (share.account === "UNEARNED_REVENUE" ? share.amountPaise : 0), 0);
    const roundingFor = (
      doc: { type: "INVOICE" | "PURCHASE_BILL" | "EXPENSE"; id: string },
      cashPaise: number,
      shares: ReadonlyArray<{ account: string; amountPaise: number }>,
      lineCount: number,
    ): number => {
      const docSign = doc.type === "INVOICE" ? 1 : -1;
      const recognisedPaise = shares.reduce((total, share) => total + (creditNormal(share.account) ? 1 : -1) * docSign * share.amountPaise, 0);
      assertRoundingWithinTolerance({ documentType: doc.type, documentId: doc.id, cashPaise, recognisedPaise, lineCount });
      return (cashPaise - recognisedPaise) * docSign;
    };

    for (const doc of documents) {
      const key = `${doc.type}|${doc.id}`;
      const docLines = byDocument.get(key) ?? [];
      if (docLines.length === 0) continue;

      if (doc.paidAtOnce) {
        // A2 slice 2: a note (or return) on a paid-at-once document posts its value to Customer /
        // Supplier Credits and moves no cash, so it must not count on its own date. It counts when
        // its credit is refunded or used (the discharge), and is taken back when that is cancelled.
        // Its entries (value, stock, cancel, cancel-stock) are held out of the per-entry path below.
        // A note with nothing owed back (refundable 0 - one made before this rule) keeps the old path.
        const heldNotes = doc.type === "INVOICE" ? notesOf.get(doc.id) ?? [] : doc.type === "PURCHASE_BILL" ? returnsOf.get(doc.id) ?? [] : [];
        const heldRole = new Map<string, { noteId: string; part: "VALUE" | "STOCK" | "CANCEL" }>();
        for (const note of heldNotes) {
          if (note.refundablePaise <= 0) continue;
          if (doc.type === "INVOICE") {
            heldRole.set(`je-credit-note-${note.id}`, { noteId: note.id, part: "VALUE" });
            heldRole.set(`je-credit-note-inventory-${note.id}`, { noteId: note.id, part: "STOCK" });
            heldRole.set(`je-credit-note-cancel-${note.id}`, { noteId: note.id, part: "CANCEL" });
            heldRole.set(`je-credit-note-cancel-inventory-${note.id}`, { noteId: note.id, part: "CANCEL" });
          } else {
            heldRole.set(`je-purchase-return-${note.id}`, { noteId: note.id, part: "VALUE" });
            heldRole.set(`je-purchase-return-${note.id}-reversal`, { noteId: note.id, part: "CANCEL" });
          }
        }
        // Cash moved when each entry was posted: ratio 1 at that entry's own date.
        const entries = new Map<string, Array<(typeof lineRows)[number]>>();
        const heldRows = new Map<string, { value: Array<(typeof lineRows)[number]>; stock: Array<(typeof lineRows)[number]> }>();
        for (const row of docLines) {
          const held = heldRole.get(row.entry_id);
          if (held !== undefined) {
            if (held.part === "CANCEL") continue; // a cancelled note has nothing live discharged: its entries net to nil
            let bucket = heldRows.get(held.noteId);
            if (bucket === undefined) { bucket = { value: [], stock: [] }; heldRows.set(held.noteId, bucket); }
            (held.part === "VALUE" ? bucket.value : bucket.stock).push(row);
            continue;
          }
          const list = entries.get(row.entry_id);
          if (list === undefined) entries.set(row.entry_id, [row]); else list.push(row);
        }
        for (const [noteId, bucket] of heldRows) {
          if (bucket.value.length === 0 && bucket.stock.length === 0) continue;
          const lines = sumByAccount([...bucket.value, ...bucket.stock]);
          const inclusivePaise = -sumByAccount(bucket.value).reduce(
            (total, line) => total + (doc.type === "INVOICE" ? 1 : creditNormal(line.account) ? -1 : 1) * line.amountPaise, 0,
          );
          if (inclusivePaise <= 0) continue;
          type HeldEvent = { kind: "DISCHARGE" | "UNDISCHARGE"; date: string; dischargeId: string; amountPaise: number };
          const heldEvents: HeldEvent[] = [];
          for (const discharge of (doc.type === "INVOICE" ? dischargesOf : refundsOf).get(noteId) ?? []) {
            heldEvents.push({ kind: "DISCHARGE", date: discharge.date, dischargeId: discharge.dischargeId, amountPaise: discharge.amountPaise });
            if (discharge.cancelledOn !== undefined) {
              heldEvents.push({
                kind: "UNDISCHARGE", date: discharge.cancelledOn < discharge.date ? discharge.date : discharge.cancelledOn,
                dischargeId: discharge.dischargeId, amountPaise: discharge.amountPaise,
              });
            }
          }
          // Same day: the discharge first, so a refund cancelled the day it was made nets to nothing.
          heldEvents.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.kind === "DISCHARGE" ? 0 : 1) - (b.kind === "DISCHARGE" ? 0 : 1)));
          let dischargedPaise = 0;
          const heldLedger = new Map<string, { appliedPaise: number; shares: Array<{ account: string; amountPaise: number }>; roundingPaise: number }>();
          for (const event of heldEvents) {
            if (event.kind === "DISCHARGE") {
              const after = Math.min(dischargedPaise + event.amountPaise, inclusivePaise);
              if (after <= dischargedPaise) continue;
              const appliedPaise = after - dischargedPaise;
              const allocated = allocateProportionally({
                lineAmountsPaise: lines.map((line) => line.amountPaise),
                totalPaise: inclusivePaise,
                paidBeforePaise: dischargedPaise,
                paidAfterPaise: after,
              });
              dischargedPaise = after;
              const shares = lines.map((line, index) => ({ account: line.account, amountPaise: allocated[index] as number })).filter((line) => line.amountPaise !== 0);
              const gap = shares.length > 0 ? roundingFor(doc, -appliedPaise, shares, lines.length) : 0;
              if (inPeriod(event.date)) {
                for (const share of shares) {
                  recognitions.push({ date: event.date, account: share.account, amountPaise: share.amountPaise, documentType: doc.type, documentId: doc.id });
                }
                if (gap !== 0) recognitions.push({ date: event.date, account: ROUNDING_ACCOUNT, amountPaise: gap, documentType: doc.type, documentId: doc.id });
                if (doc.type === "INVOICE") invoiceCollections.push({ date: event.date, amountPaise: -event.amountPaise });
              }
              heldLedger.set(event.dischargeId, { appliedPaise: shares.length > 0 ? appliedPaise : 0, shares, roundingPaise: gap });
              continue;
            }
            const done = heldLedger.get(event.dischargeId);
            if (done === undefined) continue;
            if (inPeriod(event.date)) {
              for (const share of done.shares) {
                recognitions.push({ date: event.date, account: share.account, amountPaise: -share.amountPaise, documentType: doc.type, documentId: doc.id });
              }
              if (done.roundingPaise !== 0) recognitions.push({ date: event.date, account: ROUNDING_ACCOUNT, amountPaise: -done.roundingPaise, documentType: doc.type, documentId: doc.id });
              if (doc.type === "INVOICE") invoiceCollections.push({ date: event.date, amountPaise: event.amountPaise });
            }
            dischargedPaise -= done.appliedPaise;
            heldLedger.delete(event.dischargeId);
          }
        }
        for (const entryLines of entries.values()) {
          const date = (entryLines[0] as (typeof lineRows)[number]).entry_date;
          if (!inPeriod(date)) continue;
          for (const line of sumByAccount(entryLines)) {
            if (line.amountPaise !== 0) recognitions.push({ date, account: line.account, amountPaise: line.amountPaise, documentType: doc.type, documentId: doc.id });
          }
          if (doc.type === "INVOICE") {
            const gross = entryLines
              .filter((row) => row.account === "SALES" || row.account === "ROUND_OFF" || row.account.startsWith("OUTPUT_"))
              .reduce((total, row) => total + natural(row), 0);
            if (gross !== 0) invoiceCollections.push({ date, amountPaise: gross });
          }
        }
        continue;
      }

      // Credit document: an EVENT-ORDERED walk of its credit notes and payments (decision S2-2).
      //
      // At a credit note the remainder is RE-BASED: from then on, what is still to be recognised
      // is (the lines as they now stand, less what is already recognised) measured over (what is
      // still owed). Recognitions already emitted are never revisited, so a month that has been
      // reported cannot move - which is what S1-6 requires.
      //
      // Simply dividing by the net total instead looks equivalent and is not: it re-measures
      // EVERY earlier payment against the new lines, so returning a line that carried no COGS
      // silently raised the COGS of an earlier, closed month. The walk keeps the note's effect
      // entirely in the future, and still converges - once everything owed has been paid, the
      // remaining balance is nil and every remaining line has been recognised.
      const totalPaise = doc.totalPaise();
      if (totalPaise <= 0) continue;

      type Event =
        | { kind: "NOTE"; date: string; noteId: string; lines: readonly Natural[]; inclusivePaise: number; offsetPaise: number }
        | { kind: "PAYMENT"; date: string; amountPaise: number; paymentId?: string }
        | { kind: "DISCHARGE"; date: string; noteId: string; amountPaise: number; dischargeId: string }
        // A refund is cancelled, or a credit use undone: that discharge is taken back on the cancel date.
        | { kind: "UNDISCHARGE"; date: string; noteId: string; dischargeId: string }
        | { kind: "CANCEL"; date: string; noteId: string }
        // A payment is cancelled: its recognitions are taken back on the DATE OF ITS REVERSAL (D16).
        | { kind: "UNPAY"; date: string; paymentId: string }
        // The document itself is cancelled, after its payments were: what is left recognised is taken back.
        | { kind: "DOCCANCEL"; date: string; lines: readonly Natural[] };

      // Partition the document's lines by EXACT entry id against the notes the table reports,
      // never by an id prefix: a prefix test silently swallows any future entry that happens to
      // start the same way, and a reversal landing in baseRows would become part of the invoice
      // from day one and re-measure months already reported (the S3-5 defect).
      // On a bill the "notes" are its purchase returns (D9).
      const notes = doc.type === "INVOICE" ? notesOf.get(doc.id) ?? [] : doc.type === "PURCHASE_BILL" ? returnsOf.get(doc.id) ?? [] : [];
      // Entry id -> which note, and which PART of it. Exact ids throughout: a startsWith test
      // would put `je-credit-note-cancel-inventory-x` in the wrong bucket, and would silently
      // swallow any future entry that happened to share the prefix.
      const entryRole = new Map<string, string>();
      for (const note of notes) {
        if (doc.type === "INVOICE") {
          entryRole.set(`je-credit-note-${note.id}`, `${note.id}|VALUE`);
          entryRole.set(`je-credit-note-inventory-${note.id}`, `${note.id}|STOCK`);
          entryRole.set(`je-credit-note-cancel-${note.id}`, `${note.id}|CANCEL`);
          entryRole.set(`je-credit-note-cancel-inventory-${note.id}`, `${note.id}|CANCEL`);
        } else {
          entryRole.set(`je-purchase-return-${note.id}`, `${note.id}|VALUE`);
          entryRole.set(`je-purchase-return-${note.id}-reversal`, `${note.id}|CANCEL`);
        }
      }
      const docPayments = paymentsOf.get(key) ?? [];
      // Only a document that had a payment CANCELLED needs its own cancellation read as an event:
      // it was paid, the payment was undone, and only then was the document cancelled. Everything
      // else keeps the long-standing behaviour (a reversal of an unpaid document nets to nothing).
      const docHasCancelledPayment = docPayments.some((p) => p.cancelledOn !== undefined);
      const rowsOf = new Map<string, Array<(typeof lineRows)[number]>>();
      const baseRows: Array<(typeof lineRows)[number]> = [];
      const docCancelRows: Array<(typeof lineRows)[number]> = [];
      for (const row of docLines) {
        const key = entryRole.get(row.entry_id);
        if (key === undefined) {
          if (docHasCancelledPayment && row.entry_id.endsWith("-reversal")) docCancelRows.push(row); else baseRows.push(row);
          continue;
        }
        const list = rowsOf.get(key);
        if (list === undefined) rowsOf.set(key, [row]); else list.push(row);
      }
      const events: Event[] = [];
      for (const note of notes) {
        const valueRows = rowsOf.get(`${note.id}|VALUE`) ?? [];
        const stockRows = rowsOf.get(`${note.id}|STOCK`) ?? [];
        const cancelRows = rowsOf.get(`${note.id}|CANCEL`) ?? [];
        if (valueRows.length === 0 && stockRows.length === 0) continue;
        const dateRow = (valueRows[0] ?? stockRows[0]) as (typeof lineRows)[number];
        // The note's tax-inclusive value: the negated sum of its SALES and GST lines. The stock
        // entry moves cost between accounts and takes nothing off the bill, so it is excluded
        // here but included in the lines. CUSTOMER_CREDITS is a settlement role and so never
        // reaches these rows at all - which is why it had to be one.
        // On a bill the lines are measured debit-positive (see roundingFor), so credit-normal
        // lines (a returned header discount) count the other way.
        const inclusivePaise = -sumByAccount(valueRows).reduce(
          (total, line) => total + (doc.type === "INVOICE" ? 1 : creditNormal(line.account) ? -1 : 1) * line.amountPaise, 0,
        );
        events.push({
          kind: "NOTE",
          date: dateRow.entry_date,
          noteId: note.id,
          lines: sumByAccount([...valueRows, ...stockRows]),
          inclusivePaise,
          // Only the part set against an OPEN BALANCE takes anything off the bill. The rest is
          // money owed back, and nothing is recognised for it until it is actually discharged.
          offsetPaise: Math.max(0, inclusivePaise - note.refundablePaise),
        });
        for (const discharge of (doc.type === "INVOICE" ? dischargesOf : refundsOf).get(note.id) ?? []) {
          events.push({ kind: "DISCHARGE", date: discharge.date, noteId: note.id, amountPaise: discharge.amountPaise, dischargeId: discharge.dischargeId });
          if (discharge.cancelledOn !== undefined) {
            // Never earlier than the discharge itself, so the take-back can always find what it undoes.
            events.push({
              kind: "UNDISCHARGE", date: discharge.cancelledOn < discharge.date ? discharge.date : discharge.cancelledOn,
              noteId: note.id, dischargeId: discharge.dischargeId,
            });
          }
        }
        // A cancelled note is NOT erased from the walk. It stands at its own date, and a second
        // event undoes it on the CANCEL date, so a month that has been reported never moves.
        if (cancelRows.length > 0) {
          events.push({ kind: "CANCEL", date: (cancelRows[0] as (typeof lineRows)[number]).entry_date, noteId: note.id });
        }
      }
      for (const payment of docPayments) {
        const paidOn = istDateOf(payment.paidAt);
        events.push({ kind: "PAYMENT", date: paidOn, amountPaise: payment.amountPaise, ...(payment.id === undefined ? {} : { paymentId: payment.id }) });
        // S17-7: "Discount received" is income the day the discount is taken, and is taken back on
        // the day the payment is cancelled (never rewriting the month it was first recognised).
        // S21-2: "Discount allowed" (customer side) is the same, as an expense.
        const discountAccount = doc.type === "INVOICE" ? "DISCOUNT_ALLOWED" : "PURCHASE_DISCOUNT";
        if (payment.discountPaise !== undefined && payment.discountPaise > 0) {
          if (inPeriod(paidOn)) {
            recognitions.push({ date: paidOn, account: discountAccount, amountPaise: payment.discountPaise, documentType: doc.type, documentId: doc.id });
          }
          if (payment.cancelledOn !== undefined) {
            const takenBackOn = payment.cancelledOn < paidOn ? paidOn : payment.cancelledOn;
            if (inPeriod(takenBackOn)) {
              recognitions.push({ date: takenBackOn, account: discountAccount, amountPaise: -payment.discountPaise, documentType: doc.type, documentId: doc.id });
            }
          }
        }
        if (payment.cancelledOn !== undefined && payment.id !== undefined) {
          // Never earlier than the payment itself, so the take-back can always find what it undoes.
          events.push({ kind: "UNPAY", date: payment.cancelledOn < paidOn ? paidOn : payment.cancelledOn, paymentId: payment.id });
        }
      }
      if (docCancelRows.length > 0) {
        events.push({ kind: "DOCCANCEL", date: (docCancelRows[0] as (typeof lineRows)[number]).entry_date, lines: sumByAccount(docCancelRows) });
      }
      // Notes before payments before refunds on the same day: the note reduces the bill, cash is
      // applied to whatever is left of it, and only then can anything be given back. Documented
      // because the orders give different figures. A cancelled payment is taken back after that
      // day's receipts (one cancelled the day it was made nets to nothing), and a document's own
      // cancellation comes last.
      const rank = (event: Event): number =>
        event.kind === "NOTE" ? 0 : event.kind === "PAYMENT" ? 1 : event.kind === "DISCHARGE" ? 2
          : event.kind === "CANCEL" ? 3 : event.kind === "UNPAY" || event.kind === "UNDISCHARGE" ? 4 : 5;
      events.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : rank(a) - rank(b)));

      const current = new Map<string, number>();
      for (const line of sumByAccount(baseRows)) current.set(line.account, line.amountPaise);
      const recognised = new Map<string, number>();
      let balancePaise = totalPaise;
      let cashPaise = 0;

      // A SEGMENT is the stretch between two credit notes. Inside it the cumulative allocator
      // runs exactly as it always did - paidBefore/paidAfter against the segment's own lines and
      // balance - so a document with NO credit notes behaves identically to before, by
      // construction. (Restarting the allocator at every payment instead would silently change
      // the intermediate shares of every multi-payment bill, expense and uncredited invoice:
      // with one line of 10 against a total of 30 and payments of 1, 1 and 28, the second
      // payment recognises 1 cumulatively but 0 if each payment is allocated on its own.)
      // Only a note opens a new segment, re-based on what is left.
      let segmentLines = [...current.keys()].sort();
      let segmentAmounts = segmentLines.map((account) => current.get(account) ?? 0);
      let segmentBalance = balancePaise;
      let segmentPaid = 0;
      // Lines of every credit note folded into this document so far: extra tolerance for the
      // payments after a note, which carry the note's own (uncashed) rounding gap.
      let noteLineSlack = 0;

      const openSegment = (): void => {
        segmentLines = [...current.keys()].sort();
        segmentAmounts = segmentLines.map((account) => (current.get(account) ?? 0) - (recognised.get(account) ?? 0));
        segmentBalance = balancePaise - cashPaise;
        segmentPaid = 0;
      };

      // Each note runs ONE cumulative allocator over its own tax-inclusive value. The offset
      // share is consumed first, then every discharge in turn, so the shares telescope exactly as
      // a document's payments do: once a note is fully discharged it has recognised precisely its
      // own lines, however many odd-sized refunds came first.
      const noteLedger = new Map<
        string,
        {
          lines: readonly Natural[];
          inclusivePaise: number;
          dischargedPaise: number;
          offsetPaise: number;
          /** Exactly what this note folded into the document, so a cancellation can take back that and no more. */
          folded: Array<{ account: string; amountPaise: number }>;
        }
      >();
      // What the last dischargeShares call actually applied (capped at what the note had left) and how
      // many lines it spread over: the cash side of the rounding tie, and its tolerance.
      let lastDischargeAppliedPaise = 0;
      let lastDischargeLineCount = 0;
      const paymentLedger = new Map<string, { amountPaise: number; shares: Array<{ account: string; amountPaise: number; rounding: boolean }> }>();
      // What each discharge recognised, kept so a cancelled refund or an undone use can take back exactly that.
      const dischargeLedger = new Map<
        string,
        { noteId: string; appliedPaise: number; shares: Array<{ account: string; amountPaise: number }>; roundingPaise: number; collectionPaise: number }
      >();
      const dischargeShares = (noteId: string, amountPaise: number): Array<{ account: string; amountPaise: number }> => {
        const state = noteLedger.get(noteId);
        if (state === undefined || state.inclusivePaise <= 0 || amountPaise <= 0) return [];
        const before = state.dischargedPaise;
        const after = Math.min(before + amountPaise, state.inclusivePaise);
        if (after <= before) return [];
        lastDischargeAppliedPaise = after - before;
        lastDischargeLineCount = state.lines.length;
        const shares = allocateProportionally({
          lineAmountsPaise: state.lines.map((line) => line.amountPaise),
          totalPaise: state.inclusivePaise,
          paidBeforePaise: before,
          paidAfterPaise: after,
        });
        state.dischargedPaise = after;
        return state.lines
          .map((line, index) => ({ account: line.account, amountPaise: shares[index] as number }))
          .filter((line) => line.amountPaise !== 0);
      };

      for (const event of events) {
        if (event.kind === "DISCHARGE") {
          // The note is being given back - as cash, or as credit set against a later invoice. The note's held lines are recognised NOW, in the
          // refund's own month - the owner's S4-6 figures. current and recognised move together,
          // so the running segment is untouched and must NOT be reopened: resetting it here would
          // restart the cumulative allocator mid-segment and silently change the shares of every
          // later payment.
          const dischargeLines = dischargeShares(event.noteId, event.amountPaise);
          for (const line of dischargeLines) {
            current.set(line.account, (current.get(line.account) ?? 0) + line.amountPaise);
            recognised.set(line.account, (recognised.get(line.account) ?? 0) + line.amountPaise);
            if (inPeriod(event.date)) {
              recognitions.push({ date: event.date, account: line.account, amountPaise: line.amountPaise, documentType: doc.type, documentId: doc.id });
            }
          }
          // A refund or application IS a cash event (the money left, or the credit was used): the
          // note's lines are recognised now, negatively, so the cash side is MINUS what was applied.
          // Nothing discharged (no shares) means no event to tie. The NOTE's own fold into the
          // document is NOT tied: no cash moves when a note is set against an open balance.
          let gap = 0;
          if (dischargeLines.length > 0) {
            gap = roundingFor(doc, -lastDischargeAppliedPaise, dischargeLines, lastDischargeLineCount);
            if (gap !== 0 && inPeriod(event.date)) {
              recognitions.push({ date: event.date, account: ROUNDING_ACCOUNT, amountPaise: gap, documentType: doc.type, documentId: doc.id });
            }
          }
          dischargeLedger.set(event.dischargeId, {
            noteId: event.noteId,
            appliedPaise: dischargeLines.length > 0 ? lastDischargeAppliedPaise : 0,
            shares: dischargeLines,
            roundingPaise: gap,
            collectionPaise: event.amountPaise,
          });
          // Gross collections fall by what went back out, or gross would stop equalling
          // income + GST once the invoice had converged.
          if (doc.type === "INVOICE" && inPeriod(event.date)) {
            invoiceCollections.push({ date: event.date, amountPaise: -event.amountPaise });
          }
          continue;
        }
        if (event.kind === "UNDISCHARGE") {
          // Take back exactly what this discharge recognised, on the cancel date. Its own month
          // stands. current and recognised move together, so the segment is NOT reopened (as DISCHARGE).
          const done = dischargeLedger.get(event.dischargeId);
          if (done === undefined) continue;
          for (const share of done.shares) {
            current.set(share.account, (current.get(share.account) ?? 0) - share.amountPaise);
            recognised.set(share.account, (recognised.get(share.account) ?? 0) - share.amountPaise);
            if (inPeriod(event.date)) {
              recognitions.push({ date: event.date, account: share.account, amountPaise: -share.amountPaise, documentType: doc.type, documentId: doc.id });
            }
          }
          if (done.roundingPaise !== 0 && inPeriod(event.date)) {
            recognitions.push({ date: event.date, account: ROUNDING_ACCOUNT, amountPaise: -done.roundingPaise, documentType: doc.type, documentId: doc.id });
          }
          if (doc.type === "INVOICE" && inPeriod(event.date)) {
            invoiceCollections.push({ date: event.date, amountPaise: done.collectionPaise });
          }
          const state = noteLedger.get(done.noteId);
          if (state !== undefined) state.dischargedPaise -= done.appliedPaise;
          dischargeLedger.delete(event.dischargeId);
          continue;
        }
        if (event.kind === "CANCEL") {
          const state = noteLedger.get(event.noteId);
          if (state === undefined) continue;
          // Take back EXACTLY what the note folded in, and nothing else. Recognitions already
          // emitted stand: S1-6 forbids rewriting a month that has been reported, and this event
          // is dated at the cancellation, never back at the note.
          for (const line of state.folded) {
            current.set(line.account, (current.get(line.account) ?? 0) - line.amountPaise);
          }
          balancePaise += state.offsetPaise;
          state.folded = [];
          // Belt and braces: a cancelled note can carry no discharges (cancelCreditNote refuses
          // once any part has been refunded or applied), but this makes it impossible anyway.
          state.dischargedPaise = state.inclusivePaise;
          openSegment();
          continue;
        }
        if (event.kind === "UNPAY") {
          // D16: take back exactly what this payment recognised, on the cancellation's own date.
          // Its January recognitions stand; the correction is a separate, later movement.
          const paid = paymentLedger.get(event.paymentId);
          if (paid === undefined) continue;
          for (const share of paid.shares) {
            if (!share.rounding) recognised.set(share.account, (recognised.get(share.account) ?? 0) - share.amountPaise);
            if (inPeriod(event.date)) {
              recognitions.push({ date: event.date, account: share.account, amountPaise: -share.amountPaise, documentType: doc.type, documentId: doc.id });
            }
          }
          cashPaise -= paid.amountPaise;
          if (doc.type === "INVOICE" && inPeriod(event.date)) {
            invoiceCollections.push({ date: event.date, amountPaise: -(paid.amountPaise - unearnedShareOf(paid.shares)) });
          }
          paymentLedger.delete(event.paymentId);
          // What is still to be recognised is re-based on what is now outstanding, exactly as after a note.
          openSegment();
          continue;
        }
        if (event.kind === "DOCCANCEL") {
          // The document is cancelled (its payments were cancelled first): nothing is owed any
          // more and nothing stays recognised, taken back on the cancellation's own date.
          for (const line of event.lines) current.set(line.account, (current.get(line.account) ?? 0) + line.amountPaise);
          balancePaise = cashPaise;
          for (const account of [...current.keys()].sort()) {
            const trueUp = (current.get(account) ?? 0) - (recognised.get(account) ?? 0);
            if (trueUp === 0) continue;
            recognised.set(account, current.get(account) ?? 0);
            if (inPeriod(event.date)) {
              recognitions.push({ date: event.date, account, amountPaise: trueUp, documentType: doc.type, documentId: doc.id });
            }
          }
          openSegment();
          continue;
        }
        if (event.kind === "NOTE") {
          const state = {
            lines: event.lines,
            inclusivePaise: event.inclusivePaise,
            dischargedPaise: 0,
            offsetPaise: event.offsetPaise,
            folded: [] as Array<{ account: string; amountPaise: number }>,
          };
          noteLedger.set(event.noteId, state);
          noteLineSlack += event.lines.length;
          // Only the OFFSET share folds into the document now. A note worth more than the invoice
          // still owes has the remainder held back entirely until it is refunded or applied: S1-6
          // puts that reduction in the month it actually happens.
          const folded =
            event.inclusivePaise <= 0
              ? event.lines.map((line) => ({ account: line.account, amountPaise: line.amountPaise }))
              : dischargeShares(event.noteId, event.offsetPaise);
          for (const line of folded) current.set(line.account, (current.get(line.account) ?? 0) + line.amountPaise);
          state.folded = folded;
          balancePaise -= event.offsetPaise;
          // S4-3 (owner, 2026-11-17; AMENDS S2-2): a note that CLEARS what is owed is itself a
          // settlement event. S2-2 still governs the note's own lines - the returned goods never
          // hit the cash P&L on the note date - but once nothing is owed, the lines the customer
          // KEPT are fully settled and no later cash can ever recognise them. Without this the
          // cash view simply never reached accrual: a 10,000 of goods costing 6,000 plus 5,000 of
          // freight, paid 10,000 and then waived, left 200,000 paise of COGS stranded for good.
          //
          // The true-up is (lines as they now stand, less what is already recognised) PER
          // ACCOUNT, which is what makes it safe: an account the earlier payments over-recognised
          // - the share attributed to a line this note has just waived - comes out negative and
          // corrects itself, so no account is left overstated. S1-6 holds, because the entry is
          // dated at the NOTE, never back in the month already reported.
          if (balancePaise - cashPaise === 0) {
            for (const account of [...current.keys()].sort()) {
              const trueUp = (current.get(account) ?? 0) - (recognised.get(account) ?? 0);
              if (trueUp === 0) continue;
              recognised.set(account, current.get(account) ?? 0);
              if (inPeriod(event.date)) {
                recognitions.push({ date: event.date, account, amountPaise: trueUp, documentType: doc.type, documentId: doc.id });
              }
            }
          }
          openSegment();
          continue;
        }
        // What THIS payment recognised, kept so a later cancellation can take back exactly that.
        const paymentShares: Array<{ account: string; amountPaise: number; rounding: boolean }> = [];
        if (event.paymentId !== undefined) paymentLedger.set(event.paymentId, { amountPaise: event.amountPaise, shares: paymentShares });
        if (segmentBalance > 0) {
          const segmentPaidAfter = Math.min(segmentPaid + event.amountPaise, segmentBalance);
          if (segmentPaidAfter > segmentPaid) {
            const shares = allocateProportionally({
              lineAmountsPaise: segmentAmounts,
              totalPaise: segmentBalance,
              paidBeforePaise: segmentPaid,
              paidAfterPaise: segmentPaidAfter,
            });
            // Cash moved: tie this event's shares to it. The slack covers the credit-note fold (a
            // note's offset share is allocated without cash, so its own rounding gap is left in
            // the segment and comes out with the payments that follow).
            const gap = roundingFor(
              doc,
              segmentPaidAfter - segmentPaid,
              segmentLines.map((account, index) => ({ account, amountPaise: shares[index] as number })),
              segmentLines.length + noteLineSlack,
            );
            if (gap !== 0) paymentShares.push({ account: ROUNDING_ACCOUNT, amountPaise: gap, rounding: true });
            if (gap !== 0 && inPeriod(event.date)) {
              recognitions.push({ date: event.date, account: ROUNDING_ACCOUNT, amountPaise: gap, documentType: doc.type, documentId: doc.id });
            }
            segmentLines.forEach((account, index) => {
              const share = shares[index] as number;
              if (share === 0) return;
              paymentShares.push({ account, amountPaise: share, rounding: false });
              // Accumulated whether or not it falls in the reported period: the filter decides
              // what is SHOWN, never what has been recognised, or a date range would double count.
              recognised.set(account, (recognised.get(account) ?? 0) + share);
              if (inPeriod(event.date)) {
                recognitions.push({ date: event.date, account, amountPaise: share, documentType: doc.type, documentId: doc.id });
              }
            });
          }
          segmentPaid = segmentPaidAfter;
        }
        if (doc.type === "INVOICE" && inPeriod(event.date)) {
          // The Unearned Revenue share of a collection (a subscription advance, or the settlement part of an invoice) is
          // not a sale: gross sales count only what the paid-at-once path counts (Sales, GST, round-off).
          invoiceCollections.push({ date: event.date, amountPaise: event.amountPaise - unearnedShareOf(paymentShares) });
        }
        cashPaise += event.amountPaise;
      }
    }

    // MONEY VOUCHERS (R12b). A Receipt or Payment Voucher moves money against any account (interest,
    // capital, a loan, bank charges, GST paid), so it is cash on its OWN date: each non-settlement
    // line (settlement accounts are already excluded from lineRows) is recognised in full on the
    // entry's date. A reversal is a mirror entry of the same source type, so it recognises the
    // negative on ITS date, with no special case. INTERNAL_TRANSFER entries touch only settlement
    // accounts, so they leave lineRows altogether and nothing is recognised for them.
    // CHALLANS (magazine subscriptions) follow the same rule. A challan is the delivery that earns the sale (Dr UNEARNED_REVENUE
    // / Cr SALES) and its stock cost (Dr COGS / Cr INVENTORY): the cash arrived earlier, on the subscription invoice, so each
    // challan entry and its reversal is recognised in full on its OWN entry date. The subscription invoice itself carries no
    // income (only UNEARNED_REVENUE), so it adds nothing here.
    for (const row of lineRows) {
      if (row.source_type !== "MONEY_VOUCHER" && row.source_type !== "CHALLAN") continue;
      if (filter.businessId !== undefined && row.business_id !== filter.businessId) continue;
      if (filter.projectId !== undefined && row.project_id !== filter.projectId) continue;
      if (!inPeriod(row.entry_date)) continue;
      const amountPaise = natural(row);
      if (amountPaise !== 0) {
        recognitions.push({ date: row.entry_date, account: row.account, amountPaise, documentType: row.source_type === "CHALLAN" ? "CHALLAN" : "MONEY_VOUCHER", documentId: row.source_id });
        // A delivery is the sale: its Sales line (and its reversal, negative) is gross sales on its own date.
        if (row.source_type === "CHALLAN" && row.account === "SALES") invoiceCollections.push({ date: row.entry_date, amountPaise });
      }
    }

    // Opening CUSTOMER balances (S5-2, R4b). An opening balance of Y carrying income X (0 <= X <= Y)
    // recognises X x collected / Y on the CASH basis, on each RECEIPT'S date (S1-6). X = 0 recognises
    // nothing: the sale predates the books and the collection is a balance-sheet movement only.
    //
    // It uses allocateProportionally, the SAME cumulative allocator every invoice uses, so the shares
    // telescope and the last receipt trues up to X exactly - there is deliberately no second formula
    // here (a parallel one is how S3-4 and S3-5 happened).
    //
    // The opening entry's own income line is NOT passed through on its own date: this block is the
    // only thing that visits it. It is matched by the EXACT journal-entry id the balance row
    // carries, never by prefix or by source id alone (a general opening set can share a source id
    // with a sub-ledger balance), so nothing else under OPENING_BALANCE can leak in.
    // Opening balances belong to no project, so a per-project view has none to show.
    if (filter.projectId === undefined) {
      const receiptsOf = new Map<string, Array<{ amountPaise: number; date: string }>>();
      for (const r of this.db.prepare(
        "SELECT opening_customer_balance_id AS id, amount_paise, received_on FROM opening_balance_receipts ORDER BY received_on, rowid",
      ).all() as Array<{ id: string; amount_paise: number; received_on: string }>) {
        const list = receiptsOf.get(r.id);
        const entry = { amountPaise: r.amount_paise, date: r.received_on };
        if (list === undefined) receiptsOf.set(r.id, [entry]); else list.push(entry);
      }
      for (const b of this.db.prepare(
        `SELECT id, amount_paise, journal_entry_id FROM opening_customer_balances
          WHERE reversed_at IS NULL AND income_paise > 0${filter.businessId === undefined ? "" : " AND business_id = ?"}
          ORDER BY created_at, rowid`,
      ).all(...(filter.businessId === undefined ? [] : [filter.businessId])) as Array<{ id: string; amount_paise: number; journal_entry_id: string }>) {
        // Performance lines only, found by CLASS (the equity plug is not income), of the one entry.
        const performance = sumByAccount(
          (byDocument.get(`OPENING_BALANCE|${b.id}`) ?? []).filter((row) => {
            const type = classes.get(row.account)?.type;
            return row.entry_id === b.journal_entry_id && (type === "INCOME" || type === "EXPENSE");
          }),
        ).filter((line) => line.amountPaise !== 0);
        if (performance.length === 0) continue;
        let collectedPaise = 0;
        for (const receipt of receiptsOf.get(b.id) ?? []) {
          const afterPaise = Math.min(collectedPaise + receipt.amountPaise, b.amount_paise);
          if (afterPaise <= collectedPaise) continue;
          const shares = allocateProportionally({
            lineAmountsPaise: performance.map((line) => line.amountPaise),
            totalPaise: b.amount_paise,
            paidBeforePaise: collectedPaise,
            paidAfterPaise: afterPaise,
          });
          collectedPaise = afterPaise;
          if (!inPeriod(receipt.date)) continue;
          performance.forEach((line, index) => {
            const share = shares[index] as number;
            if (share === 0) return;
            recognitions.push({ date: receipt.date, account: line.account, amountPaise: share, documentType: "OPENING_BALANCE", documentId: b.id });
            if (classes.get(line.account)?.type === "INCOME") invoiceCollections.push({ date: receipt.date, amountPaise: share });
          });
        }
      }
    }
    return { recognitions, invoiceCollections };
  }

  public getBalanceSheet(filter: AsAtReportFilter = {}): BalanceSheetReport {
    if (filter.projectId !== undefined) {
      throw new RepositoryValidationError(
        "The Balance Sheet cannot be filtered by project: there is no per-project Balance Sheet. Use the Profit and Loss, Trial Balance or General Ledger for a project.",
      );
    }
    const rows = this.getReportAccountRows(filter);
    // Every section is a CLASS. Because the three classes below partition the balance-sheet rows
    // exactly, and income less expenses becomes retained earnings, the sheet cannot be
    // unbalanced by an account nobody remembered to add to a list.
    const assets = rows.filter((row) => row.type === "ASSET");
    // Liabilities and equity are credit-normal: present them as credit - debit so owed and
    // contributed amounts read positive.
    const creditSide = (row: ClassifiedReportAccountRow) => ({ ...row, balancePaise: row.creditPaise - row.debitPaise });
    const liabilities = rows.filter((row) => row.type === "LIABILITY").map(creditSide);
    const postedEquity = rows.filter((row) => row.type === "EQUITY").map(creditSide);
    // Retained earnings = all income less all expenses, so the sheet balances. It is DERIVED and
    // deliberately has no row in chart_accounts: nothing may ever post to it directly.
    const netProfitPaise = AccountingRepository.netProfitOf(rows);
    const retainedEarnings: ClassifiedReportAccountRow = {
      account: "RETAINED_EARNINGS",
      type: "EQUITY",
      role: null,
      debitPaise: netProfitPaise < 0 ? Math.abs(netProfitPaise) : 0,
      creditPaise: netProfitPaise > 0 ? netProfitPaise : 0,
      balancePaise: netProfitPaise,
    };
    const equity: readonly ClassifiedReportAccountRow[] = [...postedEquity, retainedEarnings];
    return {
      assets,
      liabilities,
      equity,
      totalAssetsPaise: assets.reduce((total, row) => total + row.balancePaise, 0),
      totalLiabilitiesPaise: liabilities.reduce((total, row) => total + row.balancePaise, 0),
      totalEquityPaise: equity.reduce((total, row) => total + row.balancePaise, 0),
      retainedEarnings: this.splitRetainedEarnings(filter, netProfitPaise),
    };
  }

  /** Income less expenses over a set of report rows. The one definition of net profit. */
  private static netProfitOf(rows: readonly ClassifiedReportAccountRow[]): number {
    return rows
      .filter((row) => row.type === "INCOME")
      .reduce((total, row) => total + row.creditPaise - row.debitPaise, 0)
      - rows
        .filter((row) => row.type === "EXPENSE")
        .reduce((total, row) => total + row.debitPaise - row.creditPaise, 0);
  }

  /** The day before an ISO date, used to close the brought-forward period at the year boundary. */
  private static dayBefore(date: string): string {
    const previous = new Date(`${date}T00:00:00.000Z`);
    previous.setUTCDate(previous.getUTCDate() - 1);
    return previous.toISOString().slice(0, 10);
  }

  /**
   * R5, presentation only: cut the derived retained-earnings figure at the financial-year start.
   *
   * The cut is a SINGLE date, and the upper bound is the sheet's own, so brought forward and
   * profit for the year partition `totalPaise` exactly - there is no third bucket an entry can
   * fall into. A split needs a business, because financial years belong to one (`financial_years
   * .business_id`); the consolidated sheet therefore cannot be split and says so rather than
   * guessing a year.
   */
  private splitRetainedEarnings(filter: AsAtReportFilter, totalPaise: number): RetainedEarningsBreakdown {
    const unsplit = (unsplitReason: string): RetainedEarningsBreakdown => ({ totalPaise, split: null, unsplitReason });
    const { businessId } = filter;
    if (businessId === undefined) {
      return unsplit(
        "This Balance Sheet covers every business at once, and each business keeps its own financial years, "
          + "so there is no single year to split at. Choose a business to see brought forward and profit for the year.",
      );
    }
    const years = this.listFinancialYears(businessId);
    if (years.length === 0) {
      return unsplit("This business has no financial year set up yet, so there is no year boundary to split at.");
    }
    // The year to report is the one containing the sheet's own date - its as-at date, or today
    // when it has none, which is the date an unbounded sheet is in fact read on.
    const onDate = filter.asAtDate ?? this.today();
    const year = years.find((candidate) => candidate.startsOn <= onDate && onDate <= candidate.endsOn);
    if (year === undefined) {
      return unsplit(`No financial year covers ${readableDate(onDate)}, so there is no year boundary to split at.`);
    }
    // Both parts are measured the same way the total was, with the SAME upper bound, so what the
    // sheet includes is exactly what the two parts add up to.
    const periodTo = filter.asAtDate ?? null;
    const broughtForwardPaise = AccountingRepository.netProfitOf(
      this.getReportAccountRows({ businessId, toDate: AccountingRepository.dayBefore(year.startsOn) }),
    );
    const profitForYearPaise = AccountingRepository.netProfitOf(
      this.getReportAccountRows({
        businessId,
        fromDate: year.startsOn,
        ...(periodTo === null ? {} : { toDate: periodTo }),
      }),
    );
    return {
      totalPaise,
      split: {
        financialYearId: year.id,
        startsOn: year.startsOn,
        endsOn: year.endsOn,
        periodFrom: year.startsOn,
        periodTo,
        broughtForwardPaise,
        profitForYearPaise,
      },
      unsplitReason: null,
    };
  }

  public getGeneralLedger(filter: PeriodReportFilter = {}): readonly GeneralLedgerRow[] {
    const { where, params } = this.reportConditions(filter);
    const rows = this.db
      .prepare(
        `SELECT je.id AS journal_entry_id, je.source_id, je.source_type, je.created_at, je.entry_date,
                je.description, je.is_reversal, jl.account, jl.debit_paise, jl.credit_paise
         FROM journal_entries je
         JOIN journal_lines jl ON jl.journal_entry_id = je.id
         ${where}
         ORDER BY je.entry_date, je.created_at, je.id, jl.id`,
      )
      .all(...params) as Array<{
      journal_entry_id: string;
      source_id: string;
      source_type: JournalSourceType;
      created_at: string;
      entry_date: string | null;
      description: string;
      is_reversal: number;
      account: AccountCode;
      debit_paise: number;
      credit_paise: number;
    }>;
    return rows.map((row) => ({
      journalEntryId: row.journal_entry_id,
      sourceId: row.source_id,
      sourceType: row.source_type,
      postedAt: row.created_at,
      entryDate: row.entry_date ?? row.created_at.slice(0, 10),
      description: row.description,
      isReversal: row.is_reversal === 1,
      account: row.account,
      debitPaise: row.debit_paise,
      creditPaise: row.credit_paise,
    }));
  }

  // ---------------------------------------------------------------------------
  // R7b. `reports-sales.ts` and `reports-transactions.ts` were written, tested and then never
  // wired up: nothing outside their own tests imported them, so not one of these reports could
  // be reached from the running app. These methods are the door. They hold no logic of their
  // own on purpose - the measurement stays in one place, and this file does not become a
  // second definition of what a sale is.
  // ---------------------------------------------------------------------------

  /** Sales by customer, net of credit notes, keyed on entry_date. */
  public getSalesByCustomer(filter: SalesReportFilter = {}): SalesReport<SalesByCustomerRow> {
    return salesByCustomer(this.db, filter);
  }

  /** Sales by business, net of credit notes. */
  public getSalesByBusiness(filter: SalesReportFilter = {}): SalesReport<SalesByBusinessRow> {
    return salesByBusiness(this.db, filter);
  }

  /** Sales by project, net of credit notes - the journal-anchored answer. */
  public getSalesByProjectReport(filter: SalesReportFilter = {}): SalesReport<SalesByProjectRow> {
    return salesByProject(this.db, filter);
  }

  /** Sales by GST treatment and rate, net of credit notes. */
  public getSalesByTax(filter: SalesReportFilter = {}): SalesReport<SalesByTaxRow> {
    return salesByTax(this.db, filter);
  }

  /** Credit notes with what each one still owes the customer. */
  public getCreditNoteReport(filter: CreditNoteReportFilter = {}): CreditNoteReport {
    return creditNoteReport(this.db, filter);
  }

  /** Sales returns, line by line and summarised by item. */
  public getSalesReturnReport(filter: CreditNoteReportFilter = {}): SalesReturnReport {
    return salesReturnReport(this.db, filter);
  }

  /** Every posted transaction in date order - the day book. */
  public getTransactionList(filter: TransactionReportFilter = {}): readonly TransactionListRow[] {
    return transactionListByDate(this.db, filter);
  }

  /** The same transactions grouped under the accounts they touched. */
  public getTransactionDetailByAccount(filter: TransactionReportFilter = {}): readonly TransactionDetailAccount[] {
    return transactionDetailByAccount(this.db, filter);
  }

  /** Stock movements with their source document. */
  public getStockMovementReport(filter: StockMovementFilter = {}): readonly StockMovementRow[] {
    return stockMovementReport(this.db, filter);
  }

  private insertJournalEntry(entry: JournalEntry, dimensions: { businessId: string; entryDate: string; projectId?: string }): void {
    postJournalEntry(this.db, entry, dimensions);
  }

  /**
   * What the invoice actually CHARGED before tax: lines, less the discount, plus any extra charge.
   * This - not the tax-inclusive total - is what a credit note's lines can be measured against,
   * because a note's lines are taxable amounts and its own GST is added on top of them.
   */
  private invoiceTaxableBase(invoice: Invoice): number {
    return invoice.lines.reduce((total, line) => total + line.quantity * line.unitPricePaise, 0)
      - (invoice.discountPaise ?? 0)
      + (invoice.extraChargePaise ?? 0);
  }

  /** The invoice's tax per rate group (I-Q3), with no validation: a posted invoice is already valid. */
  private invoiceBreakdown(invoice: Invoice): ReturnType<typeof computeTaxBreakdown> {
    return computeTaxBreakdown({
      lines: invoice.lines,
      discountPaise: invoice.discountPaise ?? 0,
      extraChargePaise: invoice.extraChargePaise ?? 0,
      taxType: invoice.taxType ?? "NONE",
      documentRateBasisPoints: invoice.taxRateBasisPoints ?? 0,
    });
  }

  /**
   * What the invoice is worth: pre-round total plus its previous subscription balances (exact paise) plus its
   * STORED round-off (I-Q10: never re-rounded). `invoiceBreakdown` stays lines-and-tax only: settlements are not
   * sales and carry no tax.
   */
  private invoiceTotal(invoice: Invoice): number {
    return this.invoiceBreakdown(invoice).preRoundTotalPaise + settlementTotalPaise(invoice.subscriptionSettlements) + (invoice.roundOffPaise ?? 0);
  }

  /**
   * Output GST still OWED on this invoice, per (account, rate): credits less debits over the
   * invoice's own entries and its notes. Journal-derived, so it is self-correcting. A line posted
   * before GST rates were tagged (NULL) counts at the invoice's own rate, which is the rate it was
   * charged at, so a note on an old invoice still finds its headroom.
   */
  private outputTaxHeadroomByRate(invoice: Invoice, account: string): Map<number, number> {
    const rows = this.db
      .prepare(
        `SELECT COALESCE(jl.tax_rate_basis_points, ?) AS rate,
                COALESCE(SUM(jl.credit_paise), 0) - COALESCE(SUM(jl.debit_paise), 0) AS headroom
           FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
          WHERE je.source_id = ? AND jl.account = ?
          GROUP BY rate`,
      )
      .all(invoice.taxRateBasisPoints ?? 0, invoice.id, account) as Array<{ rate: number; headroom: number }>;
    return new Map(rows.map((row) => [row.rate, row.headroom]));
  }

  /**
   * The tax-inclusive value of every FINALIZED credit note on this invoice - what has been taken
   * back off the customer's bill, and so off what they still owe.
   *
   * Read from the POSTED journal, not recomputed from the note lines. Recomputing would disagree
   * with the ledger the moment a note's tax is clamped (see creditNoteTaxPaise), and the figure
   * that decides what a customer may still pay has to be the one actually on the books.
   * The `je-credit-note-inventory-%` entries also match the id prefix but never touch the
   * settlement account, so filtering on that account excludes them.
   *
   * A CASH invoice's notes post to CUSTOMER_CREDITS, not the settlement account, so this is 0 for
   * them. Every caller works on credit documents (or guards cancel with liveNotes), so that is right.
   */
  private invoiceCreditedPaise(invoice: Invoice): number {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(jl.credit_paise) - SUM(jl.debit_paise), 0) AS credited
           FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
          WHERE je.source_id = ? AND je.id LIKE 'je-credit-note-%' AND jl.account = ?`,
      )
      .get(invoice.id, this.invoiceSettlementAccount(invoice)) as { credited: number };
    return row.credited;
  }

  /** Taxable value of this invoice's FINALIZED credit notes (the note being posted is still a draft). */
  private creditedTaxablePaise(invoiceId: string): number {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(cnl.quantity * cnl.unit_price_paise), 0) AS taxable
           FROM credit_note_lines cnl JOIN credit_notes cn ON cn.id = cnl.credit_note_id
          WHERE cn.invoice_id = ? AND cn.status = 'FINALIZED' AND cn.before_opening = 0`,
      )
      .get(invoiceId) as { taxable: number };
    return row.taxable;
  }

  /**
   * The rate a credit-note line is charged at (I-Q1): its own, else the rate of the invoice line it
   * gives back, else the invoice's. A document with no GST type charges nothing.
   */
  private creditNoteLineRate(invoice: Invoice, line: CreditNoteLine): number {
    if ((invoice.taxType ?? "NONE") === "NONE") return 0;
    if (line.taxRateBasisPoints !== undefined && line.taxRateBasisPoints !== null) return line.taxRateBasisPoints;
    const source = line.invoiceLineId === undefined ? undefined : invoice.lines.find((l) => l.id === line.invoiceLineId);
    return effectiveLineRate(invoice.taxType ?? "NONE", invoice.taxRateBasisPoints ?? 0, source?.taxRateBasisPoints);
  }

  /** The GST a draft note WOULD charge (no caps): each line at its own rate, one rounding per rate group. */
  private creditNoteWouldTax(invoice: Invoice, lines: readonly CreditNoteLine[]): number {
    return computeTaxBreakdown({
      lines: lines.map((line) => ({ quantity: line.quantity, unitPricePaise: line.unitPricePaise, taxRateBasisPoints: this.creditNoteLineRate(invoice, line) })),
      discountPaise: 0, extraChargePaise: 0, taxType: invoice.taxType ?? "NONE", documentRateBasisPoints: invoice.taxRateBasisPoints ?? 0,
    }).taxPaise;
  }

  /**
   * The sales and output-GST lines a credit note should carry, per rate group - the single place
   * this is decided, so validation and posting can never disagree.
   *
   * Each (account, rate) is capped by what it still OWES on this invoice, which stops the per-note
   * floor/remainder split leaving one GST account negative and the other overstated.
   *
   * A note that completes the taxable base takes ALL the remaining headroom of EVERY rate group
   * (including a rate none of its own lines carry), so a full return clears the invoice EXACTLY.
   * Without that, rounding each note's share separately strands a paisa or two: a 2 x 17 invoice at
   * 18% charges 6, but two notes of 17 round to 3 each and the caps then allow only 5 of it.
   */
  private creditNotePostings(invoice: Invoice, lines: readonly CreditNoteLine[]): {
    taxablePaise: number; sales: JournalEntry["lines"]; tax: Array<{ account: string; debitPaise: number; creditPaise: number }>;
  } {
    const taxType = invoice.taxType ?? "NONE";
    const breakdown = computeTaxBreakdown({
      lines: lines.map((line) => ({ quantity: line.quantity, unitPricePaise: line.unitPricePaise, taxRateBasisPoints: this.creditNoteLineRate(invoice, line) })),
      discountPaise: 0, extraChargePaise: 0, taxType, documentRateBasisPoints: invoice.taxRateBasisPoints ?? 0,
    });
    const taxablePaise = breakdown.taxablePaise;
    const completesBase = this.creditedTaxablePaise(invoice.id) + taxablePaise >= this.invoiceTaxableBase(invoice);
    const sales = breakdown.groups
      .filter((group) => group.taxablePaise > 0)
      .map((group) => withRateTag({ account: "SALES", debitPaise: group.taxablePaise, creditPaise: 0 }, group.rateBasisPoints));
    const accounts: Array<{ account: string; want: (tax: number) => number }> = taxType === "IGST"
      ? [{ account: "OUTPUT_IGST", want: (tax) => tax }]
      : taxType === "CGST_SGST"
        ? [{ account: "OUTPUT_CGST", want: (tax) => Math.floor(tax / 2) }, { account: "OUTPUT_SGST", want: (tax) => tax - Math.floor(tax / 2) }]
        : [];
    const tax: Array<{ account: string; debitPaise: number; creditPaise: number }> = [];
    for (const { account, want } of accounts) {
      const room = this.outputTaxHeadroomByRate(invoice, account);
      const wanted = new Map(breakdown.groups.map((group) => [group.rateBasisPoints, want(group.taxPaise)] as const));
      const rates = new Set<number>([...wanted.keys(), ...(completesBase ? room.keys() : [])]);
      for (const rate of [...rates].sort((x, y) => x - y)) {
        const available = Math.max(0, room.get(rate) ?? 0);
        const amount = completesBase ? available : Math.min(wanted.get(rate) ?? 0, available);
        if (amount > 0) tax.push(withRateTag({ account, debitPaise: amount, creditPaise: 0 }, rate)); // the door rejects a zero-amount line
      }
    }
    return { taxablePaise, sales, tax };
  }

  /**
   * I-Q8 / call (c). The invoice's round-off if THIS note completes the invoice, else 0. "Completes":
   * what the invoice's own sales and GST still stand at (journal-derived, so cancelled notes net
   * out), less this note's pre-round total, is exactly 0. The carried amount is whatever round-off
   * the invoice still has standing on the books, signed as on the invoice.
   */
  private creditNoteCarriedRoundOff(invoice: Invoice, noteExclusivePaise: number): number {
    const standing = this.db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN jl.account = 'SALES' OR jl.account LIKE 'OUTPUT_%' THEN jl.credit_paise - jl.debit_paise ELSE 0 END), 0) AS pre,
                COALESCE(SUM(CASE WHEN jl.account = 'ROUND_OFF' THEN jl.credit_paise - jl.debit_paise ELSE 0 END), 0) AS round_off
           FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
          WHERE je.source_id = ?`,
      )
      .get(invoice.id) as { pre: number; round_off: number };
    return standing.pre - noteExclusivePaise === 0 ? standing.round_off : 0;
  }

  /** What the customer still owes: the bill, less credit notes, less cash already received. */
  private invoiceOutstandingPaise(invoice: Invoice): number {
    return this.invoiceTotal(invoice) - this.invoiceCreditedPaise(invoice) - this.invoiceSettledPaise(invoice.id);
  }

  /**
   * READ-ONLY (document reads). Where a FINALIZED or CANCELLED invoice stands, built from the same private
   * figures the payment cap and the credit-note split use, so there is no second formula for "balance due".
   *   total = paid + credited + balanceDue, always.
   * `credited` = credit notes that reduced the receivable + credit notes / opening credits applied to it.
   * `paid` = receipts + settlement discounts (everything else that settled it). A paid-at-once (CASH)
   * invoice is paid in full: its total is `paid`, and a note on it goes to CUSTOMER_CREDITS, not here.
   * A cancelled invoice shows its total and nothing owing.
   */
  public getInvoiceSettlement(invoice: Invoice): { totalPaise: number; paidPaise: number; creditedPaise: number; balanceDuePaise: number } {
    const totalPaise = this.invoiceTotal(invoice);
    if (invoice.status === "CANCELLED") return { totalPaise, paidPaise: 0, creditedPaise: 0, balanceDuePaise: 0 };
    if (invoice.paymentAccount === "CASH") return { totalPaise, paidPaise: totalPaise, creditedPaise: 0, balanceDuePaise: 0 };
    const noteCreditedPaise = this.invoiceCreditedPaise(invoice);
    const settledPaise = this.invoiceSettledPaise(invoice.id);
    const appliedPaise = (this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM credit_note_applications WHERE invoice_id = ? AND reversed_on IS NULL")
      .get(invoice.id) as { total: number }).total
      + (this.db
        .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_customer_credit_applications WHERE invoice_id = ? AND reversed_on IS NULL")
        .get(invoice.id) as { total: number }).total;
    return {
      totalPaise,
      paidPaise: settledPaise - appliedPaise,
      creditedPaise: noteCreditedPaise + appliedPaise,
      balanceDuePaise: totalPaise - noteCreditedPaise - settledPaise,
    };
  }

  /**
   * READ-ONLY. What a credit note on this invoice would post, nothing saved: the same refusals as saving one
   * (validateCreditNoteLines) and the same posting split (creditNotePostings, carried round-off) as finalizing.
   */
  public previewCreditNote(invoiceId: string, lines: readonly CreditNoteLine[], settlements: readonly SubscriptionSettlement[] = []): {
    taxablePaise: number;
    groups: ReadonlyArray<{ rateBasisPoints: number; taxablePaise: number; taxPaise: number; cgstPaise: number; sgstPaise: number; igstPaise: number }>;
    taxPaise: number;
    roundOffPaise: number;
  } {
    const invoice = this.getInvoice(invoiceId);
    if (invoice.status !== "FINALIZED") throw new RepositoryValidationError("Credit notes require a finalized invoice.");
    if (lines.length === 0 && settlements.length === 0) throw new RepositoryValidationError("Credit notes must start as non-empty drafts.");
    this.validateCreditNoteLines(invoice, lines);
    this.assertCreditNoteSettlements(invoice, { subscriptionSettlements: settlements });
    // A settlement-only note has no item lines, no tax and no round-off: its value is the settlements.
    if (lines.length === 0) return { taxablePaise: 0, groups: [], taxPaise: 0, roundOffPaise: 0 };
    const { taxablePaise, sales, tax } = this.creditNotePostings(invoice, lines);
    const byRate = new Map<number, { taxable: number; cgst: number; sgst: number; igst: number }>();
    const slot = (rate: number) => {
      const found = byRate.get(rate) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0 };
      byRate.set(rate, found);
      return found;
    };
    for (const line of sales) slot(rateTagOf(line) ?? invoice.taxRateBasisPoints ?? 0).taxable += line.debitPaise;
    for (const line of tax) {
      const entry = slot(rateTagOf(line) ?? invoice.taxRateBasisPoints ?? 0);
      if (line.account === "OUTPUT_CGST") entry.cgst += line.debitPaise;
      else if (line.account === "OUTPUT_SGST") entry.sgst += line.debitPaise;
      else entry.igst += line.debitPaise;
    }
    const groups = [...byRate.entries()].sort((a, b) => a[0] - b[0]).map(([rateBasisPoints, g]) => ({
      rateBasisPoints, taxablePaise: g.taxable, taxPaise: g.cgst + g.sgst + g.igst, cgstPaise: g.cgst, sgstPaise: g.sgst, igstPaise: g.igst,
    }));
    const taxPaise = groups.reduce((sum, g) => sum + g.taxPaise, 0);
    return { taxablePaise, groups, taxPaise, roundOffPaise: this.creditNoteCarriedRoundOff(invoice, taxablePaise + taxPaise) };
  }

  private validateCreditNoteLines(invoice: Invoice, lines: readonly CreditNoteLine[]): void {
    // An item-line note would debit SALES that a subscription invoice never recognised (it credited Unearned Revenue).
    if (isSubscriptionInvoice(invoice) && lines.length > 0) {
      throw new RepositoryValidationError(
        "A subscription is credited with a \"previous subscription balance\" line, or by cancelling a challan - not with item lines.",
      );
    }
    const sold = new Map<string, number>();
    for (const line of invoice.lines) {
      if (line.itemId !== undefined) sold.set(line.itemId, (sold.get(line.itemId) ?? 0) + line.quantity);
    }
    const returned = this.db.prepare(
      "SELECT cnl.item_id, SUM(cnl.quantity) AS quantity FROM credit_note_lines cnl JOIN credit_notes cn ON cn.id = cnl.credit_note_id WHERE cn.invoice_id = ? AND cn.status = 'FINALIZED' AND cn.before_opening = 0 GROUP BY cnl.item_id",
    ).all(invoice.id) as Array<{ item_id: string | null; quantity: number }>;
    const alreadyReturned = new Map(returned.filter((row) => row.item_id !== null).map((row) => [row.item_id as string, row.quantity]));
    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0 || !Number.isInteger(line.unitPricePaise) || line.unitPricePaise < 0) {
        throw new RepositoryValidationError("Credit note quantities and prices must be valid whole paise values.");
      }
      this.assertLineRates(invoice.taxType ?? "NONE", [line]);
      if (line.invoiceLineId !== undefined && !invoice.lines.some((l) => l.id === line.invoiceLineId)) {
        throw new RepositoryValidationError("That credit note line points at an invoice line that is not on this invoice.");
      }
      if (line.itemId !== undefined) {
        const available = (sold.get(line.itemId) ?? 0) - (alreadyReturned.get(line.itemId) ?? 0);
        if (line.quantity > available) {
          throw new RepositoryValidationError(`Credit note quantity exceeds the sold quantity for ${this.itemLabel(line.itemId)}.`);
        }
      }
    }
    const creditTotal = lines.reduce((sum, line) => sum + line.quantity * line.unitPricePaise, 0);
    const alreadyCredited = this.db.prepare(
      "SELECT COALESCE(SUM(cnl.quantity * cnl.unit_price_paise), 0) AS total FROM credit_note_lines cnl JOIN credit_notes cn ON cn.id = cnl.credit_note_id WHERE cn.invoice_id = ? AND cn.status = 'FINALIZED' AND cn.before_opening = 0",
    ).get(invoice.id) as { total: number };
    // DEFECT FIXED: this compared a TAXABLE credit sum against the TAX-INCLUSIVE invoice total,
    // so an 18% invoice could be over-credited by a further 18% - and the note's own GST was then
    // added on top of that. It also ignored the invoice discount, letting a note credit more than
    // was ever charged. Both sides are now the net taxable base.
    const taxableBase = this.invoiceTaxableBase(invoice);
    if (creditTotal + alreadyCredited.total > taxableBase) {
      throw new RepositoryValidationError(
        `Credit notes cannot exceed what the invoice charged before tax (${formatRupees(taxableBase)}); this note would take the total credited to ${formatRupees(creditTotal + alreadyCredited.total)}.`,
      );
    }
    // The cap against what is still UNPAID is GONE (S4-1, owner ruling 2026-11-17). It existed
    // only because crediting an already-paid invoice drove RECEIVABLES negative with no refund
    // path to settle it. A genuine return after payment is an ordinary business event, and it is
    // now representable: finalizeCreditNote splits the settlement credit, so whatever exceeds the
    // open balance becomes CUSTOMER_CREDITS - a liability - and receivables stop at zero.
    //
    // The cap above still stands and still matters: a note can never credit more than the
    // invoice CHARGED before tax, whatever has been paid.
  }

  private restoreCreditNoteStock(note: CreditNote, projectId: string | undefined): number {
    let totalCost = 0;
    // D4: the invoice's SALE rows are walked from the first, but units that EARLIER finalized notes
    // on this invoice already took back are skipped, so a second part-return restores the next
    // layer, not the first again. Notes are cancelled latest-first only (cancelCreditNote guard),
    // so the positional skip stays right. Built once per item so two lines of one item advance too.
    const unsold = new Map<string, Array<{ quantity: number; unitCostPaise: number }>>();
    const soldSegments = (itemId: string): Array<{ quantity: number; unitCostPaise: number }> => {
      const cached = unsold.get(itemId);
      if (cached !== undefined) return cached;
      const soldRows = this.db.prepare(
        "SELECT quantity_delta, unit_cost_paise FROM stock_movements WHERE source_id = ? AND item_id = ? AND movement_type = 'SALE' ORDER BY occurred_at, rowid",
      ).all(note.invoiceId, itemId) as Array<{ quantity_delta: number; unit_cost_paise: number }>;
      let skip = (this.db.prepare(
        `SELECT COALESCE(SUM(l.quantity), 0) AS n
           FROM credit_note_lines l JOIN credit_notes c ON c.id = l.credit_note_id
          WHERE c.invoice_id = ? AND c.status = 'FINALIZED' AND c.before_opening = 0 AND c.id <> ? AND l.item_id = ?`,
      ).get(note.invoiceId, note.id, itemId) as { n: number }).n;
      const segments: Array<{ quantity: number; unitCostPaise: number }> = [];
      for (const row of soldRows) {
        let quantity = Math.abs(row.quantity_delta);
        const skipped = Math.min(skip, quantity);
        skip -= skipped;
        quantity -= skipped;
        if (quantity > 0) segments.push({ quantity, unitCostPaise: row.unit_cost_paise });
      }
      unsold.set(itemId, segments);
      return segments;
    };
    for (const line of note.lines) {
      if (line.itemId === undefined || !this.isTrackedItem(line.itemId)) continue;
      const segments = soldSegments(line.itemId);
      let remaining = line.quantity;
      for (const segment of segments) {
        if (remaining === 0) break;
        const quantity = Math.min(remaining, segment.quantity);
        if (quantity === 0) continue;
        this.insertStockMovement({
          itemId: line.itemId,
          sourceId: note.id,
          movementType: "SALE_REVERSAL",
          quantityDelta: quantity,
          unitCostPaise: segment.unitCostPaise,
          ...projectDim(projectId),
        });
        totalCost += quantity * segment.unitCostPaise;
        remaining -= quantity;
        segment.quantity -= quantity;
      }
      if (remaining > 0) throw new RepositoryValidationError(`Credit note exceeds sold stock for ${this.itemLabel(line.itemId)}.`);
    }
    return totalCost;
  }

  private consumeInvoiceStock(invoice: Invoice): number {
    let totalCostPaise = 0;
    for (const line of invoice.lines) {
      if (line.itemId === undefined || !this.isTrackedItem(line.itemId)) {
        continue;
      }
      let remaining = line.quantity;
      const layers = this.getStockLayers(line.itemId);
      for (const layer of layers) {
        if (remaining === 0) break;
        const quantity = Math.min(remaining, layer.quantity);
        this.insertStockMovement({
          itemId: line.itemId,
          sourceId: invoice.id,
          movementType: "SALE",
          quantityDelta: -quantity,
          unitCostPaise: layer.unitCostPaise,
          ...projectDim(invoice.projectId),
        });
        totalCostPaise += quantity * layer.unitCostPaise;
        remaining -= quantity;
      }
      if (remaining > 0) {
        throw new RepositoryValidationError(`Insufficient stock for ${this.itemLabel(line.itemId)}.`);
      }
      this.insertAuditEvent({
        action: "stock.sale_consumed",
        entityId: invoice.id,
        occurredAt: new Date().toISOString(),
      });
    }
    return totalCostPaise;
  }

  private restoreInvoiceStock(invoiceId: string, projectId: string | undefined): number {
    const rows = this.db.prepare(
      "SELECT item_id, quantity_delta, unit_cost_paise FROM stock_movements WHERE source_id = ? AND movement_type = 'SALE'",
    ).all(invoiceId) as Array<{ item_id: string; quantity_delta: number; unit_cost_paise: number }>;
    let totalCostPaise = 0;
    for (const row of rows) {
      this.insertStockMovement({
        itemId: row.item_id,
        sourceId: invoiceId,
        movementType: "SALE_REVERSAL",
        quantityDelta: Math.abs(row.quantity_delta),
        unitCostPaise: row.unit_cost_paise,
        ...projectDim(projectId),
      });
      totalCostPaise += Math.abs(row.quantity_delta) * row.unit_cost_paise;
    }
    if (rows.length > 0) {
      this.insertAuditEvent({
        action: "stock.sale_reversed",
        entityId: invoiceId,
        occurredAt: new Date().toISOString(),
      });
    }
    return totalCostPaise;
  }

  /** The invoice's own date (plain YYYY-MM-DD), or today in IST when the nullable column is empty. */
  private invoiceEntryDate(invoiceId: string): string {
    const row = this.db.prepare("SELECT invoice_date FROM invoices WHERE id = ?").get(invoiceId) as { invoice_date: string | null } | undefined;
    return row?.invoice_date ?? this.today();
  }

  private inventoryJournalEntry(invoice: Invoice, costPaise: number, reversal: boolean): JournalEntry {
    return {
      id: reversal ? `je-inventory-${invoice.id}-reversal` : `je-inventory-${invoice.id}`,
      sourceId: invoice.id,
      description: reversal
        ? `Reversal of inventory cost for invoice ${invoice.number}`
        : `Inventory cost for invoice ${invoice.number}`,
      isReversal: reversal,
      lines: reversal
        ? [
            { account: "INVENTORY", debitPaise: costPaise, creditPaise: 0 },
            { account: "COGS", debitPaise: 0, creditPaise: costPaise },
          ]
        : [
            { account: "COGS", debitPaise: costPaise, creditPaise: 0 },
            { account: "INVENTORY", debitPaise: 0, creditPaise: costPaise },
          ],
    };
  }

  /**
   * S17-10: a bill discount applies to STOCK items only, so it is refused when it is more than the
   * value of the stock lines (quantity x unit cost, before tax: the base spreadBillDiscount spreads
   * over) and refused outright on a bill with no stock lines. Equal is allowed (stock at nil cost)
   * unless it leaves nothing payable (S18-1).
   */
  private assertBillDiscountFitsStock(
    lines: ReadonlyArray<{ itemId?: string | undefined; quantity: number; unitPricePaise: number }>,
    discountPaise: number,
    extraChargePaise = 0,
  ): void {
    if (discountPaise <= 0) return;
    const rupees = (paise: number): string => `Rs ${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;
    let stockValuePaise = 0;
    let stockLines = 0;
    for (const line of lines) {
      if (line.itemId !== undefined && this.isTrackedItem(line.itemId)) {
        stockLines += 1;
        stockValuePaise += line.quantity * line.unitPricePaise;
      }
    }
    if (stockLines === 0) {
      throw new RepositoryValidationError(
        "This bill has no stock items, so it cannot carry a bill discount. A bill discount applies to stock items only.",
      );
    }
    if (discountPaise > stockValuePaise) {
      throw new RepositoryValidationError(
        `The bill discount (${rupees(discountPaise)}) is more than the value of the stock items on this bill (${rupees(stockValuePaise)}). ` +
          "A bill discount applies to stock items only — lower the discount or check the lines.",
      );
    }
    // S18-1: payable = (all lines - discount + extra charges) + tax, as getPurchaseBill computes it;
    // tax follows the taxable value, so a nil taxable value means a nil payable and the ledger would
    // refuse the nil payable line at finalize. Refused at save instead.
    const allLinesPaise = lines.reduce((sum, line) => sum + line.quantity * line.unitPricePaise, 0);
    if (allLinesPaise - discountPaise + extraChargePaise <= 0) {
      throw new RepositoryValidationError(
        "The bill discount equals the whole bill, so nothing is payable. Record free stock as a stock adjustment instead.",
      );
    }
  }

  private isTrackedItem(itemId: string): boolean {
    const row = this.db.prepare("SELECT track_stock FROM items WHERE id = ?").get(itemId) as { track_stock: number } | undefined;
    return row?.track_stock === 1;
  }

  private getStockLayers(itemId: string): StockLayer[] {
    return datedStockLayers(this.db, itemId);
  }

  private insertStockMovement(input: {
    itemId: string;
    sourceId: string;
    movementType: "SALE" | "SALE_REVERSAL" | "PURCHASE" | "PURCHASE_REVERSAL" | "ADJUSTMENT_OUT" | "ADJUSTMENT_REVERSAL";
    quantityDelta: number;
    unitCostPaise: number;
    /** Reporting tag ONLY. Never read by getStockLayers or any cost/quantity calculation. */
    projectId?: string;
  }): string {
    if (input.projectId !== undefined) this.assertProjectExists(input.projectId);
    const id = randomUUID();
    this.db.prepare(
      "INSERT INTO stock_movements (id, item_id, source_id, movement_type, quantity_delta, unit_cost_paise, occurred_at, project_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    ).run(id, input.itemId, input.sourceId, input.movementType, input.quantityDelta, input.unitCostPaise, new Date().toISOString(), input.projectId ?? null);
    return id;
  }

  /**
   * What has SETTLED this invoice: cash received, plus any credit note set against it (S4-5).
   *
   * Deliberately not named for payments any more. An applied credit discharges the customer's
   * debt exactly as cash does, and every caller - the payment cap, the cancellation guard and the
   * split in finalizeCreditNote - means "how much of this bill is already dealt with". Counting
   * only the payments table let an invoice settled entirely by credit still be cancelled, which
   * would have reversed the whole invoice while the credit stood.
   */
  private invoiceSettledPaise(invoiceId: string): number {
    const paid = this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM payments WHERE invoice_id = ? AND cancelled_at IS NULL AND before_opening = 0")
      .get(invoiceId) as { total: number };
    // S21-2: a live receipt's settlement discount settles the invoice exactly as its cash does.
    const discounted = this.db
      .prepare(
        `SELECT COALESCE(SUM(jl.debit_paise), 0) AS total
           FROM payments p JOIN journal_lines jl ON jl.journal_entry_id = 'je-payment-' || p.id AND jl.account = 'DISCOUNT_ALLOWED'
          WHERE p.invoice_id = ? AND p.cancelled_at IS NULL AND p.before_opening = 0`,
      )
      .get(invoiceId) as { total: number };
    const applied = this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM credit_note_applications WHERE invoice_id = ? AND reversed_on IS NULL")
      .get(invoiceId) as { total: number };
    // S22-3: an opening credit used on this invoice settles it like a receipt (an undone use does not).
    const openingApplied = this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_customer_credit_applications WHERE invoice_id = ? AND reversed_on IS NULL")
      .get(invoiceId) as { total: number };
    return paid.total + discounted.total + applied.total + openingApplied.total;
  }

  private reportConditions(filter: { businessId?: string; projectId?: string; fromDate?: string; toDate?: string; asAtDate?: string }): { where: string; params: string[] } {
    assertReportProjectExists(this.db, filter.projectId);
    return reportConditions(filter);
  }

  private getReportAccountRows(filter: { businessId?: string; projectId?: string; fromDate?: string; toDate?: string; asAtDate?: string } = {}): readonly ClassifiedReportAccountRow[] {
    const { where, params } = this.reportConditions(filter);
    const rows = this.db
      .prepare(
        // LEFT JOIN, deliberately not an inner one: an inner join would silently DROP a line whose
        // account is missing from the chart, which is the exact failure this slice exists to kill.
        // The FK and the v9 trigger make it impossible, so if it ever happens we want to hear it.
        `SELECT jl.account AS account, ca.type AS type, ca.role AS role,
                SUM(jl.debit_paise) AS debit_paise, SUM(jl.credit_paise) AS credit_paise
         FROM journal_lines jl
         JOIN journal_entries je ON je.id = jl.journal_entry_id
         LEFT JOIN chart_accounts ca ON ca.code = jl.account
         ${where}
         GROUP BY jl.account ORDER BY jl.account`,
      )
      .all(...params) as Array<{
      account: string;
      type: AccountType | null;
      role: AccountRole | null;
      debit_paise: number;
      credit_paise: number;
    }>;
    return rows.map((row) => {
      if (row.type === null) {
        throw new AccountingError(
          `Account "${row.account}" has journal lines but no row in chart_accounts, so no report can classify it.`,
        );
      }
      return {
        account: row.account,
        type: row.type,
        role: row.role,
        debitPaise: row.debit_paise,
        creditPaise: row.credit_paise,
        balancePaise: row.debit_paise - row.credit_paise,
      };
    });
  }

  /** The classification of every account, for the places that work from codes rather than rows. */
  private accountClasses(): ReadonlyMap<string, { type: AccountType; role: AccountRole | null }> {
    const rows = this.db.prepare("SELECT code, type, role FROM chart_accounts").all() as Array<{
      code: string; type: AccountType; role: AccountRole | null;
    }>;
    return new Map(rows.map((r) => [r.code, { type: r.type, role: r.role }]));
  }

  /**
   * Which side an account's balance naturally sits on, DERIVED from its class and never chosen
   * (S2-1). Income, liabilities and equity are credit-normal; assets and expenses debit-normal.
   */
  private static creditNormal(type: AccountType): boolean {
    return type === "INCOME" || type === "LIABILITY" || type === "EQUITY";
  }

  public createRecurringInvoiceTemplate(input: RecurringInvoiceTemplateInput): RecurringInvoiceTemplate {
    const id = input.id ?? randomUUID();
    const intervalCount = input.intervalCount ?? 1;
    const nextRunDate = input.nextRunDate ?? input.startDate;
    const taxType = input.taxType ?? "NONE";
    const taxRateBasisPoints = input.taxRateBasisPoints ?? 0;
    const discountPaise = input.discountPaise ?? 0;
    const extraChargePaise = input.extraChargePaise ?? 0;

    if (!["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"].includes(input.frequency)) {
      throw new RepositoryValidationError("Frequency must be WEEKLY, MONTHLY, QUARTERLY or YEARLY.");
    }
    if (!Number.isInteger(intervalCount) || intervalCount < 1) {
      throw new RepositoryValidationError("Interval must be a positive whole number.");
    }
    for (const [label, value] of [["Start date", input.startDate], ["Next run date", nextRunDate], ["End date", input.endDate]] as const) {
      if (value !== undefined && !isValidIsoDate(value)) {
        throw new RepositoryValidationError(`${label} must be a valid YYYY-MM-DD date.`);
      }
    }
    if (nextRunDate < input.startDate) {
      throw new RepositoryValidationError("Next run date cannot be before the start date.");
    }
    if (input.endDate !== undefined && input.endDate < nextRunDate) {
      throw new RepositoryValidationError("End date cannot be before the first run date.");
    }
    if (input.lines.length === 0) {
      throw new RepositoryValidationError("A recurring template needs at least one line.");
    }
    // FIX-4 RB-3: a new template may not name an inactive customer, project or item.
    this.assertDocumentMastersActive(input, "set up a recurring invoice");
    for (const line of input.lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw new RepositoryValidationError("Line quantities must be positive whole numbers.");
      }
      if (!Number.isInteger(line.unitPricePaise) || line.unitPricePaise < 0) {
        throw new RepositoryValidationError("Unit prices must be non-negative whole paise.");
      }
      if (line.description.trim().length === 0) {
        throw new RepositoryValidationError("Every line needs a description.");
      }
    }
    if (!Number.isInteger(discountPaise) || discountPaise < 0 || !Number.isInteger(extraChargePaise) || extraChargePaise < 0) {
      throw new RepositoryValidationError("Discount and extra charge must be non-negative whole paise.");
    }
    const subtotal = input.lines.reduce((total, line) => total + line.quantity * line.unitPricePaise, 0);
    if (discountPaise > subtotal) {
      throw new RepositoryValidationError("Discount cannot exceed the invoice subtotal.");
    }
    if (!Number.isInteger(taxRateBasisPoints) || taxRateBasisPoints < 0 || taxRateBasisPoints > 10000) {
      throw new RepositoryValidationError("Tax rate must be a whole number between 0% and 100%.");
    }
    if (taxType === "NONE" && taxRateBasisPoints !== 0) {
      throw new RepositoryValidationError("A tax rate requires a tax type.");
    }
    this.assertLineRates(taxType, input.lines);
    if (taxType !== "NONE" && !input.lines.some((line) => effectiveLineRate(taxType, taxRateBasisPoints, line.taxRateBasisPoints) > 0)) {
      throw new RepositoryValidationError("Tax rate must be positive for a taxable invoice.");
    }

    const createdAt = new Date().toISOString();
    this.db.transaction(() => {
      // Reuse the invoice reference checks (business/customer/project/items belong together).
      this.validateInvoiceReferences({
        id,
        number: "template-check",
        businessId: input.businessId,
        customerId: input.customerId,
        ...(input.projectId === undefined ? {} : { projectId: input.projectId }),
        paymentAccount: input.paymentAccount,
        status: "DRAFT",
        lines: input.lines,
      });
      this.db.prepare(
        "INSERT INTO recurring_invoice_templates (id, business_id, customer_id, project_id, buyer_name, buyer_contact, payment_account, tax_type, tax_rate_basis_points, discount_paise, extra_charge_paise, notes, payment_terms, frequency, interval_count, start_date, next_run_date, end_date, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
      ).run(
        id, input.businessId, input.customerId, input.projectId ?? null, input.buyerName ?? null,
        input.buyerContact ?? null, input.paymentAccount, taxType, taxRateBasisPoints,
        discountPaise, extraChargePaise, input.notes ?? null, input.paymentTerms ?? null,
        input.frequency, intervalCount, input.startDate, nextRunDate, input.endDate ?? null, createdAt,
      );
      const lineStatement = this.db.prepare(
        "INSERT INTO recurring_invoice_template_lines (template_id, item_id, description, quantity, unit_price_paise, tax_rate_basis_points) VALUES (?, ?, ?, ?, ?, ?)",
      );
      for (const line of input.lines) {
        lineStatement.run(id, line.itemId ?? null, line.description, line.quantity, line.unitPricePaise, line.taxRateBasisPoints ?? null);
      }
      this.insertAuditEvent({ action: "recurring_template.created", entityId: id, occurredAt: createdAt });
    })();
    return this.getRecurringInvoiceTemplate(id);
  }

  public listRecurringInvoiceTemplates(filter: { businessId?: string; active?: boolean } = {}): readonly RecurringInvoiceTemplate[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (filter.businessId !== undefined) {
      conditions.push("business_id = ?");
      params.push(filter.businessId);
    }
    if (filter.active !== undefined) {
      conditions.push("active = ?");
      params.push(filter.active ? 1 : 0);
    }
    const where = conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`;
    const rows = this.db
      .prepare(`SELECT * FROM recurring_invoice_templates ${where} ORDER BY next_run_date, id`)
      .all(...params) as RecurringTemplateRow[];
    return rows.map((row) => this.mapRecurringTemplate(row));
  }

  public getRecurringInvoiceTemplate(templateId: string): RecurringInvoiceTemplate {
    const row = this.db
      .prepare("SELECT * FROM recurring_invoice_templates WHERE id = ?")
      .get(templateId) as RecurringTemplateRow | undefined;
    if (row === undefined) {
      throw new RepositoryValidationError(`Recurring template ${templateId} was not found.`);
    }
    return this.mapRecurringTemplate(row);
  }

  public updateRecurringInvoiceTemplate(templateId: string, update: RecurringInvoiceTemplateUpdate): RecurringInvoiceTemplate {
    const current = this.getRecurringInvoiceTemplate(templateId);
    const nextRunDate = update.nextRunDate ?? current.nextRunDate;
    const active = update.active ?? current.active;
    if (update.nextRunDate !== undefined) {
      if (!isValidIsoDate(update.nextRunDate)) {
        throw new RepositoryValidationError("Next run date must be a valid YYYY-MM-DD date.");
      }
      if (update.nextRunDate < current.startDate) {
        throw new RepositoryValidationError("Next run date cannot be before the start date.");
      }
    }
    if (active && current.endDate !== undefined && nextRunDate > current.endDate) {
      throw new RepositoryValidationError("The next run date is after the end date, so the template cannot be active.");
    }
    this.db.transaction(() => {
      this.db
        .prepare("UPDATE recurring_invoice_templates SET next_run_date = ?, active = ? WHERE id = ?")
        .run(nextRunDate, active ? 1 : 0, templateId);
      this.insertAuditEvent({ action: "recurring_template.updated", entityId: templateId, occurredAt: new Date().toISOString() });
    })();
    return this.getRecurringInvoiceTemplate(templateId);
  }

  public deactivateRecurringInvoiceTemplate(templateId: string): RecurringInvoiceTemplate {
    this.getRecurringInvoiceTemplate(templateId);
    this.db.transaction(() => {
      this.db.prepare("UPDATE recurring_invoice_templates SET active = 0 WHERE id = ?").run(templateId);
      this.insertAuditEvent({ action: "recurring_template.deactivated", entityId: templateId, occurredAt: new Date().toISOString() });
    })();
    return this.getRecurringInvoiceTemplate(templateId);
  }

  public getUpcomingRecurringInvoices(): readonly UpcomingRecurringInvoiceRow[] {
    return this.listRecurringInvoiceTemplates({ active: true }).map((template) => {
      const customer = this.db
        .prepare("SELECT name FROM customers WHERE id = ?")
        .get(template.customerId) as { name: string } | undefined;
      return {
        templateId: template.id,
        businessId: template.businessId,
        customerId: template.customerId,
        customerName: customer?.name ?? "",
        frequency: template.frequency,
        intervalCount: template.intervalCount,
        nextRunDate: template.nextRunDate,
        endDate: template.endDate ?? null,
        totalPaise: templateTotalPaise(template),
      };
    });
  }

  /**
   * Creates a DRAFT invoice for every period that is due (nextRunDate <= asOfDate)
   * on each active template, and advances nextRunDate in the same transaction as
   * the draft insert so a period can never be generated twice. Drafts are never
   * finalized here; the user reviews and finalizes them through the normal flow.
   */
  public generateDueInvoices(asOfDate: string = this.today()): GenerateDueInvoicesResult {
    if (!isValidIsoDate(asOfDate)) {
      throw new RepositoryValidationError("As-of date must be a valid YYYY-MM-DD date.");
    }
    const dueIds = (this.db
      .prepare("SELECT id FROM recurring_invoice_templates WHERE active = 1 AND next_run_date <= ? ORDER BY next_run_date, id")
      .all(asOfDate) as Array<{ id: string }>).map((row) => row.id);
    const invoices: Invoice[] = [];
    const failures: GenerationFailure[] = [];
    for (const templateId of dueIds) {
      try {
        invoices.push(...this.db.transaction(() => this.generateForTemplate(templateId, asOfDate))());
      } catch (error) {
        failures.push({ templateId, error: error instanceof Error ? error.message : "Generation failed." });
      }
    }
    return { asOfDate, invoices, failures };
  }

  private generateForTemplate(templateId: string, asOfDate: string): Invoice[] {
    const template = this.getRecurringInvoiceTemplate(templateId);
    const created: Invoice[] = [];
    let runDate = template.nextRunDate;
    let active = template.active;
    while (active && runDate <= asOfDate && created.length < MAX_DRAFTS_PER_TEMPLATE_PER_RUN) {
      const invoice: NewInvoice = {
        id: randomUUID(),
        // S17-4: no number given, so saveDraft assigns the next INV number (by the run date's financial year).
        businessId: template.businessId,
        customerId: template.customerId,
        invoiceDate: runDate,
        discountPaise: template.discountPaise,
        extraChargePaise: template.extraChargePaise,
        ...(template.notes === undefined ? {} : { notes: template.notes }),
        ...(template.paymentTerms === undefined ? {} : { paymentTerms: template.paymentTerms }),
        taxType: template.taxType,
        taxRateBasisPoints: template.taxRateBasisPoints,
        ...(template.projectId === undefined ? {} : { projectId: template.projectId }),
        ...(template.buyerName === undefined ? {} : { buyerName: template.buyerName }),
        ...(template.buyerContact === undefined ? {} : { buyerContact: template.buyerContact }),
        paymentAccount: template.paymentAccount,
        status: "DRAFT",
        lines: template.lines,
      };
      this.saveDraft(invoice);
      this.insertAuditEvent({ action: "invoice.generated_from_template", entityId: invoice.id, occurredAt: new Date().toISOString() });
      created.push(this.getInvoice(invoice.id));
      runDate = advanceRunDate(runDate, template.frequency, template.intervalCount, template.startDate);
      if (template.endDate !== undefined && runDate > template.endDate) {
        active = false;
      }
    }
    this.db
      .prepare("UPDATE recurring_invoice_templates SET next_run_date = ?, active = ? WHERE id = ?")
      .run(runDate, active ? 1 : 0, templateId);
    if (created.length > 0) {
      this.insertAuditEvent({ action: "recurring_template.generated", entityId: templateId, occurredAt: new Date().toISOString() });
    }
    return created;
  }

  private mapRecurringTemplate(row: RecurringTemplateRow): RecurringInvoiceTemplate {
    const lines = this.db
      .prepare("SELECT item_id, description, quantity, unit_price_paise, tax_rate_basis_points FROM recurring_invoice_template_lines WHERE template_id = ? ORDER BY id")
      .all(row.id) as InvoiceLineRow[];
    return {
      id: row.id,
      businessId: row.business_id,
      customerId: row.customer_id,
      ...(row.project_id === null ? {} : { projectId: row.project_id }),
      ...(row.buyer_name === null ? {} : { buyerName: row.buyer_name }),
      ...(row.buyer_contact === null ? {} : { buyerContact: row.buyer_contact }),
      paymentAccount: row.payment_account,
      taxType: row.tax_type,
      taxRateBasisPoints: row.tax_rate_basis_points,
      discountPaise: row.discount_paise,
      extraChargePaise: row.extra_charge_paise,
      ...(row.notes === null ? {} : { notes: row.notes }),
      ...(row.payment_terms === null ? {} : { paymentTerms: row.payment_terms }),
      frequency: row.frequency,
      intervalCount: row.interval_count,
      startDate: row.start_date,
      nextRunDate: row.next_run_date,
      ...(row.end_date === null ? {} : { endDate: row.end_date }),
      active: row.active === 1,
      createdAt: row.created_at,
      lines: lines.map((line): InvoiceLine => ({
        ...(line.item_id === null ? {} : { itemId: line.item_id }),
        description: line.description,
        quantity: line.quantity,
        unitPricePaise: line.unit_price_paise,
        ...(line.tax_rate_basis_points === null || line.tax_rate_basis_points === undefined ? {} : { taxRateBasisPoints: line.tax_rate_basis_points }),
      })),
    };
  }

  private requireCompany(companyId: string): void {
    const company = this.db
      .prepare("SELECT 1 FROM companies WHERE id = ?")
      .get(companyId);
    if (company === undefined) {
      throw new RepositoryValidationError(`Company ${companyId} was not found.`);
    }
  }

  private validateInvoiceReferences(invoice: Invoice): void {
  this.assertDocumentMastersActive(invoice, "save an invoice or quotation that names it");
    const business = this.db
      .prepare("SELECT company_id FROM businesses WHERE id = ?")
      .get(invoice.businessId) as { company_id: string } | undefined;
    if (business === undefined) {
      throw new RepositoryValidationError(`Business ${invoice.businessId} was not found.`);
    }

    const customer = this.db
      .prepare("SELECT company_id FROM customers WHERE id = ?")
      .get(invoice.customerId) as { company_id: string } | undefined;
    if (customer === undefined) {
      throw new RepositoryValidationError(`Customer ${invoice.customerId} was not found.`);
    }
    if (business.company_id !== customer.company_id) {
      throw new RepositoryValidationError(
        "Invoice business and customer must belong to the same company.",
      );
    }

    if (invoice.projectId !== undefined) {
      const project = this.db
        .prepare("SELECT company_id, customer_id FROM projects WHERE id = ?")
        .get(invoice.projectId) as { company_id: string; customer_id: string } | undefined;
      if (project === undefined) {
        throw new RepositoryValidationError(`Project ${invoice.projectId} was not found.`);
      }
      if (project.company_id !== business.company_id) {
        throw new RepositoryValidationError("Invoice project must belong to the same company as the business.");
      }
      if (project.customer_id !== invoice.customerId) {
        throw new RepositoryValidationError("Invoice customer must be the project's customer.");
      }
    }

    const itemStatement = this.db.prepare(
      "SELECT company_id FROM items WHERE id = ?",
    );
    for (const line of invoice.lines) {
      if (line.itemId === undefined) {
        continue;
      }
      const item = itemStatement.get(line.itemId) as { company_id: string } | undefined;
      if (item === undefined) {
        throw new RepositoryValidationError(`Item ${line.itemId} was not found.`);
      }
      if (item.company_id !== business.company_id) {
        throw new RepositoryValidationError(
          "Invoice items must belong to the same company as the business.",
        );
      }
    }
  }

  // ---------------------------------------------------------------- purchasing & expenses (Slice 6)
  //
  // Purchase bills and expenses are ALWAYS recognised on an ACCRUAL basis at finalize, whatever
  // the company's stored accounting_basis (that is a report-level default only).
  // Inventory ties to the GL for BILL-SOURCED stock only:
  // stock added through addStockMovement (OPENING/ADJUSTMENT) posts no GL.

  /** Runs pure accounting code and surfaces its errors as validation errors (HTTP 400). */
  private guard<T>(fn: () => T): T {
    try {
      return fn();
    } catch (error) {
      if (error instanceof AccountingError) throw new RepositoryValidationError(error.message);
      throw error;
    }
  }

  /** A project, when named, must be a non-empty id of an existing project. */
  private assertProjectExists(projectId: string): void {
    if (typeof projectId !== "string" || projectId.trim() === "") {
      throw new RepositoryValidationError("A project id cannot be empty.");
    }
    if (this.db.prepare("SELECT 1 FROM projects WHERE id = ?").get(projectId) === undefined) {
      throw new RepositoryValidationError(`Project ${projectId} was not found.`);
    }
  }

  /** Purchase documents: the project must belong to the same company as the document's business. */
  private assertDocumentProject(projectId: string | undefined, companyId: string, label: string): void {
    if (projectId === undefined) return;
    this.assertProjectExists(projectId);
    const project = this.db.prepare("SELECT company_id FROM projects WHERE id = ?").get(projectId) as { company_id: string };
    if (project.company_id !== companyId) {
      throw new RepositoryValidationError(`${label} project must belong to the same company as the business.`);
    }
  }

  private requireBusinessCompany(businessId: string): { companyId: string } {
    const row = this.db
      .prepare("SELECT company_id FROM businesses WHERE id = ?")
      .get(businessId) as { company_id: string } | undefined;
    if (row === undefined) throw new RepositoryValidationError(`Business ${businessId} was not found.`);
    return { companyId: row.company_id };
  }

  private requireSupplier(supplierId: string): { companyId: string; name: string } {
    const row = this.db.prepare("SELECT company_id, name FROM suppliers WHERE id = ?").get(supplierId) as
      { company_id: string; name: string } | undefined;
    if (row === undefined) throw new RepositoryValidationError(`Supplier ${supplierId} was not found.`);
    return { companyId: row.company_id, name: row.name };
  }

  private assertIsoDate(label: string, value: string): void {
    if (!isValidIsoDate(value)) throw new RepositoryValidationError(`${label} must be a real date written as YYYY-MM-DD.`);
  }

  // ---- suppliers

  public createSupplier(input: SupplierInput): string {
    this.requireCompany(input.companyId);
    this.validateClassification(input.classification);
    if (input.name.trim() === "") throw new RepositoryValidationError("Supplier name cannot be empty.");
    const id = input.id ?? randomUUID();
    this.db.transaction(() => {
      this.db
        .prepare(
          `INSERT INTO suppliers (id, company_id, name, email, phone, phone2, classification, gstin, website,
             billing_address, shipping_address, internal_notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id, input.companyId, input.name, input.email ?? null, input.phone ?? null, input.phone2 ?? null,
          input.classification ?? null, input.gstin ?? null, input.website ?? null, input.billingAddress ?? null,
          input.shippingAddress ?? null, input.internalNotes ?? null, new Date().toISOString(),
        );
      this.insertAuditEvent({ action: "supplier.created", entityId: id, occurredAt: new Date().toISOString() });
    })();
    return id;
  }

  public updateSupplier(supplierId: string, patch: SupplierPatch): void {
    this.requireSupplier(supplierId);
    this.assertMasterActive("supplier", supplierId, "edit it");
    this.validateClassification(patch.classification);
    if (patch.name !== undefined && patch.name.trim() === "") {
      throw new RepositoryValidationError("Supplier name cannot be empty.");
    }
    const columns: Array<[string, string | null | undefined]> = [
      ["name", patch.name], ["email", patch.email], ["phone", patch.phone], ["phone2", patch.phone2],
      ["classification", patch.classification], ["gstin", patch.gstin], ["website", patch.website],
      ["billing_address", patch.billingAddress], ["shipping_address", patch.shippingAddress],
      ["internal_notes", patch.internalNotes],
    ];
    const changed = columns.filter(([, value]) => value !== undefined);
    if (changed.length === 0) return;
    this.db.transaction(() => {
      this.db
        .prepare(`UPDATE suppliers SET ${changed.map(([column]) => `${column} = ?`).join(", ")} WHERE id = ?`)
        .run(...changed.map(([, value]) => value as string | null), supplierId);
      this.insertAuditEvent({ action: "supplier.updated", entityId: supplierId, occurredAt: new Date().toISOString() });
    })();
  }

  public setSupplierActive(supplierId: string, active: boolean, options: { readonly reason?: string | undefined } = {}): void {
    this.setMasterActive("supplier", supplierId, active, options);
  }

  public listSuppliers(companyId?: string, options: { activeOnly?: boolean } = {}): readonly SupplierRecord[] {
    const conditions: string[] = [];
    const params: string[] = [];
    if (companyId !== undefined) { conditions.push("company_id = ?"); params.push(companyId); }
    if (options.activeOnly === true) conditions.push("active = 1");
    const rows = this.db
      .prepare(
        `SELECT id, company_id, name, email, phone, phone2, classification, gstin, website, billing_address,
                shipping_address, internal_notes, active FROM suppliers
         ${conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`} ORDER BY name, rowid`,
      )
      .all(...params) as Array<{
      id: string; company_id: string; name: string; email: string | null; phone: string | null; phone2: string | null;
      classification: string | null; gstin: string | null; website: string | null; billing_address: string | null;
      shipping_address: string | null; internal_notes: string | null; active: number;
    }>;
    return rows.map((row) => ({
      id: row.id, companyId: row.company_id, name: row.name, email: row.email, phone: row.phone, phone2: row.phone2,
      classification: row.classification, gstin: row.gstin, website: row.website, billingAddress: row.billing_address,
      shippingAddress: row.shipping_address, internalNotes: row.internal_notes, active: row.active === 1,
    }));
  }

  // ---- expense categories

  public createExpenseCategory(input: { id?: string; companyId: string; name: string }): string {
    this.requireCompany(input.companyId);
    const name = input.name.trim();
    if (name === "") throw new RepositoryValidationError("Expense category name cannot be empty.");
    const duplicate = this.db
      .prepare("SELECT 1 FROM expense_categories WHERE company_id = ? AND LOWER(name) = LOWER(?)")
      .get(input.companyId, name);
    if (duplicate !== undefined) throw new RepositoryValidationError(`Expense category "${name}" already exists.`);
    const id = input.id ?? randomUUID();
    this.db.transaction(() => {
      this.db
        .prepare("INSERT INTO expense_categories (id, company_id, name, created_at) VALUES (?, ?, ?, ?)")
        .run(id, input.companyId, name, new Date().toISOString());
      this.insertAuditEvent({ action: "expense_category.created", entityId: id, occurredAt: new Date().toISOString() });
    })();
    return id;
  }

  public listExpenseCategories(companyId?: string): readonly ExpenseCategoryRecord[] {
    const statement = companyId === undefined
      ? this.db.prepare("SELECT id, company_id, name, active FROM expense_categories ORDER BY name, rowid")
      : this.db.prepare("SELECT id, company_id, name, active FROM expense_categories WHERE company_id = ? ORDER BY name, rowid");
    const rows = (companyId === undefined ? statement.all() : statement.all(companyId)) as Array<{
      id: string; company_id: string; name: string; active: number;
    }>;
    return rows.map((row) => ({ id: row.id, companyId: row.company_id, name: row.name, active: row.active === 1 }));
  }

  // ---- purchase bills

  /**
   * R12b. purchaseEntry credits `paymentAccount` ('CASH' = paid at once) for what was paid. For a
   * document paid at once into another cash/bank account, that one settlement line is re-pointed at
   * it. The default (CASH) returns the entry untouched.
   */
  private pointSettlementAtMoneyAccount(entry: JournalEntry, paymentAccount: string, moneyAccount: string, businessId: string): JournalEntry {
    if (paymentAccount !== "CASH" || moneyAccount === DEFAULT_MONEY_ACCOUNT) return entry;
    assertMoneyAccount(this.db, moneyAccount, this.requireBusinessCompany(businessId).companyId);
    return { ...entry, lines: entry.lines.map((line) => (line.account === "CASH" ? { ...line, account: moneyAccount } : line)) };
  }

  public createPurchaseBill(input: PurchaseBillInput & MoneyFieldsInput): PurchaseBillRecord & MoneyFields {
    const id = input.id ?? randomUUID();
    const taxType = input.taxType ?? "NONE";
    const rate = input.taxRateBasisPoints ?? 0;
    this.db.transaction(() => {
      const business = this.requireBusinessCompany(input.businessId);
      const supplier = this.requireSupplier(input.supplierId);
      this.assertDocumentMastersActive({ supplierId: input.supplierId, projectId: input.projectId, lines: input.lines }, "record a bill that names it");
      if (supplier.companyId !== business.companyId) {
        throw new RepositoryValidationError("The supplier must belong to the same company as the business.");
      }
      if (input.number.trim() === "") throw new RepositoryValidationError("Bill number cannot be empty.");
      this.assertIsoDate("Bill date", input.billDate);
      if (input.dueDate !== undefined) {
        this.assertIsoDate("Due date", input.dueDate);
        if (input.dueDate < input.billDate) throw new RepositoryValidationError("Due date cannot be before the bill date.");
      }
      this.assertDocumentProject(input.projectId, business.companyId, "Bill");
      this.assertPurchaseRates(taxType, rate, input.lines);
      const roundOffPaise = input.roundOffPaise ?? 0;
      this.guard(() => assertTypedRoundOff(roundOffPaise));
      if (input.lines.length === 0) throw new RepositoryValidationError("A purchase bill must contain at least one line.");
      let subtotal = 0;
      for (const line of input.lines) {
        if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
          throw new RepositoryValidationError("Bill quantities must be positive whole numbers.");
        }
        if (!Number.isInteger(line.unitPricePaise) || line.unitPricePaise < 0) {
          throw new RepositoryValidationError("Bill unit prices must be non-negative whole paise.");
        }
        if (line.description.trim() === "") throw new RepositoryValidationError("Bill line description cannot be empty.");
        subtotal += line.quantity * line.unitPricePaise;
        if (line.itemId !== undefined) {
          const item = this.db.prepare("SELECT company_id FROM items WHERE id = ?").get(line.itemId) as
            { company_id: string } | undefined;
          if (item === undefined) throw new RepositoryValidationError(`Item ${line.itemId} was not found.`);
          if (item.company_id !== business.companyId) {
            throw new RepositoryValidationError("Bill items must belong to the same company as the business.");
          }
        }
      }
      if (subtotal <= 0) throw new RepositoryValidationError("A purchase bill must have a total above zero.");
      // R8 header discount / extra charge (v18). Validated here as well as in purchaseEntry so a
      // nonsense DRAFT is refused at the door rather than at finalize, which is where the invoice
      // side already draws the line.
      const discountPaise = input.discountPaise ?? 0;
      const extraChargePaise = input.extraChargePaise ?? 0;
      if (!Number.isInteger(discountPaise) || discountPaise < 0) {
        throw new RepositoryValidationError("A bill discount must be a non-negative whole number of paise.");
      }
      if (!Number.isInteger(extraChargePaise) || extraChargePaise < 0) {
        throw new RepositoryValidationError("Bill extra charges must be a non-negative whole number of paise.");
      }
      this.assertBillDiscountFitsStock(input.lines, discountPaise, extraChargePaise);
      if (discountPaise > subtotal) {
        throw new RepositoryValidationError("A bill discount cannot exceed the bill subtotal.");
      }
      // RA-7: refused here, in plain words, rather than at finalize as a ledger error. What the bill
      // would owe (taxable + GST + typed round-off) must be above zero.
      const preview = this.guard(() => computeTaxBreakdown({
        lines: this.billTaxLines(input.lines), discountPaise, extraChargePaise, taxType, documentRateBasisPoints: rate,
        discountOnStockOnly: true,
      }));
      if (preview.taxablePaise + preview.taxPaise + roundOffPaise <= 0) {
        throw new RepositoryValidationError("This bill would have nothing payable after the discount and round-off. Check the amounts.");
      }
      const money = this.resolveDocumentMoney(input.businessId, input.paymentAccount, input);
      this.db
        .prepare(
          `INSERT INTO purchase_bills (id, business_id, supplier_id, number, supplier_invoice_number, bill_date, due_date,
             notes, tax_type, tax_rate_basis_points, payment_account, status, created_at, project_id,
             discount_paise, extra_charge_paise, money_account, payment_mode, payment_reference, round_off_paise)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id, input.businessId, input.supplierId, input.number, input.supplierInvoiceNumber ?? null, input.billDate,
          input.dueDate ?? null, input.notes ?? null, taxType, rate, input.paymentAccount, new Date().toISOString(),
          input.projectId ?? null, discountPaise, extraChargePaise, money.moneyAccount, money.paymentMode, money.paymentReference,
          roundOffPaise,
        );
      const lineStatement = this.db.prepare(
        "INSERT INTO purchase_bill_lines (bill_id, item_id, description, quantity, unit_price_paise, tax_rate_basis_points) VALUES (?, ?, ?, ?, ?, ?)",
      );
      for (const line of input.lines) {
        lineStatement.run(id, line.itemId ?? null, line.description, line.quantity, line.unitPricePaise, line.taxRateBasisPoints ?? null);
      }
      this.insertAuditEvent({ action: "purchase_bill.created", entityId: id, occurredAt: new Date().toISOString() });
    })();
    return this.getPurchaseBill(id);
  }

  /**
   * Tax rules for a bill (I-Q1, call (d)): the document rate follows the old rules; a line's own
   * rate must be 0-100% and nonzero only on a document that HAS a GST type; a taxed bill must charge
   * some GST on at least one line.
   */
  private assertPurchaseRates(taxType: InvoiceTaxType, documentRate: number, lines: ReadonlyArray<{ readonly taxRateBasisPoints?: number | null }>): void {
    if (taxType === "NONE") {
      this.guard(() => validatePurchaseTax(taxType, documentRate));
    } else if (!Number.isInteger(documentRate) || documentRate < 0 || documentRate > 10000) {
      throw new RepositoryValidationError("Tax rate must be a whole number between 0% and 100%.");
    }
    this.assertLineRates(taxType, lines);
    if (taxType !== "NONE" && !lines.some((line) => effectiveLineRate(taxType, documentRate, line.taxRateBasisPoints) > 0)) {
      throw new RepositoryValidationError("A taxable purchase requires a positive tax rate.");
    }
  }

  /** RA-4: a bill's lines tagged with whether each is a tracked stock item (where its discount lands). */
  private billTaxLines<L extends { readonly itemId?: string | undefined }>(lines: readonly L[]): Array<L & { readonly stock: boolean }> {
    return lines.map((line) => ({ ...line, stock: line.itemId !== undefined && this.isTrackedItem(line.itemId) }));
  }

  /**
   * The one place a bill's tax arithmetic lives for READS (getPurchaseBill and the bill preview):
   * RA-4 stock-only discount, per-rate groups. Writes nothing.
   */
  private billBreakdown(
    lines: ReadonlyArray<{ readonly itemId?: string | undefined; readonly quantity: number; readonly unitPricePaise: number; readonly taxRateBasisPoints?: number | null }>,
    discountPaise: number, extraChargePaise: number, taxType: InvoiceTaxType, documentRateBasisPoints: number,
  ): ReturnType<typeof computeTaxBreakdown> {
    return computeTaxBreakdown({
      lines: this.billTaxLines(lines), discountPaise, extraChargePaise, taxType, documentRateBasisPoints, discountOnStockOnly: true,
    });
  }

  /**
   * Slice 6.0 (read-only). What a bill WOULD total if saved: the same refusals as createPurchaseBill's
   * money checks (rates, quantities, discount vs stock, nothing payable) and the same arithmetic as
   * getPurchaseBill. Nothing is written. Masters (supplier, business, project) and dates are not checked here.
   */
  public previewPurchaseBillBreakdown(input: Omit<PurchaseBillInput, "billDate"> & { readonly billDate?: string }): { breakdown: ReturnType<typeof computeTaxBreakdown>; roundOffPaise: number } {
    const taxType = input.taxType ?? "NONE";
    const rate = input.taxRateBasisPoints ?? 0;
    this.assertPurchaseRates(taxType, rate, input.lines);
    const roundOffPaise = input.roundOffPaise ?? 0;
    this.guard(() => assertTypedRoundOff(roundOffPaise));
    if (input.lines.length === 0) throw new RepositoryValidationError("A purchase bill must contain at least one line.");
    let subtotal = 0;
    for (const line of input.lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw new RepositoryValidationError("Bill quantities must be positive whole numbers.");
      }
      if (!Number.isInteger(line.unitPricePaise) || line.unitPricePaise < 0) {
        throw new RepositoryValidationError("Bill unit prices must be non-negative whole paise.");
      }
      if (line.description.trim() === "") throw new RepositoryValidationError("Bill line description cannot be empty.");
      subtotal += line.quantity * line.unitPricePaise;
    }
    if (subtotal <= 0) throw new RepositoryValidationError("A purchase bill must have a total above zero.");
    const discountPaise = input.discountPaise ?? 0;
    const extraChargePaise = input.extraChargePaise ?? 0;
    if (!Number.isInteger(discountPaise) || discountPaise < 0) {
      throw new RepositoryValidationError("A bill discount must be a non-negative whole number of paise.");
    }
    if (!Number.isInteger(extraChargePaise) || extraChargePaise < 0) {
      throw new RepositoryValidationError("Bill extra charges must be a non-negative whole number of paise.");
    }
    this.assertBillDiscountFitsStock(input.lines, discountPaise, extraChargePaise);
    if (discountPaise > subtotal) {
      throw new RepositoryValidationError("A bill discount cannot exceed the bill subtotal.");
    }
    const breakdown = this.guard(() => this.billBreakdown(input.lines, discountPaise, extraChargePaise, taxType, rate));
    if (breakdown.taxablePaise + breakdown.taxPaise + roundOffPaise <= 0) {
      throw new RepositoryValidationError("This bill would have nothing payable after the discount and round-off. Check the amounts.");
    }
    return { breakdown, roundOffPaise };
  }

  /**
   * Slice 6.0b (read-only). A saved bill's tax arithmetic, the same `billBreakdown` getPurchaseBill uses,
   * so the totals screen can show per-line amounts and the CGST/SGST/IGST split without re-deriving anything.
   */
  public getPurchaseBillBreakdown(billId: string): { bill: PurchaseBillRecord & MoneyFields; breakdown: ReturnType<typeof computeTaxBreakdown> } {
    const bill = this.getPurchaseBill(billId);
    return { bill, breakdown: this.billBreakdown(bill.lines, bill.discountPaise, bill.extraChargePaise, bill.taxType, bill.taxRateBasisPoints) };
  }

  /**
   * Slice 6.0b (read-only). What is still owed on a bill, by the SAME rule the payables report uses
   * (openSupplierItemRows): only a FINALIZED credit (PAYABLES) bill is ever owed; owed = total - returned - paid,
   * where `returned` is billReturnedPaise (finalized, uncancelled returns read off the posted settlement lines) and
   * `paid` is the bill's paidPaise (payments + settlement discounts + opening supplier credit uses).
   * `creditUsedPaise` is the opening-supplier-credit part of `paidPaise`, shown on its own.
   */
  public getPurchaseBillBalance(billId: string): PurchaseDocumentBalance {
    return this.billBalanceOf(this.getPurchaseBill(billId));
  }

  public listPurchaseBillBalances(filter: { businessId?: string } = {}): readonly PurchaseDocumentBalance[] {
    return this.listPurchaseBills(filter.businessId === undefined ? {} : { businessId: filter.businessId }).map((bill) => this.billBalanceOf(bill));
  }

  private billBalanceOf(bill: PurchaseBillRecord & MoneyFields): PurchaseDocumentBalance {
    const owed = bill.status === "FINALIZED" && bill.paymentAccount === "PAYABLES" && !bill.beforeOpening;
    const returnedPaise = owed ? this.billReturnedPaise(bill) : 0;
    const creditUsedPaise = (this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_supplier_credit_applications WHERE bill_id = ? AND reversed_on IS NULL")
      .get(bill.id) as { total: number }).total;
    return { id: bill.id, paidPaise: bill.paidPaise, returnedPaise, creditUsedPaise, balanceDuePaise: owed ? bill.totalPaise - returnedPaise - bill.paidPaise : 0 };
  }

  /** Slice 6.0b (read-only). The expense mirror: owed only when FINALIZED, on credit, with a supplier (as the payables report). */
  public getExpenseBalance(expenseId: string): PurchaseDocumentBalance {
    return this.expenseBalanceOf(this.getExpense(expenseId));
  }

  public listExpenseBalances(filter: { businessId?: string } = {}): readonly PurchaseDocumentBalance[] {
    return this.listExpenses(filter.businessId === undefined ? {} : { businessId: filter.businessId }).map((expense) => this.expenseBalanceOf(expense));
  }

  private expenseBalanceOf(expense: ExpenseRecord & MoneyFields): PurchaseDocumentBalance {
    const owed = expense.status === "FINALIZED" && expense.paymentAccount === "PAYABLES" && expense.supplierId !== null && !expense.beforeOpening;
    return { id: expense.id, paidPaise: expense.paidPaise, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: owed ? expense.totalPaise - expense.paidPaise : 0 };
  }

  public getPurchaseBill(billId: string): PurchaseBillRecord & MoneyFields {
    const row = this.db.prepare("SELECT * FROM purchase_bills WHERE id = ?").get(billId) as {
      id: string; business_id: string; supplier_id: string; number: string; supplier_invoice_number: string | null;
      bill_date: string; due_date: string | null; notes: string | null; tax_type: InvoiceTaxType;
      tax_rate_basis_points: number; payment_account: PurchasePaymentAccount; status: PurchaseDocumentStatus;
      project_id: string | null; discount_paise: number; extra_charge_paise: number;
      money_account: string; payment_mode: string | null; payment_reference: string | null; before_opening: number;
      round_off_paise: number; cancellation_reason: string | null;
    } | undefined;
    if (row === undefined) throw new RepositoryValidationError(`Purchase bill ${billId} was not found.`);
    const lineRows = this.db
      .prepare("SELECT item_id, description, quantity, unit_price_paise, tax_rate_basis_points FROM purchase_bill_lines WHERE bill_id = ? ORDER BY id")
      .all(billId) as InvoiceLineRow[];
    const lines = lineRows.map((line): PurchaseBillLine => ({
      ...(line.item_id === null ? {} : { itemId: line.item_id }),
      description: line.description,
      quantity: line.quantity,
      unitPricePaise: line.unit_price_paise,
      ...(line.tax_rate_basis_points === null || line.tax_rate_basis_points === undefined ? {} : { taxRateBasisPoints: line.tax_rate_basis_points }),
    }));
    const subtotalPaise = lines.reduce((total, line) => total + line.quantity * line.unitPricePaise, 0);
    // R8 (v18). GST follows the discounted value, exactly as on a sale. Kept in step with
    // purchaseEntry, which posts the same arithmetic; the engine is the authority and this is the
    // read-side mirror of it.
    const discountPaise = row.discount_paise;
    const extraChargePaise = row.extra_charge_paise;
    // I-Q3 / I-Q4: tax per rate group. RA-4 (owner ruling S21-2): the header discount lowers the
    // taxable value of the STOCK lines only (the same lines S17-7 spreads it over for stock cost);
    // the extra charge spreads over every line.
    const { taxablePaise, taxPaise } = this.billBreakdown(lines, discountPaise, extraChargePaise, row.tax_type, row.tax_rate_basis_points);
    const paid = this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS paid FROM supplier_payments WHERE bill_id = ? AND cancelled_at IS NULL")
      .get(billId) as { paid: number };
    // S17-7: a settlement discount settles the bill exactly as cash does, so paidPaise is "settled".
    paid.paid += this.liveSettlementDiscountPaise("bill_id", billId);
    // S23-1: an opening supplier credit used on the bill settles it exactly as a payment does (an undone use does not).
    paid.paid += (this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_supplier_credit_applications WHERE bill_id = ? AND reversed_on IS NULL")
      .get(billId) as { total: number }).total;
    return {
      id: row.id, businessId: row.business_id, supplierId: row.supplier_id, number: row.number,
      supplierInvoiceNumber: row.supplier_invoice_number, billDate: row.bill_date, dueDate: row.due_date,
      notes: row.notes, taxType: row.tax_type, taxRateBasisPoints: row.tax_rate_basis_points,
      paymentAccount: row.payment_account, status: row.status, lines,
      ...(row.project_id === null ? {} : { projectId: row.project_id }),
      subtotalPaise, discountPaise, extraChargePaise, taxablePaise, taxPaise,
      roundOffPaise: row.round_off_paise,
      totalPaise: taxablePaise + taxPaise + row.round_off_paise, paidPaise: paid.paid,
      moneyAccount: row.money_account, paymentMode: row.payment_mode, paymentReference: row.payment_reference,
      beforeOpening: row.before_opening === 1, cancellationReason: row.cancellation_reason,
    };
  }

  public listPurchaseBills(filter: { businessId?: string; supplierId?: string; projectId?: string; status?: PurchaseDocumentStatus } = {}): ReadonlyArray<PurchaseBillRecord & MoneyFields> {
    const conditions: string[] = [];
    const params: string[] = [];
    if (filter.businessId !== undefined) { conditions.push("business_id = ?"); params.push(filter.businessId); }
    if (filter.supplierId !== undefined) { conditions.push("supplier_id = ?"); params.push(filter.supplierId); }
    if (filter.projectId !== undefined) { conditions.push("project_id = ?"); params.push(filter.projectId); }
    if (filter.status !== undefined) { conditions.push("status = ?"); params.push(filter.status); }
    const ids = this.db
      .prepare(`SELECT id FROM purchase_bills ${conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`} ORDER BY created_at, rowid`)
      .all(...params) as Array<{ id: string }>;
    return ids.map((row) => this.getPurchaseBill(row.id));
  }

  public finalizePurchaseBill(billId: string, options: { readonly confirmBeforeOpening?: boolean; readonly confirmBackdatedMonth?: boolean } = {}): JournalEntry {
    return this.db.transaction(() => {
      const bill = this.getPurchaseBill(billId);
      if (bill.status !== "DRAFT") throw new RepositoryValidationError("Only draft purchase bills can be finalized.");
      this.assertDocumentMastersActive(bill, "finalize this bill");
      this.requireBusinessCompany(bill.businessId);
      // S21-3: dated on or before the opening date it still posts, once the user confirms the double count.
      this.assertOverlapConfirmed(bill.businessId, bill.billDate, options.confirmBeforeOpening);
      this.assertPostable(bill.businessId, bill.billDate, options.confirmBackdatedMonth, "purchase bill", "finalize");
      this.assertBillDiscountFitsStock(bill.lines, bill.discountPaise, bill.extraChargePaise);
      let expensePaise = 0;
      // S17-7 (owner ruling Q1): the header discount is on stock items only, so it is spread into
      // the stock lots; non-stock lines keep their full price.
      const spread = spreadBillDiscount(
        bill.lines.map((line) => ({
          quantity: line.quantity, unitPricePaise: line.unitPricePaise,
          stock: line.itemId !== undefined && this.isTrackedItem(line.itemId),
        })),
        bill.discountPaise,
      );
      bill.lines.forEach((line, index) => {
        if (line.itemId !== undefined && this.isTrackedItem(line.itemId)) {
          for (const lot of spread.lots[index] as readonly DiscountedLot[]) {
            this.insertStockMovement({
              itemId: line.itemId, sourceId: bill.id, movementType: "PURCHASE",
              quantityDelta: lot.quantity, unitCostPaise: lot.unitCostPaise, ...projectDim(bill.projectId),
            });
          }
        } else {
          expensePaise += line.quantity * line.unitPricePaise;
        }
      });
      const inventoryPaise = spread.stockCostPaise;
      const result = this.guard(() => purchaseEntry({
        entryId: `je-bill-${bill.id}`,
        sourceId: bill.id,
        sourceType: "PURCHASE_BILL",
        description: `Purchase bill ${bill.number}`,
        inventoryPaise,
        expensePaise,
        // S17-7. INVENTORY above is the NET stock cost (discount spread in), so the INVENTORY debit
        // equals what insertStockMovement just layered in. Asserted in bill-discount.test.ts.
        discountPaise: bill.discountPaise,
        spreadDiscountPaise: spread.spreadPaise,
        extraChargePaise: bill.extraChargePaise,
        taxType: bill.taxType,
        taxRateBasisPoints: bill.taxRateBasisPoints,
        lines: this.billTaxLines(bill.lines),
        roundOffPaise: bill.roundOffPaise,
        paymentAccount: bill.paymentAccount,
      }));
      const billEntry = this.pointSettlementAtMoneyAccount(result.entry, bill.paymentAccount, bill.moneyAccount, bill.businessId);
      this.insertJournalEntry(billEntry, { businessId: bill.businessId, entryDate: bill.billDate, ...projectDim(bill.projectId) });
      this.db.prepare("UPDATE purchase_bills SET status = 'FINALIZED' WHERE id = ?").run(bill.id);
      this.insertAuditEvent({ action: "purchase_bill.finalized", entityId: bill.id, occurredAt: new Date().toISOString() });
      return billEntry;
    })();
  }

  public cancelPurchaseBill(billId: string, reason?: string): JournalEntry {
    const why = reason?.trim() === "" ? undefined : reason?.trim();
    return this.db.transaction(() => {
      const bill = this.getPurchaseBill(billId);
      if (bill.status !== "FINALIZED") throw new RepositoryValidationError("Only finalized purchase bills can be cancelled.");
      this.assertDocumentMastersActive(bill, "cancel this bill");
      if (bill.paidPaise > 0) {
        throw new RepositoryValidationError("A purchase bill with recorded supplier payments or an applied opening credit cannot be cancelled.");
      }
      // RA-1: the bill's entry cannot be reversed whole while a finalized return still stands on it -
      // that would reverse value the return has already taken back. Before the stock check, so the
      // plain reason is the one given.
      const standingReturns = this.db
        .prepare("SELECT COUNT(*) AS n FROM purchase_returns WHERE bill_id = ? AND status = 'FINALIZED'")
        .get(bill.id) as { n: number };
      if (standingReturns.n > 0) {
        throw new RepositoryValidationError("Cancel this bill's purchase returns first (newest first).");
      }
      // A finalized bill always has its accrual finalize entry to reverse.
      const original = this.getSourceJournalEntry(bill.id, "PURCHASE_BILL");
      // Per-lot check: this bill's OWN remaining layers (by source) must still cover what it bought.
      const purchased = this.db
        .prepare(
          "SELECT item_id, quantity_delta, unit_cost_paise FROM stock_movements WHERE source_id = ? AND movement_type = 'PURCHASE' ORDER BY rowid",
        )
        .all(bill.id) as Array<{ item_id: string; quantity_delta: number; unit_cost_paise: number }>;
      const needed = new Map<string, { itemId: string; unitCostPaise: number; quantity: number }>();
      for (const row of purchased) {
        const key = `${row.item_id}|${row.unit_cost_paise}`;
        const entry = needed.get(key) ?? { itemId: row.item_id, unitCostPaise: row.unit_cost_paise, quantity: 0 };
        entry.quantity += row.quantity_delta;
        needed.set(key, entry);
      }
      for (const entry of needed.values()) {
        const remaining = this.getStockLayers(entry.itemId)
          .filter((layer) => layer.sourceId === bill.id && layer.unitCostPaise === entry.unitCostPaise)
          .reduce((total, layer) => total + layer.quantity, 0);
        if (remaining < entry.quantity) {
          throw new RepositoryValidationError(
            "Part of the stock from this bill has already been sold, so the bill cannot be cancelled.",
          );
        }
      }
      for (const row of purchased) {
        this.insertStockMovement({
          itemId: row.item_id, sourceId: bill.id, movementType: "PURCHASE_REVERSAL",
          quantityDelta: -row.quantity_delta, unitCostPaise: row.unit_cost_paise, ...projectDim(bill.projectId),
        });
      }
      const reversal = this.guard(() => reverseEntry(original, `je-bill-${bill.id}-reversal`, `Cancellation of purchase bill ${bill.number}`));
      this.insertJournalEntry(reversal, { businessId: bill.businessId, entryDate: this.today(), ...projectDim(bill.projectId) });
      this.db.prepare("UPDATE purchase_bills SET status = 'CANCELLED', cancellation_reason = ? WHERE id = ?").run(why ?? null, bill.id);
      this.insertAuditEvent({ action: "purchase_bill.cancelled", entityId: bill.id, occurredAt: new Date().toISOString(), ...(why === undefined ? {} : { reason: why }) });
      return reversal;
    })();
  }

  // ===========================================================================================
  // R8 PURCHASE RETURNS (migration v19) - the supplier mirror of a credit note.
  //
  // Before this, goods could only go back to a supplier by CANCELLING the whole bill: all or
  // nothing, and it rewrites a document that was correct when it was issued. A return is the
  // honest partial case - some of what was bought goes back, on its own dated document, and the
  // bill stands exactly as posted.
  // ===========================================================================================

  /** I-2: a return line with no rate of its own takes the rate of the bill line it returns (item + price; else description + price), else NULL. */
  private returnLineRate(bill: PurchaseBillRecord, line: PurchaseReturnLine): number | null {
    const billLine = bill.lines.find((b) => b.unitPricePaise === line.unitPricePaise
      && (line.itemId !== undefined ? b.itemId === line.itemId : b.itemId === undefined && b.description === line.description));
    return line.taxRateBasisPoints ?? (billLine === undefined ? null : effectiveLineRate(bill.taxType, bill.taxRateBasisPoints, billLine.taxRateBasisPoints));
  }

  public createPurchaseReturn(input: PurchaseReturnInput): PurchaseReturnRecord {
    return this.db.transaction(() => {
      const bill = this.getPurchaseBill(input.billId);
      if (bill === undefined) throw new RepositoryValidationError(`No purchase bill ${input.billId}.`);
      this.assertMasterActive("supplier", bill.supplierId, "record a purchase return");
      this.assertMasterActive("project", bill.projectId ?? "", "record a purchase return");
      if (bill.status !== "FINALIZED") {
        throw new RepositoryValidationError("Only a finalized purchase bill can be returned against.");
      }
      if (input.lines.length === 0) throw new RepositoryValidationError("A purchase return needs at least one line.");
      const returnDate = input.returnDate ?? this.today();
      this.assertIsoDate("Return date", returnDate);
      if (returnDate < bill.billDate) {
        throw new RepositoryValidationError(`A return cannot predate the bill (${readableDate(bill.billDate)}).`);
      }
      this.assertLineRates(bill.taxType, input.lines);
      this.validatePurchaseReturnLines(bill, input.lines);

      const id = input.id ?? randomUUID();
      const number = input.number ?? this.nextBusinessNumber("PR", bill.businessId, returnDate);
      this.db
        .prepare(
          "INSERT INTO purchase_returns (id, bill_id, number, reason, return_date, status, created_at) VALUES (?, ?, ?, ?, ?, 'DRAFT', ?)",
        )
        .run(id, bill.id, number, input.reason, returnDate, new Date().toISOString());
      const insertLine = this.db.prepare(
        "INSERT INTO purchase_return_lines (purchase_return_id, item_id, description, quantity, unit_price_paise, tax_rate_basis_points) VALUES (?, ?, ?, ?, ?, ?)",
      );
      for (const line of input.lines) {
        // I-2 call: a return line with no rate of its own takes the rate of the bill line it returns
        // (matched on item and price; a line with no item, on description and price). No match: NULL,
        // so the bill's own rate applies.
        const rate = this.returnLineRate(bill, line);
        insertLine.run(id, line.itemId ?? null, line.description, line.quantity, line.unitPricePaise, rate);
      }
      this.insertAuditEvent({ action: "purchase_return.created", entityId: id, occurredAt: new Date().toISOString() });
      return this.getPurchaseReturn(id);
    })();
  }

  /**
   * Slice 6.0b (read-only). What finalizing a return WOULD post, for a body that is not saved: createPurchaseReturn's
   * refusals, then the very arithmetic finalizePurchaseReturn runs (purchaseReturnPosting). Writes nothing.
   * Masters and the period lock are not checked here.
   */
  public previewPurchaseReturn(input: { readonly billId: string; readonly returnDate?: string | undefined; readonly lines: readonly PurchaseReturnLine[] }): PurchaseReturnFigures {
    const bill = this.getPurchaseBill(input.billId);
    if (bill.status !== "FINALIZED") throw new RepositoryValidationError("Only a finalized purchase bill can be returned against.");
    if (input.lines.length === 0) throw new RepositoryValidationError("A purchase return needs at least one line.");
    const returnDate = input.returnDate ?? this.today();
    this.assertIsoDate("Return date", returnDate);
    if (returnDate < bill.billDate) throw new RepositoryValidationError(`A return cannot predate the bill (${readableDate(bill.billDate)}).`);
    this.assertLineRates(bill.taxType, input.lines);
    this.validatePurchaseReturnLines(bill, input.lines);
    const lines = input.lines.map((line): PurchaseReturnLine => {
      const rate = this.returnLineRate(bill, line);
      return { ...line, ...(rate === null ? {} : { taxRateBasisPoints: rate }) };
    });
    const ret: PurchaseReturnRecord = {
      id: "preview-return", billId: bill.id, number: "PREVIEW", reason: "", returnDate, status: "DRAFT", lines,
      valuePaise: lines.reduce((total, line) => total + line.quantity * line.unitPricePaise, 0), postedValuePaise: 0, beforeOpening: false,
    };
    return this.draftReturnFigures(ret, bill);
  }

  /**
   * Slice 6.0b (read-only). The same figures for a SAVED return: a draft is worked out as finalize would; a
   * finalized (or cancelled) one is read off the entry it posted, never recomputed.
   */
  public getPurchaseReturnFigures(returnId: string): PurchaseReturnFigures {
    const ret = this.getPurchaseReturn(returnId);
    const bill = this.getPurchaseBill(ret.billId);
    if (ret.status === "DRAFT") return this.draftReturnFigures(ret, bill);
    const rows = this.db.prepare("SELECT account, debit_paise, credit_paise, tax_rate_basis_points FROM journal_lines WHERE journal_entry_id = ?")
      .all(`je-purchase-return-${ret.id}`) as Array<{ account: string; debit_paise: number; credit_paise: number; tax_rate_basis_points: number | null }>;
    const sum = (account: string, side: "debit_paise" | "credit_paise"): number =>
      rows.filter((row) => row.account === account).reduce((total, row) => total + row[side], 0);
    const settlement = this.billSettlementAccount(bill);
    const discountPaise = sum("PURCHASE_DISCOUNT", "debit_paise");
    const valuePaise = sum("INVENTORY", "credit_paise") + sum("EXPENSE", "credit_paise") - discountPaise;
    const byRate = new Map<number, { cgst: number; sgst: number; igst: number }>();
    for (const row of rows) {
      const slot = row.account === "INPUT_CGST" ? "cgst" : row.account === "INPUT_SGST" ? "sgst" : row.account === "INPUT_IGST" ? "igst" : null;
      if (slot === null) continue;
      const rate = row.tax_rate_basis_points ?? bill.taxRateBasisPoints;
      const group = byRate.get(rate) ?? { cgst: 0, sgst: 0, igst: 0 };
      group[slot] += row.credit_paise - row.debit_paise;
      byRate.set(rate, group);
    }
    const taxGroups = [...byRate.entries()].sort((a, b) => a[0] - b[0])
      .map(([rateBasisPoints, g]) => ({ rateBasisPoints, taxPaise: g.cgst + g.sgst + g.igst, cgstPaise: g.cgst, sgstPaise: g.sgst, igstPaise: g.igst }));
    const taxPaise = taxGroups.reduce((total, group) => total + group.taxPaise, 0);
    const roundOffPaise = sum("ROUND_OFF", "credit_paise") - sum("ROUND_OFF", "debit_paise");
    return {
      grossValuePaise: ret.valuePaise, valuePaise, discountPaise, taxPaise, taxGroups, roundOffPaise,
      totalPaise: valuePaise + taxPaise + roundOffPaise,
      fromPayablesPaise: sum(settlement, "debit_paise"), toSupplierCreditsPaise: sum("SUPPLIER_CREDITS", "debit_paise"),
      shortfallFromPayablesPaise: sum(settlement, "credit_paise"), shortfallFromSupplierCreditsPaise: sum("SUPPLIER_CREDITS", "credit_paise"),
    };
  }

  private draftReturnFigures(ret: PurchaseReturnRecord, bill: PurchaseBillRecord & MoneyFields): PurchaseReturnFigures {
    const posting = this.purchaseReturnPosting(ret, bill, this.planReturnedStock(ret, bill));
    const byRate = new Map<number, { cgst: number; sgst: number; igst: number }>();
    for (const line of posting.taxLines) {
      const slot = line.account === "INPUT_CGST" ? "cgst" : line.account === "INPUT_SGST" ? "sgst" : "igst";
      const rate = rateTagOf(line) ?? bill.taxRateBasisPoints;
      const group = byRate.get(rate) ?? { cgst: 0, sgst: 0, igst: 0 };
      group[slot] += line.creditPaise;
      byRate.set(rate, group);
    }
    const taxGroups = [...byRate.entries()].sort((a, b) => a[0] - b[0])
      .map(([rateBasisPoints, g]) => ({ rateBasisPoints, taxPaise: g.cgst + g.sgst + g.igst, cgstPaise: g.cgst, sgstPaise: g.sgst, igstPaise: g.igst }));
    return {
      grossValuePaise: ret.valuePaise, valuePaise: posting.netValuePaise, discountPaise: posting.discountPaise,
      taxPaise: posting.postedTaxPaise, taxGroups, roundOffPaise: posting.carriedRoundOffPaise, totalPaise: posting.owedBackPaise,
      fromPayablesPaise: posting.offsetPaise, toSupplierCreditsPaise: posting.creditPaise,
      shortfallFromPayablesPaise: posting.fromPayablesPaise, shortfallFromSupplierCreditsPaise: posting.fromCreditsPaise,
    };
  }

  public getPurchaseReturn(returnId: string): PurchaseReturnRecord {
    const row = this.db.prepare("SELECT * FROM purchase_returns WHERE id = ?").get(returnId) as {
      id: string; bill_id: string; number: string; reason: string; return_date: string;
      status: PurchaseDocumentStatus; before_opening: number;
    } | undefined;
    if (row === undefined) throw new RepositoryValidationError(`No purchase return ${returnId}.`);
    const lines = (this.db
      .prepare("SELECT item_id, description, quantity, unit_price_paise, tax_rate_basis_points FROM purchase_return_lines WHERE purchase_return_id = ? ORDER BY id")
      .all(returnId) as Array<{ item_id: string | null; description: string; quantity: number; unit_price_paise: number; tax_rate_basis_points: number | null }>)
      .map((line): PurchaseReturnLine => ({
        ...(line.item_id === null ? {} : { itemId: line.item_id }),
        description: line.description, quantity: line.quantity, unitPricePaise: line.unit_price_paise,
        ...(line.tax_rate_basis_points === null ? {} : { taxRateBasisPoints: line.tax_rate_basis_points }),
      }));
    // P5: what the finalize actually posted to stock / expense, net of any bill discount given back,
    // before GST. Read from that return's own journal entry (a draft has posted nothing: 0).
    const posted = row.status === "DRAFT" ? 0 : (this.db
      .prepare(
        "SELECT COALESCE(SUM(CASE WHEN account IN ('INVENTORY', 'EXPENSE') THEN credit_paise"
        + " WHEN account = 'PURCHASE_DISCOUNT' THEN -debit_paise ELSE 0 END), 0) AS posted"
        + " FROM journal_lines WHERE journal_entry_id = ?",
      )
      .get(`je-purchase-return-${row.id}`) as { posted: number }).posted;
    return {
      id: row.id, billId: row.bill_id, number: row.number, reason: row.reason,
      returnDate: row.return_date, status: row.status, lines,
      valuePaise: lines.reduce((total, line) => total + line.quantity * line.unitPricePaise, 0),
      postedValuePaise: posted,
      beforeOpening: row.before_opening === 1,
    };
  }

  public listPurchaseReturns(billId?: string): readonly PurchaseReturnRecord[] {
    const ids = (billId === undefined
      ? this.db.prepare("SELECT id FROM purchase_returns ORDER BY return_date, rowid").all()
      : this.db.prepare("SELECT id FROM purchase_returns WHERE bill_id = ? ORDER BY return_date, rowid").all(billId)
    ) as Array<{ id: string }>;
    return ids.map((row) => this.getPurchaseReturn(row.id));
  }

  /**
   * What this return takes back off the bill, and where it lands.
   *
   * Dr PAYABLES (as far as the bill is still open) / Dr SUPPLIER_CREDITS (the rest)
   * Dr PURCHASE_DISCOUNT (the share of the header discount being given back)
   *   Cr INVENTORY   at the BILL's own cost, for stock-tracked lines
   *   Cr EXPENSE     for everything else
   *   Cr INPUT_CGST/SGST/IGST  - the input tax credit reversed
   */
  /**
   * Slice 6.0b: the whole of what finalizing a return posts, worked out WITHOUT writing anything, so that
   * finalizePurchaseReturn and the read-only preview can never disagree. `removed` is the stock plan
   * (planReturnedStock). The body is finalizePurchaseReturn's own arithmetic, moved here unchanged.
   */
  private purchaseReturnPosting(ret: PurchaseReturnRecord, bill: PurchaseBillRecord & MoneyFields, removed: { inventoryPaise: number; grossPaise: number; lineNetPaise: number[] }) {
    const inventoryPaise = removed.inventoryPaise;
    const expensePaise = ret.valuePaise - removed.grossPaise;

    // The header discount that could NOT be spread into stock (a bill with no stock lines) is
    // clawed back in proportion, so returning the WHOLE bill gives back exactly what was paid for
    // it and no more. The part spread into the stock lots is already inside inventoryPaise above.
    const discountPaise = this.purchaseReturnDiscountShare(
      bill, ret.valuePaise, ret.id, bill.discountPaise - this.billSpreadDiscountPaise(bill),
    );
    // The extra charge is deliberately NOT clawed back: freight on the inward journey was
    // incurred and is not refunded because the goods later went back. OWNER DECISION if he
    // disagrees - recorded in context, not silently reversed here.
    const netValuePaise = inventoryPaise + expensePaise - discountPaise;
    // RA-2 / round-off GAP: the return that brings the bill's returned value up to its subtotal
    // COMPLETES the bill (same test as purchaseReturnDiscountShare). It sweeps up the last paise of
    // input GST and carries the bill's round-off, so a fully returned bill owes exactly nothing.
    const completesBill = this.returnedValuePaise(bill.id, ret.id) + ret.valuePaise >= bill.subtotalPaise;
    const taxLines = this.purchaseReturnTaxLines(bill, ret.lines, removed.lineNetPaise, discountPaise, completesBill);
    const postedTaxPaise = taxLines.reduce((sum, line) => sum + line.creditPaise, 0);
    const carriedRoundOffPaise = completesBill ? this.billStandingRoundOffPaise(bill.id) : 0;
    const owedBackPaise = netValuePaise + postedTaxPaise + carriedRoundOffPaise;
    // DEF-7: only a return that does NOT complete the bill is refused (the other lines can still go
    // back with it). A completing return worth less than a negative round-off posts the party side as
    // a CREDIT below instead, so a fully returned bill always nets to nil.
    if (owedBackPaise < 0 && !completesBill) {
      throw new RepositoryValidationError("This return is worth less than the round-off it would carry. Return the other lines together with it.");
    }

    // The settlement debit SPLITS, exactly as a credit note's credit does (S4-1). As far as the
    // bill is still open, the return reduces what we owe. Anything beyond that is money the
    // supplier owes US - an ASSET - so PAYABLES lands on zero instead of going into debit and
    // showing as a phantom receivable inside a payables account.
    //
    // A paid-at-once (CASH) bill has no open balance, so outstanding is 0 and the return's whole
    // value is owed back by the supplier (SUPPLIER_CREDITS). S25-2 (2): a return never means money
    // moved. Cash/Bank rises only when a supplier refund is recorded, as its own document.
    const outstandingPaise = bill.paymentAccount === "CASH"
      ? 0
      : Math.max(0, bill.totalPaise - this.billReturnedPaise(bill) - bill.paidPaise);
    const offsetPaise = Math.min(Math.max(owedBackPaise, 0), outstandingPaise);
    const creditPaise = Math.max(owedBackPaise, 0) - offsetPaise;
    // DEF-7: a completing return that owes the supplier NOTHING back (owedBackPaise < 0) takes the
    // shortfall off what the earlier returns left in SUPPLIER_CREDITS first, any rest off PAYABLES.
    const shortfallPaise = Math.max(-owedBackPaise, 0);
    const fromCreditsPaise = Math.min(shortfallPaise, this.billLiveSupplierCreditPaise(bill.id));
    const fromPayablesPaise = shortfallPaise - fromCreditsPaise;
    const settlementLines: JournalEntry["lines"] = [
      ...(offsetPaise > 0 ? [{ account: this.billSettlementAccount(bill), debitPaise: offsetPaise, creditPaise: 0 }] : []),
      ...(creditPaise > 0 ? [{ account: "SUPPLIER_CREDITS", debitPaise: creditPaise, creditPaise: 0 }] : []),
      ...(fromCreditsPaise > 0 ? [{ account: "SUPPLIER_CREDITS", debitPaise: 0, creditPaise: fromCreditsPaise }] : []),
      ...(fromPayablesPaise > 0 ? [{ account: this.billSettlementAccount(bill), debitPaise: 0, creditPaise: fromPayablesPaise }] : []),
    ];
    return {
      inventoryPaise, expensePaise, discountPaise, netValuePaise, taxLines, postedTaxPaise, carriedRoundOffPaise, owedBackPaise,
      completesBill, offsetPaise, creditPaise, fromCreditsPaise, fromPayablesPaise, settlementLines,
    };
  }

  public finalizePurchaseReturn(returnId: string, options: { readonly confirmBeforeOpening?: boolean; readonly confirmBackdatedMonth?: boolean } = {}): JournalEntry {
    return this.db.transaction(() => {
      const ret = this.getPurchaseReturn(returnId);
      if (ret.status !== "DRAFT") throw new RepositoryValidationError("Only draft purchase returns can be finalized.");
      const bill = this.getPurchaseBill(ret.billId);
      if (bill === undefined) throw new RepositoryValidationError(`No purchase bill ${ret.billId}.`);
      this.assertDocumentMastersActive({ supplierId: bill.supplierId, projectId: bill.projectId, lines: ret.lines }, "finalize this purchase return");
      // D7: a return against a cancelled (or still-draft) bill has nothing to give back.
      if (bill.status !== "FINALIZED") {
        throw new RepositoryValidationError(`Purchase bill ${bill.number} is ${bill.status}, so a return cannot be finalized against it.`);
      }
      this.validatePurchaseReturnLines(bill, ret.lines, ret.id);
      // S21-3: dated on or before the opening date it still posts, once the user confirms the double count.
      this.assertOverlapConfirmed(bill.businessId, ret.returnDate, options.confirmBeforeOpening);
      this.assertPostable(bill.businessId, ret.returnDate, options.confirmBackdatedMonth, "purchase return", "finalize");

      // The goods go back first: this both writes the PURCHASE_REVERSAL movements and tells us
      // how much of the value was stock, so INVENTORY is credited with exactly what left the
      // layers and the two can never drift.
      //
      // S17-7: the stock goes back at the bill's OWN (discounted) lot cost, so the supplier is
      // credited the discounted unit cost and payables and inventory agree. Non-stock lines go
      // back at their full price.
      const removed = this.removeReturnedStock(ret, bill);
      const {
        inventoryPaise, expensePaise, discountPaise, taxLines, carriedRoundOffPaise, settlementLines,
      } = this.purchaseReturnPosting(ret, bill, removed);

      const entry: JournalEntry = {
        id: `je-purchase-return-${ret.id}`,
        sourceId: bill.id,
        sourceType: "PURCHASE_BILL",
        description: `Purchase return ${ret.number} against bill ${bill.number}`,
        isReversal: false,
        lines: [
          ...settlementLines,
          ...(discountPaise > 0 ? [{ account: "PURCHASE_DISCOUNT", debitPaise: discountPaise, creditPaise: 0 }] : []),
          ...(inventoryPaise > 0 ? [{ account: "INVENTORY", debitPaise: 0, creditPaise: inventoryPaise }] : []),
          ...(expensePaise > 0 ? [{ account: "EXPENSE", debitPaise: 0, creditPaise: expensePaise }] : []),
          ...taxLines,
          // The bill's round-off goes back the way it came: Dr on the bill -> Cr here, and the reverse.
          ...(carriedRoundOffPaise > 0 ? [{ account: "ROUND_OFF", debitPaise: 0, creditPaise: carriedRoundOffPaise }] : []),
          ...(carriedRoundOffPaise < 0 ? [{ account: "ROUND_OFF", debitPaise: -carriedRoundOffPaise, creditPaise: 0 }] : []),
        ],
      };
      // The return's OWN date, not today: the goods went back when they went back (S8-4).
      this.insertJournalEntry(entry, { businessId: bill.businessId, entryDate: ret.returnDate, ...projectDim(bill.projectId) });
      this.db.prepare("UPDATE purchase_returns SET status = 'FINALIZED' WHERE id = ?").run(ret.id);
      this.insertAuditEvent({ action: "purchase_return.finalized", entityId: ret.id, occurredAt: new Date().toISOString() });
      return entry;
    })();
  }

  public cancelPurchaseReturn(returnId: string): JournalEntry {
    return this.db.transaction(() => {
      const ret = this.getPurchaseReturn(returnId);
      if (ret.status !== "FINALIZED") throw new RepositoryValidationError("Only a finalized purchase return can be cancelled.");
      const bill = this.getPurchaseBill(ret.billId);
      if (bill === undefined) throw new RepositoryValidationError(`No purchase bill ${ret.billId}.`);
      this.assertDocumentMastersActive({ supplierId: bill.supplierId, projectId: bill.projectId, lines: ret.lines }, "cancel this purchase return");
      // RA-6: newest first. Which stock units a return took (planReturnLots) and which headroom it
      // swept are worked out from the returns BEFORE it, so undoing an older one under a newer one
      // would rebuild the wrong lots. "Newest" = the last finalized return by creation order (rowid).
      const newer = this.db.prepare(
        `SELECT COUNT(*) AS n FROM purchase_returns
          WHERE bill_id = ? AND status = 'FINALIZED' AND rowid > (SELECT rowid FROM purchase_returns WHERE id = ?)`,
      ).get(ret.billId, ret.id) as { n: number };
      if (newer.n > 0) {
        throw new RepositoryValidationError("Cancel the newer purchase returns on this bill first.");
      }
      const balance = this.getPurchaseReturnBalance(returnId);
      if (balance.refundedPaise > 0) {
        throw new RepositoryValidationError(
          "This return has already been refunded by the supplier; cancel the refund first.",
        );
      }
      const original = this.getJournalEntryById(`je-purchase-return-${ret.id}`);
      const reversal = this.guard(() => reverseEntry(original, `je-purchase-return-${ret.id}-reversal`, `Cancellation of purchase return ${ret.number}`));
      this.insertJournalEntry(reversal, { businessId: bill.businessId, entryDate: this.today(), ...projectDim(bill.projectId) });
      // The goods come back to us, at the very cost they left at, so the lot is restored to the
      // shape it had. Rebuilt from the RETURN'S OWN LINES rather than read back out of
      // stock_movements: those rows are stamped with the bill, because that is how getStockLayers
      // matches a lot, so they cannot be told apart from another return's on the same bill.
      //
      // The restored layer goes on the end of the queue rather than back into its old position,
      // so a later FIFO sale could draw on it in a different order. cancelPurchaseBill has the
      // same property, and it only shows where two lots of one item differ in cost.
      //
      // S17-7: the lots come back at the DISCOUNTED costs they left at. Which units this return
      // took is recomputed (the next units of the run after the earlier returns); should a
      // since-cancelled earlier return make that differ by a paisa from what INVENTORY was credited,
      // the last restored unit absorbs the difference so layers always equal the ledger.
      const restorePlan = this.planReturnLots(ret, bill, true);
      const creditedInventory = original.lines
        .filter((line) => line.account === "INVENTORY")
        .reduce((total, line) => total + line.creditPaise - line.debitPaise, 0);
      const plannedInventory = restorePlan.reduce(
        (total, entry) => total + entry.chunks.reduce((sub, chunk) => sub + chunk.quantity * chunk.unitCostPaise, 0), 0,
      );
      const delta = creditedInventory - plannedInventory;
      const lastPlan = restorePlan[restorePlan.length - 1];
      if (delta !== 0 && lastPlan !== undefined) {
        const last = lastPlan.chunks.pop() as DiscountedLot;
        if (last.quantity > 1) lastPlan.chunks.push({ quantity: last.quantity - 1, unitCostPaise: last.unitCostPaise });
        if (last.unitCostPaise + delta < 0) {
          throw new RepositoryValidationError("Cannot restore the returned stock: its recorded cost no longer adds up.");
        }
        lastPlan.chunks.push({ quantity: 1, unitCostPaise: last.unitCostPaise + delta });
      }
      for (const { line, chunks } of restorePlan) {
        for (const chunk of chunks) {
          this.insertStockMovement({
            itemId: line.itemId as string, sourceId: ret.billId, movementType: "PURCHASE",
            quantityDelta: chunk.quantity, unitCostPaise: chunk.unitCostPaise, ...projectDim(bill.projectId),
          });
        }
      }
      this.db.prepare("UPDATE purchase_returns SET status = 'CANCELLED' WHERE id = ?").run(ret.id);
      this.insertAuditEvent({ action: "purchase_return.cancelled", entityId: ret.id, occurredAt: new Date().toISOString() });
      return reversal;
    })();
  }

  /**
   * What the supplier still owes us on a return.
   *
   * Read from the POSTED journal, never recomputed from the lines, for the reason given on
   * invoiceCreditedPaise: the moment a tax or discount share is clamped, a recomputed figure
   * disagrees with the ledger, and the figure that governs a refund has to be the one on the books.
   */
  public getPurchaseReturnBalance(returnId: string): PurchaseReturnBalance {
    const ret = this.getPurchaseReturn(returnId);
    const posted = this.db.prepare(
      `SELECT COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS credit
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.id = ? AND jl.account = 'SUPPLIER_CREDITS'`,
    ).get(`je-purchase-return-${returnId}`) as { credit: number };
    const refunded = this.db.prepare(
      "SELECT COALESCE(SUM(amount_paise), 0) AS total FROM supplier_refunds WHERE purchase_return_id = ? AND cancelled_on IS NULL",
    ).get(returnId) as { total: number };
    // A CANCELLED return owes nothing: its entry has been reversed, so the ledger carries none of
    // it either, and reporting the old figure would put this sub-ledger at odds with the books.
    const creditPaise = ret.status === "CANCELLED" ? 0 : posted.credit;
    return { creditPaise, refundedPaise: refunded.total, outstandingPaise: creditPaise - refunded.total };
  }

  /**
   * R8 - the supplier hands money back (the mirror of recordCreditNoteRefund).
   *
   * Dr CASH|BANK / Cr SUPPLIER_CREDITS on the refund's OWN date, which is what keeps S1-6 true:
   * the cash view shows the money arriving in the month it arrived, not the month the goods went
   * back. Its own table, so the `CHECK IN ('CASH')` on supplier_payments.payment_account - which
   * would otherwise make BANK unusable - is not in the way.
   */
  public recordSupplierRefund(input: {
    id?: string;
    purchaseReturnId: string;
    amountPaise: number;
    refundedOn: string;
    /** Q12: confirm a refund dated in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** S21-3: confirm a refund dated on or before the opening date (it is counted twice unless the opening date moves). */
    confirmBeforeOpening?: boolean | undefined;
    /** The old CASH | BANK choice; still accepted. Same as `moneyAccount`; the two must agree. */
    paymentAccount?: "CASH" | "BANK" | undefined;
  } & MoneyFieldsInput): JournalEntry {
    return this.db.transaction(() => {
      const ret = this.getPurchaseReturn(input.purchaseReturnId);
      this.assertMasterActive("supplier", (this.getPurchaseBill(ret.billId) as { supplierId: string }).supplierId, "record a supplier refund");
      if (ret.status !== "FINALIZED") {
        throw new RepositoryValidationError("Only a finalized purchase return can be refunded.");
      }
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("A refund must be a whole number of paise above zero.");
      }
      // Validated as a real date, not merely string-compared: "garbage" sorts after any ISO date,
      // so it would clear the check below and land straight in entryDate.
      this.assertIsoDate("Refund date", input.refundedOn);
      if (input.refundedOn < ret.returnDate) {
        throw new RepositoryValidationError(`A refund cannot predate the return (${readableDate(ret.returnDate)}).`);
      }
      const balance = this.getPurchaseReturnBalance(ret.id);
      if (input.amountPaise > balance.outstandingPaise) {
        throw new RepositoryValidationError(
          `Purchase return ${ret.number} has ${formatRupees(balance.outstandingPaise)} left to come back; a refund of ${formatRupees(input.amountPaise)} exceeds it.`,
        );
      }
      const bill = this.getPurchaseBill(ret.billId);
      if (bill === undefined) throw new RepositoryValidationError(`No purchase bill ${ret.billId}.`);
      // S21-2: no suggested account. The refund is recorded into the account the money really reached.
      if (input.moneyAccount === undefined && input.paymentAccount === undefined) {
        throw new RepositoryValidationError("Pick the account the refund was received into.");
      }
      this.assertOverlapConfirmed(bill.businessId, input.refundedOn, input.confirmBeforeOpening);
      this.assertPostable(bill.businessId, input.refundedOn, input.confirmBackdatedMonth, "refund", "record");
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(bill.businessId).companyId, input, input.paymentAccount);
      const id = input.id ?? randomUUID();
      const entry: JournalEntry = {
        // Deliberately NOT the `je-purchase-return-` prefix: that belongs to the return's own
        // entry, which getPurchaseReturnBalance matches by exact id.
        id: `je-supplier-refund-${id}`,
        sourceId: bill.id,
        sourceType: "PURCHASE_BILL",
        description: `Supplier refund against purchase return ${ret.number}`,
        isReversal: false,
        lines: [
          { account: money.moneyAccount, debitPaise: input.amountPaise, creditPaise: 0 },
          { account: "SUPPLIER_CREDITS", debitPaise: 0, creditPaise: input.amountPaise },
        ],
      };
      this.insertJournalEntry(entry, { businessId: bill.businessId, entryDate: input.refundedOn, ...projectDim(bill.projectId) });
      this.db
        .prepare("INSERT INTO supplier_refunds (id, purchase_return_id, amount_paise, refunded_on, payment_account, created_at, money_account, payment_mode, payment_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(id, ret.id, input.amountPaise, input.refundedOn, legacyAccountFor(this.db, money.moneyAccount), new Date().toISOString(), money.moneyAccount, money.paymentMode, money.paymentReference);
      this.insertAuditEvent({ action: "purchase_return.refunded", entityId: id, occurredAt: new Date().toISOString() });
      return entry;
    })();
  }

  /**
   * A2 slice 2: the supplier mirror of returnAndRefundNow. A return on a paid-at-once (CASH) bill
   * and the supplier's refund of its whole value, both dated `returnDate`, in ONE outer transaction
   * (all or nothing). Refused on a bill that was on credit.
   */
  public returnAndRefundNowOnBill(input: {
    id: string;
    billId: string;
    reason: string;
    returnDate: string;
    number?: string | undefined;
    lines: readonly PurchaseReturnLine[];
    refundId: string;
    paymentAccount?: "CASH" | "BANK" | undefined;
    confirmBackdatedMonth?: boolean | undefined;
    confirmBeforeOpening?: boolean | undefined;
  } & MoneyFieldsInput): { purchaseReturnId: string; refundId: string; noteEntry: JournalEntry; refundEntry: JournalEntry } {
    return this.db.transaction(() => {
      const bill = this.getPurchaseBill(input.billId);
      if (bill.paymentAccount !== "CASH") {
        throw new RepositoryValidationError("This bill was on credit: make the purchase return, then record the refund of what is left.");
      }
      if (input.moneyAccount === undefined && input.paymentAccount === undefined) {
        throw new RepositoryValidationError("Pick the account the refund was received into.");
      }
      this.assertIsoDate("Return date", input.returnDate);
      const history = {
        ...(input.confirmBackdatedMonth === undefined ? {} : { confirmBackdatedMonth: input.confirmBackdatedMonth }),
        ...(input.confirmBeforeOpening === undefined ? {} : { confirmBeforeOpening: input.confirmBeforeOpening }),
      };
      this.createPurchaseReturn({
        id: input.id, billId: input.billId, reason: input.reason, returnDate: input.returnDate,
        lines: input.lines, ...(input.number === undefined ? {} : { number: input.number }),
      });
      const noteEntry = this.finalizePurchaseReturn(input.id, history);
      const refundable = this.getPurchaseReturnBalance(input.id).outstandingPaise;
      const refundEntry = this.recordSupplierRefund({
        id: input.refundId, purchaseReturnId: input.id, amountPaise: refundable, refundedOn: input.returnDate,
        paymentAccount: input.paymentAccount, moneyAccount: input.moneyAccount,
        paymentMode: input.paymentMode, paymentReference: input.paymentReference, ...history,
      });
      this.insertAuditEvent({
        action: "purchase_return.returned_and_refunded", entityId: input.id, occurredAt: new Date().toISOString(),
        afterValues: { refundId: input.refundId },
      });
      return { purchaseReturnId: input.id, refundId: input.refundId, noteEntry, refundEntry };
    })();
  }

  /** A2 - cancel a supplier refund by reversal (the mirror of cancelCreditNoteRefund). */
  public cancelSupplierRefund(refundId: string, reason?: string): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare("SELECT id, purchase_return_id, refunded_on, cancelled_on FROM supplier_refunds WHERE id = ?")
        .get(refundId) as { id: string; purchase_return_id: string; refunded_on: string; cancelled_on: string | null } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`No refund ${refundId}.`);
      if (row.cancelled_on !== null) {
        throw new RepositoryValidationError(`This refund was already cancelled on ${readableDate(row.cancelled_on)}.`);
      }
      const ret = this.getPurchaseReturn(row.purchase_return_id);
      const bill = this.getPurchaseBill(ret.billId);
      if (bill === undefined) throw new RepositoryValidationError(`No purchase bill ${ret.billId}.`);
      this.assertMasterActive("supplier", bill.supplierId, "cancel this supplier refund");
      const originalId = `je-supplier-refund-${row.id}`;
      assertNotOnBankLine(this.db, originalId, "This refund");
      const cancelledOn = this.today();
      if (cancelledOn < row.refunded_on) {
        throw new RepositoryValidationError(`This refund is dated ${readableDate(row.refunded_on)}; it can be cancelled from that date.`);
      }
      assertPeriodOpen(this.db, bill.businessId, cancelledOn);
      const reversal: JournalEntry = {
        ...this.reversalOfPostedEntry(
          originalId, `${originalId}-reversal`, bill.id, `Cancellation of supplier refund against purchase return ${ret.number}`,
        ),
        sourceType: "PURCHASE_BILL",
      };
      this.insertJournalEntry(reversal, { businessId: bill.businessId, entryDate: cancelledOn, ...projectDim(bill.projectId) });
      const trimmed = reason === undefined ? "" : reason.trim();
      this.db
        .prepare("UPDATE supplier_refunds SET cancelled_on = ?, cancellation_reason = ?, reversal_entry_id = ? WHERE id = ?")
        .run(cancelledOn, trimmed === "" ? null : trimmed, reversal.id, row.id);
      this.insertAuditEvent({
        action: "purchase_return.refund_cancelled", entityId: row.id, occurredAt: new Date().toISOString(),
        ...(trimmed === "" ? {} : { reason: trimmed }),
      });
      return reversal;
    })();
  }

  /** The refunds a supplier made on a purchase return, oldest first, cancelled ones included and marked. */
  public listSupplierRefunds(purchaseReturnId: string): readonly RefundRecord[] {
    return this.refundRecords("supplier_refunds", "purchase_return_id", purchaseReturnId);
  }

  /**
   * The value of this bill's FINALIZED returns, read off the posted settlement lines. A CASH bill's
   * returns post to SUPPLIER_CREDITS, so this is 0 for them; every caller works on credit bills.
   */
  private billReturnedPaise(bill: PurchaseBillRecord): number {
    const row = this.db.prepare(
      `SELECT COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS returned
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.source_id = ? AND je.id LIKE 'je-purchase-return-%' AND jl.account = ?`,
    ).get(bill.id, this.billSettlementAccount(bill)) as { returned: number };
    return row.returned;
  }

  /**
   * The share of the bill's header discount this return gives back.
   *
   * A return that COMPLETES the bill takes all the remaining headroom, instead of rounding its
   * own share in isolation. This is the same trick as creditNoteTaxLines, and it is there for the
   * same reason: rounding each document's share separately strands a paisa or two, so a bill
   * returned in full would not come back to exactly zero.
   */
  private purchaseReturnDiscountShare(bill: PurchaseBillRecord, valuePaise: number, excludeReturnId: string | undefined, unspreadDiscountPaise: number): number {
    if (unspreadDiscountPaise <= 0 || bill.subtotalPaise === 0) return 0;
    const alreadyReturned = this.returnedValuePaise(bill.id, excludeReturnId);
    const alreadyClawedBack = this.db.prepare(
      `SELECT COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS total
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.source_id = ? AND je.id LIKE 'je-purchase-return-%' AND jl.account = 'PURCHASE_DISCOUNT'`,
    ).get(bill.id) as { total: number };
    const room = Math.max(0, unspreadDiscountPaise - alreadyClawedBack.total);
    const completesBill = alreadyReturned + valuePaise >= bill.subtotalPaise;
    if (completesBill) return room;
    return Math.min(room, Math.round(unspreadDiscountPaise * valuePaise / bill.subtotalPaise));
  }

  /**
   * S17-7. The part of the bill's header discount that was spread into its stock lots, read off the
   * bill's POSTED entry (discount less what it credited to PURCHASE_DISCOUNT) so that a bill
   * finalized under the earlier rule (whole discount credited, lots at full price) still reads 0.
   */
  private billSpreadDiscountPaise(bill: PurchaseBillRecord): number {
    if (bill.discountPaise === 0) return 0;
    const entry = this.getJournalEntryById(`je-bill-${bill.id}`);
    const credited = entry.lines
      .filter((line) => line.account === "PURCHASE_DISCOUNT")
      .reduce((total, line) => total + line.creditPaise - line.debitPaise, 0);
    return Math.max(0, bill.discountPaise - credited);
  }

  /**
   * S17-7. The bill's stock lots per (item, billed unit price) key, as a flat run of units in bill
   * order, exactly as finalizePurchaseBill layered them (same spread, recomputed - never stored).
   */
  private billLotsByKey(bill: PurchaseBillRecord): Map<string, DiscountedLot[]> {
    const lines = bill.lines.map((line) => ({
      quantity: line.quantity, unitPricePaise: line.unitPricePaise,
      stock: line.itemId !== undefined && this.isTrackedItem(line.itemId),
    }));
    const spread = spreadBillDiscount(lines, this.billSpreadDiscountPaise(bill));
    const byKey = new Map<string, DiscountedLot[]>();
    bill.lines.forEach((line, index) => {
      if (line.itemId === undefined || !lines[index]?.stock) return;
      const key = `${line.itemId}|${line.unitPricePaise}`;
      byKey.set(key, [...(byKey.get(key) ?? []), ...(spread.lots[index] as readonly DiscountedLot[])]);
    });
    return byKey;
  }

  /**
   * S17-7. For each STOCK line of a return, the lots (quantity at cost) its units come out of: the
   * next unreturned units of that (item, price) run, in bill order. `priorOnly` = this return is
   * being UNDONE, so only returns made before it count as already gone.
   */
  private planReturnLots(ret: PurchaseReturnRecord, bill: PurchaseBillRecord, priorOnly: boolean): Array<{ line: PurchaseReturnLine; chunks: DiscountedLot[] }> {
    const lotsByKey = this.billLotsByKey(bill);
    const rows = this.db.prepare(
      `SELECT prl.item_id, prl.unit_price_paise, SUM(prl.quantity) AS quantity
         FROM purchase_return_lines prl JOIN purchase_returns pr ON pr.id = prl.purchase_return_id
        WHERE pr.bill_id = ? AND pr.status = 'FINALIZED' AND pr.before_opening = 0 AND pr.id <> ?
              ${priorOnly ? "AND pr.rowid < (SELECT rowid FROM purchase_returns WHERE id = ?)" : ""}
        GROUP BY prl.item_id, prl.unit_price_paise`,
    ).all(...(priorOnly ? [bill.id, ret.id, ret.id] : [bill.id, ret.id])) as Array<{ item_id: string | null; unit_price_paise: number; quantity: number }>;
    const taken = new Map<string, number>();
    for (const row of rows) if (row.item_id !== null) taken.set(`${row.item_id}|${row.unit_price_paise}`, row.quantity);
    const plan: Array<{ line: PurchaseReturnLine; chunks: DiscountedLot[] }> = [];
    for (const line of ret.lines) {
      if (line.itemId === undefined || !this.isTrackedItem(line.itemId)) continue;
      const key = `${line.itemId}|${line.unitPricePaise}`;
      let skip = taken.get(key) ?? 0;
      let need = line.quantity;
      taken.set(key, skip + need);
      const chunks: DiscountedLot[] = [];
      for (const lot of lotsByKey.get(key) ?? []) {
        if (need === 0) break;
        const skipped = Math.min(skip, lot.quantity);
        skip -= skipped;
        const take = Math.min(lot.quantity - skipped, need);
        if (take > 0) { chunks.push({ quantity: take, unitCostPaise: lot.unitCostPaise }); need -= take; }
      }
      if (need > 0) {
        throw new RepositoryValidationError(`Bill ${bill.number} has no more units of ${this.itemLabel(line.itemId)} at ${formatRupees(line.unitPricePaise)} to return.`);
      }
      plan.push({ line, chunks });
    }
    return plan;
  }

  /**
   * The input-GST lines this return should carry - the single place that is decided, so
   * validation and posting can never disagree.
   *
   * Each account is capped by what the bill still HOLDS as input credit, which stops the
   * per-return rounding leaving one GST account with a credit balance it never had.
   */
  private purchaseReturnTaxLines(
    bill: PurchaseBillRecord,
    lines: readonly PurchaseReturnLine[],
    lineNetPaise: readonly number[],
    unspreadDiscountPaise: number,
    completesBill: boolean,
  ): JournalEntry["lines"] {
    const netValuePaise = lineNetPaise.reduce((total, value) => total + value, 0) - unspreadDiscountPaise;
    if (bill.taxType === "NONE" || netValuePaise <= 0) return [];
    // Each line is taxed on its NET value (RA-4: a stock line at its discounted lot cost, any other
    // line at its price - the discount never touched it), less its pro rata share of any discount that
    // could not be spread into stock (I-Q4). One rounding per rate group (I-Q3). A single-rate return
    // is round(net x rate) exactly as before.
    const shares = spreadHeaderAdjustment([...lineNetPaise], -unspreadDiscountPaise);
    const byRate = new Map<number, number>();
    lines.forEach((line, index) => {
      const rate = effectiveLineRate(bill.taxType, bill.taxRateBasisPoints, line.taxRateBasisPoints);
      byRate.set(rate, (byRate.get(rate) ?? 0) + (lineNetPaise[index] as number) + (shares[index] as number));
    });
    const accounts: Array<{ account: string; want: (tax: number) => number }> = bill.taxType === "IGST"
      ? [{ account: "INPUT_IGST", want: (tax) => tax }]
      : [{ account: "INPUT_CGST", want: (tax) => Math.floor(tax / 2) }, { account: "INPUT_SGST", want: (tax) => tax - Math.floor(tax / 2) }];
    const out: Array<{ account: string; debitPaise: number; creditPaise: number }> = [];
    for (const { account, want } of accounts) {
      const room = this.inputTaxHeadroomByRate(bill, account);
      // RA-2: the return that completes the bill takes ALL the credit the bill still holds, at every
      // rate it holds some (as creditNotePostings does), so no paisa is left stranded over several returns.
      const rates = new Set<number>([...byRate.keys(), ...(completesBill ? room.keys() : [])]);
      for (const rate of [...rates].sort((x, y) => x - y)) {
        const available = Math.max(0, room.get(rate) ?? 0);
        const wanted = want(Math.round((byRate.get(rate) ?? 0) * rate / 10000));
        const amount = completesBill ? available : Math.min(wanted, available);
        if (amount > 0) out.push(withRateTag({ account, debitPaise: 0, creditPaise: amount }, rate)); // the door rejects a zero-amount line
      }
    }
    return out;
  }

  /**
   * DEF-7: the supplier credit this bill's returns have left standing and not yet refunded - the
   * SUPPLIER_CREDITS debits less credits over its return entries (cancelled ones net out with their
   * reversals) less the live supplier refunds against those returns. Never below zero.
   */
  private billLiveSupplierCreditPaise(billId: string): number {
    const posted = this.db.prepare(
      `SELECT COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS credit
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.source_id = ? AND je.id LIKE 'je-purchase-return-%' AND jl.account = 'SUPPLIER_CREDITS'`,
    ).get(billId) as { credit: number };
    const refunded = this.db.prepare(
      `SELECT COALESCE(SUM(amount_paise), 0) AS total FROM supplier_refunds
        WHERE cancelled_on IS NULL AND purchase_return_id IN (SELECT id FROM purchase_returns WHERE bill_id = ?)`,
    ).get(billId) as { total: number };
    return Math.max(0, posted.credit - refunded.total);
  }

  /**
   * The round-off this bill still has standing on the books: ROUND_OFF debits less credits over the
   * bill's own entry and all its return entries (cancelled ones net out with their reversals), so a
   * completing return carries exactly what is left - idempotent, and it re-carries after a cancel.
   * Mirrors creditNoteCarriedRoundOff.
   */
  private billStandingRoundOffPaise(billId: string): number {
    const row = this.db.prepare(
      `SELECT COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS standing
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.source_id = ? AND je.source_type = 'PURCHASE_BILL' AND jl.account = 'ROUND_OFF'`,
    ).get(billId) as { standing: number };
    return row.standing;
  }

  /** Input credit this bill is still carrying on one GST account, per rate (NULL tags count at the bill's rate). */
  private inputTaxHeadroomByRate(bill: PurchaseBillRecord, account: string): Map<number, number> {
    const rows = this.db.prepare(
      `SELECT COALESCE(jl.tax_rate_basis_points, ?) AS rate,
              COALESCE(SUM(jl.debit_paise), 0) - COALESCE(SUM(jl.credit_paise), 0) AS headroom
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.source_id = ? AND je.source_type = 'PURCHASE_BILL' AND jl.account = ?
        GROUP BY rate`,
    ).all(bill.taxRateBasisPoints, bill.id, account) as Array<{ rate: number; headroom: number }>;
    return new Map(rows.map((row) => [row.rate, Math.max(0, row.headroom)]));
  }

  /** Taxable value of this bill's FINALIZED returns, optionally ignoring one (the one being posted). */
  private returnedValuePaise(billId: string, excludeReturnId?: string): number {
    const row = this.db.prepare(
      `SELECT COALESCE(SUM(prl.quantity * prl.unit_price_paise), 0) AS total
         FROM purchase_return_lines prl JOIN purchase_returns pr ON pr.id = prl.purchase_return_id
        WHERE pr.bill_id = ? AND pr.status = 'FINALIZED' AND pr.before_opening = 0
              ${excludeReturnId === undefined ? "" : "AND pr.id <> ?"}`,
    ).get(...(excludeReturnId === undefined ? [billId] : [billId, excludeReturnId])) as { total: number };
    return row.total;
  }

  /**
   * A return may not send back more than the bill bought, nor more than the bill was worth, and
   * its prices must be the ones the bill charged - that last rule is what keeps INVENTORY and the
   * stock layers equal, because the layer holds the bill's price and nothing else.
   */
  private validatePurchaseReturnLines(
    bill: PurchaseBillRecord,
    lines: readonly PurchaseReturnLine[],
    excludeReturnId?: string,
  ): void {
    // D8: a bill may carry one item on two lines at different prices. Each (item, price) is its
    // own lot (removeReturnedStock takes goods from the lot at that cost), so key by both.
    const lotKey = (itemId: string, unitPricePaise: number): string => `${itemId}|${unitPricePaise}`;
    const billed = new Map<string, number>();
    const billedPrices = new Map<string, number[]>();
    for (const line of bill.lines) {
      if (line.itemId === undefined) continue;
      const key = lotKey(line.itemId, line.unitPricePaise);
      billed.set(key, (billed.get(key) ?? 0) + line.quantity);
      const prices = billedPrices.get(line.itemId) ?? [];
      if (!prices.includes(line.unitPricePaise)) prices.push(line.unitPricePaise);
      billedPrices.set(line.itemId, prices);
    }
    const returnedRows = this.db.prepare(
      `SELECT prl.item_id, prl.unit_price_paise, SUM(prl.quantity) AS quantity
         FROM purchase_return_lines prl JOIN purchase_returns pr ON pr.id = prl.purchase_return_id
        WHERE pr.bill_id = ? AND pr.status = 'FINALIZED' AND pr.before_opening = 0
              ${excludeReturnId === undefined ? "" : "AND pr.id <> ?"}
        GROUP BY prl.item_id, prl.unit_price_paise`,
    ).all(...(excludeReturnId === undefined ? [bill.id] : [bill.id, excludeReturnId])) as Array<{ item_id: string | null; unit_price_paise: number; quantity: number }>;
    const alreadyReturned = new Map(
      returnedRows.filter((row) => row.item_id !== null).map((row) => [lotKey(row.item_id as string, row.unit_price_paise), row.quantity] as const),
    );
    // RA-3: a line with no item can only return a no-item BILL line, matched on its description
    // (trimmed, any case), and only up to the VALUE that description was billed less earlier returns of
    // it. Value rather than price x quantity: a supplier's part-credit on a service ("Rs 40 of the Rs 100")
    // is a legitimate return of that line, and a made-up line still cannot get through.
    const textKey = (description: string): string => description.trim().toLowerCase();
    const billedPlain = new Map<string, number>();
    for (const line of bill.lines) {
      if (line.itemId !== undefined) continue;
      const key = textKey(line.description);
      billedPlain.set(key, (billedPlain.get(key) ?? 0) + line.quantity * line.unitPricePaise);
    }
    const returnedPlain = new Map<string, number>();
    const plainRows = this.db.prepare(
      `SELECT prl.description, prl.unit_price_paise, prl.quantity
         FROM purchase_return_lines prl JOIN purchase_returns pr ON pr.id = prl.purchase_return_id
        WHERE pr.bill_id = ? AND pr.status = 'FINALIZED' AND pr.before_opening = 0 AND prl.item_id IS NULL
              ${excludeReturnId === undefined ? "" : "AND pr.id <> ?"}`,
    ).all(...(excludeReturnId === undefined ? [bill.id] : [bill.id, excludeReturnId])) as Array<{ description: string; unit_price_paise: number; quantity: number }>;
    for (const row of plainRows) {
      const key = textKey(row.description);
      returnedPlain.set(key, (returnedPlain.get(key) ?? 0) + row.quantity * row.unit_price_paise);
    }
    const plainTakenNow = new Map<string, number>();
    for (const line of lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0
        || !Number.isInteger(line.unitPricePaise) || line.unitPricePaise < 0) {
        throw new RepositoryValidationError("Purchase return quantities and prices must be valid whole paise values.");
      }
      if (line.itemId === undefined) {
        const key = textKey(line.description);
        const onBill = billedPlain.get(key);
        if (onBill === undefined) {
          throw new RepositoryValidationError(
            `"${line.description.trim()}" is not a line on bill ${bill.number} (a line without an item must match a bill line without an item by description), so it cannot be returned against it.`,
          );
        }
        const takenNow = (plainTakenNow.get(key) ?? 0) + line.quantity * line.unitPricePaise;
        plainTakenNow.set(key, takenNow);
        const left = onBill - (returnedPlain.get(key) ?? 0);
        if (takenNow > left) {
          throw new RepositoryValidationError(
            `Purchase return value exceeds what bill ${bill.number} charged for "${line.description.trim()}" (${formatRupees(left)} left).`,
          );
        }
        continue;
      }
      const prices = billedPrices.get(line.itemId);
      if (prices === undefined) {
        throw new RepositoryValidationError(`${this.itemLabel(line.itemId)} is not on bill ${bill.number}, so it cannot be returned against it.`);
      }
      const key = lotKey(line.itemId, line.unitPricePaise);
      const onBill = billed.get(key);
      if (onBill === undefined) {
        throw new RepositoryValidationError(
          `A return must use the price the bill charged for ${this.itemLabel(line.itemId)} (${prices.map((price) => formatRupees(price)).join(" or ")}), not ${formatRupees(line.unitPricePaise)}.`,
        );
      }
      const available = onBill - (alreadyReturned.get(key) ?? 0);
      if (line.quantity > available) {
        throw new RepositoryValidationError(
          `Purchase return quantity exceeds what bill ${bill.number} bought of ${this.itemLabel(line.itemId)} (${available} left).`,
        );
      }
    }
    const value = lines.reduce((total, line) => total + line.quantity * line.unitPricePaise, 0);
    const alreadyValue = this.returnedValuePaise(bill.id, excludeReturnId);
    if (value + alreadyValue > bill.subtotalPaise) {
      throw new RepositoryValidationError(
        `Purchase returns cannot exceed what the bill charged before tax and discount (${formatRupees(bill.subtotalPaise)}); this return would take the total returned to ${formatRupees(value + alreadyValue)}.`,
      );
    }
  }

  /**
   * Send the goods back, and report what they cost.
   *
   * Written as PURCHASE_REVERSAL against the BILL's own lot, which getStockLayers already
   * understands: it removes that lot at that cost rather than the oldest layer, which is the only
   * correct thing to do when goods go back to the supplier they came from.
   *
   * Guarded against returning stock that has since been SOLD, the same guard cancelPurchaseBill
   * uses - otherwise the layers would go negative and the INVENTORY credit would be fiction.
   */
  private planReturnedStock(ret: PurchaseReturnRecord, bill: PurchaseBillRecord): { inventoryPaise: number; grossPaise: number; lineNetPaise: number[]; movements: Array<{ itemId: string; quantity: number; unitCostPaise: number }>; planned: boolean } {
    const movements: Array<{ itemId: string; quantity: number; unitCostPaise: number }> = [];
    let totalCost = 0;
    let grossPaise = 0;
    const plan = this.planReturnLots(ret, bill, false);
    // Guard first, per (item, cost): the bill's own lot at that cost must still hold the units.
    const needed = new Map<string, { itemId: string; unitCostPaise: number; quantity: number }>();
    for (const { line, chunks } of plan) {
      for (const chunk of chunks) {
        const key = `${line.itemId as string}|${chunk.unitCostPaise}`;
        const entry = needed.get(key) ?? { itemId: line.itemId as string, unitCostPaise: chunk.unitCostPaise, quantity: 0 };
        entry.quantity += chunk.quantity;
        needed.set(key, entry);
      }
    }
    for (const need of needed.values()) {
      const remainingOfLot = this.getStockLayers(need.itemId)
        .filter((layer) => layer.sourceId === bill.id && layer.unitCostPaise === need.unitCostPaise)
        .reduce((total, layer) => total + layer.quantity, 0);
      if (remainingOfLot < need.quantity) {
        throw new RepositoryValidationError(
          `Only ${remainingOfLot} of ${this.itemLabel(need.itemId)} from bill ${bill.number} is still in stock; the rest has been sold, so it cannot be returned to the supplier.`,
        );
      }
    }
    // RA-4: what each return line is worth NET of the discount spread into its lot (stock lines at
    // lot cost, every other line at its price), so the GST reversed follows the GST charged.
    const lineNetPaise = ret.lines.map((line) => line.quantity * line.unitPricePaise);
    for (const { line, chunks } of plan) {
      grossPaise += line.quantity * line.unitPricePaise;
      lineNetPaise[ret.lines.indexOf(line)] = chunks.reduce((sum, chunk) => sum + chunk.quantity * chunk.unitCostPaise, 0);
      for (const chunk of chunks) {
        movements.push({ itemId: line.itemId as string, quantity: chunk.quantity, unitCostPaise: chunk.unitCostPaise });
        totalCost += chunk.quantity * chunk.unitCostPaise;
      }
    }
    return { inventoryPaise: totalCost, grossPaise, lineNetPaise, movements, planned: plan.length > 0 };
  }

  private removeReturnedStock(ret: PurchaseReturnRecord, bill: PurchaseBillRecord): { inventoryPaise: number; grossPaise: number; lineNetPaise: number[] } {
    const { movements, planned, ...removed } = this.planReturnedStock(ret, bill);
    for (const movement of movements) {
      this.insertStockMovement({
        itemId: movement.itemId,
        // The BILL's id, not the return's. getStockLayers finds the lot to take the goods out of
        // by matching source_id AND unit cost against the layer, and the layer carries the bill.
        // Stamping the return's id here matches nothing, and the movement silently removes no
        // stock while the ledger credits INVENTORY anyway - which is how this was first written,
        // and what the stock-equals-ledger assertions caught.
        sourceId: bill.id,
        movementType: "PURCHASE_REVERSAL",
        quantityDelta: -movement.quantity,
        // The lot's OWN (discounted) cost, so what leaves the layers is what INVENTORY is credited.
        unitCostPaise: movement.unitCostPaise,
        ...projectDim(bill.projectId),
      });
    }
    if (planned) {
      this.insertAuditEvent({ action: "stock.purchase_returned", entityId: ret.id, occurredAt: new Date().toISOString() });
    }
    return removed;
  }

  /**
   * Fetch a posted entry by its EXACT id. getSourceJournalEntry looks up by source id, which
   * cannot tell two returns on the same bill apart.
   */
  private getJournalEntryById(entryId: string): JournalEntry {
    const row = this.db
      .prepare("SELECT id, source_id, description, is_reversal, source_type FROM journal_entries WHERE id = ?")
      .get(entryId) as { id: string; source_id: string; description: string; is_reversal: number; source_type: JournalSourceType } | undefined;
    if (row === undefined) throw new RepositoryValidationError(`Journal entry ${entryId} was not found.`);
    const lines = this.db
      .prepare("SELECT account, debit_paise, credit_paise, tax_rate_basis_points FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
      .all(entryId) as Array<{ account: string; debit_paise: number; credit_paise: number; tax_rate_basis_points: number | null }>;
    return {
      id: row.id, sourceId: row.source_id, sourceType: row.source_type, description: row.description,
      isReversal: row.is_reversal === 1,
      lines: lines.map((line) => withRateTag({ account: line.account, debitPaise: line.debit_paise, creditPaise: line.credit_paise }, line.tax_rate_basis_points)),
    };
  }

  private getSourceJournalEntry(sourceId: string, sourceType: JournalSourceType): JournalEntry {
    const entry = this.findSourceJournalEntry(sourceId, sourceType);
    if (entry === undefined) throw new RepositoryValidationError(`Original journal entry for ${sourceId} was not found.`);
    return entry;
  }

  /** Like getSourceJournalEntry, but returns undefined when nothing was posted. */
  private findSourceJournalEntry(sourceId: string, sourceType: JournalSourceType): JournalEntry | undefined {
    const row = this.db
      .prepare(
        "SELECT id, source_id, description, is_reversal FROM journal_entries WHERE source_id = ? AND source_type = ? AND is_reversal = 0",
      )
      .get(sourceId, sourceType) as JournalEntryRow | undefined;
    return row === undefined ? undefined : { ...this.getJournalEntry(row), sourceType };
  }

  // ---- expenses

  public createExpense(input: ExpenseInput & MoneyFieldsInput): ExpenseRecord & MoneyFields {
    const id = input.id ?? randomUUID();
    const taxType = input.taxType ?? "NONE";
    const rate = input.taxRateBasisPoints ?? 0;
    this.db.transaction(() => {
      const business = this.requireBusinessCompany(input.businessId);
      this.assertDocumentMastersActive({ supplierId: input.supplierId ?? null, projectId: input.projectId }, "record an expense that names it");
      if (input.number.trim() === "") throw new RepositoryValidationError("Expense number cannot be empty.");
      if (input.description.trim() === "") throw new RepositoryValidationError("Expense description cannot be empty.");
      this.assertIsoDate("Expense date", input.expenseDate);
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("Expense amount must be a positive whole number of paise.");
      }
      this.assertDocumentProject(input.projectId, business.companyId, "Expense");
      this.guard(() => validatePurchaseTax(taxType, rate));
      const roundOffPaise = input.roundOffPaise ?? 0;
      this.guard(() => assertTypedRoundOff(roundOffPaise));
      // RA-7: same plain refusal as a bill - amount + GST + round-off must be above zero.
      const previewTaxPaise = taxType === "NONE" ? 0 : Math.round(input.amountPaise * rate / 10000);
      if (input.amountPaise + previewTaxPaise + roundOffPaise <= 0) {
        throw new RepositoryValidationError("This expense would have nothing payable after the round-off. Check the amounts.");
      }
      if (input.supplierId !== undefined) {
        if (this.requireSupplier(input.supplierId).companyId !== business.companyId) {
          throw new RepositoryValidationError("The supplier must belong to the same company as the business.");
        }
      } else if (input.paymentAccount === "PAYABLES") {
        throw new RepositoryValidationError("An expense payable later must name a supplier.");
      }
      if (input.categoryId !== undefined) {
        const category = this.db.prepare("SELECT company_id FROM expense_categories WHERE id = ?").get(input.categoryId) as
          { company_id: string } | undefined;
        if (category === undefined) throw new RepositoryValidationError(`Expense category ${input.categoryId} was not found.`);
        if (category.company_id !== business.companyId) {
          throw new RepositoryValidationError("The expense category must belong to the same company as the business.");
        }
      }
      const money = this.resolveDocumentMoney(input.businessId, input.paymentAccount, input);
      this.db
        .prepare(
          `INSERT INTO expenses (id, business_id, supplier_id, category_id, number, expense_date, description, amount_paise,
             tax_type, tax_rate_basis_points, payment_account, status, created_at, project_id,
             money_account, payment_mode, payment_reference, round_off_paise)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          id, input.businessId, input.supplierId ?? null, input.categoryId ?? null, input.number, input.expenseDate,
          input.description, input.amountPaise, taxType, rate, input.paymentAccount, new Date().toISOString(),
          input.projectId ?? null, money.moneyAccount, money.paymentMode, money.paymentReference, roundOffPaise,
        );
      this.insertAuditEvent({ action: "expense.created", entityId: id, occurredAt: new Date().toISOString() });
    })();
    return this.getExpense(id);
  }

  /** GST on an expense: one rate over the whole amount (getExpense and the expense preview both use this). */
  private expenseTaxPaise(amountPaise: number, taxType: InvoiceTaxType, rateBasisPoints: number): number {
    return taxType === "NONE" ? 0 : Math.round(amountPaise * rateBasisPoints / 10000);
  }

  /**
   * Slice 6.0 (read-only). What an expense WOULD total if saved: createExpense's money checks and
   * getExpense's arithmetic. Nothing is written. Masters and dates are not checked here.
   */
  public previewExpenseAmounts(input: { readonly amountPaise: number; readonly taxType?: InvoiceTaxType | undefined; readonly taxRateBasisPoints?: number | undefined; readonly roundOffPaise?: number | undefined }): { amountPaise: number; taxType: InvoiceTaxType; taxRateBasisPoints: number; taxPaise: number; roundOffPaise: number } {
    const taxType = input.taxType ?? "NONE";
    const rate = input.taxRateBasisPoints ?? 0;
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new RepositoryValidationError("Expense amount must be a positive whole number of paise.");
    }
    this.guard(() => validatePurchaseTax(taxType, rate));
    const roundOffPaise = input.roundOffPaise ?? 0;
    this.guard(() => assertTypedRoundOff(roundOffPaise));
    const taxPaise = this.expenseTaxPaise(input.amountPaise, taxType, rate);
    if (input.amountPaise + taxPaise + roundOffPaise <= 0) {
      throw new RepositoryValidationError("This expense would have nothing payable after the round-off. Check the amounts.");
    }
    return { amountPaise: input.amountPaise, taxType, taxRateBasisPoints: rate, taxPaise, roundOffPaise };
  }

  public getExpense(expenseId: string): ExpenseRecord & MoneyFields {
    const row = this.db.prepare("SELECT * FROM expenses WHERE id = ?").get(expenseId) as {
      id: string; business_id: string; supplier_id: string | null; category_id: string | null; number: string;
      expense_date: string; description: string; amount_paise: number; tax_type: InvoiceTaxType;
      tax_rate_basis_points: number; payment_account: PurchasePaymentAccount; status: PurchaseDocumentStatus;
      project_id: string | null; money_account: string; payment_mode: string | null; payment_reference: string | null;
      before_opening: number; round_off_paise: number; cancellation_reason: string | null;
    } | undefined;
    if (row === undefined) throw new RepositoryValidationError(`Expense ${expenseId} was not found.`);
    const taxPaise = this.expenseTaxPaise(row.amount_paise, row.tax_type, row.tax_rate_basis_points);
    const paid = this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS paid FROM supplier_payments WHERE expense_id = ? AND cancelled_at IS NULL")
      .get(expenseId) as { paid: number };
    paid.paid += this.liveSettlementDiscountPaise("expense_id", expenseId);
    return {
      id: row.id, businessId: row.business_id, supplierId: row.supplier_id, categoryId: row.category_id,
      number: row.number, expenseDate: row.expense_date, description: row.description, amountPaise: row.amount_paise,
      taxType: row.tax_type, taxRateBasisPoints: row.tax_rate_basis_points, paymentAccount: row.payment_account,
      status: row.status, taxPaise, roundOffPaise: row.round_off_paise,
      totalPaise: row.amount_paise + taxPaise + row.round_off_paise, paidPaise: paid.paid,
      ...(row.project_id === null ? {} : { projectId: row.project_id }),
      moneyAccount: row.money_account, paymentMode: row.payment_mode, paymentReference: row.payment_reference,
      beforeOpening: row.before_opening === 1, cancellationReason: row.cancellation_reason,
    };
  }

  public listExpenses(filter: { businessId?: string; supplierId?: string; projectId?: string; status?: PurchaseDocumentStatus } = {}): ReadonlyArray<ExpenseRecord & MoneyFields> {
    const conditions: string[] = [];
    const params: string[] = [];
    if (filter.businessId !== undefined) { conditions.push("business_id = ?"); params.push(filter.businessId); }
    if (filter.supplierId !== undefined) { conditions.push("supplier_id = ?"); params.push(filter.supplierId); }
    if (filter.projectId !== undefined) { conditions.push("project_id = ?"); params.push(filter.projectId); }
    if (filter.status !== undefined) { conditions.push("status = ?"); params.push(filter.status); }
    const ids = this.db
      .prepare(`SELECT id FROM expenses ${conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`} ORDER BY created_at, rowid`)
      .all(...params) as Array<{ id: string }>;
    return ids.map((row) => this.getExpense(row.id));
  }

  public finalizeExpense(expenseId: string, options: { readonly confirmBeforeOpening?: boolean; readonly confirmBackdatedMonth?: boolean } = {}): JournalEntry {
    return this.db.transaction(() => {
      const expense = this.getExpense(expenseId);
      if (expense.status !== "DRAFT") throw new RepositoryValidationError("Only draft expenses can be finalized.");
      this.assertDocumentMastersActive(expense, "finalize this expense");
      // S21-3: dated on or before the opening date it still posts, once the user confirms the double count.
      this.assertOverlapConfirmed(expense.businessId, expense.expenseDate, options.confirmBeforeOpening);
      this.assertPostable(expense.businessId, expense.expenseDate, options.confirmBackdatedMonth, "expense", "finalize");
      const result = this.guard(() => purchaseEntry({
        entryId: `je-expense-${expense.id}`,
        sourceId: expense.id,
        sourceType: "EXPENSE",
        description: `Expense ${expense.number}`,
        inventoryPaise: 0,
        expensePaise: expense.amountPaise,
        taxType: expense.taxType,
        taxRateBasisPoints: expense.taxRateBasisPoints,
        roundOffPaise: expense.roundOffPaise,
        paymentAccount: expense.paymentAccount,
      }));
      const expenseEntry = this.pointSettlementAtMoneyAccount(result.entry, expense.paymentAccount, expense.moneyAccount, expense.businessId);
      this.insertJournalEntry(expenseEntry, { businessId: expense.businessId, entryDate: expense.expenseDate, ...projectDim(expense.projectId) });
      this.db.prepare("UPDATE expenses SET status = 'FINALIZED' WHERE id = ?").run(expense.id);
      this.insertAuditEvent({ action: "expense.finalized", entityId: expense.id, occurredAt: new Date().toISOString() });
      return expenseEntry;
    })();
  }

  public cancelExpense(expenseId: string, reason?: string): JournalEntry {
    const why = reason?.trim() === "" ? undefined : reason?.trim();
    return this.db.transaction(() => {
      const expense = this.getExpense(expenseId);
      if (expense.status !== "FINALIZED") throw new RepositoryValidationError("Only finalized expenses can be cancelled.");
      this.assertDocumentMastersActive(expense, "cancel this expense");
      if (expense.paidPaise > 0) {
        throw new RepositoryValidationError("An expense with recorded supplier payments cannot be cancelled.");
      }
      const original = this.getSourceJournalEntry(expense.id, "EXPENSE");
      const reversal = this.guard(() => reverseEntry(original, `je-expense-${expense.id}-reversal`, `Cancellation of expense ${expense.number}`));
      this.insertJournalEntry(reversal, { businessId: expense.businessId, entryDate: this.today(), ...projectDim(expense.projectId) });
      this.db.prepare("UPDATE expenses SET status = 'CANCELLED', cancellation_reason = ? WHERE id = ?").run(why ?? null, expense.id);
      this.insertAuditEvent({ action: "expense.cancelled", entityId: expense.id, occurredAt: new Date().toISOString(), ...(why === undefined ? {} : { reason: why }) });
      return reversal;
    })();
  }

  // ---- supplier payments

  /**
   * S17-7. The settlement discount (Cr PURCHASE_DISCOUNT on the payment's own entry) of every
   * LIVE (not cancelled) supplier payment against one document. The payments table has no column
   * for it, so it is read off the posted entry, which is the figure on the books.
   */
  private liveSettlementDiscountPaise(column: "bill_id" | "expense_id", documentId: string): number {
    const row = this.db.prepare(
      `SELECT COALESCE(SUM(jl.credit_paise), 0) AS total
         FROM supplier_payments sp
         JOIN journal_lines jl ON jl.journal_entry_id = 'je-supplier-payment-' || sp.id
        WHERE sp.${column} = ? AND sp.cancelled_at IS NULL AND jl.account = 'PURCHASE_DISCOUNT'`,
    ).get(documentId) as { total: number };
    return row.total;
  }

  private settlementDiscountOfPayment(paymentId: string): number {
    const row = this.db.prepare(
      "SELECT COALESCE(SUM(credit_paise), 0) AS total FROM journal_lines WHERE journal_entry_id = ? AND account = 'PURCHASE_DISCOUNT'",
    ).get(`je-supplier-payment-${paymentId}`) as { total: number };
    return row.total;
  }

  public recordSupplierPayment(input: SupplierPaymentInput & MoneyFieldsInput): SupplierPayment & MoneyFields {
    return this.db.transaction(() => {
      const paidAt = this.paymentInstant(input.paidOn);
      if ((input.billId === undefined) === (input.expenseId === undefined)) {
        throw new RepositoryValidationError("Provide exactly one of billId or expenseId.");
      }
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("Payment amount must be a positive whole number of paise.");
      }
      const doc = input.billId !== undefined
        ? (() => {
            const bill = this.getPurchaseBill(input.billId);
            return { beforeOpening: bill.beforeOpening, businessId: bill.businessId, projectId: bill.projectId, number: bill.number, supplierId: bill.supplierId as string | null, status: bill.status, paymentAccount: bill.paymentAccount, totalPaise: bill.totalPaise, paidPaise: bill.paidPaise, returnedPaise: this.billReturnedPaise(bill), subtotalPaise: bill.subtotalPaise, taxType: bill.taxType, taxRateBasisPoints: bill.taxRateBasisPoints };
          })()
        : (() => {
            const expense = this.getExpense(input.expenseId as string);
            return { beforeOpening: expense.beforeOpening, businessId: expense.businessId, projectId: expense.projectId, number: expense.number, supplierId: expense.supplierId, status: expense.status, paymentAccount: expense.paymentAccount, totalPaise: expense.totalPaise, paidPaise: expense.paidPaise, returnedPaise: 0, subtotalPaise: expense.amountPaise, taxType: expense.taxType, taxRateBasisPoints: expense.taxRateBasisPoints };
          })();
      if (doc.status !== "FINALIZED") throw new RepositoryValidationError("Only finalized documents can receive supplier payments.");
      if (doc.paymentAccount !== "PAYABLES") throw new RepositoryValidationError("Only documents payable later can receive supplier payments.");
      if (doc.supplierId === null) throw new RepositoryValidationError("The document has no supplier to pay.");
      this.assertMasterActive("supplier", doc.supplierId, "record a supplier payment");
      // D1: finalized purchase returns took part of the bill off what is owed (billReturnedPaise).
      // S17-7: the cap counts the discount too, as it settles the document just as the cash does.
      const supplierOutstandingPaise = doc.totalPaise - doc.returnedPaise - doc.paidPaise;
      const settlementDiscountPaise = this.resolveSettlementDiscount(
        input.settlementDiscountPaise, input.remainder, input.amountPaise, supplierOutstandingPaise,
      );
      if (input.amountPaise + settlementDiscountPaise > supplierOutstandingPaise) {
        throw new RepositoryValidationError("Payment cannot exceed the outstanding balance.");
      }
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(doc.businessId).companyId, input);
      const sourceId = (input.billId ?? input.expenseId) as string;
      // S21-3: dated on or before the opening date it still posts, once the user confirms the double count.
      this.assertOverlapConfirmed(doc.businessId, istDateOf(paidAt), input.confirmBeforeOpening);
      this.assertPostable(doc.businessId, istDateOf(paidAt), input.confirmBackdatedMonth, "payment", "record");
      const payment: SupplierPayment & MoneyFields = {
        id: randomUUID(),
        supplierId: doc.supplierId,
        billId: input.billId ?? null,
        expenseId: input.expenseId ?? null,
        amountPaise: input.amountPaise,
        settlementDiscountPaise,
        paymentAccount: "CASH",
        paidAt,
        cancelledAt: null,
        cancellationReason: null,
        beforeOpening: false,
        ...money,
      };
      this.db
        .prepare("INSERT INTO supplier_payments (id, supplier_id, bill_id, expense_id, amount_paise, payment_account, paid_at, money_account, payment_mode, payment_reference, before_opening) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run(payment.id, payment.supplierId, payment.billId, payment.expenseId, payment.amountPaise, payment.paymentAccount, payment.paidAt, money.moneyAccount, money.paymentMode, money.paymentReference, 0);
      // Payments only move PAYABLES -> CASH; a finalized document always has its accrual entry.
      this.getSourceJournalEntry(sourceId, input.billId !== undefined ? "PURCHASE_BILL" : "EXPENSE");
      const paymentEntry = this.guard(() => supplierPaymentEntry({
        entryId: `je-supplier-payment-${payment.id}`,
        sourceId,
        description: `Supplier payment for ${doc.number}${this.discountNote(settlementDiscountPaise)}`,
        amountPaise: payment.amountPaise,
        settlementDiscountPaise,
      }));
      // R12b. The engine credits CASH; point that one line at the account the money left from.
      this.insertJournalEntry(
        money.moneyAccount === DEFAULT_MONEY_ACCOUNT
          ? paymentEntry
          : { ...paymentEntry, lines: paymentEntry.lines.map((line) => (line.account === "CASH" ? { ...line, account: money.moneyAccount } : line)) },
        { businessId: doc.businessId, entryDate: istDateOf(payment.paidAt), ...projectDim(doc.projectId) },
      );
      this.insertAuditEvent({ action: "supplier.payment_made", entityId: sourceId, occurredAt: new Date().toISOString() });
      return payment;
    })();
  }

  public listSupplierPayments(filter: { billId?: string; expenseId?: string; supplierId?: string } = {}): ReadonlyArray<SupplierPayment & MoneyFields> {
    const conditions: string[] = [];
    const params: string[] = [];
    if (filter.billId !== undefined) { conditions.push("bill_id = ?"); params.push(filter.billId); }
    if (filter.expenseId !== undefined) { conditions.push("expense_id = ?"); params.push(filter.expenseId); }
    if (filter.supplierId !== undefined) { conditions.push("supplier_id = ?"); params.push(filter.supplierId); }
    const rows = this.db
      .prepare(
        `SELECT id, supplier_id, bill_id, expense_id, amount_paise, payment_account, paid_at, cancelled_at, cancellation_reason,
                money_account, payment_mode, payment_reference, before_opening FROM supplier_payments
         ${conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`} ORDER BY paid_at, rowid`,
      )
      .all(...params) as Array<{
      id: string; supplier_id: string; bill_id: string | null; expense_id: string | null; amount_paise: number;
      payment_account: "CASH"; paid_at: string; cancelled_at: string | null; cancellation_reason: string | null;
      money_account: string; payment_mode: string | null; payment_reference: string | null; before_opening: number;
    }>;
    return rows.map((row) => ({
      id: row.id, supplierId: row.supplier_id, billId: row.bill_id, expenseId: row.expense_id,
      amountPaise: row.amount_paise, settlementDiscountPaise: this.settlementDiscountOfPayment(row.id),
      paymentAccount: row.payment_account, paidAt: row.paid_at,
      cancelledAt: row.cancelled_at, cancellationReason: row.cancellation_reason,
      beforeOpening: row.before_opening === 1,
      moneyAccount: row.money_account, paymentMode: row.payment_mode, paymentReference: row.payment_reference,
    }));
  }

  // ---- purchasing reports

  /** R7b: took no filters and aged against the wall clock, exactly as getReceivables did. */
  public getPayables(filter: { businessId?: string; supplierId?: string; asAtDate?: string } = {}): readonly PayableRow[] {
    // The supplier mirror of getReceivables: reshapes the shared open-items rows.
    const asAtDate = this.asAtOrToday(filter.asAtDate);
    const now = Date.parse(`${asAtDate}T00:00:00.000Z`);
    return this.openSupplierItemRows({
      ...(filter.businessId === undefined ? {} : { businessId: filter.businessId }),
      ...(filter.supplierId === undefined ? {} : { supplierId: filter.supplierId }),
      // Same rule as the ageing report, for the same reason.
    }).filter((item) => filter.asAtDate === undefined || item.date.slice(0, 10) <= asAtDate).map((item) => ({
      documentType: item.kind,
      documentId: item.documentId,
      documentNumber: item.number,
      supplierId: item.supplierId,
      documentDate: item.date,
      totalPaise: item.totalPaise,
      paidPaise: item.settledPaise,
      outstandingPaise: item.outstandingPaise,
      ageDays: Math.max(0, Math.floor((now - Date.parse(`${item.date}T00:00:00.000Z`)) / 86400000)),
    }));
  }

  /** Phase 9 Q3. The supplier mirror of getCustomerBalanceDetail; its total is getPayables less unused supplier credits. */
  public getSupplierBalanceDetail(filter: SupplierBalanceFilter = {}): SupplierBalanceDetail {
    const items = this.openSupplierItemRows({
      ...(filter.businessId === undefined ? {} : { businessId: filter.businessId }),
      ...(filter.supplierId === undefined ? {} : { supplierId: filter.supplierId }),
    });
    return buildSupplierBalanceDetail(this.db, items, filter);
  }

  public getSupplierStatement(supplierId: string): SupplierStatement {
    const supplier = this.requireSupplier(supplierId);
    const items: Array<Omit<SupplierStatementRow, "balancePaise"> & { order: number }> = [];
    // F: history (dated on or before the opening date) is kept but never on the statement: the
    // opening balance is the books' only figure for that period.
    for (const bill of this.listPurchaseBills({ supplierId, status: "FINALIZED" })) {
      if (bill.paymentAccount !== "PAYABLES" || bill.beforeOpening) continue;
      items.push({ date: bill.billDate, type: "BILL", documentId: bill.id, reference: bill.number, amountPaise: bill.totalPaise, order: 0 });
    }
    for (const expense of this.listExpenses({ supplierId, status: "FINALIZED" })) {
      if (expense.paymentAccount !== "PAYABLES" || expense.beforeOpening) continue;
      items.push({ date: expense.expenseDate, type: "EXPENSE", documentId: expense.id, reference: expense.number, amountPaise: expense.totalPaise, order: 0 });
    }
    for (const payment of this.listSupplierPayments({ supplierId })) {
      // R8: a CANCELLED payment never settled anything. listSupplierPayments returns it (the row
      // is kept, never deleted), so the statement has to skip it here -- otherwise it would go
      // on reducing the closing balance and the statement would disagree with getPayables.
      if (payment.cancelledAt !== null || payment.beforeOpening === true) continue;
      const documentId = (payment.billId ?? payment.expenseId) as string;
      const reference = payment.billId !== null ? this.getPurchaseBill(payment.billId).number : this.getExpense(documentId).number;
      items.push({ date: payment.paidAt, type: "PAYMENT", documentId, reference, amountPaise: -(payment.amountPaise + (payment.settlementDiscountPaise ?? 0)), order: 1 });
    }
    // Option (a), S26-1: one RETURN row per return on this supplier's PAYABLES bills, for the FULL debit note
    // (the PAYABLES debit plus the SUPPLIER_CREDITS debit). A CANCELLED return keeps its row and adds a
    // RETURN_CANCELLED row (+) dated at its reversal entry, so the two net to nil.
    // A3 slice 2: the same rows for returns on paid-at-once (CASH) bills. The bill has no row, but its return sits in
    // Supplier Credits until refunded, so the return and refund rows are on the statement (documentId = the bill).
    // On a CASH bill only the SUPPLIER_CREDITS debit counts; the credit-bill form also counts PAYABLES.
    for (const onCredit of [true, false]) {
      const billCond = onCredit ? "b.payment_account = 'PAYABLES'" : "b.payment_account <> 'PAYABLES'";
      const accounts = onCredit ? "'PAYABLES', 'SUPPLIER_CREDITS'" : "'SUPPLIER_CREDITS'";
      const returnRows = this.db.prepare(
        `SELECT pr.id AS id, pr.number AS number, pr.return_date AS return_date, b.id AS bill_id, pr.status AS status,
                COALESCE((SELECT SUM(jl.debit_paise) - SUM(jl.credit_paise) FROM journal_lines jl
                           WHERE jl.journal_entry_id = 'je-purchase-return-' || pr.id AND jl.account IN (${accounts})), 0) AS note_paise,
                (SELECT entry_date FROM journal_entries WHERE id = 'je-purchase-return-' || pr.id || '-reversal') AS reversal_date
           FROM purchase_returns pr JOIN purchase_bills b ON b.id = pr.bill_id
          WHERE b.supplier_id = ? AND pr.status IN ('FINALIZED', 'CANCELLED') AND pr.before_opening = 0 AND ${billCond}
          ORDER BY pr.return_date, pr.rowid`,
      ).all(supplierId) as Array<{ id: string; number: string; return_date: string; bill_id: string; status: string; note_paise: number; reversal_date: string | null }>;
      for (const r of returnRows) {
        if (r.note_paise === 0) continue;
        items.push({ date: r.return_date, type: "RETURN", documentId: r.bill_id, reference: r.number, amountPaise: -r.note_paise, order: 1 });
        if (r.status === "CANCELLED" && r.reversal_date !== null) {
          items.push({ date: r.reversal_date, type: "RETURN_CANCELLED", documentId: r.bill_id, reference: r.number, amountPaise: r.note_paise, order: 1 });
        }
      }
      // Option (a): the money the supplier handed back for a return. Live refunds only (a cancelled one has no row, S13-1).
      const refundRows = this.db.prepare(
        `SELECT sr.amount_paise AS amount_paise, sr.refunded_on AS refunded_on, pr.number AS number, b.id AS bill_id
           FROM supplier_refunds sr
           JOIN purchase_returns pr ON pr.id = sr.purchase_return_id
           JOIN purchase_bills b ON b.id = pr.bill_id
          WHERE b.supplier_id = ? AND pr.before_opening = 0 AND ${billCond} AND sr.cancelled_on IS NULL
          ORDER BY sr.refunded_on, sr.rowid`,
      ).all(supplierId) as Array<{ amount_paise: number; refunded_on: string; number: string; bill_id: string }>;
      for (const f of refundRows) {
        items.push({ date: f.refunded_on, type: "SUPPLIER_REFUND", documentId: f.bill_id, reference: f.number, amountPaise: f.amount_paise, order: 1 });
      }
    }
    // D3: opening supplier balances (live ones only) and the settlements paid against them.
    const openings = this.db.prepare(
      "SELECT id, as_at, amount_paise FROM opening_supplier_balances WHERE supplier_id = ? AND reversed_at IS NULL ORDER BY created_at, rowid",
    ).all(supplierId) as Array<{ id: string; as_at: string; amount_paise: number }>;
    for (const o of openings) {
      items.push({ date: o.as_at, type: "OPENING", documentId: o.id, reference: "Opening balance", amountPaise: o.amount_paise, order: -1 });
      const settlements = this.db.prepare(
        "SELECT id, paid_on, amount_paise FROM opening_balance_settlements WHERE opening_supplier_balance_id = ? ORDER BY paid_on, rowid",
      ).all(o.id) as Array<{ id: string; paid_on: string; amount_paise: number }>;
      for (const s of settlements) {
        items.push({ date: s.paid_on, type: "SETTLEMENT", documentId: o.id, reference: "Opening balance", amountPaise: -s.amount_paise, order: 1 });
      }
    }
    // FIX-3c: a supplier IN DEBIT at the opening date (they owe us) shows as a negative opening row;
    // each receipt brings it back towards nil.
    const openingCredits = this.db.prepare(
      "SELECT id, as_at, amount_paise FROM opening_supplier_credits WHERE supplier_id = ? AND reversed_at IS NULL ORDER BY created_at, rowid",
    ).all(supplierId) as Array<{ id: string; as_at: string; amount_paise: number }>;
    for (const c of openingCredits) {
      items.push({ date: c.as_at, type: "OPENING_CREDIT", documentId: c.id, reference: "Opening credit", amountPaise: -c.amount_paise, order: -1 });
      const receipts = this.db.prepare(
        "SELECT id, received_on, amount_paise FROM opening_supplier_credit_receipts WHERE opening_supplier_credit_id = ? AND cancelled_on IS NULL ORDER BY received_on, rowid",
      ).all(c.id) as Array<{ id: string; received_on: string; amount_paise: number }>;
      for (const r of receipts) {
        items.push({ date: r.received_on, type: "OPENING_CREDIT_RECEIPT", documentId: c.id, reference: "Opening credit", amountPaise: r.amount_paise, order: 1 });
      }
      // S23-1: live uses on a bill (an undone use is not shown, as a cancelled payment is not). Two rows that net to
      // nil: one settles the bill, one brings the credit back towards nil.
      const uses = this.db.prepare(
        `SELECT a.amount_paise, a.applied_on, a.bill_id, b.number FROM opening_supplier_credit_applications a JOIN purchase_bills b ON b.id = a.bill_id
          WHERE a.opening_supplier_credit_id = ? AND a.reversed_on IS NULL ORDER BY a.applied_on, a.rowid`,
      ).all(c.id) as Array<{ amount_paise: number; applied_on: string; bill_id: string; number: string }>;
      for (const u of uses) {
        items.push({ date: u.applied_on, type: "OPENING_CREDIT_APPLIED", documentId: u.bill_id, reference: "Opening credit", amountPaise: -u.amount_paise, order: 1 });
        items.push({ date: u.applied_on, type: "OPENING_CREDIT_USED", documentId: c.id, reference: u.number, amountPaise: u.amount_paise, order: 1 });
      }
    }
    items.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order));
    let balance = 0;
    const rows = items.map(({ order: _order, ...item }) => {
      balance += item.amountPaise;
      return { ...item, balancePaise: balance };
    });
    return { supplierId, supplierName: supplier.name, rows, closingBalancePaise: balance };
  }

  // ---------------------------------------------------------------- auth

  public isAdminConfigured(): boolean {
    return this.db.prepare("SELECT 1 AS x FROM auth_users LIMIT 1").get() !== undefined;
  }

  public getAuthStatus(nowIso = new Date().toISOString()): { configured: boolean; locked: boolean; lockedUntil?: string } {
    const user = this.getAdminRow();
    if (user === undefined) return { configured: false, locked: false };
    if (isLocked(user.locked_until, nowIso)) {
      return { configured: true, locked: true, lockedUntil: user.locked_until as string };
    }
    return { configured: true, locked: false };
  }

  /**
   * Creates the one admin account and fixes its recovery code (S6-3).
   *
   * The raw code is returned HERE AND NOWHERE ELSE — only its hash is stored, and
   * it is deliberately kept out of the audit event, because an audit row the owner
   * can read is not a secret. If it is not written down at this moment it cannot be
   * recovered, only replaced by `mintRecoveryCode` from a signed-in session.
   */
  public setupAdmin(input: { password: string; email?: string; googleSub?: string; nowIso?: string }): {
    userId: string;
    recoveryCode: string;
  } {
    if (this.isAdminConfigured()) throw new RepositoryValidationError("An admin account already exists.");
    this.assertPasswordPolicy(input.password);
    const now = input.nowIso ?? new Date().toISOString();
    const userId = randomUUID();
    const recoveryCode = generateRecoveryCode();
    this.db.transaction(() => {
      this.db
        .prepare(
          "INSERT INTO auth_users (id, role, email, google_sub, password_hash, recovery_code_hash, created_at, updated_at) VALUES (?, 'ADMIN', ?, ?, ?, ?, ?, ?)",
        )
        .run(
          userId,
          input.email ?? null,
          input.googleSub ?? null,
          hashPassword(input.password),
          hashToken(normaliseRecoveryCode(recoveryCode)),
          now,
          now,
        );
      // Exactly one audit event, as before. Adding a second here would shift every
      // audit-chain sequence assertion in the suite.
      this.insertAuditEvent({ action: "auth.admin_created", entityId: userId, actorId: userId, occurredAt: now });
    })();
    return { userId, recoveryCode };
  }

  /**
   * Issues a fresh recovery code for a signed-in admin, replacing any previous one.
   *
   * This is the only way a database set up BEFORE v16 can get a code at all, since
   * its `recovery_code_hash` is NULL and no code for it was ever shown to anyone.
   *
   * It demands the current password as well as a valid session, exactly as
   * `changePassword` does, so that a stolen token alone cannot mint a credential
   * that outlives the session it was stolen from.
   */
  public mintRecoveryCode(input: { token: string; currentPassword: string; nowIso?: string }): {
    recoveryCode: string;
  } {
    const now = input.nowIso ?? new Date().toISOString();
    const session = this.validateSession(input.token, now);
    if (session === null) throw new AuthenticationError("Your session has expired. Please sign in again.", 401);
    const user = this.getAdminRow();
    if (user === undefined || user.id !== session.userId) {
      throw new AuthenticationError("Your session has expired. Please sign in again.", 401);
    }
    if (!verifyPassword(input.currentPassword, user.password_hash as string)) {
      throw new AuthenticationError("Incorrect password.", 401);
    }
    const recoveryCode = generateRecoveryCode();
    this.db.transaction(() => {
      this.db
        .prepare("UPDATE auth_users SET recovery_code_hash = ?, updated_at = ? WHERE id = ?")
        .run(hashToken(normaliseRecoveryCode(recoveryCode)), now, user.id);
      this.insertAuditEvent({ action: "auth.recovery_code_issued", entityId: user.id as string, actorId: user.id as string, occurredAt: now });
    })();
    return { recoveryCode };
  }

  public login(password: string, nowIso = new Date().toISOString()): { token: string; sessionId: string; expiresAt: string } {
    const user = this.getAdminRow();
    if (user === undefined) throw new AuthenticationError("No admin account is set up yet.", 409);
    if (isLocked(user.locked_until, nowIso)) {
      const minutes = Math.max(1, Math.ceil((Date.parse(user.locked_until as string) - Date.parse(nowIso)) / 60_000));
      this.insertAuditEvent({ action: "auth.login_blocked_locked", entityId: user.id, actorId: UNAUTHENTICATED_ACTOR, occurredAt: nowIso });
      throw new AuthenticationError(`Account is locked. Try again in ${minutes} minute(s).`, 423);
    }
    // A lock that has run out starts a fresh set of attempts.
    let attempts = user.failed_attempts;
    if (user.locked_until !== null) attempts = 0;

    if (!verifyPassword(password, user.password_hash)) {
      attempts += 1;
      const locks = attempts >= MAX_FAILED_ATTEMPTS;
      const lockedUntil = locks ? new Date(Date.parse(nowIso) + LOCKOUT_MS).toISOString() : null;
      this.db.transaction(() => {
        this.db
          .prepare("UPDATE auth_users SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?")
          .run(attempts, lockedUntil, nowIso, user.id);
        if (locks) this.insertAuditEvent({ action: "auth.account_locked", entityId: user.id, actorId: UNAUTHENTICATED_ACTOR, occurredAt: nowIso });
        this.insertAuditEvent({ action: "auth.login_failed", entityId: user.id, actorId: UNAUTHENTICATED_ACTOR, occurredAt: nowIso });
      })();
      if (locks) {
        throw new AuthenticationError(
          `Incorrect password. Account locked for ${LOCKOUT_MS / 60_000} minutes after ${MAX_FAILED_ATTEMPTS} failed attempts.`,
          423,
        );
      }
      throw new AuthenticationError(
        `Incorrect password. ${MAX_FAILED_ATTEMPTS - attempts} attempt(s) remaining before the account locks.`,
        401,
      );
    }

    const token = generateSessionToken();
    const sessionId = randomUUID();
    const expiresAt = sessionExpiryIso(nowIso);
    this.db.transaction(() => {
      this.db
        .prepare("UPDATE auth_users SET failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?")
        .run(nowIso, user.id);
      this.db
        .prepare(
          "INSERT INTO auth_sessions (id, user_id, token_hash, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
        )
        .run(sessionId, user.id, hashToken(token), nowIso, nowIso, expiresAt);
      this.insertAuditEvent({ action: "auth.login_succeeded", entityId: user.id, actorId: user.id, occurredAt: nowIso });
    })();
    return { token, sessionId, expiresAt };
  }

  /** Returns the session owner and rolls the idle window forward, or null if missing/revoked/idle-expired. */
  public validateSession(token: string, nowIso = new Date().toISOString()): { userId: string; role: string } | null {
    const row = this.db
      .prepare(
        `SELECT s.id AS id, s.user_id AS user_id, s.last_seen_at AS last_seen_at, s.revoked_at AS revoked_at, u.role AS role
         FROM auth_sessions s JOIN auth_users u ON u.id = s.user_id WHERE s.token_hash = ?`,
      )
      .get(hashToken(token)) as
      | { id: string; user_id: string; last_seen_at: string; revoked_at: string | null; role: string }
      | undefined;
    if (row === undefined || row.revoked_at !== null) return null;
    if (isSessionExpired(row.last_seen_at, nowIso)) {
      this.db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE id = ?").run(nowIso, row.id);
      return null;
    }
    this.db
      .prepare("UPDATE auth_sessions SET last_seen_at = ?, expires_at = ? WHERE id = ?")
      .run(nowIso, sessionExpiryIso(nowIso), row.id);
    return { userId: row.user_id, role: row.role };
  }

  public logout(token: string, nowIso = new Date().toISOString()): void {
    const row = this.db
      .prepare("SELECT id, user_id FROM auth_sessions WHERE token_hash = ? AND revoked_at IS NULL")
      .get(hashToken(token)) as { id: string; user_id: string } | undefined;
    if (row === undefined) return;
    this.db.transaction(() => {
      this.db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE id = ?").run(nowIso, row.id);
      this.insertAuditEvent({ action: "auth.logout", entityId: row.user_id, actorId: row.user_id, occurredAt: nowIso });
    })();
  }

  public changePassword(input: { token: string; currentPassword: string; newPassword: string; nowIso?: string }): void {
    const now = input.nowIso ?? new Date().toISOString();
    const session = this.validateSession(input.token, now);
    if (session === null) throw new AuthenticationError("Your session has expired. Please sign in again.", 401);
    const user = this.getAdminRow();
    if (user === undefined || user.id !== session.userId) {
      throw new AuthenticationError("Your session has expired. Please sign in again.", 401);
    }
    if (!verifyPassword(input.currentPassword, user.password_hash)) {
      throw new RepositoryValidationError("Current password is incorrect.");
    }
    this.assertPasswordPolicy(input.newPassword);
    const newHash = hashPassword(input.newPassword);
    this.db.transaction(() => {
      this.db.prepare("UPDATE auth_users SET password_hash = ?, updated_at = ? WHERE id = ?").run(newHash, now, user.id);
      this.db
        .prepare("UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL AND token_hash <> ?")
        .run(now, user.id, hashToken(input.token));
      this.insertAuditEvent({ action: "auth.password_changed", entityId: user.id, actorId: user.id, occurredAt: now });
    })();
  }

  /**
   * TRUST BOUNDARY: this method TRUSTS that the caller has ALREADY verified the
   * Google identity out-of-band. It only matches the supplied googleSub/email to
   * the stored identity; it performs no OAuth or network call. Live Google token
   * verification needs network + the frontend and is DEFERRED to the later UI
   * slice. Until then the /auth/recover route must not be exposed beyond localhost.
   */
  /**
   * Resets a forgotten admin password against the recovery code (S6-3).
   *
   * This endpoint is reachable WITHOUT a session — it has to be, or it could not
   * help the one person it exists for — so the code is the entire trust boundary.
   * The old behaviour, resetting on a bare `email` or `google_sub` match with no
   * secret at all, is gone: anyone who knew the owner's email address could take
   * the books over.
   *
   * A row whose `recovery_code_hash` is NULL REFUSES. That is an admin created
   * before v16, for whom no code was ever shown to anyone; falling back to the old
   * match for those rows would leave the hole open on exactly the database that
   * matters. Such an owner signs in and calls `mintRecoveryCode` instead.
   *
   * Using the code BURNS it: a new one is issued in the same transaction as the
   * reset and returned once, so a code read over someone's shoulder cannot be
   * replayed, and the owner is never left without a way back in.
   */
  public recoverPassword(input: { recoveryCode: string; newPassword: string; nowIso?: string }): {
    recoveryCode: string;
  } {
    const now = input.nowIso ?? new Date().toISOString();
    const user = this.getAdminRow();
    if (user === undefined) throw new AuthenticationError("No admin account is set up yet.", 409);
    const storedHash = user.recovery_code_hash as string | null;
    if (storedHash === null || storedHash === undefined) {
      throw new AuthenticationError(
        "This workspace has no recovery code. Sign in and create one before you need it.",
        409,
      );
    }
    if (hashToken(normaliseRecoveryCode(input.recoveryCode)) !== storedHash) {
      throw new AuthenticationError("That recovery code is not correct.", 401);
    }
    this.assertPasswordPolicy(input.newPassword);
    const newHash = hashPassword(input.newPassword);
    const recoveryCode = generateRecoveryCode();
    this.db.transaction(() => {
      this.db
        .prepare(
          "UPDATE auth_users SET password_hash = ?, recovery_code_hash = ?, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?",
        )
        .run(newHash, hashToken(normaliseRecoveryCode(recoveryCode)), now, user.id);
      this.db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL").run(now, user.id);
      this.insertAuditEvent({ action: "auth.password_recovered", entityId: user.id, actorId: user.id, occurredAt: now });
    })();
    return { recoveryCode };
  }

  private getAdminRow(): AuthUserRow | undefined {
    return this.db
      .prepare(
        "SELECT id, email, google_sub, password_hash, failed_attempts, locked_until, recovery_code_hash FROM auth_users ORDER BY created_at, rowid LIMIT 1",
      )
      .get() as AuthUserRow | undefined;
  }

  private assertPasswordPolicy(password: string): void {
    const problem = passwordPolicyProblem(password);
    if (problem !== null) throw new RepositoryValidationError(problem);
  }

  private insertAuditEvent(event: AuditEventInput): void {
    appendAuditEvent(this.db, event);
  }

  // ---------------------------------------------------------------------------
  // Financial years and the period lock (CLAUDE_FINISHING_PLAN.md section 19).
  // The lock is ENFORCED in the posting door (ledger.ts), which is the only writer of journal
  // entries. These methods only define the periods and flip their state.
  // ---------------------------------------------------------------------------

  public listFinancialYears(businessId: string): readonly FinancialYear[] {
    const rows = this.db
      .prepare(
        "SELECT id, business_id, starts_on, ends_on, status, locked_at FROM financial_years WHERE business_id = ? ORDER BY starts_on",
      )
      .all(businessId) as Array<{
      id: string; business_id: string; starts_on: string; ends_on: string;
      status: "OPEN" | "LOCKED"; locked_at: string | null;
    }>;
    return rows.map((row) => ({
      id: row.id,
      businessId: row.business_id,
      startsOn: row.starts_on,
      endsOn: row.ends_on,
      status: row.status,
      lockedAt: row.locked_at,
    }));
  }

  public createFinancialYear(input: { businessId: string; startsOn: string; endsOn: string; id?: string }): string {
    this.requireBusiness(input.businessId);
    for (const [label, date] of [["start", input.startsOn], ["end", input.endsOn]] as const) {
      if (!isValidIsoDate(date)) {
        throw new RepositoryValidationError(`A financial year ${label} date must be a real date written as YYYY-MM-DD.`);
      }
    }
    if (input.endsOn < input.startsOn) {
      throw new RepositoryValidationError("A financial year cannot end before it starts.");
    }
    // Overlapping years would make "which year is this date in" ambiguous, and the lock with it.
    const clash = this.db
      .prepare(
        `SELECT starts_on, ends_on FROM financial_years
          WHERE business_id = ? AND starts_on <= ? AND ends_on >= ? LIMIT 1`,
      )
      .get(input.businessId, input.endsOn, input.startsOn) as { starts_on: string; ends_on: string } | undefined;
    if (clash !== undefined) {
      throw new RepositoryValidationError(
        `That period overlaps the financial year ${readableDate(clash.starts_on)} to ${readableDate(clash.ends_on)}.`,
      );
    }
    const id = input.id ?? randomUUID();
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db
        .prepare(
          "INSERT INTO financial_years (id, business_id, starts_on, ends_on, status, locked_at, created_at, updated_at) VALUES (?, ?, ?, ?, 'OPEN', NULL, ?, ?)",
        )
        .run(id, input.businessId, input.startsOn, input.endsOn, now, now);
      appendAuditEvent(this.db, {
        action: "FINANCIAL_YEAR_CREATED",
        entityId: id,
        entityType: "financial_year",
        occurredAt: now,
        afterValues: { businessId: input.businessId, startsOn: input.startsOn, endsOn: input.endsOn, status: "OPEN" },
      });
    })();
    return id;
  }

  /**
   * Locks or reopens a year. Reopening is deliberately POSSIBLE but loudly audited: section 19
   * wants corrections to need controlled permissions, and phase 1 has exactly one Admin, so the
   * honest implementation is an audited reopen rather than a door that cannot be opened at all.
   */
  public setFinancialYearLocked(id: string, locked: boolean, reason?: string): void {
    const year = this.db
      .prepare("SELECT id, business_id, starts_on, ends_on, status FROM financial_years WHERE id = ?")
      .get(id) as { id: string; business_id: string; starts_on: string; ends_on: string; status: "OPEN" | "LOCKED" } | undefined;
    if (year === undefined) throw new RepositoryValidationError(`Financial year ${id} was not found.`);
    const wanted = locked ? "LOCKED" : "OPEN";
    if (year.status === wanted) return;
    if (!locked && (reason === undefined || reason.trim() === "")) {
      throw new RepositoryValidationError("Say why you are reopening this financial year.");
    }
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db
        .prepare("UPDATE financial_years SET status = ?, locked_at = ?, updated_at = ? WHERE id = ?")
        .run(wanted, locked ? now : null, now, id);
      appendAuditEvent(this.db, {
        action: locked ? "FINANCIAL_YEAR_LOCKED" : "FINANCIAL_YEAR_REOPENED",
        entityId: id,
        entityType: "financial_year",
        occurredAt: now,
        ...(reason === undefined ? {} : { reason }),
        beforeValues: { status: year.status },
        afterValues: { status: wanted, startsOn: year.starts_on, endsOn: year.ends_on },
      });
    })();
  }

  /** True when this business could post an entry dated `date` - i.e. no locked year covers it. */
  public isPeriodOpen(businessId: string, date: string): boolean {
    try {
      assertPeriodOpen(this.db, businessId, date);
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Opening balances (R4a, section 14). ONE journal entry dated asAt, posted through the one door,
  // with OPENING_BALANCE_EQUITY as the plug. Corrected by reversal only.
  // ---------------------------------------------------------------------------

  // ---------------------------------------------------------------------------
  // F2 (ruling S19-3, completed by S21-3 / RB-5): opening-set overlap. Warn with a count and require a
  // confirm (`confirmOpeningOverlap`); the documents are left alone. Plus the ONE business-wide opening
  // date (S21-2, RB-2). Reversing a set no longer orphans anything: nothing is kept as history.
  // ---------------------------------------------------------------------------

  /**
   * S21-2 (RB-2): every live opening set of a business (general, customer, supplier) shares ONE as-at
   * date. The first live set fixes it; a set on any other date is refused until the others are reversed.
   */
  private assertOneOpeningDate(businessId: string, asAt: string): void {
    const opening = this.openingDateOf(businessId);
    if (opening === undefined || opening === asAt) return;
    throw new RepositoryValidationError(
      `Your opening date is ${readableDate(opening)}; every opening balance uses that date. To move it, reverse your opening balances and enter them again on the new date.`,
    );
  }

  /**
   * Counts the posted transactions in an opening set's scope dated ON OR BEFORE `onOrBefore`: they would
   * be counted twice beside an opening set on that date. It counts JOURNAL entries by their IST business
   * date (`entry_date`), so every kind that posts is in (invoices, credit notes and their refunds and
   * applications, bills, returns, expenses, both kinds of payment, supplier refunds, stock adjustments,
   * write-downs, opening stock, vouchers, transfers). Left out: opening-balance entries, reversal entries,
   * entries already reversed, and a document's companion stock-value entry (so a sale is ONE).
   * Scope: no party = the whole business; customerId = entries sourced from that customer's invoices;
   * supplierId = entries sourced from that supplier's bills and expenses.
   */
  private countOpeningScope(businessId: string, scope: { customerId?: string; supplierId?: string }, onOrBefore: string): number {
    let party = "";
    const params: string[] = [businessId, onOrBefore];
    if (scope.customerId !== undefined) {
      party = " AND je.source_id IN (SELECT id FROM invoices WHERE business_id = ? AND customer_id = ?)";
      params.push(businessId, scope.customerId);
    } else if (scope.supplierId !== undefined) {
      party = " AND je.source_id IN (SELECT id FROM purchase_bills WHERE business_id = ? AND supplier_id = ? UNION SELECT id FROM expenses WHERE business_id = ? AND supplier_id = ?)";
      params.push(businessId, scope.supplierId, businessId, scope.supplierId);
    }
    const row = this.db.prepare(
      `SELECT COUNT(*) AS n FROM journal_entries je
        WHERE je.business_id = ? AND je.entry_date <= ? AND je.is_reversal = 0 AND je.source_type <> 'OPENING_BALANCE'
          AND je.id NOT LIKE 'je-inventory-%' AND je.id NOT LIKE 'je-credit-note-inventory-%'
          AND NOT EXISTS (
            SELECT 1 FROM journal_entries r
             WHERE r.is_reversal = 1 AND r.id IN (je.id || '-reversal', replace(je.id, 'je-credit-note-', 'je-credit-note-cancel-'))
          )${party}`,
    ).get(...params) as { n: number };
    return row.n;
  }

  /** Refuse (with a plain-English count) unless confirmed, when posted transactions sit on/before `asAt`. */
  private assertNoOpeningOverlap(
    businessId: string, asAt: string, scope: { customerId?: string; supplierId?: string }, confirmed: boolean | undefined,
  ): void {
    if (confirmed === true) return;
    const count = this.countOpeningScope(businessId, scope, asAt);
    if (count === 0) return;
    throw new RepositoryValidationError(
      `${count} posted ${count === 1 ? "document is" : "documents are"} dated on or before ${readableDate(asAt)} and would be counted twice with this opening set. Confirm to save anyway.`,
        { code: "CONFIRMATION_REQUIRED", details: { needs: ["OPENING_OVERLAP"], count } },
    );
  }

  public saveOpeningBalances(input: {
    id: string;
    businessId: string;
    asAt: string;
    /** Q12: confirm a date in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** F2 (S19-3): confirm posted documents dated on or before `asAt` will be counted twice. */
    confirmOpeningOverlap?: boolean | undefined;
    lines: readonly OpeningBalanceLineInput[];
  }): string {
    const { companyId } = this.requireBusinessCompany(input.businessId);
    this.assertIsoDate("The opening balance date", input.asAt);
    if (input.lines.length === 0) {
      throw new RepositoryValidationError("Opening balances need at least one line.");
    }
    const classify = this.db.prepare("SELECT code, company_id, role, active FROM chart_accounts WHERE code = ?");
    for (const line of input.lines) {
      if (!Number.isInteger(line.debitPaise) || !Number.isInteger(line.creditPaise) || line.debitPaise < 0 || line.creditPaise < 0) {
        throw new RepositoryValidationError(`Opening balance for ${line.account} must be a non-negative whole number of paise.`);
      }
      if ((line.debitPaise > 0) === (line.creditPaise > 0)) {
        throw new RepositoryValidationError(`Opening balance for ${line.account} must have exactly one of debit or credit above zero.`);
      }
      if (line.account === OPENING_BALANCE_EQUITY_CODE) {
        throw new RepositoryValidationError(
          "Opening Balance Equity cannot be typed in: it is the plug the system fills in to balance the other lines.",
        );
      }
      // Role comes from the CHART by lookup, never from a list of codes.
      const account = classify.get(line.account) as
        | { code: string; company_id: string | null; role: AccountRole | null; active: number }
        | undefined;
      if (account === undefined) {
        throw new RepositoryValidationError(`Account ${line.account} does not exist in the chart of accounts.`);
      }
      if (account.active === 0) {
        throw new RepositoryValidationError(`Account ${line.account} is not active. Reactivate it, or pick another account.`);
      }
      if (account.company_id !== null && account.company_id !== companyId) {
        throw new RepositoryValidationError(`Account ${line.account} belongs to another company.`);
      }
      if (account.role !== null && (OPENING_CONTROL_ROLES as readonly string[]).includes(account.role)) {
        throw new RepositoryValidationError(
          `Account ${line.account} cannot be opened here: its balance comes from its own sub-ledger (opening customer balances, supplier balances or stock). Entering it here would leave the ledger out of step with that sub-ledger.`,
        );
      }
    }
    if (this.db.prepare("SELECT 1 FROM opening_balances WHERE id = ?").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`Opening balance set ${input.id} already exists.`);
    }
    const live = this.db
      .prepare("SELECT id FROM opening_balances WHERE business_id = ? AND reversed_at IS NULL")
      .get(input.businessId) as { id: string } | undefined;
    if (live !== undefined) {
      throw new RepositoryValidationError(
        `This business already has opening balances (${live.id}). Reverse them first, then enter the corrected set.`,
      );
    }

    this.assertOneOpeningDate(input.businessId, input.asAt);
    this.assertPostable(input.businessId, input.asAt, input.confirmBackdatedMonth, "opening balance", "save");
    this.assertNoOpeningOverlap(input.businessId, input.asAt, {}, input.confirmOpeningOverlap);
    const debitTotal = input.lines.reduce((total, line) => total + line.debitPaise, 0);
    const creditTotal = input.lines.reduce((total, line) => total + line.creditPaise, 0);
    const gap = debitTotal - creditTotal; // > 0: debits exceed credits, so the plug is a credit
    const plug: JournalEntry["lines"] =
      gap === 0
        ? []
        : [{ account: OPENING_BALANCE_EQUITY_CODE, debitPaise: gap < 0 ? -gap : 0, creditPaise: gap > 0 ? gap : 0 }];

    const journalEntryId = `je-opening-balance-${input.id}`;
    const now = new Date().toISOString();
    this.db.transaction(() => {
      // sourceType: a type of its own, so the cash view keys it as its own "document" and it can
      // never be mistaken for an invoice (the default). OPENING_BALANCE is now a member of
      // JournalSourceType. NOTE: the cash view does not visit this source type at all - it walks
      // invoices, bills and expenses - so opening INCOME is currently DROPPED from the cash P&L,
      // not passed through on the opening date. Pinned in opening-balances.test.ts; honouring
      // S5-2 (income only where opening Sales sit behind a receivable) needs the walk extended.
      this.insertJournalEntry(
        {
          id: journalEntryId,
          sourceId: input.id,
          sourceType: "OPENING_BALANCE",
          description: `Opening balances as at ${input.asAt}`,
          isReversal: false,
          lines: [...input.lines.map((l) => ({ account: l.account, debitPaise: l.debitPaise, creditPaise: l.creditPaise })), ...plug],
        },
        { businessId: input.businessId, entryDate: input.asAt },
      );
      this.db
        .prepare("INSERT INTO opening_balances (id, business_id, as_at, journal_entry_id, reversed_at, created_at) VALUES (?, ?, ?, ?, NULL, ?)")
        .run(input.id, input.businessId, input.asAt, journalEntryId, now);
      const insertLine = this.db.prepare(
        "INSERT INTO opening_balance_lines (id, opening_balance_id, account, debit_paise, credit_paise) VALUES (?, ?, ?, ?, ?)",
      );
      for (const line of input.lines) insertLine.run(randomUUID(), input.id, line.account, line.debitPaise, line.creditPaise);
      appendAuditEvent(this.db, {
        action: "OPENING_BALANCES_SAVED",
        entityId: input.id,
        entityType: "opening_balances",
        occurredAt: now,
        afterValues: {
          businessId: input.businessId,
          asAt: input.asAt,
          lines: input.lines.length,
          debitPaise: debitTotal,
          creditPaise: creditTotal,
          balancingPaise: Math.abs(gap),
        },
      });
    })();
    return input.id;
  }

  /** Posts the negation of the set's entry, dated `reversedOn`. The original is never touched. */
  public reverseOpeningBalances(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined; confirmOpeningOverlap?: boolean | undefined }): JournalEntry {
    const header = this.db
      .prepare("SELECT id, business_id, as_at, journal_entry_id, reversed_at FROM opening_balances WHERE id = ?")
      .get(input.id) as
      | { id: string; business_id: string; as_at: string; journal_entry_id: string; reversed_at: string | null }
      | undefined;
    if (header === undefined) throw new RepositoryValidationError(`Opening balance set ${input.id} was not found.`);
    if (header.reversed_at !== null) {
      throw new RepositoryValidationError(`This opening balance set has already been reversed on ${readableDate(header.reversed_at)}.`);
    }
    this.assertIsoDate("The reversal date", input.reversedOn);
    if (input.reversedOn < header.as_at) {
      throw new RepositoryValidationError(`The reversal date cannot be before the opening balance date ${readableDate(header.as_at)}.`);
    }
    this.assertPostable(header.business_id, input.reversedOn, input.confirmBackdatedMonth, "reversal", "record");
    return this.db.transaction(() => {
      const lines = this.db
        .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
        .all(header.journal_entry_id) as Array<{ account: string; debit_paise: number; credit_paise: number }>;
      const reversal: JournalEntry = {
        id: `je-opening-balance-reversal-${header.id}`,
        sourceId: header.id,
        sourceType: "OPENING_BALANCE",
        description: `Reversal of opening balances as at ${header.as_at}`,
        isReversal: true,
        lines: lines.map((l) => ({ account: l.account, debitPaise: l.credit_paise, creditPaise: l.debit_paise })),
      };
      this.insertJournalEntry(reversal, { businessId: header.business_id, entryDate: input.reversedOn });
      this.db.prepare("UPDATE opening_balances SET reversed_at = ? WHERE id = ?").run(input.reversedOn, header.id);
      appendAuditEvent(this.db, {
        action: "OPENING_BALANCES_REVERSED",
        entityId: header.id,
        entityType: "opening_balances",
        occurredAt: new Date().toISOString(),
        beforeValues: { reversedAt: null },
        afterValues: { reversedAt: input.reversedOn },
      });
      return reversal;
    })();
  }

  /** Every set for the business, oldest first (a reversed one stays as history), with its lines. */
  public getOpeningBalances(businessId: string): readonly OpeningBalanceSet[] {
    this.requireBusiness(businessId);
    const headers = this.db
      .prepare(
        "SELECT id, business_id, as_at, journal_entry_id, reversed_at, created_at FROM opening_balances WHERE business_id = ? ORDER BY created_at, rowid",
      )
      .all(businessId) as Array<{ id: string; business_id: string; as_at: string; journal_entry_id: string; reversed_at: string | null; created_at: string }>;
    const linesOf = this.db.prepare(
      "SELECT account, debit_paise, credit_paise FROM opening_balance_lines WHERE opening_balance_id = ? ORDER BY rowid",
    );
    const plugOf = this.db.prepare(
      "SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? AND account = ?",
    );
    type Row = { account: string; debit_paise: number; credit_paise: number };
    const asLine = (r: Row): OpeningBalanceLineInput => ({ account: r.account, debitPaise: r.debit_paise, creditPaise: r.credit_paise });
    return headers.map((h) => {
      const plug = plugOf.get(h.journal_entry_id, OPENING_BALANCE_EQUITY_CODE) as Row | undefined;
      return {
        id: h.id,
        businessId: h.business_id,
        asAt: h.as_at,
        journalEntryId: h.journal_entry_id,
        reversedAt: h.reversed_at,
        createdAt: h.created_at,
        lines: (linesOf.all(h.id) as Row[]).map(asLine),
        balancingLine: plug === undefined ? null : asLine(plug),
      };
    });
  }

  // ---------------------------------------------------------------------------
  // Opening customer and supplier balances (R4b). Each is a DOCUMENT with its own sub-ledger row and
  // ONE posted entry dated as-at; the general opening Trial Balance (above) refuses the control
  // accounts these feed. Corrected by reversal only. Receipts and settlements post through their
  // own tables because payments.payment_account is still CHECK IN ('CASH').
  // ---------------------------------------------------------------------------

  /** The chart row an opening income account must be: active, this company's or a system account, and INCOME. */
  private requireOpeningIncomeAccount(code: string, companyId: string): void {
    const account = this.db
      .prepare("SELECT code, company_id, type, active FROM chart_accounts WHERE code = ?")
      .get(code) as { code: string; company_id: string | null; type: AccountType; active: number } | undefined;
    if (account === undefined) throw new RepositoryValidationError(`Account ${code} does not exist in the chart of accounts.`);
    if (account.active === 0) throw new RepositoryValidationError(`Account ${code} is not active. Reactivate it, or pick another account.`);
    if (account.company_id !== null && account.company_id !== companyId) {
      throw new RepositoryValidationError(`Account ${code} belongs to another company.`);
    }
    // The CLASS decides, never a list of codes: an income account the user created works the same.
    if (account.type !== "INCOME") {
      throw new RepositoryValidationError(`Account ${code} is not an income account, so it cannot hold the income behind an opening balance.`);
    }
  }

  public saveOpeningCustomerBalance(input: {
    id: string;
    businessId: string;
    customerId: string;
    asAt: string;
    amountPaise: number;
    incomePaise: number;
    incomeAccount?: string;
    /** Q12: confirm a date in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** F2 (S19-3): confirm this customer's posted documents dated on or before `asAt` will be counted twice. */
    confirmOpeningOverlap?: boolean | undefined;
  }): string {
    const { companyId } = this.requireBusinessCompany(input.businessId);
    this.assertIsoDate("The opening balance date", input.asAt);
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new RepositoryValidationError("An opening customer balance must be a whole number of paise above zero.");
    }
    if (!Number.isInteger(input.incomePaise) || input.incomePaise < 0) {
      throw new RepositoryValidationError("The income behind an opening balance must be a whole number of paise, zero or more.");
    }
    if (input.incomePaise > input.amountPaise) {
      throw new RepositoryValidationError(
        `The income behind an opening balance cannot exceed the balance itself (${formatRupees(input.incomePaise)} of income against ${formatRupees(input.amountPaise)} owed).`,
      );
    }
    if (input.incomePaise > 0 && input.incomeAccount === undefined) {
      throw new RepositoryValidationError("An income account is required when part of the balance is income.");
    }
    if (input.incomePaise === 0 && input.incomeAccount !== undefined) {
      throw new RepositoryValidationError("Leave the income account empty when no income is behind the balance.");
    }
    const customer = this.db.prepare("SELECT company_id FROM customers WHERE id = ?").get(input.customerId) as { company_id: string } | undefined;
    if (customer === undefined) throw new RepositoryValidationError(`Customer ${input.customerId} was not found.`);
    if (customer.company_id !== companyId) {
      throw new RepositoryValidationError("That customer belongs to another company.");
    }
    this.assertMasterActive("customer", input.customerId, "enter an opening balance"); // FIX-4 RB-3
    if (input.incomeAccount !== undefined) this.requireOpeningIncomeAccount(input.incomeAccount, companyId);
    this.assertOneOpeningDate(input.businessId, input.asAt);
    this.assertPostable(input.businessId, input.asAt, input.confirmBackdatedMonth, "opening balance", "save");
    this.assertNoOpeningOverlap(input.businessId, input.asAt, { customerId: input.customerId }, input.confirmOpeningOverlap);
    if (this.db.prepare("SELECT 1 FROM opening_customer_balances WHERE id = ?").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`Opening customer balance ${input.id} already exists.`);
    }
    const live = this.db
      .prepare("SELECT id FROM opening_customer_balances WHERE business_id = ? AND customer_id = ? AND reversed_at IS NULL")
      .get(input.businessId, input.customerId) as { id: string } | undefined;
    if (live !== undefined) {
      throw new RepositoryValidationError(
        `This customer already has an opening balance (${live.id}). Reverse it first, then enter the corrected one.`,
      );
    }
    // FIX-3c: a customer is either owing or in credit at the opening date, never both.
    if (this.db.prepare("SELECT 1 FROM opening_customer_credits WHERE business_id = ? AND customer_id = ? AND reversed_at IS NULL").get(input.businessId, input.customerId) !== undefined) {
      throw new RepositoryValidationError("This customer already has an opening credit that we owe them; a customer is either owing or in credit at the opening date.");
    }

    const journalEntryId = `je-opening-customer-${input.id}`;
    const equityPaise = input.amountPaise - input.incomePaise;
    const lines: JournalEntry["lines"] = [
      { account: "RECEIVABLES", debitPaise: input.amountPaise, creditPaise: 0 },
      // The income sits behind the receivable HERE, on the document itself, and nowhere else: it is
      // not typed into the general opening Trial Balance as well, where the two could disagree.
      ...(input.incomePaise > 0 && input.incomeAccount !== undefined
        ? [{ account: input.incomeAccount, debitPaise: 0, creditPaise: input.incomePaise }]
        : []),
      ...(equityPaise > 0 ? [{ account: OPENING_BALANCE_EQUITY_CODE, debitPaise: 0, creditPaise: equityPaise }] : []),
    ];
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.insertJournalEntry(
        {
          id: journalEntryId,
          sourceId: input.id,
          sourceType: "OPENING_BALANCE",
          description: `Opening customer balance as at ${input.asAt}`,
          isReversal: false,
          lines,
        },
        { businessId: input.businessId, entryDate: input.asAt },
      );
      this.db
        .prepare(
          `INSERT INTO opening_customer_balances
             (id, business_id, customer_id, as_at, amount_paise, income_paise, income_account, journal_entry_id, reversed_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
        )
        .run(input.id, input.businessId, input.customerId, input.asAt, input.amountPaise, input.incomePaise, input.incomeAccount ?? null, journalEntryId, now);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_BALANCE_SAVED",
        entityId: input.id,
        entityType: "opening_customer_balances",
        occurredAt: now,
        afterValues: {
          businessId: input.businessId, customerId: input.customerId, asAt: input.asAt,
          amountPaise: input.amountPaise, incomePaise: input.incomePaise, incomeAccount: input.incomeAccount ?? null,
        },
      });
    })();
    return input.id;
  }

  public reverseOpeningCustomerBalance(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined; confirmOpeningOverlap?: boolean | undefined }): JournalEntry {
    const header = this.db
      .prepare("SELECT id, business_id, customer_id, as_at, journal_entry_id, reversed_at FROM opening_customer_balances WHERE id = ?")
      .get(input.id) as { id: string; business_id: string; customer_id: string; as_at: string; journal_entry_id: string; reversed_at: string | null } | undefined;
    if (header === undefined) throw new RepositoryValidationError(`Opening customer balance ${input.id} was not found.`);
    if (header.reversed_at !== null) {
      throw new RepositoryValidationError(`This opening customer balance has already been reversed on ${readableDate(header.reversed_at)}.`);
    }
    this.assertIsoDate("The reversal date", input.reversedOn);
    if (input.reversedOn < header.as_at) {
      throw new RepositoryValidationError(`The reversal date cannot be before the opening balance date ${readableDate(header.as_at)}.`);
    }
    this.assertPostable(header.business_id, input.reversedOn, input.confirmBackdatedMonth, "reversal", "record");
    // Once money has been collected, reversing the balance would leave the receipts with nothing to
    // settle and the cash view with income it had already recognised. Nothing is edited or deleted:
    // the way to correct it is to reverse the receipts' effect first, which this slice does not offer.
    if (this.db.prepare("SELECT 1 FROM opening_balance_receipts WHERE opening_customer_balance_id = ?").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`This opening customer balance has receipts recorded against it, so it can no longer be reversed.`);
    }
    return this.db.transaction(() => {
      const reversal = this.reverseOpeningEntry(header.journal_entry_id, `je-opening-customer-reversal-${header.id}`, header.id, `Reversal of opening customer balance as at ${header.as_at}`, header.business_id, input.reversedOn);
      this.db.prepare("UPDATE opening_customer_balances SET reversed_at = ? WHERE id = ?").run(input.reversedOn, header.id);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_BALANCE_REVERSED",
        entityId: header.id,
        entityType: "opening_customer_balances",
        occurredAt: new Date().toISOString(),
        beforeValues: { reversedAt: null },
        afterValues: { reversedAt: input.reversedOn },
      });
      return reversal;
    })();
  }

  /** Negates every line of a posted opening entry, dated `reversedOn`, through the one posting door. */
  private reverseOpeningEntry(
    journalEntryId: string, reversalId: string, sourceId: string, description: string, businessId: string, reversedOn: string,
  ): JournalEntry {
    const lines = this.db
      .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
      .all(journalEntryId) as Array<{ account: string; debit_paise: number; credit_paise: number }>;
    const reversal: JournalEntry = {
      id: reversalId,
      sourceId,
      sourceType: "OPENING_BALANCE",
      description,
      isReversal: true,
      lines: lines.map((l) => ({ account: l.account, debitPaise: l.credit_paise, creditPaise: l.debit_paise })),
    };
    this.insertJournalEntry(reversal, { businessId, entryDate: reversedOn });
    return reversal;
  }

  public listOpeningCustomerBalances(businessId: string): readonly OpeningCustomerBalanceRecord[] {
    this.requireBusiness(businessId);
    return (
      this.db
        .prepare(
          `SELECT id, business_id, customer_id, as_at, amount_paise, income_paise, income_account, journal_entry_id, reversed_at, created_at,
                  COALESCE((SELECT SUM(r.amount_paise) FROM opening_balance_receipts r WHERE r.opening_customer_balance_id = b.id), 0) AS received_paise
             FROM opening_customer_balances b WHERE business_id = ? ORDER BY created_at, rowid`,
        )
        .all(businessId) as Array<{
        id: string; business_id: string; customer_id: string; as_at: string; amount_paise: number; income_paise: number;
        income_account: string | null; journal_entry_id: string; reversed_at: string | null; created_at: string; received_paise: number;
      }>
    ).map((r) => ({
      id: r.id, businessId: r.business_id, customerId: r.customer_id, asAt: r.as_at, amountPaise: r.amount_paise,
      incomePaise: r.income_paise, incomeAccount: r.income_account, journalEntryId: r.journal_entry_id,
      reversedAt: r.reversed_at, createdAt: r.created_at, receivedPaise: r.received_paise,
    }));
  }

  /** Dr CASH|BANK / Cr RECEIVABLES, dated `receivedOn`. The cash view recognises income from this row. */
  public recordOpeningBalanceReceipt(input: {
    id: string;
    openingCustomerBalanceId: string;
    amountPaise: number;
    receivedOn: string;
    /** Q12: confirm a date in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** The old CASH | BANK choice; still accepted. Same as `moneyAccount`; the two must agree. */
    paymentAccount?: "CASH" | "BANK" | undefined;
  } & MoneyFieldsInput): JournalEntry {
    return this.db.transaction(() => {
      const balance = this.db
        .prepare("SELECT id, business_id, as_at, amount_paise, reversed_at FROM opening_customer_balances WHERE id = ?")
        .get(input.openingCustomerBalanceId) as { id: string; business_id: string; as_at: string; amount_paise: number; reversed_at: string | null } | undefined;
      if (balance === undefined) throw new RepositoryValidationError(`Opening customer balance ${input.openingCustomerBalanceId} was not found.`);
      if (balance.reversed_at !== null) throw new RepositoryValidationError("A reversed opening balance cannot be collected.");
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("A receipt must be a whole number of paise above zero.");
      }
      if (input.paymentAccount !== undefined && input.paymentAccount !== "CASH" && input.paymentAccount !== "BANK") {
        throw new RepositoryValidationError("A receipt is paid into CASH or BANK.");
      }
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(balance.business_id).companyId, input, input.paymentAccount);
      this.assertIsoDate("The receipt date", input.receivedOn);
      if (input.receivedOn <= balance.as_at) {
        throw new RepositoryValidationError(`This receipt is dated on or before the opening date (${readableDate(balance.as_at)}), so it is already included in the opening balance.`);
      }
      this.assertPostable(balance.business_id, input.receivedOn, input.confirmBackdatedMonth, "receipt", "record");
      if (this.db.prepare("SELECT 1 FROM opening_balance_receipts WHERE id = ?").get(input.id) !== undefined) {
        throw new RepositoryValidationError(`Receipt ${input.id} already exists.`);
      }
      const received = (this.db
        .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_balance_receipts WHERE opening_customer_balance_id = ?")
        .get(balance.id) as { total: number }).total;
      const outstanding = balance.amount_paise - received;
      if (input.amountPaise > outstanding) {
        throw new RepositoryValidationError(
          `Only ${formatRupees(outstanding)} is outstanding on this opening balance; a receipt of ${formatRupees(input.amountPaise)} exceeds it.`,
        );
      }
      const entry: JournalEntry = {
        id: `je-opening-receipt-${input.id}`,
        sourceId: balance.id,
        sourceType: "OPENING_BALANCE",
        description: `Receipt against opening customer balance ${balance.id}`,
        isReversal: false,
        lines: [
          { account: money.moneyAccount, debitPaise: input.amountPaise, creditPaise: 0 },
          { account: "RECEIVABLES", debitPaise: 0, creditPaise: input.amountPaise },
        ],
      };
      const now = new Date().toISOString();
      this.insertJournalEntry(entry, { businessId: balance.business_id, entryDate: input.receivedOn });
      this.db
        .prepare(
          "INSERT INTO opening_balance_receipts (id, opening_customer_balance_id, amount_paise, received_on, payment_account, created_at, money_account, payment_mode, payment_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(input.id, balance.id, input.amountPaise, input.receivedOn, legacyAccountFor(this.db, money.moneyAccount), now, money.moneyAccount, money.paymentMode, money.paymentReference);
      appendAuditEvent(this.db, {
        action: "OPENING_BALANCE_RECEIPT_RECORDED",
        entityId: input.id,
        entityType: "opening_balance_receipts",
        occurredAt: now,
        afterValues: { openingCustomerBalanceId: balance.id, amountPaise: input.amountPaise, receivedOn: input.receivedOn, paymentAccount: legacyAccountFor(this.db, money.moneyAccount), moneyAccount: money.moneyAccount, paymentMode: money.paymentMode, paymentReference: money.paymentReference },
      });
      return entry;
    })();
  }

  public saveOpeningSupplierBalance(input: {
    id: string;
    businessId: string;
    supplierId: string;
    asAt: string;
    amountPaise: number;
    /** Q12: confirm a date in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** F2 (S19-3): confirm this supplier's posted documents dated on or before `asAt` will be counted twice. */
    confirmOpeningOverlap?: boolean | undefined;
  }): string {
    const { companyId } = this.requireBusinessCompany(input.businessId);
    this.assertIsoDate("The opening balance date", input.asAt);
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new RepositoryValidationError("An opening supplier balance must be a whole number of paise above zero.");
    }
    const supplier = this.db.prepare("SELECT company_id FROM suppliers WHERE id = ?").get(input.supplierId) as { company_id: string } | undefined;
    if (supplier === undefined) throw new RepositoryValidationError(`Supplier ${input.supplierId} was not found.`);
    if (supplier.company_id !== companyId) throw new RepositoryValidationError("That supplier belongs to another company.");
    this.assertMasterActive("supplier", input.supplierId, "enter an opening balance"); // FIX-4 RB-3
    if (this.db.prepare("SELECT 1 FROM opening_supplier_balances WHERE id = ?").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`Opening supplier balance ${input.id} already exists.`);
    }
    const live = this.db
      .prepare("SELECT id FROM opening_supplier_balances WHERE business_id = ? AND supplier_id = ? AND reversed_at IS NULL")
      .get(input.businessId, input.supplierId) as { id: string } | undefined;
    if (live !== undefined) {
      throw new RepositoryValidationError(
        `This supplier already has an opening balance (${live.id}). Reverse it first, then enter the corrected one.`,
      );
    }
    // FIX-3c: a supplier is either owed or in debit at the opening date, never both.
    if (this.db.prepare("SELECT 1 FROM opening_supplier_credits WHERE business_id = ? AND supplier_id = ? AND reversed_at IS NULL").get(input.businessId, input.supplierId) !== undefined) {
      throw new RepositoryValidationError("This supplier already has an opening credit that they owe us; a supplier is either owed or in debit at the opening date.");
    }
    this.assertOneOpeningDate(input.businessId, input.asAt);
    this.assertPostable(input.businessId, input.asAt, input.confirmBackdatedMonth, "opening balance", "save");
    this.assertNoOpeningOverlap(input.businessId, input.asAt, { supplierId: input.supplierId }, input.confirmOpeningOverlap);
    const journalEntryId = `je-opening-supplier-${input.id}`;
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.insertJournalEntry(
        {
          id: journalEntryId,
          sourceId: input.id,
          sourceType: "OPENING_BALANCE",
          description: `Opening supplier balance as at ${input.asAt}`,
          isReversal: false,
          lines: [
            { account: OPENING_BALANCE_EQUITY_CODE, debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "PAYABLES", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        },
        { businessId: input.businessId, entryDate: input.asAt },
      );
      this.db
        .prepare(
          "INSERT INTO opening_supplier_balances (id, business_id, supplier_id, as_at, amount_paise, journal_entry_id, reversed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)",
        )
        .run(input.id, input.businessId, input.supplierId, input.asAt, input.amountPaise, journalEntryId, now);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_BALANCE_SAVED",
        entityId: input.id,
        entityType: "opening_supplier_balances",
        occurredAt: now,
        afterValues: { businessId: input.businessId, supplierId: input.supplierId, asAt: input.asAt, amountPaise: input.amountPaise },
      });
    })();
    return input.id;
  }

  public reverseOpeningSupplierBalance(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined; confirmOpeningOverlap?: boolean | undefined }): JournalEntry {
    const header = this.db
      .prepare("SELECT id, business_id, supplier_id, as_at, journal_entry_id, reversed_at FROM opening_supplier_balances WHERE id = ?")
      .get(input.id) as { id: string; business_id: string; supplier_id: string; as_at: string; journal_entry_id: string; reversed_at: string | null } | undefined;
    if (header === undefined) throw new RepositoryValidationError(`Opening supplier balance ${input.id} was not found.`);
    if (header.reversed_at !== null) {
      throw new RepositoryValidationError(`This opening supplier balance has already been reversed on ${readableDate(header.reversed_at)}.`);
    }
    this.assertIsoDate("The reversal date", input.reversedOn);
    if (input.reversedOn < header.as_at) {
      throw new RepositoryValidationError(`The reversal date cannot be before the opening balance date ${readableDate(header.as_at)}.`);
    }
    this.assertPostable(header.business_id, input.reversedOn, input.confirmBackdatedMonth, "reversal", "record");
    if (this.db.prepare("SELECT 1 FROM opening_balance_settlements WHERE opening_supplier_balance_id = ?").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`This opening supplier balance has settlements recorded against it, so it can no longer be reversed.`);
    }
    return this.db.transaction(() => {
      const reversal = this.reverseOpeningEntry(header.journal_entry_id, `je-opening-supplier-reversal-${header.id}`, header.id, `Reversal of opening supplier balance as at ${header.as_at}`, header.business_id, input.reversedOn);
      this.db.prepare("UPDATE opening_supplier_balances SET reversed_at = ? WHERE id = ?").run(input.reversedOn, header.id);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_BALANCE_REVERSED",
        entityId: header.id,
        entityType: "opening_supplier_balances",
        occurredAt: new Date().toISOString(),
        beforeValues: { reversedAt: null },
        afterValues: { reversedAt: input.reversedOn },
      });
      return reversal;
    })();
  }

  public listOpeningSupplierBalances(businessId: string): readonly OpeningSupplierBalanceRecord[] {
    this.requireBusiness(businessId);
    return (
      this.db
        .prepare(
          `SELECT id, business_id, supplier_id, as_at, amount_paise, journal_entry_id, reversed_at, created_at,
                  COALESCE((SELECT SUM(s.amount_paise) FROM opening_balance_settlements s WHERE s.opening_supplier_balance_id = b.id), 0) AS paid_paise
             FROM opening_supplier_balances b WHERE business_id = ? ORDER BY created_at, rowid`,
        )
        .all(businessId) as Array<{
        id: string; business_id: string; supplier_id: string; as_at: string; amount_paise: number;
        journal_entry_id: string; reversed_at: string | null; created_at: string; paid_paise: number;
      }>
    ).map((r) => ({
      id: r.id, businessId: r.business_id, supplierId: r.supplier_id, asAt: r.as_at, amountPaise: r.amount_paise,
      journalEntryId: r.journal_entry_id, reversedAt: r.reversed_at, createdAt: r.created_at, paidPaise: r.paid_paise,
    }));
  }

  /** Dr PAYABLES / Cr CASH|BANK, dated `paidOn`. Paying off an opening balance is never an expense. */
  public recordOpeningBalanceSettlement(input: {
    id: string;
    openingSupplierBalanceId: string;
    amountPaise: number;
    paidOn: string;
    /** Q12: confirm a date in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
    /** The old CASH | BANK choice; still accepted. Same as `moneyAccount`; the two must agree. */
    paymentAccount?: "CASH" | "BANK" | undefined;
  } & MoneyFieldsInput): JournalEntry {
    return this.db.transaction(() => {
      const balance = this.db
        .prepare("SELECT id, business_id, as_at, amount_paise, reversed_at FROM opening_supplier_balances WHERE id = ?")
        .get(input.openingSupplierBalanceId) as { id: string; business_id: string; as_at: string; amount_paise: number; reversed_at: string | null } | undefined;
      if (balance === undefined) throw new RepositoryValidationError(`Opening supplier balance ${input.openingSupplierBalanceId} was not found.`);
      if (balance.reversed_at !== null) throw new RepositoryValidationError("A reversed opening balance cannot be paid.");
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("A settlement must be a whole number of paise above zero.");
      }
      if (input.paymentAccount !== undefined && input.paymentAccount !== "CASH" && input.paymentAccount !== "BANK") {
        throw new RepositoryValidationError("A settlement is paid from CASH or BANK.");
      }
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(balance.business_id).companyId, input, input.paymentAccount);
      this.assertIsoDate("The payment date", input.paidOn);
      if (input.paidOn <= balance.as_at) {
        throw new RepositoryValidationError(`This settlement is dated on or before the opening date (${readableDate(balance.as_at)}), so it is already included in the opening balance.`);
      }
      this.assertPostable(balance.business_id, input.paidOn, input.confirmBackdatedMonth, "settlement", "record");
      if (this.db.prepare("SELECT 1 FROM opening_balance_settlements WHERE id = ?").get(input.id) !== undefined) {
        throw new RepositoryValidationError(`Settlement ${input.id} already exists.`);
      }
      const paid = (this.db
        .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_balance_settlements WHERE opening_supplier_balance_id = ?")
        .get(balance.id) as { total: number }).total;
      const outstanding = balance.amount_paise - paid;
      if (input.amountPaise > outstanding) {
        throw new RepositoryValidationError(
          `Only ${formatRupees(outstanding)} is outstanding on this opening balance; a settlement of ${formatRupees(input.amountPaise)} exceeds it.`,
        );
      }
      const entry: JournalEntry = {
        id: `je-opening-settlement-${input.id}`,
        sourceId: balance.id,
        sourceType: "OPENING_BALANCE",
        description: `Payment against opening supplier balance ${balance.id}`,
        isReversal: false,
        lines: [
          { account: "PAYABLES", debitPaise: input.amountPaise, creditPaise: 0 },
          { account: money.moneyAccount, debitPaise: 0, creditPaise: input.amountPaise },
        ],
      };
      const now = new Date().toISOString();
      this.insertJournalEntry(entry, { businessId: balance.business_id, entryDate: input.paidOn });
      this.db
        .prepare(
          "INSERT INTO opening_balance_settlements (id, opening_supplier_balance_id, amount_paise, paid_on, payment_account, created_at, money_account, payment_mode, payment_reference) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(input.id, balance.id, input.amountPaise, input.paidOn, legacyAccountFor(this.db, money.moneyAccount), now, money.moneyAccount, money.paymentMode, money.paymentReference);
      appendAuditEvent(this.db, {
        action: "OPENING_BALANCE_SETTLEMENT_RECORDED",
        entityId: input.id,
        entityType: "opening_balance_settlements",
        occurredAt: now,
        afterValues: { openingSupplierBalanceId: balance.id, amountPaise: input.amountPaise, paidOn: input.paidOn, paymentAccount: legacyAccountFor(this.db, money.moneyAccount), moneyAccount: money.moneyAccount, paymentMode: money.paymentMode, paymentReference: money.paymentReference },
      });
      return entry;
    })();
  }

  // ---------------------------------------------------------------------------
  // FIX-3c (S21-2(5), S21-3): opening CREDIT balances - a customer we OWE at the opening date, a
  // supplier who OWES US. The mirror image of the documents above, as QuickBooks allows. Same
  // discipline: one document, one entry dated as-at, corrected by reversal only. A party is either
  // owing or in credit at the opening date, never both. They are NOT open items (receivables /
  // payables list what is OWED); they show on the party's statement, which nets them to nil.
  // ---------------------------------------------------------------------------

  public saveOpeningCustomerCredit(input: {
    id: string;
    businessId: string;
    customerId: string;
    asAt: string;
    amountPaise: number;
    confirmBackdatedMonth?: boolean | undefined;
    confirmOpeningOverlap?: boolean | undefined;
  }): string {
    const { companyId } = this.requireBusinessCompany(input.businessId);
    this.assertIsoDate("The opening credit date", input.asAt);
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new RepositoryValidationError("An opening customer credit must be a whole number of paise above zero.");
    }
    const customer = this.db.prepare("SELECT company_id FROM customers WHERE id = ?").get(input.customerId) as { company_id: string } | undefined;
    if (customer === undefined) throw new RepositoryValidationError(`Customer ${input.customerId} was not found.`);
    if (customer.company_id !== companyId) throw new RepositoryValidationError("That customer belongs to another company.");
    this.assertMasterActive("customer", input.customerId, "enter an opening credit"); // FIX-4 RB-3
    if (this.db.prepare("SELECT 1 FROM opening_customer_credits WHERE id = ?").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`Opening customer credit ${input.id} already exists.`);
    }
    const live = this.db
      .prepare("SELECT id FROM opening_customer_credits WHERE business_id = ? AND customer_id = ? AND reversed_at IS NULL")
      .get(input.businessId, input.customerId) as { id: string } | undefined;
    if (live !== undefined) {
      throw new RepositoryValidationError(
        `This customer already has an opening credit (${live.id}). Reverse it first, then enter the corrected one.`,
      );
    }
    if (this.db.prepare("SELECT 1 FROM opening_customer_balances WHERE business_id = ? AND customer_id = ? AND reversed_at IS NULL").get(input.businessId, input.customerId) !== undefined) {
      throw new RepositoryValidationError("This customer already has an opening balance that they owe; a customer is either owing or in credit at the opening date.");
    }
    this.assertOneOpeningDate(input.businessId, input.asAt);
    this.assertPostable(input.businessId, input.asAt, input.confirmBackdatedMonth, "opening credit", "save");
    this.assertNoOpeningOverlap(input.businessId, input.asAt, { customerId: input.customerId }, input.confirmOpeningOverlap);
    const journalEntryId = `je-opening-customer-credit-${input.id}`;
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.insertJournalEntry(
        {
          id: journalEntryId,
          sourceId: input.id,
          sourceType: "OPENING_BALANCE",
          description: `Opening customer credit as at ${input.asAt}`,
          isReversal: false,
          lines: [
            { account: OPENING_BALANCE_EQUITY_CODE, debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "CUSTOMER_CREDITS", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        },
        { businessId: input.businessId, entryDate: input.asAt },
      );
      this.db
        .prepare(
          "INSERT INTO opening_customer_credits (id, business_id, customer_id, as_at, amount_paise, journal_entry_id, reversed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)",
        )
        .run(input.id, input.businessId, input.customerId, input.asAt, input.amountPaise, journalEntryId, now);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_CREDIT_SAVED",
        entityId: input.id,
        entityType: "opening_customer_credits",
        occurredAt: now,
        afterValues: { businessId: input.businessId, customerId: input.customerId, asAt: input.asAt, amountPaise: input.amountPaise },
      });
    })();
    return input.id;
  }

  public reverseOpeningCustomerCredit(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined }): JournalEntry {
    const header = this.db
      .prepare("SELECT id, business_id, as_at, journal_entry_id, reversed_at FROM opening_customer_credits WHERE id = ?")
      .get(input.id) as { id: string; business_id: string; as_at: string; journal_entry_id: string; reversed_at: string | null } | undefined;
    if (header === undefined) throw new RepositoryValidationError(`Opening customer credit ${input.id} was not found.`);
    if (header.reversed_at !== null) {
      throw new RepositoryValidationError(`This opening customer credit has already been reversed on ${readableDate(header.reversed_at)}.`);
    }
    this.assertIsoDate("The reversal date", input.reversedOn);
    if (input.reversedOn < header.as_at) {
      throw new RepositoryValidationError(`The reversal date cannot be before the opening credit date ${readableDate(header.as_at)}.`);
    }
    this.assertPostable(header.business_id, input.reversedOn, input.confirmBackdatedMonth, "reversal", "record");
    if (this.db.prepare("SELECT 1 FROM opening_customer_credit_refunds WHERE opening_customer_credit_id = ? AND cancelled_on IS NULL").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`This opening customer credit has refunds recorded against it, so it can no longer be reversed.`);
    }
    if (this.db.prepare("SELECT 1 FROM opening_customer_credit_applications WHERE opening_customer_credit_id = ? AND reversed_on IS NULL").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`This opening customer credit is used on an invoice. Undo that first, then reverse the credit.`);
    }
    return this.db.transaction(() => {
      const reversal = this.reverseOpeningEntry(header.journal_entry_id, `je-opening-customer-reversal-credit-${header.id}`, header.id, `Reversal of opening customer credit as at ${header.as_at}`, header.business_id, input.reversedOn);
      this.db.prepare("UPDATE opening_customer_credits SET reversed_at = ? WHERE id = ?").run(input.reversedOn, header.id);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_CREDIT_REVERSED",
        entityId: header.id,
        entityType: "opening_customer_credits",
        occurredAt: new Date().toISOString(),
        beforeValues: { reversedAt: null },
        afterValues: { reversedAt: input.reversedOn },
      });
      return reversal;
    })();
  }

  public listOpeningCustomerCredits(businessId: string): readonly OpeningCustomerCreditRecord[] {
    this.requireBusiness(businessId);
    return (
      this.db
        .prepare(
          `SELECT id, business_id, customer_id, as_at, amount_paise, journal_entry_id, reversed_at, created_at,
                  COALESCE((SELECT SUM(r.amount_paise) FROM opening_customer_credit_refunds r WHERE r.opening_customer_credit_id = c.id AND r.cancelled_on IS NULL), 0) AS refunded_paise,
                  COALESCE((SELECT SUM(a.amount_paise) FROM opening_customer_credit_applications a
                             WHERE a.opening_customer_credit_id = c.id AND a.reversed_on IS NULL), 0) AS applied_paise
             FROM opening_customer_credits c WHERE business_id = ? ORDER BY created_at, rowid`,
        )
        .all(businessId) as Array<{
        id: string; business_id: string; customer_id: string; as_at: string; amount_paise: number;
        journal_entry_id: string; reversed_at: string | null; created_at: string; refunded_paise: number; applied_paise: number;
      }>
    ).map((r) => ({
      id: r.id, businessId: r.business_id, customerId: r.customer_id, asAt: r.as_at, amountPaise: r.amount_paise,
      journalEntryId: r.journal_entry_id, reversedAt: r.reversed_at, createdAt: r.created_at, refundedPaise: r.refunded_paise,
      appliedPaise: r.applied_paise,
      outstandingPaise: r.reversed_at === null ? r.amount_paise - r.refunded_paise - r.applied_paise : 0,
    }));
  }

  /** Dr CUSTOMER_CREDITS / Cr the money account the user picked, dated `refundedOn`. Never income or expense. */
  public refundOpeningCustomerCredit(input: {
    id: string;
    openingCustomerCreditId: string;
    amountPaise: number;
    refundedOn: string;
    confirmBackdatedMonth?: boolean | undefined;
    /** The old CASH | BANK choice; still accepted. Same as `moneyAccount`; the two must agree. */
    paymentAccount?: "CASH" | "BANK" | undefined;
  } & MoneyFieldsInput): JournalEntry {
    return this.db.transaction(() => {
      const credit = this.db
        .prepare("SELECT id, business_id, as_at, amount_paise, reversed_at FROM opening_customer_credits WHERE id = ?")
        .get(input.openingCustomerCreditId) as { id: string; business_id: string; as_at: string; amount_paise: number; reversed_at: string | null } | undefined;
      if (credit === undefined) throw new RepositoryValidationError(`Opening customer credit ${input.openingCustomerCreditId} was not found.`);
      if (credit.reversed_at !== null) throw new RepositoryValidationError("A reversed opening credit cannot be refunded.");
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("A refund must be a whole number of paise above zero.");
      }
      // S21-2: no suggested account. The refund is recorded from the account the money really left.
      if (input.moneyAccount === undefined && input.paymentAccount === undefined) {
        throw new RepositoryValidationError("Pick the account the refund was paid from.");
      }
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(credit.business_id).companyId, input, input.paymentAccount);
      this.assertIsoDate("The refund date", input.refundedOn);
      if (input.refundedOn <= credit.as_at) {
        throw new RepositoryValidationError(`This refund is dated on or before the opening date (${readableDate(credit.as_at)}), so it is already included in the opening credit.`);
      }
      this.assertPostable(credit.business_id, input.refundedOn, input.confirmBackdatedMonth, "refund", "record");
      if (this.db.prepare("SELECT 1 FROM opening_customer_credit_refunds WHERE id = ?").get(input.id) !== undefined) {
        throw new RepositoryValidationError(`Refund ${input.id} already exists.`);
      }
      const outstanding = this.openingCreditLeftPaise(credit.id, credit.amount_paise);
      if (input.amountPaise > outstanding) {
        throw new RepositoryValidationError(
          `Only ${formatRupees(outstanding)} is outstanding on this opening credit; a refund of ${formatRupees(input.amountPaise)} exceeds it.`,
        );
      }
      const entry: JournalEntry = {
        id: `je-opening-credit-refund-${input.id}`,
        sourceId: credit.id,
        sourceType: "OPENING_BALANCE",
        description: `Refund against opening customer credit ${credit.id}`,
        isReversal: false,
        lines: [
          { account: "CUSTOMER_CREDITS", debitPaise: input.amountPaise, creditPaise: 0 },
          { account: money.moneyAccount, debitPaise: 0, creditPaise: input.amountPaise },
        ],
      };
      const now = new Date().toISOString();
      this.insertJournalEntry(entry, { businessId: credit.business_id, entryDate: input.refundedOn });
      this.db
        .prepare(
          "INSERT INTO opening_customer_credit_refunds (id, opening_customer_credit_id, amount_paise, refunded_on, money_account, payment_mode, payment_reference, journal_entry_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(input.id, credit.id, input.amountPaise, input.refundedOn, money.moneyAccount, money.paymentMode, money.paymentReference, entry.id, now);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_CREDIT_REFUNDED",
        entityId: input.id,
        entityType: "opening_customer_credit_refunds",
        occurredAt: now,
        afterValues: { openingCustomerCreditId: credit.id, amountPaise: input.amountPaise, refundedOn: input.refundedOn, moneyAccount: money.moneyAccount, paymentMode: money.paymentMode, paymentReference: money.paymentReference },
      });
      return entry;
    })();
  }

  /**
   * A2 - cancel an opening-credit refund by reversal. The money goes back to being owed to the customer.
   * The row and its entry stay; a reversing entry is posted beside it dated TODAY (as cancelPayment).
   * The entry carries no project, as the original carries none.
   */
  public cancelOpeningCustomerCreditRefund(refundId: string, reason?: string): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare("SELECT id, opening_customer_credit_id, refunded_on, journal_entry_id, cancelled_on FROM opening_customer_credit_refunds WHERE id = ?")
        .get(refundId) as { id: string; opening_customer_credit_id: string; refunded_on: string; journal_entry_id: string; cancelled_on: string | null } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`No refund ${refundId}.`);
      if (row.cancelled_on !== null) {
        throw new RepositoryValidationError(`This refund was already cancelled on ${readableDate(row.cancelled_on)}.`);
      }
      const credit = this.db
        .prepare("SELECT id, business_id, customer_id FROM opening_customer_credits WHERE id = ?")
        .get(row.opening_customer_credit_id) as { id: string; business_id: string; customer_id: string };
      this.assertMasterActive("customer", credit.customer_id, "cancel this refund");
      const originalId = row.journal_entry_id;
      assertNotOnBankLine(this.db, originalId, "This refund");
      const cancelledOn = this.today();
      if (cancelledOn < row.refunded_on) {
        throw new RepositoryValidationError(`This refund is dated ${readableDate(row.refunded_on)}; it can be cancelled from that date.`);
      }
      assertPeriodOpen(this.db, credit.business_id, cancelledOn);
      const reversal: JournalEntry = {
        ...this.reversalOfPostedEntry(
          originalId, `${originalId}-reversal`, credit.id, `Cancellation of refund against opening customer credit ${credit.id}`,
        ),
        sourceType: "OPENING_BALANCE",
      };
      this.insertJournalEntry(reversal, { businessId: credit.business_id, entryDate: cancelledOn });
      const trimmed = reason === undefined ? "" : reason.trim();
      this.db
        .prepare("UPDATE opening_customer_credit_refunds SET cancelled_on = ?, cancellation_reason = ?, reversal_entry_id = ? WHERE id = ?")
        .run(cancelledOn, trimmed === "" ? null : trimmed, reversal.id, row.id);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_CREDIT_REFUND_CANCELLED",
        entityId: row.id,
        entityType: "opening_customer_credit_refunds",
        occurredAt: new Date().toISOString(),
        beforeValues: { cancelledOn: null },
        afterValues: { cancelledOn, reason: trimmed === "" ? null : trimmed },
      });
      return reversal;
    })();
  }

  /** The refunds paid on an opening customer credit, oldest first, cancelled ones included and marked. */
  public listOpeningCustomerCreditRefunds(creditId: string): readonly RefundRecord[] {
    return this.refundRecords("opening_customer_credit_refunds", "opening_customer_credit_id", creditId);
  }

  /** What is still left on an opening customer credit: the amount less refunds less live uses on invoices. */
  private openingCreditLeftPaise(creditId: string, amountPaise: number): number {
    const refunded = (this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_customer_credit_refunds WHERE opening_customer_credit_id = ? AND cancelled_on IS NULL")
      .get(creditId) as { total: number }).total;
    const applied = (this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_customer_credit_applications WHERE opening_customer_credit_id = ? AND reversed_on IS NULL")
      .get(creditId) as { total: number }).total;
    return amountPaise - refunded - applied;
  }

  /**
   * S22-3 (the QuickBooks way): use an opening customer credit on a LATER invoice of the same
   * customer, instead of paying it back. Dr CUSTOMER_CREDITS / Cr RECEIVABLES on the date it is used.
   * For the invoice this is a settlement exactly like a receipt, so it counts in invoiceSettledPaise
   * (it caps further receipts, keeps the invoice off the receivables list and blocks cancelling it).
   * The credit belongs to no project, so for a project's invoice the posting is split through
   * INTER_PROJECT_CLEARING (the S5-11 rule a credit note follows): CUSTOMER_CREDITS moves outside any
   * project, RECEIVABLES inside the invoice's project.
   */
  public applyOpeningCustomerCredit(input: {
    id: string;
    openingCustomerCreditId: string;
    invoiceId: string;
    amountPaise: number;
    appliedOn: string;
    /** Q12: confirm a date in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
  }): JournalEntry {
    return this.db.transaction(() => {
      const credit = this.db
        .prepare("SELECT id, business_id, customer_id, as_at, amount_paise, reversed_at FROM opening_customer_credits WHERE id = ?")
        .get(input.openingCustomerCreditId) as { id: string; business_id: string; customer_id: string; as_at: string; amount_paise: number; reversed_at: string | null } | undefined;
      if (credit === undefined) throw new RepositoryValidationError(`Opening customer credit ${input.openingCustomerCreditId} was not found.`);
      if (credit.reversed_at !== null) throw new RepositoryValidationError("A reversed opening credit cannot be used on an invoice.");
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("The credit used must be a whole number of paise above zero.");
      }
      const target = this.getInvoice(input.invoiceId);
      if (target.status !== "FINALIZED") throw new RepositoryValidationError("A credit can only be used on a finalized invoice.");
      if (target.paymentAccount !== "RECEIVABLES") throw new RepositoryValidationError("A credit can only be used on a receivable invoice.");
      if (target.customerId !== credit.customer_id) {
        throw new RepositoryValidationError("An opening credit can only be used on an invoice for the same customer.");
      }
      if (target.businessId !== credit.business_id) {
        throw new RepositoryValidationError("An opening credit can only be used on an invoice in the same business.");
      }
      this.assertMasterActive("customer", credit.customer_id, "use this opening credit");
      this.assertIsoDate("The date the credit is used", input.appliedOn);
      if (input.appliedOn <= credit.as_at) {
        throw new RepositoryValidationError(`The credit can only be used after the opening date (${readableDate(credit.as_at)}).`);
      }
      // The invoice's POSTED date (its own entry), as open-items reads it; invoice_date may be blank.
      const invoiceDate = (this.db
        .prepare("SELECT COALESCE((SELECT entry_date FROM journal_entries WHERE id = 'je-' || i.id), i.invoice_date) AS d FROM invoices i WHERE i.id = ?")
        .get(target.id) as { d: string | null }).d ?? this.invoiceEntryDate(target.id);
      if (input.appliedOn < invoiceDate) {
        throw new RepositoryValidationError(`A credit cannot be used before the invoice it settles (${readableDate(invoiceDate)}).`);
      }
      this.assertPostable(credit.business_id, input.appliedOn, input.confirmBackdatedMonth, "credit use", "record");
      if (this.db.prepare("SELECT 1 FROM opening_customer_credit_applications WHERE id = ?").get(input.id) !== undefined) {
        throw new RepositoryValidationError(`Credit use ${input.id} already exists.`);
      }
      const left = this.openingCreditLeftPaise(credit.id, credit.amount_paise);
      if (input.amountPaise > left) {
        throw new RepositoryValidationError(`Only ${formatRupees(left)} is left on this opening credit; using ${formatRupees(input.amountPaise)} exceeds it.`);
      }
      const owed = this.invoiceOutstandingPaise(target);
      if (input.amountPaise > owed) {
        throw new RepositoryValidationError(`Invoice ${target.number} only owes ${formatRupees(owed)}; using ${formatRupees(input.amountPaise)} would take it past settled.`);
      }
      const description = `Opening credit used on invoice ${target.number}`;
      const base = `je-opening-credit-apply-${input.id}`;
      let entry: JournalEntry;
      if (target.projectId === undefined || target.projectId === null) {
        entry = {
          id: base, sourceId: target.id, description, isReversal: false,
          lines: [
            { account: "CUSTOMER_CREDITS", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "RECEIVABLES", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        this.insertJournalEntry(entry, { businessId: credit.business_id, entryDate: input.appliedOn });
      } else {
        const sourceEntry: JournalEntry = {
          id: `${base}-source`, sourceId: target.id, description, isReversal: false,
          lines: [
            { account: "CUSTOMER_CREDITS", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "INTER_PROJECT_CLEARING", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        entry = {
          id: `${base}-target`, sourceId: target.id, description, isReversal: false,
          lines: [
            { account: "INTER_PROJECT_CLEARING", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "RECEIVABLES", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        this.insertJournalEntry(sourceEntry, { businessId: credit.business_id, entryDate: input.appliedOn });
        this.insertJournalEntry(entry, { businessId: credit.business_id, entryDate: input.appliedOn, ...projectDim(target.projectId) });
      }
      const now = new Date().toISOString();
      this.db
        .prepare(
          "INSERT INTO opening_customer_credit_applications (id, opening_customer_credit_id, invoice_id, amount_paise, applied_on, journal_entry_id, reversed_on, reversal_entry_id, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)",
        )
        .run(input.id, credit.id, target.id, input.amountPaise, input.appliedOn, entry.id, now);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_CREDIT_APPLIED",
        entityId: input.id,
        entityType: "opening_customer_credit_applications",
        occurredAt: now,
        afterValues: { openingCustomerCreditId: credit.id, invoiceId: target.id, amountPaise: input.amountPaise, appliedOn: input.appliedOn },
      });
      return entry;
    })();
  }

  /**
   * S22-3: undo a use of an opening credit. Correction by REVERSAL, never deletion: each posting is
   * negated on `reversedOn`, the row is marked, and the credit is free to use or refund again. The
   * invoice owes that amount again from the undo date; the month the credit was used never moves.
   */
  public unapplyOpeningCustomerCredit(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined }): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare(
          `SELECT a.id, a.applied_on, a.reversed_on, c.business_id, c.customer_id
             FROM opening_customer_credit_applications a JOIN opening_customer_credits c ON c.id = a.opening_customer_credit_id
            WHERE a.id = ?`,
        )
        .get(input.id) as { id: string; applied_on: string; reversed_on: string | null; business_id: string; customer_id: string } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`Credit use ${input.id} was not found.`);
      if (row.reversed_on !== null) throw new RepositoryValidationError(`This credit use was already undone on ${readableDate(row.reversed_on)}.`);
      this.assertMasterActive("customer", row.customer_id, "undo this credit use");
      this.assertIsoDate("The undo date", input.reversedOn);
      if (input.reversedOn < row.applied_on) {
        throw new RepositoryValidationError(`The undo date cannot be before the credit was used (${readableDate(row.applied_on)}).`);
      }
      this.assertPostable(row.business_id, input.reversedOn, input.confirmBackdatedMonth, "undo", "record");
      const base = `je-opening-credit-apply-${row.id}`;
      const entries = this.db
        .prepare("SELECT id, source_id, description, project_id FROM journal_entries WHERE id IN (?, ?, ?) ORDER BY rowid")
        .all(base, `${base}-source`, `${base}-target`) as Array<{ id: string; source_id: string; description: string; project_id: string | null }>;
      if (entries.length === 0) throw new RepositoryValidationError(`Credit use ${input.id} has no posting to undo.`);
      let main: JournalEntry | undefined;
      for (const e of entries) {
        const lines = this.db
          .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
          .all(e.id) as Array<{ account: string; debit_paise: number; credit_paise: number }>;
        const reversal: JournalEntry = {
          // Deliberately not ending "-reversal": the cash-view walk reads that suffix as a document's own cancellation.
          id: e.id.replace("je-opening-credit-apply-", "je-opening-credit-unapply-"),
          sourceId: e.source_id,
          description: `Undo: ${e.description}`,
          isReversal: true,
          lines: lines.map((l) => ({ account: l.account, debitPaise: l.credit_paise, creditPaise: l.debit_paise })),
        };
        this.insertJournalEntry(reversal, { businessId: row.business_id, entryDate: input.reversedOn, ...projectDim(e.project_id ?? undefined) });
        if (!e.id.endsWith("-source")) main = reversal;
      }
      const result = main as JournalEntry;
      this.db
        .prepare("UPDATE opening_customer_credit_applications SET reversed_on = ?, reversal_entry_id = ? WHERE id = ?")
        .run(input.reversedOn, result.id, row.id);
      appendAuditEvent(this.db, {
        action: "OPENING_CUSTOMER_CREDIT_UNAPPLIED",
        entityId: row.id,
        entityType: "opening_customer_credit_applications",
        occurredAt: new Date().toISOString(),
        beforeValues: { reversedOn: null },
        afterValues: { reversedOn: input.reversedOn },
      });
      return result;
    })();
  }

  public listOpeningCreditApplications(businessId: string): readonly OpeningCreditApplicationRecord[] {
    this.requireBusiness(businessId);
    return (
      this.db
        .prepare(
          `SELECT a.id, a.opening_customer_credit_id, a.invoice_id, a.amount_paise, a.applied_on, a.journal_entry_id, a.reversed_on, a.created_at
             FROM opening_customer_credit_applications a JOIN opening_customer_credits c ON c.id = a.opening_customer_credit_id
            WHERE c.business_id = ? ORDER BY a.applied_on, a.rowid`,
        )
        .all(businessId) as Array<{
        id: string; opening_customer_credit_id: string; invoice_id: string; amount_paise: number; applied_on: string;
        journal_entry_id: string; reversed_on: string | null; created_at: string;
      }>
    ).map((r) => ({
      id: r.id, openingCustomerCreditId: r.opening_customer_credit_id, invoiceId: r.invoice_id, amountPaise: r.amount_paise,
      appliedOn: r.applied_on, journalEntryId: r.journal_entry_id, reversedOn: r.reversed_on, createdAt: r.created_at,
    }));
  }

  public saveOpeningSupplierCredit(input: {
    id: string;
    businessId: string;
    supplierId: string;
    asAt: string;
    amountPaise: number;
    confirmBackdatedMonth?: boolean | undefined;
    confirmOpeningOverlap?: boolean | undefined;
  }): string {
    const { companyId } = this.requireBusinessCompany(input.businessId);
    this.assertIsoDate("The opening credit date", input.asAt);
    if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
      throw new RepositoryValidationError("An opening supplier credit must be a whole number of paise above zero.");
    }
    const supplier = this.db.prepare("SELECT company_id FROM suppliers WHERE id = ?").get(input.supplierId) as { company_id: string } | undefined;
    if (supplier === undefined) throw new RepositoryValidationError(`Supplier ${input.supplierId} was not found.`);
    if (supplier.company_id !== companyId) throw new RepositoryValidationError("That supplier belongs to another company.");
    this.assertMasterActive("supplier", input.supplierId, "enter an opening credit"); // FIX-4 RB-3
    if (this.db.prepare("SELECT 1 FROM opening_supplier_credits WHERE id = ?").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`Opening supplier credit ${input.id} already exists.`);
    }
    const live = this.db
      .prepare("SELECT id FROM opening_supplier_credits WHERE business_id = ? AND supplier_id = ? AND reversed_at IS NULL")
      .get(input.businessId, input.supplierId) as { id: string } | undefined;
    if (live !== undefined) {
      throw new RepositoryValidationError(
        `This supplier already has an opening credit (${live.id}). Reverse it first, then enter the corrected one.`,
      );
    }
    if (this.db.prepare("SELECT 1 FROM opening_supplier_balances WHERE business_id = ? AND supplier_id = ? AND reversed_at IS NULL").get(input.businessId, input.supplierId) !== undefined) {
      throw new RepositoryValidationError("This supplier already has an opening balance that we owe; a supplier is either owed or in debit at the opening date.");
    }
    this.assertOneOpeningDate(input.businessId, input.asAt);
    this.assertPostable(input.businessId, input.asAt, input.confirmBackdatedMonth, "opening credit", "save");
    this.assertNoOpeningOverlap(input.businessId, input.asAt, { supplierId: input.supplierId }, input.confirmOpeningOverlap);
    const journalEntryId = `je-opening-supplier-credit-${input.id}`;
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.insertJournalEntry(
        {
          id: journalEntryId,
          sourceId: input.id,
          sourceType: "OPENING_BALANCE",
          description: `Opening supplier credit as at ${input.asAt}`,
          isReversal: false,
          lines: [
            { account: "SUPPLIER_CREDITS", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: OPENING_BALANCE_EQUITY_CODE, debitPaise: 0, creditPaise: input.amountPaise },
          ],
        },
        { businessId: input.businessId, entryDate: input.asAt },
      );
      this.db
        .prepare(
          "INSERT INTO opening_supplier_credits (id, business_id, supplier_id, as_at, amount_paise, journal_entry_id, reversed_at, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, ?)",
        )
        .run(input.id, input.businessId, input.supplierId, input.asAt, input.amountPaise, journalEntryId, now);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_CREDIT_SAVED",
        entityId: input.id,
        entityType: "opening_supplier_credits",
        occurredAt: now,
        afterValues: { businessId: input.businessId, supplierId: input.supplierId, asAt: input.asAt, amountPaise: input.amountPaise },
      });
    })();
    return input.id;
  }

  public reverseOpeningSupplierCredit(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined }): JournalEntry {
    const header = this.db
      .prepare("SELECT id, business_id, as_at, journal_entry_id, reversed_at FROM opening_supplier_credits WHERE id = ?")
      .get(input.id) as { id: string; business_id: string; as_at: string; journal_entry_id: string; reversed_at: string | null } | undefined;
    if (header === undefined) throw new RepositoryValidationError(`Opening supplier credit ${input.id} was not found.`);
    if (header.reversed_at !== null) {
      throw new RepositoryValidationError(`This opening supplier credit has already been reversed on ${readableDate(header.reversed_at)}.`);
    }
    this.assertIsoDate("The reversal date", input.reversedOn);
    if (input.reversedOn < header.as_at) {
      throw new RepositoryValidationError(`The reversal date cannot be before the opening credit date ${readableDate(header.as_at)}.`);
    }
    this.assertPostable(header.business_id, input.reversedOn, input.confirmBackdatedMonth, "reversal", "record");
    if (this.db.prepare("SELECT 1 FROM opening_supplier_credit_receipts WHERE opening_supplier_credit_id = ? AND cancelled_on IS NULL").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`This opening supplier credit has receipts recorded against it, so it can no longer be reversed.`);
    }
    if (this.db.prepare("SELECT 1 FROM opening_supplier_credit_applications WHERE opening_supplier_credit_id = ? AND reversed_on IS NULL").get(input.id) !== undefined) {
      throw new RepositoryValidationError(`This opening supplier credit is used on a bill. Undo that first, then reverse the credit.`);
    }
    return this.db.transaction(() => {
      const reversal = this.reverseOpeningEntry(header.journal_entry_id, `je-opening-supplier-reversal-credit-${header.id}`, header.id, `Reversal of opening supplier credit as at ${header.as_at}`, header.business_id, input.reversedOn);
      this.db.prepare("UPDATE opening_supplier_credits SET reversed_at = ? WHERE id = ?").run(input.reversedOn, header.id);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_CREDIT_REVERSED",
        entityId: header.id,
        entityType: "opening_supplier_credits",
        occurredAt: new Date().toISOString(),
        beforeValues: { reversedAt: null },
        afterValues: { reversedAt: input.reversedOn },
      });
      return reversal;
    })();
  }

  public listOpeningSupplierCredits(businessId: string): readonly OpeningSupplierCreditRecord[] {
    this.requireBusiness(businessId);
    return (
      this.db
        .prepare(
          `SELECT id, business_id, supplier_id, as_at, amount_paise, journal_entry_id, reversed_at, created_at,
                  COALESCE((SELECT SUM(r.amount_paise) FROM opening_supplier_credit_receipts r WHERE r.opening_supplier_credit_id = c.id AND r.cancelled_on IS NULL), 0) AS received_paise,
                  COALESCE((SELECT SUM(a.amount_paise) FROM opening_supplier_credit_applications a
                             WHERE a.opening_supplier_credit_id = c.id AND a.reversed_on IS NULL), 0) AS applied_paise
             FROM opening_supplier_credits c WHERE business_id = ? ORDER BY created_at, rowid`,
        )
        .all(businessId) as Array<{
        id: string; business_id: string; supplier_id: string; as_at: string; amount_paise: number;
        journal_entry_id: string; reversed_at: string | null; created_at: string; received_paise: number; applied_paise: number;
      }>
    ).map((r) => ({
      id: r.id, businessId: r.business_id, supplierId: r.supplier_id, asAt: r.as_at, amountPaise: r.amount_paise,
      journalEntryId: r.journal_entry_id, reversedAt: r.reversed_at, createdAt: r.created_at, receivedPaise: r.received_paise,
      appliedPaise: r.applied_paise,
      outstandingPaise: r.reversed_at === null ? r.amount_paise - r.received_paise - r.applied_paise : 0,
    }));
  }

  /**
   * A2 - cancel an opening supplier-credit receipt by reversal. The money goes back to being owed to us by the supplier.
   * The row and its entry stay; a reversing entry is posted beside it dated TODAY (as cancelPayment).
   * The entry carries no project, as the original carries none.
   */
  public cancelOpeningSupplierCreditReceipt(receiptId: string, reason?: string): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare("SELECT id, opening_supplier_credit_id, received_on, journal_entry_id, cancelled_on FROM opening_supplier_credit_receipts WHERE id = ?")
        .get(receiptId) as { id: string; opening_supplier_credit_id: string; received_on: string; journal_entry_id: string; cancelled_on: string | null } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`No receipt ${receiptId}.`);
      if (row.cancelled_on !== null) {
        throw new RepositoryValidationError(`This receipt was already cancelled on ${readableDate(row.cancelled_on)}.`);
      }
      const credit = this.db
        .prepare("SELECT id, business_id, supplier_id FROM opening_supplier_credits WHERE id = ?")
        .get(row.opening_supplier_credit_id) as { id: string; business_id: string; supplier_id: string };
      this.assertMasterActive("supplier", credit.supplier_id, "cancel this receipt");
      const originalId = row.journal_entry_id;
      assertNotOnBankLine(this.db, originalId, "This receipt");
      const cancelledOn = this.today();
      if (cancelledOn < row.received_on) {
        throw new RepositoryValidationError(`This receipt is dated ${readableDate(row.received_on)}; it can be cancelled from that date.`);
      }
      assertPeriodOpen(this.db, credit.business_id, cancelledOn);
      const reversal: JournalEntry = {
        ...this.reversalOfPostedEntry(
          originalId, `${originalId}-reversal`, credit.id, `Cancellation of receipt against opening supplier credit ${credit.id}`,
        ),
        sourceType: "OPENING_BALANCE",
      };
      this.insertJournalEntry(reversal, { businessId: credit.business_id, entryDate: cancelledOn });
      const trimmed = reason === undefined ? "" : reason.trim();
      this.db
        .prepare("UPDATE opening_supplier_credit_receipts SET cancelled_on = ?, cancellation_reason = ?, reversal_entry_id = ? WHERE id = ?")
        .run(cancelledOn, trimmed === "" ? null : trimmed, reversal.id, row.id);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_CREDIT_RECEIPT_CANCELLED",
        entityId: row.id,
        entityType: "opening_supplier_credit_receipts",
        occurredAt: new Date().toISOString(),
        beforeValues: { cancelledOn: null },
        afterValues: { cancelledOn, reason: trimmed === "" ? null : trimmed },
      });
      return reversal;
    })();
  }

  /** The receipts paid on an opening supplier credit, oldest first, cancelled ones included and marked. */
  public listOpeningSupplierCreditReceipts(creditId: string): readonly RefundRecord[] {
    return this.refundRecords("opening_supplier_credit_receipts", "opening_supplier_credit_id", creditId, "received_on");
  }

  /** What is still left on an opening supplier credit: the amount less receipts less live uses on bills. */
  private openingSupplierCreditLeftPaise(creditId: string, amountPaise: number): number {
    const received = (this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_supplier_credit_receipts WHERE opening_supplier_credit_id = ? AND cancelled_on IS NULL")
      .get(creditId) as { total: number }).total;
    const applied = (this.db
      .prepare("SELECT COALESCE(SUM(amount_paise), 0) AS total FROM opening_supplier_credit_applications WHERE opening_supplier_credit_id = ? AND reversed_on IS NULL")
      .get(creditId) as { total: number }).total;
    return amountPaise - received - applied;
  }

  /**
   * S23-1 (the supplier mirror of S22-3): use an opening supplier credit on a LATER purchase bill of the
   * same supplier. Dr PAYABLES / Cr SUPPLIER_CREDITS on the date it is used. Bills only, not expenses.
   * For the bill this is a settlement exactly like a supplier payment, so it counts in paidPaise (it caps
   * further payments, keeps the bill off the payables list and blocks cancelling it). The credit belongs to
   * no project, so for a project's bill the posting is split through INTER_PROJECT_CLEARING: SUPPLIER_CREDITS moves
   * outside any project, PAYABLES inside the bill's project.
   */
  public applyOpeningSupplierCredit(input: {
    id: string;
    openingSupplierCreditId: string;
    billId: string;
    amountPaise: number;
    appliedOn: string;
    /** Q12: confirm a date in an earlier month than today changes figures already reported. */
    confirmBackdatedMonth?: boolean | undefined;
  }): JournalEntry {
    return this.db.transaction(() => {
      const credit = this.db
        .prepare("SELECT id, business_id, supplier_id, as_at, amount_paise, reversed_at FROM opening_supplier_credits WHERE id = ?")
        .get(input.openingSupplierCreditId) as { id: string; business_id: string; supplier_id: string; as_at: string; amount_paise: number; reversed_at: string | null } | undefined;
      if (credit === undefined) throw new RepositoryValidationError(`Opening supplier credit ${input.openingSupplierCreditId} was not found.`);
      if (credit.reversed_at !== null) throw new RepositoryValidationError("A reversed opening credit cannot be used on a bill.");
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("The credit used must be a whole number of paise above zero.");
      }
      const target = this.getPurchaseBill(input.billId);
      if (target.status !== "FINALIZED") throw new RepositoryValidationError("A credit can only be used on a finalized bill.");
      if (target.paymentAccount !== "PAYABLES") throw new RepositoryValidationError("A credit can only be used on a bill payable later.");
      if (target.supplierId !== credit.supplier_id) {
        throw new RepositoryValidationError("An opening credit can only be used on a bill from the same supplier.");
      }
      if (target.businessId !== credit.business_id) {
        throw new RepositoryValidationError("An opening credit can only be used on a bill in the same business.");
      }
      this.assertMasterActive("supplier", credit.supplier_id, "use this opening credit");
      this.assertIsoDate("The date the credit is used", input.appliedOn);
      if (input.appliedOn <= credit.as_at) {
        throw new RepositoryValidationError(`The credit can only be used after the opening date (${readableDate(credit.as_at)}).`);
      }
      // The bill's POSTED date (its own entry); bill_date is the fallback.
      const billDate = (this.db
        .prepare("SELECT COALESCE((SELECT entry_date FROM journal_entries WHERE id = 'je-bill-' || b.id), b.bill_date) AS d FROM purchase_bills b WHERE b.id = ?")
        .get(target.id) as { d: string }).d;
      if (input.appliedOn < billDate) {
        throw new RepositoryValidationError(`A credit cannot be used before the bill it settles (${readableDate(billDate)}).`);
      }
      this.assertPostable(credit.business_id, input.appliedOn, input.confirmBackdatedMonth, "credit use", "record");
      if (this.db.prepare("SELECT 1 FROM opening_supplier_credit_applications WHERE id = ?").get(input.id) !== undefined) {
        throw new RepositoryValidationError(`Credit use ${input.id} already exists.`);
      }
      const left = this.openingSupplierCreditLeftPaise(credit.id, credit.amount_paise);
      if (input.amountPaise > left) {
        throw new RepositoryValidationError(`Only ${formatRupees(left)} is left on this opening credit; using ${formatRupees(input.amountPaise)} exceeds it.`);
      }
      const owed = target.totalPaise - this.billReturnedPaise(target) - target.paidPaise;
      if (input.amountPaise > owed) {
        throw new RepositoryValidationError(`Bill ${target.number} only owes ${formatRupees(owed)}; using ${formatRupees(input.amountPaise)} would take it past settled.`);
      }
      const description = `Opening credit used on bill ${target.number}`;
      const base = `je-opening-supplier-credit-apply-${input.id}`;
      let entry: JournalEntry;
      if (target.projectId === undefined || target.projectId === null) {
        entry = {
          id: base, sourceId: target.id, sourceType: "PURCHASE_BILL", description, isReversal: false,
          lines: [
            { account: "PAYABLES", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "SUPPLIER_CREDITS", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        this.insertJournalEntry(entry, { businessId: credit.business_id, entryDate: input.appliedOn });
      } else {
        const sourceEntry: JournalEntry = {
          id: `${base}-source`, sourceId: target.id, sourceType: "PURCHASE_BILL", description, isReversal: false,
          lines: [
            { account: "INTER_PROJECT_CLEARING", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "SUPPLIER_CREDITS", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        entry = {
          id: `${base}-target`, sourceId: target.id, sourceType: "PURCHASE_BILL", description, isReversal: false,
          lines: [
            { account: "PAYABLES", debitPaise: input.amountPaise, creditPaise: 0 },
            { account: "INTER_PROJECT_CLEARING", debitPaise: 0, creditPaise: input.amountPaise },
          ],
        };
        this.insertJournalEntry(sourceEntry, { businessId: credit.business_id, entryDate: input.appliedOn });
        this.insertJournalEntry(entry, { businessId: credit.business_id, entryDate: input.appliedOn, ...projectDim(target.projectId) });
      }
      const now = new Date().toISOString();
      this.db
        .prepare(
          "INSERT INTO opening_supplier_credit_applications (id, opening_supplier_credit_id, bill_id, amount_paise, applied_on, journal_entry_id, reversed_on, reversal_entry_id, created_at) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?)",
        )
        .run(input.id, credit.id, target.id, input.amountPaise, input.appliedOn, entry.id, now);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_CREDIT_APPLIED",
        entityId: input.id,
        entityType: "opening_supplier_credit_applications",
        occurredAt: now,
        afterValues: { openingSupplierCreditId: credit.id, billId: target.id, amountPaise: input.amountPaise, appliedOn: input.appliedOn },
      });
      return entry;
    })();
  }

  /**
   * S23-1: undo a use of an opening supplier credit. Correction by REVERSAL, never deletion: each posting is
   * negated on `reversedOn`, the row is marked, and the credit is free to use or receive again. The bill
   * owes that amount again from the undo date; the month the credit was used never moves.
   */
  public unapplyOpeningSupplierCredit(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean | undefined }): JournalEntry {
    return this.db.transaction(() => {
      const row = this.db
        .prepare(
          `SELECT a.id, a.applied_on, a.reversed_on, c.business_id, c.supplier_id
             FROM opening_supplier_credit_applications a JOIN opening_supplier_credits c ON c.id = a.opening_supplier_credit_id
            WHERE a.id = ?`,
        )
        .get(input.id) as { id: string; applied_on: string; reversed_on: string | null; business_id: string; supplier_id: string } | undefined;
      if (row === undefined) throw new RepositoryValidationError(`Credit use ${input.id} was not found.`);
      if (row.reversed_on !== null) throw new RepositoryValidationError(`This credit use was already undone on ${readableDate(row.reversed_on)}.`);
      this.assertMasterActive("supplier", row.supplier_id, "undo this credit use");
      this.assertIsoDate("The undo date", input.reversedOn);
      if (input.reversedOn < row.applied_on) {
        throw new RepositoryValidationError(`The undo date cannot be before the credit was used (${readableDate(row.applied_on)}).`);
      }
      this.assertPostable(row.business_id, input.reversedOn, input.confirmBackdatedMonth, "undo", "record");
      const base = `je-opening-supplier-credit-apply-${row.id}`;
      const entries = this.db
        .prepare("SELECT id, source_id, description, project_id FROM journal_entries WHERE id IN (?, ?, ?) ORDER BY rowid")
        .all(base, `${base}-source`, `${base}-target`) as Array<{ id: string; source_id: string; description: string; project_id: string | null }>;
      if (entries.length === 0) throw new RepositoryValidationError(`Credit use ${input.id} has no posting to undo.`);
      let main: JournalEntry | undefined;
      for (const e of entries) {
        const lines = this.db
          .prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY id")
          .all(e.id) as Array<{ account: string; debit_paise: number; credit_paise: number }>;
        const reversal: JournalEntry = {
          // Deliberately not ending "-reversal": the cash-view walk reads that suffix as a document's own cancellation.
          id: e.id.replace("je-opening-supplier-credit-apply-", "je-opening-supplier-credit-unapply-"),
          sourceId: e.source_id,
          sourceType: "PURCHASE_BILL",
          description: `Undo: ${e.description}`,
          isReversal: true,
          lines: lines.map((l) => ({ account: l.account, debitPaise: l.credit_paise, creditPaise: l.debit_paise })),
        };
        this.insertJournalEntry(reversal, { businessId: row.business_id, entryDate: input.reversedOn, ...projectDim(e.project_id ?? undefined) });
        if (!e.id.endsWith("-source")) main = reversal;
      }
      const result = main as JournalEntry;
      this.db
        .prepare("UPDATE opening_supplier_credit_applications SET reversed_on = ?, reversal_entry_id = ? WHERE id = ?")
        .run(input.reversedOn, result.id, row.id);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_CREDIT_UNAPPLIED",
        entityId: row.id,
        entityType: "opening_supplier_credit_applications",
        occurredAt: new Date().toISOString(),
        beforeValues: { reversedOn: null },
        afterValues: { reversedOn: input.reversedOn },
      });
      return result;
    })();
  }

  public listOpeningSupplierCreditApplications(businessId: string): readonly OpeningSupplierCreditApplicationRecord[] {
    this.requireBusiness(businessId);
    return (
      this.db
        .prepare(
          `SELECT a.id, a.opening_supplier_credit_id, a.bill_id, a.amount_paise, a.applied_on, a.journal_entry_id, a.reversed_on, a.created_at
             FROM opening_supplier_credit_applications a JOIN opening_supplier_credits c ON c.id = a.opening_supplier_credit_id
            WHERE c.business_id = ? ORDER BY a.applied_on, a.rowid`,
        )
        .all(businessId) as Array<{
        id: string; opening_supplier_credit_id: string; bill_id: string; amount_paise: number; applied_on: string;
        journal_entry_id: string; reversed_on: string | null; created_at: string;
      }>
    ).map((r) => ({
      id: r.id, openingSupplierCreditId: r.opening_supplier_credit_id, billId: r.bill_id, amountPaise: r.amount_paise,
      appliedOn: r.applied_on, journalEntryId: r.journal_entry_id, reversedOn: r.reversed_on, createdAt: r.created_at,
    }));
  }

  /** Dr the money account the user picked / Cr SUPPLIER_CREDITS, dated `receivedOn`. Never income. */
  public receiveOpeningSupplierCredit(input: {
    id: string;
    openingSupplierCreditId: string;
    amountPaise: number;
    receivedOn: string;
    confirmBackdatedMonth?: boolean | undefined;
    /** The old CASH | BANK choice; still accepted. Same as `moneyAccount`; the two must agree. */
    paymentAccount?: "CASH" | "BANK" | undefined;
  } & MoneyFieldsInput): JournalEntry {
    return this.db.transaction(() => {
      const credit = this.db
        .prepare("SELECT id, business_id, as_at, amount_paise, reversed_at FROM opening_supplier_credits WHERE id = ?")
        .get(input.openingSupplierCreditId) as { id: string; business_id: string; as_at: string; amount_paise: number; reversed_at: string | null } | undefined;
      if (credit === undefined) throw new RepositoryValidationError(`Opening supplier credit ${input.openingSupplierCreditId} was not found.`);
      if (credit.reversed_at !== null) throw new RepositoryValidationError("A reversed opening credit cannot be received.");
      if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
        throw new RepositoryValidationError("A receipt must be a whole number of paise above zero.");
      }
      // S21-2: no suggested account. The money is recorded into the account it really reached.
      if (input.moneyAccount === undefined && input.paymentAccount === undefined) {
        throw new RepositoryValidationError("Pick the account the money was received into.");
      }
      const money = resolveMoneyFields(this.db, this.requireBusinessCompany(credit.business_id).companyId, input, input.paymentAccount);
      this.assertIsoDate("The receipt date", input.receivedOn);
      if (input.receivedOn <= credit.as_at) {
        throw new RepositoryValidationError(`This receipt is dated on or before the opening date (${readableDate(credit.as_at)}), so it is already included in the opening credit.`);
      }
      this.assertPostable(credit.business_id, input.receivedOn, input.confirmBackdatedMonth, "receipt", "record");
      if (this.db.prepare("SELECT 1 FROM opening_supplier_credit_receipts WHERE id = ?").get(input.id) !== undefined) {
        throw new RepositoryValidationError(`Receipt ${input.id} already exists.`);
      }
      const outstanding = this.openingSupplierCreditLeftPaise(credit.id, credit.amount_paise);
      if (input.amountPaise > outstanding) {
        throw new RepositoryValidationError(
          `Only ${formatRupees(outstanding)} is outstanding on this opening credit; a receipt of ${formatRupees(input.amountPaise)} exceeds it.`,
        );
      }
      const entry: JournalEntry = {
        id: `je-opening-credit-receipt-${input.id}`,
        sourceId: credit.id,
        sourceType: "OPENING_BALANCE",
        description: `Receipt against opening supplier credit ${credit.id}`,
        isReversal: false,
        lines: [
          { account: money.moneyAccount, debitPaise: input.amountPaise, creditPaise: 0 },
          { account: "SUPPLIER_CREDITS", debitPaise: 0, creditPaise: input.amountPaise },
        ],
      };
      const now = new Date().toISOString();
      this.insertJournalEntry(entry, { businessId: credit.business_id, entryDate: input.receivedOn });
      this.db
        .prepare(
          "INSERT INTO opening_supplier_credit_receipts (id, opening_supplier_credit_id, amount_paise, received_on, money_account, payment_mode, payment_reference, journal_entry_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(input.id, credit.id, input.amountPaise, input.receivedOn, money.moneyAccount, money.paymentMode, money.paymentReference, entry.id, now);
      appendAuditEvent(this.db, {
        action: "OPENING_SUPPLIER_CREDIT_RECEIVED",
        entityId: input.id,
        entityType: "opening_supplier_credit_receipts",
        occurredAt: now,
        afterValues: { openingSupplierCreditId: credit.id, amountPaise: input.amountPaise, receivedOn: input.receivedOn, moneyAccount: money.moneyAccount, paymentMode: money.paymentMode, paymentReference: money.paymentReference },
      });
      return entry;
    })();
  }

  /**
   * THE SHARED OPEN-ITEMS QUERY - the single definition of "what a customer still owes".
   *
   * Returns a business's (or everyone's) open items, invoices AND opening balances together, as
   * uniform rows. getReceivables reads it, and R7's ageing, customer statements and customer-balance
   * detail reports must read it too rather than re-deriving settlement from `payments`, which would
   * let a report and the ledger disagree. Only items with something outstanding are returned.
   */
  public getOpenCustomerItems(filter: { businessId?: string; customerId?: string } = {}): readonly OpenCustomerItem[] {
    return this.openCustomerItemRows(filter).map((row) => ({
      documentId: row.documentId,
      kind: row.kind,
      date: row.date,
      totalPaise: row.totalPaise,
      settledPaise: row.settledPaise,
      outstandingPaise: row.outstandingPaise,
      customerId: row.customerId,
      businessId: row.businessId,
    }));
  }

  /**
   * The same rows with the invoice-only detail getReceivables still shows. One query, two shapes.
   * The query itself now lives in `open-items.ts` so the customer reports can read it too; see the
   * note there. This is a pass-through and nothing about the rows changed when it moved.
   */
  private openCustomerItemRows(filter: { businessId?: string; customerId?: string; projectId?: string }): OpenCustomerItemRow[] {
    return openCustomerItemRows(this.db, filter);
  }

  /** The supplier mirror of getOpenCustomerItems: bills, expenses on credit, and opening balances. */
  public getOpenSupplierItems(filter: { businessId?: string; supplierId?: string } = {}): readonly OpenSupplierItem[] {
    return this.openSupplierItemRows(filter).map((row) => ({
      documentId: row.documentId,
      kind: row.kind,
      date: row.date,
      totalPaise: row.totalPaise,
      settledPaise: row.settledPaise,
      outstandingPaise: row.outstandingPaise,
      supplierId: row.supplierId,
      businessId: row.businessId,
    }));
  }

  private openSupplierItemRows(filter: { businessId?: string; supplierId?: string }): Array<OpenSupplierItem & { readonly number: string }> {
    const items: Array<OpenSupplierItem & { readonly number: string }> = [];
    for (const bill of this.listPurchaseBills({ status: "FINALIZED" })) {
      if (bill.paymentAccount !== "PAYABLES" || bill.beforeOpening) continue; // F: history is never owed
      const returnedPaise = this.billReturnedPaise(bill); // D2: purchase returns lower what is still owed
      items.push({
        documentId: bill.id, kind: "BILL", date: bill.billDate, totalPaise: bill.totalPaise, settledPaise: bill.paidPaise + returnedPaise,
        outstandingPaise: bill.totalPaise - returnedPaise - bill.paidPaise, supplierId: bill.supplierId, businessId: bill.businessId, number: bill.number,
      });
    }
    for (const expense of this.listExpenses({ status: "FINALIZED" })) {
      if (expense.paymentAccount !== "PAYABLES" || expense.supplierId === null || expense.beforeOpening) continue; // F
      items.push({
        documentId: expense.id, kind: "EXPENSE", date: expense.expenseDate, totalPaise: expense.totalPaise, settledPaise: expense.paidPaise,
        outstandingPaise: expense.totalPaise - expense.paidPaise, supplierId: expense.supplierId, businessId: expense.businessId, number: expense.number,
      });
    }
    for (
      const b of this.db
        .prepare(
          `SELECT b.id, b.business_id, b.supplier_id, b.as_at, b.amount_paise,
                  COALESCE((SELECT SUM(s.amount_paise) FROM opening_balance_settlements s WHERE s.opening_supplier_balance_id = b.id), 0) AS paid_paise
             FROM opening_supplier_balances b WHERE b.reversed_at IS NULL ORDER BY b.created_at, b.rowid`,
        )
        .all() as Array<{ id: string; business_id: string; supplier_id: string; as_at: string; amount_paise: number; paid_paise: number }>
    ) {
      items.push({
        documentId: b.id, kind: "OPENING", date: b.as_at, totalPaise: b.amount_paise, settledPaise: b.paid_paise,
        outstandingPaise: b.amount_paise - b.paid_paise, supplierId: b.supplier_id, businessId: b.business_id, number: "Opening balance",
      });
    }
    return items.filter(
      (item) =>
        item.outstandingPaise > 0 &&
        (filter.businessId === undefined || item.businessId === filter.businessId) &&
        (filter.supplierId === undefined || item.supplierId === filter.supplierId),
    );
  }

  private requireBusiness(businessId: string): void {
    if (this.db.prepare("SELECT 1 FROM businesses WHERE id = ?").get(businessId) === undefined) {
      throw new RepositoryValidationError(`Business ${businessId} was not found.`);
    }
  }

  // ---------------------------------------------------------------------------
  // Chart of accounts (decision S2-1). The account-creation PAGE is UI and is deferred with all
  // other UI; this is the backend it will sit on. Every change is audited, because the chart
  // decides which report line a figure lands on.
  // ---------------------------------------------------------------------------

  public listAccounts(filter: { companyId?: string; includeInactive?: boolean } = {}): readonly ChartAccount[] {
    // A company sees its OWN accounts plus the shared system ones (company_id NULL).
    const conditions: string[] = [];
    const params: string[] = [];
    if (filter.companyId !== undefined) {
      conditions.push("(company_id IS NULL OR company_id = ?)");
      params.push(filter.companyId);
    }
    if (filter.includeInactive !== true) conditions.push("active = 1");
    const where = conditions.length === 0 ? "" : `WHERE ${conditions.join(" AND ")}`;
    const rows = this.db
      .prepare(`SELECT code, company_id, name, type, role, parent_code, active FROM chart_accounts ${where} ORDER BY type, code`)
      .all(...params) as Array<{
      code: string; company_id: string | null; name: string; type: AccountType;
      role: AccountRole | null; parent_code: string | null; active: number;
    }>;
    return rows.map((row) => ({
      code: row.code,
      companyId: row.company_id,
      name: row.name,
      type: row.type,
      role: row.role,
      parentCode: row.parent_code,
      active: row.active === 1,
      system: row.company_id === null,
    }));
  }

  /** P10-Q4: the stored cash-flow section per account code (accounts with none are absent). Read-only. */
  public accountCashFlowSections(): ReadonlyMap<string, "OPERATING" | "INVESTING" | "FINANCING"> {
    const rows = this.db
      .prepare("SELECT code, cash_flow_section FROM chart_accounts WHERE cash_flow_section IS NOT NULL")
      .all() as Array<{ code: string; cash_flow_section: "OPERATING" | "INVESTING" | "FINANCING" }>;
    return new Map(rows.map((row) => [row.code, row.cash_flow_section]));
  }

  public getAccount(code: string): ChartAccount {
    const account = this.listAccounts({ includeInactive: true }).find((a) => a.code === code);
    if (account === undefined) throw new RepositoryValidationError(`Account ${code} was not found.`);
    return account;
  }

  /**
   * Creates a USER account. Three things are deliberately not on offer:
   *  - a `role`: control accounts (cash, bank, receivables, payables, inventory, GST) are the
   *    engine's own and cannot be user-created (S2-1);
   *  - a normal side or a cash-view/cash-flow treatment: all three DERIVE from the class;
   *  - a company_id of NULL: only the migration seeds system accounts.
   */
  public createAccount(input: { companyId: string; code: string; name: string; type: AccountType; parentCode?: string }): string {
    this.requireCompany(input.companyId);
    const code = input.code.trim().toUpperCase();
    // A code is an identifier, not prose: it ends up in SQL, in reports and in exports.
    if (!/^[A-Z][A-Z0-9_]{1,39}$/.test(code)) {
      throw new RepositoryValidationError(
        "An account code must be 2 to 40 characters, start with a letter, and use only letters, numbers and underscores.",
      );
    }
    const name = input.name.trim();
    if (name === "") throw new RepositoryValidationError("An account needs a name.");
    if (!(ACCOUNT_TYPES as readonly string[]).includes(input.type)) {
      throw new RepositoryValidationError(`An account class must be one of ${ACCOUNT_TYPES.join(", ")}.`);
    }
    if (code === "RETAINED_EARNINGS") {
      throw new RepositoryValidationError(
        "RETAINED_EARNINGS is derived by the Balance Sheet from income less expenses and cannot be an account.",
      );
    }
    const existing = this.db.prepare("SELECT company_id FROM chart_accounts WHERE code = ?").get(code) as { company_id: string | null } | undefined;
    if (existing !== undefined) {
      throw new RepositoryValidationError(
        existing.company_id === null
          ? `${code} is a built-in account and already exists.`
          : `An account with the code ${code} already exists.`,
      );
    }
    if (input.parentCode !== undefined) {
      const parent = this.db.prepare("SELECT type, company_id FROM chart_accounts WHERE code = ?").get(input.parentCode) as
        | { type: AccountType; company_id: string | null }
        | undefined;
      if (parent === undefined) throw new RepositoryValidationError(`Parent account ${input.parentCode} was not found.`);
      // A sub-account that reports in a different section from its parent would make the tree lie.
      if (parent.type !== input.type) {
        throw new RepositoryValidationError(
          `A sub-account of ${input.parentCode} must be classed ${parent.type}, not ${input.type}.`,
        );
      }
      if (parent.company_id !== null && parent.company_id !== input.companyId) {
        throw new RepositoryValidationError(`Parent account ${input.parentCode} belongs to another company.`);
      }
    }
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db
        .prepare(
          "INSERT INTO chart_accounts (code, company_id, name, type, role, parent_code, active, created_at, updated_at) VALUES (?, ?, ?, ?, NULL, ?, 1, ?, ?)",
        )
        .run(code, input.companyId, name, input.type, input.parentCode ?? null, now, now);
      appendAuditEvent(this.db, {
        action: "ACCOUNT_CREATED",
        entityId: code,
        entityType: "chart_account",
        companyId: input.companyId,
        occurredAt: now,
        afterValues: { code, name, type: input.type, parentCode: input.parentCode ?? null, active: true },
      });
    })();
    return code;
  }

  /** Renames an account. The CODE never changes - that is what "rename anytime" can safely mean. */
  public renameAccount(code: string, name: string): void {
    const account = this.getAccount(code);
    this.assertMasterActive("account", code, "rename it");
    const trimmed = name.trim();
    if (trimmed === "") throw new RepositoryValidationError("An account needs a name.");
    const now = new Date().toISOString();
    this.db.transaction(() => {
      this.db.prepare("UPDATE chart_accounts SET name = ?, updated_at = ? WHERE code = ?").run(trimmed, now, code);
      appendAuditEvent(this.db, {
        action: "ACCOUNT_RENAMED",
        entityId: code,
        entityType: "chart_account",
        ...(account.companyId === null ? {} : { companyId: account.companyId }),
        occurredAt: now,
        beforeValues: { name: account.name },
        afterValues: { name: trimmed },
      });
    })();
  }

  /**
   * Deactivates or reactivates an account. Never a delete: posted history must keep its account,
   * and the v9 trigger refuses a delete outright. A control account cannot be switched off - the
   * engine posts to it whether the user wants it on the list or not.
   */
  public setAccountActive(code: string, active: boolean, options: { readonly reason?: string | undefined } = {}): void {
    this.setMasterActive("account", code, active, options);
  }

  private getOriginalJournalEntry(invoiceId: string): JournalEntry {
    const row = this.db
      .prepare(
        "SELECT id, source_id, description, is_reversal FROM journal_entries WHERE source_id = ? AND is_reversal = 0",
      )
      .get(invoiceId) as JournalEntryRow | undefined;
    if (row === undefined) {
      throw new Error(`Original journal entry for invoice ${invoiceId} was not found.`);
    }

    return this.getJournalEntry(row);
  }

  private getJournalEntry(row: JournalEntryRow): JournalEntry {
    const lines = this.db
      .prepare(
        "SELECT account, debit_paise, credit_paise, tax_rate_basis_points FROM journal_lines WHERE journal_entry_id = ? ORDER BY id",
      )
      .all(row.id) as JournalLineRow[];
    return {
      id: row.id,
      sourceId: row.source_id,
      description: row.description,
      isReversal: row.is_reversal === 1,
      lines: lines.map((line) => withRateTag({
        account: line.account,
        debitPaise: line.debit_paise,
        creditPaise: line.credit_paise,
      }, line.tax_rate_basis_points)),
    };
  }
}
