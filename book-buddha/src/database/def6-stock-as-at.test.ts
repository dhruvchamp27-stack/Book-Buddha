import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { datedStockLayers } from "./stock-layers.js";

/**
 * DEF-6: stock reports "as at" a past date show that date's stock, not today's.
 *
 * Built on the October 2025 world (the events that move stock), through the real routes. "Today" is
 * 31 Oct 2025 (Date-only fake clock). Hand figures come from the October workings.
 */

const RS = (rupees: number): number => rupees * 100;
type Api = ReturnType<typeof buildApi>;

interface Layer { itemName: string; quantity: number; unitCostPaise: number; valuePaise: number; receivedOn: string }
interface Detail { asAtDate: string; rows: Layer[]; totals: { quantity: number; valuePaise: number }; ledgerInventoryPaise: number; differencePaise: number }
interface Ageing { totals: { quantity: number; valuePaise: number; buckets: Array<{ label: string; quantity: number; valuePaise: number }> }; futureDatedLayerCount: number; ledgerInventoryPaise: number; differencePaise: number }

async function makeWorld(): Promise<{ repository: AccountingRepository; app: Api; call: <T>(method: "GET" | "POST", url: string, payload?: object, status?: number) => Promise<T> }> {
  const repository = new AccountingRepository();
  const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
  await app.ready();
  const call = async <T>(method: "GET" | "POST", url: string, payload?: object, status = 200): Promise<T> => {
    const res = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    expect(res.statusCode, `${method} ${url}: ${res.body}`).toBe(status);
    return res.json<T>();
  };
  return { repository, app, call };
}

describe("DEF-6: stock reports as at a date (October world)", () => {
  let world: Awaited<ReturnType<typeof makeWorld>>;
  let companyId = "";
  let businessId = "";
  let novel = "";
  let notebook = "";
  let liveBeforeInv004: Detail;

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2025-10-31T06:30:00Z"));
    world = await makeWorld();
    const { call } = world;
    companyId = (await call<{ id: string }>("POST", "/companies", { name: "Demo Books", accountingBasis: "ACCRUAL" }, 201)).id;
    businessId = (await call<{ id: string }>("POST", "/businesses", { companyId, name: "Book Fairs" }, 201)).id;
    await call("POST", "/financial-years", { businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" }, 201);
    const raman = (await call<{ id: string }>("POST", "/customers", { companyId, name: "Raman Books" }, 201)).id;
    const sunrise = (await call<{ id: string }>("POST", "/customers", { companyId, name: "Sunrise School" }, 201)).id;
    const om = (await call<{ id: string }>("POST", "/suppliers", { companyId, name: "Om Publishers" }, 201)).id;
    const printHub = (await call<{ id: string }>("POST", "/suppliers", { companyId, name: "Print Hub" }, 201)).id;
    novel = (await call<{ id: string }>("POST", "/items", { companyId, name: "Novel A", unit: "each", trackStock: true }, 201)).id;
    notebook = (await call<{ id: string }>("POST", "/items", { companyId, name: "Notebook", unit: "each", trackStock: true }, 201)).id;
    await call("POST", "/opening-balances", { businessId, asAt: "2025-10-01", lines: [{ account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] }, 201);
    await call("POST", "/inventory/movements", { itemId: novel, movementType: "OPENING", quantity: 150, unitCostPaise: RS(100), businessId, occurredOn: "2025-10-01" }, 201);
    // INV-001 (2 Oct): 118 Novel A at 200 on credit.
    await call("POST", "/invoices", {
      id: "inv-001", businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0,
      lines: [{ itemId: novel, description: "Novel A", quantity: 118, unitPricePaise: RS(200) }],
    }, 201);
    await call("POST", "/invoices/inv-001/finalize", {});
    // PB-001 (10 Oct): 120 Novel A at 150 on credit; PB-002 (16 Oct): 100 Notebooks at 25 + 18% GST, cash.
    const pb001 = (await call<{ id: string }>("POST", "/purchase-bills", {
      businessId, supplierId: om, number: "PB-001", billDate: "2025-10-10", paymentAccount: "PAYABLES",
      lines: [{ itemId: novel, description: "Novel A", quantity: 120, unitPricePaise: RS(150) }],
    }, 201)).id;
    await call("POST", `/purchase-bills/${pb001}/finalize`, {});
    const pb002 = (await call<{ id: string }>("POST", "/purchase-bills", {
      businessId, supplierId: printHub, number: "PB-002", billDate: "2025-10-16", paymentAccount: "CASH", moneyAccount: "CASH",
      taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 100, unitPricePaise: RS(25) }],
    }, 201)).id;
    await call("POST", `/purchase-bills/${pb002}/finalize`, {});
    // PR-001 (18 Oct): 10 Novel A back to Om.
    const pr001 = (await call<{ id: string }>("POST", "/purchase-returns", {
      billId: pb001, reason: "Damaged copies", returnDate: "2025-10-18", lines: [{ itemId: novel, description: "Novel A", quantity: 10, unitPricePaise: RS(150) }],
    }, 201)).id;
    await call("POST", `/purchase-returns/${pr001}/finalize`, {});
    // INV-002 (21 Oct): 30 Novel A cash; INV-003: 50 Notebooks cash.
    await call("POST", "/invoices", {
      id: "inv-002", businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH",
      invoiceDate: "2025-10-21", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 30, unitPricePaise: RS(200) }],
    }, 201);
    await call("POST", "/invoices/inv-002/finalize", {});
    await call("POST", "/invoices", {
      id: "inv-003", businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH",
      invoiceDate: "2025-10-21", taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 50, unitPricePaise: RS(40) }],
    }, 201);
    await call("POST", "/invoices/inv-003/finalize", {});
    // CN (22 Oct): 5 Novel A come back from INV-002.
    await call("POST", "/credit-notes/return-and-refund", {
      invoiceId: "inv-002", reason: "Customer returned 5 books", noteDate: "2025-10-22", paymentAccount: "CASH", moneyAccount: "CASH",
      lines: [{ itemId: novel, description: "Novel A", quantity: 5, unitPricePaise: RS(200) }],
    }, 201);
    // What the acceptance card read live on 22 Oct, before INV-004 existed.
    liveBeforeInv004 = await call<Detail>("GET", "/reports/inventory-valuation-detail?asAtDate=2025-10-22");
    // INV-004 (22 Oct): 20 Novel A on credit.
    await call("POST", "/invoices", {
      id: "inv-004", businessId, customerId: sunrise, paymentAccount: "RECEIVABLES",
      invoiceDate: "2025-10-22", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 20, unitPricePaise: RS(250) }],
    }, 201);
    await call("POST", "/invoices/inv-004/finalize", {});
  }, 120_000);

  afterAll(async () => {
    vi.useRealTimers();
    await world.app.close();
    world.repository.close();
  });

  const shape = (rows: Layer[], item: string): Array<[number, number]> =>
    rows.filter((r) => r.itemName === item).map((r) => [r.quantity, r.unitCostPaise]);

  it("as at 1 Oct: Novel A 150 @ Rs 100 = Rs 15,000, equal to the Inventory ledger on 1 Oct", async () => {
    const detail = await world.call<Detail>("GET", "/reports/inventory-valuation-detail?asAtDate=2025-10-01");
    expect(shape(detail.rows, "Novel A")).toEqual([[150, RS(100)]]);
    expect(shape(detail.rows, "Notebook")).toEqual([]);
    expect(detail.totals.valuePaise).toBe(RS(15_000));
    expect(detail.ledgerInventoryPaise).toBe(RS(15_000));
    expect(detail.differencePaise).toBe(0);
  });

  it("the layers read live on 22 Oct before INV-004 (the acceptance card)", () => {
    expect(shape(liveBeforeInv004.rows, "Novel A")).toEqual([[2, RS(100)], [110, RS(150)], [5, RS(100)]]);
    expect(shape(liveBeforeInv004.rows, "Notebook")).toEqual([[50, RS(25)]]);
  });

  it("as at 21 Oct (the end of the day before the credit note and INV-004): 2 @ 100, 110 @ 150, Notebook 50 @ 25", async () => {
    const detail = await world.call<Detail>("GET", "/reports/inventory-valuation-detail?asAtDate=2025-10-21");
    expect(shape(detail.rows, "Novel A")).toEqual([[2, RS(100)], [110, RS(150)]]);
    expect(shape(detail.rows, "Notebook")).toEqual([[50, RS(25)]]);
    expect(detail.totals.valuePaise).toBe(RS(2 * 100 + 110 * 150 + 50 * 25));
    expect(detail.differencePaise).toBe(0);
  });

  it("the purchase return (18 Oct) takes 10 Novel A out on its own date, not before", async () => {
    const before = await world.call<Detail>("GET", "/reports/inventory-valuation-detail?asAtDate=2025-10-17");
    expect(shape(before.rows, "Novel A")).toEqual([[32, RS(100)], [120, RS(150)]]);
    expect(before.differencePaise).toBe(0);
    const after = await world.call<Detail>("GET", "/reports/inventory-valuation-detail?asAtDate=2025-10-18");
    expect(shape(after.rows, "Novel A")).toEqual([[32, RS(100)], [110, RS(150)]]);
    expect(after.differencePaise).toBe(0);
  });

  it("as at 22 Oct, end of day, INV-004 (dated 22 Oct) is in: 92 @ 150 and 5 @ 100", async () => {
    const detail = await world.call<Detail>("GET", "/reports/inventory-valuation-detail?asAtDate=2025-10-22");
    expect(shape(detail.rows, "Novel A")).toEqual([[92, RS(150)], [5, RS(100)]]);
    expect(detail.differencePaise).toBe(0);
  });

  it("no date and 31 Oct: today's lots, total Rs 15,550 = the Trial Balance", async () => {
    const tb = await world.call<Array<{ account: string; debitPaise: number; creditPaise: number }>>("GET", `/reports/trial-balance?businessId=${businessId}&asAtDate=2025-10-31`);
    const inventory = tb.find((r) => r.account === "INVENTORY");
    expect((inventory?.debitPaise ?? 0) - (inventory?.creditPaise ?? 0)).toBe(RS(15_550));
    for (const url of ["/reports/inventory-valuation-detail", "/reports/inventory-valuation-detail?asAtDate=2025-10-31"]) {
      const detail = await world.call<Detail>("GET", url);
      expect(shape(detail.rows, "Novel A")).toEqual([[92, RS(150)], [5, RS(100)]]);
      expect(shape(detail.rows, "Notebook")).toEqual([[50, RS(25)]]);
      expect(detail.totals.valuePaise).toBe(RS(15_550));
      expect(detail.ledgerInventoryPaise).toBe(RS(15_550));
      expect(detail.differencePaise).toBe(0);
    }
  });

  it("Stock Ageing at 1 Oct buckets only the 1 Oct stock", async () => {
    const ageing = await world.call<Ageing>("GET", "/reports/stock-ageing?asAtDate=2025-10-01");
    expect(ageing.totals.quantity).toBe(150);
    expect(ageing.totals.valuePaise).toBe(RS(15_000));
    expect(ageing.totals.buckets.filter((b) => b.quantity > 0).map((b) => [b.quantity, b.valuePaise])).toEqual([[150, RS(15_000)]]);
    expect(ageing.futureDatedLayerCount).toBe(0);
    expect(ageing.differencePaise).toBe(0);
  });

  it("datedStockLayers without a date is the same as with a date on or after the last movement", () => {
    const withoutDate = datedStockLayers(world.repository.db, novel);
    const farFuture = datedStockLayers(world.repository.db, novel, "2099-12-31");
    expect(farFuture).toEqual(withoutDate);
  });
});

describe("DEF-6: an entry that FIFO costed out of date order shows as a visible difference", () => {
  it("a sale dated before a purchase it ate from leaves stock and ledger apart, and the report says so", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2025-10-31T06:30:00Z"));
    const { repository, app, call } = await makeWorld();
    try {
      const companyId = (await call<{ id: string }>("POST", "/companies", { name: "Back Dated", accountingBasis: "ACCRUAL" }, 201)).id;
      const businessId = (await call<{ id: string }>("POST", "/businesses", { companyId, name: "Shop" }, 201)).id;
      await call("POST", "/financial-years", { businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" }, 201);
      const customer = (await call<{ id: string }>("POST", "/customers", { companyId, name: "Buyer" }, 201)).id;
      const supplier = (await call<{ id: string }>("POST", "/suppliers", { companyId, name: "Seller" }, 201)).id;
      const item = (await call<{ id: string }>("POST", "/items", { companyId, name: "Pen", unit: "each", trackStock: true }, 201)).id;
      await call("POST", "/inventory/movements", { itemId: item, movementType: "OPENING", quantity: 10, unitCostPaise: RS(100), businessId, occurredOn: "2025-10-01" }, 201);
      // A later sale (12 Oct) takes all 10 opening pens at Rs 100.
      await call("POST", "/invoices", {
        id: "inv-a", businessId, customerId: customer, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-12", taxType: "NONE", taxRateBasisPoints: 0,
        lines: [{ itemId: item, description: "Pen", quantity: 10, unitPricePaise: RS(150) }],
      }, 201);
      await call("POST", "/invoices/inv-a/finalize", {});
      // Then a purchase dated BEFORE that sale (3 Oct) is entered, 10 pens at Rs 200 ...
      const bill = (await call<{ id: string }>("POST", "/purchase-bills", {
        businessId, supplierId: supplier, number: "PB-X", billDate: "2025-10-03", paymentAccount: "PAYABLES",
        lines: [{ itemId: item, description: "Pen", quantity: 10, unitPricePaise: RS(200) }],
      }, 201)).id;
      await call("POST", `/purchase-bills/${bill}/finalize`, {});
      // ... and one more sale dated 5 Oct, which FIFO (insertion order) feeds from the Rs 200 purchase lot.
      await call("POST", "/invoices", {
        id: "inv-b", businessId, customerId: customer, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-05", taxType: "NONE", taxRateBasisPoints: 0,
        lines: [{ itemId: item, description: "Pen", quantity: 10, unitPricePaise: RS(150) }],
      }, 201);
      await call("POST", "/invoices/inv-b/finalize", {});

      // As at 6 Oct the ledger holds opening 1,000 + bill 2,000 - the 5 Oct sale's cost (Rs 2,000 at the lot's cost) = 1,000;
      // the date replay has 10 opening pens leave for the 5 Oct sale and the 3 Oct purchase left: 10 @ 200 = 2,000.
      const detail = await call<Detail>("GET", "/reports/inventory-valuation-detail?asAtDate=2025-10-06");
      expect(detail.ledgerInventoryPaise).toBe(detail.totals.valuePaise - detail.differencePaise);
      expect(detail.differencePaise).not.toBe(0);
      // Today (everything replayed) still ties out.
      const today = await call<Detail>("GET", "/reports/inventory-valuation-detail");
      expect(today.differencePaise).toBe(0);
    } finally {
      vi.useRealTimers();
      await app.close();
      repository.close();
    }
  }, 120_000);
});
