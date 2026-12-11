// Test fixture shared by the Invoice list tests (not shipped: only imported by *.test.tsx).
import type { InvoiceRow } from "./api.js";

const base = { businessId: "b1", paymentAccount: "RECEIVABLES" } as const;

/** Today in the fixture world: 2026-03-31. INV-003 is 11 days overdue. */
export const FIXTURE_TODAY = "2026-03-31";

export const INVOICES: InvoiceRow[] = [
  { ...base, id: "i1", number: "INV-001/25-26", customerId: "c1", invoiceDate: "2026-03-01", status: "DRAFT", listStatus: "DRAFT", totalPaise: 100000, creditedPaise: 0, paidPaise: 0, balanceDuePaise: 100000, daysOverdue: null },
  { ...base, businessId: "b2", id: "i2", number: "INV-002/25-26", customerId: "c2", projectId: "f1", invoiceDate: "2026-03-05", dueDate: "2026-04-15", status: "FINALIZED", listStatus: "PARTLY_PAID", totalPaise: 250000, creditedPaise: 0, paidPaise: 50000, balanceDuePaise: 200000, daysOverdue: null },
  { ...base, id: "i3", number: "INV-003/25-26", customerId: "c1", invoiceDate: "2026-03-02", dueDate: "2026-03-20", status: "FINALIZED", listStatus: "ISSUED", totalPaise: 400000, creditedPaise: 0, paidPaise: 0, balanceDuePaise: 400000, daysOverdue: 11 },
  { ...base, businessId: "b2", id: "i4", number: "INV-004/25-26", customerId: "c2", invoiceDate: "2026-02-20", dueDate: "2026-03-10", status: "FINALIZED", listStatus: "PAID", totalPaise: 300000, creditedPaise: 0, paidPaise: 300000, balanceDuePaise: 0, daysOverdue: null },
  { ...base, id: "i5", number: "INV-005/25-26", customerId: "c1", invoiceDate: "2026-02-10", status: "CANCELLED", listStatus: "CANCELLED", totalPaise: 50000, creditedPaise: 0, paidPaise: 0, balanceDuePaise: 0, daysOverdue: null },
  { ...base, id: "q1", number: "QUO-001/25-26", customerId: "c1", invoiceDate: "2026-03-03", status: "QUOTATION", listStatus: "QUOTATION", totalPaise: 70000, creditedPaise: 0, paidPaise: 0, balanceDuePaise: 70000, daysOverdue: null },
];

/** The same rows as an old backend sends them: no amounts, no listStatus, no daysOverdue. */
export const INVOICES_WITHOUT_AMOUNTS: InvoiceRow[] = INVOICES.map(
  ({ totalPaise: _t, creditedPaise: _c, paidPaise: _p, balanceDuePaise: _b, listStatus: _l, daysOverdue: _d, ...rest }) => rest,
);

export const CUSTOMERS = [
  { id: "c1", companyId: "co1", name: "Green Valley Public School" },
  { id: "c2", companyId: "co1", name: "Sunrise Montessori" },
];
export const BUSINESSES = [
  { id: "b1", companyId: "co1", name: "Main Store" },
  { id: "b2", companyId: "co1", name: "Magazines Desk" },
];
export const PROJECTS = [{ id: "f1", companyId: "co1", name: "GVPS Book Fair, Nov 26" }];

export const SUMMARY = {
  today: FIXTURE_TODAY,
  overdue: { amountPaise: 400000, count: 1, oldestDaysLate: 11 },
  notDueYet: { amountPaise: 200000, count: 1 },
  drafts: { amountPaise: 100000, count: 1 },
  paidLast30Days: { amountPaise: 300000, count: 1 },
};
