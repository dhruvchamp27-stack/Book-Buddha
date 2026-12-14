/**
 * Exports (R10-B): turns the books into plain tables that open in a spreadsheet and that the
 * importer can read back.
 *
 * Every dataset is `{ columns, rows }` where every cell is already a display STRING. Money is stored
 * as whole paise (integers) and written as rupees with two decimals, no grouping, by integer
 * arithmetic only (`1234.50`, `-12.00`) - never through a float. Dates are ISO (YYYY-MM-DD).
 *
 * Datasets and their headers (the customer / supplier / item / invoice headers are FIXED: they are
 * the importer's labels and must not change):
 *
 * - customers:  Name, Email, Phone, Phone 2, Classification, GSTIN, Website, Billing address,
 *               Shipping address, Notes, Customer number, Active
 * - suppliers:  the same minus Customer number
 * - items:      Name, Unit, Track stock, Description, Selling price, Cost price, MRP, Reorder level, Active
 * - invoices:   Number, Invoice date, Due date, Customer, Status, Item, Description, Quantity,
 *               Unit price, Discount, Extra charge, Tax type, Tax rate, Project, Notes
 *               (one row per LINE; the header fields repeat on every line of the same invoice)
 * - credit-notes:      Number, Credit note date, Invoice number, Customer, Status, Reason, Item,
 *                      Description, Quantity, Unit price   (one row per line)
 * - payments:          Payment ID, Invoice number, Customer, Paid on, Amount, Account, Status,
 *                      Cancelled on, Cancellation reason
 * - purchase-bills:    Number, Supplier invoice number, Bill date, Due date, Supplier, Status, Item,
 *                      Description, Quantity, Unit price, Discount, Extra charge, Tax type, Tax rate,
 *                      Payment account, Project, Notes   (one row per line)
 * - supplier-payments: Payment ID, Supplier, Bill number, Paid on, Amount, Account, Status,
 *                      Cancelled on, Cancellation reason
 * - stock-movements:   Date, Item, Movement type, Quantity change, Unit cost, Value, Source ID, Project
 * - journal-entries:   Entry date, Entry ID, Source type, Source ID, Description, Reversal, Account,
 *                      Debit, Credit  (one row per journal line, in entry-date order)
 * - trial-balance:     Account, Debit, Credit  (balances, one row per account)
 * Report datasets (Q18), flattened one row per line with totals as labelled rows, each taking its
 * /reports route's filters as query parameters (businessId, projectId, customerId, itemId, fromDate,
 * toDate, asAtDate, basis - see REPORT_PARAMS):
 * - profit-and-loss:   Section, Account, Debit, Credit, Amount
 * - balance-sheet:     Section, Account, Debit, Credit, Amount
 * - customer-statement:        Customer, Date, Type, Reference, Reversal, Amount, Balance  (customerId required)
 * - customer-balance-detail:   Customer, Kind, Number, Date, Due date, Project, Total, Settled, Outstanding
 * - collections:       As at, Customer, Email, Phone, Phone 2, Kind, Number, Date, Due on, Due date basis,
 *                      Days overdue, Project, Total, Outstanding
 * - stock-ageing:      As at, Item, Unit, then quantity and value per age band, Quantity, Value
 * - inventory-valuation-detail: As at, Item, Unit, Received on, Date basis, Age days, Quantity, Unit cost, Value, Source ID
 * - item-profitability:        Item, Unit, Net quantity, Net sales, Cost of goods sold, Gross margin
 *
 * Scope: `companyId` / `businessId` narrow every dataset. The journal comes from the general ledger
 * (Entry date is the business date, not the time it was written) and is filtered by business; a
 * company scope is all of that company's businesses. The trial balance honours `businessId` only
 * (the repository's own filter).
 *
 * CSV: UTF-8 with a BOM, CRLF line ends, RFC 4180 quoting. A TEXT cell that begins with `=`, `+`,
 * `-`, `@`, tab or CR gets a leading `'` so a spreadsheet never runs it as a formula; numeric and
 * date columns are never touched (a legitimate `-12.00` stays `-12.00`). JSON carries the same
 * columns and the same strings but is NOT prefixed: it is for programs, which do not execute formulas,
 * and it stays exactly what is in the books.
 */
import { getCashFlow } from "../database/cash-flow.js";
import { subscriptionReconciliation } from "../subscriptions/reconciliation.js";
import {
  getBalanceSheetColumns, getProfitAndLossColumns, getTrialBalanceColumns, listParam,
  type AsAtColumnsBy, type AsAtCompare, type PercentMode, type PnlColumnsBy, type PnlCompare, type ReportColumn,
} from "../database/report-columns.js";
import { RepositoryValidationError, type AccountingRepository, type AgeingReport, type ReportAccountRow } from "../database/repository.js";

export const EXPORT_DATASETS = [
  "customers", "suppliers", "items", "invoices", "credit-notes", "payments",
  "purchase-bills", "supplier-payments", "stock-movements", "journal-entries", "trial-balance",
  "profit-and-loss", "balance-sheet", "customer-statement", "customer-balance-detail", "collections",
  "stock-ageing", "inventory-valuation-detail", "item-profitability",
  // Phase 9 (Q3, Q6): one dataset per report the Reports viewer shows. `credit-notes` and `stock-movements`
  // above are the importer-style data lists and keep their meaning, so their report forms are named *-report.
  "supplier-balance-detail", "cash-flow", "general-ledger", "transaction-detail", "supplier-statement",
  "receivables", "receivables-ageing", "payables", "payables-ageing",
  "sales-by-customer", "sales-by-item", "sales-by-project", "credit-notes-report", "sales-returns",
  "transactions", "inventory-valuation", "low-stock", "stock-movements-report",
  // 9.8b: the statements with display columns / compare / % columns (same figures as /reports/*/columns).
  "profit-and-loss-columns", "balance-sheet-columns", "trial-balance-columns",
  // Magazine subscriptions (spec 6.5): same figures as GET /reports/subscription-reconciliation.
  "subscription-reconciliation",
] as const;
export type ExportDataset = (typeof EXPORT_DATASETS)[number];

export interface ExportScope {
  readonly companyId?: string;
  readonly businessId?: string;
  /** Report filters (the report datasets only; see REPORT_PARAMS for who takes which). */
  readonly projectId?: string;
  readonly customerId?: string;
  readonly supplierId?: string;
  readonly itemId?: string;
  /** transaction-detail only: one account code. */
  readonly account?: string;
  readonly fromDate?: string;
  readonly toDate?: string;
  readonly asAtDate?: string;
  readonly basis?: "CASH" | "ACCRUAL";
  /** 9.8b, the *-columns datasets only. `account` and `accountType` may be a comma list there. */
  readonly columnsBy?: string;
  readonly compare?: string;
  readonly percent?: string;
  readonly accountType?: string;
  /** subscription-reconciliation only: OPEN, SETTLED or ALL. */
  readonly status?: string;
}

export interface ExportTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
  /** Indexes of columns that hold numbers or dates: exempt from the formula guard. */
  readonly nonTextColumns: readonly number[];
}

export function isExportDataset(value: string): value is ExportDataset {
  return (EXPORT_DATASETS as readonly string[]).includes(value);
}

// ---- cell formatting --------------------------------------------------------------------------

/** Integer paise -> rupees with two decimals, no grouping. Integer arithmetic only. */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) throw new Error(`Amount ${paise} is not a whole number of paise.`);
  const negative = paise < 0;
  const abs = Math.abs(paise);
  const rupees = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${negative ? "-" : ""}${rupees}.${rest < 10 ? "0" : ""}${rest}`;
}

const money = (paise: number | null | undefined): string => (paise === null || paise === undefined ? "" : formatPaise(paise));
const text = (value: string | null | undefined): string => value ?? "";
const yesNo = (value: boolean): string => (value ? "Yes" : "No");
const int = (value: number | null | undefined): string => (value === null || value === undefined ? "" : String(value));

/** Basis points -> percent text by integer arithmetic: 1800 -> "18", 250 -> "2.5", 125 -> "1.25". */
export function formatBasisPoints(basisPoints: number): string {
  const whole = Math.trunc(basisPoints / 100);
  const frac = Math.abs(basisPoints % 100);
  if (frac === 0) return String(whole);
  const digits = (frac < 10 ? "0" : "") + String(frac);
  return `${whole}.${digits.replace(/0$/, "")}`;
}

/** Timestamps and dates -> the YYYY-MM-DD part when the value starts like an ISO date. */
function isoDay(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  return /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : value;
}

function table(columns: readonly string[], rows: string[][], nonText: readonly string[] = []): ExportTable {
  return { columns, rows, nonTextColumns: nonText.map((name) => columns.indexOf(name)).filter((i) => i >= 0) };
}

// ---- datasets ---------------------------------------------------------------------------------

const PARTY_COLUMNS = [
  "Name", "Email", "Phone", "Phone 2", "Classification", "GSTIN", "Website", "Billing address",
  "Shipping address", "Notes",
] as const;

function businessIdsInScope(repository: AccountingRepository, scope: ExportScope): Set<string> {
  const ids = repository.listBusinesses(scope.companyId).map((b) => b.id);
  const set = new Set(ids);
  if (scope.businessId !== undefined) return new Set(set.has(scope.businessId) ? [scope.businessId] : []);
  return set;
}

function customersTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = [...PARTY_COLUMNS, "Customer number", "Active"];
  const rows = repository.listCustomers(scope.companyId).map((c) => [
    c.name, text(c.email), text(c.phone), text(c.phone2), text(c.classification), text(c.gstin), text(c.website),
    text(c.billingAddress), text(c.shippingAddress), text(c.internalNotes), text(c.customerNumber), yesNo(c.active),
  ]);
  return table(columns, rows, ["Active"]);
}

function suppliersTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = [...PARTY_COLUMNS, "Active"];
  const rows = repository.listSuppliers(scope.companyId).map((s) => [
    s.name, text(s.email), text(s.phone), text(s.phone2), text(s.classification), text(s.gstin), text(s.website),
    text(s.billingAddress), text(s.shippingAddress), text(s.internalNotes), yesNo(s.active),
  ]);
  return table(columns, rows, ["Active"]);
}

function itemsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = ["Name", "Unit", "Track stock", "Description", "Selling price", "Cost price", "MRP", "Reorder level", "Active", "Default tax rate", "Barcode"];
  const rows = repository.listItems(scope.companyId).map((i) => [
    i.name, i.unit, yesNo(i.trackStock), text(i.description), money(i.sellingPricePaise), money(i.costPricePaise),
    money(i.mrpPaise), int(i.reorderThreshold), yesNo(i.active),
    i.defaultTaxRateBasisPoints === null ? "" : formatBasisPoints(i.defaultTaxRateBasisPoints),
    text(i.barcode),
  ]);
  return table(columns, rows, ["Track stock", "Selling price", "Cost price", "MRP", "Reorder level", "Active", "Default tax rate"]);
}

interface Lookups {
  readonly customers: Map<string, string>;
  readonly suppliers: Map<string, string>;
  readonly items: Map<string, string>;
  readonly projects: Map<string, string>;
}

function lookups(repository: AccountingRepository): Lookups {
  return {
    customers: new Map(repository.listCustomers().map((c) => [c.id, c.name])),
    suppliers: new Map(repository.listSuppliers().map((s) => [s.id, s.name])),
    items: new Map(repository.listItems().map((i) => [i.id, i.name])),
    projects: new Map(repository.listProjects().map((f) => [f.id, f.name])),
  };
}

const itemName = (l: Lookups, itemId: string | undefined | null): string => (itemId === undefined || itemId === null ? "" : l.items.get(itemId) ?? "");

function invoicesTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = [
    "Number", "Invoice date", "Due date", "Customer", "Status", "Item", "Description", "Quantity", "Unit price",
    "Discount", "Extra charge", "Tax type", "Tax rate", "Project", "Notes", "Line tax rate", "Round-off",
  ];
  const l = lookups(repository);
  const businesses = businessIdsInScope(repository, scope);
  const rows: string[][] = [];
  const summaries = [...repository.listInvoices()].filter((s) => businesses.has(s.businessId));
  // Oldest first reads naturally in a spreadsheet; the list itself is newest first.
  for (const summary of summaries.reverse()) {
    const invoice = repository.getInvoice(summary.id);
    const head = (): string[] => [
      invoice.number, isoDay(invoice.invoiceDate), isoDay(invoice.dueDate), l.customers.get(invoice.customerId) ?? "",
      invoice.status,
    ];
    const tail = (): string[] => [
      money(invoice.discountPaise ?? 0), money(invoice.extraChargePaise ?? 0), invoice.taxType ?? "NONE",
      formatBasisPoints(invoice.taxRateBasisPoints ?? 0),
      invoice.projectId === undefined ? "" : l.projects.get(invoice.projectId) ?? "", text(invoice.notes),
    ];
    // I-2: the line's own rate (blank = the document's) and the invoice's stored rupee round-off.
    const lineRate = (rate: number | null | undefined): string => (rate === null || rate === undefined ? "" : formatBasisPoints(rate));
    const roundOff = (): string => money(invoice.roundOffPaise ?? 0);
    if (invoice.lines.length === 0) rows.push([...head(), "", "", "", "", ...tail(), "", roundOff()]);
    for (const line of invoice.lines) {
      rows.push([...head(), itemName(l, line.itemId), line.description, int(line.quantity), money(line.unitPricePaise), ...tail(), lineRate(line.taxRateBasisPoints), roundOff()]);
    }
  }
  return table(columns, rows, ["Invoice date", "Due date", "Quantity", "Unit price", "Discount", "Extra charge", "Tax rate", "Line tax rate", "Round-off"]);
}

function creditNotesTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = ["Number", "Credit note date", "Invoice number", "Customer", "Status", "Reason", "Item", "Description", "Quantity", "Unit price", "Line tax rate", "Round-off"];
  const l = lookups(repository);
  const businesses = businessIdsInScope(repository, scope);
  const invoices = new Map(repository.listInvoices().filter((s) => businesses.has(s.businessId)).map((s) => [s.id, s]));
  const rows: string[][] = [];
  for (const summary of [...repository.listCreditNotes()].reverse()) {
    const invoice = invoices.get(summary.invoiceId);
    if (invoice === undefined) continue; // outside the requested scope
    const note = repository.getCreditNote(summary.id);
    const head = (): string[] => [
      note.number, isoDay(note.noteDate ?? summary.createdAt), invoice.number, l.customers.get(invoice.customerId) ?? "",
      note.status, note.reason,
    ];
    for (const line of note.lines) {
      rows.push([
        ...head(), itemName(l, line.itemId), line.description, int(line.quantity), money(line.unitPricePaise),
        line.taxRateBasisPoints === undefined || line.taxRateBasisPoints === null ? "" : formatBasisPoints(line.taxRateBasisPoints),
        money(note.roundOffPaise ?? 0),
      ]);
    }
  }
  return table(columns, rows, ["Credit note date", "Quantity", "Unit price", "Line tax rate", "Round-off"]);
}

function paymentsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = ["Payment ID", "Invoice number", "Customer", "Paid on", "Amount", "Account", "Status", "Cancelled on", "Cancellation reason", "Money account", "Payment mode", "Reference"];
  const l = lookups(repository);
  const businesses = businessIdsInScope(repository, scope);
  const rows: string[][] = [];
  for (const summary of [...repository.listInvoices()].reverse()) {
    if (!businesses.has(summary.businessId)) continue;
    for (const p of repository.listPayments(summary.id)) {
      rows.push([
        p.id, summary.number, l.customers.get(summary.customerId) ?? "", isoDay(p.paidAt), money(p.amountPaise),
        p.paymentAccount, p.cancelledAt === null ? "Active" : "Cancelled", isoDay(p.cancelledAt), text(p.cancellationReason),
        p.moneyAccount, text(p.paymentMode), text(p.paymentReference),
      ]);
    }
  }
  return table(columns, rows, ["Paid on", "Amount", "Cancelled on"]);
}

function purchaseBillsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = [
    "Number", "Supplier invoice number", "Bill date", "Due date", "Supplier", "Status", "Item", "Description", "Quantity",
    "Unit price", "Discount", "Extra charge", "Tax type", "Tax rate", "Payment account", "Project", "Notes", "Line tax rate", "Round-off",
  ];
  const l = lookups(repository);
  const businesses = businessIdsInScope(repository, scope);
  const rows: string[][] = [];
  for (const bill of repository.listPurchaseBills()) {
    if (!businesses.has(bill.businessId)) continue;
    const head = (): string[] => [
      bill.number, text(bill.supplierInvoiceNumber), isoDay(bill.billDate), isoDay(bill.dueDate),
      l.suppliers.get(bill.supplierId) ?? "", bill.status,
    ];
    const tail = (): string[] => [
      money(bill.discountPaise), money(bill.extraChargePaise), bill.taxType, formatBasisPoints(bill.taxRateBasisPoints),
      text(bill.paymentAccount), bill.projectId === undefined ? "" : l.projects.get(bill.projectId) ?? "", text(bill.notes),
    ];
    const lineRate = (rate: number | null | undefined): string => (rate === null || rate === undefined ? "" : formatBasisPoints(rate));
    if (bill.lines.length === 0) rows.push([...head(), "", "", "", "", ...tail(), "", money(bill.roundOffPaise)]);
    for (const line of bill.lines) {
      rows.push([...head(), itemName(l, line.itemId), line.description, int(line.quantity), money(line.unitPricePaise), ...tail(), lineRate(line.taxRateBasisPoints), money(bill.roundOffPaise)]);
    }
  }
  return table(columns, rows, ["Bill date", "Due date", "Quantity", "Unit price", "Discount", "Extra charge", "Tax rate", "Line tax rate", "Round-off"]);
}

function supplierPaymentsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = ["Payment ID", "Supplier", "Bill number", "Paid on", "Amount", "Account", "Status", "Cancelled on", "Cancellation reason", "Money account", "Payment mode", "Reference"];
  const l = lookups(repository);
  const companySuppliers = scope.companyId === undefined ? undefined : new Set(repository.listSuppliers(scope.companyId).map((s) => s.id));
  const bills = new Map(repository.listPurchaseBills().map((b) => [b.id, b]));
  const businesses = scope.businessId === undefined ? undefined : businessIdsInScope(repository, scope);
  const rows: string[][] = [];
  for (const p of repository.listSupplierPayments()) {
    if (companySuppliers !== undefined && !companySuppliers.has(p.supplierId)) continue;
    const bill = p.billId === null ? undefined : bills.get(p.billId);
    // A business filter keeps payments of that business's bills; expense payments have no business.
    if (businesses !== undefined && (bill === undefined || !businesses.has(bill.businessId))) continue;
    rows.push([
      p.id, l.suppliers.get(p.supplierId) ?? "", bill?.number ?? "", isoDay(p.paidAt), money(p.amountPaise), p.paymentAccount,
      p.cancelledAt === null ? "Active" : "Cancelled", isoDay(p.cancelledAt), text(p.cancellationReason),
      p.moneyAccount, text(p.paymentMode), text(p.paymentReference),
    ]);
  }
  return table(columns, rows, ["Paid on", "Amount", "Cancelled on"]);
}

function stockMovementsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = ["Date", "Item", "Movement type", "Quantity change", "Unit cost", "Value", "Source ID", "Project"];
  const l = lookups(repository);
  const itemsInScope = scope.companyId === undefined ? undefined : new Set(repository.listItems(scope.companyId).map((i) => i.id));
  const rows: string[][] = [];
  for (const m of repository.listStockMovements()) {
    if (itemsInScope !== undefined && !itemsInScope.has(m.itemId)) continue;
    rows.push([
      isoDay(m.occurredAt), itemName(l, m.itemId), m.movementType, int(m.quantityDelta), money(m.unitCostPaise),
      money(m.quantityDelta * m.unitCostPaise), text(m.sourceId), m.projectId === undefined ? "" : l.projects.get(m.projectId) ?? "",
    ]);
  }
  return table(columns, rows, ["Date", "Quantity change", "Unit cost", "Value"]);
}

function journalEntriesTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = ["Entry date", "Entry ID", "Source type", "Source ID", "Description", "Reversal", "Account", "Debit", "Credit"];
  // The ledger filters by one business; a company scope is every business of that company.
  const businessIds = scope.businessId === undefined && scope.companyId === undefined ? undefined : [...businessIdsInScope(repository, scope)];
  const ledger = businessIds === undefined
    ? [...repository.getGeneralLedger()]
    : businessIds.flatMap((businessId) => [...repository.getGeneralLedger({ businessId })])
        .sort((x, y) => (x.entryDate < y.entryDate ? -1 : x.entryDate > y.entryDate ? 1 : x.postedAt < y.postedAt ? -1 : x.postedAt > y.postedAt ? 1 : 0));
  const rows = ledger.map((r) => [
    r.entryDate, r.journalEntryId, r.sourceType, r.sourceId, r.description, yesNo(r.isReversal), r.account,
    money(r.debitPaise), money(r.creditPaise),
  ]);
  return table(columns, rows, ["Entry date", "Reversal", "Debit", "Credit"]);
}

function trialBalanceTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const columns = ["Account", "Debit", "Credit"];
  const balances = repository.getTrialBalance(reportFilter("trial-balance", scope, repository));
  const rows = balances.map((r) => [r.account, money(r.debitPaise), money(r.creditPaise)]);
  // The Total row is part of the dataset so CSV, xlsx and PDF are identical (owner ruling S21-2).
  rows.push(["Total", money(balances.reduce((s, r) => s + r.debitPaise, 0)), money(balances.reduce((s, r) => s + r.creditPaise, 0))]);
  return table(columns, rows, ["Debit", "Credit"]);
}

// ---- report datasets (Q18) --------------------------------------------------------------------
//
// Each report dataset takes the SAME filters as its /reports route (see REPORT_PARAMS) and is built
// from the same repository method, so a figure in the file is the figure on the screen. Nested
// report shapes are flattened to one row per line; totals are rows labelled in the first text column.
// A filter the report does not take is refused (400), exactly as the strict /reports route refuses it,
// rather than silently ignored. `companyId` on a report is refused when it cannot be honoured: with
// more than one company it must come with the business it belongs to (a report is read for one
// business or all of them).

type ReportParam = "businessId" | "projectId" | "customerId" | "supplierId" | "itemId" | "account" | "fromDate" | "toDate" | "asAtDate" | "basis"
  | "columnsBy" | "compare" | "percent" | "accountType" | "status";

const REPORT_PARAMS: Readonly<Record<string, readonly ReportParam[]>> = {
  "trial-balance": ["businessId", "projectId", "asAtDate"],
  "profit-and-loss": ["businessId", "projectId", "fromDate", "toDate", "basis"],
  "balance-sheet": ["businessId", "asAtDate"],
  "customer-statement": ["customerId", "businessId", "projectId"],
  "customer-balance-detail": ["businessId", "customerId", "projectId", "asAtDate"],
  "collections": ["businessId", "customerId", "projectId", "asAtDate"],
  "stock-ageing": ["asAtDate"],
  "inventory-valuation-detail": ["asAtDate"],
  "item-profitability": ["businessId", "projectId", "itemId", "fromDate", "toDate"],
  "supplier-balance-detail": ["businessId", "supplierId", "asAtDate"],
  "cash-flow": ["businessId", "projectId", "fromDate", "toDate"],
  "general-ledger": ["businessId", "projectId", "fromDate", "toDate"],
  "transaction-detail": ["businessId", "projectId", "customerId", "account", "fromDate", "toDate"],
  "supplier-statement": ["supplierId"],
  "receivables": ["businessId", "customerId", "projectId", "asAtDate"],
  "receivables-ageing": ["businessId", "customerId", "asAtDate"],
  "payables": ["businessId", "supplierId", "asAtDate"],
  "payables-ageing": ["businessId", "supplierId", "asAtDate"],
  "sales-by-customer": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
  "sales-by-project": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
  "sales-by-item": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
  "credit-notes-report": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
  "sales-returns": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
  "transactions": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
  "inventory-valuation": [],
  "low-stock": [],
  "stock-movements-report": ["itemId", "projectId", "customerId", "fromDate", "toDate"],
  "profit-and-loss-columns": [
    "businessId", "projectId", "customerId", "supplierId", "itemId", "account", "accountType",
    "fromDate", "toDate", "basis", "columnsBy", "compare", "percent",
  ],
  "balance-sheet-columns": ["businessId", "asAtDate", "columnsBy", "compare"],
  "trial-balance-columns": ["businessId", "projectId", "asAtDate", "columnsBy", "compare"],
  "subscription-reconciliation": ["businessId", "customerId", "itemId", "asAtDate", "status"],
};

/** The filters the dataset takes, as a plain object with no undefined values. Refuses the ones it does not take. */
function reportFilter(dataset: string, scope: ExportScope, repository: AccountingRepository): Record<string, string> {
  if (scope.companyId !== undefined) {
    if (scope.businessId === undefined) {
      if (repository.listCompanies().length > 1) {
        throw new RepositoryValidationError("Pick one business: this report is read for one business or for all of them.");
      }
    } else {
      const business = repository.listBusinesses().find((b) => b.id === scope.businessId);
      if (business !== undefined && business.companyId !== scope.companyId) {
        throw new RepositoryValidationError("That business does not belong to that company. Pick a business of the company, or leave the company out.");
      }
    }
  }
  const allowed = REPORT_PARAMS[dataset] ?? [];
  const given: Record<ReportParam, string | undefined> = {
    businessId: scope.businessId, projectId: scope.projectId, customerId: scope.customerId, supplierId: scope.supplierId,
    itemId: scope.itemId, account: scope.account,
    fromDate: scope.fromDate, toDate: scope.toDate, asAtDate: scope.asAtDate, basis: scope.basis,
    columnsBy: scope.columnsBy, compare: scope.compare, percent: scope.percent, accountType: scope.accountType,
    status: scope.status,
  };
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(given) as Array<[ReportParam, string | undefined]>) {
    if (value === undefined) continue;
    if (!allowed.includes(key)) {
      throw new RepositoryValidationError(
        `The ${dataset} export does not take "${key}". It takes: ${allowed.length === 0 ? "no filters" : allowed.join(", ")}.`,
      );
    }
    out[key] = value;
  }
  return out;
}

const AMOUNT_COLUMNS = ["Debit", "Credit", "Amount"] as const;

function accountSection(section: string, rows: readonly ReportAccountRow[]): string[][] {
  return rows.map((r) => [section, r.account, money(r.debitPaise), money(r.creditPaise), money(r.balancePaise)]);
}

function profitAndLossTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getProfitAndLoss(reportFilter("profit-and-loss", scope, repository));
  const rows: string[][] = [
    ["Basis", report.basis, "", "", ""],
    ...accountSection("Income", report.income),
    ["Total", "Total income", "", "", money(report.totalIncomePaise)],
    ...accountSection("Expenses", report.expenses),
    ["Total", "Total expenses", "", "", money(report.totalExpensesPaise)],
    ["Total", "Net profit", "", "", money(report.netProfitPaise)],
    ["Memo", "Gross sales including GST", "", "", money(report.grossSalesPaise)],
    ["Memo", "GST on sales", "", "", money(report.gstOnSalesPaise)],
  ];
  return table(["Section", "Account", "Debit", "Credit", "Amount"], rows, [...AMOUNT_COLUMNS]);
}

function balanceSheetTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getBalanceSheet(reportFilter("balance-sheet", scope, repository));
  const rows: string[][] = [
    ...accountSection("Assets", report.assets),
    ["Total", "Total assets", "", "", money(report.totalAssetsPaise)],
    ...accountSection("Liabilities", report.liabilities),
    ["Total", "Total liabilities", "", "", money(report.totalLiabilitiesPaise)],
    ...accountSection("Equity", report.equity),
    ["Total", "Total equity", "", "", money(report.totalEquityPaise)],
    ["Memo", "Retained earnings", "", "", money(report.retainedEarnings.totalPaise)],
  ];
  const split = report.retainedEarnings.split;
  if (split !== null) {
    rows.push(["Memo", "Retained earnings brought forward", "", "", money(split.broughtForwardPaise)]);
    rows.push(["Memo", "Profit for the year", "", "", money(split.profitForYearPaise)]);
  }
  return table(["Section", "Account", "Debit", "Credit", "Amount"], rows, [...AMOUNT_COLUMNS]);
}

// ---- 9.8b: statements with display columns (same figures as /reports/*/columns) ---------------------

/** A filter given as text on the export URL: "A,B" -> ["A","B"]. */
const csvList = (value: string | undefined): string[] | undefined => listParam(value);

interface ColumnsLine {
  readonly lead: readonly string[];
  readonly values: Record<string, number>;
  readonly percents?: Record<string, number | null> | undefined;
  readonly changePercent?: number | null | undefined;
}

/** Section/total lines of a columns report, flattened: label columns, then one amount column per report column. */
function columnsTable(
  columns: readonly ReportColumn[],
  lead: readonly string[],
  lines: readonly ColumnsLine[],
  showPercents: boolean,
  showChangePercent: boolean,
): { columns: string[]; rows: string[][]; nonTextColumns: number[] } {
  const valueColumns = columns.filter((c) => c.kind !== "change");
  const head = [...lead, ...columns.map((c) => c.label)];
  if (showPercents) for (const c of valueColumns) head.push(`${c.label} %`);
  if (showChangePercent) head.push("Change %");
  const pct = (bp: number | null | undefined): string => (bp === null || bp === undefined ? "" : formatBasisPoints(bp));
  const rows = lines.map((line) => {
    const cells = [...line.lead, ...columns.map((c) => money(line.values[c.key] ?? 0))];
    if (showPercents) for (const c of valueColumns) cells.push(pct(line.percents?.[c.key]));
    if (showChangePercent) cells.push(pct(line.changePercent));
    return cells;
  });
  return { columns: head, rows, nonTextColumns: head.map((_, i) => i).filter((i) => i >= lead.length) };
}

function profitAndLossColumnsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const filter = reportFilter("profit-and-loss-columns", scope, repository);
  const account = csvList(scope.account);
  const accountType = csvList(scope.accountType);
  const report = getProfitAndLossColumns(repository, {
    ...(filter["businessId"] === undefined ? {} : { businessId: filter["businessId"] }),
    ...(filter["projectId"] === undefined ? {} : { projectId: filter["projectId"] }),
    ...(filter["customerId"] === undefined ? {} : { customerId: filter["customerId"] }),
    ...(filter["supplierId"] === undefined ? {} : { supplierId: filter["supplierId"] }),
    ...(filter["itemId"] === undefined ? {} : { itemId: filter["itemId"] }),
    ...(filter["fromDate"] === undefined ? {} : { fromDate: filter["fromDate"] }),
    ...(filter["toDate"] === undefined ? {} : { toDate: filter["toDate"] }),
    ...(filter["basis"] === undefined ? {} : { basis: filter["basis"] as "CASH" | "ACCRUAL" }),
    ...(filter["columnsBy"] === undefined ? {} : { columnsBy: filter["columnsBy"] as PnlColumnsBy }),
    ...(filter["compare"] === undefined ? {} : { compare: filter["compare"] as PnlCompare }),
    ...(filter["percent"] === undefined ? {} : { percent: filter["percent"] as PercentMode }),
    ...(account === undefined ? {} : { account }),
    ...(accountType === undefined ? {} : { accountType }),
  });
  const comparing = report.compare !== "none";
  const showPercents = report.percent !== "none";
  const lines: ColumnsLine[] = [{ lead: ["Basis", report.basis], values: {} }];
  for (const section of report.sections) {
    for (const row of section.rows) {
      lines.push({ lead: [section.title, row.accountName], values: row.values, percents: row.percents, changePercent: row.changePercentBasisPoints });
    }
    lines.push({ lead: ["Total", `Total ${section.title.toLowerCase()}`], values: section.totals, percents: section.totalPercents, changePercent: section.totalChangePercentBasisPoints });
  }
  lines.push({ lead: ["Total", "Gross profit"], values: report.grossProfit, percents: report.grossProfitPercents, changePercent: report.grossProfitChangePercentBasisPoints });
  lines.push({ lead: ["Total", "Net profit"], values: report.netProfit, percents: report.netProfitPercents, changePercent: report.netProfitChangePercentBasisPoints });
  // The "Basis" line carries no amounts: blank them rather than print 0.00 under every column.
  const built = columnsTable(report.columns, ["Section", "Account"], lines, showPercents, comparing);
  built.rows[0] = built.rows[0]!.map((cell, i) => (i < 2 ? cell : ""));
  return built;
}

function balanceSheetColumnsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const filter = reportFilter("balance-sheet-columns", scope, repository);
  const report = getBalanceSheetColumns(repository, {
    ...(filter["businessId"] === undefined ? {} : { businessId: filter["businessId"] }),
    ...(filter["asAtDate"] === undefined ? {} : { asAtDate: filter["asAtDate"] }),
    ...(filter["columnsBy"] === undefined ? {} : { columnsBy: filter["columnsBy"] as AsAtColumnsBy }),
    ...(filter["compare"] === undefined ? {} : { compare: filter["compare"] as AsAtCompare }),
  });
  const lines: ColumnsLine[] = [];
  for (const section of report.sections) {
    for (const row of section.rows) lines.push({ lead: [section.title, row.accountName], values: row.values, changePercent: row.changePercentBasisPoints });
    lines.push({ lead: ["Total", `Total ${section.title.toLowerCase()}`], values: section.totals, changePercent: section.totalChangePercentBasisPoints });
  }
  lines.push({ lead: ["Total", "Total liabilities and equity"], values: report.totalLiabilitiesAndEquity, changePercent: report.totalLiabilitiesAndEquityChangePercentBasisPoints });
  return columnsTable(report.columns, ["Section", "Account"], lines, false, report.compare !== "none");
}

/** Trial balance with display columns: a Debit and a Credit column per report column, a Total row, then Change (net) and Change % when comparing. */
function trialBalanceColumnsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const filter = reportFilter("trial-balance-columns", scope, repository);
  const report = getTrialBalanceColumns(repository, {
    ...(filter["businessId"] === undefined ? {} : { businessId: filter["businessId"] }),
    ...(filter["projectId"] === undefined ? {} : { projectId: filter["projectId"] }),
    ...(filter["asAtDate"] === undefined ? {} : { asAtDate: filter["asAtDate"] }),
    ...(filter["columnsBy"] === undefined ? {} : { columnsBy: filter["columnsBy"] as AsAtColumnsBy }),
    ...(filter["compare"] === undefined ? {} : { compare: filter["compare"] as AsAtCompare }),
  });
  const valueColumns = report.columns.filter((c) => c.kind !== "change");
  const comparing = report.compare !== "none";
  const head = ["Account code", "Account"];
  for (const c of valueColumns) head.push(`${c.label} Debit`, `${c.label} Credit`);
  if (comparing) head.push("Change", "Change %");
  const rows: string[][] = report.rows.map((r) => {
    const cells = [r.account, r.accountName];
    for (const c of valueColumns) cells.push(money(r.debit[c.key] ?? 0), money(r.credit[c.key] ?? 0));
    if (comparing) cells.push(money(r.change ?? 0), r.changePercentBasisPoints === null || r.changePercentBasisPoints === undefined ? "" : formatBasisPoints(r.changePercentBasisPoints));
    return cells;
  });
  const total = ["", "Total"];
  for (const c of valueColumns) total.push(money(report.totals.debit[c.key] ?? 0), money(report.totals.credit[c.key] ?? 0));
  if (comparing) total.push(money((report.totals.debit["change"] ?? 0) - (report.totals.credit["change"] ?? 0)), "");
  rows.push(total);
  return table(head, rows, head.slice(2));
}

function customerStatementTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const filter = reportFilter("customer-statement", scope, repository);
  if (filter["customerId"] === undefined) throw new RepositoryValidationError("The customer-statement export needs a customerId.");
  const report = repository.getCustomerStatement({
    customerId: filter["customerId"],
    ...(filter["businessId"] === undefined ? {} : { businessId: filter["businessId"] }),
    ...(filter["projectId"] === undefined ? {} : { projectId: filter["projectId"] }),
  });
  const rows: string[][] = report.rows.map((r) => [
    report.customerName, r.date, r.type, r.reference, yesNo(r.isReversal), money(r.amountPaise), money(r.balancePaise),
  ]);
  rows.push([report.customerName, "", "TOTAL", "Closing balance (what the customer owes)", "", "", money(report.closingBalancePaise)]);
  rows.push([report.customerName, "", "TOTAL", "Unapplied credit (owed to the customer, not netted)", "", "", money(report.unappliedCreditPaise)]);
  rows.push([report.customerName, "", "TOTAL", "Opening balances left out by the project filter", "", "", money(report.excludedOpeningBalancesPaise)]);
  return table(["Customer", "Date", "Type", "Reference", "Reversal", "Amount", "Balance"], rows, ["Date", "Reversal", "Amount", "Balance"]);
}

function customerBalanceDetailTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getCustomerBalanceDetail(reportFilter("customer-balance-detail", scope, repository));
  const projects = lookups(repository).projects;
  const rows: string[][] = [];
  for (const group of report.groups) {
    for (const i of group.items) {
      rows.push([
        group.customerName, i.kind === "CREDIT_NOTE" ? "Credit note" : i.kind, i.number, i.date, isoDay(i.dueDate), i.projectId === null ? "" : projects.get(i.projectId) ?? "",
        money(i.totalPaise), money(i.settledPaise), money(i.outstandingPaise),
      ]);
    }
    rows.push([group.customerName, "SUBTOTAL", "Subtotal", "", "", "", "", "", money(group.subtotalPaise)]);
  }
  rows.push(["", "TOTAL", "Report total", "", "", "", "", "", money(report.totalPaise)]);
  rows.push(["", "TOTAL", "Of which opening credits (minus lines, S22-3)", "", "", "", "", "", money(report.openingCreditsPaise)]);  rows.push(["", "TOTAL", "Opening balances left out by the project filter", "", "", "", "", "", money(report.excludedOpeningBalancesPaise)]);
  return table(
    ["Customer", "Kind", "Number", "Date", "Due date", "Project", "Total", "Settled", "Outstanding"], rows,
    ["Date", "Due date", "Total", "Settled", "Outstanding"],
  );
}

function collectionsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getCollections(reportFilter("collections", scope, repository));
  const projects = lookups(repository).projects;
  const rows: string[][] = report.rows.map((r) => [
    report.asAtDate, r.customerName, text(r.email), text(r.phone), text(r.phone2), r.kind, r.number, r.date, r.dueOn,
    r.dueDateBasis, int(r.daysOverdue), r.projectId === null ? "" : projects.get(r.projectId) ?? "", money(r.totalPaise), money(r.outstandingPaise),
  ]);
  rows.push([report.asAtDate, "", "", "", "", "TOTAL", "Total overdue", "", "", "", "", "", "", money(report.totalOverduePaise)]);
  return table(
    ["As at", "Customer", "Email", "Phone", "Phone 2", "Kind", "Number", "Date", "Due on", "Due date basis", "Days overdue", "Project", "Total", "Outstanding"],
    rows, ["As at", "Date", "Due on", "Days overdue", "Total", "Outstanding"],
  );
}

function stockAgeingTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getStockAgeing(reportFilter("stock-ageing", scope, repository));
  const bands = report.totals.buckets.map((b) => b.label);
  const columns = ["As at", "Item", "Unit", ...bands.flatMap((b) => [`${b} quantity`, `${b} value`]), "Quantity", "Value"];
  const rows: string[][] = report.rows.map((r) => [
    report.asAtDate, r.itemName, r.unit,
    ...r.buckets.flatMap((b) => [int(b.quantity), money(b.valuePaise)]), int(r.quantity), money(r.valuePaise),
  ]);
  rows.push([
    report.asAtDate, "Total", "",
    ...report.totals.buckets.flatMap((b) => [int(b.quantity), money(b.valuePaise)]), int(report.totals.quantity), money(report.totals.valuePaise),
  ]);
  return table(columns, rows, columns.filter((c) => c !== "Item" && c !== "Unit"));
}

function inventoryValuationDetailTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getInventoryValuationDetail(reportFilter("inventory-valuation-detail", scope, repository));
  const rows: string[][] = report.rows.map((r) => [
    report.asAtDate, r.itemName, r.unit, r.receivedOn, r.dateBasis, int(r.ageDays), int(r.quantity),
    money(r.unitCostPaise), money(r.valuePaise), text(r.sourceId),
  ]);
  rows.push([report.asAtDate, "Total", "", "", "", "", int(report.totals.quantity), "", money(report.totals.valuePaise), ""]);
  return table(
    ["As at", "Item", "Unit", "Received on", "Date basis", "Age days", "Quantity", "Unit cost", "Value", "Source ID"],
    rows, ["As at", "Received on", "Age days", "Quantity", "Unit cost", "Value"],
  );
}

function itemProfitabilityTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getItemProfitability(reportFilter("item-profitability", scope, repository));
  const rows: string[][] = report.rows.map((r) => [
    r.itemName, text(r.unit), int(r.netQuantity), money(r.netSalesPaise), money(r.cogsPaise), money(r.grossMarginPaise),
  ]);
  rows.push(["Total", "", "", money(report.totals.netSalesPaise), money(report.totals.cogsPaise), money(report.totals.grossMarginPaise)]);
  return table(["Item", "Unit", "Net quantity", "Net sales", "Cost of goods sold", "Gross margin"], rows, ["Net quantity", "Net sales", "Cost of goods sold", "Gross margin"]);
}

// ---- Phase 9 report datasets (Q3, Q6) ---------------------------------------------------------
//
// Same rules as above: built from the repository method behind the matching /reports route, each taking only the
// filters that route takes, totals as rows whose label is TOTAL / Total (so the PDF prints them bold).

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

function supplierBalanceDetailTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getSupplierBalanceDetail(reportFilter("supplier-balance-detail", scope, repository));
  const kindLabel = (kind: string): string => (kind === "DEBIT_NOTE" ? "Debit note" : kind);
  const rows: string[][] = [];
  for (const group of report.groups) {
    for (const i of group.items) {
      rows.push([group.supplierName, kindLabel(i.kind), i.number, i.date, isoDay(i.dueDate), money(i.totalPaise), money(i.settledPaise), money(i.outstandingPaise)]);
    }
    rows.push([group.supplierName, "SUBTOTAL", "Subtotal", "", "", "", "", money(group.subtotalPaise)]);
  }
  rows.push(["", "TOTAL", "Report total", "", "", "", "", money(report.totalPaise)]);
  rows.push(["", "TOTAL", "Of which opening credits (minus lines)", "", "", "", "", money(report.openingCreditsPaise)]);
  rows.push(["", "TOTAL", "Of which debit notes not yet refunded (minus lines)", "", "", "", "", money(report.debitNoteCreditsPaise)]);
  return table(["Supplier", "Kind", "Number", "Date", "Due date", "Total", "Settled", "Outstanding"], rows, ["Date", "Due date", "Total", "Settled", "Outstanding"]);
}

function cashFlowTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const filter = reportFilter("cash-flow", scope, repository);
  const report = getCashFlow(repository.db, {
    businessId: filter["businessId"], projectId: filter["projectId"], from: filter["fromDate"], to: filter["toDate"],
  });
  const rows: string[][] = [["Memo", "Opening cash", "", "", money(report.openingCashPaise)]];
  const sections = [
    ["Operating", report.sections.operating, report.totals.operating],
    ["Investing", report.sections.investing, report.totals.investing],
    ["Financing", report.sections.financing, report.totals.financing],
  ] as const;
  for (const [name, lines, totals] of sections) {
    for (const l of lines) rows.push([name, l.label, money(l.inflowPaise), money(l.outflowPaise), money(l.netPaise)]);
    rows.push(["Total", `Net cash from ${name.toLowerCase()} activities`, money(totals.inflowPaise), money(totals.outflowPaise), money(totals.netPaise)]);
  }
  rows.push(["Total", "Net change in cash", "", "", money(report.netChangePaise)]);
  rows.push(["Total", "Closing cash", "", "", money(report.closingCashPaise)]);
  rows.push(["Memo", "Closing cash from the ledger", "", "", money(report.tie.closingFromLedgerPaise)]);
  return table(["Section", "Line", "Inflow", "Outflow", "Net"], rows, ["Inflow", "Outflow", "Net"]);
}

/** Spec 6.5: one row per subscription invoice line as at a date, then a Total row. Money as rupees like every dataset. */
function subscriptionReconciliationTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const filter = reportFilter("subscription-reconciliation", scope, repository);
  const status = filter["status"];
  if (status !== undefined && status !== "OPEN" && status !== "SETTLED" && status !== "ALL") {
    throw new RepositoryValidationError("status must be OPEN, SETTLED or ALL.");
  }
  const rows = subscriptionReconciliation(repository.db, {
    asOf: filter["asAtDate"] ?? repository.today(),
    businessId: filter["businessId"], customerId: filter["customerId"], itemId: filter["itemId"],
    status: status as "OPEN" | "SETTLED" | "ALL" | undefined,
  });
  const columns = [
    "Customer", "Invoice", "Magazine", "Period", "Copies per issue", "Issues", "Ordered", "Due", "Delivered", "Short", "Still to come",
    "Prepaid", "Delivered value", "Price effect", "Settled", "Balance", "Left to deliver", "To collect or pay back",
  ];
  // The "Not linked to a subscription" row carries only its label and its Balance; every other column is blank.
  const out: string[][] = rows.map((r) => r.unlinked
    ? [r.customerName, "", r.itemName, "", "", "", "", "", "", "", "", "", "", "", "", money(r.balancePaise), "", ""]
    : [
      r.customerName, r.invoiceNumber, r.itemName, `${r.periodFrom} to ${r.periodTo}`, String(r.copiesPerIssue), String(r.issues),
      String(r.ordered), String(r.due), String(r.delivered), String(r.short), String(r.stillToCome),
      money(r.prepaidPaise), money(r.deliveredValuePaise), money(r.priceEffectPaise), money(r.settledPaise), money(r.balancePaise),
      money(r.leftToDeliverPaise), money(r.toCollectOrPayBackPaise),
    ]);
  out.push([
    "Total", "", "", "", "", "", String(sum(rows.map((r) => r.ordered))), String(sum(rows.map((r) => r.due))),
    String(sum(rows.map((r) => r.delivered))), String(sum(rows.map((r) => r.short))), String(sum(rows.map((r) => r.stillToCome))),
    money(sum(rows.map((r) => r.prepaidPaise))), money(sum(rows.map((r) => r.deliveredValuePaise))),
    money(sum(rows.map((r) => r.priceEffectPaise))), money(sum(rows.map((r) => r.settledPaise))), money(sum(rows.map((r) => r.balancePaise))),
    money(sum(rows.map((r) => r.leftToDeliverPaise))), money(sum(rows.map((r) => r.toCollectOrPayBackPaise))),
  ]);
  return table(columns, out, columns.slice(4));
}

function generalLedgerTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const ledger = repository.getGeneralLedger(reportFilter("general-ledger", scope, repository));
  const rows: string[][] = ledger.map((r) => [
    r.entryDate, r.journalEntryId, r.sourceType, r.sourceId, r.description, yesNo(r.isReversal), r.account, money(r.debitPaise), money(r.creditPaise),
  ]);
  rows.push(["Total", "", "", "", "", "", "", money(sum(ledger.map((r) => r.debitPaise))), money(sum(ledger.map((r) => r.creditPaise)))]);
  return table(
    ["Entry date", "Entry ID", "Source type", "Source ID", "Description", "Reversal", "Account", "Debit", "Credit"], rows,
    ["Entry date", "Reversal", "Debit", "Credit"],
  );
}

function transactionDetailTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const blocks = repository.getTransactionDetailByAccount(reportFilter("transaction-detail", scope, repository));
  const rows: string[][] = [];
  for (const b of blocks) {
    rows.push([b.account, b.accountName, "", "", "OPENING", "Opening balance", "", "", money(b.openingBalancePaise)]);
    for (const r of b.rows) {
      rows.push([b.account, b.accountName, r.date, r.entryId, r.sourceType, r.description, money(r.debitPaise), money(r.creditPaise), money(r.balancePaise)]);
    }
    rows.push([b.account, b.accountName, "", "", "TOTAL", "Closing balance", money(b.totalDebitPaise), money(b.totalCreditPaise), money(b.closingBalancePaise)]);
  }
  return table(
    ["Account", "Account name", "Date", "Entry ID", "Source type", "Description", "Debit", "Credit", "Balance"], rows,
    ["Date", "Debit", "Credit", "Balance"],
  );
}

function supplierStatementTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const filter = reportFilter("supplier-statement", scope, repository);
  if (filter["supplierId"] === undefined) throw new RepositoryValidationError("The supplier-statement export needs a supplierId.");
  const report = repository.getSupplierStatement(filter["supplierId"]);
  const rows: string[][] = report.rows.map((r) => [report.supplierName, r.date, r.type, r.reference, money(r.amountPaise), money(r.balancePaise)]);
  rows.push([report.supplierName, "", "TOTAL", "Closing balance (what we owe the supplier)", "", money(report.closingBalancePaise)]);
  return table(["Supplier", "Date", "Type", "Reference", "Amount", "Balance"], rows, ["Date", "Amount", "Balance"]);
}

function receivablesTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const list = repository.getReceivables(reportFilter("receivables", scope, repository));
  const names = lookups(repository).customers;
  const rows: string[][] = list.map((r) => [
    names.get(r.customerId) ?? "", r.kind, r.invoiceNumber, r.invoiceDate, money(r.totalPaise), money(r.paidPaise), money(r.creditedPaise), money(r.outstandingPaise), int(r.ageDays),
  ]);
  rows.push(["Total", "", "", "", money(sum(list.map((r) => r.totalPaise))), money(sum(list.map((r) => r.paidPaise))), money(sum(list.map((r) => r.creditedPaise))), money(sum(list.map((r) => r.outstandingPaise))), ""]);
  return table(["Customer", "Kind", "Number", "Date", "Total", "Paid", "Credited", "Outstanding", "Age days"], rows, ["Date", "Total", "Paid", "Credited", "Outstanding", "Age days"]);
}

function payablesTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const list = repository.getPayables(reportFilter("payables", scope, repository));
  const names = lookups(repository).suppliers;
  const rows: string[][] = list.map((r) => [
    names.get(r.supplierId) ?? "", r.documentType, r.documentNumber, r.documentDate, money(r.totalPaise), money(r.paidPaise), money(r.outstandingPaise), int(r.ageDays),
  ]);
  rows.push(["Total", "", "", "", money(sum(list.map((r) => r.totalPaise))), money(sum(list.map((r) => r.paidPaise))), money(sum(list.map((r) => r.outstandingPaise))), ""]);
  return table(["Supplier", "Kind", "Number", "Date", "Total", "Paid", "Outstanding", "Age days"], rows, ["Date", "Total", "Paid", "Outstanding", "Age days"]);
}

function ageingExportTable(party: "Customer" | "Supplier", report: AgeingReport): ExportTable {
  const bands = report.buckets.map((b) => b.label);
  const columns = ["As at", party, ...bands, "Total"];
  const rows: string[][] = report.rows.map((r) => [report.asAtDate, r.partyName, ...r.buckets.map((b) => money(b.outstandingPaise)), money(r.outstandingPaise)]);
  rows.push([report.asAtDate, "Total", ...report.buckets.map((b) => money(b.outstandingPaise)), money(report.totalOutstandingPaise)]);
  return table(columns, rows, columns.filter((c) => c !== party));
}

function receivablesAgeingTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  return ageingExportTable("Customer", repository.getReceivablesAgeing(reportFilter("receivables-ageing", scope, repository)));
}

function payablesAgeingTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  return ageingExportTable("Supplier", repository.getPayablesAgeing(reportFilter("payables-ageing", scope, repository)));
}

const SALES_COLUMNS = ["Invoiced", "Credit notes", "Net sales", "Invoices", "Credit note count"];
const salesCells = (r: { invoicedPaise: number; creditNotesPaise: number; netSalesPaise: number; invoiceCount: number; creditNoteCount: number }): string[] => [
  money(r.invoicedPaise), money(r.creditNotesPaise), money(r.netSalesPaise), int(r.invoiceCount), int(r.creditNoteCount),
];

function salesByCustomerTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getSalesByCustomer(reportFilter("sales-by-customer", scope, repository));
  const rows = report.rows.map((r) => [r.customerName, ...salesCells(r)]);
  rows.push(["Total", ...salesCells(report.totals)]);
  return table(["Customer", ...SALES_COLUMNS], rows, SALES_COLUMNS);
}

function salesByProjectTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getSalesByProjectReport(reportFilter("sales-by-project", scope, repository));
  const rows = report.rows.map((r) => [r.projectName, ...salesCells(r)]);
  rows.push(["Total", ...salesCells(report.totals)]);
  return table(["Project", ...SALES_COLUMNS], rows, SALES_COLUMNS);
}

function salesByItemTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const list = repository.getSalesByItem(reportFilter("sales-by-item", scope, repository));
  const rows: string[][] = list.map((r) => [
    r.itemName, text(r.unit), int(r.quantity), money(r.salesPaise), int(r.returnedQuantity), money(r.returnsPaise), int(r.netQuantity), money(r.netSalesPaise),
  ]);
  rows.push([
    "Total", "", int(sum(list.map((r) => r.quantity))), money(sum(list.map((r) => r.salesPaise))), int(sum(list.map((r) => r.returnedQuantity))),
    money(sum(list.map((r) => r.returnsPaise))), int(sum(list.map((r) => r.netQuantity))), money(sum(list.map((r) => r.netSalesPaise))),
  ]);
  const columns = ["Item", "Unit", "Quantity", "Sales", "Returned quantity", "Returns", "Net quantity", "Net sales"];
  return table(columns, rows, columns.filter((c) => c !== "Item" && c !== "Unit"));
}

function creditNotesReportTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getCreditNoteReport(reportFilter("credit-notes-report", scope, repository));
  const rows: string[][] = report.rows.map((r) => [
    r.number, r.status, r.date, r.invoiceNumber, r.customerName, r.reason, money(r.taxablePaise), money(r.taxPaise), money(r.valuePaise),
    money(r.offsetPaise), money(r.refundablePaise), money(r.refundedPaise), money(r.appliedPaise), money(r.outstandingPaise),
  ]);
  const t = report.totals;
  rows.push(["Total", "", "", "", "", "", "", "", money(t.valuePaise), money(t.offsetPaise), "", money(t.refundedPaise), money(t.appliedPaise), money(t.outstandingPaise)]);
  const columns = ["Number", "Status", "Date", "Invoice number", "Customer", "Reason", "Taxable", "Tax", "Value", "Offset", "Refundable", "Refunded", "Applied", "Outstanding"];
  return table(columns, rows, ["Date", "Taxable", "Tax", "Value", "Offset", "Refundable", "Refunded", "Applied", "Outstanding"]);
}

function salesReturnsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const report = repository.getSalesReturnReport(reportFilter("sales-returns", scope, repository));
  const rows: string[][] = report.rows.map((r) => [
    r.creditNoteNumber, r.date, r.invoiceNumber, r.customerName, r.itemName, int(r.quantity), money(r.unitPricePaise), money(r.valuePaise),
  ]);
  rows.push(["Total", "", "", "", "", "", "", money(report.totalValuePaise)]);
  return table(
    ["Credit note", "Date", "Invoice number", "Customer", "Item", "Quantity", "Unit price", "Value"], rows, ["Date", "Quantity", "Unit price", "Value"],
  );
}

function transactionsTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const list = repository.getTransactionList(reportFilter("transactions", scope, repository));
  const rows: string[][] = list.map((r) => [r.date, r.entryId, r.description, r.sourceType, r.sourceId, yesNo(r.isReversal), r.businessName, r.projectName, money(r.totalPaise)]);
  return table(["Date", "Entry ID", "Description", "Source type", "Source ID", "Reversal", "Business", "Project", "Amount"], rows, ["Date", "Reversal", "Amount"]);
}

function inventoryValuationTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  reportFilter("inventory-valuation", scope, repository);
  const list = repository.getInventoryValuation();
  const rows: string[][] = list.map((r) => [r.itemName, r.unit, int(r.quantity), money(r.valuePaise)]);
  rows.push(["Total", "", int(sum(list.map((r) => r.quantity))), money(sum(list.map((r) => r.valuePaise)))]);
  return table(["Item", "Unit", "Quantity", "Value"], rows, ["Quantity", "Value"]);
}

function lowStockTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  reportFilter("low-stock", scope, repository);
  const rows: string[][] = repository.getLowStockItems().map((r) => [r.itemName, r.unit, int(r.quantity), int(r.reorderThreshold)]);
  return table(["Item", "Unit", "Quantity", "Reorder level"], rows, ["Quantity", "Reorder level"]);
}

function stockMovementsReportTable(repository: AccountingRepository, scope: ExportScope): ExportTable {
  const list = repository.getStockMovementReport(reportFilter("stock-movements-report", scope, repository));
  const projects = lookups(repository).projects;
  const rows: string[][] = list.map((r) => [
    r.date, r.itemName, r.unit, r.movementType, text(r.sourceId), r.projectId === null ? "" : projects.get(r.projectId) ?? "",
    int(r.quantityIn), int(r.quantityOut), money(r.unitCostPaise), money(r.valuePaise), int(r.quantityOnHand),
  ]);
  const columns = ["Date", "Item", "Unit", "Movement type", "Source ID", "Project", "Quantity in", "Quantity out", "Unit cost", "Value", "Quantity on hand"];
  return table(columns, rows, ["Date", "Quantity in", "Quantity out", "Unit cost", "Value", "Quantity on hand"]);
}

export function buildExport(repository: AccountingRepository, dataset: ExportDataset, scope: ExportScope = {}): ExportTable {
  switch (dataset) {
    case "customers": return customersTable(repository, scope);
    case "suppliers": return suppliersTable(repository, scope);
    case "items": return itemsTable(repository, scope);
    case "invoices": return invoicesTable(repository, scope);
    case "credit-notes": return creditNotesTable(repository, scope);
    case "payments": return paymentsTable(repository, scope);
    case "purchase-bills": return purchaseBillsTable(repository, scope);
    case "supplier-payments": return supplierPaymentsTable(repository, scope);
    case "stock-movements": return stockMovementsTable(repository, scope);
    case "journal-entries": return journalEntriesTable(repository, scope);
    case "trial-balance": return trialBalanceTable(repository, scope);
    case "profit-and-loss": return profitAndLossTable(repository, scope);
    case "balance-sheet": return balanceSheetTable(repository, scope);
    case "customer-statement": return customerStatementTable(repository, scope);
    case "customer-balance-detail": return customerBalanceDetailTable(repository, scope);
    case "collections": return collectionsTable(repository, scope);
    case "stock-ageing": return stockAgeingTable(repository, scope);
    case "inventory-valuation-detail": return inventoryValuationDetailTable(repository, scope);
    case "item-profitability": return itemProfitabilityTable(repository, scope);
    case "supplier-balance-detail": return supplierBalanceDetailTable(repository, scope);
    case "cash-flow": return cashFlowTable(repository, scope);
    case "subscription-reconciliation": return subscriptionReconciliationTable(repository, scope);
    case "general-ledger": return generalLedgerTable(repository, scope);
    case "transaction-detail": return transactionDetailTable(repository, scope);
    case "supplier-statement": return supplierStatementTable(repository, scope);
    case "receivables": return receivablesTable(repository, scope);
    case "receivables-ageing": return receivablesAgeingTable(repository, scope);
    case "payables": return payablesTable(repository, scope);
    case "payables-ageing": return payablesAgeingTable(repository, scope);
    case "sales-by-customer": return salesByCustomerTable(repository, scope);
    case "sales-by-item": return salesByItemTable(repository, scope);
    case "sales-by-project": return salesByProjectTable(repository, scope);
    case "credit-notes-report": return creditNotesReportTable(repository, scope);
    case "sales-returns": return salesReturnsTable(repository, scope);
    case "transactions": return transactionsTable(repository, scope);
    case "inventory-valuation": return inventoryValuationTable(repository, scope);
    case "low-stock": return lowStockTable(repository, scope);
    case "stock-movements-report": return stockMovementsReportTable(repository, scope);
    case "profit-and-loss-columns": return profitAndLossColumnsTable(repository, scope);
    case "balance-sheet-columns": return balanceSheetColumnsTable(repository, scope);
    case "trial-balance-columns": return trialBalanceColumnsTable(repository, scope);
  }
}

// ---- encoders ---------------------------------------------------------------------------------

const FORMULA_START = /^[=+\-@\t\r]/;

function csvCell(value: string, guard: boolean): string {
  const safe = guard && FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** UTF-8 BOM, CRLF line ends, RFC 4180 quoting, formula guard on text columns only. */
export function toCsv(exported: ExportTable): string {
  const nonText = new Set(exported.nonTextColumns);
  const lines = [exported.columns.map((c) => csvCell(c, false)).join(",")];
  for (const row of exported.rows) lines.push(row.map((cell, i) => csvCell(cell, !nonText.has(i))).join(","));
  return `﻿${lines.join("\r\n")}\r\n`;
}

export interface JsonExport {
  readonly dataset: string;
  readonly exportedAt: string;
  readonly columns: readonly string[];
  readonly rows: readonly Record<string, string>[];
}

export function toJsonExport(dataset: string, exported: ExportTable, exportedAt: string): JsonExport {
  return {
    dataset,
    exportedAt,
    columns: exported.columns,
    rows: exported.rows.map((row) => Object.fromEntries(exported.columns.map((column, i) => [column, row[i] ?? ""]))),
  };
}
