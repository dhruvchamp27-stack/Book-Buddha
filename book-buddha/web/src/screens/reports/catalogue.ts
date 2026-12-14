import { choicesToSearch, type ReportChoices } from "./viewer/choices.js";

/**
 * Every report the Reports hub lists and the viewer can open (plan: Frontend - Phase 9 Reports, 12 Dec 2026).
 * One typed list: the hub, the viewer shell and the export menu all read from here.
 */

export type ReportGroup =
  | "Business overview"
  | "Who owes you"
  | "What you owe"
  | "Sales"
  | "Stock"
  | "Projects"
  | "Bank"
  | "For my accountant";

/** Order the hub shows its cards in (Favourites always comes first, before these). */
export const REPORT_GROUPS: readonly ReportGroup[] = [
  "Business overview",
  "Who owes you",
  "What you owe",
  "Sales",
  "Stock",
  "Projects",
  "Bank",
  "For my accountant",
];

/** period = From/To · asAt = one "As at" date · now = no date at all, the report is always "as of now" · party+period = pick a customer or supplier, then a period. */
export type ReportControl = "period" | "asAt" | "now" | "party+period";

export interface ReportFilters {
  business: boolean;
  project: boolean;
  customer: boolean;
  supplier: boolean;
  item: boolean;
  /** Open | Settled | All (subscription reconciliation only). */
  status?: boolean;
}

export interface ReportDef {
  /** The URL part: /reports/<key>. */
  key: string;
  title: string;
  /** One plain-English line, shown on hover and searched by the hub. */
  description: string;
  group: ReportGroup;
  /** GET path on the server; null for links to screens that already exist. */
  endpoint: string | null;
  control: ReportControl;
  filters: ReportFilters;
  /** Cash | Accrual toggle (profit and loss only: the server has no cash-basis balance sheet). */
  basisToggle: boolean;
  /** GET /exports/:dataset name; null = no export. */
  exportDataset: string | null;
  /** The PDF format is offered. */
  pdf: boolean;
  /** "server-pending": the server side is still being added, so Export stays switched off. */
  status: "ready" | "server-pending";
  /** An existing screen to open instead of /reports/<key> (the Bank group). */
  href?: string;
  /** For "party+period" reports: which statement screen opens after the party is picked. */
  partyKind?: "customer" | "supplier";
  /** The three statements that can show columns, a comparison, % columns and filters (9.8b). "pnl" = period, "asAt" = one date. */
  columnsOptions?: "pnl" | "asAt";
  /** A hub preset: the key of the report it opens (its renderer, filters and export). */
  presetOf?: string;
  /** A hub preset: the choices it opens with. */
  choices?: ReportChoices;
}

const NONE: ReportFilters = { business: false, project: false, customer: false, supplier: false, item: false };
const BIZ: ReportFilters = { ...NONE, business: true };
const BIZ_PROJECT: ReportFilters = { ...BIZ, project: true };
/** Sales reports: business, project and customer. Only some also take an item (SALES_ITEM): see server.ts salesReportQuery vs creditNoteReportQuery. */
const SALES: ReportFilters = { ...BIZ_PROJECT, customer: true };
const SALES_ITEM: ReportFilters = { ...SALES, item: true };
/** Subscription reconciliation: business, customer, item and status; no project (the server route takes none). */
const SUBSCRIPTIONS: ReportFilters = { ...BIZ, customer: true, item: true, status: true };

function def(
  key: string,
  title: string,
  description: string,
  group: ReportGroup,
  endpoint: string | null,
  control: ReportControl,
  filters: ReportFilters,
  exportDataset: string | null,
  pdf: boolean,
  extra: Partial<Pick<ReportDef, "basisToggle" | "status" | "href" | "partyKind" | "columnsOptions">> = {},
): ReportDef {
  return {
    key,
    title,
    description,
    group,
    endpoint,
    control,
    filters,
    basisToggle: extra.basisToggle ?? false,
    exportDataset,
    pdf,
    status: extra.status ?? "ready",
    ...(extra.href !== undefined ? { href: extra.href } : {}),
    ...(extra.partyKind !== undefined ? { partyKind: extra.partyKind } : {}),
    ...(extra.columnsOptions !== undefined ? { columnsOptions: extra.columnsOptions } : {}),
  };
}

// "sales-by-tax" is left out on purpose: GST is parked (S44-1). Filters and export names match the server (9.0b,
// 12 Dec): a null export means the server has no dataset for that report yet.
const BASE_REPORTS: readonly ReportDef[] = [
  // Business overview
  def("profit-and-loss", "Profit and Loss", "What you earned and spent over a period, and what is left.", "Business overview", "/reports/profit-and-loss", "period", BIZ_PROJECT, "profit-and-loss", true, { basisToggle: true, columnsOptions: "pnl" }),
  def("balance-sheet", "Balance Sheet", "What you own and what you owe on one day.", "Business overview", "/reports/balance-sheet", "asAt", BIZ, "balance-sheet", true, { columnsOptions: "asAt" }),
  def("trial-balance", "Trial Balance", "Every account's debit and credit totals; the two sides must match.", "Business overview", "/reports/trial-balance", "asAt", BIZ_PROJECT, "trial-balance", true, { columnsOptions: "asAt" }),
  def("cash-flow", "Cash Flow", "Where your cash came from and where it went, opening to closing.", "Business overview", "/reports/cash-flow", "period", BIZ, "cash-flow", true),

  // Who owes you
  def("customer-balance-detail", "Customer Balance Detail", "What each customer owes, invoice by invoice.", "Who owes you", "/reports/customer-balance-detail", "asAt", { ...BIZ_PROJECT, customer: true }, "customer-balance-detail", true),
  def("receivables", "Open Invoices", "Every unpaid invoice and how much of it is still due.", "Who owes you", "/reports/receivables", "asAt", { ...BIZ_PROJECT, customer: true }, "receivables", false),
  def("receivables-ageing", "Receivables Ageing", "How late your customers are: 0-30, 31-60, 61-90 and over 90 days.", "Who owes you", "/reports/receivables-ageing", "asAt", { ...BIZ, customer: true }, "receivables-ageing", true),
  def("collections", "Collections", "Who owes you money and how long it has been outstanding.", "Who owes you", "/reports/collections", "asAt", { ...BIZ_PROJECT, customer: true }, "collections", true),
  def("customer-statement", "Customer Statement", "One customer's invoices and payments. Pick the customer first.", "Who owes you", "/reports/customer-statement", "party+period", BIZ_PROJECT, "customer-statement", true, { partyKind: "customer" }),

  // What you owe
  def("supplier-balance-detail", "Supplier Balance Detail", "What you owe each supplier, bill by bill.", "What you owe", "/reports/supplier-balance-detail", "asAt", { ...BIZ, supplier: true }, "supplier-balance-detail", true),
  def("payables", "Open Bills", "Every unpaid supplier bill and how much is still due.", "What you owe", "/reports/payables", "asAt", { ...BIZ, supplier: true }, "payables", false),
  def("payables-ageing", "Payables Ageing", "How overdue your bills are: 0-30, 31-60, 61-90 and over 90 days.", "What you owe", "/reports/payables-ageing", "asAt", { ...BIZ, supplier: true }, "payables-ageing", true),
  def("supplier-statement", "Supplier Statement", "One supplier's bills and payments. Pick the supplier first.", "What you owe", "/reports/supplier-statement", "party+period", NONE, "supplier-statement", true, { partyKind: "supplier" }),

  // Sales
  def("sales-by-customer", "Sales by Customer", "How much you sold to each customer.", "Sales", "/reports/sales-by-customer", "period", SALES, "sales-by-customer", false),
  def("sales-by-item", "Sales by Item", "How much of each item you sold.", "Sales", "/reports/sales-by-item", "period", SALES_ITEM, "sales-by-item", false),
  def("sales-by-business", "Sales by Business", "Sales for each of your businesses side by side.", "Sales", "/reports/sales-by-business", "period", SALES, null, false),
  def("credit-notes", "Credit Notes", "Credits you gave to customers in the period.", "Sales", "/reports/credit-notes", "period", SALES_ITEM, "credit-notes-report", false),
  def("sales-returns", "Sales Returns", "Goods customers sent back in the period.", "Sales", "/reports/sales-returns", "period", SALES_ITEM, "sales-returns", false),
  def("subscription-reconciliation", "Subscription reconciliation", "Prepaid magazine subscriptions: what is delivered, what is left, and what to collect or pay back.", "Sales", "/reports/subscription-reconciliation", "asAt", SUBSCRIPTIONS, "subscription-reconciliation", true),
  def("upcoming-recurring-invoices", "Upcoming Recurring Invoices", "Invoices that will be made automatically soon.", "Sales", "/reports/upcoming-recurring-invoices", "asAt", NONE, null, false),

  // Stock
  def("inventory-valuation", "Inventory Valuation", "What your stock is worth, item by item.", "Stock", "/reports/inventory-valuation", "now", NONE, "inventory-valuation", false),
  def("inventory-valuation-detail", "Inventory Valuation Detail", "What your stock is worth, lot by lot.", "Stock", "/reports/inventory-valuation-detail", "asAt", NONE, "inventory-valuation-detail", true),
  def("stock-ageing", "Stock Ageing", "How long your stock has been sitting.", "Stock", "/reports/stock-ageing", "asAt", NONE, "stock-ageing", true),
  def("low-stock", "Low Stock", "Items that are running out.", "Stock", "/reports/low-stock", "now", NONE, "low-stock", false),
  def("stock-movements", "Stock Movements", "Every change in stock, in and out.", "Stock", "/reports/stock-movements", "period", { ...NONE, project: true, customer: true, item: true }, "stock-movements-report", false),
  def("item-profitability", "Item Profitability", "What you earn on each item.", "Stock", "/reports/item-profitability", "period", { ...BIZ_PROJECT, item: true }, "item-profitability", true),

  // Projects
  def("sales-by-project", "Sales by Project", "How much each project sold.", "Projects", "/reports/sales-by-project", "period", SALES, "sales-by-project", false),
  def("project-sales", "Project Sales", "A project's sales in detail.", "Projects", "/reports/project-sales", "period", SALES, null, false),

  // Bank: these open screens that already exist
  def("bank-register", "Bank Register", "Every entry in a bank or cash account. Pick the account first.", "Bank", null, "asAt", NONE, null, false, { href: "/banking" }),
  def("reconciliation-reports", "Reconciliation Reports", "The reports from your bank reconciliations.", "Bank", null, "asAt", NONE, null, false, { href: "/banking/reconcile" }),

  // For my accountant
  def("general-ledger", "General Ledger", "Every account with all its entries for the period.", "For my accountant", "/reports/general-ledger", "period", BIZ_PROJECT, "general-ledger", true),
  def("transaction-detail", "Transaction Detail by Account", "Per account: opening balance, each entry with a running balance, closing balance.", "For my accountant", "/reports/transaction-detail", "period", SALES, "transaction-detail", true),
  def("transactions", "Transaction List", "A plain list of every transaction in the period.", "For my accountant", "/reports/transactions", "period", SALES, "transactions", false),
];

/** A hub entry that opens a statement with choices already made (the way QuickBooks lists its variants). */
function preset(key: string, title: string, description: string, presetOf: string, choices: ReportChoices): ReportDef {
  const base = BASE_REPORTS.find((r) => r.key === presetOf);
  if (base === undefined) throw new Error(`catalogue: no report "${presetOf}" for preset "${key}"`);
  return { ...base, key, title, description, presetOf, choices };
}

/** Customised statements. No "by Customer": the books record no customer on a journal entry, so the server refuses it. */
export const PRESET_REPORTS: readonly ReportDef[] = [
  preset("profit-and-loss-by-month", "Profit and Loss by Month", "Profit and Loss with a column for each month of the year, and a total.", "profit-and-loss", { columnsBy: "month", preset: "this-fy" }),
  preset("profit-and-loss-by-quarter", "Profit and Loss by Quarter", "Profit and Loss with a column for each quarter of the financial year, and a total.", "profit-and-loss", { columnsBy: "quarter", preset: "this-fy" }),
  preset("profit-and-loss-comparison", "Profit and Loss Comparison", "This period beside the same period last year, with the change.", "profit-and-loss", { compare: "previous-year", preset: "this-fy" }),
  preset("profit-and-loss-percent-of-income", "Profit and Loss % of Income", "Profit and Loss with each line as a percentage of total income.", "profit-and-loss", { percent: "income", preset: "this-fy" }),
  preset("profit-and-loss-ytd-comparison", "Profit and Loss Year-to-Date Comparison", "The year so far beside the same stretch of last year, with the change.", "profit-and-loss", { compare: "previous-ytd", preset: "this-fy" }),
  preset("profit-and-loss-by-project", "Profit and Loss by Project", "Profit and Loss with a column for each project, and a total.", "profit-and-loss", { columnsBy: "project", preset: "this-fy" }),
  preset("profit-and-loss-by-business", "Profit and Loss by Business", "Profit and Loss with a column for each business, and a total.", "profit-and-loss", { columnsBy: "business", preset: "this-fy" }),
  preset("balance-sheet-comparison", "Balance Sheet Comparison", "The Balance Sheet beside the same day last year, with the change.", "balance-sheet", { compare: "previous-year" }),
  preset("balance-sheet-by-month", "Balance Sheet by Month", "The Balance Sheet at the end of each month of the financial year.", "balance-sheet", { columnsBy: "month" }),
];

export const REPORTS: readonly ReportDef[] = [...BASE_REPORTS, ...PRESET_REPORTS];

/** The key whose renderer draws this report: a preset draws as the statement it is a variant of. */
export function baseKeyOf(r: ReportDef): string {
  return r.presetOf ?? r.key;
}

export function findReport(key: string | undefined): ReportDef | undefined {
  return REPORTS.find((r) => r.key === key);
}

/** The screen a hub row opens. */
export function reportPath(r: ReportDef): string {
  if (r.href !== undefined) return r.href;
  const search = r.choices === undefined ? "" : choicesToSearch(r.choices).toString();
  return search === "" ? `/reports/${r.key}` : `/reports/${r.key}?${search}`;
}

export function reportsInGroup(group: ReportGroup): ReportDef[] {
  return REPORTS.filter((r) => r.group === group);
}
