/**
 * Area "rep" - Reports and exports (12 cards). RECORD ONLY (S30-1): no expected figures live here.
 * Each card follows the workbook card's own steps, through the HTTP routes, and writes down what
 * the app returned (report figures, journals, exported files). Where a card is about how a PDF
 * looks, the file is saved so Dhruv can open it.
 */
import { inflateSync } from "node:zlib";
import { vi } from "vitest";
import * as XLSX from "xlsx";
import { area, d, rs, type CallResult, type Recorder, type World } from "./harness.js";

const C = { confirmBackdatedMonth: true } as const;
const { card } = area("rep");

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

// ---------------------------------------------------------------------------------------------
// Small document helpers (copied in the house style; none knows an expected figure)
// ---------------------------------------------------------------------------------------------

interface DocOpts { readonly gst?: boolean; readonly cash?: string; readonly itemId?: string; readonly quantity?: number; readonly id?: string; readonly beforeOpening?: boolean }

/** A finalised invoice. `cash` = a money account code when paid at once; otherwise on credit. Returns the invoice id. */
async function invoice(w: World, customerId: string, unitPricePaise: number, date: string, o: DocOpts = {}, text?: string): Promise<string> {
  const qty = o.quantity ?? 1;
  const total = unitPricePaise * qty;
  const label = text ?? `${o.cash === undefined ? "credit" : "paid-at-once"} invoice of ${rs(total)}${o.gst ? " plus 18% GST" : ""} dated ${d(date)}`;
  const inv = await w.setup(`Create a draft ${label}`, "POST", "/invoices", {
    businessId: w.businessId, customerId, invoiceDate: date,
    paymentAccount: o.cash === undefined ? "RECEIVABLES" : "CASH", ...(o.cash === undefined ? {} : { moneyAccount: o.cash }),
    ...(o.id === undefined ? {} : { id: o.id }),
    ...(o.gst ? { taxType: "CGST_SGST", taxRateBasisPoints: 1800 } : {}),
    lines: [{ ...(o.itemId === undefined ? {} : { itemId: o.itemId }), description: "Books", quantity: qty, unitPricePaise }],
  });
  await w.setup(`Finalise the ${label} (past-month confirm given${o.beforeOpening ? "; also confirmed that it is dated before the opening date" : ""})`, "POST", `/invoices/${inv.id}/finalize`, o.beforeOpening ? { ...C, confirmBeforeOpening: true } : C);
  return inv.id as string;
}

let billNo = 0;
async function bill(w: World, supplierId: string, unitPricePaise: number, date: string, o: { gst?: boolean; cash?: string } = {}): Promise<string> {
  const label = `purchase bill of ${rs(unitPricePaise)}${o.gst ? " plus 18% GST" : ""} dated ${d(date)}`;
  const b = await w.setup(`Create a draft ${label}`, "POST", "/purchase-bills", {
    businessId: w.businessId, supplierId, number: `PB-${++billNo}`, billDate: date,
    paymentAccount: o.cash === undefined ? "PAYABLES" : "CASH", ...(o.cash === undefined ? {} : { moneyAccount: o.cash }),
    ...(o.gst ? { taxType: "CGST_SGST", taxRateBasisPoints: 1800 } : {}),
    lines: [{ description: "Paper", quantity: 1, unitPricePaise }],
  });
  await w.setup(`Finalise the ${label}`, "POST", `/purchase-bills/${b.id}/finalize`, C);
  return b.id as string;
}

let expNo = 0;
async function expense(w: World, amountPaise: number, date: string, gst: boolean, what: string): Promise<string> {
  const e = await w.setup(`Record a cash expense "${what}" of ${rs(amountPaise)}${gst ? " plus 18% GST" : ""} dated ${d(date)}`, "POST", "/expenses", {
    businessId: w.businessId, number: `EXP-${++expNo}`, expenseDate: date, description: what, amountPaise,
    paymentAccount: "CASH", moneyAccount: "CASH", ...(gst ? { taxType: "CGST_SGST", taxRateBasisPoints: 1800 } : {}),
  });
  await w.setup(`Finalise the expense "${what}"`, "POST", `/expenses/${e.id}/finalize`, C);
  return e.id as string;
}

async function transfer(w: World, from: string, to: string, amountPaise: number, date: string, memo: string): Promise<CallResult> {
  return w.step(`Move ${rs(amountPaise)} from ${from} to ${to} on ${d(date)} (${memo})`, "POST", "/internal-transfers",
    { businessId: w.businessId, date, fromAccount: from, toAccount: to, amountPaise, memo, ...C });
}

// ---------------------------------------------------------------------------------------------
// Recording helpers for the reports
// ---------------------------------------------------------------------------------------------

/** Writes a Cash Flow report down as a table (sections, lines, totals) plus the opening / closing / tie figures. */
function recordCashFlow(rec: Recorder, title: string, cf: any): void {
  const rows: string[][] = [];
  for (const [name, key] of [["Operating", "operating"], ["Investing", "investing"], ["Financing", "financing"]] as const) {
    const lines: any[] = cf.sections?.[key] ?? [];
    if (lines.length === 0) rows.push([name, "(no lines)", "", "", ""]);
    for (const l of lines) rows.push([name, String(l.label), rs(l.inflowPaise), rs(l.outflowPaise), rs(l.netPaise)]);
    const t = cf.totals?.[key];
    rows.push([name, "SECTION TOTAL", rs(t?.inflowPaise), rs(t?.outflowPaise), rs(t?.netPaise)]);
  }
  rec.table(`${title} - lines`, ["Section", "Line", "Money in", "Money out", "Net"], rows);
  rec.got(`${title} - opening cash`, rs(cf.openingCashPaise));
  rec.got(`${title} - net change in cash`, rs(cf.netChangePaise));
  rec.got(`${title} - closing cash`, rs(cf.closingCashPaise));
  rec.got(`${title} - ties to the ledger?`, `${cf.tie?.ok ? "Yes" : "NO"} (ledger closing cash ${rs(cf.tie?.closingFromLedgerPaise)})`);
  const extra = Object.keys(cf).filter((k) => !["sections", "totals", "openingCashPaise", "netChangePaise", "closingCashPaise", "tie", "from", "to"].includes(k));
  for (const k of extra) rec.got(`${title} - other field "${k}"`, typeof cf[k] === "object" ? JSON.stringify(cf[k]) : String(cf[k]));
}

/** Writes a Profit and Loss report down: every line, gross sales, GST, totals and net profit. */
function recordPnl(rec: Recorder, title: string, pnl: any): void {
  const rows: string[][] = [];
  for (const r of pnl.income ?? []) if (r.balancePaise !== 0) rows.push(["Income", String(r.account), rs(Math.abs(r.balancePaise))]);
  for (const r of pnl.expenses ?? []) if (r.balancePaise !== 0) rows.push(["Expense", String(r.account), rs(Math.abs(r.balancePaise))]);
  if (rows.length === 0) rows.push(["(nothing)", "", rs(0)]);
  rec.table(`${title} - lines`, ["Group", "Account", "Amount"], rows);
  rec.got(`${title} - gross sales (with GST)`, rs(pnl.grossSalesPaise));
  rec.got(`${title} - GST on sales`, rs(pnl.gstOnSalesPaise));
  rec.got(`${title} - total income`, rs(pnl.totalIncomePaise));
  rec.got(`${title} - total expenses`, rs(pnl.totalExpensesPaise));
  rec.got(`${title} - net profit`, rs(pnl.netProfitPaise));
}

/** Trial balance rows as a table, with the debit and credit totals. */
function recordTrialBalance(rec: Recorder, title: string, tb: any[]): void {
  const rows = tb.filter((r) => r.debitPaise !== 0 || r.creditPaise !== 0).map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]);
  rec.table(title, ["Account", "Debit", "Credit"], rows);
  rec.got(`${title} - total debit`, rs(tb.reduce((t, r) => t + r.debitPaise, 0)));
  rec.got(`${title} - total credit`, rs(tb.reduce((t, r) => t + r.creditPaise, 0)));
}

// ---------------------------------------------------------------------------------------------
// TST-S21-1  Opening cash is not money received
// ---------------------------------------------------------------------------------------------
card("TST-S21-1", async (rec) => {
  const w = rec.world("2026-05-20");
  try {
    await w.company();
    await w.setup(`Enter opening balance: Cash ${rs(5_000_000)} as at ${d("2026-03-31")} (past-month confirm given)`, "POST", "/opening-balances",
      { businessId: w.businessId, asAt: "2026-03-31", lines: [{ account: "CASH", debitPaise: 5_000_000, creditPaise: 0 }], ...C });
    w.journalsSince(0, "Opening balance entry");
    const apr = await w.read(`Run Cash Flow for April 2026 (${d("2026-04-01")} to ${d("2026-04-30")})`, `/reports/cash-flow?businessId=${w.businessId}&from=2026-04-01&to=2026-04-30`);
    recordCashFlow(rec, "Cash Flow April 2026", apr);
    rec.got("Does the opening cash show on a 'received from customers' line?", JSON.stringify(apr.sections).includes("customers") ? "A customers line is present (see table)" : "No customers line");
    const mar = await w.read(`For comparison, run Cash Flow for March 2026 (${d("2026-03-01")} to ${d("2026-03-31")})`, `/reports/cash-flow?businessId=${w.businessId}&from=2026-03-01&to=2026-03-31`);
    recordCashFlow(rec, "Cash Flow March 2026 (the month of the opening date)", mar);
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// The October 2025 world, replayed through the HTTP routes (same events as the October acceptance run)
// ---------------------------------------------------------------------------------------------
const OCT_STATEMENT = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "03/10/25,CASH DEPOSIT-FAIR,,03/10/25,,\"12,000.00\",\"62,000.00\"",
  "08/10/25,NEFT CR-RAMAN BOOKS,UTR123,08/10/25,,\"23,600.00\",\"85,600.00\"",
  "20/10/25,UPI-PRINTING HOUSE,UPI-20OCT,20/10/25,\"1,180.00\",,\"84,420.00\"",
  "31/10/25,CHGS INCL GST,,31/10/25,354.00,,\"84,066.00\"",
].join("\r\n");

const RS = (rupees: number): number => rupees * 100;

/** Builds the whole October 2025 month (events 1-23) through the routes. "Today" is 31 Oct 2025. */
async function buildOctober(w: World): Promise<{ hdfc: string; cashAccount: string }> {
  await w.company("Demo Books");
  await w.setup("Add the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
  const raman = await w.customer("Raman Books");
  const sunrise = await w.customer("Sunrise School");
  const om = await w.supplier("Om Publishers");
  const printHub = await w.supplier("Print Hub");
  const novel = await w.item("Novel A", { trackStock: true });
  const notebook = await w.item("Notebook", { trackStock: true });
  await w.setup('Add expense account "Printing"', "POST", "/accounts", { companyId: w.companyId, code: "PRINTING", name: "Printing", type: "EXPENSE" });
  await w.setup('Add expense account "Bank Charges"', "POST", "/accounts", { companyId: w.companyId, code: "BANK_CHARGES", name: "Bank Charges", type: "EXPENSE" });
  const hdfc = await w.bank("HDFC Current");
  const project = (await w.setup('Create the project "Pune Book Fair" (20-22 Oct 2025), hosted by Sunrise School', "POST", "/projects",
    { companyId: w.companyId, customerId: sunrise, name: "Pune Book Fair", startsAt: "2025-10-20", endsAt: "2025-10-22" })).id;

  // Events 1-4 (1 Oct): opening cash and bank, Raman owes 5,900, we owe Om 3,000, opening stock.
  await w.setup(`Event 1: opening balances at ${d("2025-10-01")}: HDFC ${rs(RS(50_000))}, Cash ${rs(RS(20_000))}`, "POST", "/opening-balances",
    { businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] });
  const openRaman = (await w.setup(`Event 2: Raman Books owes ${rs(RS(5_900))} at ${d("2025-10-01")} (opening balance)`, "POST", "/opening-customer-balances",
    { businessId: w.businessId, customerId: raman, asAt: "2025-10-01", amountPaise: RS(5_900), incomePaise: 0 })).id;
  const openOm = (await w.setup(`Event 3: we owe Om Publishers ${rs(RS(3_000))} at ${d("2025-10-01")} (opening balance)`, "POST", "/opening-supplier-balances",
    { businessId: w.businessId, supplierId: om, asAt: "2025-10-01", amountPaise: RS(3_000) })).id;
  await w.setup(`Event 4: opening stock, 150 Novel A at ${rs(RS(100))} each`, "POST", "/inventory/movements",
    { itemId: novel, movementType: "OPENING", quantity: 150, unitCostPaise: RS(100), businessId: w.businessId, occurredOn: "2025-10-01" });

  // Events 5-7
  await w.setup(`Event 5: invoice INV-001 to Raman Books on credit, 118 Novel A at ${rs(RS(200))}, ${d("2025-10-02")}`, "POST", "/invoices", {
    id: "inv-001", businessId: w.businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0,
    lines: [{ itemId: novel, description: "Novel A", quantity: 118, unitPricePaise: RS(200) }],
  });
  await w.setup("Finalise INV-001", "POST", "/invoices/inv-001/finalize", {});
  await w.setup(`Event 6: project cash banked, ${rs(RS(12_000))} moved from Cash to HDFC on ${d("2025-10-03")}`, "POST", "/internal-transfers",
    { businessId: w.businessId, date: "2025-10-03", fromAccount: "CASH", toAccount: hdfc, amountPaise: RS(12_000), memo: "Fair cash banked" });
  await w.setup(`Event 7: the opening balance owed to Om Publishers paid in cash, ${rs(RS(3_000))}, ${d("2025-10-06")}`, "POST", `/opening-supplier-balances/${openOm}/settlements`,
    { amountPaise: RS(3_000), paidOn: "2025-10-06", moneyAccount: "CASH" });

  // The HDFC statement arrives; its lines feed events 8, 13 and 23.
  const file = { fileName: "hdfc-oct.csv", contentBase64: Buffer.from(OCT_STATEMENT, "utf8").toString("base64") };
  const inspected = await w.setup("Read the HDFC October bank statement file (4 lines)", "POST", "/bank-statements/inspect", file);
  await w.setup("Load the HDFC October statement into the bank feed", "POST", "/bank-statements/commit",
    { ...file, companyId: w.companyId, accountCode: hdfc, businessId: w.businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" });
  const lineOn = async (date: string): Promise<string> => {
    const q = await w.read(`Open the bank feed for HDFC (to find the ${d(date)} line)`, `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}`);
    return (q.lines as any[]).find((x) => x.line.txnDate === date).line.id as string;
  };
  await w.setup(`Event 8: the ${rs(RS(23_600))} NEFT of ${d("2025-10-08")} matched to INV-001 as its payment`, "POST", `/bank-feed/lines/${await lineOn("2025-10-08")}/match`,
    { documents: [{ kind: "INVOICE", id: "inv-001", amountPaise: RS(23_600) }], paymentMode: "NEFT", confirm: true });

  // Events 9-12
  const pb001 = (await w.setup(`Event 9: bill PB-001 from Om Publishers on credit, 120 Novel A at ${rs(RS(150))}, ${d("2025-10-10")}`, "POST", "/purchase-bills", {
    businessId: w.businessId, supplierId: om, number: "PB-001", billDate: "2025-10-10", paymentAccount: "PAYABLES",
    lines: [{ itemId: novel, description: "Novel A", quantity: 120, unitPricePaise: RS(150) }],
  })).id;
  await w.setup("Finalise PB-001", "POST", `/purchase-bills/${pb001}/finalize`, {});
  await w.setup(`Event 10: PB-001 paid by HDFC cheque ${rs(RS(18_000))} on ${d("2025-10-15")}`, "POST", "/supplier-payments",
    { billId: pb001, amountPaise: RS(18_000), paidOn: "2025-10-15", moneyAccount: hdfc, paymentMode: "CHEQUE", paymentReference: "CHQ 000451" });
  const pb002 = (await w.setup(`Event 11: bill PB-002 from Print Hub paid in cash, 100 Notebooks at ${rs(RS(25))} plus 18% GST, ${d("2025-10-16")}`, "POST", "/purchase-bills", {
    businessId: w.businessId, supplierId: printHub, number: "PB-002", billDate: "2025-10-16", paymentAccount: "CASH", moneyAccount: "CASH",
    taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 100, unitPricePaise: RS(25) }],
  })).id;
  await w.setup("Finalise PB-002", "POST", `/purchase-bills/${pb002}/finalize`, {});
  const pr001 = (await w.setup(`Event 12: purchase return PR-001, 10 Novel A at ${rs(RS(150))} back to Om, ${d("2025-10-18")}`, "POST", "/purchase-returns", {
    billId: pb001, reason: "Damaged copies", returnDate: "2025-10-18", lines: [{ itemId: novel, description: "Novel A", quantity: 10, unitPricePaise: RS(150) }],
  })).id;
  await w.setup("Finalise PR-001", "POST", `/purchase-returns/${pr001}/finalize`, {});

  // Events 13-21
  await w.setup(`Event 13: the ${rs(RS(1_180))} UPI payment of ${d("2025-10-20")} added as Printing ${rs(RS(1_000))} plus GST ${rs(RS(180))}`, "POST", `/bank-feed/lines/${await lineOn("2025-10-20")}/add`, {
    splits: [{ accountCode: "PRINTING", amountPaise: RS(1_000) }, { accountCode: "INPUT_CGST", amountPaise: RS(90) }, { accountCode: "INPUT_SGST", amountPaise: RS(90) }],
    partyName: "Printing House", paymentMode: "UPI", confirm: true,
  });
  await w.setup(`Event 14: project cash sale INV-002, 30 Novel A at ${rs(RS(200))}, ${d("2025-10-21")}`, "POST", "/invoices", {
    id: "inv-002", businessId: w.businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId: project,
    invoiceDate: "2025-10-21", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 30, unitPricePaise: RS(200) }],
  });
  await w.setup("Finalise INV-002", "POST", "/invoices/inv-002/finalize", {});
  await w.setup(`Event 15: project cash sale INV-003, 50 Notebooks at ${rs(RS(40))} plus 18% GST, ${d("2025-10-21")}`, "POST", "/invoices", {
    id: "inv-003", businessId: w.businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId: project,
    invoiceDate: "2025-10-21", taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 50, unitPricePaise: RS(40) }],
  });
  await w.setup("Finalise INV-003", "POST", "/invoices/inv-003/finalize", {});
  const exp = (await w.setup(`Event 16: project stall rent paid in cash ${rs(RS(2_000))} plus 18% GST, ${d("2025-10-21")}`, "POST", "/expenses", {
    businessId: w.businessId, number: "EXP-001", expenseDate: "2025-10-21", description: "Fair stall rent", amountPaise: RS(2_000),
    paymentAccount: "CASH", moneyAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800, projectId: project,
  })).id;
  await w.setup("Finalise the stall rent expense", "POST", `/expenses/${exp}/finalize`, {});
  await w.setup(`Event 17: 5 Novel A returned on INV-002 and ${rs(RS(1_000))} given back in cash, ${d("2025-10-22")} (credit note and refund together)`, "POST", "/credit-notes/return-and-refund", {
    invoiceId: "inv-002", reason: "Customer returned 5 books", noteDate: "2025-10-22", paymentAccount: "CASH", moneyAccount: "CASH",
    lines: [{ itemId: novel, description: "Novel A", quantity: 5, unitPricePaise: RS(200) }],
  });
  await w.setup(`Event 18: INV-004 to Sunrise School on credit, 20 Novel A at ${rs(RS(250))}, ${d("2025-10-22")}`, "POST", "/invoices", {
    id: "inv-004", businessId: w.businessId, customerId: sunrise, paymentAccount: "RECEIVABLES", projectId: project,
    invoiceDate: "2025-10-22", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 20, unitPricePaise: RS(250) }],
  });
  await w.setup("Finalise INV-004", "POST", "/invoices/inv-004/finalize", {});
  await w.setup(`Event 19: Om Publishers refunds the PR-001 credit in cash, ${rs(RS(1_500))}, ${d("2025-10-24")}`, "POST", `/purchase-returns/${pr001}/refunds`,
    { amountPaise: RS(1_500), refundedOn: "2025-10-24", moneyAccount: "CASH" });
  const pay = (await w.setup(`Event 20: Sunrise School pays INV-004 ${rs(RS(5_000))} in cash on ${d("2025-10-25")} (recorded in error)`, "POST", "/invoices/inv-004/payments",
    { amountPaise: RS(5_000), paidOn: "2025-10-25", moneyAccount: "CASH" })).id;
  await w.setup(`Event 21: Raman pays his opening balance ${rs(RS(5_900))} by cheque into HDFC, ${d("2025-10-28")}`, "POST", `/opening-customer-balances/${openRaman}/receipts`,
    { amountPaise: RS(5_900), receivedOn: "2025-10-28", moneyAccount: hdfc, paymentMode: "CHEQUE" });

  // Events 22-23 (31 Oct)
  await w.setup(`Event 22: the ${d("2025-10-25")} payment of ${rs(RS(5_000))} cancelled by reversal (today is ${d("2025-10-31")})`, "POST", `/payments/${pay}/cancel`, { reason: "Recorded in error" });
  await w.setup(`Event 23: the ${rs(RS(354))} bank charges of ${d("2025-10-31")} added as Bank Charges ${rs(RS(300))} plus GST ${rs(RS(54))}`, "POST", `/bank-feed/lines/${await lineOn("2025-10-31")}/add`, {
    splits: [{ accountCode: "BANK_CHARGES", amountPaise: RS(300) }, { accountCode: "INPUT_CGST", amountPaise: RS(27) }, { accountCode: "INPUT_SGST", amountPaise: RS(27) }],
    partyName: "HDFC Bank", confirm: true,
  });
  return { hdfc, cashAccount: "CASH" };
}

// ---------------------------------------------------------------------------------------------
// TST-R13-1  Cash Flow Statement, October 2025
// ---------------------------------------------------------------------------------------------
card("TST-R13-1", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    await buildOctober(w);
    const cf = await w.read(`Run Cash Flow for ${d("2025-10-01")} to ${d("2025-10-31")} on the October world`, `/reports/cash-flow?businessId=${w.businessId}&from=2025-10-01&to=2025-10-31`);
    recordCashFlow(rec, "Cash Flow October 2025", cf);
    const tb = await w.read("For the tie-out, open the trial balance at 31 Oct 2025", `/reports/trial-balance?businessId=${w.businessId}&asAtDate=2025-10-31`);
    rec.table("Cash and bank accounts in the trial balance at 31 Oct 2025", ["Account", "Debit", "Credit"],
      (tb as any[]).filter((r) => r.account === "CASH" || String(r.account).startsWith("BANK_") && r.account !== "BANK_CHARGES").map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]));
    const hdfc = await w.read("Open the HDFC register (to compare its closing balance)", `/bank-accounts/BANK_HDFC_CURRENT/register?companyId=${w.companyId}`);
    rec.got("HDFC register closing balance", rs(hdfc.closingBalancePaise));
    const cash = await w.read("Open the Cash register (to compare its closing balance)", `/bank-accounts/CASH/register?companyId=${w.companyId}`);
    rec.got("Cash register closing balance", rs(cash.closingBalancePaise));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// TST-R13-2  Cash Flow with all three sections
// ---------------------------------------------------------------------------------------------
card("TST-R13-2", async (rec) => {
  const w = rec.world("2025-10-20");
  try {
    await w.company("Demo Books");
    const hdfc = await w.bank("HDFC Current");
    const cust = await w.customer("Walk-in Customer");
    const sup = await w.supplier("Stock Supplier");
    await w.setup(`Opening balances at ${d("2025-10-01")}: Cash ${rs(RS(20_000))}, HDFC ${rs(RS(50_000))}`, "POST", "/opening-balances",
      { businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] });
    await invoice(w, cust, RS(1_000), "2025-09-15", { cash: "CASH", beforeOpening: true }, `cash sale of ${rs(RS(1_000))} dated ${d("2025-09-15")} (before the period: part of the opening cash)`);
    await invoice(w, cust, RS(10_000), "2025-10-03", { cash: "CASH", gst: true });
    const credit = await invoice(w, cust, RS(5_000), "2025-10-05", { gst: true });
    await w.setup(`Customer pays the ${rs(RS(5_900))} credit sale into HDFC on ${d("2025-10-08")}`, "POST", `/invoices/${credit}/payments`, { amountPaise: RS(5_900), paidOn: "2025-10-08", moneyAccount: hdfc });
    const b = await bill(w, sup, RS(3_000), "2025-10-10");
    await w.setup(`Pay the ${rs(RS(3_000))} supplier bill from HDFC on ${d("2025-10-12")}`, "POST", "/supplier-payments", { billId: b, amountPaise: RS(3_000), paidOn: "2025-10-12", moneyAccount: hdfc });
    const gstExp = await expense(w, RS(1_000), "2025-10-14", true, "Office expense");
    await expense(w, RS(400), "2025-10-15", false, "Small expense");
    await w.setup(`Capital put in: ${rs(RS(25_000))} received into HDFC on ${d("2025-10-16")}`, "POST", "/vouchers",
      { kind: "RECEIPT", businessId: w.businessId, date: "2025-10-16", moneyAccount: hdfc, lines: [{ account: "CAPITAL", amountPaise: RS(25_000), description: "Capital introduced" }], partyName: "Owner" });
    await w.setup(`Loan taken: ${rs(RS(40_000))} received into HDFC on ${d("2025-10-17")}`, "POST", "/vouchers",
      { kind: "RECEIPT", businessId: w.businessId, date: "2025-10-17", moneyAccount: hdfc, lines: [{ account: "LOANS", amountPaise: RS(40_000), description: "Loan received" }], partyName: "Lender" });
    await transfer(w, "CASH", hdfc, RS(2_000), "2025-10-18", "cash banked: not a flow");
    await w.setup(`Cancel the ${d("2025-10-14")} expense (today is ${d("2025-10-20")})`, "POST", `/expenses/${gstExp}/cancel`, { reason: "Recorded in error" });

    w.moveToday("2025-10-31");
    await w.setup('Add the asset account "Furniture"', "POST", "/accounts", { companyId: w.companyId, code: "FURNITURE", name: "Furniture", type: "ASSET" });
    await w.setup('Mark "Furniture" as an Investing account', "PUT", "/chart-accounts/FURNITURE/cash-flow-section", { section: "INVESTING" });
    await w.setup(`Furniture bought: ${rs(RS(7_000))} paid from HDFC on ${d("2025-10-21")}`, "POST", "/vouchers",
      { kind: "PAYMENT", businessId: w.businessId, date: "2025-10-21", moneyAccount: hdfc, lines: [{ account: "FURNITURE", amountPaise: RS(7_000), description: "Furniture" }], partyName: "Furniture shop" });
    const od = (await w.setup('Add the bank account "HDFC OD" (overdraft, not part of cash)', "POST", "/bank-accounts",
      { companyId: w.companyId, name: "HDFC OD", kind: "OVERDRAFT", partOfCashManagement: false })).bankAccount.code as string;
    await w.setup('Mark "HDFC OD" as a Financing account', "PUT", `/chart-accounts/${od}/cash-flow-section`, { section: "FINANCING" });
    const drawn = await transfer(w, od, hdfc, RS(10_000), "2025-10-22", "overdraft drawn");
    rec.got("Overdraft draw (transfer from the overdraft account into HDFC)", said(drawn));

    const oct = await w.read(`Run Cash Flow for ${d("2025-10-01")} to ${d("2025-10-31")}`, `/reports/cash-flow?businessId=${w.businessId}&from=2025-10-01&to=2025-10-31`);
    recordCashFlow(rec, "Cash Flow October 2025", oct);
    const nov = await w.read(`Run Cash Flow for November 2025 (${d("2025-11-01")} to ${d("2025-11-30")}) to see what it opens with`, `/reports/cash-flow?businessId=${w.businessId}&from=2025-11-01&to=2025-11-30`);
    recordCashFlow(rec, "Cash Flow November 2025", nov);
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// TST-R13-3  Cancelled receipt, transfers and GST inside the document
// ---------------------------------------------------------------------------------------------
card("TST-R13-3", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    await w.company("Demo Books");
    const hdfc = await w.bank("HDFC Current");
    const cust = await w.customer("Sunrise School");
    await w.setup(`Opening balances at ${d("2025-10-01")}: Cash ${rs(RS(20_000))}, HDFC ${rs(RS(50_000))}`, "POST", "/opening-balances",
      { businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] });
    await transfer(w, "CASH", hdfc, RS(12_000), "2025-10-03", "the 12,000 moved Cash to HDFC");
    const inv = await invoice(w, cust, RS(5_000), "2025-10-10");
    const pay = (await w.setup(`Customer pays ${rs(RS(5_000))} in cash on ${d("2025-10-25")}`, "POST", `/invoices/${inv}/payments`, { amountPaise: RS(5_000), paidOn: "2025-10-25", moneyAccount: "CASH" })).id;
    await expense(w, RS(1_000), "2025-10-21", true, "Printing");

    const before = await w.read(`Run Cash Flow for ${d("2025-10-01")} to ${d("2025-10-30")} (the day before the cancellation)`, `/reports/cash-flow?businessId=${w.businessId}&from=2025-10-01&to=2025-10-30`);
    recordCashFlow(rec, "Cash Flow 1 to 30 Oct (before the cancellation)", before);

    const m = w.entryCount();
    await w.setup(`Cancel the ${rs(RS(5_000))} payment on ${d("2025-10-31")}`, "POST", `/payments/${pay}/cancel`, { reason: "Recorded in error" });
    w.journalsSince(m, "Cancellation of the payment");

    const oct = await w.read(`Run Cash Flow for ${d("2025-10-01")} to ${d("2025-10-31")}`, `/reports/cash-flow?businessId=${w.businessId}&from=2025-10-01&to=2025-10-31`);
    recordCashFlow(rec, "Cash Flow October 2025 (after the cancellation)", oct);
    const all = [...(oct.sections.operating ?? []), ...(oct.sections.investing ?? []), ...(oct.sections.financing ?? [])] as any[];
    rec.got("Any line mentioning the transfer, Internal Transfer or GST?", all.filter((l) => /transfer|gst|tax/i.test(String(l.label))).map((l) => l.label).join(", ") || "None");

    // Overdraft: not cash unless marked; drawing on it shows in Financing.
    const od = (await w.setup('Add the bank account "HDFC OD" (overdraft, NOT marked as part of cash)', "POST", "/bank-accounts",
      { companyId: w.companyId, name: "HDFC OD", kind: "OVERDRAFT", partOfCashManagement: false })).bankAccount.code as string;
    const drawn = await transfer(w, od, hdfc, RS(10_000), "2025-10-28", "overdraft drawn");
    rec.got("Overdraft draw (not marked as cash)", said(drawn));
    const withOd = await w.read(`Run Cash Flow for ${d("2025-10-01")} to ${d("2025-10-31")} after drawing ${rs(RS(10_000))} on the overdraft`, `/reports/cash-flow?businessId=${w.businessId}&from=2025-10-01&to=2025-10-31`);
    recordCashFlow(rec, "Cash Flow October 2025 with the overdraft drawn (overdraft not cash)", withOd);
  } finally {
    await w.close();
  }

  // The same overdraft draw, but with the overdraft account marked as part of cash.
  const w2 = rec.world("2025-10-31");
  try {
    await w2.company("Demo Books");
    const hdfc = await w2.bank("HDFC Current");
    await w2.setup(`Opening balance at ${d("2025-10-01")}: HDFC ${rs(RS(50_000))}`, "POST", "/opening-balances",
      { businessId: w2.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }] });
    const od = (await w2.setup('Add the bank account "HDFC OD" (overdraft, MARKED as part of cash)', "POST", "/bank-accounts",
      { companyId: w2.companyId, name: "HDFC OD", kind: "OVERDRAFT", partOfCashManagement: true })).bankAccount.code as string;
    const drawn = await transfer(w2, od, hdfc, RS(10_000), "2025-10-28", "overdraft drawn");
    rec.got("Overdraft draw (marked as cash)", said(drawn));
    const marked = await w2.read(`Run Cash Flow for ${d("2025-10-01")} to ${d("2025-10-31")} with the overdraft marked as cash`, `/reports/cash-flow?businessId=${w2.businessId}&from=2025-10-01&to=2025-10-31`);
    recordCashFlow(rec, "Cash Flow October 2025 with the overdraft marked as cash", marked);
  } finally {
    await w2.close();
  }

  // The earlier-month question: a payment received in September and cancelled in October.
  const w3 = rec.world("2025-10-31");
  try {
    await w3.company("Demo Books");
    const cust = await w3.customer("Sunrise School");
    await w3.setup(`Opening balance at ${d("2025-09-01")}: Cash ${rs(RS(20_000))}`, "POST", "/opening-balances",
      { businessId: w3.businessId, asAt: "2025-09-01", lines: [{ account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }], ...C });
    const inv = await invoice(w3, cust, RS(5_000), "2025-09-10");
    const pay = (await w3.setup(`Customer pays ${rs(RS(5_000))} in cash on ${d("2025-09-25")} (past-month confirm given)`, "POST", `/invoices/${inv}/payments`,
      { amountPaise: RS(5_000), paidOn: "2025-09-25", moneyAccount: "CASH", ...C })).id;
    await w3.setup(`Cancel that payment on ${d("2025-10-31")}`, "POST", `/payments/${pay}/cancel`, { reason: "Recorded in error" });
    const sep = await w3.read(`Run Cash Flow for September 2025 (the month the payment was received)`, `/reports/cash-flow?businessId=${w3.businessId}&from=2025-09-01&to=2025-09-30`);
    recordCashFlow(rec, "Variation: payment received in Sept, cancelled in Oct - Cash Flow September 2025", sep);
    const oct = await w3.read(`Run Cash Flow for October 2025 (the month it was cancelled)`, `/reports/cash-flow?businessId=${w3.businessId}&from=2025-10-01&to=2025-10-31`);
    recordCashFlow(rec, "Variation: payment received in Sept, cancelled in Oct - Cash Flow October 2025", oct);
  } finally {
    await w3.close();
  }
});

// ---------------------------------------------------------------------------------------------
// TST-F2-1 / F2-2 / F2-3  Cash-basis P&L against accrual
// ---------------------------------------------------------------------------------------------
interface F2World { w: World; customerId: string; supplierId: string; goodsId: string; stockId: string; freightId: string }

/** The owner's small world: 30 books on hand at Rs 600 each, one customer, one supplier. */
async function f2World(rec: Recorder, today: string): Promise<F2World> {
  const w = rec.world(today);
  await w.company();
  const customerId = await w.customer("Greenfield School");
  const supplierId = await w.supplier("Paper Supplier");
  const goodsId = await w.item("Books", { trackStock: true });
  const stockId = await w.item("Stock bought", { trackStock: true });
  const freightId = await w.item("Freight", { unit: "job", trackStock: false });
  await w.setup(`Opening stock: 30 books at ${rs(60_000)} each`, "POST", "/inventory/movements",
    { itemId: goodsId, movementType: "OPENING", quantity: 30, unitCostPaise: 60_000, businessId: w.businessId, occurredOn: "2026-01-01", ...C });
  return { w, customerId, supplierId, goodsId, stockId, freightId };
}

/** Invoice 10 Jan: 10 books x Rs 1,000 + 18% GST (CGST/SGST). Cost of the 10 books is Rs 6,000. */
async function f2Invoice(f: F2World, paidAtOnce = false): Promise<string> {
  const label = `${paidAtOnce ? "paid-at-once (cash) " : ""}invoice dated ${d("2026-01-10")}: 10 books x ${rs(100_000)} = ${rs(1_000_000)} plus 18% GST`;
  const inv = await f.w.setup(`Create the ${label}`, "POST", "/invoices", {
    businessId: f.w.businessId, customerId: f.customerId, invoiceDate: "2026-01-10",
    paymentAccount: paidAtOnce ? "CASH" : "RECEIVABLES", ...(paidAtOnce ? { moneyAccount: "CASH" } : {}),
    taxType: "CGST_SGST", taxRateBasisPoints: 1800,
    lines: [{ itemId: f.goodsId, description: "Books", quantity: 10, unitPricePaise: 100_000 }],
  });
  await f.w.setup(`Finalise the ${label}`, "POST", `/invoices/${inv.id}/finalize`, C);
  return inv.id as string;
}

/** Bill 12 Jan: stock 5,000 + freight 1,000 + IGST 18% 1,080 = 7,080. */
async function f2Bill(f: F2World): Promise<string> {
  const text = `bill dated ${d("2026-01-12")}: stock ${rs(500_000)} + freight ${rs(100_000)} + IGST 18% = ${rs(708_000)}`;
  const b = await f.w.setup(`Create the ${text}`, "POST", "/purchase-bills", {
    businessId: f.w.businessId, supplierId: f.supplierId, number: "PB-F2", billDate: "2026-01-12", paymentAccount: "PAYABLES",
    taxType: "IGST", taxRateBasisPoints: 1800,
    lines: [{ itemId: f.stockId, description: "Stock", quantity: 1, unitPricePaise: 500_000 }, { itemId: f.freightId, description: "Freight", quantity: 1, unitPricePaise: 100_000 }],
  });
  await f.w.setup(`Finalise the ${text}`, "POST", `/purchase-bills/${b.id}/finalize`, C);
  return b.id as string;
}

async function payCustomer(f: F2World, invoiceId: string, amountPaise: number, on: string): Promise<CallResult> {
  return f.w.step(`Customer pays ${rs(amountPaise)} on ${d(on)} (past-month confirm given)`, "POST", `/invoices/${invoiceId}/payments`, { amountPaise, paidOn: on, moneyAccount: "CASH", ...C });
}
async function paySupplier(f: F2World, billId: string, amountPaise: number, on: string): Promise<CallResult> {
  return f.w.step(`We pay the supplier ${rs(amountPaise)} on ${d(on)} (past-month confirm given)`, "POST", "/supplier-payments", { billId, amountPaise, paidOn: on, moneyAccount: "CASH", ...C });
}

/** The P&L on both bases for the period, plus what is still owed each way. */
async function f2Report(rec: Recorder, f: F2World, label: string, from: string, to: string, withCashView = false): Promise<void> {
  const w = f.w;
  for (const basis of ["ACCRUAL", "CASH"] as const) {
    const pnl = await w.read(`Run the Profit and Loss for ${d(from)} to ${d(to)} on the ${basis.toLowerCase()} basis`,
      `/reports/profit-and-loss?businessId=${w.businessId}&fromDate=${from}&toDate=${to}&basis=${basis}`);
    recordPnl(rec, `${label} - ${basis === "CASH" ? "CASH" : "ACCRUAL"} basis`, pnl);
  }
  const recv = await w.read("Open the receivables list (still owed by customers)", `/reports/receivables?businessId=${w.businessId}`);
  rec.got(`${label} - still owed by customers`, rs((recv as any[]).reduce((t, r) => t + r.outstandingPaise, 0)));
  const pay = await w.read("Open the payables list (still owed to suppliers)", `/reports/payables?businessId=${w.businessId}`);
  rec.got(`${label} - still owed to suppliers`, rs((pay as any[]).reduce((t, r) => t + r.outstandingPaise, 0)));
  if (withCashView) {
    // No route shows what the cash view recognises on balance-sheet accounts, so this part reads the repository.
    const rows = new Map<string, number>();
    for (const r of w.r.deriveCashView({ fromDate: from, toDate: to }).recognitions) {
      const key = `${r.account} ${r.documentType}`;
      rows.set(key, (rows.get(key) ?? 0) + r.amountPaise);
    }
    rec.table(`${label} - what the cash view recognises, by account and by the document it comes from`, ["Account", "From", "Cash view recognises"],
      [...rows.entries()].map(([k, v]) => { const [account, doc] = k.split(" "); return [String(account), String(doc), rs(v)]; }));
    const tb = await w.read("Open the trial balance (the accrual ledger)", `/reports/trial-balance?businessId=${w.businessId}`);
    const ledgerNet = (a: string): number => { const r = (tb as any[]).find((x) => x.account === a); return r === undefined ? 0 : r.debitPaise - r.creditPaise; };
    rec.table(`${label} - the accrual ledger for the same accounts (debit positive, credit negative)`, ["Account", "Ledger net"],
      ["SALES", "OUTPUT_CGST", "OUTPUT_SGST", "COGS", "EXPENSE", "INVENTORY", "INPUT_IGST", "RECEIVABLES", "PAYABLES"].map((a) => [a, rs(ledgerNet(a))]));
  }
}

card("TST-F2-1", async (rec) => {
  const f = await f2World(rec, "2026-01-31");
  try {
    rec.how("API + repository (no route for what the cash view recognises on stock and GST-claimable accounts)");
    const inv = await f2Invoice(f);
    const m = f.w.entryCount();
    const b = await f2Bill(f);
    f.w.journalsSince(m, "Bill journal");
    await payCustomer(f, inv, 590_000, "2026-01-20");
    await paySupplier(f, b, 354_000, "2026-01-21");
    await f2Report(rec, f, "January 2026", "2026-01-01", "2026-01-31", true);
    rec.note("Figures are recorded as the app gives them so you can work your own. The GST on sales is shown as one figure on the P&L; the CGST / SGST split is in the table (cash view side).");
  } finally {
    await f.w.close();
  }
});

card("TST-F2-2", async (rec) => {
  // (a) Pay both in full.
  const a = await f2World(rec, "2026-01-31");
  try {
    const inv = await f2Invoice(a);
    const b = await f2Bill(a);
    await payCustomer(a, inv, 1_180_000, "2026-01-20");
    await paySupplier(a, b, 708_000, "2026-01-20");
    await f2Report(rec, a, "A: customer and supplier both paid in full", "2026-01-01", "2026-01-31");
  } finally {
    await a.w.close();
  }
  // (b) Supplier paid in full, customer nothing.
  const bw = await f2World(rec, "2026-01-31");
  try {
    await f2Invoice(bw);
    const b = await f2Bill(bw);
    await paySupplier(bw, b, 708_000, "2026-01-20");
    await f2Report(rec, bw, "B: supplier paid in full, customer paid nothing", "2026-01-01", "2026-01-31");
  } finally {
    await bw.w.close();
  }
  // (c) A paid-at-once invoice cancelled on 15 Feb.
  const c = await f2World(rec, "2026-01-31");
  try {
    const inv = await f2Invoice(c, true);
    c.w.moveToday("2026-02-15");
    const m = c.w.entryCount();
    await c.w.setup(`Cancel the paid-at-once invoice on ${d("2026-02-15")}`, "POST", `/invoices/${inv}/cancel`, { reason: "Cancelled" });
    c.w.journalsSince(m, "Cancellation of the paid-at-once invoice");
    await f2Report(rec, c, "C: paid-at-once invoice, January", "2026-01-01", "2026-01-31");
    await f2Report(rec, c, "C: paid-at-once invoice, February", "2026-02-01", "2026-02-28");
    await f2Report(rec, c, "C: paid-at-once invoice, whole period", "2026-01-01", "2026-02-28");
  } finally {
    await c.w.close();
  }
});

card("TST-F2-3", async (rec) => {
  // The app's own clock is set to 7 pm UTC on 31 Jan 2026 = 00:30 on 1 Feb in India. Only Date is faked.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-01-31T19:00:00Z"));
  let f: F2World | undefined;
  try {
    f = await f2World(rec, "2026-02-01");
    const w = f.w;
    rec.note("The app's clock was set to 7 pm UTC on 31 Jan 2026 for this card, which is 00:30 on 1 Feb 2026 in India. Payments with no date field are stamped with that moment.");
    const cashPnl = async (title: string, from: string, to: string): Promise<void> => {
      const pnl = await w.read(`Run the cash Profit and Loss for ${d(from)} to ${d(to)}`, `/reports/profit-and-loss?businessId=${w.businessId}&fromDate=${from}&toDate=${to}&basis=CASH`);
      recordPnl(rec, title, pnl);
    };
    const paymentsList = async (title: string): Promise<void> => {
      const list = await w.read("Open the payments list", `/payments?companyId=${w.companyId}`);
      rec.table(title, ["Payment", "Amount", "Date as listed"], (list as any[]).map((p) => [String(p.number ?? p.id), rs(p.amountPaise), String(p.paidOn ?? p.paymentDate ?? p.date ?? p.paidAt ?? p.createdAt ?? "")]));
    };

    const invA = await f2Invoice(f);
    const mA = w.entryCount();
    const first = await w.step(`Enter a payment of ${rs(590_000)} with NO date, recorded at 00:30 on ${d("2026-02-01")} India time (7 pm UTC on ${d("2026-01-31")})`, "POST", `/invoices/${invA}/payments`, { amountPaise: 590_000, moneyAccount: "CASH", ...C });
    rec.got("Payment with no date", said(first));
    w.journalsSince(mA, "Payment with no date");
    await paymentsList("Payments after the undated payment");
    await cashPnl("Step 1 - cash P&L for January", "2026-01-01", "2026-01-31");
    await cashPnl("Step 1 - cash P&L for February", "2026-02-01", "2026-02-28");

    const mB = w.entryCount();
    const second = await w.step(`Enter a payment of ${rs(590_000)} at the same moment but with the date field set to ${d("2026-01-31")}`, "POST", `/invoices/${invA}/payments`, { amountPaise: 590_000, paidOn: "2026-01-31", moneyAccount: "CASH", ...C });
    rec.got("Payment with the date field set to 31 Jan", said(second));
    w.journalsSince(mB, "Payment with the date field set to 31 Jan");
    await paymentsList("Payments after the dated payment");
    await cashPnl("Step 2 - cash P&L for January", "2026-01-01", "2026-01-31");
    await cashPnl("Step 2 - cash P&L for February", "2026-02-01", "2026-02-28");

    // Step 3: stock recount, found and lost. Each is recorded dated 1 Feb, then the cash P&L is run again.
    const mF = w.entryCount();
    const found = await w.step(`Stock recount: 3 books FOUND, added at ${rs(60_000)} each on ${d("2026-02-01")}`, "POST", "/inventory/movements",
      { itemId: f.goodsId, movementType: "ADJUSTMENT", quantity: 3, unitCostPaise: 60_000, businessId: w.businessId, occurredOn: "2026-02-01", ...C });
    rec.got("Recount - books found", said(found));
    w.journalsSince(mF, "Recount: books found");
    const mL = w.entryCount();
    const lost = await w.step(`Stock recount: 2 books LOST, written down on ${d("2026-02-01")}`, "POST", "/inventory/write-downs",
      { itemId: f.goodsId, quantity: 2, occurredOn: "2026-02-01", reason: "Recount: lost", businessId: w.businessId, ...C });
    rec.got("Recount - books lost", said(lost));
    w.journalsSince(mL, "Recount: books lost");
    await cashPnl("Step 3 - cash P&L for February after the recount", "2026-02-01", "2026-02-28");
    const accr = await w.read(`For comparison, run the accrual Profit and Loss for ${d("2026-02-01")} to ${d("2026-02-28")}`, `/reports/profit-and-loss?businessId=${w.businessId}&fromDate=2026-02-01&toDate=2026-02-28&basis=ACCRUAL`);
    recordPnl(rec, "Step 3 - accrual P&L for February after the recount", accr);
    rec.note("The recount shows on the accrual P&L (a stock adjustment line) and on neither cash P&L figure, as the second table pair shows.");
  } finally {
    vi.useRealTimers();
    if (f !== undefined) await f.w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// File helpers for the export / import cards
// ---------------------------------------------------------------------------------------------

/** One download, recorded as a step, plus the file name the app suggests (Content-Disposition). */
async function fetchFile(w: World, text: string, url: string): Promise<{ ok: boolean; status: number; bytes: Buffer; contentType: string; fileName: string; message: string }> {
  const r = await w.download(text, url);
  const raw = await w.app.inject({ method: "GET", url }); // same GET again, only to read the headers and the refusal text
  const disposition = String(raw.headers["content-disposition"] ?? "");
  const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] ?? "(none)";
  let message = "";
  if (!r.ok) { try { const j = raw.json(); message = String(j.message ?? j.error); } catch { message = raw.body.slice(0, 300); } }
  return { ok: r.ok, status: r.status, bytes: r.bytes, contentType: r.contentType, fileName, message };
}

interface XlsxRead { sheetNames: string[]; rows: string[][]; types: string[][] }
/** Reads an .xlsx back with the installed xlsx library: every cell as text, and the cell type (n = number, s = text). */
function readXlsx(bytes: Uint8Array): XlsxRead {
  const wb = XLSX.read(bytes, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]!]!;
  const range = XLSX.utils.decode_range(sheet["!ref"] ?? "A1:A1");
  const rows: string[][] = [];
  const types: string[][] = [];
  for (let r = range.s.r; r <= range.e.r; r += 1) {
    const row: string[] = [];
    const typ: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c += 1) {
      const cell = sheet[XLSX.utils.encode_cell({ r, c })] as XLSX.CellObject | undefined;
      row.push(cell === undefined ? "" : String(cell.v));
      typ.push(cell === undefined ? "-" : String(cell.t));
    }
    rows.push(row);
    types.push(typ);
  }
  return { sheetNames: wb.SheetNames, rows, types };
}

/** Reads CSV text back into rows of text (quotes, commas and doubled quotes handled). */
function readCsv(bytes: Uint8Array): { bom: boolean; rows: string[][] } {
  let text = Buffer.from(bytes).toString("utf8");
  const bom = text.startsWith("\uFEFF");
  if (bom) text = text.slice(1);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\r" || ch === "\n") { if (ch === "\r" && text[i + 1] === "\n") i += 1; row.push(cell); cell = ""; rows.push(row); row = []; }
    else cell += ch;
  }
  if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
  return { bom, rows: rows.filter((r) => !(r.length === 1 && r[0] === "")) };
}

/** An in-memory .xlsx from rows of cells (numbers can carry a number format; `cellDates` writes real date cells). */
function makeXlsx(aoa: unknown[][], formats: Record<string, string> = {}, bookType: "xlsx" = "xlsx"): Buffer {
  const ws = XLSX.utils.aoa_to_sheet(aoa, { cellDates: true });
  for (const [ref, z] of Object.entries(formats)) (ws[ref] as XLSX.CellObject).z = z;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  return Buffer.from(XLSX.write(wb, { type: "buffer", bookType, cellDates: true }) as Buffer);
}
const b64 = (bytes: Uint8Array | string): string => Buffer.from(bytes as Uint8Array).toString("base64");

// ---------------------------------------------------------------------------------------------
// TST-Q16-1  .xlsx export and import
// ---------------------------------------------------------------------------------------------
card("TST-Q16-1", async (rec) => {
  const w = rec.world("2026-01-01");
  try {
    await w.company();
    await w.item("Atlas", { sellingPricePaise: 123_450 });
    await w.item('Pen, blue "fine"', { unit: "box", sellingPricePaise: 50 });
    await w.item("Mixed \u0158\u00F3", { sellingPricePaise: 1_000 });
    await w.setup('Create customer "Greenfield School" with phone 0099', "POST", "/customers", { companyId: w.companyId, name: "Greenfield School", phone: "0099" });
    await w.setup('Create customer "Hill Books" with phone 91 98', "POST", "/customers", { companyId: w.companyId, name: "Hill Books", phone: "91 98" });

    for (const dataset of ["items", "customers"] as const) {
      const x = await fetchFile(w, `Export ${dataset} as .xlsx`, `/exports/${dataset}?format=xlsx&companyId=${w.companyId}`);
      const c = await fetchFile(w, `Export ${dataset} as CSV`, `/exports/${dataset}?format=csv&companyId=${w.companyId}`);
      rec.got(`${dataset} .xlsx - content type`, x.contentType);
      rec.got(`${dataset} .xlsx - size`, `${x.bytes.length} bytes`);
      rec.got(`${dataset} .xlsx - file name the app suggests`, x.fileName);
      rec.got(`${dataset} CSV - content type`, c.contentType);
      rec.got(`${dataset} CSV - size`, `${c.bytes.length} bytes`);
      rec.got(`${dataset} CSV - file name the app suggests`, c.fileName);
      rec.file(`${dataset} as .xlsx`, x.fileName, x.bytes);
      rec.file(`${dataset} as CSV`, c.fileName, c.bytes);
      const xr = readXlsx(x.bytes);
      const cr = readCsv(c.bytes);
      rec.got(`${dataset} .xlsx - sheet names`, xr.sheetNames.join(", "));
      rec.got(`${dataset} CSV - starts with a byte-order mark?`, cr.bom ? "Yes" : "No");
      rec.table(`${dataset} read back from the .xlsx`, xr.rows[0]!, xr.rows.slice(1));
      rec.table(`${dataset} read back from the CSV`, cr.rows[0]!, cr.rows.slice(1));
      rec.table(`${dataset} .xlsx - cell type of each column in the first data row (n = number, s = text)`, xr.rows[0]!, xr.types.slice(1, 2));
      const same = (a: string, b: string): boolean => a === b || (a !== "" && b !== "" && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Number(a) === Number(b));
      const identical = xr.rows.length === cr.rows.length && xr.rows.every((r, i) => r.length === cr.rows[i]!.length && r.every((v, j) => v === cr.rows[i]![j]));
      const sameValues = xr.rows.length === cr.rows.length && xr.rows.every((r, i) => r.length === cr.rows[i]!.length && r.every((v, j) => same(v, cr.rows[i]![j]!)));
      rec.got(`${dataset} - same cells in the .xlsx and the CSV?`, identical ? "Yes, identical text" : sameValues ? "Same values; the .xlsx holds amounts as real numbers (1234.5) where the CSV text shows 1234.50" : "NO, they differ (see the two tables)");
    }

    // Import: cells exactly as stored.
    const inspect = async (label: string, fileName: string, bytes: Uint8Array): Promise<void> => {
      const res = await w.step(`Import: read the file "${fileName}" (${label})`, "POST", "/imports/inspect", { kind: "items", fileName, contentBase64: b64(bytes) });
      rec.got(`${label} - answer`, res.ok ? `Read as ${res.body.format}, ${res.body.rowCount} data row(s)` : said(res));
      if (res.ok) rec.table(`${label} - what the app read (spreadsheet row number, then the cells)`, ["Row", ...res.body.headers], res.body.sampleRows.map((r: any) => [r.rowNumber, ...r.cells]));
    };
    const cells = makeXlsx(
      [["Name", "Amount"], ["1234.56 formatted #,##0", 1234.56], ["a 12-digit reference number", 123456789012], ["1234.5 formatted 0.00", 1234.5], ["0.1 + 0.2 from a formula", 0.1 + 0.2], ["15 Apr 2026 (date cell)", new Date(Date.UTC(2026, 3, 15))]],
      { B2: "#,##0", B3: "General", B4: "0.00", B5: "General" },
    );
    await inspect("The five number and date cells", "cells.xlsx", cells);
    const gap = makeXlsx([["Name"], ["First"], [], ["Second"]]);
    await inspect("Two names with a blank row between", "gap.xlsx", gap);
    await inspect("A real .xlsx file named whatever.dat", "whatever.dat", cells);

    // And a real commit: the same kind of cells land as item prices exactly as stored.
    const items = makeXlsx(
      [["Name", "Unit", "Selling price"], ["Fmt Item", "each", 1234.56], ["TwoDec Item", "each", 1234.5], ["Noise Item", "each", 0.1 + 0.2]],
      { C2: "#,##0", C3: "0.00" },
    );
    const insp = await w.setup("Read the items .xlsx to get the suggested column map", "POST", "/imports/inspect", { kind: "items", fileName: "items-import.xlsx", contentBase64: b64(items) });
    rec.got("Items import file - format reported", insp.format);
    const commit = await w.step("Import the items .xlsx for real", "POST", "/imports/commit",
      { kind: "items", fileName: "items-import.xlsx", contentBase64: b64(items), columnMap: insp.suggestedColumnMap, companyId: w.companyId, dateFormat: "YYYY-MM-DD" });
    rec.got("Items import - answer", commit.ok ? `created ${commit.body.created}, skipped ${commit.body.skipped}, failed ${commit.body.failed}` : said(commit));
    const list = await w.read("Open the items list", `/items?companyId=${w.companyId}`);
    const arr = (Array.isArray(list) ? list : list.items ?? []) as any[];
    rec.table("Selling prices stored for the imported items", ["Item", "Selling price"], arr.filter((i) => /Item$/.test(i.name)).map((i) => [i.name, rs(i.sellingPricePaise)]));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// TST-Q16-2  .xlsx files that must be refused
// ---------------------------------------------------------------------------------------------
card("TST-Q16-2", async (rec) => {
  const w = rec.world("2026-01-01");
  try {
    await w.company();
    const refuse = async (label: string, text: string, fileName: string, bytes: Uint8Array): Promise<void> => {
      const before = w.entryCount();
      const res = await w.step(text, "POST", "/imports/inspect", { kind: "items", fileName, contentBase64: b64(bytes) });
      rec.got(label, res.ok ? `ACCEPTED, read as ${res.body.format}` : said(res));
      rec.got(`${label} - HTTP status`, res.status);
      rec.got(`${label} - journal entries posted`, w.entryCount() - before);
    };
    const withCell = (cell: XLSX.CellObject): Buffer => {
      const ws: XLSX.WorkSheet = { A1: { t: "s", v: "Name" }, B1: { t: "s", v: "Amount" }, A2: { t: "s", v: "A" }, B2: cell, "!ref": "A1:B2" };
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "S");
      return Buffer.from(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);
    };
    await refuse("A number of 1234567890123456", "Import a file with the number 1234567890123456 in a cell", "long-number.xlsx", withCell({ t: "n", v: 1234567890123456, z: "0" }));
    await refuse("A formula that was never calculated (=1+1)", "Import a file with a formula =1+1 that has no saved value", "formula.xlsx", withCell({ t: "n", f: "1+1" } as XLSX.CellObject));
    await refuse("A CSV renamed to .xlsx", "Rename a CSV file to .xlsx and import it", "renamed.xlsx", Buffer.from("Name,Unit\r\nA,each\r\n", "utf8"));
    await refuse("A damaged .xlsx (zip header only)", "Import a damaged .xlsx (only a zip header)", "damaged.xlsx", new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5]));
    await refuse("An empty .xlsx", "Import an empty file named .xlsx", "empty.xlsx", new Uint8Array(0));
    rec.note("The empty file is stopped by the route's own check of the request (no file content at all) before the .xlsx reader runs, so its message differs from the other four.");

    // A name beginning with "=": exported to CSV and to .xlsx.
    await w.setup('Create an item named "=SUM(A1)"', "POST", "/items", { companyId: w.companyId, name: "=SUM(A1)", unit: "each", trackStock: false });
    await w.setup('Create an item named "+plus" (another formula-looking start)', "POST", "/items", { companyId: w.companyId, name: "+plus", unit: "each", trackStock: false });
    const csv = await fetchFile(w, "Export items as CSV", `/exports/items?format=csv&companyId=${w.companyId}`);
    const xl = await fetchFile(w, "Export items as .xlsx", `/exports/items?format=xlsx&companyId=${w.companyId}`);
    rec.file("items CSV (names beginning = and +)", csv.fileName, csv.bytes);
    rec.file("items .xlsx (names beginning = and +)", xl.fileName, xl.bytes);
    const cr = readCsv(csv.bytes);
    const xr = readXlsx(xl.bytes);
    const nameCol = cr.rows[0]!.indexOf("Name");
    rec.table("The name cells as written in the CSV", ["Name cell (exactly as in the file)"], cr.rows.slice(1).map((r) => [r[nameCol] ?? ""]));
    rec.table("The name cells as written in the .xlsx", ["Name cell", "Cell type (s = text, f/n would be a formula or number)"], xr.rows.slice(1).map((r, i) => [r[nameCol] ?? "", xr.types[i + 1]![nameCol] ?? ""]));
    const sheet = XLSX.read(xl.bytes, { type: "array" });
    const anyFormula = Object.values(sheet.Sheets[sheet.SheetNames[0]!]!).some((c: any) => c !== null && typeof c === "object" && "f" in c);
    rec.got(".xlsx - does any cell hold a live formula?", anyFormula ? "YES" : "No, all inert");
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// PDF reading (no PDF library is installed, so this reads the file with node's own zlib:
// each page's content is unpacked and the text strings the page draws are collected in order)
// ---------------------------------------------------------------------------------------------
interface PdfFacts {
  pages: number;
  /** Names of the fonts embedded (subset prefix kept). */
  fonts: string[];
  /** Everything printed in the standard font, in order, one entry per text run. */
  runs: string[];
  /** For each run printed in an embedded font (Noto): how many glyphs it drew. */
  glyphRuns: number[];
  text: string;
}
function pdfFacts(pdf: Buffer): PdfFacts {
  const latin = pdf.toString("latin1");
  const contents: string[] = [];
  const start = /stream\r?\n/g;
  for (let m = start.exec(latin); m !== null; m = start.exec(latin)) {
    const from = m.index + m[0].length;
    const end = latin.indexOf("endstream", from);
    if (end < 0) break;
    const raw = pdf.subarray(from, end);
    let body: string | undefined;
    try { body = inflateSync(raw).toString("latin1"); } catch { body = raw.toString("latin1"); }
    if (/\bBT\b/.test(body) && /\bT[jJ]\b/.test(body)) contents.push(body);
    start.lastIndex = end + 9;
  }
  const runs: string[] = [];
  const glyphRuns: number[] = [];
  for (const content of contents) {
    for (const m of content.matchAll(/\[((?:[^\]]*))\]\s*TJ|<([0-9a-fA-F]+)>\s*Tj/g)) {
      const hex = m[2] !== undefined ? m[2] : [...(m[1] ?? "").matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => x[1] ?? "").join("");
      const decoded = Buffer.from(hex, "hex").toString("latin1");
      if (/^[\x20-\x7e\xa0-\xff]*$/.test(decoded)) runs.push(decoded);
      else glyphRuns.push(hex.length / 4);
    }
  }
  const fonts = [...new Set([...latin.matchAll(/\/BaseFont\s*\/([A-Za-z0-9+\-_]+)/g)].map((m) => m[1]!))];
  return { pages: (latin.match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length, fonts, runs, glyphRuns, text: runs.join(" | ") };
}
const amountsIn = (text: string): string[] => [...text.matchAll(/-?Rs [\d,]+(?:\.\d{2})?/g)].map((m) => m[0]);
const pageLineIn = (text: string): string => /Page \d+ of \d+/.exec(text)?.[0] ?? "(not found)";

/** What a downloaded report PDF carries, as one table row. */
function pdfSummaryRow(label: string, res: { status: number; contentType: string; bytes: Buffer; fileName: string }, f: PdfFacts, companyName: string): string[] {
  const periodRun = f.runs.find((r) => /^(Period:|As at)/.test(r)) ?? "(not found)";
  return [label, String(res.status), res.contentType, `${res.bytes.length} bytes`, res.fileName, String(f.pages), f.runs.includes(companyName) || f.text.includes(companyName) ? "Yes" : "No", periodRun, pageLineIn(f.text)];
}
const PDF_SUMMARY_COLS = ["Report", "HTTP", "Content type", "Size", "File name", "Pages", "Company name printed?", "Period / As-at line", "Page line"];

// ---------------------------------------------------------------------------------------------
// TST-Q16-3  PDF amounts, totals and layout
// ---------------------------------------------------------------------------------------------
card("TST-Q16-3", async (rec) => {
  const w = rec.world("2026-06-30");
  try {
    await w.company("Acme Books");
    const green = await w.customer("Greenfield School");
    const rupee = await w.customer("Shree \u20B95 Store");
    const atlas = await w.item("Atlas", { trackStock: true, sellingPricePaise: 123_450 });
    const piano = await w.item("Grand Piano", { sellingPricePaise: 123_456_750 });
    await w.setup(`Opening stock: 10 Atlas at ${rs(80_000)} each`, "POST", "/inventory/movements", { itemId: atlas, movementType: "OPENING", quantity: 10, unitCostPaise: 80_000, businessId: w.businessId, occurredOn: "2026-06-01", ...C });
    const inv = await w.setup(`Create the invoice for Greenfield School: 2 Atlas x ${rs(123_450)}`, "POST", "/invoices", {
      businessId: w.businessId, customerId: green, invoiceDate: "2026-06-15", paymentAccount: "RECEIVABLES",
      lines: [{ itemId: atlas, description: "Atlas", quantity: 2, unitPricePaise: 123_450 }],
    });
    await w.setup("Finalise that invoice", "POST", `/invoices/${inv.id}/finalize`, C);
    await w.setup(`Customer pays ${rs(100_000)} on ${d("2026-06-20")}`, "POST", `/invoices/${inv.id}/payments`, { amountPaise: 100_000, paidOn: "2026-06-20", moneyAccount: "CASH" });
    const cn = await w.setup(`Credit note of ${rs(1_200)} for Greenfield School (so its statement carries a negative amount)`, "POST", "/credit-notes",
      { invoiceId: inv.id, reason: "Goodwill", noteDate: "2026-06-22", lines: [{ description: "Goodwill", quantity: 1, unitPricePaise: 1_200 }] });
    await w.setup("Finalise the credit note", "POST", `/credit-notes/${cn.id ?? cn.creditNoteId}/finalize`, {});
    const inv2 = await w.setup(`Create an invoice for "Shree \u20B95 Store": 1 Grand Piano at ${rs(123_456_750)}`, "POST", "/invoices", {
      businessId: w.businessId, customerId: rupee, invoiceDate: "2026-06-25", paymentAccount: "RECEIVABLES",
      lines: [{ itemId: piano, description: "Grand Piano", quantity: 1, unitPricePaise: 123_456_750 }],
    });
    await w.setup("Finalise that invoice", "POST", `/invoices/${inv2.id}/finalize`, C);

    const reports: Array<[string, string]> = [
      ["Trial Balance", `trial-balance&asAtDate=2026-06-30`],
      ["Profit and Loss", `profit-and-loss&fromDate=2026-06-01&toDate=2026-06-30`],
      ["Balance Sheet", `balance-sheet&asAtDate=2026-06-30`],
      ["Customer Statement (Greenfield School)", `customer-statement&customerId=${green}`],
      ["Customer Statement (Shree \u20B95 Store)", `customer-statement&customerId=${rupee}`],
      ["Customer Balance Detail", `customer-balance-detail`],
      ["Collections", `collections&asAtDate=2026-06-30`],
      ["Stock Ageing", `stock-ageing&asAtDate=2026-06-30`],
      ["Inventory Valuation Detail", `inventory-valuation-detail&asAtDate=2026-06-30`],
      ["Item Profitability", `item-profitability`],
    ];
    const summary: string[][] = [];
    for (const [label, spec] of reports) {
      const [dataset, ...filters] = spec.split("&");
      const res = await fetchFile(w, `Download ${label} as PDF`, `/exports/${dataset}?format=pdf&companyId=${w.companyId}${dataset === "stock-ageing" || dataset === "inventory-valuation-detail" ? "" : `&businessId=${w.businessId}`}${filters.length ? `&${filters.join("&")}` : ""}`);
      if (!res.ok) {
        rec.got(`${label} PDF`, `Refused (${res.status}): ${res.message}`);
        continue;
      }
      const f = pdfFacts(res.bytes);
      summary.push(pdfSummaryRow(label, res, f, "Acme Books"));
      rec.file(`${label} (PDF)`, `${label.replace(/[^A-Za-z0-9]+/g, "-")}.pdf`, res.bytes);
      if (label.includes("₹")) rec.got("The customer name typed with a rupee sign, as printed on its statement", f.runs.filter((r) => /Shree/.test(r)).join(" | ") || "(name not found in the text)");
      rec.table(`${label} - every text run printed on the PDF, in order`, ["#", "Printed text"], f.runs.map((r, i) => [i + 1, r]));
      rec.got(`${label} - amounts printed`, amountsIn(f.text).join("  ") || "(none)");
      if (dataset === "trial-balance") rec.got("Trial Balance - how many times 'Total' is printed", f.runs.filter((r) => r === "Total").length);
    }
    rec.table("The report PDFs at a glance", PDF_SUMMARY_COLS, summary);

    // A list as PDF.
    const list = await fetchFile(w, "Download the customers list as PDF", `/exports/customers?format=pdf&companyId=${w.companyId}`);
    rec.got("Customers list as PDF", list.ok ? `ACCEPTED (${list.bytes.length} bytes)` : `Refused (${list.status}): ${list.message}`);
  } finally {
    await w.close();
  }

  // A 140-row account report: 140 accounts with balances 1.00, 2.00 ... 140.00.
  const long = rec.world("2026-06-30");
  try {
    await long.company("Acme Books");
    const lines: Array<{ account: string; debitPaise: number; creditPaise: number }> = [];
    for (let i = 1; i <= 140; i += 1) {
      const code = `ACC${String(i).padStart(3, "0")}`;
      await long.setup(`Add asset account "Account ${i}"`, "POST", "/accounts", { companyId: long.companyId, code, name: `Account ${i}`, type: "ASSET" });
      lines.push({ account: code, debitPaise: i * 100, creditPaise: 0 });
    }
    await long.setup(`Enter opening balances for the 140 accounts (Rs 1.00, Rs 2.00 ... Rs 140.00) at ${d("2026-06-01")}`, "POST", "/opening-balances", { businessId: long.businessId, asAt: "2026-06-01", lines, ...C });
    const res = await fetchFile(long, "Download the Trial Balance of the 140-account company as PDF", `/exports/trial-balance?format=pdf&companyId=${long.companyId}&businessId=${long.businessId}&asAtDate=2026-06-30`);
    const f = pdfFacts(res.bytes);
    rec.file("Trial Balance with 140 accounts (PDF)", "Trial-Balance-140-accounts.pdf", res.bytes);
    rec.got("Long report - pages", f.pages);
    rec.got("Long report - page lines printed", [...new Set(f.runs.filter((r) => /^Page \d+ of \d+$/.test(r)))].join("; "));
    rec.got("Long report - how many times the heading 'Debit' is printed", f.runs.filter((r) => r === "Debit").length);
    rec.got("Long report - how many times the heading 'Account' is printed", f.runs.filter((r) => r === "Account").length);
    rec.got("Long report - how many times 'Total' is printed", f.runs.filter((r) => r === "Total").length);
    rec.got("Long report - amounts that look like totals (the last 6 amounts printed)", amountsIn(f.text).slice(-6).join("  "));
    rec.table("The long report at a glance", PDF_SUMMARY_COLS, [pdfSummaryRow("Trial Balance, 140 accounts", res, f, "Acme Books")]);
  } finally {
    await long.close();
  }
  rec.note("The Rs 12,34,567.50 invoice shows as Rs 12,34,568.00 on the statement and balance report: the app rounds an invoice total to the whole rupee and posts the 50 paise as a round-off (see ROUND_OFF in the Trial Balance). Item Profitability shows the sale at Rs 12,34,567.50.");
  rec.note("Layout/shaping needs your eye: open the saved PDFs (the 'files' links on this card) and check the columns, the heading row on each page and the Rs / grouping.");
  rec.note("What is recorded above is read from inside each PDF's own text; it does not prove the page looks right.");
});

// ---------------------------------------------------------------------------------------------
// TST-Q16-4  Hindi and Gujarati names in PDFs
// ---------------------------------------------------------------------------------------------
card("TST-Q16-4", async (rec) => {
  const names: Array<[string, string]> = [
    ["Hindi: Asha pustak bhandar", "\u0906\u0936\u093E \u092A\u0941\u0938\u094D\u0924\u0915 \u092D\u0902\u0921\u093E\u0930"],
    ["Hindi with conjuncts (ksha, stra)", "\u0915\u094D\u0937\u0924\u094D\u0930\u093F\u092F \u0915\u093F\u0924\u093E\u092C \u0918\u0930"],
    ["The single conjunct kssa (Hindi)", "\u0915\u094D\u0937"],
    ["The single conjunct kssa (Gujarati)", "\u0A95\u0ACD\u0AB7"],
    ["Gujarati: Gujarat Books", "\u0A97\u0AC1\u0A9C\u0AB0\u0ABE\u0AA4 \u0AAC\u0AC1\u0A95\u0ACD\u0AB8"],
    ["Mixed: Asha (Devanagari) (Gujarati) Books", "Asha \u0906\u0936\u093E \u0A97\u0AC1\u0A9C\u0AB0\u0ABE\u0AA4 Books"],
    ["Japanese", "\u65E5\u672C\u66F8\u5E97"],
    ["Emoji", "Book \uD83D\uDCDA Store"],
  ];
  const rows: string[][] = [];
  for (const [label, name] of names) {
    const w = rec.world("2026-06-30");
    try {
      await w.company("Acme Books");
      const customer = await w.customer(name);
      const inv = await w.setup(`Create an invoice of ${rs(123_450)} for "${label}"`, "POST", "/invoices", {
        businessId: w.businessId, customerId: customer, invoiceDate: "2026-06-15", paymentAccount: "RECEIVABLES", lines: [{ description: "Atlas", quantity: 1, unitPricePaise: 123_450 }],
      });
      await w.setup("Finalise that invoice", "POST", `/invoices/${inv.id}/finalize`, C);
      const stmt = await fetchFile(w, `Download the statement PDF for "${label}"`, `/exports/customer-statement?format=pdf&companyId=${w.companyId}&businessId=${w.businessId}&customerId=${customer}`);
      const bal = await fetchFile(w, `Download the Customer Balance Detail PDF for "${label}"`, `/exports/customer-balance-detail?format=pdf&companyId=${w.companyId}&businessId=${w.businessId}`);
      const safe = label.replace(/[^A-Za-z0-9]+/g, "-");
      for (const [kind, res] of [["Statement", stmt], ["Balance Detail", bal]] as const) {
        if (!res.ok) { rows.push([label, kind, `Refused (${res.status}): ${res.message}`, "", "", "", ""]); continue; }
        const f = pdfFacts(res.bytes);
        rec.file(`${kind} PDF - ${label}`, `${kind.replace(" ", "-")}-${safe}.pdf`, res.bytes);
        const noto = f.fonts.filter((x) => /Noto/.test(x)).map((x) => x.replace(/^[A-Z]{6}\+/, ""));
        rows.push([label, kind, String([...name].length), f.glyphRuns.join(", ") || "(none: printed in the standard font)", noto.join(", ") || "none", f.runs.filter((r) => /\?/.test(r)).join(" | ") || "none", f.fonts.join(", ")]);
      }
      const bf = pdfFacts(bal.bytes);
      rec.got(`${label} - text runs of the standard font containing a "?"`, bf.runs.filter((r) => /\?/.test(r)).join(" | ") || "none");
    } finally {
      await w.close();
    }
  }
  rec.table("What each name did in the PDF", ["Name case", "Which PDF", "Characters in the name", "Glyphs drawn per Noto text run", "Noto fonts embedded", "Printed text containing a '?'", "All fonts in the file"], rows);
  rec.note("Reading the glyph column: the Balance Detail row is the cleanest (the name appears in the customer row and in the subtotal, so two runs). The Statement shows the name in the heading and again in each statement row, in regular and bold type.");
  rec.note("Any script outside Latin, Devanagari and Gujarati (Japanese, emoji) is recorded above exactly as the app printed it; look at the rows for those two names. No warning is shown to the user at download time (see the answers recorded for those downloads: they were accepted).");
  rec.note("Layout/shaping needs your eye: open the saved PDFs and check the joined letters (conjuncts, vowel signs) on the printed page. Copying text out of a PDF may give wrong letters even when the page is right.");
});

// ---------------------------------------------------------------------------------------------
// TST-S21-12  Trial Balance exported as PDF, Excel and CSV (October world)
// ---------------------------------------------------------------------------------------------
/** "Rs 12,34,567.50" / "-Rs 12.00" / "1234.50" / "" -> paise (null when it is not an amount). */
function paiseOf(text: string): number | null {
  const t = text.replace(/Rs\s?/g, "").replace(/,/g, "").trim();
  if (t === "") return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
}

card("TST-S21-12", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    await buildOctober(w);
    const tb = await w.read("Open the Trial Balance at 31 Oct 2025 (the screen)", `/reports/trial-balance?businessId=${w.businessId}&asAtDate=2025-10-31`);
    const screen = (tb as any[]).filter((r) => r.debitPaise !== 0 || r.creditPaise !== 0);
    rec.table("Trial Balance on screen, 31 Oct 2025", ["Account", "Debit", "Credit"], screen.map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]));
    const screenMap = new Map<string, [number, number]>(screen.map((r) => [String(r.account), [r.debitPaise, r.creditPaise]]));
    rec.got("Screen - total debit", rs(screen.reduce((t, r) => t + r.debitPaise, 0)));
    rec.got("Screen - total credit", rs(screen.reduce((t, r) => t + r.creditPaise, 0)));

    const base = `/exports/trial-balance?companyId=${w.companyId}&businessId=${w.businessId}&asAtDate=2025-10-31`;
    // Compares a list of [account, debit, credit] text rows (Total row apart) with the screen.
    const compare = (label: string, rows: string[][]): void => {
      const body = rows.filter((r) => r[0] !== "Total" && r[0] !== "");
      const total = rows.find((r) => r[0] === "Total");
      rec.got(`${label} - rows`, body.length);
      rec.got(`${label} - Total row`, total === undefined ? "NONE" : `Debit ${rs(paiseOf(total[1] ?? "") ?? NaN)}, Credit ${rs(paiseOf(total[2] ?? "") ?? NaN)}`);
      rec.got(`${label} - number of Total rows`, rows.filter((r) => r[0] === "Total").length);
      const diffs: string[] = [];
      const seen = new Set<string>();
      for (const r of body) {
        seen.add(r[0]!);
        const s = screenMap.get(r[0]!);
        const dr = paiseOf(r[1] ?? "");
        const cr = paiseOf(r[2] ?? "");
        if (s === undefined) { if ((dr ?? 0) !== 0 || (cr ?? 0) !== 0) diffs.push(`${r[0]}: not on screen`); continue; }
        if (dr !== s[0] || cr !== s[1]) diffs.push(`${r[0]}: file ${rs(dr)} / ${rs(cr)} vs screen ${rs(s[0])} / ${rs(s[1])}`);
      }
      for (const a of screenMap.keys()) if (!seen.has(a)) diffs.push(`${a}: missing from the file`);
      rec.got(`${label} - same figures as the screen?`, diffs.length === 0 ? "Yes, every account matches" : `NO: ${diffs.join("; ")}`);
    };

    // Excel
    const xl = await fetchFile(w, "Export the October Trial Balance as Excel (.xlsx)", `${base}&format=xlsx`);
    rec.got("Excel - content type, size, file name", `${xl.contentType}; ${xl.bytes.length} bytes; ${xl.fileName}`);
    rec.file("Trial Balance - Excel", xl.fileName, xl.bytes);
    const xr = readXlsx(xl.bytes);
    rec.table("Trial Balance as read back from the Excel file", xr.rows[0]!, xr.rows.slice(1));
    compare("Excel", xr.rows.slice(1));

    // CSV
    const cv = await fetchFile(w, "Export the October Trial Balance as CSV", `${base}&format=csv`);
    rec.got("CSV - content type, size, file name", `${cv.contentType}; ${cv.bytes.length} bytes; ${cv.fileName}`);
    rec.file("Trial Balance - CSV", cv.fileName, cv.bytes);
    const cr = readCsv(cv.bytes);
    rec.table("Trial Balance as read back from the CSV file", cr.rows[0]!, cr.rows.slice(1));
    compare("CSV", cr.rows.slice(1));

    // PDF
    const pd = await fetchFile(w, "Export the October Trial Balance as PDF", `${base}&format=pdf`);
    rec.got("PDF - content type, size, file name", `${pd.contentType}; ${pd.bytes.length} bytes; ${pd.fileName}`);
    rec.file("Trial Balance - PDF", pd.fileName, pd.bytes);
    const f = pdfFacts(pd.bytes);
    const at = f.runs.indexOf("Credit");
    const end = f.runs.findIndex((r, i) => i > at && /^Page \d+ of \d+$/.test(r));
    const cells = f.runs.slice(at + 1, end < 0 ? undefined : end);
    const pdfRows: string[][] = [];
    for (let i = 0; i + 2 < cells.length + 0; i += 3) pdfRows.push([cells[i]!, cells[i + 1]!, cells[i + 2]!]);
    rec.got("PDF - pages", f.pages);
    rec.got("PDF - heading lines printed", f.runs.slice(0, at + 1).join(" | "));
    rec.got("PDF - page line", pageLineIn(f.text));
    rec.got("PDF - how many times 'Total' is printed", f.runs.filter((r) => r === "Total").length);
    rec.table("Trial Balance as read back from the PDF text", ["Account", "Debit", "Credit"], pdfRows);
    compare("PDF", pdfRows);
    rec.note("The three exports also list accounts with a zero balance (Customer Credits, Payables, Supplier Credits); the on-screen table above leaves zero rows out. Their figures are all nil, so the Total is unaffected.");
    rec.note("Layout/shaping needs your eye: open the saved PDF and check the Total row and the columns.");
  } finally {
    await w.close();
  }
});
