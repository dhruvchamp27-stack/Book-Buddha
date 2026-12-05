/**
 * Area "open" — Opening balances (12 cards). RECORD ONLY (S30-1): no expected figures live here.
 * Each card follows the workbook card's own steps, through the HTTP routes.
 */
import { area, d, rs, type CallResult, type Recorder, type World } from "./harness.js";

const OPEN = "2026-03-31";
const C = { confirmBackdatedMonth: true } as const;
const { card } = area("open");

/** Statement rows as a table Dhruv can read: date, what, amount, running balance. */
function statementRows(statement: any): string[][] {
  return (statement.rows ?? []).map((r: any) => [d(r.date), String(r.type ?? r.kind ?? ""), String(r.reference ?? r.number ?? r.description ?? ""), rs(r.amountPaise), rs(r.balancePaise)]);
}
const STATEMENT_COLS = ["Date", "Row type", "Reference", "Amount", "Running balance"];

card("TST-OC1", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const sbi = await w.bank("SBI");

    const credit = await w.setup(`Enter "Host School" in credit by ${rs(500_000)} at the opening date ${d(OPEN)} (past-month confirm given)`, "POST", "/opening-customer-credits",
      { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: 500_000, ...C });
    w.journalsSince(0, "Opening credit");

    const s1 = await w.read("Open Host School's statement", `/reports/customer-statement?customerId=${customerId}`);
    rec.table("Statement after the opening credit", STATEMENT_COLS, statementRows(s1));
    const recv = await w.read("Open the receivables list", `/reports/receivables?businessId=${w.businessId}`);
    const onList = JSON.stringify(recv).includes(customerId) || JSON.stringify(recv).includes("Host School");
    rec.got("Is Host School on the receivables list?", onList ? "Yes" : "No");

    const before = w.entryCount();
    const noAcct = await w.step(`Refund ${rs(300_000)} on ${d("2026-04-10")} with NO money account picked`, "POST", `/opening-customer-credits/${credit.id}/refunds`,
      { amountPaise: 300_000, refundedOn: "2026-04-10", ...C });
    rec.got("Refund with no account", noAcct.ok ? "ACCEPTED" : `Refused (${noAcct.status})`);
    rec.got("Journal entries posted by the refused refund", w.entryCount() - before);

    const m1 = w.entryCount();
    const refund = await w.step(`Refund ${rs(300_000)} on ${d("2026-04-10")} from SBI`, "POST", `/opening-customer-credits/${credit.id}/refunds`,
      { amountPaise: 300_000, refundedOn: "2026-04-10", moneyAccount: sbi, ...C });
    w.journalsSince(m1, "Refund from SBI");
    const s2 = await w.read("Open Host School's statement again", `/reports/customer-statement?customerId=${customerId}`);
    rec.table("Statement after the Rs 3,000 refund", STATEMENT_COLS, statementRows(s2));
    rec.got("Statement closing balance", rs(s2.closingBalancePaise ?? s2.rows?.at(-1)?.balancePaise));

    const m2 = w.entryCount();
    await w.step(`Refund the remaining ${rs(200_000)} on ${d("2026-04-15")} from SBI`, "POST", `/opening-customer-credits/${credit.id}/refunds`,
      { amountPaise: 200_000, refundedOn: "2026-04-15", moneyAccount: sbi, ...C });
    w.journalsSince(m2, "Second refund from SBI");
    const s3 = await w.read("Open Host School's statement after the full refund", `/reports/customer-statement?customerId=${customerId}`);
    rec.table("Statement after the full refund", STATEMENT_COLS, statementRows(s3));
    rec.got("Statement closing balance after the full refund", rs(s3.closingBalancePaise ?? s3.rows?.at(-1)?.balancePaise));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// Shared helpers for the cards below (record only; none of them knows an expected figure).
// ---------------------------------------------------------------------------------------------
const BO = { confirmBeforeOpening: true } as const;
const CASH = "CASH";

/** What the app said to a step, in one line: "ACCEPTED" or "Refused (400): <the app's own message>". */
const said = (r: CallResult): string => (r.ok ? "ACCEPTED" : `Refused (${r.status}): ${r.body?.message ?? r.body?.error ?? JSON.stringify(r.body)}`);

/** One step whose answer is recorded as a figure (accepted or refused) plus how many journal entries it posted. */
async function attempt(rec: Recorder, w: World, label: string, text: string, method: string, url: string, body?: unknown): Promise<CallResult> {
  const before = w.entryCount();
  const res = await w.step(text, method, url, body);
  rec.got(label, said(res));
  rec.got(`${label} - journal entries posted`, w.entryCount() - before);
  return res;
}

async function draftInvoice(w: World, customerId: string, amountPaise: number, date: string): Promise<string> {
  const inv = await w.setup(`Create a draft invoice of ${rs(amountPaise)} dated ${d(date)}`, "POST", "/invoices",
    { businessId: w.businessId, customerId, paymentAccount: "RECEIVABLES", invoiceDate: date, lines: [{ description: "Books", quantity: 1, unitPricePaise: amountPaise }] });
  return inv.id;
}
let billNo = 0;
async function draftBill(w: World, supplierId: string, amountPaise: number, date: string): Promise<string> {
  const bill = await w.setup(`Create a draft purchase bill of ${rs(amountPaise)} dated ${d(date)}`, "POST", "/purchase-bills",
    { businessId: w.businessId, supplierId, number: `PB-${++billNo}`, billDate: date, paymentAccount: "PAYABLES", lines: [{ description: "Paper", quantity: 1, unitPricePaise: amountPaise }] });
  return bill.id;
}
/** A finalise that must succeed (past-month confirm given where the date needs it). */
async function postInvoice(w: World, invoiceId: string, text: string, body: object = C): Promise<void> {
  const m = w.entryCount();
  await w.setup(text, "POST", `/invoices/${invoiceId}/finalize`, body);
  w.journalsSince(m, text);
}
async function postBill(w: World, billId: string, text: string, body: object = C): Promise<void> {
  const m = w.entryCount();
  await w.setup(text, "POST", `/purchase-bills/${billId}/finalize`, body);
  w.journalsSince(m, text);
}

async function owedOnInvoice(w: World, invoiceId: string): Promise<string> {
  const rows = await w.read("Open the receivables list", `/reports/receivables?businessId=${w.businessId}`);
  const row = (rows as any[]).find((r) => r.invoiceId === invoiceId);
  return row === undefined ? "Not on the list (owes nothing)" : rs(row.outstandingPaise);
}
async function owedOnBill(w: World, billId: string): Promise<string> {
  const rows = await w.read("Open the payables list", `/reports/payables?businessId=${w.businessId}`);
  const row = (rows as any[]).find((r) => r.documentId === billId);
  return row === undefined ? "Not on the list (owes nothing)" : rs(row.outstandingPaise);
}
/** Net debit of one ledger account from the trial balance: "Dr Rs x" / "Cr Rs x" / "nil". */
async function ledger(w: World, account: string): Promise<string> {
  const tb = await w.read("Open the trial balance", `/reports/trial-balance?businessId=${w.businessId}`);
  const row = (tb as any[]).find((r) => r.account === account);
  const net = row === undefined ? 0 : row.debitPaise - row.creditPaise;
  return net === 0 ? "nil" : net > 0 ? `Dr ${rs(net)}` : `Cr ${rs(-net)}`;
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
async function customerCreditLeft(rec: Recorder, w: World, label: string): Promise<void> {
  const list = await w.read("Open the opening customer credits list", `/opening-customer-credits?businessId=${w.businessId}`);
  const c = (list as any[])[0];
  rec.got(label, c === undefined ? "No credit on the list" : `Credit ${rs(c.amountPaise)}, refunded ${rs(c.refundedPaise)}, used on invoices ${rs(c.appliedPaise)}, left ${rs(c.outstandingPaise)}`);
}
async function supplierCreditLeft(rec: Recorder, w: World, label: string): Promise<void> {
  const list = await w.read("Open the opening supplier credits list", `/opening-supplier-credits?businessId=${w.businessId}`);
  const c = (list as any[])[0];
  rec.got(label, c === undefined ? "No credit on the list" : `Credit ${rs(c.amountPaise)}, received back ${rs(c.receivedPaise)}, used on bills ${rs(c.appliedPaise)}, left ${rs(c.outstandingPaise)}`);
}
function balanceDetailTable(rec: Recorder, title: string, detail: any): void {
  const rows: string[][] = [];
  for (const g of detail.groups ?? []) {
    for (const i of g.items) rows.push([g.customerName, String(i.kind), String(i.number), d(i.date), rs(i.totalPaise), rs(i.settledPaise), rs(i.outstandingPaise)]);
    rows.push([g.customerName, "Subtotal", "", "", "", "", rs(g.subtotalPaise)]);
  }
  rec.table(title, ["Customer", "Line", "Number", "Date", "Total", "Settled", "Outstanding"], rows);
  rec.got(`${title} - grand total`, rs(detail.totalPaise));
}

// ---------------------------------------------------------------------------------------------

card("TST-OC2", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const supplierId = await w.supplier("Paper Co");
    const credit = await w.setup(`Enter "Paper Co" as owing us ${rs(200_000)} at the opening date ${d(OPEN)} (past-month confirm given)`, "POST", "/opening-supplier-credits",
      { businessId: w.businessId, supplierId, asAt: OPEN, amountPaise: 200_000, ...C });
    w.journalsSince(0, "Opening supplier credit");
    await supplierStatement(rec, w, "after the opening entry", supplierId);
    await supplierCreditLeft(rec, w, "Outstanding on the opening entry");

    const url = `/opening-supplier-credits/${credit.id}/receipts`;
    await attempt(rec, w, "Receive with NO account picked", `Try to receive ${rs(200_000)} on ${d("2026-04-05")} with no account picked`, "POST", url, { amountPaise: 200_000, receivedOn: "2026-04-05", ...C });
    await attempt(rec, w, "Receive dated ON the opening date", `Try to receive ${rs(200_000)} into Cash dated ${d(OPEN)}`, "POST", url, { amountPaise: 200_000, receivedOn: OPEN, moneyAccount: CASH, ...C });
    await attempt(rec, w, "Receive dated BEFORE the opening date", `Try to receive ${rs(200_000)} into Cash dated ${d("2026-03-15")}`, "POST", url, { amountPaise: 200_000, receivedOn: "2026-03-15", moneyAccount: CASH, ...C });
    await attempt(rec, w, "Receive MORE than the outstanding amount", `Try to receive ${rs(250_000)} into Cash on ${d("2026-04-05")}`, "POST", url, { amountPaise: 250_000, receivedOn: "2026-04-05", moneyAccount: CASH, ...C });

    const m = w.entryCount();
    const ok = await attempt(rec, w, "Receive the full amount into Cash", `Receive ${rs(200_000)} into Cash on ${d("2026-04-05")}`, "POST", url, { amountPaise: 200_000, receivedOn: "2026-04-05", moneyAccount: CASH, ...C });
    if (ok.ok) w.journalsSince(m, "Receipt into Cash");
    await supplierStatement(rec, w, "after the receipt", supplierId);
    await supplierCreditLeft(rec, w, "Outstanding on the opening entry after the receipt");
    const pay = await w.read("Open the payables list", `/reports/payables?businessId=${w.businessId}`);
    rec.got("Does Paper Co appear on the payables list?", (pay as any[]).length === 0 ? "No" : "Yes");
  } finally {
    await w.close();
  }
});

/** The common world of TST-OC3 / OC4: Rs 5,000 opening credit, Rs 8,000 invoice on 15 Apr. */
async function creditAndInvoice(w: World, rec: Recorder, creditPaise = 500_000, invoicePaise = 800_000) {
  await w.company();
  const customerId = await w.customer("Host School");
  const sbi = await w.bank("SBI");
  const credit = await w.setup(`Enter "Host School" in credit by ${rs(creditPaise)} at the opening date ${d(OPEN)} (past-month confirm given)`, "POST", "/opening-customer-credits",
    { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: creditPaise, ...C });
  w.journalsSince(0, "Opening credit");
  const invoiceId = await draftInvoice(w, customerId, invoicePaise, "2026-04-15");
  await postInvoice(w, invoiceId, `Finalise the ${rs(invoicePaise)} invoice dated ${d("2026-04-15")} (past-month confirm given)`);
  return { customerId, sbi, creditId: credit.id as string, invoiceId };
}
async function useCredit(rec: Recorder, w: World, creditId: string, invoiceId: string, amountPaise: number, on: string, label: string): Promise<string | undefined> {
  const m = w.entryCount();
  const res = await attempt(rec, w, label, `Use ${rs(amountPaise)} of the opening credit on the invoice, dated ${d(on)} (past-month confirm given)`, "POST", `/opening-customer-credits/${creditId}/applications`,
    { invoiceId, amountPaise, appliedOn: on, ...C });
  if (res.ok) w.journalsSince(m, `Use of credit (${d(on)})`);
  return res.ok ? res.body.id : undefined;
}

card("TST-OC3", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    const { customerId, sbi, creditId, invoiceId } = await creditAndInvoice(w, rec);
    rec.got("Invoice owes before the use", await owedOnInvoice(w, invoiceId));
    const appId = await useCredit(rec, w, creditId, invoiceId, 500_000, "2026-04-20", "Use Rs 5,000 on 20 Apr");
    rec.got("Invoice owes after the use", await owedOnInvoice(w, invoiceId));
    await customerStatement(rec, w, "after the use", customerId);
    await customerCreditLeft(rec, w, "The opening credit after the use");

    await attempt(rec, w, "Reverse the opening credit while the use stands", `Try to reverse the opening credit (dated ${d("2026-05-20")}) while the use stands`, "POST", `/opening-customer-credits/${creditId}/reverse`, { reversedOn: "2026-05-20" });
    await attempt(rec, w, "Cancel the invoice while the use stands", "Try to cancel the invoice while the use stands", "POST", `/invoices/${invoiceId}/cancel`, {});
    await attempt(rec, w, "Refund the (fully used) credit while the use stands", `Try to refund ${rs(100_000)} of the credit from SBI on ${d("2026-04-22")}`, "POST", `/opening-customer-credits/${creditId}/refunds`, { amountPaise: 100_000, refundedOn: "2026-04-22", moneyAccount: sbi, ...C });

    const payUrl = `/invoices/${invoiceId}/payments`;
    await attempt(rec, w, "Receive Rs 5,000 on the invoice", `Try to receive ${rs(500_000)} on the invoice on ${d("2026-04-25")} into SBI (past-month confirm given)`, "POST", payUrl, { amountPaise: 500_000, paidOn: "2026-04-25", moneyAccount: sbi, ...C });
    const m = w.entryCount();
    const three = await attempt(rec, w, "Receive Rs 3,000 on the invoice", `Try to receive ${rs(300_000)} on the invoice on ${d("2026-04-25")} into SBI (past-month confirm given)`, "POST", payUrl, { amountPaise: 300_000, paidOn: "2026-04-25", moneyAccount: sbi, ...C });
    if (three.ok) w.journalsSince(m, "Receipt of Rs 3,000");
    rec.got("Invoice owes after the receipt attempts", await owedOnInvoice(w, invoiceId));

    if (appId !== undefined) {
      const m2 = w.entryCount();
      const undo = await attempt(rec, w, "Undo the use on 25 Apr", `Undo the use on ${d("2026-04-25")} (past-month confirm given); the Rs 3,000 receipt above is still in place`, "POST", `/opening-credit-applications/${appId}/undo`, { reversedOn: "2026-04-25", ...C });
      if (undo.ok) w.journalsSince(m2, "Undo of the use (25 Apr)");
      rec.got("Invoice owes after the undo (with the Rs 3,000 receipt still in place)", await owedOnInvoice(w, invoiceId));
      await customerStatement(rec, w, "after the undo (receipt still in place)", customerId);
      await customerCreditLeft(rec, w, "The opening credit after the undo");
    }
    rec.note("Run 1 follows the card literally: the Rs 3,000 receipt is taken BEFORE the undo, so the invoice figure after the undo includes that receipt. Run 2 below repeats the use and undo with no receipt, to show the invoice with nothing else on it.");
  } finally {
    await w.close();
  }

  // Run 2: use then undo with nothing else in between.
  const w2 = rec.world("2026-05-20");
  try {
    const { customerId, creditId, invoiceId } = await creditAndInvoice(w2, rec);
    const appId = await useCredit(rec, w2, creditId, invoiceId, 500_000, "2026-04-20", "Run 2 (no receipt): use Rs 5,000 on 20 Apr");
    if (appId !== undefined) {
      const m = w2.entryCount();
      await attempt(rec, w2, "Run 2: undo the use on 25 Apr", `Run 2: undo the use on ${d("2026-04-25")} (past-month confirm given)`, "POST", `/opening-credit-applications/${appId}/undo`, { reversedOn: "2026-04-25", ...C });
      w2.journalsSince(m, "Run 2: undo of the use (25 Apr)");
    }
    rec.got("Run 2: invoice owes after the undo", await owedOnInvoice(w2, invoiceId));
    await customerStatement(rec, w2, "(run 2) after the undo", customerId);
    await customerCreditLeft(rec, w2, "Run 2: the opening credit after the undo");
  } finally {
    await w2.close();
  }

  // Run 3: a refund and a use share one credit.
  const w3 = rec.world("2026-05-20");
  try {
    const { sbi, creditId, invoiceId } = await creditAndInvoice(w3, rec);
    await useCredit(rec, w3, creditId, invoiceId, 200_000, "2026-04-20", "Run 3 (shared credit): use Rs 2,000 on 20 Apr");
    await customerCreditLeft(rec, w3, "Run 3: the opening credit after using Rs 2,000");
    const url = `/opening-customer-credits/${creditId}/refunds`;
    await attempt(rec, w3, "Run 3: refund Rs 3,500 (more than is left)", `Run 3: try to refund ${rs(350_000)} from SBI on ${d("2026-04-22")}`, "POST", url, { amountPaise: 350_000, refundedOn: "2026-04-22", moneyAccount: sbi, ...C });
    const m = w3.entryCount();
    const ok = await attempt(rec, w3, "Run 3: refund Rs 3,000 (all that is left)", `Run 3: try to refund ${rs(300_000)} from SBI on ${d("2026-04-22")}`, "POST", url, { amountPaise: 300_000, refundedOn: "2026-04-22", moneyAccount: sbi, ...C });
    if (ok.ok) w3.journalsSince(m, "Run 3: refund from SBI");
    await customerCreditLeft(rec, w3, "Run 3: the opening credit after the refund");
  } finally {
    await w3.close();
  }
});

card("TST-OC4", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    const { customerId, creditId, invoiceId } = await creditAndInvoice(w, rec);
    const appId = await useCredit(rec, w, creditId, invoiceId, 500_000, "2026-04-20", "Use Rs 5,000 on 20 Apr");
    rec.got("Invoice owes after the use", await owedOnInvoice(w, invoiceId));

    const note = await w.setup(`Raise a credit note of ${rs(800_000)} on the invoice dated ${d("2026-05-20")}`, "POST", "/credit-notes",
      { invoiceId, reason: "Goods returned", noteDate: "2026-05-20", lines: [{ description: "Books", quantity: 1, unitPricePaise: 800_000 }] });
    const m = w.entryCount();
    await attempt(rec, w, "Finalise the full credit note", "Finalise the credit note", "POST", `/credit-notes/${note.id}/finalize`, {});
    w.journalsSince(m, "Credit note of Rs 8,000");
    rec.got("Invoice owes after the credit note", await owedOnInvoice(w, invoiceId));
    const bal = await w.read("Open the credit note's balance", `/credit-notes/${note.id}/balance`);
    rec.got("Credit note: still to be discharged to the customer", rs(bal.outstandingPaise));

    if (appId !== undefined) {
      const m2 = w.entryCount();
      await attempt(rec, w, "Undo the credit use after the credit note", `Undo the credit use on ${d("2026-05-20")}`, "POST", `/opening-credit-applications/${appId}/undo`, { reversedOn: "2026-05-20" });
      w.journalsSince(m2, "Undo of the use (20 May)");
    }
    rec.got("Invoice owes after the undo", await owedOnInvoice(w, invoiceId));
    await customerCreditLeft(rec, w, "The opening credit after the undo");
    const bal2 = await w.read("Open the credit note's balance again", `/credit-notes/${note.id}/balance`);
    rec.got("Credit note: still to be discharged after the undo", rs(bal2.outstandingPaise));
    rec.got("Customer Credits ledger after the undo", await ledger(w, "CUSTOMER_CREDITS"));
    rec.got("Receivables ledger after the undo", await ledger(w, "RECEIVABLES"));
    await customerStatement(rec, w, "after the undo", customerId);
    const detail = await w.read("Open Customer Balance Detail", `/reports/customer-balance-detail?businessId=${w.businessId}`);
    balanceDetailTable(rec, "Customer Balance Detail after the undo", detail);
    rec.note("The views above are recorded side by side and are not all the same figure: the statement, Balance Detail and the two ledgers each answer a slightly different question. Compare them with your hand figure.");
  } finally {
    await w.close();
  }
});

card("TST-OC5", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    await w.setup(`Enter "Host School" in credit by ${rs(300_000)} at the opening date ${d(OPEN)} (past-month confirm given)`, "POST", "/opening-customer-credits",
      { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: 300_000, ...C });
    w.journalsSince(0, "Opening credit");
    const invoiceId = await draftInvoice(w, customerId, 600_000, "2026-04-15");
    await postInvoice(w, invoiceId, `Finalise the ${rs(600_000)} invoice dated ${d("2026-04-15")} (past-month confirm given)`);
    const detail = await w.read("Open Customer Balance Detail", `/reports/customer-balance-detail?businessId=${w.businessId}`);
    balanceDetailTable(rec, "Customer Balance Detail", detail);
    rec.got("Balance Detail: amount shown for opening credits", rs(detail.openingCreditsPaise));
    rec.got("Receivables list: what the invoice owes", await owedOnInvoice(w, invoiceId));
    await customerStatement(rec, w, "(for comparison)", customerId);
  } finally {
    await w.close();
  }
});

/** The common world of TST-OC6 / OC7: supplier owes us Rs 5,000 at opening, Rs 8,000 bill on 15 Apr. */
async function supplierCreditAndBill(w: World) {
  await w.company();
  const supplierId = await w.supplier("Paper Co");
  const sbi = await w.bank("SBI");
  const credit = await w.setup(`Enter "Paper Co" as owing us ${rs(500_000)} at the opening date ${d(OPEN)} (past-month confirm given)`, "POST", "/opening-supplier-credits",
    { businessId: w.businessId, supplierId, asAt: OPEN, amountPaise: 500_000, ...C });
  w.journalsSince(0, "Opening supplier credit");
  const billId = await draftBill(w, supplierId, 800_000, "2026-04-15");
  await postBill(w, billId, `Finalise the ${rs(800_000)} bill dated ${d("2026-04-15")} (past-month confirm given)`);
  return { supplierId, sbi, creditId: credit.id as string, billId };
}
async function useSupplierCredit(rec: Recorder, w: World, creditId: string, billId: string, amountPaise: number, on: string, label: string): Promise<string | undefined> {
  const m = w.entryCount();
  const res = await attempt(rec, w, label, `Use ${rs(amountPaise)} of the supplier credit on the bill, dated ${d(on)} (past-month confirm given)`, "POST", `/opening-supplier-credits/${creditId}/applications`,
    { billId, amountPaise, appliedOn: on, ...C });
  if (res.ok) w.journalsSince(m, `Use of supplier credit (${d(on)})`);
  return res.ok ? res.body.id : undefined;
}

card("TST-OC6", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    const { supplierId, sbi, creditId, billId } = await supplierCreditAndBill(w);
    rec.got("Bill owes before the use", await owedOnBill(w, billId));
    await supplierStatement(rec, w, "BEFORE the use", supplierId);
    await useSupplierCredit(rec, w, creditId, billId, 300_000, "2026-04-20", "Use Rs 3,000 on 20 Apr");
    rec.got("Bill owes after the use", await owedOnBill(w, billId));
    await supplierCreditLeft(rec, w, "The supplier credit after the use");
    await supplierStatement(rec, w, "AFTER the use", supplierId);

    const url = "/supplier-payments";
    await attempt(rec, w, "Pay Rs 5,500", `Try to pay ${rs(550_000)} on the bill on ${d("2026-04-25")} from SBI (past-month confirm given)`, "POST", url, { billId, amountPaise: 550_000, paidOn: "2026-04-25", moneyAccount: sbi, ...C });
    const m = w.entryCount();
    const ok = await attempt(rec, w, "Pay Rs 5,000", `Pay ${rs(500_000)} on the bill on ${d("2026-04-25")} from SBI (past-month confirm given)`, "POST", url, { billId, amountPaise: 500_000, paidOn: "2026-04-25", moneyAccount: sbi, ...C });
    if (ok.ok) w.journalsSince(m, "Payment of Rs 5,000");
    rec.got("Bill owes after the payment", await owedOnBill(w, billId));
    await supplierStatement(rec, w, "after the payment", supplierId);
  } finally {
    await w.close();
  }
});

card("TST-OC7", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    const { supplierId, creditId, billId } = await supplierCreditAndBill(w);
    const appId = await useSupplierCredit(rec, w, creditId, billId, 300_000, "2026-04-20", "Use Rs 3,000 on 20 Apr");
    rec.got("Bill owes after the use", await owedOnBill(w, billId));
    await supplierCreditLeft(rec, w, "The supplier credit after the use");
    if (appId !== undefined) {
      const m = w.entryCount();
      await attempt(rec, w, "Undo the use on 25 Apr", `Undo the use on ${d("2026-04-25")} (past-month confirm given)`, "POST", `/opening-supplier-credit-applications/${appId}/undo`, { reversedOn: "2026-04-25", ...C });
      w.journalsSince(m, "Undo of the use (25 Apr)");
    }
    rec.got("Bill owes after the undo", await owedOnBill(w, billId));
    await supplierCreditLeft(rec, w, "The supplier credit after the undo");
    await supplierStatement(rec, w, "after the undo", supplierId);
    const u = await w.read("Open the list of credit uses", `/opening-supplier-credit-applications?businessId=${w.businessId}`);
    rec.table("Credit uses on file after the undo", ["Amount", "Used on", "Undone on"], (u as any[]).map((a) => [rs(a.amountPaise), d(a.appliedOn), d(a.reversedOn)]));
  } finally {
    await w.close();
  }

  // Second run: a purchase return on the bill after the use.
  const w2 = rec.world("2026-05-20");
  try {
    const { supplierId, creditId, billId } = await supplierCreditAndBill(w2);
    await useSupplierCredit(rec, w2, creditId, billId, 300_000, "2026-04-20", "Run 2: use Rs 3,000 on 20 Apr");
    const ret = await w2.setup(`Run 2: raise a purchase return of ${rs(800_000)} on the bill dated ${d("2026-05-20")}`, "POST", "/purchase-returns",
      { billId, reason: "Faulty paper", returnDate: "2026-05-20", lines: [{ description: "Paper", quantity: 1, unitPricePaise: 800_000 }] });
    const m = w2.entryCount();
    await attempt(rec, w2, "Run 2: finalise the purchase return", "Run 2: finalise the purchase return", "POST", `/purchase-returns/${ret.id}/finalize`, {});
    w2.journalsSince(m, "Run 2: purchase return of Rs 8,000");
    rec.got("Run 2: bill owes after the return", await owedOnBill(w2, billId));
    rec.got("Run 2: Payables ledger", await ledger(w2, "PAYABLES"));
    rec.got("Run 2: Supplier Credits ledger", await ledger(w2, "SUPPLIER_CREDITS"));
    await supplierCreditLeft(rec, w2, "Run 2: the supplier credit after the return");
    await supplierStatement(rec, w2, "(run 2) after the return", supplierId);
  } finally {
    await w2.close();
  }
});

/** Tries a document step with no confirm, then (optionally) with only the before-opening confirm, then with both confirms. */
async function earlyThenConfirm(rec: Recorder, w: World, label: string, method: string, url: string, base: object | undefined, opts: { middle?: boolean } = {}): Promise<CallResult> {
  await attempt(rec, w, `${label}: with NO confirm`, `${label}: try with no confirm`, method, url, base);
  if (opts.middle) await attempt(rec, w, `${label}: with ONLY the past-month confirm`, `${label}: try with only the past-month confirm`, method, url, { ...base, ...C });
  if (opts.middle) await attempt(rec, w, `${label}: with ONLY the before-opening confirm`, `${label}: try with only the before-opening confirm`, method, url, { ...base, ...BO });
  const m = w.entryCount();
  const res = await attempt(rec, w, `${label}: with BOTH confirms`, `${label}: try with both confirms (before-opening and past-month)`, method, url, { ...base, ...BO, ...C });
  if (res.ok) w.journalsSince(m, label);
  return res;
}

card("TST-S21-4579", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const ramesh = await w.customer("Ramesh");
    const supplierId = await w.supplier("Paper Co");
    const sbi = await w.bank("SBI");
    await w.setup(`Set the opening date ${d(OPEN)} by entering Ramesh's opening balance of ${rs(1_000_000)} (past-month confirm given)`, "POST", "/opening-customer-balances",
      { businessId: w.businessId, customerId: ramesh, asAt: OPEN, amountPaise: 1_000_000, incomePaise: 0, ...C });
    w.journalsSince(0, "Ramesh's opening balance");
    await customerStatement(rec, w, "with only the opening balance", ramesh);

    // Invoice
    const invoiceId = await draftInvoice(w, ramesh, 1_000_000, "2026-03-15");
    await earlyThenConfirm(rec, w, "Invoice of Rs 10,000 dated 15 Mar 2026", "POST", `/invoices/${invoiceId}/finalize`, undefined, { middle: true });
    await customerStatement(rec, w, "after the 15 Mar invoice", ramesh);
    rec.got("Ramesh's invoice owes", await owedOnInvoice(w, invoiceId));
    rec.got("Receivables ledger", await ledger(w, "RECEIVABLES"));

    // Customer payment
    await earlyThenConfirm(rec, w, "Customer payment of Rs 4,000 dated 20 Mar 2026", "POST", `/invoices/${invoiceId}/payments`, { amountPaise: 400_000, paidOn: "2026-03-20", moneyAccount: sbi });

    // Credit note and its refund
    const note = await w.setup(`Save a draft credit note of ${rs(1_000_000)} on the invoice dated ${d("2026-03-25")}`, "POST", "/credit-notes",
      { invoiceId, reason: "Goods returned", noteDate: "2026-03-25", lines: [{ description: "Books", quantity: 1, unitPricePaise: 1_000_000 }] });
    await earlyThenConfirm(rec, w, "Credit note of Rs 10,000 dated 25 Mar 2026", "POST", `/credit-notes/${note.id}/finalize`, undefined);
    await earlyThenConfirm(rec, w, "Refund of Rs 4,000 on the credit note dated 26 Mar 2026", "POST", `/credit-notes/${note.id}/refunds`, { amountPaise: 400_000, refundedOn: "2026-03-26", moneyAccount: sbi });

    // Bill and supplier payment
    const billId = await draftBill(w, supplierId, 500_000, "2026-03-15");
    await earlyThenConfirm(rec, w, "Bill of Rs 5,000 dated 15 Mar 2026", "POST", `/purchase-bills/${billId}/finalize`, undefined);
    await earlyThenConfirm(rec, w, "Supplier payment of Rs 2,000 dated 25 Mar 2026", "POST", "/supplier-payments", { billId, amountPaise: 200_000, paidOn: "2026-03-25", moneyAccount: sbi });

    // Expense
    const expense = await w.setup(`Save a draft expense of ${rs(100_000)} dated ${d("2026-03-05")}`, "POST", "/expenses",
      { businessId: w.businessId, supplierId, number: "EXP-1", expenseDate: "2026-03-05", description: "Tape", amountPaise: 100_000, paymentAccount: "PAYABLES" });
    await earlyThenConfirm(rec, w, "Expense of Rs 1,000 dated 5 Mar 2026", "POST", `/expenses/${expense.id}/finalize`, undefined);

    await customerStatement(rec, w, "at the end", ramesh);
    await supplierStatement(rec, w, "at the end", supplierId);
    rec.got("Receivables ledger at the end", await ledger(w, "RECEIVABLES"));
    rec.note("Today is pinned to 20 May 2026, so every date on or before 31 Mar is also in a month already passed; the 'only' variants show which of the two questions the app asks first.");
  } finally {
    await w.close();
  }
});

card("TST-F-2", async (rec) => {
  const w = rec.world("2026-04-01");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const supplierId = await w.supplier("Paper Co");
    const ob = await w.setup(`Set the opening date ${d(OPEN)} with a customer opening balance of ${rs(1_000_000)} (past-month confirm given; today is ${d("2026-04-01")})`, "POST", "/opening-customer-balances",
      { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: 1_000_000, incomePaise: 0, ...C });
    const sb = await w.setup(`Add a supplier opening balance of ${rs(500_000)} on the same date`, "POST", "/opening-supplier-balances",
      { businessId: w.businessId, supplierId, asAt: OPEN, amountPaise: 500_000, ...C });

    const onDay = await draftInvoice(w, customerId, 1_000_000, OPEN);
    await attempt(rec, w, "Invoice dated 31 Mar (opening date): past-month confirm only", `Try to finalise the invoice dated ${d(OPEN)} with only the past-month confirm`, "POST", `/invoices/${onDay}/finalize`, C);
    const m = w.entryCount();
    await attempt(rec, w, "Invoice dated 31 Mar (opening date): both confirms", `Finalise the invoice dated ${d(OPEN)} with both confirms`, "POST", `/invoices/${onDay}/finalize`, { ...BO, ...C });
    w.journalsSince(m, "Invoice dated 31 Mar");

    const after = await draftInvoice(w, customerId, 1_000_000, "2026-04-01");
    const m2 = w.entryCount();
    await attempt(rec, w, "Invoice dated 1 Apr (day after): no confirm at all", `Finalise the invoice dated ${d("2026-04-01")} with no confirm`, "POST", `/invoices/${after}/finalize`);
    w.journalsSince(m2, "Invoice dated 1 Apr");

    const rUrl = `/opening-customer-balances/${ob.id}/receipts`;
    await attempt(rec, w, "Opening receipt dated 31 Mar", `Try an opening receipt of ${rs(100_000)} into Cash dated ${d(OPEN)}`, "POST", rUrl, { amountPaise: 100_000, receivedOn: OPEN, paymentAccount: "CASH", ...C });
    const m3 = w.entryCount();
    const rOk = await attempt(rec, w, "Opening receipt dated 1 Apr", `Try an opening receipt of ${rs(100_000)} into Cash dated ${d("2026-04-01")}`, "POST", rUrl, { amountPaise: 100_000, receivedOn: "2026-04-01", paymentAccount: "CASH" });
    if (rOk.ok) w.journalsSince(m3, "Opening receipt 1 Apr");

    const sUrl = `/opening-supplier-balances/${sb.id}/settlements`;
    await attempt(rec, w, "Opening settlement dated 31 Mar", `Try an opening settlement of ${rs(100_000)} from Cash dated ${d(OPEN)}`, "POST", sUrl, { amountPaise: 100_000, paidOn: OPEN, paymentAccount: "CASH", ...C });
    const m4 = w.entryCount();
    const sOk = await attempt(rec, w, "Opening settlement dated 1 Apr", `Try an opening settlement of ${rs(100_000)} from Cash dated ${d("2026-04-01")}`, "POST", sUrl, { amountPaise: 100_000, paidOn: "2026-04-01", paymentAccount: "CASH" });
    if (sOk.ok) w.journalsSince(m4, "Opening settlement 1 Apr");
    await customerStatement(rec, w, "at the end", customerId);
  } finally {
    await w.close();
  }

  // With no opening set at all.
  const w2 = rec.world("2026-04-01");
  try {
    await w2.company();
    const customerId = await w2.customer("Host School");
    const early = await draftInvoice(w2, customerId, 1_000_000, "2026-01-01");
    await attempt(rec, w2, "No opening set: invoice dated 1 Jan, no confirm", `No opening set: try to finalise an invoice dated ${d("2026-01-01")} with no confirm`, "POST", `/invoices/${early}/finalize`);
    const m = w2.entryCount();
    await attempt(rec, w2, "No opening set: invoice dated 1 Jan, past-month confirm only", `No opening set: finalise it with only the past-month confirm`, "POST", `/invoices/${early}/finalize`, C);
    w2.journalsSince(m, "No opening set: invoice dated 1 Jan");
  } finally {
    await w2.close();
  }

  // S30 check: no opening set and a back-date inside the CURRENT month, so the past-month question
  // cannot arise either; shows the opening rule on its own asks nothing.
  const w3 = rec.world("2026-04-20");
  try {
    await w3.company();
    const customerId = await w3.customer("Host School");
    const sameMonth = await draftInvoice(w3, customerId, 1_000_000, "2026-04-02");
    const m = w3.entryCount();
    await attempt(rec, w3, "No opening set: invoice dated 2 Apr (today 20 Apr), no confirm at all", `No opening set, today ${d("2026-04-20")}: finalise an invoice dated ${d("2026-04-02")} with no confirm`, "POST", `/invoices/${sameMonth}/finalize`);
    w3.journalsSince(m, "No opening set: invoice dated 2 Apr");
  } finally {
    await w3.close();
  }
});

card("TST-S21-9b", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    await w.customer("Host School");
    const customerId = (await w.read("List customers", `/customers?companyId=${w.companyId}`))[0].id;
    await w.setup(`Set the opening date ${d(OPEN)} with an opening balance of ${rs(1_000_000)} for Host School (past-month confirm given)`, "POST", "/opening-customer-balances",
      { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: 1_000_000, incomePaise: 0, ...C });

    const b64 = (t: string) => Buffer.from(t, "utf8").toString("base64");
    const invoiceCsv = [
      "Number,Invoice date,Customer,Description,Quantity,Unit price,Before opening",
      "IMP-1,2026-03-15,Host School,Books,1,1000,",
      "IMP-2,2026-03-31,Host School,Books,1,2000,",
      "IMP-3,2026-04-05,Host School,Books,1,3000,Yes",
      "IMP-4,2026-04-06,Host School,Books,1,4000,",
    ].join("\r\n") + "\r\n";
    const invMap = { number: "Number", invoiceDate: "Invoice date", customer: "Customer", description: "Description", quantity: "Quantity", unitPrice: "Unit price" };
    const base = { companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD" };
    const outcomes = (title: string, body: any) => {
      rec.got(`${title}: rows created / skipped / failed`, `${body.created} / ${body.skipped} / ${body.failed}`);
      rec.table(`${title}: row by row`, ["Reference", "What the app did", "Message"], (body.outcomes ?? []).map((o: any) => [String(o.reference ?? o.ref ?? ""), String(o.status ?? ""), String(o.message ?? o.note ?? "")]));
    };

    rec.table("The invoice file prepared", ["Number", "Date", "Amount", "Note"], [
      ["IMP-1", "15 Mar 2026", "Rs 1,000", "before the opening date"],
      ["IMP-2", "31 Mar 2026", "Rs 2,000", "on the opening date"],
      ["IMP-3", "5 Apr 2026", "Rs 3,000", "after; the file also carries an old 'Before opening' = Yes"],
      ["IMP-4", "6 Apr 2026", "Rs 4,000", "after"],
    ]);
    const pre = await w.step("Preview the invoice import (the opening-date rows are dated 15 Mar and 31 Mar)", "POST", "/imports/preview",
      { kind: "invoices", fileName: "invoices.csv", contentBase64: b64(invoiceCsv), columnMap: invMap, ...base });
    if (pre.ok) outcomes("Invoice preview", pre.body); else rec.got("Invoice preview", said(pre));

    const m = w.entryCount();
    const noConfirm = await w.step("Commit the invoice import with no confirm", "POST", "/imports/commit",
      { kind: "invoices", fileName: "invoices.csv", contentBase64: b64(invoiceCsv), columnMap: invMap, ...base });
    if (noConfirm.ok) outcomes("Invoice commit (no confirm)", noConfirm.body); else rec.got("Invoice commit (no confirm)", said(noConfirm));
    rec.got("Invoice commit (no confirm): journal entries posted", w.entryCount() - m);

    const m2 = w.entryCount();
    const ok = await w.step("Commit the invoice import with the past-month confirm (April dates are in a month already passed)", "POST", "/imports/commit",
      { kind: "invoices", fileName: "invoices.csv", contentBase64: b64(invoiceCsv), columnMap: invMap, confirmBackdatedMonth: true, ...base });
    if (ok.ok) outcomes("Invoice commit (past-month confirm)", ok.body); else rec.got("Invoice commit (past-month confirm)", said(ok));
    w.journalsSince(m2, "Imported invoices");
    const inv = await w.read("List invoices", `/invoices?businessId=${w.businessId}`);
    rec.table("Invoices now on file", ["Number", "Date", "Status"], (inv as any[]).map((i) => [String(i.number), d(i.invoiceDate), String(i.status)]));

    const payCsv = ["Invoice number,Amount,Paid on", "IMP-3,100,2026-03-25", "IMP-3,200,2026-04-10"].join("\r\n") + "\r\n";
    const payMap = { invoiceNumber: "Invoice number", amount: "Amount", paidOn: "Paid on" };
    const m3 = w.entryCount();
    const pay = await w.step("Commit a payments import: one payment dated 25 Mar 2026, one dated 10 Apr 2026 (past-month confirm given)", "POST", "/imports/commit",
      { kind: "payments", fileName: "payments.csv", contentBase64: b64(payCsv), columnMap: payMap, confirmBackdatedMonth: true, ...base });
    if (pay.ok) outcomes("Payments commit", pay.body); else rec.got("Payments commit", said(pay));
    w.journalsSince(m3, "Imported payments");

    // Exports no longer carry the old column.
    for (const dataset of ["invoices", "payments", "purchase-bills", "supplier-payments", "credit-notes"]) {
      const res = await w.step(`Export ${dataset} as JSON`, "GET", `/exports/${dataset}?format=json&companyId=${w.companyId}&businessId=${w.businessId}`);
      rec.got(`Export "${dataset}" has a 'Before opening' column?`, res.ok ? (JSON.stringify(res.body).toLowerCase().includes("before opening") ? "Yes" : "No") : said(res));
    }
  } finally {
    await w.close();
  }
});

card("TST-S21-6", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const supplierId = await w.supplier("Paper Co");
    const sbi = await w.bank("SBI");
    await w.setup(`Set the opening date ${d(OPEN)} with an opening balance of ${rs(1_000_000)} for Host School (past-month confirm given)`, "POST", "/opening-customer-balances",
      { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: 1_000_000, incomePaise: 0, ...C });

    // Customer side
    const invoiceId = await draftInvoice(w, customerId, 1_000_000, "2026-03-15");
    const m0 = w.entryCount();
    await w.step(`Finalise the ${rs(1_000_000)} invoice dated ${d("2026-03-15")} with both confirms`, "POST", `/invoices/${invoiceId}/finalize`, { ...BO, ...C });
    w.journalsSince(m0, "Invoice dated 15 Mar");

    const early = await attempt(rec, w, "Save a draft credit note dated 20 Mar (before opening)", `Save a draft credit note of ${rs(100_000)} dated ${d("2026-03-20")}`, "POST", "/credit-notes",
      { invoiceId, reason: "Goods returned", noteDate: "2026-03-20", lines: [{ description: "Books", quantity: 1, unitPricePaise: 100_000 }] });
    if (early.ok) {
      await earlyThenConfirm(rec, w, "Credit note of Rs 1,000 dated 20 Mar 2026", "POST", `/credit-notes/${early.body.id}/finalize`, undefined, { middle: true });
    }
    const late = await attempt(rec, w, "Save a credit note dated 5 Apr (after opening)", `Save a draft credit note of ${rs(100_000)} dated ${d("2026-04-05")}`, "POST", "/credit-notes",
      { invoiceId, reason: "Goods returned", noteDate: "2026-04-05", lines: [{ description: "Books", quantity: 1, unitPricePaise: 100_000 }] });
    if (late.ok) {
      const m = w.entryCount();
      await attempt(rec, w, "Finalise the credit note dated 5 Apr (past-month confirm only)", "Finalise the credit note dated 5 Apr with only the past-month confirm", "POST", `/credit-notes/${late.body.id}/finalize`, C);
      w.journalsSince(m, "Credit note dated 5 Apr");
    }
    // A payment dated before opening, on an invoice posted earlier
    await earlyThenConfirm(rec, w, "Customer payment of Rs 1,000 dated 25 Mar 2026 on the 15 Mar invoice", "POST", `/invoices/${invoiceId}/payments`, { amountPaise: 100_000, paidOn: "2026-03-25", moneyAccount: sbi });
    rec.got("Invoice owes at the end", await owedOnInvoice(w, invoiceId));
    await customerStatement(rec, w, "at the end", customerId);

    // Supplier side
    const billId = await draftBill(w, supplierId, 500_000, "2026-03-15");
    const m1 = w.entryCount();
    await w.step(`Finalise the ${rs(500_000)} bill dated ${d("2026-03-15")} with both confirms`, "POST", `/purchase-bills/${billId}/finalize`, { ...BO, ...C });
    w.journalsSince(m1, "Bill dated 15 Mar");
    const ret1 = await attempt(rec, w, "Save a purchase return dated 20 Mar (before opening)", `Save a purchase return of ${rs(100_000)} dated ${d("2026-03-20")}`, "POST", "/purchase-returns",
      { billId, reason: "Faulty paper", returnDate: "2026-03-20", lines: [{ description: "Paper", quantity: 1, unitPricePaise: 100_000 }] });
    if (ret1.ok) await earlyThenConfirm(rec, w, "Purchase return of Rs 1,000 dated 20 Mar 2026", "POST", `/purchase-returns/${ret1.body.id}/finalize`, undefined, { middle: true });
    const ret2 = await attempt(rec, w, "Save a purchase return dated 5 Apr (after opening)", `Save a purchase return of ${rs(100_000)} dated ${d("2026-04-05")}`, "POST", "/purchase-returns",
      { billId, reason: "Faulty paper", returnDate: "2026-04-05", lines: [{ description: "Paper", quantity: 1, unitPricePaise: 100_000 }] });
    if (ret2.ok) {
      const m = w.entryCount();
      await attempt(rec, w, "Finalise the purchase return dated 5 Apr (past-month confirm only)", "Finalise the purchase return dated 5 Apr with only the past-month confirm", "POST", `/purchase-returns/${ret2.body.id}/finalize`, C);
      w.journalsSince(m, "Purchase return dated 5 Apr");
    }
    rec.got("Bill owes at the end", await owedOnBill(w, billId));
    await supplierStatement(rec, w, "at the end", supplierId);
    rec.note("In this run the app did not refuse the credit note, the purchase return or the payment dated before the opening date outright: each was refused only until the before-opening and past-month confirms were both given, and then it posted (as the payment did). Re-dating to 5 Apr posted with only the past-month confirm.");
    rec.note("The card says a note dated on or before the opening date is refused until re-dated, while the older test says a payment dated before opening is only asked to be confirmed. Both are recorded exactly as the app answered; nothing was changed to match either.");
  } finally {
    await w.close();
  }
});

card("TST-F-3", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    const customerId = await w.customer("Host School");
    const supplierId = await w.supplier("Paper Co");

    const inv = await draftInvoice(w, customerId, 1_000_000, "2026-03-10");
    await postInvoice(w, inv, `Finalise an invoice of ${rs(1_000_000)} dated ${d("2026-03-10")} (no opening set yet; past-month confirm given)`);
    const bill = await draftBill(w, supplierId, 500_000, "2026-03-12");
    await postBill(w, bill, `Finalise a bill of ${rs(500_000)} dated ${d("2026-03-12")} (no opening set yet; past-month confirm given)`);

    const ocb = { businessId: w.businessId, customerId, asAt: OPEN, amountPaise: 700_000, incomePaise: 0 };
    await attempt(rec, w, "Save an opening set dated 31 Mar after documents exist (past-month confirm only)", `Try to save a customer opening balance of ${rs(700_000)} dated ${d(OPEN)} with only the past-month confirm`, "POST", "/opening-customer-balances", { ...ocb, ...C });
    const m = w.entryCount();
    const first = await attempt(rec, w, "Save the same opening set with the overlap confirm too", `Save the customer opening balance of ${rs(700_000)} dated ${d(OPEN)} with the overlap confirm as well`, "POST", "/opening-customer-balances", { ...ocb, confirmOpeningOverlap: true, ...C });
    if (first.ok) w.journalsSince(m, "Opening customer balance");

    await attempt(rec, w, "Supplier opening set on a DIFFERENT date (30 Apr)", `Try a supplier opening balance of ${rs(300_000)} dated ${d("2026-04-30")}`, "POST", "/opening-supplier-balances", { businessId: w.businessId, supplierId, asAt: "2026-04-30", amountPaise: 300_000, confirmOpeningOverlap: true, ...C });
    await attempt(rec, w, "General opening set on a DIFFERENT date (28 Feb)", `Try a general opening set dated ${d("2026-02-28")}`, "POST", "/opening-balances", { businessId: w.businessId, asAt: "2026-02-28", lines: [{ account: "CASH", debitPaise: 100, creditPaise: 0 }, { account: "CAPITAL", debitPaise: 0, creditPaise: 100 }], confirmOpeningOverlap: true, ...C });
    await attempt(rec, w, "Customer credit set on a DIFFERENT date (30 Apr), same customer", `Try a customer opening credit of ${rs(100_000)} dated ${d("2026-04-30")} for Host School`, "POST", "/opening-customer-credits", { businessId: w.businessId, customerId, asAt: "2026-04-30", amountPaise: 100_000, confirmOpeningOverlap: true, ...C });
    // S30 check: the date rule for the CUSTOMER side, on customers with no opening entry of their own.
    const ramesh = await w.customer("Ramesh");
    const library = await w.customer("City Library");
    await attempt(rec, w, "Customer opening balance on a DIFFERENT date (30 Apr), new customer", `Try a customer opening balance of ${rs(200_000)} dated ${d("2026-04-30")} for Ramesh (no opening entry of his own)`, "POST", "/opening-customer-balances", { businessId: w.businessId, customerId: ramesh, asAt: "2026-04-30", amountPaise: 200_000, incomePaise: 0, confirmOpeningOverlap: true, ...C });
    await attempt(rec, w, "Customer opening credit on a DIFFERENT date (30 Apr), new customer", `Try a customer opening credit of ${rs(100_000)} dated ${d("2026-04-30")} for City Library (no opening entry of its own)`, "POST", "/opening-customer-credits", { businessId: w.businessId, customerId: library, asAt: "2026-04-30", amountPaise: 100_000, confirmOpeningOverlap: true, ...C });
    const m2 = w.entryCount();
    const sameDay = await attempt(rec, w, "Supplier opening set on the SAME date (31 Mar)", `Supplier opening balance of ${rs(300_000)} dated ${d(OPEN)}`, "POST", "/opening-supplier-balances", { businessId: w.businessId, supplierId, asAt: OPEN, amountPaise: 300_000, confirmOpeningOverlap: true, ...C });
    if (sameDay.ok) w.journalsSince(m2, "Opening supplier balance (same date)");

    // Reverse every live opening set.
    const sets: Array<[string, string, string]> = [];
    if (first.ok) sets.push(["customer", `/opening-customer-balances/${first.body.id}/reverse`, "customer opening balance"]);
    if (sameDay.ok) sets.push(["supplier", `/opening-supplier-balances/${sameDay.body.id}/reverse`, "supplier opening balance"]);
    for (const [, url, name] of sets) {
      const m3 = w.entryCount();
      const r = await attempt(rec, w, `Reverse the ${name}`, `Reverse the ${name} dated ${d(OPEN)} (past-month confirm given)`, "POST", url, { reversedOn: OPEN, ...C });
      if (r.ok) w.journalsSince(m3, `Reversal of the ${name}`);
      else {
        const m4 = w.entryCount();
        const r2 = await attempt(rec, w, `Reverse the ${name} (with overlap confirm too)`, `Reverse the ${name} again with the overlap confirm too`, "POST", url, { reversedOn: OPEN, confirmOpeningOverlap: true, ...C });
        if (r2.ok) w.journalsSince(m4, `Reversal of the ${name}`);
      }
    }
    const m5 = w.entryCount();
    const fresh = await attempt(rec, w, "Fix a NEW date (15 Mar) after every set is reversed", `Save a customer opening balance of ${rs(700_000)} dated ${d("2026-03-15")}`, "POST", "/opening-customer-balances", { ...ocb, asAt: "2026-03-15", confirmOpeningOverlap: true, ...C });
    if (fresh.ok) w.journalsSince(m5, "Opening customer balance on the new date");
    rec.note("The customer-credit attempt for Host School on a different date was refused for a different reason (that customer already has an opening balance owed). So the date rule for the customer side was also tried on two customers with no opening entry of their own (Ramesh, City Library).");
    const list = await w.read("List the opening customer balances", `/opening-customer-balances?businessId=${w.businessId}`);
    rec.table("Opening customer balances on file", ["Date", "Amount", "Reversed on"], (list as any[]).map((o) => [d(o.asAt), rs(o.amountPaise), d(o.reversedOn ?? o.reversedAt)]));
  } finally {
    await w.close();
  }
});
