import { describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

/** A2 slice 2, task 2: the "Return and refund now" routes. */

function world() {
  const r = new AccountingRepository(":memory:", todayAt("2026-01-05"));
  const app = buildApi(r, { __unsafeDisableAuthForTests: true });
  const companyId = r.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = r.createBusiness({ companyId, name: "Books" });
  const customerId = r.createCustomer({ companyId, name: "Ramesh" });
  const supplierId = r.createSupplier({ companyId, name: "Paper Co" });
  const itemId = r.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const post = (url: string, payload: object = {}) => app.inject({ method: "POST", url, payload });
  const invoice = (paymentAccount: "CASH" | "RECEIVABLES"): void => {
    r.saveDraft({
      id: "INV-1", number: "INV-1", businessId, customerId, paymentAccount, status: "DRAFT",
      taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2026-01-05",
      lines: [{ itemId, description: "Line", quantity: 1, unitPricePaise: 100_000 }],
    });
    r.finalizeInvoice("INV-1");
  };
  const bill = (paymentAccount: "CASH" | "PAYABLES"): string => {
    const b = r.createPurchaseBill({
      businessId, supplierId, number: "BILL-1", billDate: "2026-01-05", paymentAccount,
      lines: [{ itemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
    });
    r.finalizePurchaseBill(b.id);
    return b.id;
  };
  const noteBody = (extra: object = {}) => ({
    invoiceId: "INV-1", reason: "Return", noteDate: "2026-01-05", paymentAccount: "CASH",
    lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 30_000 }], ...extra,
  });
  const returnBody = (billId: string, extra: object = {}) => ({
    billId, reason: "Faulty", returnDate: "2026-01-05", paymentAccount: "CASH",
    lines: [{ itemId, description: "Line", quantity: 5, unitPricePaise: 10_000 }], ...extra,
  });
  const count = (table: string): number => (r.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
  const done = async (): Promise<void> => { await app.close(); r.close(); };
  return { r, post, invoice, bill, noteBody, returnBody, count, done };
}

describe("A2 slice 2 routes: return and refund now", () => {
  it("POST /credit-notes/return-and-refund gives 201 with the ids, entries and balance", async () => {
    const w = world();
    try {
      w.invoice("CASH");
      const res = await w.post("/credit-notes/return-and-refund", w.noteBody());
      expect(res.statusCode).toBe(201);
      const body = res.json<{ creditNoteId: string; refundId: string; noteEntry: { id: string }; refundEntry: { id: string }; balance: { refundablePaise: number; outstandingPaise: number } }>();
      expect(body.creditNoteId).toMatch(/^[0-9a-f-]{36}$/);
      expect(body.refundId).toMatch(/^[0-9a-f-]{36}$/);
      expect(body.noteEntry.id).toBe(`je-credit-note-${body.creditNoteId}`);
      expect(body.refundEntry.id).toBe(`je-refund-${body.refundId}`);
      expect(body.balance).toMatchObject({ refundablePaise: 30_000, outstandingPaise: 0 });
    } finally { await w.done(); }
  });

  it("credit note route: 400 for a credit invoice, a missing account, an unknown invoice, a client number", async () => {
    const w = world();
    try {
      w.invoice("RECEIVABLES");
      const credit = await w.post("/credit-notes/return-and-refund", w.noteBody());
      expect(credit.statusCode).toBe(400);
      expect(credit.json<{ error: string }>().error).toContain("This sale was on credit");
      const noAccount = await w.post("/credit-notes/return-and-refund", w.noteBody({ paymentAccount: undefined }));
      expect(noAccount.statusCode).toBe(400);
      const unknown = await w.post("/credit-notes/return-and-refund", w.noteBody({ invoiceId: "NOPE" }));
      expect(unknown.statusCode).toBe(400);
      const numbered = await w.post("/credit-notes/return-and-refund", w.noteBody({ number: "CN-9" }));
      expect(numbered.statusCode).toBe(400);
      expect(w.count("credit_notes")).toBe(0);
    } finally { await w.done(); }
  });

  it("POST /purchase-returns/return-and-refund gives 201 and 400s mirror the sale side", async () => {
    const w = world();
    try {
      const billId = w.bill("CASH");
      const res = await w.post("/purchase-returns/return-and-refund", w.returnBody(billId));
      expect(res.statusCode).toBe(201);
      const body = res.json<{ purchaseReturnId: string; refundId: string; noteEntry: { id: string }; refundEntry: { id: string }; balance: { creditPaise: number; outstandingPaise: number } }>();
      expect(body.noteEntry.id).toBe(`je-purchase-return-${body.purchaseReturnId}`);
      expect(body.refundEntry.id).toBe(`je-supplier-refund-${body.refundId}`);
      expect(body.balance).toMatchObject({ creditPaise: 50_000, outstandingPaise: 0 });

      const noAccount = await w.post("/purchase-returns/return-and-refund", w.returnBody(billId, { paymentAccount: undefined }));
      expect(noAccount.statusCode).toBe(400);
      const unknown = await w.post("/purchase-returns/return-and-refund", w.returnBody("NOPE"));
      expect(unknown.statusCode).toBe(400);
      expect(w.count("purchase_returns")).toBe(1);
    } finally { await w.done(); }
  });

  it("purchase return route: 400 for a bill that was on credit", async () => {
    const w = world();
    try {
      const billId = w.bill("PAYABLES");
      const res = await w.post("/purchase-returns/return-and-refund", w.returnBody(billId));
      expect(res.statusCode).toBe(400);
      expect(w.count("purchase_returns")).toBe(0);
    } finally { await w.done(); }
  });
});
