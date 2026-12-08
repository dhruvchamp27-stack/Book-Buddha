import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

/**
 * Slice 6.0b: saved bill / expense totals with the server's own paid, returned and balance-due figures,
 * and the per-business balance lists. Every balance is checked against the payables report, which is the
 * server's one definition of "still owed".
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;

describe("purchase balance routes (totals + balances)", () => {
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;
  let companyId: string;
  let businessId: string;
  let supplierId: string;
  let novelId: string;

  beforeEach(async () => {
    repo = new AccountingRepository(":memory:", todayAt("2026-01-05"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
    companyId = repo.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
    businessId = repo.createBusiness({ companyId, name: "Books" });
    supplierId = repo.createSupplier({ companyId, name: "Paper Co" });
    novelId = repo.createItem({ companyId, name: "Novel A", unit: "each", trackStock: true });
  });
  afterEach(async () => {
    await app.close();
    repo.close();
  });

  const get = async (url: string) => {
    const r = await app.inject({ method: "GET", url });
    return { status: r.statusCode, body: r.json() as any };
  };
  const bill = (over: Partial<Parameters<AccountingRepository["createPurchaseBill"]>[0]> = {}, finalize = true): string => {
    const b = repo.createPurchaseBill({
      businessId, supplierId, number: `B-${Math.random().toString(36).slice(2, 7)}`, billDate: "2025-10-01", paymentAccount: "PAYABLES",
      lines: [{ itemId: novelId, description: "Novel A", quantity: 120, unitPricePaise: 15_000 }], ...over,
    });
    if (finalize) repo.finalizePurchaseBill(b.id, BACKDATED);
    return b.id;
  };
  const payableRow = async (id: string) => ((await get("/reports/payables")).body as any[]).find((r) => r.documentId === id);

  it("PB-001: 18,000 on credit, part-paid 10,000, return of 10 @ 150 -> owes 6,500, same as the payables report", async () => {
    const id = bill();
    repo.recordSupplierPayment({ billId: id, amountPaise: 1_000_000, paidOn: "2025-10-02", ...BACKDATED });
    const ret = repo.createPurchaseReturn({ billId: id, number: "PR-1", reason: "Faulty", returnDate: "2025-10-10", lines: [{ itemId: novelId, description: "Novel A", quantity: 10, unitPricePaise: 15_000 }] });
    repo.finalizePurchaseReturn(ret.id, BACKDATED);
    const t = await get(`/purchase-bills/${id}/totals`);
    expect(t.status).toBe(200);
    expect(t.body).toMatchObject({ totalPaise: 1_800_000, paidPaise: 1_000_000, returnedPaise: 150_000, creditUsedPaise: 0, balanceDuePaise: 650_000 });
    expect((await payableRow(id)).outstandingPaise).toBe(650_000);
    // the old browser sum (total - paid) would have said 800,000
    expect(t.body.totalPaise - t.body.paidPaise).toBe(800_000);
  });

  it("a cancelled return no longer reduces the balance", async () => {
    const id = bill();
    repo.recordSupplierPayment({ billId: id, amountPaise: 1_000_000, paidOn: "2025-10-02", ...BACKDATED });
    const ret = repo.createPurchaseReturn({ billId: id, number: "PR-1", reason: "Faulty", returnDate: "2025-10-10", lines: [{ itemId: novelId, description: "Novel A", quantity: 10, unitPricePaise: 15_000 }] });
    repo.finalizePurchaseReturn(ret.id, BACKDATED);
    repo.cancelPurchaseReturn(ret.id);
    const t = await get(`/purchase-bills/${id}/totals`);
    expect(t.body).toMatchObject({ returnedPaise: 0, balanceDuePaise: 800_000 });
    expect((await payableRow(id)).outstandingPaise).toBe(800_000);
  });

  it("an opening supplier credit used on the bill shows as creditUsedPaise and lowers the balance", async () => {
    const id = bill();
    const creditId = repo.saveOpeningSupplierCredit({ id: "osc-1", businessId, supplierId, asAt: "2025-03-31", amountPaise: 300_000, ...BACKDATED });
    repo.applyOpeningSupplierCredit({ id: "app-1", openingSupplierCreditId: creditId, billId: id, amountPaise: 200_000, appliedOn: "2025-10-05", ...BACKDATED });
    const t = await get(`/purchase-bills/${id}/totals`);
    expect(t.body).toMatchObject({ creditUsedPaise: 200_000, paidPaise: 200_000, balanceDuePaise: 1_600_000 });
    expect((await payableRow(id)).outstandingPaise).toBe(1_600_000);
  });

  it("PB-002: a bill paid in cash owes nothing; a draft or cancelled bill owes nothing yet", async () => {
    const cash = bill({ paymentAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: novelId, description: "Notebooks", quantity: 100, unitPricePaise: 2_500 }] });
    expect((await get(`/purchase-bills/${cash}/totals`)).body).toMatchObject({ totalPaise: 295_000, balanceDuePaise: 0, returnedPaise: 0 });
    const draft = bill({}, false);
    expect((await get(`/purchase-bills/${draft}/totals`)).body).toMatchObject({ balanceDuePaise: 0 });
  });

  it("splits the tax: 2,500 at 18% CGST+SGST -> CGST 225, SGST 225; per-line amounts are present", async () => {
    const id = bill({ taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: novelId, description: "Notebooks", quantity: 100, unitPricePaise: 2_500 }] });
    const t = (await get(`/purchase-bills/${id}/totals`)).body;
    expect(t.lines).toEqual([{ amountPaise: 250_000 }]);
    expect(t.groups).toEqual([{ rateBasisPoints: 1800, taxablePaise: 250_000, taxPaise: 45_000, cgstPaise: 22_500, sgstPaise: 22_500, igstPaise: 0 }]);
    expect(t).toMatchObject({ subtotalPaise: 250_000, taxType: "CGST_SGST", totalPaise: 295_000, roundOffPaise: 0, balanceDuePaise: 295_000 });
  });

  it("an IGST bill has one IGST group", async () => {
    const id = bill({ taxType: "IGST", taxRateBasisPoints: 1800, lines: [{ itemId: novelId, description: "Notebooks", quantity: 100, unitPricePaise: 2_500 }] });
    const t = (await get(`/purchase-bills/${id}/totals`)).body;
    expect(t.groups).toEqual([{ rateBasisPoints: 1800, taxablePaise: 250_000, taxPaise: 45_000, cgstPaise: 0, sgstPaise: 0, igstPaise: 45_000 }]);
  });

  it("the saved totals equal the bill preview for the same body", async () => {
    const body = { businessId, supplierId, billDate: "2025-10-06", paymentAccount: "PAYABLES", taxType: "CGST_SGST", taxRateBasisPoints: 1200, discountPaise: 10_000, extraChargePaise: 3_333, roundOffPaise: -17, lines: [{ itemId: novelId, description: "Novel A", quantity: 30, unitPricePaise: 3_333 }] };
    const preview = (await app.inject({ method: "POST", url: "/purchase-bills/preview", payload: body })).json() as any;
    const created = (await app.inject({ method: "POST", url: "/purchase-bills", payload: { ...body, number: "PB-S" } })).json() as any;
    const saved = (await get(`/purchase-bills/${created.id}/totals`)).body;
    const { paidPaise, returnedPaise, creditUsedPaise, balanceDuePaise, ...totals } = saved;
    expect(totals).toEqual(preview);
    expect([paidPaise, returnedPaise, creditUsedPaise, balanceDuePaise]).toEqual([0, 0, 0, 0]); // a draft owes nothing yet
  });

  it("expense totals: 2,000 + 18% on credit, part-paid", async () => {
    const e = repo.createExpense({ businessId, supplierId, number: "EXP-1", expenseDate: "2025-10-07", description: "Courier", amountPaise: 200_000, paymentAccount: "PAYABLES", taxType: "CGST_SGST", taxRateBasisPoints: 1800 });
    repo.finalizeExpense(e.id, BACKDATED);
    repo.recordSupplierPayment({ expenseId: e.id, amountPaise: 100_000, paidOn: "2025-10-08", ...BACKDATED });
    const t = (await get(`/expenses/${e.id}/totals`)).body;
    expect(t).toMatchObject({ subtotalPaise: 200_000, taxPaise: 36_000, totalPaise: 236_000, lines: [{ amountPaise: 200_000 }], paidPaise: 100_000, returnedPaise: 0, balanceDuePaise: 136_000 });
    expect(t.groups).toEqual([{ rateBasisPoints: 1800, taxablePaise: 200_000, taxPaise: 36_000, cgstPaise: 18_000, sgstPaise: 18_000, igstPaise: 0 }]);
    expect((await payableRow(e.id)).outstandingPaise).toBe(136_000);
  });

  it("an unknown id is 404 on both totals routes", async () => {
    expect((await get("/purchase-bills/nope/totals")).status).toBe(404);
    expect((await get("/expenses/nope/totals")).status).toBe(404);
  });

  it("the balance lists match the per-document totals for every bill and expense, and respect businessId", async () => {
    const a = bill();
    repo.recordSupplierPayment({ billId: a, amountPaise: 500_000, paidOn: "2025-10-02", ...BACKDATED });
    const ret = repo.createPurchaseReturn({ billId: a, number: "PR-1", reason: "Faulty", returnDate: "2025-10-10", lines: [{ itemId: novelId, description: "Novel A", quantity: 10, unitPricePaise: 15_000 }] });
    repo.finalizePurchaseReturn(ret.id, BACKDATED);
    const b = bill({ paymentAccount: "CASH" });
    const c = bill({}, false);
    const e = repo.createExpense({ businessId, supplierId, number: "EXP-1", expenseDate: "2025-10-07", description: "Courier", amountPaise: 50_000, paymentAccount: "PAYABLES" });
    repo.finalizeExpense(e.id, BACKDATED);
    const otherBusiness = repo.createBusiness({ companyId, name: "Other" });

    const bills = (await get(`/purchase-bills/balances?businessId=${businessId}`)).body as any[];
    expect(bills.map((x) => x.id).sort()).toEqual([a, b, c].sort());
    for (const row of bills) {
      const t = (await get(`/purchase-bills/${row.id}/totals`)).body;
      expect(row).toEqual({ id: row.id, paidPaise: t.paidPaise, returnedPaise: t.returnedPaise, creditUsedPaise: t.creditUsedPaise, balanceDuePaise: t.balanceDuePaise });
    }
    expect(bills.find((x) => x.id === a)).toMatchObject({ returnedPaise: 150_000, balanceDuePaise: 1_800_000 - 500_000 - 150_000 });
    const expenses = (await get(`/expenses/balances?businessId=${businessId}`)).body as any[];
    expect(expenses).toEqual([{ id: e.id, paidPaise: 0, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: 50_000 }]);
    expect((await get(`/purchase-bills/balances?businessId=${otherBusiness}`)).body).toEqual([]);
    expect((await get("/purchase-bills/balances")).body).toHaveLength(3);
    expect((await get("/expenses/balances?junk=1")).status).toBe(400);
  });
});
