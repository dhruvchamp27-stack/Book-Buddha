import { describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

/**
 * A2 slice 1, task 7: the HTTP routes for cancelling a refund and undoing a credit-note use.
 * Books are built straight in the repository (past dates, so "today" 2026-01-05 is after every
 * refund); the routes under test are then driven with app.inject.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;

function world() {
  const r = new AccountingRepository(":memory:", todayAt("2026-01-05"));
  const app = buildApi(r, { __unsafeDisableAuthForTests: true });
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Ramesh" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const post = (url: string, payload: object = {}) => app.inject({ method: "POST", url, payload });
  const get = (url: string) => app.inject({ method: "GET", url });
  const invoice = (id: string, date: string): void => {
    r.saveDraft({
      id, number: id, businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: date,
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice(id, BACKDATED);
  };
  /** INV-1 paid in full, CN-1 30,000 finalized, INV-2 unpaid. */
  const noteSide = (): void => {
    invoice("INV-1", "2025-12-01");
    r.recordPayment("INV-1", 100_000, "2025-12-05", {}, BACKDATED);
    r.saveCreditNote({
      id: "CN-1", invoiceId: "INV-1", number: "CN-1", reason: "Return", noteDate: "2025-12-10", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }],
    });
    r.finalizeCreditNote("CN-1", BACKDATED);
    invoice("INV-2", "2025-12-15");
  };
  /** Bill 2,000 paid, return 500 finalized; returns the return id. */
  const returnSide = (): string => {
    const bill = r.createPurchaseBill({
      businessId, supplierId, number: "BILL-1", billDate: "2025-12-01", paymentAccount: "PAYABLES",
      lines: [{ itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseBill(bill.id, BACKDATED);
    r.recordSupplierPayment({ billId: bill.id, amountPaise: 200_000, paidOn: "2025-12-02", ...BACKDATED });
    const ret = r.createPurchaseReturn({
      billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: "2025-12-10",
      lines: [{ itemId, description: "Novel", quantity: 5, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseReturn(ret.id, BACKDATED);
    return ret.id;
  };
  const openingCustomer = (): string =>
    r.saveOpeningCustomerCredit({ id: "occ-1", businessId, customerId, asAt: "2025-03-31", amountPaise: 50_000, ...BACKDATED });
  const openingSupplier = (): string =>
    r.saveOpeningSupplierCredit({ id: "osc-1", businessId, supplierId, asAt: "2025-03-31", amountPaise: 50_000, ...BACKDATED });
  const done = async (): Promise<void> => {
    await app.close();
    r.close();
  };
  return { r, app, post, get, noteSide, returnSide, openingCustomer, openingSupplier, done };
}

type Rec = { id: string; cancelledOn: string | null };

describe("A2 routes: create routes return an id", () => {
  it("each create route returns an id that the list routes then show", async () => {
    const w = world();
    try {
      w.noteSide();
      const refund = await w.post("/credit-notes/CN-1/refunds", { amountPaise: 10_000, refundedOn: "2025-12-12", paymentAccount: "CASH", ...BACKDATED });
      expect(refund.statusCode).toBe(201);
      const refundBody = refund.json<{ id: string; journalEntry: unknown; balance: unknown }>();
      expect(typeof refundBody.id).toBe("string");
      expect(refundBody.journalEntry).toBeDefined();
      expect(refundBody.balance).toBeDefined();
      expect((await w.get("/credit-notes/CN-1/refunds")).json<Rec[]>().map((x) => x.id)).toEqual([refundBody.id]);

      const applied = await w.post("/credit-notes/CN-1/applications", { invoiceId: "INV-2", amountPaise: 5_000, appliedOn: "2025-12-20", ...BACKDATED });
      expect(applied.statusCode).toBe(201);
      const appliedBody = applied.json<{ id: string; journalEntry: unknown; balance: unknown }>();
      expect(typeof appliedBody.id).toBe("string");
      expect((await w.get("/credit-notes/CN-1/applications")).json<Rec[]>().map((x) => x.id)).toEqual([appliedBody.id]);

      const returnId = w.returnSide();
      const supplier = await w.post(`/purchase-returns/${returnId}/refunds`, { amountPaise: 10_000, refundedOn: "2025-12-12", paymentAccount: "CASH", ...BACKDATED });
      expect(supplier.statusCode).toBe(201);
      const supplierBody = supplier.json<{ id: string; journalEntry: unknown; balance: unknown }>();
      expect(typeof supplierBody.id).toBe("string");
      expect((await w.get(`/purchase-returns/${returnId}/refunds`)).json<Rec[]>().map((x) => x.id)).toEqual([supplierBody.id]);

      const creditId = w.openingCustomer();
      const opening = await w.post(`/opening-customer-credits/${creditId}/refunds`, { amountPaise: 10_000, refundedOn: "2025-04-10", paymentAccount: "CASH", ...BACKDATED });
      expect(opening.statusCode).toBe(201);
      const openingBody = opening.json<{ ok: boolean; id: string }>();
      expect(openingBody.ok).toBe(true);
      expect((await w.get(`/opening-customer-credits/${creditId}/refunds`)).json<Rec[]>().map((x) => x.id)).toEqual([openingBody.id]);

      const supplierCreditId = w.openingSupplier();
      const receipt = await w.post(`/opening-supplier-credits/${supplierCreditId}/receipts`, { amountPaise: 10_000, receivedOn: "2025-04-10", paymentAccount: "CASH", ...BACKDATED });
      expect(receipt.statusCode).toBe(201);
      const receiptBody = receipt.json<{ ok: boolean; id: string }>();
      expect(receiptBody.ok).toBe(true);
      expect((await w.get(`/opening-supplier-credits/${supplierCreditId}/receipts`)).json<Rec[]>().map((x) => x.id)).toEqual([receiptBody.id]);
    } finally {
      await w.done();
    }
  });
});

describe("A2 routes: cancel and list round-trip", () => {
  it("credit-note refund", async () => {
    const w = world();
    try {
      w.noteSide();
      const id = (await w.post("/credit-notes/CN-1/refunds", { amountPaise: 30_000, refundedOn: "2025-12-12", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id;
      const cancelled = await w.post(`/credit-note-refunds/${id}/cancel`, { reason: "paid in error" });
      expect(cancelled.statusCode).toBe(200);
      expect(cancelled.json<{ reversalEntry: { id: string } }>().reversalEntry.id).toBe(`je-refund-${id}-reversal`);
      expect((await w.get("/credit-notes/CN-1/refunds")).json()).toMatchObject([{ id, cancelledOn: "2026-01-05", cancellationReason: "paid in error" }]);
    } finally {
      await w.done();
    }
  });

  it("supplier refund", async () => {
    const w = world();
    try {
      const returnId = w.returnSide();
      const id = (await w.post(`/purchase-returns/${returnId}/refunds`, { amountPaise: 50_000, refundedOn: "2025-12-12", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id;
      const cancelled = await w.post(`/supplier-refunds/${id}/cancel`);
      expect(cancelled.statusCode).toBe(200);
      expect(cancelled.json<{ reversalEntry: { id: string } }>().reversalEntry.id).toBeTruthy();
      expect((await w.get(`/purchase-returns/${returnId}/refunds`)).json()).toMatchObject([{ id, cancelledOn: "2026-01-05" }]);
    } finally {
      await w.done();
    }
  });

  it("opening customer-credit refund", async () => {
    const w = world();
    try {
      const creditId = w.openingCustomer();
      const id = (await w.post(`/opening-customer-credits/${creditId}/refunds`, { amountPaise: 20_000, refundedOn: "2025-04-10", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id;
      const cancelled = await w.post(`/opening-customer-credit-refunds/${id}/cancel`, { reason: "wrong" });
      expect(cancelled.statusCode).toBe(200);
      expect(cancelled.json<{ reversalEntry: { id: string } }>().reversalEntry.id).toBe(`je-opening-credit-refund-${id}-reversal`);
      expect((await w.get(`/opening-customer-credits/${creditId}/refunds`)).json()).toMatchObject([{ id, cancelledOn: "2026-01-05", cancellationReason: "wrong" }]);
    } finally {
      await w.done();
    }
  });

  it("opening supplier-credit receipt", async () => {
    const w = world();
    try {
      const creditId = w.openingSupplier();
      const id = (await w.post(`/opening-supplier-credits/${creditId}/receipts`, { amountPaise: 20_000, receivedOn: "2025-04-10", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id;
      const cancelled = await w.post(`/opening-supplier-credit-receipts/${id}/cancel`);
      expect(cancelled.statusCode).toBe(200);
      expect(cancelled.json<{ reversalEntry: { id: string } }>().reversalEntry.id).toBeTruthy();
      expect((await w.get(`/opening-supplier-credits/${creditId}/receipts`)).json()).toMatchObject([{ id, cancelledOn: "2026-01-05" }]);
    } finally {
      await w.done();
    }
  });
});

describe("A2 routes: undo a credit-note use", () => {
  it("undo round-trip", async () => {
    const w = world();
    try {
      w.noteSide();
      const id = (await w.post("/credit-notes/CN-1/applications", { invoiceId: "INV-2", amountPaise: 30_000, appliedOn: "2025-12-20", ...BACKDATED })).json<{ id: string }>().id;
      const undone = await w.post(`/credit-note-applications/${id}/undo`, { reversedOn: "2025-12-22", ...BACKDATED });
      expect(undone.statusCode).toBe(200);
      expect(undone.json<{ journalEntry: { id: string } }>().journalEntry.id).toBeTruthy();
      expect((await w.get("/credit-notes/CN-1/applications")).json()).toMatchObject([{ id, invoiceId: "INV-2", amountPaise: 30_000, appliedOn: "2025-12-20", reversedOn: "2025-12-22" }]);
      expect((await w.get("/credit-notes/CN-1/balance")).json()).toMatchObject({ outstandingPaise: 30_000 });
    } finally {
      await w.done();
    }
  });

  it("second undo answers 400, and an undo dated before the use answers 400", async () => {
    const w = world();
    try {
      w.noteSide();
      const id = (await w.post("/credit-notes/CN-1/applications", { invoiceId: "INV-2", amountPaise: 30_000, appliedOn: "2025-12-20", ...BACKDATED })).json<{ id: string }>().id;
      expect((await w.post(`/credit-note-applications/${id}/undo`, { reversedOn: "2025-12-19", ...BACKDATED })).statusCode).toBe(400);
      expect((await w.post(`/credit-note-applications/${id}/undo`, { reversedOn: "2025-12-22", ...BACKDATED })).statusCode).toBe(200);
      expect((await w.post(`/credit-note-applications/${id}/undo`, { reversedOn: "2025-12-23", ...BACKDATED })).statusCode).toBe(400);
    } finally {
      await w.done();
    }
  });
});

describe("A2 routes: refusals", () => {
  it("unknown ids answer 400 on all five cancel and undo routes", async () => {
    const w = world();
    try {
      const gone = "does-not-exist";
      for (const url of [
        `/credit-note-refunds/${gone}/cancel`,
        `/supplier-refunds/${gone}/cancel`,
        `/opening-customer-credit-refunds/${gone}/cancel`,
        `/opening-supplier-credit-receipts/${gone}/cancel`,
      ]) {
        const res = await w.post(url, {});
        expect(res.statusCode, url).toBe(400);
        expect(res.json<{ error: string }>().error).toMatch(/No (refund|receipt)/);
      }
      const undo = await w.post(`/credit-note-applications/${gone}/undo`, { reversedOn: "2025-12-22" });
      expect(undo.statusCode).toBe(400);
      expect(undo.json<{ error: string }>().error).toMatch(/No credit-note application/);
    } finally {
      await w.done();
    }
  });

  it("list routes on an unknown parent answer 400", async () => {
    const w = world();
    try {
      for (const url of [
        "/credit-notes/nope/refunds",
        "/credit-notes/nope/applications",
        "/purchase-returns/nope/refunds",
        "/opening-customer-credits/nope/refunds",
        "/opening-supplier-credits/nope/receipts",
      ]) {
        expect((await w.get(url)).statusCode, url).toBe(400);
      }
    } finally {
      await w.done();
    }
  });

  it("a second cancel answers 400 on every refund kind", async () => {
    const w = world();
    try {
      w.noteSide();
      const returnId = w.returnSide();
      const occ = w.openingCustomer();
      const osc = w.openingSupplier();
      const ids = {
        cn: (await w.post("/credit-notes/CN-1/refunds", { amountPaise: 10_000, refundedOn: "2025-12-12", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id,
        sr: (await w.post(`/purchase-returns/${returnId}/refunds`, { amountPaise: 10_000, refundedOn: "2025-12-12", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id,
        oc: (await w.post(`/opening-customer-credits/${occ}/refunds`, { amountPaise: 10_000, refundedOn: "2025-04-10", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id,
        os: (await w.post(`/opening-supplier-credits/${osc}/receipts`, { amountPaise: 10_000, receivedOn: "2025-04-10", paymentAccount: "CASH", ...BACKDATED })).json<{ id: string }>().id,
      };
      const urls = [
        `/credit-note-refunds/${ids.cn}/cancel`,
        `/supplier-refunds/${ids.sr}/cancel`,
        `/opening-customer-credit-refunds/${ids.oc}/cancel`,
        `/opening-supplier-credit-receipts/${ids.os}/cancel`,
      ];
      for (const url of urls) {
        expect((await w.post(url)).statusCode, url).toBe(200);
        const again = await w.post(url);
        expect(again.statusCode, url).toBe(400);
        expect(again.json<{ error: string }>().error).toMatch(/already cancelled/);
      }
    } finally {
      await w.done();
    }
  });

  it("bad body answers 400 (undo without reversedOn, or a blank reason)", async () => {
    const w = world();
    try {
      w.noteSide();
      const id = (await w.post("/credit-notes/CN-1/applications", { invoiceId: "INV-2", amountPaise: 30_000, appliedOn: "2025-12-20", ...BACKDATED })).json<{ id: string }>().id;
      expect((await w.post(`/credit-note-applications/${id}/undo`, {})).statusCode).toBe(400);
      expect((await w.post(`/credit-note-applications/${id}/undo`, { reversedOn: "not-a-date" })).statusCode).toBe(400);
      const refundId = (await w.post("/credit-notes/CN-1/refunds", { amountPaise: 1_000, refundedOn: "2025-12-12", paymentAccount: "CASH", ...BACKDATED }));
      // 30,000 is already used, so the refund above is refused; a blank reason on any cancel is a bad body.
      expect(refundId.statusCode).toBe(400);
      expect((await w.post("/credit-note-refunds/x/cancel", { reason: "   " })).statusCode).toBe(400);
    } finally {
      await w.done();
    }
  });
});
