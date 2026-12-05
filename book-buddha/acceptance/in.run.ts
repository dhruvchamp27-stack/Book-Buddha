/**
 * Area "in" - Money in (10 cards). RECORD ONLY: no expected figures live here.
 * Each card follows the workbook card's own steps through the HTTP routes and writes down what the app answered.
 */
import { area, d, rs, type CallResult, type Recorder, type World } from "./harness.js";

const C = { confirmBackdatedMonth: true } as const;
const { card } = area("in");

// ---------------------------------------------------------------------------------------------
// Shared helpers (copied pattern from batchA.run.ts; none of them knows an expected figure).
// ---------------------------------------------------------------------------------------------
const STATEMENT_COLS = ["Date", "Row type", "Reference", "Amount", "Running balance"];
function statementRows(statement: any): string[][] {
  return (statement.rows ?? []).map((r: any) => [d(r.date), String(r.type ?? ""), String(r.reference ?? ""), rs(r.amountPaise), rs(r.balancePaise)]);
}
const said = (r: CallResult): string => (r.ok ? "ACCEPTED" : `Refused (${r.status}): ${r.body?.message ?? r.body?.error ?? JSON.stringify(r.body)}`);
const sameMonth = (w: World, date: string): boolean => date.slice(0, 7) === w.today.slice(0, 7);
const confirmText = (w: World, date: string): string => (sameMonth(w, date) ? "" : " (past-month confirm given)");

/** One step whose answer is recorded (accepted or refused) together with every journal entry it posted. */
async function act(rec: Recorder, w: World, label: string, text: string, method: string, url: string, body?: unknown): Promise<CallResult> {
  const m = w.entryCount();
  const res = await w.step(text, method, url, body);
  rec.got(label, said(res));
  rec.got(`${label} - journal entries posted`, w.entryCount() - m);
  w.journalsSince(m, label);
  return res;
}

async function customerStatement(rec: Recorder, w: World, title: string, customerId: string): Promise<any> {
  const s = await w.read(`Open the customer statement (${title})`, `/reports/customer-statement?customerId=${customerId}`);
  rec.table(`Customer statement ${title}`, STATEMENT_COLS, statementRows(s));
  rec.got(`Customer statement closing balance ${title}`, rs(s.closingBalancePaise));
  return s;
}

/** Net balance per ledger account from the trial balance ("Dr Rs x" / "Cr Rs x" / "nil"). */
async function ledgers(rec: Recorder, w: World, title: string, accounts: string[]): Promise<void> {
  const tb = (await w.read(`Open the trial balance (${title})`, `/reports/trial-balance?businessId=${w.businessId}`)) as any[];
  const net = (acc: string): number => {
    const row = tb.find((r) => r.account === acc);
    return row === undefined ? 0 : row.debitPaise - row.creditPaise;
  };
  const show = (n: number): string => (n === 0 ? "nil" : n > 0 ? `Dr ${rs(n)}` : `Cr ${rs(-n)}`);
  for (const a of accounts) rec.got(`${title}: ${a} ledger`, show(net(a)));
}

async function owedOnInvoice(w: World, invoiceId: string): Promise<string> {
  const rows = await w.read("Open the receivables list", `/reports/receivables?businessId=${w.businessId}`);
  const row = (rows as any[]).find((r) => r.invoiceId === invoiceId);
  return row === undefined ? "Not on the list (owes nothing)" : rs(row.outstandingPaise);
}

interface InvOpts { account?: "CASH" | "RECEIVABLES"; moneyAccount?: string; paymentMode?: string; paymentReference?: string; itemId?: string; quantity?: number; tax?: boolean; unitPaise?: number }
/** A draft invoice, then finalised. Returns the invoice id. */
async function invoice(rec: Recorder, w: World, customerId: string, name: string, totalPaise: number, date: string, o: InvOpts = {}): Promise<string> {
  const qty = o.quantity ?? 1;
  const account = o.account ?? "RECEIVABLES";
  const how = account === "CASH" ? (o.moneyAccount === undefined ? "paid at once in cash" : `paid at once into ${o.moneyAccount}`) : "on credit";
  const unit = o.unitPaise ?? totalPaise / qty;
  const draft = await w.setup(`Create a draft invoice ${name}: ${rs(totalPaise)} ${how}, dated ${d(date)}`, "POST", "/invoices", {
    businessId: w.businessId, customerId, paymentAccount: account,
    ...(o.moneyAccount === undefined ? {} : { moneyAccount: o.moneyAccount }),
    ...(o.paymentMode === undefined ? {} : { paymentMode: o.paymentMode }),
    ...(o.paymentReference === undefined ? {} : { paymentReference: o.paymentReference }),
    ...(o.tax ? { taxType: "CGST_SGST", taxRateBasisPoints: 1800 } : {}),
    invoiceDate: date,
    lines: [{ ...(o.itemId === undefined ? {} : { itemId: o.itemId }), description: "Books", quantity: qty, unitPricePaise: unit }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise invoice ${name}${confirmText(w, date)}`, "POST", `/invoices/${draft.id}/finalize`, C);
  w.journalsSince(m, `Invoice ${name} (${rs(totalPaise)}, ${how})`);
  return draft.id;
}
async function creditNote(w: World, invoiceId: string, name: string, amountPaise: number, date: string): Promise<string> {
  const note = await w.setup(`Draft credit note ${name} of ${rs(amountPaise)} on the invoice, dated ${d(date)}`, "POST", "/credit-notes", {
    invoiceId, reason: "Goods returned", noteDate: date, lines: [{ description: "Books", quantity: 1, unitPricePaise: amountPaise }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise credit note ${name}${confirmText(w, date)}`, "POST", `/credit-notes/${note.id}/finalize`, C);
  w.journalsSince(m, `Credit note ${name} (${rs(amountPaise)})`);
  return note.id;
}
/** Receipt with no money account named (the app's own default). */
async function cashReceipt(w: World, invoiceId: string, amountPaise: number, date: string): Promise<void> {
  const m = w.entryCount();
  await w.setup(`Receive ${rs(amountPaise)} on the invoice on ${d(date)}, no money account named${confirmText(w, date)}`, "POST", `/invoices/${invoiceId}/payments`, { amountPaise, paidOn: date, ...C });
  w.journalsSince(m, `Receipt of ${rs(amountPaise)} (${d(date)}, no account named)`);
}

let billNo = 0;
async function bill(w: World, supplierId: string, totalPaise: number, date: string, quantity = 1): Promise<string> {
  const draft = await w.setup(`Create a draft purchase bill of ${rs(totalPaise)} on credit (${quantity} x ${rs(totalPaise / quantity)}), dated ${d(date)}`, "POST", "/purchase-bills", {
    businessId: w.businessId, supplierId, number: `PB-${++billNo}`, billDate: date, paymentAccount: "PAYABLES",
    lines: [{ description: "Paper", quantity, unitPricePaise: totalPaise / quantity }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise the ${rs(totalPaise)} purchase bill${confirmText(w, date)}`, "POST", `/purchase-bills/${draft.id}/finalize`, C);
  w.journalsSince(m, `Purchase bill (${rs(totalPaise)})`);
  return draft.id;
}
async function purchaseReturn(w: World, billId: string, amountPaise: number, date: string): Promise<string> {
  const ret = await w.setup(`Draft a purchase return of ${rs(amountPaise)}, dated ${d(date)}`, "POST", "/purchase-returns", {
    billId, reason: "Faulty goods", returnDate: date, lines: [{ description: "Paper", quantity: 1, unitPricePaise: amountPaise }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise the purchase return${confirmText(w, date)}`, "POST", `/purchase-returns/${ret.id}/finalize`, C);
  w.journalsSince(m, `Purchase return (${rs(amountPaise)})`);
  return ret.id;
}

// ---------------------------------------------------------------------------------------------
card("TST-MA-1", async (rec) => {
  const w = rec.world("2025-10-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const hdfc = await w.bank("HDFC");
    rec.got("HDFC money-account code", hdfc);
    const inv1 = await invoice(rec, w, customerId, "INV-A", 2_360_000, "2025-10-08", { tax: true, unitPaise: 2_000_000 });
    const inv2 = await invoice(rec, w, customerId, "INV-B", 2_360_000, "2025-10-08", { tax: true, unitPaise: 2_000_000 });

    const m1 = w.entryCount();
    const p1 = await w.step(`Receive ${rs(2_360_000)} on INV-A into HDFC, mode NEFT, reference UTR123`, "POST", `/invoices/${inv1}/payments`,
      { amountPaise: 2_360_000, paidOn: "2025-10-08", moneyAccount: hdfc, paymentMode: "NEFT", paymentReference: "UTR123", ...C });
    rec.got("Payment into HDFC", said(p1));
    w.journalsSince(m1, "Payment into HDFC by NEFT, reference UTR123");
    rec.got("Payment response: money account / mode / reference", `${p1.body?.moneyAccount} / ${p1.body?.paymentMode} / ${p1.body?.paymentReference}`);
    const list1 = await w.read("List the payments on INV-A", `/invoices/${inv1}/payments`);
    rec.got("Payment list row: money account / mode / reference", `${list1[0]?.moneyAccount} / ${list1[0]?.paymentMode} / ${list1[0]?.paymentReference}`);
    await ledgers(rec, w, "After the HDFC payment", [hdfc, "CASH", "RECEIVABLES"]);

    const m2 = w.entryCount();
    const p2 = await w.step(`Receive ${rs(2_360_000)} on INV-B with no money account`, "POST", `/invoices/${inv2}/payments`, { amountPaise: 2_360_000, paidOn: "2025-10-08", ...C });
    rec.got("Payment with no account", said(p2));
    w.journalsSince(m2, "Payment with no money account");
    rec.got("No-account payment response: money account / mode / reference", `${p2.body?.moneyAccount} / ${p2.body?.paymentMode} / ${p2.body?.paymentReference}`);
    await ledgers(rec, w, "After the no-account payment", [hdfc, "CASH", "RECEIVABLES"]);

    const m3 = w.entryCount();
    const c = await w.step("Cancel the HDFC payment", "POST", `/payments/${p1.body?.id}/cancel`, { reason: "Entered in error" });
    rec.got("Cancel the HDFC payment", said(c));
    w.journalsSince(m3, "Cancelling the HDFC payment");
    await ledgers(rec, w, "After cancelling the HDFC payment", [hdfc, "CASH", "RECEIVABLES"]);
    rec.got("Owed on INV-A after the cancel", await owedOnInvoice(w, inv1));
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
card("TST-MA-2", async (rec) => {
  const w = rec.world("2025-10-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const hdfc = await w.bank("HDFC");
    const draft = await w.setup("Save a draft invoice of Rs 5,000 paid at once into HDFC (NEFT, ref UTR1)", "POST", "/invoices", {
      businessId: w.businessId, customerId, paymentAccount: "CASH", moneyAccount: hdfc, paymentMode: "NEFT", paymentReference: "UTR1", invoiceDate: "2025-10-10",
      lines: [{ description: "Books", quantity: 1, unitPricePaise: 500_000 }],
    });
    const show = (label: string, inv: any): void => rec.got(label, `paymentAccount ${inv?.paymentAccount}; moneyAccount ${inv?.moneyAccount}; mode ${inv?.paymentMode}; reference ${inv?.paymentReference}; total ${rs(inv?.totalPaise)}`);
    show("Draft as first saved", draft);
    const body = (extra: object): object => ({
      businessId: w.businessId, customerId, paymentAccount: "CASH", invoiceDate: "2025-10-10",
      lines: [{ description: "Books", quantity: 1, unitPricePaise: 600_000 }], ...extra,
    });
    const e1 = await w.step("Edit another field (price now Rs 6,000), sending no money account", "PUT", `/invoices/${draft.id}`, body({}));
    rec.got("Plain edit", said(e1));
    show("After the plain edit", e1.body);
    const e2 = await w.step("Edit again choosing Cash", "PUT", `/invoices/${draft.id}`, body({ moneyAccount: "CASH" }));
    rec.got("Edit choosing Cash", said(e2));
    show("After choosing Cash", e2.body);
    const e3 = await w.step("Edit again, switching the invoice to on credit (no money account)", "PUT", `/invoices/${draft.id}`, body({ paymentAccount: "RECEIVABLES" }));
    rec.got("Edit to on credit", said(e3));
    show("After switching to on credit", e3.body);
  } finally { await w.close(); }

  // Same invoice paid into HDFC and into Cash, in two fresh worlds; cash-basis figures compared by the reader.
  for (const target of ["CASH", "HDFC"] as const) {
    const v = rec.world("2025-10-20");
    try {
      await v.company();
      const customerId = await v.customer("Host School");
      const supplierId = await v.supplier("Paper Co");
      const hdfc = await v.bank("HDFC");
      const itemId = await v.item("Novel", { trackStock: true });
      const stock = await v.setup("Buy 10 novels at Rs 100 on credit (stock)", "POST", "/purchase-bills", {
        businessId: v.businessId, supplierId, number: "STK", billDate: "2025-09-01", paymentAccount: "PAYABLES",
        lines: [{ itemId, description: "Novel", quantity: 10, unitPricePaise: 10_000 }],
      });
      await v.setup("Finalise the stock bill (past-month confirm given)", "POST", `/purchase-bills/${stock.id}/finalize`, C);
      const draft = await v.setup(`Draft invoice: 2 novels at Rs 300, 18% GST, paid at once into ${target === "CASH" ? "Cash" : "HDFC"}`, "POST", "/invoices", {
        businessId: v.businessId, customerId, paymentAccount: "CASH", ...(target === "HDFC" ? { moneyAccount: hdfc, paymentMode: "UPI" } : {}),
        taxType: "CGST_SGST", taxRateBasisPoints: 1800, invoiceDate: "2025-10-10",
        lines: [{ itemId, description: "Novel", quantity: 2, unitPricePaise: 30_000 }],
      });
      const m = v.entryCount();
      await v.setup("Finalise the invoice (past-month confirm given)", "POST", `/invoices/${draft.id}/finalize`, C);
      v.journalsSince(m, `Invoice paid at once into ${target}`);
      const p = await v.read(`Open the cash-basis profit and loss (paid into ${target})`, `/reports/profit-and-loss?businessId=${v.businessId}&basis=CASH`);
      const inc = (acc: string): number => (p.income as any[]).filter((r) => r.account === acc).reduce((t, r) => t + r.creditPaise - r.debitPaise, 0);
      const exp = (acc: string): number => (p.expenses as any[]).filter((r) => r.account === acc).reduce((t, r) => t + r.balancePaise, 0);
      rec.got(`Paid into ${target}: cash-basis total income`, rs(p.totalIncomePaise));
      rec.got(`Paid into ${target}: cash-basis sales`, rs(inc("SALES")));
      rec.got(`Paid into ${target}: cash-basis cost of goods sold`, rs(exp("COGS")));
      rec.got(`Paid into ${target}: cash-basis total expenses`, rs(p.totalExpensesPaise));
      rec.got(`Paid into ${target}: cash-basis GST on sales`, rs(p.gstOnSalesPaise));
      rec.got(`Paid into ${target}: cash-basis gross sales`, rs(p.grossSalesPaise));
      rec.got(`Paid into ${target}: cash-basis net profit`, rs(p.netProfitPaise));
    } finally { await v.close(); }
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-MA-3", async (rec) => {
  const w = rec.world("2025-11-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const invId = await invoice(rec, w, customerId, "INV-I", 300_000, "2025-11-05");
    const inv = await w.read("Read the invoice to get its number", `/invoices/${invId}`);
    rec.got("Invoice number the app gave", inv.number);
    const csv = `Invoice number,Amount,Paid on\r\n${inv.number},1000,2025-11-10\r\n${inv.number},1000,2025-11-10\r\n`;
    const payload = {
      kind: "payments", fileName: "payments.csv", companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD",
      columnMap: { invoiceNumber: "Invoice number", amount: "Amount", paidOn: "Paid on" }, contentBase64: Buffer.from(csv).toString("base64"), ...C,
    };
    rec.note(`File imported (two identical rows): ${csv.replace(/\r\n/g, " | ")}`);
    const outcomes = (r: CallResult): string => (r.body?.outcomes ?? []).map((o: any) => `${o.status}${o.message ? ` (${o.message})` : ""}`).join(", ");
    const m1 = w.entryCount();
    const first = await w.step("Import the file (two identical Rs 1,000 payments on one invoice)", "POST", "/imports/commit", payload);
    rec.got("First import", said(first));
    rec.got("First import: created / skipped / failed", `${first.body?.created} / ${first.body?.skipped} / ${first.body?.failed}`);
    rec.got("First import: row outcomes", outcomes(first));
    w.journalsSince(m1, "First import");
    const pays1 = await w.read("List the payments on the invoice", `/invoices/${invId}/payments`);
    rec.got("Payments on the invoice after the first import", `${pays1.filter((p: any) => !p.cancelledAt).length} live, amounts ${pays1.map((p: any) => rs(p.amountPaise)).join(", ")}`);
    const m2 = w.entryCount();
    const second = await w.step("Import the same file again", "POST", "/imports/commit", payload);
    rec.got("Second import", said(second));
    rec.got("Second import: created / skipped / failed", `${second.body?.created} / ${second.body?.skipped} / ${second.body?.failed}`);
    rec.got("Second import: row outcomes", outcomes(second));
    w.journalsSince(m2, "Second import");
    const pays2 = await w.read("List the payments on the invoice again", `/invoices/${invId}/payments`);
    rec.got("Payments on the invoice after the second import", `${pays2.filter((p: any) => !p.cancelledAt).length} live`);
    rec.got("Owed on the invoice at the end", await owedOnInvoice(w, invId));
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
card("TST-S21-2", async (rec) => {
  const w = rec.world("2025-10-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const hdfc = await w.bank("HDFC");
    const sbi = await w.bank("SBI");
    const invId = await invoice(rec, w, customerId, "INV-H", 100_000, "2025-10-05", { account: "CASH", moneyAccount: hdfc });
    const noteId = await creditNote(w, invId, "CN-H", 40_000, "2025-10-10");
    await ledgers(rec, w, "Before the refund", [hdfc, sbi, "CASH", "CUSTOMER_CREDITS"]);
    const refunds0 = await w.read("Open the credit note's refunds list (before refunding)", `/credit-notes/${noteId}/refunds`);
    rec.got("Refunds listed before any refund", String((refunds0 as any[]).length));
    const bal = await w.read("Open the credit note balance", `/credit-notes/${noteId}`).catch(() => undefined);
    if (bal !== undefined) rec.got("Credit note read", JSON.stringify(bal).slice(0, 400));
    await act(rec, w, "Refund with no account picked (is any account suggested?)", "Refund Rs 400 naming no account", "POST", `/credit-notes/${noteId}/refunds`, { amountPaise: 40_000, refundedOn: "2025-10-12", ...C });
    await act(rec, w, "Refund naming SBI", "Refund Rs 400 from SBI (the money left through SBI)", "POST", `/credit-notes/${noteId}/refunds`, { amountPaise: 40_000, refundedOn: "2025-10-12", moneyAccount: sbi, ...C });
    await ledgers(rec, w, "After the refund", [hdfc, sbi, "CASH", "CUSTOMER_CREDITS"]);
    rec.note("Not checkable: matching the refund from the SBI bank feed (statement import + match). The refund was recorded through the refund route naming SBI; the no-account attempt above shows whether the app suggests an account.");
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
card("TST-REF-1", async (rec) => {
  const w = rec.world("2025-03-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const sbi = await w.bank("SBI");
    const invId = await invoice(rec, w, customerId, "INV-1", 100_000, "2025-03-01");
    await cashReceipt(w, invId, 100_000, "2025-03-02");
    const noteId = await creditNote(w, invId, "CN-1", 40_000, "2025-03-10");
    await ledgers(rec, w, "Before the refund", [sbi, "CASH", "CUSTOMER_CREDITS", "RECEIVABLES"]);
    await act(rec, w, "Refund Rs 400 naming SBI", "Refund Rs 400 on 12 Mar naming SBI", "POST", `/credit-notes/${noteId}/refunds`, { amountPaise: 40_000, refundedOn: "2025-03-12", moneyAccount: sbi, ...C });
    await ledgers(rec, w, "After the refund", [sbi, "CASH", "CUSTOMER_CREDITS", "RECEIVABLES"]);
    await customerStatement(rec, w, "after the refund", customerId);
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
card("TST-REF-2", async (rec) => {
  const w = rec.world("2025-03-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const supplierId = await w.supplier("Paper Co");
    const sbi = await w.bank("SBI");
    const invId = await invoice(rec, w, customerId, "INV-1", 100_000, "2025-03-01");
    await cashReceipt(w, invId, 100_000, "2025-03-02");
    const noteId = await creditNote(w, invId, "CN-1", 40_000, "2025-03-10");
    const billId = await bill(w, supplierId, 40_000, "2025-03-01", 4);
    const m = w.entryCount();
    await w.setup("Pay the supplier Rs 400 in cash on 2 Mar", "POST", "/supplier-payments", { billId, amountPaise: 40_000, paidOn: "2025-03-02", moneyAccount: "CASH", ...C });
    w.journalsSince(m, "Payment to supplier in cash");
    const returnId = await purchaseReturn(w, billId, 20_000, "2025-03-10");

    await act(rec, w, "Customer refund with no account", "Customer refund of Rs 400 on 12 Mar with no account", "POST", `/credit-notes/${noteId}/refunds`, { amountPaise: 40_000, refundedOn: "2025-03-12", ...C });
    await act(rec, w, "Supplier refund with no account", "Supplier refund of Rs 200 on 12 Mar with no account", "POST", `/purchase-returns/${returnId}/refunds`, { amountPaise: 20_000, refundedOn: "2025-03-12", ...C });

    const o = await w.step("Set the opening balances at 31 Mar 2025 over the posted history (Cash Rs 1,000 / Capital Rs 1,000, overlap confirmed)", "POST", "/opening-balances", {
      businessId: w.businessId, asAt: "2025-03-31", confirmOpeningOverlap: true, ...C,
      lines: [{ account: "CASH", debitPaise: 100_000, creditPaise: 0 }, { account: "CAPITAL", debitPaise: 0, creditPaise: 100_000 }],
    });
    rec.got("Opening balances set", said(o));

    await act(rec, w, "Customer refund Rs 200 dated 12 Mar (before opening), no confirm", "Customer refund of Rs 200 on 12 Mar, from Cash, without confirmBeforeOpening", "POST", `/credit-notes/${noteId}/refunds`, { amountPaise: 20_000, refundedOn: "2025-03-12", moneyAccount: "CASH", ...C });
    await act(rec, w, "Customer refund Rs 200 dated 12 Mar (before opening), with confirmBeforeOpening", "Same refund with confirmBeforeOpening", "POST", `/credit-notes/${noteId}/refunds`, { amountPaise: 20_000, refundedOn: "2025-03-12", moneyAccount: "CASH", confirmBeforeOpening: true, ...C });
    await act(rec, w, "Supplier refund Rs 100 dated 12 Mar (before opening), no confirm", "Supplier refund of Rs 100 on 12 Mar into Cash, without confirmBeforeOpening", "POST", `/purchase-returns/${returnId}/refunds`, { amountPaise: 10_000, refundedOn: "2025-03-12", moneyAccount: "CASH", ...C });
    await act(rec, w, "Supplier refund Rs 100 dated 12 Mar (before opening), with confirmBeforeOpening", "Same supplier refund with confirmBeforeOpening", "POST", `/purchase-returns/${returnId}/refunds`, { amountPaise: 10_000, refundedOn: "2025-03-12", moneyAccount: "CASH", confirmBeforeOpening: true, ...C });

    w.moveToday("2025-04-05");
    await act(rec, w, "Customer refund Rs 200 dated 1 Apr (after opening), no confirm", "Customer refund of the last Rs 200 on 1 Apr from SBI, no confirmBeforeOpening", "POST", `/credit-notes/${noteId}/refunds`, { amountPaise: 20_000, refundedOn: "2025-04-01", moneyAccount: sbi, ...C });
    await act(rec, w, "Supplier refund Rs 100 dated 1 Apr (after opening), no confirm", "Supplier refund of the last Rs 100 on 1 Apr into SBI, no confirmBeforeOpening", "POST", `/purchase-returns/${returnId}/refunds`, { amountPaise: 10_000, refundedOn: "2025-04-01", moneyAccount: sbi, ...C });
    await ledgers(rec, w, "At the end", ["CASH", sbi, "CUSTOMER_CREDITS", "SUPPLIER_CREDITS"]);
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
card("TST-REF-3", async (rec) => {
  const w = rec.world("2025-03-20");
  try {
    await w.company();
    const supplierId = await w.supplier("Paper Co");
    const sbi = await w.bank("SBI");
    const billId = await bill(w, supplierId, 40_000, "2025-03-01", 4);
    const m = w.entryCount();
    await w.setup("Pay the supplier Rs 400 in cash on 2 Mar", "POST", "/supplier-payments", { billId, amountPaise: 40_000, paidOn: "2025-03-02", moneyAccount: "CASH", ...C });
    w.journalsSince(m, "Payment to supplier in cash");
    const ret = await w.setup("Draft a purchase return of 2 of the 4 (2 x Rs 100), dated 10 Mar", "POST", "/purchase-returns", {
      billId, reason: "Faulty goods", returnDate: "2025-03-10", lines: [{ description: "Paper", quantity: 2, unitPricePaise: 10_000 }],
    });
    const m2 = w.entryCount();
    await w.setup("Finalise the purchase return", "POST", `/purchase-returns/${ret.id}/finalize`, C);
    w.journalsSince(m2, "Purchase return of 2 of 4");
    await ledgers(rec, w, "Before the refund", [sbi, "CASH", "SUPPLIER_CREDITS", "PAYABLES"]);
    await act(rec, w, "Supplier refund Rs 200 into SBI", "Supplier refunds Rs 200 into SBI on 12 Mar", "POST", `/purchase-returns/${ret.id}/refunds`, { amountPaise: 20_000, refundedOn: "2025-03-12", moneyAccount: sbi, ...C });
    await ledgers(rec, w, "After the refund", [sbi, "CASH", "SUPPLIER_CREDITS", "PAYABLES"]);
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
async function cashFlowRows(rec: Recorder, w: World, title: string): Promise<void> {
  const f = await w.read(`Open the cash flow (${title})`, `/reports/cash-flow?businessId=${w.businessId}`);
  const rows = Object.entries(f.sections ?? {}).flatMap(([sec, list]) => (list as any[]).map((r) => [sec, r.label, rs(r.inflowPaise), rs(r.outflowPaise), rs(r.netPaise)]));
  rec.table(`Cash flow ${title}`, ["Section", "Line", "In", "Out", "Net"], rows);
  rec.got(`Cash flow ${title}: ties to the books`, String(f.tie?.ok));
}
async function gstFigures(rec: Recorder, w: World, title: string): Promise<void> {
  for (const basis of ["CASH", "ACCRUAL"] as const) {
    const p = await w.read(`Open the ${basis.toLowerCase()}-basis profit and loss (${title})`, `/reports/profit-and-loss?businessId=${w.businessId}&basis=${basis}`);
    const inc = (acc: string): number => (p.income as any[]).filter((r) => r.account === acc).reduce((t, r) => t + r.creditPaise - r.debitPaise, 0);
    const exp = (acc: string): number => (p.expenses as any[]).filter((r) => r.account === acc).reduce((t, r) => t + r.balancePaise, 0);
    const b = basis === "CASH" ? "Cash basis" : "Accrual basis";
    rec.got(`${title} - ${b}: sales`, rs(inc("SALES")));
    rec.got(`${title} - ${b}: Discount Allowed expense`, rs(exp("DISCOUNT_ALLOWED")));
    rec.got(`${title} - ${b}: GST on sales`, rs(p.gstOnSalesPaise));
    rec.got(`${title} - ${b}: gross sales`, rs(p.grossSalesPaise));
    rec.got(`${title} - ${b}: net profit`, rs(p.netProfitPaise));
  }
}

card("TST-SD2", async (rec) => {
  const w = rec.world("2025-10-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const invId = await invoice(rec, w, customerId, "INV-D", 100_000, "2025-10-10", { tax: true, unitPaise: 84_746 });
    const inv = await w.read("Read the invoice", `/invoices/${invId}`);
    rec.got("Invoice as saved: subtotal / tax / total", `${rs(inv.subtotalPaise)} / ${rs(inv.taxPaise)} / ${rs(inv.totalPaise)}`);
    const m = w.entryCount();
    const pay = await w.step("Receive Rs 980 and choose the discount option for the remainder", "POST", `/invoices/${invId}/payments`, { amountPaise: 98_000, paidOn: "2025-10-12", remainder: "DISCOUNT", ...C });
    rec.got("Receipt with remainder DISCOUNT", said(pay));
    rec.got("Discount the app recorded on the receipt", rs(pay.body?.settlementDiscountPaise));
    w.journalsSince(m, "Receipt of Rs 980 with the remainder as discount");
    rec.got("Owed on the invoice after the discounted receipt", await owedOnInvoice(w, invId));
    await customerStatement(rec, w, "after the discounted receipt", customerId);
    await cashFlowRows(rec, w, "after the discounted receipt");
    await gstFigures(rec, w, "After the discounted receipt");
    await ledgers(rec, w, "After the discounted receipt", ["CASH", "RECEIVABLES", "DISCOUNT_ALLOWED"]);
    if (!pay.ok) return;
    const m2 = w.entryCount();
    const c = await w.step("Cancel the discounted receipt", "POST", `/payments/${pay.body.id}/cancel`, { reason: "Wrong customer" });
    rec.got("Cancel the receipt", said(c));
    w.journalsSince(m2, "Cancelling the discounted receipt");
    rec.got("Owed on the invoice after the cancel", await owedOnInvoice(w, invId));
    await ledgers(rec, w, "After the cancel", ["CASH", "RECEIVABLES", "DISCOUNT_ALLOWED"]);
    await customerStatement(rec, w, "after the cancel", customerId);
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
card("TST-DISC-2", async (rec) => {
  const w = rec.world("2025-10-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const invA = await invoice(rec, w, customerId, "INV-S", 100_000, "2025-10-10");
    const mA = w.entryCount();
    const a = await w.step("Receive Rs 980 with remainder STILL_OWED", "POST", `/invoices/${invA}/payments`, { amountPaise: 98_000, paidOn: "2025-10-12", remainder: "STILL_OWED", ...C });
    rec.got("Receipt with remainder STILL_OWED", said(a));
    w.journalsSince(mA, "Receipt of Rs 980, remainder STILL_OWED");
    rec.got("Discount recorded (STILL_OWED)", rs(a.body?.settlementDiscountPaise));
    rec.got("Owed on the invoice (STILL_OWED)", await owedOnInvoice(w, invA));
    const invB = await invoice(rec, w, customerId, "INV-B", 100_000, "2025-10-10");
    const mB = w.entryCount();
    const b = await w.step("Receive Rs 980 and leave the remainder blank", "POST", `/invoices/${invB}/payments`, { amountPaise: 98_000, paidOn: "2025-10-12", ...C });
    rec.got("Receipt with remainder left blank", said(b));
    w.journalsSince(mB, "Receipt of Rs 980, remainder left blank");
    rec.got("Discount recorded (blank)", rs(b.body?.settlementDiscountPaise));
    rec.got("Owed on the invoice (blank)", await owedOnInvoice(w, invB));
    await ledgers(rec, w, "At the end", ["CASH", "RECEIVABLES", "DISCOUNT_ALLOWED"]);
  } finally { await w.close(); }
});

// ---------------------------------------------------------------------------------------------
card("TST-DISC-3", async (rec) => {
  const w = rec.world("2025-10-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const inv = await invoice(rec, w, customerId, "INV-O", 100_000, "2025-10-10");
    const pay = (extra: object, amount: number) => ({ amountPaise: amount, paidOn: "2025-10-12", ...extra, ...C });
    await act(rec, w, "Amount Rs 990 + discount Rs 20 (over the Rs 1,000 owed)", "Try Rs 990 plus a Rs 20 discount (total Rs 1,010)", "POST", `/invoices/${inv}/payments`, pay({ settlementDiscountPaise: 2_000 }, 99_000));
    await act(rec, w, "Amount Rs 1,000 with remainder DISCOUNT (nothing left)", "Try Rs 1,000 with the remainder as discount (nothing is left)", "POST", `/invoices/${inv}/payments`, pay({ remainder: "DISCOUNT" }, 100_000));
    await act(rec, w, "Remainder DISCOUNT together with a different explicit discount", "Try Rs 980 with remainder DISCOUNT and an explicit discount of Rs 10", "POST", `/invoices/${inv}/payments`, pay({ remainder: "DISCOUNT", settlementDiscountPaise: 1_000 }, 98_000));
    rec.got("Owed after the refused attempts", await owedOnInvoice(w, inv));
    await act(rec, w, "Discounted receipt Rs 980 + remainder DISCOUNT", "Receive Rs 980 with the remainder as discount (settles the invoice)", "POST", `/invoices/${inv}/payments`, pay({ remainder: "DISCOUNT" }, 98_000));
    rec.got("Owed after the discounted receipt", await owedOnInvoice(w, inv));
    await act(rec, w, "Another payment of Rs 1 after the discount settled it", "Try another payment of Rs 1", "POST", `/invoices/${inv}/payments`, pay({}, 100));
    await ledgers(rec, w, "At the end", ["CASH", "RECEIVABLES", "DISCOUNT_ALLOWED"]);
  } finally { await w.close(); }
});
