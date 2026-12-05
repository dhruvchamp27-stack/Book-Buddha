import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * P5 (acceptance TST-H-1): a purchase return's valuePaise is the GROSS value of its lines (what the
 * goods were billed at, before the bill discount); postedValuePaise is the NET value actually
 * posted to stock / expense (before GST). Hand figures: bill 7 x Rs 100 less a Rs 150 bill
 * discount (cost Rs 550, lots 6 @ 78.57 + 1 @ 78.58); return 2 -> gross Rs 200, posted Rs 157.14.
 */
function setup() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper Co" });
  const itemId = repository.createItem({ companyId, name: "Novel", unit: "each", trackStock: true });
  return { repository, businessId, supplierId, itemId };
}

function bill(w: ReturnType<typeof setup>, number: string, discountPaise: number) {
  const b = w.repository.createPurchaseBill({
    businessId: w.businessId, supplierId: w.supplierId, number, billDate: "2026-05-10", paymentAccount: "PAYABLES",
    ...(discountPaise > 0 ? { discountPaise } : {}),
    lines: [{ itemId: w.itemId, description: "Novel", quantity: 7, unitPricePaise: 10000 }],
  });
  w.repository.finalizePurchaseBill(b.id);
  return b;
}

function returnTwo(w: ReturnType<typeof setup>, billId: string) {
  return w.repository.createPurchaseReturn({
    billId, number: "PR-1", reason: "Damaged", returnDate: "2026-05-12",
    lines: [{ itemId: w.itemId, description: "Novel", quantity: 2, unitPricePaise: 10000 }],
  });
}

describe("P5 purchase return postedValuePaise", () => {
  it("with a bill discount: valuePaise stays Rs 200 (gross), postedValuePaise is Rs 157.14", () => {
    const w = setup();
    try {
      const ret = returnTwo(w, bill(w, "B1", 15000).id);
      // A draft has posted nothing yet.
      expect(ret.valuePaise).toBe(20000);
      expect(ret.postedValuePaise).toBe(0);
      w.repository.finalizePurchaseReturn(ret.id);
      const saved = w.repository.getPurchaseReturn(ret.id);
      expect(saved.valuePaise).toBe(20000);
      expect(saved.postedValuePaise).toBe(15714);
      expect(w.repository.listPurchaseReturns().map((r) => r.postedValuePaise)).toEqual([15714]);
      // The figure survives cancellation of the return (it describes the document, not the balance).
      w.repository.cancelPurchaseReturn(ret.id);
      expect(w.repository.getPurchaseReturn(ret.id).postedValuePaise).toBe(15714);
    } finally {
      w.repository.close();
    }
  });

  it("with no bill discount: postedValuePaise equals valuePaise", () => {
    const w = setup();
    try {
      const ret = returnTwo(w, bill(w, "B1", 0).id);
      w.repository.finalizePurchaseReturn(ret.id);
      const saved = w.repository.getPurchaseReturn(ret.id);
      expect(saved.valuePaise).toBe(20000);
      expect(saved.postedValuePaise).toBe(20000);
    } finally {
      w.repository.close();
    }
  });

  it("the API returns both fields", async () => {
    const w = setup();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      const ret = returnTwo(w, bill(w, "B1", 15000).id);
      w.repository.finalizePurchaseReturn(ret.id);
      const res = await app.inject({ method: "GET", url: `/purchase-returns/${ret.id}` });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toMatchObject({ valuePaise: 20000, postedValuePaise: 15714 });
    } finally {
      await app.close();
      w.repository.close();
    }
  });
});
