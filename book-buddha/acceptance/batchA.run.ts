/**
 * Area "batchA" - Batch A refunds and notes (11 cards, TST-A2-1 .. TST-A2-11). RECORD ONLY (S30-1):
 * no expected figures live here. Each card follows the workbook card's own steps through the HTTP routes
 * and writes down what the app answered (statements, ledger balances, journal lines, cash-basis P&L).
 */
import { area, d, rs, type CallResult, type Recorder, type World } from "./harness.js";

const C = { confirmBackdatedMonth: true } as const;
const TODAY = "2026-01-05";
const { card } = area("batchA");

// ---------------------------------------------------------------------------------------------
// Shared helpers (record only; none of them knows an expected figure).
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
  w.journalsSince(m, label);
  return res;
}

/** "refundablePaise" -> "refundable". */
const plain = (k: string): string => k.replace(/Paise$/, "").replace(/([A-Z])/g, " $1").toLowerCase();
function paiseFields(o: any): string {
  return Object.entries(o ?? {}).filter(([k, v]) => k.endsWith("Paise") && typeof v === "number").map(([k, v]) => `${plain(k)} ${rs(v as number)}`).join("; ");
}

async function customerStatement(rec: Recorder, w: World, title: string, customerId: string): Promise<any> {
  const s = await w.read(`Open the customer statement (${title})`, `/reports/customer-statement?customerId=${customerId}`);
  rec.table(`Customer statement ${title}`, STATEMENT_COLS, statementRows(s));
  rec.got(`Customer statement closing balance ${title}`, rs(s.closingBalancePaise));
  return s;
}
async function supplierStatement(rec: Recorder, w: World, title: string, supplierId: string): Promise<any> {
  const s = await w.read(`Open the supplier statement (${title})`, `/reports/supplier-statement?supplierId=${supplierId}`);
  rec.table(`Supplier statement ${title}`, STATEMENT_COLS, statementRows(s));
  rec.got(`Supplier statement closing balance ${title}`, rs(s.closingBalancePaise));
  return s;
}

/** Net balance per ledger account from the trial balance ("Dr Rs x" / "Cr Rs x" / "nil"), plus the two party views. */
async function ledgers(rec: Recorder, w: World, title: string, accounts: string[], party?: "customer" | "supplier"): Promise<void> {
  const tb = (await w.read(`Open the trial balance (${title})`, `/reports/trial-balance?businessId=${w.businessId}`)) as any[];
  const net = (acc: string): number => {
    const row = tb.find((r) => r.account === acc);
    return row === undefined ? 0 : row.debitPaise - row.creditPaise;
  };
  const show = (n: number): string => (n === 0 ? "nil" : n > 0 ? `Dr ${rs(n)}` : `Cr ${rs(-n)}`);
  for (const a of accounts) rec.got(`${title}: ${a === "CASH" ? "Cash" : a} ledger`, show(net(a)));
  if (party === "customer") rec.got(`${title}: Receivables less Customer Credits`, rs(net("RECEIVABLES") + net("CUSTOMER_CREDITS")));
  if (party === "supplier") rec.got(`${title}: Payables less Supplier Credits`, rs(0 - net("PAYABLES") - net("SUPPLIER_CREDITS")));
}

async function owedOnInvoice(w: World, invoiceId: string): Promise<string> {
  const rows = await w.read("Open the receivables list", `/reports/receivables?businessId=${w.businessId}`);
  const row = (rows as any[]).find((r) => r.invoiceId === invoiceId);
  return row === undefined ? "Not on the list (owes nothing)" : rs(row.outstandingPaise);
}

interface InvOpts { account?: "CASH" | "RECEIVABLES"; moneyAccount?: string; itemId?: string; quantity?: number }
/** A draft invoice, then finalised (past-month confirm given when the date needs it). Returns the invoice id. */
async function invoice(rec: Recorder, w: World, customerId: string, name: string, totalPaise: number, date: string, o: InvOpts = {}): Promise<string> {
  const qty = o.quantity ?? 1;
  const account = o.account ?? "RECEIVABLES";
  const how = account === "CASH" ? (o.moneyAccount === undefined ? "paid at once in cash" : "paid at once into the bank") : "on credit";
  const draft = await w.setup(`Create a draft invoice ${name}: ${rs(totalPaise)} ${how}, dated ${d(date)}`, "POST", "/invoices", {
    businessId: w.businessId, customerId, paymentAccount: account, ...(o.moneyAccount === undefined ? {} : { moneyAccount: o.moneyAccount }), invoiceDate: date,
    lines: [{ ...(o.itemId === undefined ? {} : { itemId: o.itemId }), description: "Books", quantity: qty, unitPricePaise: totalPaise / qty }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise invoice ${name}${confirmText(w, date)}`, "POST", `/invoices/${draft.id}/finalize`, C);
  w.journalsSince(m, `Invoice ${name} (${rs(totalPaise)}, ${how})`);
  return draft.id;
}
/** A credit note drafted and finalised. Returns the credit note id. */
async function creditNote(rec: Recorder, w: World, invoiceId: string, name: string, amountPaise: number, date: string, itemId?: string): Promise<string> {
  const note = await w.setup(`Draft credit note ${name} of ${rs(amountPaise)} on the invoice, dated ${d(date)}`, "POST", "/credit-notes", {
    invoiceId, reason: "Goods returned", noteDate: date, lines: [{ ...(itemId === undefined ? {} : { itemId }), description: "Books", quantity: 1, unitPricePaise: amountPaise }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise credit note ${name}${confirmText(w, date)}`, "POST", `/credit-notes/${note.id}/finalize`, C);
  w.journalsSince(m, `Credit note ${name} (${rs(amountPaise)})`);
  return note.id;
}
async function receipt(rec: Recorder, w: World, invoiceId: string, amountPaise: number, date: string): Promise<void> {
  const m = w.entryCount();
  await w.setup(`Receive ${rs(amountPaise)} on the invoice on ${d(date)} into Cash${confirmText(w, date)}`, "POST", `/invoices/${invoiceId}/payments`, { amountPaise, paidOn: date, ...C });
  w.journalsSince(m, `Receipt of ${rs(amountPaise)} (${d(date)})`);
}
/** Refund of a credit note. Returns the refund id when the app accepted it. */
async function refundNote(rec: Recorder, w: World, noteId: string, account: string, amountPaise: number, date: string, label: string, accountWords = "the bank"): Promise<string | undefined> {
  const r = await act(rec, w, label, `Refund ${rs(amountPaise)} of the credit note from ${accountWords} on ${d(date)}${confirmText(w, date)}`, "POST", `/credit-notes/${noteId}/refunds`, { amountPaise, refundedOn: date, moneyAccount: account, ...C });
  return r.ok ? r.body.id : undefined;
}

let billNo = 0;
interface BillOpts { account?: "CASH" | "PAYABLES"; itemId?: string; quantity?: number }
async function bill(rec: Recorder, w: World, supplierId: string, totalPaise: number, date: string, o: BillOpts = {}): Promise<string> {
  const qty = o.quantity ?? 1;
  const account = o.account ?? "PAYABLES";
  const how = account === "CASH" ? "paid at once in cash" : "on credit";
  const draft = await w.setup(`Create a draft purchase bill of ${rs(totalPaise)} ${how}, dated ${d(date)}`, "POST", "/purchase-bills", {
    businessId: w.businessId, supplierId, number: `PB-${++billNo}`, billDate: date, paymentAccount: account,
    lines: [{ ...(o.itemId === undefined ? {} : { itemId: o.itemId }), description: "Paper", quantity: qty, unitPricePaise: totalPaise / qty }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise the ${rs(totalPaise)} purchase bill${confirmText(w, date)}`, "POST", `/purchase-bills/${draft.id}/finalize`, C);
  w.journalsSince(m, `Purchase bill (${rs(totalPaise)}, ${how})`);
  return draft.id;
}
async function supplierPays(rec: Recorder, w: World, billId: string, account: string, amountPaise: number, date: string): Promise<void> {
  const m = w.entryCount();
  await w.setup(`Pay the supplier ${rs(amountPaise)} on ${d(date)}${confirmText(w, date)}`, "POST", "/supplier-payments", { billId, amountPaise, paidOn: date, moneyAccount: account, ...C });
  w.journalsSince(m, `Payment to supplier (${d(date)})`);
}
/** A purchase return drafted and finalised. Returns the return id. */
async function purchaseReturn(rec: Recorder, w: World, billId: string, amountPaise: number, date: string, itemId?: string): Promise<string> {
  const ret = await w.setup(`Draft a purchase return of ${rs(amountPaise)}, dated ${d(date)}`, "POST", "/purchase-returns", {
    billId, reason: "Faulty goods", returnDate: date, lines: [{ ...(itemId === undefined ? {} : { itemId }), description: "Paper", quantity: 1, unitPricePaise: amountPaise }],
  });
  const m = w.entryCount();
  await w.setup(`Finalise the purchase return${confirmText(w, date)}`, "POST", `/purchase-returns/${ret.id}/finalize`, C);
  w.journalsSince(m, `Purchase return (${rs(amountPaise)})`);
  return ret.id;
}
async function supplierRefund(rec: Recorder, w: World, returnId: string, account: string, amountPaise: number, date: string, label: string): Promise<string | undefined> {
  const r = await act(rec, w, label, `Supplier refunds ${rs(amountPaise)} on ${d(date)}${confirmText(w, date)}`, "POST", `/purchase-returns/${returnId}/refunds`, { amountPaise, refundedOn: date, moneyAccount: account, ...C });
  return r.ok ? r.body.id : undefined;
}

/** Lists a refund / receipt / use list as a table (date, amount, cancelled on, why). */
function listTable(rec: Recorder, title: string, rows: any[]): void {
  rec.table(title, ["Date", "Amount", "Cancelled on", "Reason given"], (rows ?? []).map((r) => [
    d(r.date ?? r.appliedOn), rs(r.amountPaise), (r.cancelledOn ?? r.reversedOn) ? d(r.cancelledOn ?? r.reversedOn) : "Live", String(r.cancellationReason ?? ""),
  ]));
}

const PL_NAMES: Record<string, string> = { SALES: "Sales", COGS: "Cost of goods sold", EXPENSE: "Purchases and other expenses" };
interface PlFigures { sales: number; cogs: number; expense: number; other: string; totalIncome: number; totalExpenses: number; net: number }
async function plFigures(w: World, basis: "CASH" | "ACCRUAL", from: string, to: string): Promise<PlFigures> {
  const p = await w.read(`Open the ${basis === "CASH" ? "cash" : "accrual"}-basis profit and loss, ${d(from)} to ${d(to)}`, `/reports/profit-and-loss?businessId=${w.businessId}&fromDate=${from}&toDate=${to}&basis=${basis}`);
  const inc = (acc: string): number => (p.income as any[]).filter((r) => r.account === acc).reduce((t, r) => t + r.creditPaise - r.debitPaise, 0);
  const exp = (acc: string): number => (p.expenses as any[]).filter((r) => r.account === acc).reduce((t, r) => t + r.balancePaise, 0);
  const other: string[] = [];
  for (const r of p.income as any[]) if (r.account !== "SALES" && r.creditPaise - r.debitPaise !== 0) other.push(`${PL_NAMES[r.account] ?? r.account} ${rs(r.creditPaise - r.debitPaise)}`);
  for (const r of p.expenses as any[]) if (r.account !== "COGS" && r.account !== "EXPENSE" && r.balancePaise !== 0) other.push(`${PL_NAMES[r.account] ?? r.account} ${rs(r.balancePaise)}`);
  return { sales: inc("SALES"), cogs: exp("COGS"), expense: exp("EXPENSE"), other: other.join("; ") || "none", totalIncome: p.totalIncomePaise, totalExpenses: p.totalExpensesPaise, net: p.netProfitPaise };
}
/** One table of the profit and loss for several periods and both bases; every Sales / expense figure also as its own line. */
async function plTable(rec: Recorder, w: World, title: string, periods: Array<[string, string, string]>, bases: Array<"CASH" | "ACCRUAL"> = ["CASH", "ACCRUAL"], focus: "sales" | "expense" | "both" = "both"): Promise<void> {
  const rows: string[][] = [];
  for (const [label, from, to] of periods) {
    for (const basis of bases) {
      const f = await plFigures(w, basis, from, to);
      const b = basis === "CASH" ? "Cash basis" : "Accrual basis";
      rows.push([label, b, rs(f.sales), rs(f.cogs), rs(f.expense), f.other, rs(f.net)]);
      if (focus !== "expense") rec.got(`${title} - ${b}, ${label} - Sales`, rs(f.sales));
      if (focus !== "sales") rec.got(`${title} - ${b}, ${label} - Purchases and other expenses`, rs(f.expense));
      if (f.cogs !== 0) rec.got(`${title} - ${b}, ${label} - Cost of goods sold`, rs(f.cogs));
    }
  }
  rec.table(`${title}: profit and loss`, ["Period", "Basis", "Sales", "Cost of goods sold", "Purchases and other expenses", "Other lines", "Net profit"], rows);
}

// ---------------------------------------------------------------------------------------------
// The Ramesh world (customer side) and the Paper Co world (supplier side)
// ---------------------------------------------------------------------------------------------
/** INV 1,000 (1 Dec), receipt 1,000 (5 Dec), CN-001 of 300 (10 Dec). */
async function ramesh(rec: Recorder, w: World) {
  await w.company();
  const customerId = await w.customer("Ramesh");
  const sbi = await w.bank("SBI");
  const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01");
  await receipt(rec, w, invoiceId, 100_000, "2025-12-05");
  const noteId = await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
  return { customerId, sbi, invoiceId, noteId };
}
/** A supplier, Paper Co, with a bank account; bill 2,000 dated 1 Dec. */
async function paperCo(rec: Recorder, w: World, o: { paid: boolean; billAccount?: "CASH" | "PAYABLES" }) {
  await w.company();
  const supplierId = await w.supplier("Paper Co");
  const sbi = await w.bank("SBI");
  const billId = await bill(rec, w, supplierId, 200_000, "2025-12-01", { account: o.billAccount ?? "PAYABLES" });
  if (o.paid) await supplierPays(rec, w, billId, sbi, 200_000, "2025-12-02");
  return { supplierId, sbi, billId };
}

// ---------------------------------------------------------------------------------------------
card("TST-A2-1", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const { customerId, sbi, noteId } = await ramesh(rec, w);
    await customerStatement(rec, w, "after the note, before any refund", customerId);
    await refundNote(rec, w, noteId, sbi, 30_000, "2025-12-12", "Refund of Rs 300 from the bank on 12 Dec");
    await customerStatement(rec, w, "after the refund", customerId);
    await ledgers(rec, w, "After the refund", ["RECEIVABLES", "CUSTOMER_CREDITS"], "customer");
    const bal = await w.read("Open the credit note's balance", `/credit-notes/${noteId}/balance`);
    rec.got("Credit note balance after the refund", paiseFields(bal));
  } finally {
    await w.close();
  }
});

card("TST-A2-2", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const { customerId, sbi, noteId } = await ramesh(rec, w);
    const refundId = await refundNote(rec, w, noteId, sbi, 30_000, "2025-12-12", "Refund of Rs 300 from the bank on 12 Dec");
    await customerStatement(rec, w, "with the refund in place", customerId);

    if (refundId !== undefined) {
      await act(rec, w, "Cancel the refund", `Cancel the refund on ${d(TODAY)} (today)`, "POST", `/credit-note-refunds/${refundId}/cancel`, { reason: "Paid in error" });
      await customerStatement(rec, w, "after cancelling the refund", customerId);
      rec.got("Credit note balance after the cancel", paiseFields(await w.read("Open the credit note's balance", `/credit-notes/${noteId}/balance`)));
      listTable(rec, "Refunds on the credit note after the cancel", await w.read("List the refunds on the credit note", `/credit-notes/${noteId}/refunds`));
      await ledgers(rec, w, "After the cancel", ["CASH", sbi, "CUSTOMER_CREDITS", "RECEIVABLES"], "customer");
      await act(rec, w, "Cancel the same refund a second time", "Try to cancel the same refund again", "POST", `/credit-note-refunds/${refundId}/cancel`, { reason: "Again" });
    }

    const again = await refundNote(rec, w, noteId, sbi, 30_000, "2025-12-14", "Record the refund again (Rs 300 on 14 Dec)");
    await customerStatement(rec, w, "after recording the refund again", customerId);
    if (again !== undefined) {
      await act(rec, w, "Cancel the second refund", "Cancel the second refund, so the note can be cancelled", "POST", `/credit-note-refunds/${again}/cancel`, { reason: "Cancelling the note" });
    }
    await act(rec, w, "Cancel the credit note", "Cancel credit note CN-001", "POST", `/credit-notes/${noteId}/cancel`, {});
    await customerStatement(rec, w, "after cancelling the credit note", customerId);
    await ledgers(rec, w, "After cancelling the note", ["RECEIVABLES", "CUSTOMER_CREDITS", "SALES"], "customer");
  } finally {
    await w.close();
  }
});

card("TST-A2-3", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const { customerId, noteId } = await ramesh(rec, w);
    const inv2 = await invoice(rec, w, customerId, "INV-002", 100_000, "2025-12-15");
    rec.got("INV-002 owes before the use", await owedOnInvoice(w, inv2));
    const use = await act(rec, w, "Use Rs 300 of CN-001 on INV-002 (20 Dec)", `Use ${rs(30_000)} of CN-001 on INV-002, dated ${d("2025-12-20")}${confirmText(w, "2025-12-20")}`, "POST", `/credit-notes/${noteId}/applications`,
      { invoiceId: inv2, amountPaise: 30_000, appliedOn: "2025-12-20", ...C });
    await customerStatement(rec, w, "after the use", customerId);
    rec.got("INV-002 owes after the use", await owedOnInvoice(w, inv2));
    await ledgers(rec, w, "After the use", ["RECEIVABLES", "CUSTOMER_CREDITS"], "customer");
    rec.got("Credit note balance after the use", paiseFields(await w.read("Open the credit note's balance", `/credit-notes/${noteId}/balance`)));

    if (use.ok) {
      await act(rec, w, "Undo the use", `Undo the use, dated ${d(TODAY)} (today)`, "POST", `/credit-note-applications/${use.body.id}/undo`, { reversedOn: TODAY, ...C });
      await customerStatement(rec, w, "after the undo", customerId);
      rec.got("INV-002 owes after the undo", await owedOnInvoice(w, inv2));
      await ledgers(rec, w, "After the undo", ["RECEIVABLES", "CUSTOMER_CREDITS"], "customer");
      rec.got("Credit note balance after the undo", paiseFields(await w.read("Open the credit note's balance", `/credit-notes/${noteId}/balance`)));
      listTable(rec, "Uses of the credit note after the undo", await w.read("List the uses of the credit note", `/credit-notes/${noteId}/applications`));
    }
  } finally {
    await w.close();
  }
});

card("TST-A2-4", async (rec) => {
  // Run 1: bill 2,000 paid, return 500, refund 500 received, then cancelled.
  const w = rec.world(TODAY);
  try {
    const { supplierId, sbi, billId } = await paperCo(rec, w, { paid: true });
    await supplierStatement(rec, w, "after the bill and its payment", supplierId);
    const retId = await purchaseReturn(rec, w, billId, 50_000, "2025-12-10");
    await supplierStatement(rec, w, "after the return of Rs 500", supplierId);
    await ledgers(rec, w, "After the return", ["PAYABLES", "SUPPLIER_CREDITS"], "supplier");
    const refundId = await supplierRefund(rec, w, retId, sbi, 50_000, "2025-12-12", "Refund of Rs 500 received from the supplier on 12 Dec");
    await supplierStatement(rec, w, "after the refund was received", supplierId);
    await ledgers(rec, w, "After the refund", ["PAYABLES", "SUPPLIER_CREDITS"], "supplier");
    if (refundId !== undefined) {
      await act(rec, w, "Cancel the supplier refund", `Cancel the supplier refund on ${d(TODAY)} (today)`, "POST", `/supplier-refunds/${refundId}/cancel`, { reason: "Not received" });
      await supplierStatement(rec, w, "after cancelling the refund", supplierId);
      await ledgers(rec, w, "After cancelling the refund", ["PAYABLES", "SUPPLIER_CREDITS"], "supplier");
      rec.got("Purchase return balance after the cancel", paiseFields(await w.read("Open the purchase return's balance", `/purchase-returns/${retId}/balance`)));
    }
  } finally {
    await w.close();
  }

  // Run 2: the same bill, unpaid, with a return of 500.
  const w2 = rec.world(TODAY);
  try {
    const { supplierId, billId } = await paperCo(rec, w2, { paid: false });
    await supplierStatement(rec, w2, "(run 2, unpaid bill) before the return", supplierId);
    await purchaseReturn(rec, w2, billId, 50_000, "2025-12-10");
    await supplierStatement(rec, w2, "(run 2, unpaid bill) after the return of Rs 500", supplierId);
    await ledgers(rec, w2, "Run 2 after the return", ["PAYABLES", "SUPPLIER_CREDITS"], "supplier");
    rec.note("Run 1 is the paid bill (return, refund, cancel of the refund). Run 2 repeats the bill UNPAID with the same return of Rs 500, as the card's last line asks.");
  } finally {
    await w2.close();
  }
});

card("TST-A2-5", async (rec) => {
  const OPEN = "2026-03-31";
  // Customer side (the TST-OC1 world): opening credit 5,000, refund 3,000.
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const sbi = await w.bank("SBI");
    const credit = await w.setup(`Enter "Host School" in credit by ${rs(500_000)} at the opening date ${d(OPEN)} (past-month confirm given)`, "POST", "/opening-customer-credits",
      { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: 500_000, ...C });
    w.journalsSince(0, "Opening credit");
    const refund = await act(rec, w, "Refund Rs 3,000 from SBI on 10 Apr", `Refund ${rs(300_000)} from SBI on ${d("2026-04-10")} (past-month confirm given)`, "POST", `/opening-customer-credits/${credit.id}/refunds`,
      { amountPaise: 300_000, refundedOn: "2026-04-10", moneyAccount: sbi, ...C });
    await customerStatement(rec, w, "after the Rs 3,000 refund", customerId);
    if (refund.ok) {
      const rid = refund.body.id;
      await act(rec, w, "Cancel the Rs 3,000 refund", "Cancel the Rs 3,000 refund (today)", "POST", `/opening-customer-credit-refunds/${rid}/cancel`, { reason: "Entered in error" });
      await customerStatement(rec, w, "after cancelling the refund", customerId);
      listTable(rec, "Refunds on the opening credit after the cancel", await w.read("List the refunds on the opening credit", `/opening-customer-credits/${credit.id}/refunds`));
      await act(rec, w, "Cancel the same refund a second time", "Try to cancel the same refund again", "POST", `/opening-customer-credit-refunds/${rid}/cancel`, {});
      await act(rec, w, "Cancel a refund that does not exist", "Try to cancel a refund with an unknown id", "POST", "/opening-customer-credit-refunds/no-such-refund/cancel", {});
      const again = await act(rec, w, "Record the Rs 3,000 refund again (15 Apr)", `Record the refund again: ${rs(300_000)} from SBI on ${d("2026-04-15")} (past-month confirm given)`, "POST", `/opening-customer-credits/${credit.id}/refunds`,
        { amountPaise: 300_000, refundedOn: "2026-04-15", moneyAccount: sbi, ...C });
      listTable(rec, "Refunds on the opening credit after recording it again", await w.read("List the refunds on the opening credit", `/opening-customer-credits/${credit.id}/refunds`));
      if (again.ok) await act(rec, w, "Cancel the second refund", "Cancel the second refund too, so the credit can be reversed", "POST", `/opening-customer-credit-refunds/${again.body.id}/cancel`, {});
    }
    await act(rec, w, "Reverse the opening credit", `Reverse the opening credit, dated ${d("2026-05-20")} (today)`, "POST", `/opening-customer-credits/${credit.id}/reverse`, { reversedOn: "2026-05-20", ...C });
    await customerStatement(rec, w, "after reversing the credit", customerId);
    await ledgers(rec, w, "After reversing the opening credit", ["CUSTOMER_CREDITS", "OPENING_BALANCE_EQUITY", "CASH", sbi]);
  } finally {
    await w.close();
  }

  // Supplier side (the TST-OC2 world): opening supplier credit 2,000, receipt 2,000.
  const w2 = rec.world("2026-05-20");
  try {
    await w2.company();
    const supplierId = await w2.supplier("Paper Co");
    const credit = await w2.setup(`Enter "Paper Co" as owing us ${rs(200_000)} at the opening date ${d(OPEN)} (past-month confirm given)`, "POST", "/opening-supplier-credits",
      { businessId: w2.businessId, supplierId, asAt: OPEN, amountPaise: 200_000, ...C });
    w2.journalsSince(0, "Opening supplier credit");
    const receiptRes = await act(rec, w2, "Receive Rs 2,000 into Cash on 5 Apr", `Receive ${rs(200_000)} into Cash on ${d("2026-04-05")} (past-month confirm given)`, "POST", `/opening-supplier-credits/${credit.id}/receipts`,
      { amountPaise: 200_000, receivedOn: "2026-04-05", moneyAccount: "CASH", ...C });
    await supplierStatement(rec, w2, "after the receipt", supplierId);
    if (receiptRes.ok) {
      const rid = receiptRes.body.id;
      await act(rec, w2, "Cancel the Rs 2,000 receipt", "Cancel the Rs 2,000 receipt (today)", "POST", `/opening-supplier-credit-receipts/${rid}/cancel`, { reason: "Entered in error" });
      await supplierStatement(rec, w2, "after cancelling the receipt", supplierId);
      listTable(rec, "Receipts on the opening supplier credit after the cancel", await w2.read("List the receipts on the opening supplier credit", `/opening-supplier-credits/${credit.id}/receipts`));
      await act(rec, w2, "Cancel the same receipt a second time", "Try to cancel the same receipt again", "POST", `/opening-supplier-credit-receipts/${rid}/cancel`, {});
      await act(rec, w2, "Cancel a receipt that does not exist", "Try to cancel a receipt with an unknown id", "POST", "/opening-supplier-credit-receipts/no-such-receipt/cancel", {});
      const again = await act(rec, w2, "Record the Rs 2,000 receipt again (8 Apr)", `Record the receipt again: ${rs(200_000)} into Cash on ${d("2026-04-08")} (past-month confirm given)`, "POST", `/opening-supplier-credits/${credit.id}/receipts`,
        { amountPaise: 200_000, receivedOn: "2026-04-08", moneyAccount: "CASH", ...C });
      listTable(rec, "Receipts on the opening supplier credit after recording it again", await w2.read("List the receipts on the opening supplier credit", `/opening-supplier-credits/${credit.id}/receipts`));
      if (again.ok) await act(rec, w2, "Cancel the second receipt", "Cancel the second receipt too, so the credit can be reversed", "POST", `/opening-supplier-credit-receipts/${again.body.id}/cancel`, {});
    }
    await act(rec, w2, "Reverse the opening supplier credit", `Reverse the opening supplier credit, dated ${d("2026-05-20")} (today)`, "POST", `/opening-supplier-credits/${credit.id}/reverse`, { reversedOn: "2026-05-20", ...C });
    await supplierStatement(rec, w2, "after reversing the credit", supplierId);
    await ledgers(rec, w2, "After reversing the opening supplier credit", ["SUPPLIER_CREDITS", "OPENING_BALANCE_EQUITY", "CASH"]);
  } finally {
    await w2.close();
  }
});

card("TST-A2-6", async (rec) => {
  const DEC: [string, string, string] = ["December 2025", "2025-12-01", "2025-12-31"];
  const JAN: [string, string, string] = ["January 2026", "2026-01-01", "2026-01-31"];
  const FEB: [string, string, string] = ["February 2026", "2026-02-01", "2026-02-28"];

  // Run 1: customer refund in December, cancelled in January.
  const w1 = rec.world("2026-03-01");
  try {
    const { sbi, noteId } = await ramesh(rec, w1);
    await refundNote(rec, w1, noteId, sbi, 30_000, "2025-12-12", "Run 1: refund Rs 300 on 12 Dec");
    await plTable(rec, w1, "Run 1 before the cancel", [DEC, JAN], ["CASH"], "sales");
    const refunds = await w1.read("List the refunds on the credit note", `/credit-notes/${noteId}/refunds`);
    w1.moveToday("2026-01-05");
    await act(rec, w1, "Run 1: cancel the refund on 5 Jan", "Cancel the refund (today is now 5 Jan 2026)", "POST", `/credit-note-refunds/${refunds[0].id}/cancel`, { reason: "Paid in error" });
    await plTable(rec, w1, "Run 1 after the cancel", [DEC, JAN], ["CASH"], "sales");
  } finally {
    await w1.close();
  }

  // Run 2: refund and cancel on the same day.
  const w2 = rec.world("2025-12-12");
  try {
    const { sbi, noteId } = await ramesh(rec, w2);
    const rid = await refundNote(rec, w2, noteId, sbi, 30_000, "2025-12-12", "Run 2: refund Rs 300 on 12 Dec");
    if (rid !== undefined) await act(rec, w2, "Run 2: cancel the same day", "Cancel the refund the same day (12 Dec 2025)", "POST", `/credit-note-refunds/${rid}/cancel`, { reason: "Wrong account" });
    await plTable(rec, w2, "Run 2 refund and cancel on the same day", [DEC], ["CASH"], "sales");
  } finally {
    await w2.close();
  }

  // Run 3: a credit use undone in January, the second invoice paid in February.
  const w3 = rec.world("2026-03-01");
  try {
    const { customerId, noteId } = await ramesh(rec, w3);
    const inv2 = await invoice(rec, w3, customerId, "INV-002", 100_000, "2025-12-15");
    const use = await act(rec, w3, "Run 3: use Rs 300 of CN-001 on INV-002 (20 Dec)", `Use ${rs(30_000)} of CN-001 on INV-002, dated ${d("2025-12-20")} (past-month confirm given)`, "POST", `/credit-notes/${noteId}/applications`,
      { invoiceId: inv2, amountPaise: 30_000, appliedOn: "2025-12-20", ...C });
    await plTable(rec, w3, "Run 3 after the use", [DEC, JAN], ["CASH"], "sales");
    w3.moveToday("2026-01-05");
    if (use.ok) await act(rec, w3, "Run 3: undo the use on 5 Jan", `Undo the use, dated ${d("2026-01-05")}`, "POST", `/credit-note-applications/${use.body.id}/undo`, { reversedOn: "2026-01-05", ...C });
    w3.moveToday("2026-02-10");
    await receipt(rec, w3, inv2, 100_000, "2026-02-10");
    await plTable(rec, w3, "Run 3 after the undo and INV-002 paid on 10 Feb", [DEC, JAN, FEB], ["CASH"], "sales");
  } finally {
    await w3.close();
  }

  // Run 4: supplier refund received in December, cancelled in January.
  const w4 = rec.world("2026-03-01");
  try {
    const { sbi, billId } = await paperCo(rec, w4, { paid: true });
    const retId = await purchaseReturn(rec, w4, billId, 50_000, "2025-12-10");
    const rid = await supplierRefund(rec, w4, retId, sbi, 50_000, "2025-12-12", "Run 4: supplier refund Rs 500 on 12 Dec");
    await plTable(rec, w4, "Run 4 before the cancel", [DEC, JAN], ["CASH"], "expense");
    w4.moveToday("2026-01-05");
    if (rid !== undefined) await act(rec, w4, "Run 4: cancel the supplier refund on 5 Jan", "Cancel the supplier refund (today is now 5 Jan 2026)", "POST", `/supplier-refunds/${rid}/cancel`, { reason: "Not received" });
    await plTable(rec, w4, "Run 4 after the cancel", [DEC, JAN], ["CASH"], "expense");
  } finally {
    await w4.close();
  }
  rec.note("Run 1 = customer refund cancelled next month; Run 2 = refund and cancel on the same day; Run 3 = a credit use undone (then the invoice paid in February); Run 4 = a supplier refund cancelled next month. Only the cash basis is shown, as the card is about it.");
});

card("TST-A2-7", async (rec) => {
  const w = rec.world(TODAY);
  try {
    await w.company();
    const customerId = await w.customer("Ramesh");
    const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, TODAY, { account: "CASH" });
    await ledgers(rec, w, "After the cash sale", ["CASH", "SALES", "CUSTOMER_CREDITS"]);
    const m = w.entryCount();
    const res = await w.step(`Use "Return and refund now": return Rs 300 and give Rs 300 back in cash, dated ${d(TODAY)}`, "POST", "/credit-notes/return-and-refund", {
      invoiceId, reason: "Customer returned a book", noteDate: TODAY, paymentAccount: "CASH",
      lines: [{ description: "Books", quantity: 1, unitPricePaise: 30_000 }],
    });
    rec.got("Return and refund now", said(res));
    w.journalsSince(m, "Return and refund now");
    if (res.ok) {
      rec.got("Credit note balance after the counter action", paiseFields(res.body.balance));
      rec.got("Entry ids returned (note entry; refund entry)", `${res.body.noteEntry?.id ?? "-"}; ${res.body.refundEntry?.id ?? "-"}`);
    }
    await ledgers(rec, w, "After Return and refund now", ["CASH", "SALES", "CUSTOMER_CREDITS", "RECEIVABLES"], "customer");
    await customerStatement(rec, w, "after Return and refund now", customerId);
    const entries = w.entries();
    rec.table("Every journal entry posted in these books", ["Date", "Description"], entries.map((e) => [d(e.entry_date), e.description ?? ""]));
  } finally {
    await w.close();
  }
});

card("TST-A2-8", async (rec) => {
  // Run 1: a cash sale, a note of 300 with no refund, refunded next month, then the cancel order.
  const w = rec.world(TODAY);
  try {
    await w.company();
    const customerId = await w.customer("Ramesh");
    const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
    await ledgers(rec, w, "Run 1 after the cash sale", ["CASH", "SALES", "CUSTOMER_CREDITS"]);
    const noteId = await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
    await ledgers(rec, w, "Run 1 after the note (no refund yet)", ["CASH", "SALES", "CUSTOMER_CREDITS"], "customer");
    rec.got("Run 1: credit note balance (no refund yet)", paiseFields(await w.read("Open the credit note's balance", `/credit-notes/${noteId}/balance`)));
    await customerStatement(rec, w, "(run 1) after the note, no refund", customerId);
    const refundId = await refundNote(rec, w, noteId, "CASH", 30_000, TODAY, "Run 1: refund Rs 300 in cash next month (5 Jan)", "Cash");
    await ledgers(rec, w, "Run 1 after the refund", ["CASH", "SALES", "CUSTOMER_CREDITS"], "customer");
    await customerStatement(rec, w, "(run 1) after the refund", customerId);
    await act(rec, w, "Cancel the cash-sale invoice while the note is live", "Try to cancel the cash-sale invoice while its credit note is live", "POST", `/invoices/${invoiceId}/cancel`, {});
    await act(rec, w, "Cancel the note while its refund is live", "Try to cancel the credit note while its refund is live", "POST", `/credit-notes/${noteId}/cancel`, {});
    if (refundId !== undefined) await act(rec, w, "Cancel the refund first", "Cancel the refund first", "POST", `/credit-note-refunds/${refundId}/cancel`, { reason: "Refund first, then the note" });
    await act(rec, w, "Then cancel the note", "Then cancel the credit note", "POST", `/credit-notes/${noteId}/cancel`, {});
    await ledgers(rec, w, "Run 1 after both are cancelled", ["CASH", "SALES", "CUSTOMER_CREDITS"], "customer");
    await customerStatement(rec, w, "(run 1) after both are cancelled", customerId);
  } finally {
    await w.close();
  }

  // Run 2: a sale paid into HDFC, bank checked before and after the refund.
  const w2 = rec.world(TODAY);
  try {
    await w2.company();
    const customerId = await w2.customer("Ramesh");
    const hdfc = await w2.bank("HDFC");
    const invoiceId = await invoice(rec, w2, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH", moneyAccount: hdfc });
    await ledgers(rec, w2, "Run 2 after the sale paid into HDFC", [hdfc, "CASH", "CUSTOMER_CREDITS"]);
    const noteId = await creditNote(rec, w2, invoiceId, "CN-001", 30_000, "2025-12-10");
    await ledgers(rec, w2, "Run 2 after the note, before the refund", [hdfc, "CASH", "CUSTOMER_CREDITS"]);
    await refundNote(rec, w2, noteId, hdfc, 30_000, TODAY, "Run 2: refund Rs 300 from HDFC (5 Jan)", "HDFC");
    await ledgers(rec, w2, "Run 2 after the refund from HDFC", [hdfc, "CASH", "CUSTOMER_CREDITS"]);
  } finally {
    await w2.close();
  }
});

card("TST-A2-9", async (rec) => {
  const DEC: [string, string, string] = ["December 2025", "2025-12-01", "2025-12-31"];
  const JAN: [string, string, string] = ["January 2026", "2026-01-01", "2026-01-31"];
  const FEB: [string, string, string] = ["February 2026", "2026-02-01", "2026-02-28"];
  /** A cash sale of Rs 1,000 on 1 Dec and the SBI bank account, in a fresh world. */
  const base = async () => {
    const w = rec.world("2026-03-01");
    await w.company();
    const customerId = await w.customer("Ramesh");
    const sbi = await w.bank("SBI");
    return { w, customerId, sbi };
  };

  // Case 1: same-day counter return.
  {
    const { w, customerId } = await base();
    try {
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
      await act(rec, w, "Case 1: Return and refund now on 10 Dec", `Return and refund now: ${rs(30_000)} given back in cash, dated ${d("2025-12-10")} (past-month confirm given)`, "POST", "/credit-notes/return-and-refund",
        { invoiceId, reason: "Customer returned a book", noteDate: "2025-12-10", paymentAccount: "CASH", lines: [{ description: "Books", quantity: 1, unitPricePaise: 30_000 }], ...C });
      await plTable(rec, w, "Case 1 same-day counter return", [DEC, JAN]);
    } finally { await w.close(); }
  }
  // Case 2: refund next month.
  {
    const { w, customerId, sbi } = await base();
    try {
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
      const noteId = await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
      await refundNote(rec, w, noteId, sbi, 30_000, "2026-01-05", "Case 2: refund Rs 300 on 5 Jan");
      await plTable(rec, w, "Case 2 refund next month", [DEC, JAN]);
    } finally { await w.close(); }
  }
  // Case 3: note not yet refunded.
  {
    const { w, customerId } = await base();
    try {
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
      await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
      await plTable(rec, w, "Case 3 note not yet refunded", [DEC, JAN, ["December 2025 to February 2026", "2025-12-01", "2026-02-28"]]);
    } finally { await w.close(); }
  }
  // Case 4: refund cancelled.
  {
    const { w, customerId, sbi } = await base();
    try {
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
      const noteId = await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
      const rid = await refundNote(rec, w, noteId, sbi, 30_000, "2025-12-12", "Case 4: refund Rs 300 on 12 Dec");
      w.moveToday("2026-01-05");
      if (rid !== undefined) await act(rec, w, "Case 4: cancel the refund on 5 Jan", "Cancel the refund (today is now 5 Jan 2026)", "POST", `/credit-note-refunds/${rid}/cancel`, { reason: "Paid in error" });
      await plTable(rec, w, "Case 4 refund cancelled", [DEC, JAN]);
    } finally { await w.close(); }
  }
  // Case 5: credit used on a credit invoice.
  {
    const { w, customerId } = await base();
    try {
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
      const noteId = await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
      const inv2 = await invoice(rec, w, customerId, "INV-002", 100_000, "2025-12-15");
      await act(rec, w, "Case 5: use Rs 300 of CN-001 on INV-002 (20 Dec)", `Use ${rs(30_000)} of CN-001 on the credit invoice INV-002, dated ${d("2025-12-20")} (past-month confirm given)`, "POST", `/credit-notes/${noteId}/applications`,
        { invoiceId: inv2, amountPaise: 30_000, appliedOn: "2025-12-20", ...C });
      await plTable(rec, w, "Case 5 credit used on a credit invoice", [["1 Dec to 19 Dec 2025", "2025-12-01", "2025-12-19"], ["20 Dec 2025 only", "2025-12-20", "2025-12-20"], DEC]);
    } finally { await w.close(); }
  }
  // Case 6: never refunded, note cancelled.
  {
    const { w, customerId } = await base();
    try {
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
      const noteId = await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
      w.moveToday("2026-01-05");
      await act(rec, w, "Case 6: cancel the note on 5 Jan", "Cancel the credit note (today is now 5 Jan 2026); it was never refunded", "POST", `/credit-notes/${noteId}/cancel`, {});
      await plTable(rec, w, "Case 6 never refunded, note cancelled", [DEC, JAN]);
    } finally { await w.close(); }
  }
  // Case 7: refund and note both cancelled later.
  {
    const { w, customerId, sbi } = await base();
    try {
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 100_000, "2025-12-01", { account: "CASH" });
      const noteId = await creditNote(rec, w, invoiceId, "CN-001", 30_000, "2025-12-10");
      const rid = await refundNote(rec, w, noteId, sbi, 30_000, "2026-01-05", "Case 7: refund Rs 300 on 5 Jan");
      w.moveToday("2026-02-10");
      if (rid !== undefined) await act(rec, w, "Case 7: cancel the refund on 10 Feb", "Cancel the refund (today is now 10 Feb 2026)", "POST", `/credit-note-refunds/${rid}/cancel`, { reason: "Paid in error" });
      await act(rec, w, "Case 7: cancel the note on 10 Feb", "Cancel the credit note (10 Feb 2026)", "POST", `/credit-notes/${noteId}/cancel`, {});
      await plTable(rec, w, "Case 7 refund and note both cancelled later", [DEC, JAN, FEB]);
    } finally { await w.close(); }
  }
  // Case 8: a stock item, cost of goods moves back on the refund date.
  {
    const { w, customerId, sbi } = await base();
    try {
      const supplierId = await w.supplier("Paper Co");
      const itemId = await w.item("Stocked novel", { trackStock: true });
      await bill(rec, w, supplierId, 50_000, "2025-11-01", { account: "CASH", itemId, quantity: 5 });
      const invoiceId = await invoice(rec, w, customerId, "INV-001", 200_000, "2025-12-01", { account: "CASH", itemId, quantity: 2 });
      const noteId = await creditNote(rec, w, invoiceId, "CN-001", 100_000, "2025-12-10", itemId);
      await refundNote(rec, w, noteId, sbi, 100_000, "2026-01-05", "Case 8: refund Rs 1,000 on 5 Jan");
      await plTable(rec, w, "Case 8 stock item (2 sold at Rs 1,000, 1 returned; bought at Rs 100 each)", [DEC, JAN]);
    } finally { await w.close(); }
  }
  rec.note("Cases 1 to 8 follow the card's eight situations in order, each in its own fresh books: 1 same-day counter return; 2 refund next month; 3 note not refunded; 4 refund cancelled; 5 credit used on a credit invoice; 6 never refunded and note cancelled; 7 refund and note both cancelled later; 8 stock item. Every sale is Rs 1,000 paid at once on 1 Dec 2025 with a note of Rs 300 (case 8: two books at Rs 1,000 each, one returned).");
});

card("TST-A2-10", async (rec) => {
  const DEC: [string, string, string] = ["December 2025", "2025-12-01", "2025-12-31"];
  const JAN: [string, string, string] = ["January 2026", "2026-01-01", "2026-01-31"];
  const FEB: [string, string, string] = ["February 2026", "2026-02-01", "2026-02-28"];

  // Run 1: the card's own steps: bill paid at once, return, then the refund.
  const w = rec.world(TODAY);
  try {
    const { supplierId, sbi, billId } = await paperCo(rec, w, { paid: false, billAccount: "CASH" });
    await supplierStatement(rec, w, "after the paid-at-once bill", supplierId);
    const retId = await purchaseReturn(rec, w, billId, 50_000, "2025-12-10");
    await supplierStatement(rec, w, "after the return, before any refund", supplierId);
    await ledgers(rec, w, "After the return", ["CASH", "PAYABLES", "SUPPLIER_CREDITS"], "supplier");
    rec.got("Return balance before the refund", paiseFields(await w.read("Open the purchase return's balance", `/purchase-returns/${retId}/balance`)));
    await supplierRefund(rec, w, retId, sbi, 50_000, "2025-12-12", "Record the refund of Rs 500 (12 Dec)");
    await supplierStatement(rec, w, "after the refund", supplierId);
    await ledgers(rec, w, "After the refund", ["CASH", sbi, "PAYABLES", "SUPPLIER_CREDITS"], "supplier");
  } finally {
    await w.close();
  }

  // Cash-basis runs, each in fresh books: today is 1 Mar 2026 until a cancel needs a later-month date.
  const fresh = async () => {
    const wx = rec.world("2026-03-01");
    const ctx = await paperCo(rec, wx, { paid: false, billAccount: "CASH" });
    const retId = await purchaseReturn(rec, wx, ctx.billId, 50_000, "2025-12-10");
    return { wx, retId, sbi: ctx.sbi };
  };
  {
    const { wx, retId, sbi } = await fresh();
    try {
      await supplierRefund(rec, wx, retId, sbi, 50_000, "2026-01-05", "Cash run A: supplier refund Rs 500 on 5 Jan");
      await plTable(rec, wx, "Cash run A refund next month", [DEC, JAN]);
    } finally { await wx.close(); }
  }
  {
    const { wx, retId } = await fresh();
    try {
      wx.moveToday("2026-01-05");
      await act(rec, wx, "Cash run B: cancel the return on 5 Jan", "Cancel the purchase return (5 Jan 2026); it was never refunded", "POST", `/purchase-returns/${retId}/cancel`, {});
      await plTable(rec, wx, "Cash run B return cancelled, never refunded", [DEC, JAN]);
    } finally { await wx.close(); }
  }
  {
    const { wx, retId, sbi } = await fresh();
    try {
      const rid = await supplierRefund(rec, wx, retId, sbi, 50_000, "2026-01-05", "Cash run C: supplier refund Rs 500 on 5 Jan");
      wx.moveToday("2026-02-10");
      if (rid !== undefined) await act(rec, wx, "Cash run C: cancel the refund on 10 Feb", "Cancel the supplier refund (10 Feb 2026)", "POST", `/supplier-refunds/${rid}/cancel`, { reason: "Not received" });
      await act(rec, wx, "Cash run C: cancel the return on 10 Feb", "Cancel the purchase return (10 Feb 2026)", "POST", `/purchase-returns/${retId}/cancel`, {});
      await plTable(rec, wx, "Cash run C refund and return both cancelled later", [DEC, JAN, FEB]);
    } finally { await wx.close(); }
  }

  // Return and refund now on the supplier side: accepted on a paid-at-once bill, refused on a credit bill, nothing saved with no account.
  const w4 = rec.world(TODAY);
  try {
    const { supplierId, billId } = await paperCo(rec, w4, { paid: false, billAccount: "CASH" });
    const lines = [{ description: "Paper", quantity: 1, unitPricePaise: 50_000 }];
    await act(rec, w4, "Return and refund now with NO account picked", `Try "Return and refund now" for ${rs(50_000)} with no account picked, dated ${d("2025-12-10")}`, "POST", "/purchase-returns/return-and-refund",
      { billId, reason: "Faulty goods", returnDate: "2025-12-10", lines, ...C });
    rec.got("Purchase returns saved after the refused attempt", String(((await w4.read("List the purchase returns", `/purchase-returns?billId=${billId}`)) as any[]).length));
    await act(rec, w4, "Return and refund now on the paid-at-once bill", `Return and refund now: ${rs(50_000)} back in cash, dated ${d("2025-12-10")}${confirmText(w4, "2025-12-10")}`, "POST", "/purchase-returns/return-and-refund",
      { billId, reason: "Faulty goods", returnDate: "2025-12-10", paymentAccount: "CASH", lines, ...C });
    await supplierStatement(rec, w4, "after Return and refund now", supplierId);
    await ledgers(rec, w4, "After Return and refund now", ["CASH", "PAYABLES", "SUPPLIER_CREDITS"], "supplier");
  } finally {
    await w4.close();
  }
  const w5 = rec.world(TODAY);
  try {
    const { billId } = await paperCo(rec, w5, { paid: false, billAccount: "PAYABLES" });
    await act(rec, w5, "Return and refund now on a bill that was on credit", `Try "Return and refund now" for ${rs(50_000)} on a bill that was left on credit`, "POST", "/purchase-returns/return-and-refund",
      { billId, reason: "Faulty goods", returnDate: "2025-12-10", paymentAccount: "CASH", lines: [{ description: "Paper", quantity: 1, unitPricePaise: 50_000 }], ...C });
    rec.got("Purchase returns saved after the refused attempt", String(((await w5.read("List the purchase returns", `/purchase-returns?billId=${billId}`)) as any[]).length));
  } finally {
    await w5.close();
  }
  rec.note("Run 1 follows the card (bill paid at once, return, refund recorded separately). The cash-basis runs A, B and C each use fresh books with the same bill of Rs 2,000 (1 Dec 2025) and return of Rs 500 (10 Dec 2025). The last two runs try \"Return and refund now\" on a paid-at-once bill and on a credit bill.");
});

// ---------------------------------------------------------------------------------------------
// TST-A2-11: the October 2025 world, replayed through the HTTP routes (events 1-23), then Sunrise's statement.
// ---------------------------------------------------------------------------------------------
const RS = (rupees: number): number => rupees * 100;
const STATEMENT_CSV = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "03/10/25,CASH DEPOSIT-FAIR,,03/10/25,,\"12,000.00\",\"62,000.00\"",
  "08/10/25,NEFT CR-RAMAN BOOKS,UTR123,08/10/25,,\"23,600.00\",\"85,600.00\"",
  "20/10/25,UPI-PRINTING HOUSE,UPI-20OCT,20/10/25,\"1,180.00\",,\"84,420.00\"",
  "31/10/25,CHGS INCL GST,,31/10/25,354.00,,\"84,066.00\"",
].join("\r\n");

card("TST-A2-11", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    await w.company("Demo Books");
    const fy = await w.setup("Create the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
    void fy;
    const raman = await w.customer("Raman Books");
    const sunrise = await w.customer("Sunrise School");
    const om = await w.supplier("Om Publishers");
    const printHub = await w.supplier("Print Hub");
    const novel = await w.item("Novel A", { trackStock: true });
    const notebook = await w.item("Notebook", { trackStock: true });
    await w.setup("Create ledger account Printing", "POST", "/accounts", { companyId: w.companyId, code: "PRINTING", name: "Printing", type: "EXPENSE" });
    await w.setup("Create ledger account Bank Charges", "POST", "/accounts", { companyId: w.companyId, code: "BANK_CHARGES", name: "Bank Charges", type: "EXPENSE" });
    const hdfc = await w.bank("HDFC Current");
    const project = await w.setup("Create the Pune Book Fair (host: Sunrise School)", "POST", "/projects", { companyId: w.companyId, customerId: sunrise, name: "Pune Book Fair", startsAt: "2025-10-20", endsAt: "2025-10-22" });

    const ev = async (label: string, fn: () => Promise<void>): Promise<void> => {
      const m = w.entryCount();
      await fn();
      w.journalsSince(m, label);
    };
    let openingRaman = "", openingOm = "", pb001 = "", pr001 = "", inv004Payment = "";
    await ev("Event 1: opening bank and cash", async () => {
      await w.setup("Event 1 (1 Oct): opening balances, HDFC Rs 50,000 and Cash Rs 20,000", "POST", "/opening-balances", {
        businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }],
      });
    });
    await ev("Event 2: Raman Books owes", async () => {
      openingRaman = (await w.setup("Event 2 (1 Oct): Raman Books owes Rs 5,900 from before", "POST", "/opening-customer-balances", { businessId: w.businessId, customerId: raman, asAt: "2025-10-01", amountPaise: RS(5_900), incomePaise: 0 })).id;
    });
    await ev("Event 3: we owe Om Publishers", async () => {
      openingOm = (await w.setup("Event 3 (1 Oct): we owe Om Publishers Rs 3,000 from before", "POST", "/opening-supplier-balances", { businessId: w.businessId, supplierId: om, asAt: "2025-10-01", amountPaise: RS(3_000) })).id;
    });
    await ev("Event 4: opening stock", async () => {
      await w.setup("Event 4 (1 Oct): opening stock, 150 Novel A at Rs 100", "POST", "/inventory/movements", { itemId: novel, movementType: "OPENING", quantity: 150, unitCostPaise: RS(100), businessId: w.businessId, occurredOn: "2025-10-01" });
    });
    await ev("Event 5: INV-001", async () => {
      const inv1 = await w.setup("Event 5 (2 Oct): draft INV-001 to Raman Books on credit, 118 Novel A at Rs 200", "POST", "/invoices", {
        id: "inv-001", businessId: w.businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0,
        lines: [{ itemId: novel, description: "Novel A", quantity: 118, unitPricePaise: RS(200) }],
      });
      await w.setup("Finalise INV-001", "POST", `/invoices/${inv1.id}/finalize`, {});
    });
    await ev("Event 6: project cash banked", async () => {
      await w.setup("Event 6 (3 Oct): Internal Transfer Cash to HDFC, Rs 12,000", "POST", "/internal-transfers", { businessId: w.businessId, date: "2025-10-03", fromAccount: "CASH", toAccount: hdfc, amountPaise: RS(12_000), memo: "Fair cash banked" });
    });
    await ev("Event 7: opening supplier balance paid", async () => {
      await w.setup("Event 7 (6 Oct): pay Om Publishers' opening Rs 3,000 in cash", "POST", `/opening-supplier-balances/${openingOm}/settlements`, { amountPaise: RS(3_000), paidOn: "2025-10-06", moneyAccount: "CASH" });
    });

    // The HDFC statement file (the bank-feed review queue the next events work from).
    const file = { fileName: "hdfc-oct.csv", contentBase64: Buffer.from(STATEMENT_CSV, "utf8").toString("base64") };
    const inspected = await w.setup("Bank statement: inspect the HDFC file", "POST", "/bank-statements/inspect", file);
    const run = { ...file, companyId: w.companyId, accountCode: hdfc, businessId: w.businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" };
    await w.setup("Bank statement: load the four lines", "POST", "/bank-statements/commit", run);
    await w.setup("Bank rule: lines containing \"chgs\" are bank charges", "POST", "/bank-rules", {
      companyId: w.companyId, name: "Bank charges", action: "ADD", targetAccount: "BANK_CHARGES", direction: "OUT", conditions: [{ field: "DESCRIPTION", operator: "CONTAINS", valueText: "chgs" }],
    });
    const queue1 = (await w.read("Open the bank review queue", `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}`)).lines as any[];
    const [deposit, neft] = queue1.map((q) => q.line.id) as [string, string];
    await ev("Event 6 (bank side): match the deposit to the transfer", async () => {
      const dm = await w.read("Look up what the 12,000 deposit can be matched to", `/bank-feed/lines/${deposit}/matches`);
      await w.setup("Match the 12,000 deposit to the Internal Transfer", "POST", `/bank-feed/lines/${deposit}/match`, { journalLineIds: [dm.postedLines[0].journalLineId] });
    });
    await ev("Event 8: Raman's NEFT matched to INV-001", async () => {
      await w.read("Look up what the 23,600 NEFT can be matched to", `/bank-feed/lines/${neft}/matches`);
      await w.setup("Event 8 (8 Oct): match the 23,600 NEFT to INV-001", "POST", `/bank-feed/lines/${neft}/match`, { documents: [{ kind: "INVOICE", id: "inv-001", amountPaise: RS(23_600) }], paymentMode: "NEFT", confirm: true });
    });
    await ev("Event 9: PB-001", async () => {
      pb001 = (await w.setup("Event 9 (10 Oct): draft PB-001 from Om Publishers on credit, 120 Novel A at Rs 150", "POST", "/purchase-bills", {
        businessId: w.businessId, supplierId: om, number: "PB-001", billDate: "2025-10-10", paymentAccount: "PAYABLES", lines: [{ itemId: novel, description: "Novel A", quantity: 120, unitPricePaise: RS(150) }],
      })).id;
      await w.setup("Finalise PB-001", "POST", `/purchase-bills/${pb001}/finalize`, {});
    });
    await ev("Event 10: PB-001 paid by cheque", async () => {
      await w.setup("Event 10 (15 Oct): pay PB-001 Rs 18,000 from HDFC by cheque CHQ 000451", "POST", "/supplier-payments", { billId: pb001, amountPaise: RS(18_000), paidOn: "2025-10-15", moneyAccount: hdfc, paymentMode: "CHEQUE", paymentReference: "CHQ 000451" });
    });
    await ev("Event 11: PB-002", async () => {
      const pb002 = (await w.setup("Event 11 (16 Oct): draft PB-002 from Print Hub paid in cash, 100 Notebooks at Rs 25 + 18% GST", "POST", "/purchase-bills", {
        businessId: w.businessId, supplierId: printHub, number: "PB-002", billDate: "2025-10-16", paymentAccount: "CASH", moneyAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800,
        lines: [{ itemId: notebook, description: "Notebook", quantity: 100, unitPricePaise: RS(25) }],
      })).id;
      await w.setup("Finalise PB-002", "POST", `/purchase-bills/${pb002}/finalize`, {});
    });
    await ev("Event 12: PR-001", async () => {
      pr001 = (await w.setup("Event 12 (18 Oct): draft PR-001, 10 Novel A returned to Om at Rs 150", "POST", "/purchase-returns", {
        billId: pb001, reason: "Damaged copies", returnDate: "2025-10-18", lines: [{ itemId: novel, description: "Novel A", quantity: 10, unitPricePaise: RS(150) }],
      })).id;
      await w.setup("Finalise PR-001", "POST", `/purchase-returns/${pr001}/finalize`, {});
    });
    const queue2 = (await w.read("Open the bank review queue", `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}`)).lines as any[];
    await ev("Event 13: printing paid by UPI", async () => {
      await w.setup("Event 13 (20 Oct): add the UPI line Rs 1,180 as Printing Rs 1,000 + GST Rs 180", "POST", `/bank-feed/lines/${queue2[0].line.id}/add`, {
        splits: [{ accountCode: "PRINTING", amountPaise: RS(1_000) }, { accountCode: "INPUT_CGST", amountPaise: RS(90) }, { accountCode: "INPUT_SGST", amountPaise: RS(90) }],
        partyName: "Printing House", paymentMode: "UPI", confirm: true,
      });
    });
    await ev("Event 14: INV-002", async () => {
      await w.setup("Event 14 (21 Oct): draft INV-002, project walk-in paid in cash, 30 Novel A at Rs 200", "POST", "/invoices", {
        id: "inv-002", businessId: w.businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId: project.id,
        invoiceDate: "2025-10-21", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 30, unitPricePaise: RS(200) }],
      });
      await w.setup("Finalise INV-002", "POST", "/invoices/inv-002/finalize", {});
    });
    await ev("Event 15: INV-003", async () => {
      await w.setup("Event 15 (21 Oct): draft INV-003, project walk-in paid in cash, 50 Notebooks at Rs 40 + 18% GST", "POST", "/invoices", {
        id: "inv-003", businessId: w.businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId: project.id,
        invoiceDate: "2025-10-21", taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 50, unitPricePaise: RS(40) }],
      });
      await w.setup("Finalise INV-003", "POST", "/invoices/inv-003/finalize", {});
    });
    await ev("Event 16: stall rent", async () => {
      const exp = await w.setup("Event 16 (21 Oct): draft EXP-001 project stall rent paid in cash, Rs 2,000 + 18% GST", "POST", "/expenses", {
        businessId: w.businessId, number: "EXP-001", expenseDate: "2025-10-21", description: "Fair stall rent", amountPaise: RS(2_000), paymentAccount: "CASH", moneyAccount: "CASH",
        taxType: "CGST_SGST", taxRateBasisPoints: 1800, projectId: project.id,
      });
      await w.setup("Finalise EXP-001", "POST", `/expenses/${exp.id}/finalize`, {});
    });
    // Event 17 is the step this card is about: the counter return with its cash refund.
    const m17 = w.entryCount();
    const cn = await w.step("Event 17 (22 Oct): \"Return and refund now\" on INV-002, 5 Novel A at Rs 200, cash given back at once", "POST", "/credit-notes/return-and-refund", {
      invoiceId: "inv-002", reason: "Customer returned 5 books", noteDate: "2025-10-22", paymentAccount: "CASH", moneyAccount: "CASH",
      lines: [{ itemId: novel, description: "Novel A", quantity: 5, unitPricePaise: RS(200) }],
    });
    rec.got("Event 17: Return and refund now", said(cn));
    w.journalsSince(m17, "Event 17: Return and refund now");
    if (cn.ok) rec.got("Event 17: credit note balance", paiseFields(cn.body.balance));
    await ev("Event 18: INV-004", async () => {
      await w.setup("Event 18 (22 Oct): draft INV-004 to Sunrise School on credit at the project, 20 Novel A at Rs 250", "POST", "/invoices", {
        id: "inv-004", businessId: w.businessId, customerId: sunrise, paymentAccount: "RECEIVABLES", projectId: project.id,
        invoiceDate: "2025-10-22", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 20, unitPricePaise: RS(250) }],
      });
      await w.setup("Finalise INV-004", "POST", "/invoices/inv-004/finalize", {});
    });
    await ev("Event 19: Om Publishers refunds PR-001", async () => {
      await w.setup("Event 19 (24 Oct): Om Publishers refunds the PR-001 credit, Rs 1,500 in cash", "POST", `/purchase-returns/${pr001}/refunds`, { amountPaise: RS(1_500), refundedOn: "2025-10-24", moneyAccount: "CASH" });
    });
    await ev("Event 20: Sunrise pays INV-004 (in error)", async () => {
      inv004Payment = (await w.setup("Event 20 (25 Oct): Sunrise pays INV-004 Rs 5,000 in cash (recorded in error)", "POST", "/invoices/inv-004/payments", { amountPaise: RS(5_000), paidOn: "2025-10-25", moneyAccount: "CASH" })).id;
    });
    await ev("Event 21: Raman pays his opening balance", async () => {
      await w.setup("Event 21 (28 Oct): Raman pays his opening Rs 5,900 by cheque into HDFC", "POST", `/opening-customer-balances/${openingRaman}/receipts`, { amountPaise: RS(5_900), receivedOn: "2025-10-28", moneyAccount: hdfc, paymentMode: "CHEQUE" });
    });
    await ev("Event 22: the 25 Oct payment cancelled", async () => {
      await w.setup("Event 22 (31 Oct): cancel the 25 Oct payment recorded in error", "POST", `/payments/${inv004Payment}/cancel`, { reason: "Recorded in error" });
    });
    await ev("Event 23: bank charges", async () => {
      const q = (await w.read("Open the bank review queue", `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}`)).lines as any[];
      await w.setup("Event 23 (31 Oct): add the bank charges line Rs 354 as Bank Charges Rs 300 + GST Rs 54", "POST", `/bank-feed/lines/${q[0].line.id}/add`, {
        splits: [{ accountCode: "BANK_CHARGES", amountPaise: RS(300) }, { accountCode: "INPUT_CGST", amountPaise: RS(27) }, { accountCode: "INPUT_SGST", amountPaise: RS(27) }],
        partyName: "HDFC Bank", confirm: true,
      });
    });

    // What the card asks to read.
    const sunriseStatement = await w.read("Open Sunrise School's customer statement", `/reports/customer-statement?customerId=${sunrise}&businessId=${w.businessId}`);
    rec.table("Sunrise School's customer statement", STATEMENT_COLS, statementRows(sunriseStatement));
    rec.got("Sunrise School's statement closing balance", rs(sunriseStatement.closingBalancePaise));
    const ramanStatement = await w.read("Open Raman Books' customer statement", `/reports/customer-statement?customerId=${raman}&businessId=${w.businessId}`);
    rec.table("Raman Books' customer statement", STATEMENT_COLS, statementRows(ramanStatement));
    rec.got("Raman Books' statement closing balance", rs(ramanStatement.closingBalancePaise));

    // The end figures the card says did not move: ledger balances, both profit and loss views, cash flow.
    const tb = (await w.read("Open the trial balance on 31 Oct 2025", `/reports/trial-balance?businessId=${w.businessId}&asAtDate=2025-10-31`)) as any[];
    rec.table("Trial balance, 31 Oct 2025 (accounts with a balance)", ["Account", "Debit", "Credit"],
      tb.filter((r) => r.debitPaise !== r.creditPaise).map((r) => [r.account, r.debitPaise > r.creditPaise ? rs(r.debitPaise - r.creditPaise) : "", r.creditPaise > r.debitPaise ? rs(r.creditPaise - r.debitPaise) : ""]));
    const cashRow = tb.find((r) => r.account === "CASH");
    rec.got("Cash ledger on 31 Oct 2025", cashRow === undefined ? "nil" : rs(cashRow.debitPaise - cashRow.creditPaise));
    const hdfcRow = tb.find((r) => r.account === hdfc);
    rec.got("HDFC ledger on 31 Oct 2025", hdfcRow === undefined ? "nil" : rs(hdfcRow.debitPaise - hdfcRow.creditPaise));
    await plTable(rec, w, "October 2025", [["1 Oct to 31 Oct 2025", "2025-10-01", "2025-10-31"]]);
    for (const basis of ["ACCRUAL", "CASH"] as const) {
      const p = await w.read(`Open the ${basis === "CASH" ? "cash" : "accrual"}-basis profit and loss for October 2025`, `/reports/profit-and-loss?businessId=${w.businessId}&fromDate=2025-10-01&toDate=2025-10-31&basis=${basis}`);
      const label = basis === "CASH" ? "Cash basis" : "Accrual basis";
      rec.got(`October 2025, ${label}: total income`, rs(p.totalIncomePaise));
      rec.got(`October 2025, ${label}: total expenses`, rs(p.totalExpensesPaise));
      rec.got(`October 2025, ${label}: net profit`, rs(p.netProfitPaise));
    }
    const cf = await w.read("Open the cash flow statement for October 2025", `/reports/cash-flow?businessId=${w.businessId}&fromDate=2025-10-01&toDate=2025-10-31`);
    const cfRows: string[][] = [];
    for (const sec of ["operating", "investing", "financing"] as const) {
      for (const l of cf.sections[sec] as any[]) cfRows.push([sec, l.label, rs(l.inflowPaise), rs(l.outflowPaise), rs(l.netPaise)]);
      const t = cf.totals[sec];
      cfRows.push([sec, "Total", rs(t.inflowPaise), rs(t.outflowPaise), rs(t.netPaise)]);
    }
    rec.table("Cash flow statement, October 2025", ["Section", "Line", "Money in", "Money out", "Net"], cfRows);
    rec.got("Cash flow: opening cash", rs(cf.openingCashPaise));
    rec.got("Cash flow: net change", rs(cf.netChangePaise));
    rec.got("Cash flow: closing cash", rs(cf.closingCashPaise));
    rec.note("The October world was replayed through the same HTTP routes as the approved end-to-end run (events 1 to 23, including the HDFC bank-statement import, the bank-feed matches and adds, and the cancelled payment). The bank reconciliation and the file/backup/lock steps of that run were left out because they post nothing to the books. Event 17 uses the new \"Return and refund now\" action.");
  } finally {
    await w.close();
  }
});
