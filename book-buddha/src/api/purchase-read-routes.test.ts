import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

/**
 * Slice 6.0: the four read-only purchase routes (bill preview, expense preview, one supplier, supplier credits).
 * Fixtures go straight into the repository; the routes under test are driven with app.inject.
 */

const BACKDATED = { confirmBackdatedMonth: true } as const;
const MONEY_FIELDS = ["subtotalPaise", "discountPaise", "extraChargePaise", "taxablePaise", "taxPaise", "roundOffPaise", "totalPaise"] as const;

describe("purchase read routes (previews, one supplier, supplier credits)", () => {
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;
  let companyId: string;
  let businessId: string;
  let supplierId: string;
  let stockItemId: string;
  let plainItemId: string;

  beforeEach(async () => {
    repo = new AccountingRepository(":memory:", todayAt("2025-10-31"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
    companyId = repo.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
    businessId = repo.createBusiness({ companyId, name: "Books" });
    supplierId = repo.createSupplier({ companyId, name: "Paper Co" });
    stockItemId = repo.createItem({ companyId, name: "Notebook", unit: "each", trackStock: true });
    plainItemId = repo.createItem({ companyId, name: "Freight service", unit: "each", trackStock: false });
  });
  afterEach(async () => {
    await app.close();
    repo.close();
  });

  const call = async (method: "GET" | "POST", url: string, payload?: object) => {
    const r = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    return { status: r.statusCode, body: r.json() as any };
  };
  const counts = () => {
    const n = (table: string) => (repo.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
    return ["purchase_bills", "purchase_bill_lines", "expenses", "journal_entries", "journal_lines", "stock_movements"].map(n);
  };

  describe("POST /purchase-bills/preview", () => {
    it("PB-002: 100 Notebooks at Rs 25 + GST 18% CGST+SGST, paid in cash -> total 2,950.00, tax 450.00; nothing saved", async () => {
      const before = counts();
      const r = await call("POST", "/purchase-bills/preview", {
        businessId, supplierId, billDate: "2025-10-05", paymentAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800,
        lines: [{ itemId: stockItemId, description: "Notebooks", quantity: 100, unitPricePaise: 2_500 }],
      });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ subtotalPaise: 250_000, taxablePaise: 250_000, taxPaise: 45_000, roundOffPaise: 0, totalPaise: 295_000, taxType: "CGST_SGST", lines: [{ amountPaise: 250_000 }] });
      expect(r.body.groups).toEqual([{ rateBasisPoints: 1800, taxablePaise: 250_000, taxPaise: 45_000, cgstPaise: 22_500, sgstPaise: 22_500, igstPaise: 0 }]);
      expect(counts()).toEqual(before);
    });

    it("a bill with a header discount, an extra charge and a round-off previews the same figures the saved bill shows", async () => {
      const body = {
        businessId, supplierId, billDate: "2025-10-06", paymentAccount: "PAYABLES", taxType: "CGST_SGST", taxRateBasisPoints: 1200,
        discountPaise: 10_000, extraChargePaise: 3_333, roundOffPaise: -17,
        lines: [
          { itemId: stockItemId, description: "Notebooks", quantity: 30, unitPricePaise: 3_333 },
          { itemId: plainItemId, description: "Freight", quantity: 1, unitPricePaise: 15_000, taxRateBasisPoints: 500 },
        ],
      };
      const preview = await call("POST", "/purchase-bills/preview", body);
      expect(preview.status).toBe(200);
      const before = counts();
      const created = await call("POST", "/purchase-bills", { ...body, number: "PB-X" });
      expect(created.status).toBe(201);
      const saved = (await call("GET", `/purchase-bills/${created.body.id}`)).body;
      for (const field of MONEY_FIELDS) expect(preview.body[field], field).toBe(saved[field]);
      expect(preview.body.taxType).toBe(saved.taxType);
      // the stock-only discount: the discount lowers the Notebook value only, so two rate groups differ from a flat spread
      expect(preview.body.groups.map((g: any) => g.rateBasisPoints)).toEqual([500, 1200]);
      expect(preview.body.groups.reduce((s: number, g: any) => s + g.taxPaise, 0)).toBe(saved.taxPaise);
      expect(counts()[0]).toBe((before[0] as number) + 1);
    });

    it("a body with no lines is a plain 400 with an error message, never a 500", async () => {
      const r = await call("POST", "/purchase-bills/preview", { businessId, supplierId, paymentAccount: "CASH", lines: [] });
      expect(r.status).toBe(400);
      expect(typeof r.body.error).toBe("string");
    });

    it("a discount larger than the stock value is a plain 400 (the repository's own words)", async () => {
      const r = await call("POST", "/purchase-bills/preview", {
        businessId, supplierId, paymentAccount: "CASH", discountPaise: 1,
        lines: [{ itemId: plainItemId, description: "Freight", quantity: 1, unitPricePaise: 10_000 }],
      });
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/no stock items/);
    });

    it("a body that is not an object is a plain 400", async () => {
      const r = await app.inject({ method: "POST", url: "/purchase-bills/preview", payload: "[1]", headers: { "content-type": "application/json" } });
      expect(r.statusCode).toBe(400);
    });
  });

  describe("POST /expenses/preview", () => {
    it("EXP-001: Rs 2,000 + 18% GST -> total 2,360.00; matches the saved expense; nothing saved by the preview", async () => {
      const body = { businessId, description: "Courier", amountPaise: 200_000, paymentAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800, expenseDate: "2025-10-07" };
      const before = counts();
      const r = await call("POST", "/expenses/preview", body);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ subtotalPaise: 200_000, taxablePaise: 200_000, taxPaise: 36_000, roundOffPaise: 0, totalPaise: 236_000, lines: [{ amountPaise: 200_000 }] });
      expect(r.body.groups).toEqual([{ rateBasisPoints: 1800, taxablePaise: 200_000, taxPaise: 36_000, cgstPaise: 18_000, sgstPaise: 18_000, igstPaise: 0 }]);
      expect(counts()).toEqual(before);
      const created = await call("POST", "/expenses", { ...body, number: "EXP-001" });
      expect(created.status).toBe(201);
      const saved = (await call("GET", `/expenses/${created.body.id}`)).body;
      expect(saved.totalPaise).toBe(r.body.totalPaise);
      expect(saved.taxPaise).toBe(r.body.taxPaise);
    });

    it("no GST: one group at 0%, round-off carried", async () => {
      const r = await call("POST", "/expenses/preview", { businessId, description: "Tea", amountPaise: 12_345, paymentAccount: "CASH", roundOffPaise: -45 });
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ taxPaise: 0, roundOffPaise: -45, totalPaise: 12_300, groups: [{ rateBasisPoints: 0, taxPaise: 0 }] });
    });

    it("a refused body is a plain 400: no amount; a tax rate without a tax type", async () => {
      const none = await call("POST", "/expenses/preview", { businessId, description: "Tea", paymentAccount: "CASH" });
      expect(none.status).toBe(400);
      expect(typeof none.body.error).toBe("string");
      const rate = await call("POST", "/expenses/preview", { businessId, description: "Tea", amountPaise: 100, paymentAccount: "CASH", taxRateBasisPoints: 1800 });
      expect(rate.status).toBe(400);
      expect(typeof rate.body.error).toBe("string");
    });
  });

  describe("GET /suppliers/:id", () => {
    it("returns the supplier", async () => {
      const r = await call("GET", `/suppliers/${supplierId}`);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ id: supplierId, companyId, name: "Paper Co" });
    });
    it("an unknown id is 404", async () => {
      expect((await call("GET", "/suppliers/nope")).status).toBe(404);
      expect((await call("GET", "/suppliers/nope/credits")).status).toBe(404);
    });
  });

  describe("GET /suppliers/:id/credits", () => {
    /** Bill 2,000 paid in full, return 500 finalized -> Rs 500 credit from the supplier. Returns the return id and bill id. */
    const returnWithCredit = (): { returnId: string; billId: string } => {
      const bill = repo.createPurchaseBill({
        businessId, supplierId, number: "BILL-1", billDate: "2025-10-01", paymentAccount: "PAYABLES",
        lines: [{ itemId: stockItemId, description: "Line", quantity: 20, unitPricePaise: 10_000 }],
      });
      repo.finalizePurchaseBill(bill.id, BACKDATED);
      repo.recordSupplierPayment({ billId: bill.id, amountPaise: 200_000, paidOn: "2025-10-02", ...BACKDATED });
      const ret = repo.createPurchaseReturn({
        billId: bill.id, number: "PR-1", reason: "Faulty", returnDate: "2025-10-10",
        lines: [{ itemId: stockItemId, description: "Notebook", quantity: 5, unitPricePaise: 10_000 }],
      });
      repo.finalizePurchaseReturn(ret.id, BACKDATED);
      return { returnId: ret.id, billId: bill.id };
    };

    it("lists an opening supplier credit and a finalized return with credit left, oldest first", async () => {
      const { returnId, billId } = returnWithCredit();
      const creditId = repo.saveOpeningSupplierCredit({ id: "osc-1", businessId, supplierId, asAt: "2025-03-31", amountPaise: 50_000, ...BACKDATED });
      const r = await call("GET", `/suppliers/${supplierId}/credits?businessId=${businessId}`);
      expect(r.status).toBe(200);
      expect(r.body).toEqual([
        { kind: "OPENING_CREDIT", id: creditId, number: null, date: "2025-03-31", totalPaise: 50_000, leftPaise: 50_000, sourceBillId: null, sourceBillNumber: null },
        { kind: "PURCHASE_RETURN", id: returnId, number: "PR-1", date: "2025-10-10", totalPaise: 50_000, leftPaise: 50_000, sourceBillId: billId, sourceBillNumber: "BILL-1" },
      ]);
      // without businessId the supplier's company's businesses are all searched
      expect((await call("GET", `/suppliers/${supplierId}/credits`)).body).toHaveLength(2);
    });

    it("a used-up credit is hidden unless all=true; a part-refunded return shows what is left", async () => {
      const { returnId } = returnWithCredit();
      const refund = await call("POST", `/purchase-returns/${returnId}/refunds`, { amountPaise: 20_000, refundedOn: "2025-10-12", paymentAccount: "CASH", ...BACKDATED });
      expect(refund.status).toBe(201);
      const part = (await call("GET", `/suppliers/${supplierId}/credits`)).body;
      expect(part).toMatchObject([{ kind: "PURCHASE_RETURN", totalPaise: 50_000, leftPaise: 30_000 }]);
      await call("POST", `/purchase-returns/${returnId}/refunds`, { amountPaise: 30_000, refundedOn: "2025-10-13", paymentAccount: "CASH", ...BACKDATED });
      expect((await call("GET", `/suppliers/${supplierId}/credits`)).body).toEqual([]);
      expect((await call("GET", `/suppliers/${supplierId}/credits?all=true`)).body).toMatchObject([{ kind: "PURCHASE_RETURN", totalPaise: 50_000, leftPaise: 0 }]);
    });

    it("another supplier's credits are not listed, and a bad query is a 400", async () => {
      returnWithCredit();
      const other = repo.createSupplier({ companyId, name: "Other Co" });
      expect((await call("GET", `/suppliers/${other}/credits`)).body).toEqual([]);
      expect((await call("GET", `/suppliers/${supplierId}/credits?all=maybe`)).status).toBe(400);
    });
  });
});
