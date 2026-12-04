/**
 * Area "out" - Purchases and money out (4 cards). RECORD ONLY (S30-1): no expected figures live here.
 * Each card follows the workbook card's own steps, through the HTTP routes.
 */
import { area, d, rs, type CallResult, type Recorder, type World } from "./harness.js";

const C = { confirmBackdatedMonth: true } as const;
const { card } = area("out");

const said = (r: CallResult): string => (r.ok ? "ACCEPTED" : `Refused (${r.status}): ${r.body?.message ?? r.body?.error ?? JSON.stringify(r.body)}`);

/** One step whose answer is recorded (accepted or refused) together with every journal entry it posted. */
async function act(rec: Recorder, w: World, label: string, text: string, method: string, url: string, body?: unknown): Promise<CallResult> {
  const m = w.entryCount();
  const res = await w.step(text, method, url, body);
  rec.got(label, said(res));
  w.journalsSince(m, label);
  return res;
}

const show = (n: number): string => (n === 0 ? "nil" : n > 0 ? `Dr ${rs(n)}` : `Cr ${rs(-n)}`);

/** Net balance per ledger account from the trial balance. */
async function ledgers(rec: Recorder, w: World, title: string, accounts: string[]): Promise<void> {
  const tb = (await w.read(`Open the trial balance (${title})`, `/reports/trial-balance?businessId=${w.businessId}`)) as any[];
  for (const a of accounts) {
    const row = tb.find((r) => r.account === a);
    rec.got(`${title}: ${a} ledger`, show(row === undefined ? 0 : row.debitPaise - row.creditPaise));
  }
}

/** Stock layers (FIFO movements), valuation and the INVENTORY ledger for one item. */
async function stock(rec: Recorder, w: World, title: string, itemId: string): Promise<void> {
  const mv = (await w.read(`List the stock movements (${title})`, `/inventory/movements?itemId=${itemId}`)) as any[];
  rec.table(`Stock movements ${title}`, ["Type", "Qty change", "Unit cost", "Value", "Source"],
    mv.map((m) => [String(m.movementType), String(m.quantityDelta), rs(m.unitCostPaise), rs(m.quantityDelta * m.unitCostPaise), String(m.sourceId ?? "")]));
  const val = (await w.read(`Open the inventory valuation (${title})`, "/reports/inventory-valuation")) as any[];
  const row = val.find((r) => r.itemId === itemId);
  rec.got(`${title}: stock on hand`, row === undefined ? "no row" : `${row.quantity} units, value ${rs(row.valuePaise)}`);
  const det = await w.read(`Open the stock layers detail (${title}; current layers only)`, "/reports/inventory-valuation-detail");
  const layers: string[][] = [];
  const walk = (o: any): void => {
    if (Array.isArray(o)) { o.forEach(walk); return; }
    if (o && typeof o === "object") {
      if ("unitCostPaise" in o && "quantity" in o && "itemId" in o) { if (o.itemId === itemId) layers.push([d(o.receivedOn ?? o.date), String(o.quantity), rs(o.unitCostPaise), rs(o.valuePaise ?? o.quantity * o.unitCostPaise)]); return; }
      Object.values(o).forEach(walk);
    }
  };
  walk(det);
  rec.table(`Stock layers ${title} (valuation detail)`, ["Received", "Qty", "Unit cost", "Value"], layers);
  rec.got(`${title}: INVENTORY ledger (trial balance)`, show(((await w.read("Open the trial balance", `/reports/trial-balance?businessId=${w.businessId}`)) as any[]).reduce((t, r) => t + (r.account === "INVENTORY" ? r.debitPaise - r.creditPaise : 0), 0)));
}

let billNo = 0;
interface BillLine { itemId?: string; description: string; quantity: number; unitPricePaise: number }
/** A purchase bill drafted and finalised. Returns the bill (as the app saved it). */
async function bill(rec: Recorder, w: World, supplierId: string, name: string, date: string, lines: BillLine[], discountPaise = 0): Promise<any> {
  const draft = await w.setup(`Create a draft purchase bill ${name} dated ${d(date)}${discountPaise ? ` with a bill discount of ${rs(discountPaise)}` : ""}`, "POST", "/purchase-bills", {
    businessId: w.businessId, supplierId, number: `PB-${++billNo}`, billDate: date, paymentAccount: "PAYABLES", ...(discountPaise ? { discountPaise } : {}), lines,
  });
  const m = w.entryCount();
  await w.setup(`Finalise purchase bill ${name}`, "POST", `/purchase-bills/${draft.id}/finalize`, C);
  w.journalsSince(m, `Purchase bill ${name}`);
  const saved = await w.read(`Open purchase bill ${name}`, `/purchase-bills/${draft.id}`);
  rec.got(`Bill ${name} as saved`, `subtotal/taxable ${rs(saved.taxablePaise)}; discount ${rs(saved.discountPaise)}; total ${rs(saved.totalPaise)}; paid ${rs(saved.paidPaise)}; status ${saved.status}`);
  rec.table(`Bill ${name} lines`, ["Description", "Qty", "Unit price", "Line total"], (saved.lines ?? []).map((l: any) => [String(l.description), String(l.quantity), rs(l.unitPricePaise), rs(l.linePaise ?? l.totalPaise ?? l.quantity * l.unitPricePaise)]));
  return draft;
}

async function owedOnBill(w: World, billId: string): Promise<string> {
  const rows = await w.read("Open the payables list", `/reports/payables?businessId=${w.businessId}`);
  const row = (rows as any[]).find((r) => r.documentId === billId);
  return row === undefined ? "Not on the list (owes nothing)" : rs(row.outstandingPaise);
}

async function entryText(rec: Recorder, w: World, label: string, mark: number): Promise<void> {
  rec.got(label, w.entries().slice(mark).map((e) => `${d(e.entry_date)}: ${e.description}`).join(" | ") || "no entry");
}

// ---------------------------------------------------------------------------------------------
card("TST-SD", async (rec) => {
  rec.how("API");
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const supplierId = await w.supplier("Paper Co");
    const sbi = await w.bank("SBI");
    const service = [{ description: "Paper", quantity: 1, unitPricePaise: 100_000 }];

    const b1 = await bill(rec, w, supplierId, "PB-A (answer: discount)", "2026-05-10", service);
    const m1 = w.entryCount();
    const p1 = await act(rec, w, "Pay Rs 980 of the Rs 1,000 bill, remainder answered DISCOUNT", `Pay ${rs(98_000)} on bill A, remainder answered "discount"`, "POST", "/supplier-payments",
      { billId: b1.id, amountPaise: 98_000, moneyAccount: sbi, paidOn: "2026-05-20", remainder: "DISCOUNT" });
    await entryText(rec, w, "Entry text, bill A payment", m1);
    const paid1 = await w.read("Open bill A", `/purchase-bills/${b1.id}`);
    rec.got("Bill A: paid / status", `paid ${rs(paid1.paidPaise)} of ${rs(paid1.totalPaise)}; status ${paid1.status}`);
    rec.got("Bill A: still owed on the payables list", await owedOnBill(w, b1.id));
    if (p1.ok) rec.got("Payment record A", `amount ${rs(p1.body.amountPaise)}; settlement discount ${rs(p1.body.settlementDiscountPaise)}`);
    await ledgers(rec, w, "After bill A paid with discount", ["PAYABLES", "PURCHASE_DISCOUNT", sbi]);

    const b2 = await bill(rec, w, supplierId, "PB-B (answer: still owed)", "2026-05-10", service);
    const m2 = w.entryCount();
    const p2 = await act(rec, w, "Pay Rs 980 of the Rs 1,000 bill, remainder answered STILL_OWED", `Pay ${rs(98_000)} on bill B, remainder answered "still owed"`, "POST", "/supplier-payments",
      { billId: b2.id, amountPaise: 98_000, moneyAccount: sbi, paidOn: "2026-05-20", remainder: "STILL_OWED" });
    await entryText(rec, w, "Entry text, bill B payment", m2);
    const paid2 = await w.read("Open bill B", `/purchase-bills/${b2.id}`);
    rec.got("Bill B: paid / status", `paid ${rs(paid2.paidPaise)} of ${rs(paid2.totalPaise)}; status ${paid2.status}`);
    rec.got("Bill B: still owed on the payables list", await owedOnBill(w, b2.id));
    if (p2.ok) rec.got("Payment record B", `amount ${rs(p2.body.amountPaise)}; settlement discount ${rs(p2.body.settlementDiscountPaise)}`);
    await ledgers(rec, w, "After both bills", ["PAYABLES", "PURCHASE_DISCOUNT", sbi]);
    const st = await w.read("Open the supplier statement", `/reports/supplier-statement?supplierId=${supplierId}`);
    rec.got("Supplier statement closing balance", rs(st.closingBalancePaise));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-H-1", async (rec) => {
  rec.how("API (bill-discount.test.ts worlds)");

  // Scenario 1: 7 x 100 with a 150 discount, then return 2.
  {
    const w = rec.world("2026-05-20");
    try {
      await w.company();
      const supplierId = await w.supplier("Paper Co");
      const novel = await w.item("Novel", { trackStock: true });
      const b = await bill(rec, w, supplierId, "H1 (7 x Rs 100, discount Rs 150)", "2026-05-10", [{ itemId: novel, description: "Novel", quantity: 7, unitPricePaise: 10_000 }], 15_000);
      await stock(rec, w, "H1 after the bill", novel);
      await ledgers(rec, w, "H1 after the bill", ["PAYABLES", "PURCHASE_DISCOUNT", "EXPENSE"]);

      const ret = await w.setup("Draft a purchase return of 2 of the 7 units (priced at Rs 100 each)", "POST", "/purchase-returns",
        { billId: b.id, reason: "Damaged", returnDate: "2026-05-12", lines: [{ itemId: novel, description: "Novel", quantity: 2, unitPricePaise: 10_000 }] });
      const m = w.entryCount();
      const fin = await w.step("Finalise the purchase return", "POST", `/purchase-returns/${ret.id}/finalize`, C);
      rec.got("Return of 2 finalised", said(fin));
      w.journalsSince(m, "Purchase return of 2 of 7");
      const sr = await w.read("Open the purchase return", `/purchase-returns/${ret.id}`);
      rec.got("Return as saved", Object.entries(sr).filter(([k, v]) => k.endsWith("Paise") && typeof v === "number").map(([k, v]) => `${k} ${rs(v as number)}`).join("; "));
      await stock(rec, w, "H1 after the return", novel);
      await ledgers(rec, w, "H1 after the return", ["PAYABLES", "PURCHASE_DISCOUNT"]);
    } finally { await w.close(); }
  }

  // Scenario 2: 10 x 100 bill with a 150 discount ("1,000 becomes 850").
  {
    const w = rec.world("2026-05-20");
    try {
      await w.company();
      const supplierId = await w.supplier("Paper Co");
      const novel = await w.item("Novel", { trackStock: true });
      await bill(rec, w, supplierId, "H2 (10 x Rs 100 = Rs 1,000, discount Rs 150)", "2026-05-10", [{ itemId: novel, description: "Novel", quantity: 10, unitPricePaise: 10_000 }], 15_000);
      await stock(rec, w, "H2", novel);
      await ledgers(rec, w, "H2", ["PAYABLES", "PURCHASE_DISCOUNT"]);
    } finally { await w.close(); }
  }

  // Scenario 3: 7 x 100 bill with a 100.03 discount ("700 becomes 599.97").
  {
    const w = rec.world("2026-05-20");
    try {
      await w.company();
      const supplierId = await w.supplier("Paper Co");
      const novel = await w.item("Novel", { trackStock: true });
      await bill(rec, w, supplierId, "H3 (7 x Rs 100 = Rs 700, discount Rs 100.03)", "2026-05-10", [{ itemId: novel, description: "Novel", quantity: 7, unitPricePaise: 10_000 }], 10_003);
      await stock(rec, w, "H3", novel);
      await ledgers(rec, w, "H3", ["PAYABLES", "PURCHASE_DISCOUNT"]);
    } finally { await w.close(); }
  }

  // Scenario 4: Rs 1,000 bill, pay 980 + 20 settlement.
  {
    const w = rec.world("2026-05-20");
    try {
      await w.company();
      const supplierId = await w.supplier("Paper Co");
      const sbi = await w.bank("SBI");
      const b = await bill(rec, w, supplierId, "H4 (Rs 1,000 service)", "2026-05-10", [{ description: "Design", quantity: 1, unitPricePaise: 100_000 }]);
      await act(rec, w, "Pay Rs 980 with a Rs 20 settlement discount", `Pay ${rs(98_000)} plus a settlement discount of ${rs(2_000)}`, "POST", "/supplier-payments",
        { billId: b.id, amountPaise: 98_000, settlementDiscountPaise: 2_000, moneyAccount: sbi, paidOn: "2026-05-20" });
      rec.got("H4: still owed on the payables list", await owedOnBill(w, b.id));
      await ledgers(rec, w, "H4", ["PAYABLES", "PURCHASE_DISCOUNT", sbi]);
    } finally { await w.close(); }
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-C6-1", async (rec) => {
  rec.how("API");
  const w = rec.world("2025-04-01");
  try {
    await w.company();
    const atlas = await w.item("Atlas", { trackStock: true });
    const ACCTS = ["OPENING_BALANCE_EQUITY", "STOCK_ADJUSTMENT", "COGS"];

    await act(rec, w, "Opening stock 10 at Rs 100", "Enter opening stock: 10 at Rs 100.00", "POST", "/inventory/movements",
      { itemId: atlas, movementType: "OPENING", quantity: 10, unitCostPaise: 10_000, businessId: w.businessId });
    await act(rec, w, "Stock-in adjustment 5 at Rs 120", "Stock-in adjustment: 5 at Rs 120.00", "POST", "/inventory/movements",
      { itemId: atlas, movementType: "ADJUSTMENT", quantity: 5, unitCostPaise: 12_000, businessId: w.businessId });
    await stock(rec, w, "Before the write-down", atlas);
    await ledgers(rec, w, "Before the write-down", ACCTS);

    const wd = await act(rec, w, "Write down 12 (water damage)", "Write down 12 units (water damage)", "POST", "/inventory/write-downs",
      { itemId: atlas, quantity: 12, reason: "water damage", businessId: w.businessId });
    if (wd.ok) rec.got("Write-down result", `value ${rs(wd.body.valuePaise)}; ${wd.body.movementIds?.length} stock rows`);
    await stock(rec, w, "After the write-down", atlas);
    await ledgers(rec, w, "After the write-down", ACCTS);
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-C6-2", async (rec) => {
  rec.how("API");
  const w = rec.world("2025-04-01");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const atlas = await w.item("Atlas", { trackStock: true });

    // Part 1: an untouched adjustment lot is reversed.
    const adj = await w.setup("Stock-in adjustment: 3 at Rs 50.00 (untouched)", "POST", "/inventory/movements",
      { itemId: atlas, movementType: "ADJUSTMENT", quantity: 3, unitCostPaise: 5_000, businessId: w.businessId });
    await act(rec, w, "1. Reverse the untouched adjustment lot", "Reverse the untouched adjustment lot", "POST", `/inventory/movements/${adj.id}/reverse`, { reason: "typed by mistake" });
    await stock(rec, w, "After reversing the untouched lot", atlas);

    // Part 2a: a lot that has been partly sold.
    const op = await w.setup("Opening stock: 10 at Rs 100.00", "POST", "/inventory/movements",
      { itemId: atlas, movementType: "OPENING", quantity: 10, unitCostPaise: 10_000, businessId: w.businessId });
    const draft = await w.setup("Draft a cash invoice selling 4 Atlas at Rs 900", "POST", "/invoices",
      { businessId: w.businessId, customerId, paymentAccount: "CASH", invoiceDate: "2025-04-01", lines: [{ itemId: atlas, description: "Atlas", quantity: 4, unitPricePaise: 90_000 }] });
    await w.setup("Finalise the invoice", "POST", `/invoices/${draft.id}/finalize`, C);
    await act(rec, w, "2a. Reverse the lot after 4 of its 10 were sold", "Try to reverse the opening lot that has been partly sold", "POST", `/inventory/movements/${op.id}/reverse`, { reason: "try" });

    // Part 2b: a lot that has been written down.
    await act(rec, w, "Write down the remaining 6", "Write down the 6 units left", "POST", "/inventory/write-downs", { itemId: atlas, quantity: 6, reason: "damage", businessId: w.businessId });
    await act(rec, w, "2b. Reverse the lot after it was written down", "Try to reverse the opening lot that has been written down", "POST", `/inventory/movements/${op.id}/reverse`, { reason: "try" });

    // Part 3: lock the year, then a zero-cost write-down inside it.
    const free = await w.setup("Opening stock: 4 free samples at Rs 0.00", "POST", "/inventory/movements",
      { itemId: atlas, movementType: "OPENING", quantity: 4, unitCostPaise: 0, businessId: w.businessId });
    rec.got("Free-sample lot id", String(free.id));
    const fy = await w.setup("Create a financial year covering today (Jan 2024 to Dec 2026)", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2024-01-01", endsOn: "2026-12-31" });
    await w.setup("Lock that year", "POST", `/financial-years/${fy.id}/lock`, { locked: true, reason: "filed" });
    const before = w.entryCount();
    const res = await act(rec, w, "3. Zero-cost write-down of 1 in the locked year", "Try a zero-cost write-down of 1 unit in the locked year", "POST", "/inventory/write-downs", { itemId: atlas, quantity: 1, reason: "sample", businessId: w.businessId });
    rec.got("3. Journal entries posted by that attempt", w.entryCount() - before);
    rec.got("3. Refused as a locked year?", !res.ok && /lock/i.test(String(res.body?.message ?? res.body?.error ?? "")) ? "Yes" : "No");
    await stock(rec, w, "End of card", atlas);
  } finally {
    await w.close();
  }
});
