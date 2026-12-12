import type { Cell, Column, TableModel, TableSection } from "./TableReport.js";

/** Cell helpers. */
export const text = (value: string | null | undefined, to?: string): Cell => ({ kind: "text", value: value ?? null, ...(to !== undefined ? { to } : {}) });
export const money = (value: unknown): Cell => ({ kind: "money", value: typeof value === "number" ? value : null });
export const qty = (value: unknown): Cell => ({ kind: "qty", value: typeof value === "number" ? value : null });
export const count = (value: unknown): Cell => ({ kind: "count", value: typeof value === "number" ? value : null });
export const date = (value: unknown): Cell => ({ kind: "date", value: typeof value === "string" ? value : null });
/** A percentage the server sent as basis points (100 = 1%); null (no sales) shows as a dash. Nothing is divided from money here. */
export const marginPercent = (basisPoints: unknown): Cell => ({ kind: "percent", value: typeof basisPoints === "number" ? basisPoints / 100 : null });

// Cells of a totals row, from the server's /totals answer (the TOTAL label and blanks are defined below).
type Totals = Record<string, unknown>;

const L = (label: string): Column => ({ label });
const R = (label: string): Column => ({ label, align: "right" });

type Rec = Record<string, unknown>;
const isRec = (x: unknown): x is Rec => typeof x === "object" && x !== null && !Array.isArray(x);
const rows = (x: unknown): Rec[] => (Array.isArray(x) ? x.filter(isRec) : []);
const str = (x: unknown): string | null => (typeof x === "string" ? x : null);
const idOf = (x: unknown): string | null => (typeof x === "string" && x !== "" ? x : null);

const customerLink = (id: unknown): string | undefined => (idOf(id) !== null ? `/customers/${idOf(id)}/statement` : undefined);
const itemLink = (id: unknown): string | undefined => (idOf(id) !== null ? `/items/${idOf(id)}` : undefined);
const projectLink = (id: unknown): string | undefined => (idOf(id) !== null ? `/projects/${idOf(id)}` : undefined);
const invoiceLink = (id: unknown): string | undefined => (idOf(id) !== null ? `/invoices/${idOf(id)}` : undefined);

/** A single table with an optional server totals row. An unknown shape gives a model with no rows (the empty state). */
function one(id: string, columns: Column[], body: Cell[][], totals?: Cell[]): TableModel {
  const section: TableSection = { id, columns, rows: body, ...(totals !== undefined ? { totals } : {}) };
  return { sections: [section] };
}

const TOTAL = text("Total");
const blank = text(null);

// ---- Sales ----

const salesColumns = (first: string): Column[] => [L(first), R("Invoices"), R("Credit notes"), R("Invoiced"), R("Credited"), R("Net sales")];
const salesCells = (r: Rec): Cell[] => [count(r.invoiceCount), count(r.creditNoteCount), money(r.invoicedPaise), money(r.creditNotesPaise), money(r.netSalesPaise)];

function salesReport(id: string, first: string, nameKey: string, linkOf: (r: Rec) => string | undefined) {
  return (data: unknown): TableModel => {
    const d = isRec(data) ? data : {};
    const body = rows(d.rows).map((r) => [text(str(r[nameKey]) ?? "(none)", linkOf(r)), ...salesCells(r)]);
    const totals = isRec(d.totals) ? [TOTAL, ...salesCells(d.totals)] : undefined;
    return one(id, salesColumns(first), body, totals);
  };
}

export const salesByCustomerModel = salesReport("sales-by-customer", "Customer", "customerName", (r) => customerLink(r.customerId));
export const salesByBusinessModel = salesReport("sales-by-business", "Business", "businessName", () => undefined);
export const salesByProjectModel = salesReport("sales-by-project", "Project", "projectName", (r) => projectLink(r.projectId));

/** GET /reports/project-sales: a plain array; its totals come from /reports/project-sales/totals. */
export function projectSalesModel(data: unknown): TableModel {
  const body = rows(data).map((r) => [text(str(r.projectName), projectLink(r.projectId)), ...salesCells(r)]);
  return one("project-sales", salesColumns("Project"), body);
}

/** GET /reports/sales-by-item: a plain array; its totals come from /reports/sales-by-item/totals. */
export function salesByItemModel(data: unknown): TableModel {
  const body = rows(data).map((r) => [
    text(str(r.itemName), itemLink(r.itemId)),
    text(str(r.unit)),
    qty(r.quantity),
    money(r.salesPaise),
    qty(r.returnedQuantity),
    money(r.returnsPaise),
    qty(r.netQuantity),
    money(r.netSalesPaise),
  ]);
  return one("sales-by-item", [L("Item"), L("Unit"), R("Sold"), R("Sales"), R("Returned"), R("Returns"), R("Net quantity"), R("Net sales")], body);
}

const plainStatus = (s: unknown): string | null => {
  const v = str(s);
  return v === null ? null : v.charAt(0) + v.slice(1).toLowerCase();
};

export function creditNotesModel(data: unknown): TableModel {
  const d = isRec(data) ? data : {};
  const body = rows(d.rows).map((r) => [
    text(str(r.number), idOf(r.creditNoteId) !== null ? `/credit-notes/${idOf(r.creditNoteId)}` : undefined),
    date(r.date),
    text(str(r.customerName), customerLink(r.customerId)),
    text(str(r.invoiceNumber), invoiceLink(r.invoiceId)),
    text(str(r.reason)),
    text(plainStatus(r.status)),
    money(r.valuePaise),
    money(r.offsetPaise),
    money(r.refundedPaise),
    money(r.appliedPaise),
    money(r.outstandingPaise),
  ]);
  const t = isRec(d.totals) ? d.totals : undefined;
  const totals = t === undefined ? undefined : [TOTAL, blank, blank, blank, blank, blank, money(t.valuePaise), money(t.offsetPaise), money(t.refundedPaise), money(t.appliedPaise), money(t.outstandingPaise)];
  return one(
    "credit-notes",
    [L("Credit note"), L("Date"), L("Customer"), L("Invoice"), L("Reason"), L("Status"), R("Value"), R("Set against bill"), R("Refunded"), R("Applied"), R("Still to give back")],
    body,
    totals,
  );
}

export function salesReturnsModel(data: unknown): TableModel {
  const d = isRec(data) ? data : {};
  const detail = rows(d.rows).map((r) => [
    text(str(r.creditNoteNumber), idOf(r.creditNoteId) !== null ? `/credit-notes/${idOf(r.creditNoteId)}` : undefined),
    date(r.date),
    text(str(r.customerName), customerLink(r.customerId)),
    text(str(r.invoiceNumber), invoiceLink(r.invoiceId)),
    text(str(r.itemName), itemLink(r.itemId)),
    qty(r.quantity),
    money(r.unitPricePaise),
    money(r.valuePaise),
  ]);
  const byItem = rows(d.byItem).map((r) => [text(str(r.itemName), itemLink(r.itemId)), qty(r.quantity), count(r.creditNoteCount), money(r.valuePaise)]);
  const sections: TableSection[] = [
    {
      id: "returns",
      columns: [L("Credit note"), L("Date"), L("Customer"), L("Invoice"), L("Item"), R("Quantity"), R("Price"), R("Value")],
      rows: detail,
      ...(typeof d.totalValuePaise === "number" ? { totals: [TOTAL, blank, blank, blank, blank, blank, blank, money(d.totalValuePaise)] } : {}),
    },
  ];
  if (byItem.length > 0) sections.push({ id: "by-item", title: "By item", columns: [L("Item"), R("Quantity"), R("Credit notes"), R("Value")], rows: byItem });
  return { sections };
}

const EVERY: Record<string, string> = { WEEKLY: "week", MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" };

export function upcomingRecurringModel(data: unknown): TableModel {
  const body = rows(data).map((r) => {
    const unit = EVERY[String(r.frequency)] ?? String(r.frequency ?? "");
    const n = typeof r.intervalCount === "number" ? r.intervalCount : 1;
    return [
      text(str(r.customerName), idOf(r.templateId) !== null ? `/recurring/${idOf(r.templateId)}` : undefined),
      text(n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`),
      date(r.nextRunDate),
      date(r.endDate),
      money(r.totalPaise),
    ];
  });
  return one("upcoming", [L("Customer"), L("Repeats"), L("Next invoice"), L("Ends"), R("Expected total")], body);
}

export function transactionsModel(data: unknown): TableModel {
  const LINKS: Record<string, string> = { INVOICE: "/invoices/", PURCHASE_BILL: "/bills/", EXPENSE: "/expenses/", CREDIT_NOTE: "/credit-notes/" };
  const TYPES: Record<string, string> = {
    INVOICE: "Invoice",
    PURCHASE_BILL: "Bill",
    EXPENSE: "Expense",
    CREDIT_NOTE: "Credit note",
    SUPPLIER_PAYMENT: "Supplier payment",
    OPENING_BALANCE: "Opening balance",
    STOCK_MOVEMENT: "Stock adjustment",
  };
  const body = rows(data).map((r) => {
    const st = String(r.sourceType ?? "");
    const base = LINKS[st];
    const sid = idOf(r.sourceId);
    const desc = `${str(r.description) ?? ""}${r.isReversal === true ? " (reversal)" : ""}`;
    return [date(r.date), text(desc, base !== undefined && sid !== null ? `${base}${sid}` : undefined), text(TYPES[st] ?? st), text(str(r.businessName)), text(str(r.projectName)), money(r.totalPaise)];
  });
  return one("transactions", [L("Date"), L("Description"), L("Type"), L("Business"), L("Project"), R("Amount")], body);
}

// ---- Stock ----

/** GET /reports/inventory-valuation: a plain array; its totals come from /reports/inventory-valuation/totals. */
export function inventoryValuationModel(data: unknown): TableModel {
  const body = rows(data).map((r) => [text(str(r.itemName), itemLink(r.itemId)), text(str(r.unit)), qty(r.quantity), money(r.valuePaise)]);
  return one("inventory-valuation", [L("Item"), L("Unit"), R("In stock"), R("Value")], body);
}

const BASIS: Record<string, string> = { BILL: "Bill", JOURNAL: "Entry", CREDIT_NOTE: "Credit note", ENTRY_INSTANT: "Date saved (estimate)" };

export function inventoryValuationDetailModel(data: unknown): TableModel {
  const d = isRec(data) ? data : {};
  const body = rows(d.rows).map((r) => [
    text(str(r.itemName), itemLink(r.itemId)),
    date(r.receivedOn),
    text(BASIS[String(r.dateBasis)] ?? str(r.dateBasis)),
    count(r.ageDays),
    qty(r.quantity),
    money(r.unitCostPaise),
    money(r.valuePaise),
  ]);
  const t = isRec(d.totals) ? d.totals : undefined;
  const totals = t === undefined ? undefined : [TOTAL, blank, blank, blank, qty(t.quantity), blank, money(t.valuePaise)];
  return one("inventory-valuation-detail", [L("Item"), L("Received"), L("Date from"), R("Days in stock"), R("Quantity"), R("Cost each"), R("Value")], body, totals);
}

/** Columns are the server's own age bands, then the total. */
export function stockAgeingModel(data: unknown): TableModel {
  const d = isRec(data) ? data : {};
  const dataRows = rows(d.rows);
  const t = isRec(d.totals) ? d.totals : undefined;
  const bandSource = t !== undefined && rows(t.buckets).length > 0 ? rows(t.buckets) : dataRows.length > 0 ? rows(dataRows[0]?.buckets) : [];
  const labels = bandSource.map((b) => String(b.label ?? ""));
  const valueFor = (buckets: unknown, label: string): Cell => money(rows(buckets).find((b) => b.label === label)?.valuePaise);
  const body = dataRows.map((r) => [text(str(r.itemName), itemLink(r.itemId)), text(str(r.unit)), ...labels.map((l) => valueFor(r.buckets, l)), qty(r.quantity), money(r.valuePaise)]);
  const totals = t === undefined ? undefined : [TOTAL, blank, ...labels.map((l) => valueFor(t.buckets, l)), qty(t.quantity), money(t.valuePaise)];
  return one(
    "stock-ageing",
    [L("Item"), L("Unit"), ...labels.map((l) => R(l)), R("Quantity"), R("Total value")],
    body,
    totals,
  );
}

export function lowStockModel(data: unknown): TableModel {
  const body = rows(data).map((r) => [text(str(r.itemName), itemLink(r.itemId)), text(str(r.unit)), qty(r.quantity), qty(r.reorderThreshold)]);
  return one("low-stock", [L("Item"), L("Unit"), R("In stock"), R("Reorder at")], body);
}

const MOVES: Record<string, string> = {
  OPENING: "Opening stock",
  PURCHASE: "Purchase",
  SALE: "Sale",
  ADJUSTMENT: "Adjustment",
  SALE_REVERSAL: "Sale cancelled",
  PURCHASE_REVERSAL: "Purchase cancelled",
};

export function stockMovementsModel(data: unknown): TableModel {
  const body = rows(data).map((r) => [
    date(r.date),
    text(str(r.itemName), itemLink(r.itemId)),
    text(MOVES[String(r.movementType)] ?? str(r.movementType)),
    qty(r.quantityIn),
    qty(r.quantityOut),
    money(r.unitCostPaise),
    money(r.valuePaise),
    qty(r.quantityOnHand),
  ]);
  return one("stock-movements", [L("Date"), L("Item"), L("What happened"), R("In"), R("Out"), R("Cost each"), R("Value"), R("In stock after")], body);
}

export function itemProfitabilityModel(data: unknown): TableModel {
  const d = isRec(data) ? data : {};
  const body = rows(d.rows).map((r) => [
    text(str(r.itemName), itemLink(r.itemId)),
    text(str(r.unit)),
    qty(r.netQuantity),
    money(r.netSalesPaise),
    money(r.cogsPaise),
    money(r.grossMarginPaise),
    marginPercent(r.marginBasisPoints),
  ]);
  const t = isRec(d.totals) ? d.totals : undefined;
  const totals = t === undefined ? undefined : [TOTAL, blank, blank, money(t.netSalesPaise), money(t.cogsPaise), money(t.grossMarginPaise), marginPercent(t.marginBasisPoints)];
  const model = one("item-profitability", [L("Item"), L("Unit"), R("Net quantity"), R("Net sales"), R("Cost of goods"), R("Profit"), R("Margin")], body, totals);
  const notes = Array.isArray(d.notes) ? d.notes.filter((n): n is string => typeof n === "string") : [];
  return notes.length > 0 ? { ...model, notes } : model;
}

// ---- Totals rows from the server's /totals routes (column order matches the models above) ----

export const inventoryValuationTotalsCells = (t: Totals): Cell[] => [TOTAL, blank, qty(t.totalQuantity), money(t.totalValuePaise)];
export const salesByItemTotalsCells = (t: Totals): Cell[] => [TOTAL, blank, qty(t.totalQuantity), money(t.totalSalesPaise), qty(t.totalReturnedQuantity), money(t.totalReturnsPaise), qty(t.totalNetQuantity), money(t.totalNetSalesPaise)];
export const projectSalesTotalsCells = (t: Totals): Cell[] => [TOTAL, count(t.totalInvoiceCount), count(t.totalCreditNoteCount), money(t.totalInvoicedPaise), money(t.totalCreditNotesPaise), money(t.totalNetSalesPaise)];
export const transactionsTotalsCells = (t: Totals): Cell[] => [TOTAL, blank, blank, blank, blank, money(t.totalPaise)];
export const stockMovementsTotalsCells = (t: Totals): Cell[] => [TOTAL, blank, blank, qty(t.totalQuantityIn), qty(t.totalQuantityOut), blank, money(t.netValuePaise), blank];

/** True when the model has nothing to show (an unknown or empty response). */
export const isEmptyModel = (m: TableModel): boolean => m.sections.every((s) => s.rows.length === 0);
