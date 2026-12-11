import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { DOCUMENT_IMPORT_KINDS } from "../import-export/import-documents.js";
import type { MappedRow } from "../import-export/import-engine.js";
import { todayAt } from "./test-clock.js";

/** R14-2 (S18-2 + S19-3): Active / Inactive masters. Inactive = hidden and frozen; refused while anything is open. */
function setup() {
  const repository = new AccountingRepository(":memory:", todayAt("2025-12-01"));
  const companyId = repository.createCompany({ name: "Test Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Acme Books" });
  return { repository, companyId, businessId, customerId };
}

const draft = (r: AccountingRepository, id: string, businessId: string, customerId: string, paymentAccount: "CASH" | "RECEIVABLES" = "RECEIVABLES") =>
  r.saveDraft({
    id, number: id.toUpperCase(), businessId, customerId, paymentAccount, status: "DRAFT",
    lines: [{ description: "Thing", quantity: 1, unitPricePaise: 1000 }],
  });

describe("inactivating a master is refused while anything is open on it", () => {
  it("customer: open draft, then unpaid invoice, then allowed once clear; reactivation always allowed", () => {
    const { repository, businessId, customerId } = setup();
    try {
      draft(repository, "inv-1", businessId, customerId);
      expect(() => repository.setCustomerActive(customerId, false)).toThrow("cannot be made inactive yet");
      repository.finalizeInvoice("inv-1");
      expect(() => repository.setCustomerActive(customerId, false)).toThrow("cannot be made inactive yet");
      repository.recordPayment("inv-1", 1000, "2026-11-23");
      repository.setCustomerActive(customerId, false);
      expect(repository.getCustomer(customerId).active).toBe(false);
      expect(repository.listAuditEvents(customerId).map((e) => e.action)).toContain("customer.deactivated");
      repository.setCustomerActive(customerId, true);
      expect(repository.getCustomer(customerId).active).toBe(true);
    } finally {
      repository.close();
    }
  });

  it("item: stock on hand refuses; clear item is allowed", () => {
    const { repository, companyId, businessId } = setup();
    try {
      const stocked = repository.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
      repository.addStockMovement({ itemId: stocked, movementType: "OPENING", quantity: 3, unitCostPaise: 100, businessId, occurredOn: "2026-01-01" });
      expect(() => repository.setItemActive(stocked, false)).toThrow("cannot be made inactive yet");
      const clear = repository.createItem({ companyId, name: "Service", unit: "job" });
      repository.setItemActive(clear, false);
      expect(repository.listItems(companyId, { activeOnly: true }).map((i) => i.id)).toEqual([stocked]);
    } finally {
      repository.close();
    }
  });

  it("project: no end-date rule (P8-Q2); open drafts refuse; customer hosting an active project cannot go inactive", () => {
    const { repository, companyId, customerId } = setup();
    try {
      const noEnd = repository.createProject({ companyId, customerId: customerId, name: "No end" });
      repository.setProjectActive(noEnd, false); // open-ended projects can be closed
      repository.setProjectActive(noEnd, true);
      const future = repository.createProject({ companyId, customerId: customerId, name: "Future", endsAt: "2027-01-01" });
      repository.setProjectActive(future, false); // and before the end date
      repository.setProjectActive(future, true);
      const over = repository.createProject({ companyId, customerId: customerId, name: "Over", endsAt: "2025-01-01" });
      expect(() => repository.setCustomerActive(customerId, false)).toThrow("cannot be made inactive yet");
      repository.setProjectActive(over, false);
      expect(repository.listProjects(companyId, { activeOnly: true }).map((f) => f.id)).not.toContain(over);
      expect(repository.listProjects(companyId).map((f) => f.id)).toContain(over);
      repository.setProjectActive(over, true);
      expect(repository.listProjects(companyId, { activeOnly: true }).map((f) => f.id)).toContain(over);
    } finally {
      repository.close();
    }
  });
});

describe("an inactive master is frozen", () => {
  it("a new invoice naming an inactive customer is refused, and so is editing it", () => {
    const { repository, businessId, customerId } = setup();
    try {
      repository.setCustomerActive(customerId, false);
      expect(() => draft(repository, "inv-9", businessId, customerId)).toThrow("is inactive. Reactivate it first");
      expect(() => repository.updateCustomer(customerId, { name: "Renamed" })).toThrow("is inactive. Reactivate it first");
      repository.setCustomerActive(customerId, true);
      draft(repository, "inv-9", businessId, customerId);
    } finally {
      repository.close();
    }
  });
});

describe("FIX-4 RB-3: the remaining doors refuse an inactive master", () => {
  const INACTIVE = "is inactive. Reactivate it first";

  it("stock movement and stock write-down refuse an inactive item", () => {
    const { repository, companyId, businessId } = setup();
    try {
      const itemId = repository.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
      repository.setItemActive(itemId, false);
      const move = () => repository.addStockMovement({ itemId, movementType: "OPENING", quantity: 2, unitCostPaise: 100, businessId, occurredOn: "2026-01-01" });
      expect(move).toThrow(INACTIVE);
      expect(() => repository.writeDownStock({ itemId, quantity: 1, businessId, occurredOn: "2026-01-02" })).toThrow(INACTIVE);
      repository.setItemActive(itemId, true);
      move();
      repository.writeDownStock({ itemId, quantity: 1, businessId, occurredOn: "2026-01-02" });
    } finally {
      repository.close();
    }
  });

  it("a recurring invoice template refuses an inactive customer", () => {
    const { repository, businessId, customerId } = setup();
    try {
      const create = () => repository.createRecurringInvoiceTemplate({
        businessId, customerId, paymentAccount: "RECEIVABLES", frequency: "MONTHLY", startDate: "2026-12-01",
        lines: [{ description: "Subscription", quantity: 1, unitPricePaise: 1000 }],
      });
      repository.setCustomerActive(customerId, false);
      expect(create).toThrow(INACTIVE);
      repository.setCustomerActive(customerId, true);
      create();
    } finally {
      repository.close();
    }
  });

  it("opening balances and opening credits refuse an inactive customer or supplier", () => {
    const { repository, companyId, businessId, customerId } = setup();
    try {
      const supplierId = repository.createSupplier({ companyId, name: "Paper Mill" });
      repository.setCustomerActive(customerId, false);
      repository.setSupplierActive(supplierId, false);
      const base = { businessId, asAt: "2025-03-31", amountPaise: 5000, confirmBackdatedMonth: true };
      expect(() => repository.saveOpeningCustomerBalance({ ...base, id: "ocb", customerId, incomePaise: 0 })).toThrow(INACTIVE);
      expect(() => repository.saveOpeningCustomerCredit({ ...base, id: "occ", customerId })).toThrow(INACTIVE);
      expect(() => repository.saveOpeningSupplierBalance({ ...base, id: "osb", supplierId })).toThrow(INACTIVE);
      expect(() => repository.saveOpeningSupplierCredit({ ...base, id: "osc", supplierId })).toThrow(INACTIVE);
      repository.setCustomerActive(customerId, true);
      repository.setSupplierActive(supplierId, true);
      repository.saveOpeningCustomerBalance({ ...base, id: "ocb", customerId, incomePaise: 0 });
      repository.saveOpeningSupplierBalance({ ...base, id: "osb", supplierId });
    } finally {
      repository.close();
    }
  });
});

describe("importing rows that name an inactive master (Q6)", () => {
  const invoices = DOCUMENT_IMPORT_KINDS.find((k) => k.kind === "invoices");
  const row = (invoiceDate: string, number: string): MappedRow => ({
    rowNumber: 2,
    values: { number, invoiceDate, customer: "Acme Books", description: "Book", quantity: "1", unitPrice: "100" },
  });
  const post = (w: ReturnType<typeof setup>, r: MappedRow) =>
    w.repository.db.transaction(() =>
      invoices!.post({ repository: w.repository, companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD" }, [r]),
    )();

  it("a row naming an inactive customer is rejected with 'reactivate first'; a pre-opening row fails on the opening date, never history", () => {
    const w = setup();
    try {
      w.repository.saveOpeningBalances({
        id: "ob1", businessId: w.businessId, asAt: "2026-03-31",
        lines: [{ account: "CASH", debitPaise: 1_000_000, creditPaise: 0 }, { account: "CAPITAL", debitPaise: 0, creditPaise: 1_000_000 }],
      });
      w.repository.setCustomerActive(w.customerId, false);
      expect(() => post(w, row("2026-11-01", "INV-NEW"))).toThrow("Reactivate it first");
      // S21-3: nothing is kept as history now; a pre-opening row fails on the opening date.
      expect(() => post(w, row("2026-03-01", "INV-OLD"))).toThrow("on or before your opening date (2026-03-31)");
      expect(w.repository.listInvoices(w.businessId)).toEqual([]);
    } finally {
      w.repository.close();
    }
  });
});
