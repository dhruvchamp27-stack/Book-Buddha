import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

/**
 * Slice 6.0b: POST /purchase-returns/preview and GET /purchase-returns/:id/totals. The preview must equal what
 * finalizing then posts (compared line by line on the journal entry), and must save nothing.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;

describe("purchase return preview and saved return totals", () => {
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;
  let companyId: string;
  let businessId: string;
  let supplierId: string;
  let novelId: string;
  let freightId: string;

  beforeEach(async () => {
    repo = new AccountingRepository(":memory:", todayAt("2026-01-05"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
    companyId = repo.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
    businessId = repo.createBusiness({ companyId, name: "Books" });
    supplierId = repo.createSupplier({ companyId, name: "Paper Co" });
    novelId = repo.createItem({ companyId, name: "Novel A", unit: "each", trackStock: true });
    freightId = repo.createItem({ companyId, name: "Freight", unit: "each", trackStock: false });
  });
  afterEach(async () => {
    await app.close();
    repo.close();
  });

  const call = async (method: "GET" | "POST", url: string, payload?: object) => {
    const r = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    return { status: r.statusCode, body: r.json() as any };
  };
  const counts = () => ["purchase_returns", "purchase_return_lines", "journal_entries", "journal_lines", "stock_movements", "audit_events"]
    .map((t) => { try { return (repo.db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n; } catch { return -1; } });
  const mkBill = (over: Record<string, unknown> = {}): string => {
    const b = repo.createPurchaseBill({
      businessId, supplierId, number: "PB-1", billDate: "2025-10-01", paymentAccount: "PAYABLES",
      lines: [{ itemId: novelId, description: "Novel A", quantity: 120, unitPricePaise: 15_000 }], ...over,
    } as Parameters<AccountingRepository["createPurchaseBill"]>[0]);
    repo.finalizePurchaseBill(b.id, BACKDATED);
    return b.id;
  };
  const lineOf = (quantity: number, unitPricePaise = 15_000) => ({ itemId: novelId, description: "Novel A", quantity, unitPricePaise });
  const postedLines = (entryId: string) =>
    (repo.db.prepare("SELECT account, debit_paise, credit_paise FROM journal_lines WHERE journal_entry_id = ? ORDER BY account, debit_paise, credit_paise").all(entryId) as any[]);

  it("PR-001: PB-001 120 Novel A @ 150 fully paid, return 10 -> value 150,000, all of it supplier credit; nothing saved", async () => {
    const billId = mkBill();
    repo.recordSupplierPayment({ billId, amountPaise: 1_800_000, paidOn: "2025-10-02", ...BACKDATED });
    const before = counts();
    const r = await call("POST", "/purchase-returns/preview", { billId, returnDate: "2025-10-10", lines: [lineOf(10)] });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      grossValuePaise: 150_000, valuePaise: 150_000, taxPaise: 0, taxGroups: [], roundOffPaise: 0, totalPaise: 150_000,
      fromPayablesPaise: 0, toSupplierCreditsPaise: 150_000,
    });
    expect(counts()).toEqual(before);
  });

  it("a GST bill part-paid: the preview's split matches the entry finalize then posts, and the saved return shows the same", async () => {
    const billId = mkBill({ taxType: "CGST_SGST", taxRateBasisPoints: 1800 }); // 18,000 + 3,240 GST = 21,240
    repo.recordSupplierPayment({ billId, amountPaise: 2_000_000, paidOn: "2025-10-02", ...BACKDATED }); // 1,240 still owed
    const body = { billId, returnDate: "2025-10-10", lines: [lineOf(20)] }; // 3,000 + 540 GST = 3,540 owed back
    const before = counts();
    const preview = (await call("POST", "/purchase-returns/preview", body)).body;
    expect(counts()).toEqual(before);
    expect(preview).toMatchObject({ valuePaise: 300_000, taxPaise: 54_000, totalPaise: 354_000, fromPayablesPaise: 124_000, toSupplierCreditsPaise: 230_000 });
    expect(preview.taxGroups).toEqual([{ rateBasisPoints: 1800, taxPaise: 54_000, cgstPaise: 27_000, sgstPaise: 27_000, igstPaise: 0 }]);

    const created = await call("POST", "/purchase-returns", { ...body, reason: "Faulty" });
    expect(created.status).toBe(201);
    const draftTotals = (await call("GET", `/purchase-returns/${created.body.id}/totals`)).body;
    expect(draftTotals).toEqual(preview);
    repo.finalizePurchaseReturn(created.body.id, BACKDATED);
    const posted = postedLines(`je-purchase-return-${created.body.id}`);
    const sum = (account: string, side: "debit_paise" | "credit_paise") => posted.filter((l) => l.account === account).reduce((t, l) => t + l[side], 0);
    expect(sum("PAYABLES", "debit_paise")).toBe(preview.fromPayablesPaise);
    expect(sum("SUPPLIER_CREDITS", "debit_paise")).toBe(preview.toSupplierCreditsPaise);
    expect(sum("INPUT_CGST", "credit_paise")).toBe(preview.taxGroups[0].cgstPaise);
    expect(sum("INPUT_SGST", "credit_paise")).toBe(preview.taxGroups[0].sgstPaise);
    expect(sum("INVENTORY", "credit_paise") + sum("EXPENSE", "credit_paise") - sum("PURCHASE_DISCOUNT", "debit_paise")).toBe(preview.valuePaise);
    // finalized: read back off the posted entry, still the same figures
    expect((await call("GET", `/purchase-returns/${created.body.id}/totals`)).body).toEqual(preview);
  });

  it("a bill with a header discount previews the discount-adjusted value finalize posts", async () => {
    const billId = mkBill({
      discountPaise: 60_000, taxType: "IGST", taxRateBasisPoints: 500,
      lines: [{ itemId: novelId, description: "Novel A", quantity: 40, unitPricePaise: 15_000 }, { itemId: freightId, description: "Freight", quantity: 1, unitPricePaise: 20_000 }],
    });
    const body = { billId, returnDate: "2025-10-10", lines: [lineOf(10)] };
    const preview = (await call("POST", "/purchase-returns/preview", body)).body;
    expect(preview.grossValuePaise).toBe(150_000);
    expect(preview.valuePaise).toBeLessThan(150_000); // the stock lot carries the discount
    expect(preview.taxGroups).toHaveLength(1);
    expect(preview.taxGroups[0]).toMatchObject({ igstPaise: preview.taxPaise, cgstPaise: 0, sgstPaise: 0 });
    const created = await call("POST", "/purchase-returns", { ...body, reason: "Faulty" });
    repo.finalizePurchaseReturn(created.body.id, BACKDATED);
    const posted = postedLines(`je-purchase-return-${created.body.id}`);
    const sum = (account: string, side: "debit_paise" | "credit_paise") => posted.filter((l) => l.account === account).reduce((t, l) => t + l[side], 0);
    expect(sum("INVENTORY", "credit_paise") + sum("EXPENSE", "credit_paise") - sum("PURCHASE_DISCOUNT", "debit_paise")).toBe(preview.valuePaise);
    expect(sum("INPUT_IGST", "credit_paise")).toBe(preview.taxPaise);
    expect(sum("PAYABLES", "debit_paise")).toBe(preview.fromPayablesPaise);
    expect(sum("SUPPLIER_CREDITS", "debit_paise")).toBe(preview.toSupplierCreditsPaise);
  });

  it("refusals are a plain 400 with the server's own words: over-return, draft bill, unknown bill, no lines", async () => {
    const billId = mkBill();
    const over = await call("POST", "/purchase-returns/preview", { billId, lines: [lineOf(121)] });
    expect(over.status).toBe(400);
    expect(typeof over.body.error).toBe("string");
    const draft = repo.createPurchaseBill({ businessId, supplierId, number: "PB-D", billDate: "2025-10-01", paymentAccount: "PAYABLES", lines: [lineOf(1)] });
    const d = await call("POST", "/purchase-returns/preview", { billId: draft.id, lines: [lineOf(1)] });
    expect(d.status).toBe(400);
    expect(d.body.error).toMatch(/finalized/);
    expect((await call("POST", "/purchase-returns/preview", { billId: "nope", lines: [lineOf(1)] })).status).toBe(400);
    expect((await call("POST", "/purchase-returns/preview", { billId, lines: [] })).status).toBe(400);
  });

  it("stock already sold cannot be returned: plain 400", async () => {
    const billId = mkBill({ lines: [lineOf(5)] });
    // sell the stock through an invoice so the bill's lot is gone
    const customerId = repo.createCustomer({ companyId, name: "Cust" });
    repo.saveDraft({ id: "INV-1", number: "INV-1", businessId, customerId, paymentAccount: "RECEIVABLES", status: "DRAFT", taxType: "NONE", taxRateBasisPoints: 0, invoiceDate: "2025-10-05", lines: [{ itemId: novelId, description: "Novel A", quantity: 5, unitPricePaise: 20_000 }] });
    repo.finalizeInvoice("INV-1", BACKDATED);
    const r = await call("POST", "/purchase-returns/preview", { billId, lines: [lineOf(1)] });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/still in stock/);
  });

  it("unknown return id is 404", async () => {
    expect((await call("GET", "/purchase-returns/nope/totals")).status).toBe(404);
  });
});
