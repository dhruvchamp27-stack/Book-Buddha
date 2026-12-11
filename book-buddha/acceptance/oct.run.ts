/**
 * Area "oct" - October end-to-end (9 runnable cards). RECORD ONLY (S30-1): no expected figures live here.
 * Each card builds a fresh October 2025 world (events 1-23) through the HTTP routes, then reads the
 * reports and writes every row down so it can be footed independently.
 */
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildApi } from "../src/api/server.js";
import { resolveBackupFolder, restoreBackup } from "../src/backup/backup.js";
import { AccountingRepository } from "../src/database/repository.js";
import { area, d, rs, type Recorder, type World } from "./harness.js";

const { card } = area("oct");
const SCRATCH = "C:/Users/Admin/AppData/Local/Temp/claude/e8697eecb5d51ef7/9856b3db-dd0e-4b17-ab9c-406399172eef/scratchpad";

const OCT_STATEMENT = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "03/10/25,CASH DEPOSIT-FAIR,,03/10/25,,\"12,000.00\",\"62,000.00\"",
  "08/10/25,NEFT CR-RAMAN BOOKS,UTR123,08/10/25,,\"23,600.00\",\"85,600.00\"",
  "20/10/25,UPI-PRINTING HOUSE,UPI-20OCT,20/10/25,\"1,180.00\",,\"84,420.00\"",
  "31/10/25,CHGS INCL GST,,31/10/25,354.00,,\"84,066.00\"",
].join("\r\n");

const RS = (rupees: number): number => rupees * 100;

/** Builds the whole October 2025 month (events 1-23) through the routes. "Today" is 31 Oct 2025. */
interface Built { hdfc: string; cashAccount: string; fy: string; project: string; raman: string; sunrise: string; om: string; pb001: string; marks: Record<string, number>; fifoBeforeInv004: any }
async function buildOctober(w: World): Promise<Built> {
  const marks: Record<string, number> = {};
  let fifoBeforeInv004: any = null;
  await w.company("Demo Books");
  const fy = (await w.setup("Add the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" })).id as string;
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

  marks.afterOpenings = w.entryCount();
  // Events 5-7
  await w.setup(`Event 5: invoice INV-001 to Raman Books on credit, 118 Novel A at ${rs(RS(200))}, ${d("2025-10-02")}`, "POST", "/invoices", {
    id: "inv-001", businessId: w.businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0,
    lines: [{ itemId: novel, description: "Novel A", quantity: 118, unitPricePaise: RS(200) }],
  });
  await w.setup("Finalise INV-001", "POST", "/invoices/inv-001/finalize", {});
  marks.afterInv001 = w.entryCount();
  await w.setup(`Event 6: project cash banked, ${rs(RS(12_000))} moved from Cash to HDFC on ${d("2025-10-03")}`, "POST", "/internal-transfers",
    { businessId: w.businessId, date: "2025-10-03", fromAccount: "CASH", toAccount: hdfc, amountPaise: RS(12_000), memo: "Fair cash banked" });
  marks.afterEvent6 = w.entryCount();
  await w.setup(`Event 7: the opening balance owed to Om Publishers paid in cash, ${rs(RS(3_000))}, ${d("2025-10-06")}`, "POST", `/opening-supplier-balances/${openOm}/settlements`,
    { amountPaise: RS(3_000), paidOn: "2025-10-06", moneyAccount: "CASH" });

  // The HDFC statement arrives; its lines feed events 8, 13 and 23.
  const file = { fileName: "hdfc-oct.csv", contentBase64: Buffer.from(OCT_STATEMENT, "utf8").toString("base64") };
  const inspected = await w.setup("Read the HDFC October bank statement file (4 lines)", "POST", "/bank-statements/inspect", file);
  await w.setup("Load the HDFC October statement into the bank feed", "POST", "/bank-statements/commit",
    { ...file, companyId: w.companyId, accountCode: hdfc, businessId: w.businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" });
  await w.setup('Bank rule "Bank charges" (pre-fill only): description contains "chgs" -> add as Bank Charges', "POST", "/bank-rules",
    { companyId: w.companyId, name: "Bank charges", action: "ADD", targetAccount: "BANK_CHARGES", direction: "OUT", conditions: [{ field: "DESCRIPTION", operator: "CONTAINS", valueText: "chgs" }] });
  const lineOn = async (date: string): Promise<string> => {
    const q = await w.read(`Open the bank feed for HDFC (to find the ${d(date)} line)`, `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}`);
    return (q.lines as any[]).find((x) => x.line.txnDate === date).line.id as string;
  };
  {
    const depositId = await lineOn("2025-10-03");
    const m = await w.read("Ask which books entries the 3 Oct Rs 12,000 bank line could match", `/bank-feed/lines/${depositId}/matches`);
    const tr = (m.postedLines as any[]).find((p) => p.sourceType === "INTERNAL_TRANSFER");
    await w.setup("Event 6 (bank side): match the Rs 12,000 bank line to the existing internal transfer (posts nothing)", "POST", `/bank-feed/lines/${depositId}/match`, { journalLineIds: [tr.journalLineId] });
  }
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
  fifoBeforeInv004 = await w.read('FIFO stock layers as at 22 Oct 2025, before INV-004 is made', '/reports/inventory-valuation-detail?asAtDate=2025-10-22');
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
  return { hdfc, cashAccount: "CASH", fy, project, raman, sunrise, om, pb001, marks, fifoBeforeInv004 };
}

// ---------------------------------------------------------------------------------------------
// Recording helpers (none of them knows an expected figure)
// ---------------------------------------------------------------------------------------------
const fmt = (k: string, v: unknown): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" && /Paise$/.test(k)) return rs(v);
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
};

/** Any array of row objects as a table: one column per field the app sent, money fields shown in rupees. */
function flat(rec: Recorder, title: string, rows: any[]): void {
  if (!Array.isArray(rows) || rows.length === 0) { rec.table(title, ["(no rows)"], [["(the app returned no rows)"]]); return; }
  const cols: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  rec.table(title, cols, rows.map((r) => cols.map((c) => fmt(c, r[c]))));
}

/** Every Trial Balance row (zero rows too) plus totals. */
function recordTb(rec: Recorder, title: string, tb: any[]): void {
  rec.table(title, ["Account", "Debit", "Credit"], tb.map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]));
  rec.got(`${title} - total debit`, rs(tb.reduce((t, r) => t + r.debitPaise, 0)));
  rec.got(`${title} - total credit`, rs(tb.reduce((t, r) => t + r.creditPaise, 0)));
}

/** Every P&L row (zero rows too), the totals and any other field the app sent. */
function recordPnl(rec: Recorder, title: string, p: any): void {
  const rows: string[][] = [];
  for (const r of p.income ?? []) rows.push(["Income", String(r.account), rs(r.debitPaise), rs(r.creditPaise), rs(r.balancePaise)]);
  for (const r of p.expenses ?? []) rows.push(["Expense", String(r.account), rs(r.debitPaise), rs(r.creditPaise), rs(r.balancePaise)]);
  rec.table(`${title} - lines`, ["Group", "Account", "Debit", "Credit", "Balance"], rows);
  for (const k of Object.keys(p)) if (!["income", "expenses"].includes(k)) rec.got(`${title} - ${k}`, fmt(k, p[k]));
}

/** Journals of the entries numbered [from, to) in posting order. */
function journals(w: World, from: number, to: number, label: string): void {
  const rows = w.entries().slice(from, to);
  if (rows.length === 0) { rec0(w).note(`${label}: no journal entry was posted in this stretch`); return; }
  rows.forEach((e, i) => w.journal(rows.length === 1 ? label : `${label} (${i + 1} of ${rows.length}; "${e.description ?? ""}")`, e.id));
}
const recs = new WeakMap<World, Recorder>();
const rec0 = (w: World): Recorder => recs.get(w)!;

/** A read that must not stop the card: a refusal or 5xx is written down as the finding. */
async function tryRead(rec: Recorder, w: World, text: string, url: string): Promise<any | null> {
  const r = await w.step(text, "GET", url);
  if (!r.ok) { rec.got(`${text} - ANSWER`, `Refused/failed (${r.status}): ${JSON.stringify(r.body)}`); return null; }
  return r.body;
}

async function world(rec: Recorder): Promise<{ w: World; b: Built }> {
  const w = rec.world("2025-10-31");
  recs.set(w, rec);
  const b = await buildOctober(w);
  return { w, b };
}
const tbUrl = (w: World, at: string): string => `/reports/trial-balance?businessId=${w.businessId}&asAtDate=${at}`;
const pnlUrl = (w: World, from: string, to: string, basis: string, project?: string): string =>
  `/reports/profit-and-loss?businessId=${w.businessId}${project ? `&projectId=${project}` : ""}&fromDate=${from}&toDate=${to}&basis=${basis}`;

// ---------------------------------------------------------------------------------------------
card("TST-OCT-1", async (rec) => {
  const { w, b } = await world(rec);
  try {
    rec.how("API (the whole October world through the routes); journals read from journal_lines");
    const tb1 = await w.read("Trial Balance as at 1 Oct 2025 (opening position)", tbUrl(w, "2025-10-01"));
    recordTb(rec, "Trial Balance at 1 Oct 2025", tb1);
    const bankCash = (tb1 as any[]).filter((r) => r.account === "CASH" || r.account === b.hdfc);
    rec.got("Opening cash + HDFC (debit side) at 1 Oct 2025", rs(bankCash.reduce((t, r) => t + r.debitPaise - r.creditPaise, 0)));
    journals(w, 0, b.marks.afterOpenings, "Events 1-4: opening entries");
    journals(w, b.marks.afterOpenings, b.marks.afterInv001, "Event 5: INV-001 to Raman");
    journals(w, b.marks.afterInv001, b.marks.afterEvent6, "Event 6: Rs 12,000 cash deposit");
    const fifo = b.fifoBeforeInv004;
    rec.note(`FIFO layers read as at 22 Oct 2025, after CN-001 and before INV-004 is made; report fields: ${Object.keys(fifo ?? {}).join(", ")}`);
    flat(rec, "FIFO stock layers before INV-004 (all items)", fifo?.rows ?? []);
    const val1 = await w.read("Inventory valuation detail as at 1 Oct 2025 (opening stock)", "/reports/inventory-valuation-detail?asAtDate=2025-10-01");
    flat(rec, "Stock layers at 1 Oct 2025", val1.rows ?? []);
  } finally { await w.close(); }
});

card("TST-OCT-2", async (rec) => {
  const { w } = await world(rec);
  try {
    const tb = await w.read("Run the Trial Balance as at 31 Oct 2025", tbUrl(w, "2025-10-31"));
    recordTb(rec, "Trial Balance at 31 Oct 2025", tb);
    const gst = (tb as any[]).filter((r) => /CGST|SGST|IGST/.test(String(r.account)));
    rec.table("GST accounts in the Trial Balance", ["Account", "Debit", "Credit"], gst.map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]));
    const out = gst.filter((r) => /^OUTPUT/.test(r.account)).reduce((t, r) => t + r.creditPaise - r.debitPaise, 0);
    const inp = gst.filter((r) => /^INPUT/.test(r.account)).reduce((t, r) => t + r.debitPaise - r.creditPaise, 0);
    rec.got("GST output (credit balances of Output accounts)", rs(out));
    rec.got("GST input (debit balances of Input accounts)", rs(inp));
    rec.got("GST net (input less output; positive = to claim back)", rs(inp - out));
    const tax = await tryRead(rec, w, "Sales by tax report (for the GST side)", `/reports/sales-by-tax?businessId=${w.businessId}`);
    if (tax) { rec.note(`sales-by-tax fields: ${Object.keys(tax).join(", ")}`); flat(rec, "Sales by tax", Array.isArray(tax) ? tax : (tax.rows ?? [tax])); }
  } finally { await w.close(); }
});

card("TST-OCT-3", async (rec) => {
  const { w } = await world(rec);
  try {
    recordPnl(rec, "P&L 1-31 Oct 2025 accrual", await w.read("Run P&L 1 to 31 Oct 2025, accrual", pnlUrl(w, "2025-10-01", "2025-10-31", "ACCRUAL")));
    recordPnl(rec, "P&L 1-7 Oct 2025 accrual", await w.read("Run P&L 1 to 7 Oct 2025, accrual", pnlUrl(w, "2025-10-01", "2025-10-07", "ACCRUAL")));
  } finally { await w.close(); }
});

card("TST-OCT-4", async (rec) => {
  const { w, b } = await world(rec);
  try {
    recordPnl(rec, "P&L 1-31 Oct 2025 cash", await w.read("Run P&L 1 to 31 Oct 2025, cash basis", pnlUrl(w, "2025-10-01", "2025-10-31", "CASH")));
    recordPnl(rec, "P&L 1-7 Oct 2025 cash", await w.read("Run P&L 1 to 7 Oct 2025, cash basis", pnlUrl(w, "2025-10-01", "2025-10-07", "CASH")));
    recordPnl(rec, "P&L 1-8 Oct 2025 cash", await w.read("Run P&L 1 to 8 Oct 2025, cash basis", pnlUrl(w, "2025-10-01", "2025-10-08", "CASH")));
    recordPnl(rec, "Pune Book Fair P&L 1-31 Oct 2025 cash", await w.read("Run P&L for Pune Book Fair 1 to 31 Oct, cash basis", pnlUrl(w, "2025-10-01", "2025-10-31", "CASH", b.project)));
    recordPnl(rec, "P&L 1-31 Oct 2025 accrual (for the cash-vs-accrual difference)", await w.read("Run P&L 1 to 31 Oct, accrual, to compare", pnlUrl(w, "2025-10-01", "2025-10-31", "ACCRUAL")));
    const rec28 = await tryRead(rec, w, "Receivables list (what is unpaid, to explain the cash/accrual gap)", `/reports/receivables?businessId=${w.businessId}`);
    if (rec28) flat(rec, "Unpaid invoices at 31 Oct", rec28);
  } finally { await w.close(); }
});

card("TST-OCT-5", async (rec) => {
  const { w } = await world(rec);
  try {
    const bs = await w.read("Run the Balance Sheet as at 31 Oct 2025", `/reports/balance-sheet?businessId=${w.businessId}&asAtDate=2025-10-31`);
    for (const g of ["assets", "liabilities", "equity"] as const) flat(rec, `Balance Sheet - ${g}`, bs[g] ?? []);
    for (const k of Object.keys(bs)) if (!["assets", "liabilities", "equity"].includes(k)) rec.got(`Balance Sheet - ${k}`, fmt(k, bs[k]));
    recordPnl(rec, "P&L 1-31 Oct 2025 accrual (for the profit tie)", await w.read("Run P&L 1 to 31 Oct, accrual, to tie to the Balance Sheet profit line", pnlUrl(w, "2025-10-01", "2025-10-31", "ACCRUAL")));
    recordTb(rec, "Trial Balance at 31 Oct 2025 (for the tie)", await w.read("Trial Balance at 31 Oct 2025", tbUrl(w, "2025-10-31")));
  } finally { await w.close(); }
});

card("TST-OCT-6", async (rec) => {
  const { w, b } = await world(rec);
  try {
    const rcv = await w.read("Run the receivables report", `/reports/receivables?businessId=${w.businessId}`);
    flat(rec, "Receivables (unpaid invoices)", rcv);
    rec.got("Receivables report total outstanding", rs((rcv as any[]).reduce((t, r) => t + (r.outstandingPaise ?? 0), 0)));
    const pay = await w.read("Run the payables report", `/reports/payables?businessId=${w.businessId}`);
    flat(rec, "Payables (unpaid bills)", pay);
    const val = await w.read("Run the inventory valuation", "/reports/inventory-valuation");
    flat(rec, "Inventory valuation", val);
    rec.got("Inventory valuation total", rs((val as any[]).reduce((t, r) => t + (r.valuePaise ?? 0), 0)));
    const project = await w.read("Run sales by project", `/reports/sales-by-project?businessId=${w.businessId}`);
    flat(rec, "Sales by project - rows", project.rows ?? []);
    flat(rec, "Sales by project - totals", project.totals ? [project.totals] : []);
    flat(rec, "Project sales", await w.read("Run project sales", `/reports/project-sales?businessId=${w.businessId}`));
    const item = await w.read("Run sales by item", `/reports/sales-by-item?businessId=${w.businessId}`);
    const irows = Array.isArray(item) ? item : (item.rows ?? []);
    flat(rec, "Sales by item - rows", irows);
    rec.got("Sales by item - net sales together", rs(irows.reduce((t: number, r: any) => t + (r.netSalesPaise ?? 0), 0)));
    if (!Array.isArray(item)) for (const k of Object.keys(item)) if (k !== "rows") rec.got(`Sales by item - ${k}`, fmt(k, item[k]));
    const tb: any[] = await w.read("Trial Balance at 31 Oct 2025 (the controls)", tbUrl(w, "2025-10-31"));
    rec.table("Control accounts in the Trial Balance", ["Account", "Debit", "Credit"],
      tb.filter((r) => ["RECEIVABLES", "PAYABLES", "INVENTORY", "SALES", "SUPPLIER_CREDITS", "CUSTOMER_CREDITS"].includes(r.account)).map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]));
    void b;
  } finally { await w.close(); }
});

card("TST-OCT-7", async (rec) => {
  const { w, b } = await world(rec);
  try {
    for (const [name, id] of [["Raman Books", b.raman], ["Sunrise School", b.sunrise]] as const) {
      const st = await w.read(`Open ${name}'s customer statement`, `/reports/customer-statement?customerId=${id}&businessId=${w.businessId}`);
      flat(rec, `Statement - ${name}`, st.rows ?? []);
      for (const k of Object.keys(st)) if (k !== "rows") rec.got(`Statement ${name} - ${k}`, fmt(k, st[k]));
    }
    const tb: any[] = await w.read("Trial Balance at 31 Oct 2025 (Receivables control)", tbUrl(w, "2025-10-31"));
    rec.table("Receivables control in the Trial Balance", ["Account", "Debit", "Credit"], tb.filter((r) => r.account === "RECEIVABLES").map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]));
  } finally { await w.close(); }
});

card("TST-OCT-8", async (rec) => {
  const { w, b } = await world(rec);
  try {
    const hdfc = await w.read("Open the HDFC register", `/bank-accounts/${b.hdfc}/register?companyId=${w.companyId}`);
    flat(rec, "HDFC register", hdfc.rows ?? []);
    rec.got("HDFC register closing balance", rs(hdfc.closingBalancePaise));
    const cash = await w.read("Open the Cash register", `/bank-accounts/CASH/register?companyId=${w.companyId}`);
    flat(rec, "Cash register", cash.rows ?? []);
    rec.got("Cash register closing balance", rs(cash.closingBalancePaise));
    const q = await w.read("Open the HDFC bank feed queue", `/bank-feed/lines?companyId=${w.companyId}&accountCode=${b.hdfc}`);
    rec.got("Bank feed queue - lines still waiting", (q.lines ?? []).length);
    // Reconcile HDFC to 31 Oct against the statement ending balance of Rs 84,066 (the closing balance printed on the statement file).
    const created = await w.step("Start a reconciliation of HDFC to 31 Oct 2025, statement ending balance Rs 84,066", "POST", "/reconciliations",
      { companyId: w.companyId, accountCode: b.hdfc, statementEndDate: "2025-10-31", statementEndingBalancePaise: 8_406_600 });
    rec.got("Reconciliation started", created.ok ? "ACCEPTED" : `Refused (${created.status}): ${JSON.stringify(created.body)}`);
    if (!created.ok) return;
    let r = created.body;
    const cands = (x: any): any[] => x.candidates ?? [];
    flat(rec, "Reconciliation on opening - candidate lines", cands(r));
    rec.got("Lines that arrived ticked", cands(r).filter((c) => c.ticked).length);
    rec.got("Difference when first opened", rs(r.differencePaise));
    rec.got("Cleared balance when first opened", rs(r.clearedBalancePaise));
    const opening = cands(r).find((c) => c.entryDate === "2025-10-01");
    if (opening) {
      const t = await w.step("Tick the 1 Oct opening line by hand", "POST", `/reconciliations/${r.header.id}/ticks`, { journalLineIds: [opening.journalLineId], ticked: true });
      if (t.ok) r = t.body; else rec.got("Tick opening line", `Refused (${t.status}): ${JSON.stringify(t.body)}`);
    } else rec.note("No candidate line dated 1 Oct was offered, so nothing was ticked by hand");
    rec.got("Difference after ticking the opening line", rs(r.differencePaise));
    rec.got("Cleared balance after ticking", rs(r.clearedBalancePaise));
    const fin = await w.step("Finish the reconciliation", "POST", `/reconciliations/${r.header.id}/finish`, {});
    rec.got("Finish", fin.ok ? `ACCEPTED (status ${fin.body?.header?.status})` : `Refused (${fin.status}): ${JSON.stringify(fin.body)}`);
    const rep = await tryRead(rec, w, "Reconciliation report", `/reconciliations/${r.header.id}/report`);
    if (rep) {
      flat(rec, "Reconciliation report - uncleared lines", rep.unclearedLines ?? []);
      for (const k of Object.keys(rep)) if (!Array.isArray(rep[k]) && typeof rep[k] !== "object") rec.got(`Reconciliation report - ${k}`, fmt(k, rep[k]));
      const unc = (rep.unclearedLines ?? []).reduce((t: number, l: any) => t + (l.inPaise ?? 0) - (l.outPaise ?? 0), 0);
      rec.got("Cleared balance + uncleared in - uncleared out", rs((r.clearedBalancePaise ?? 0) + unc));
    }
  } finally { await w.close(); }
});

card("TST-OCT-9", async (rec) => {
  const { w, b } = await world(rec);
  const dir = mkdtempSync(join(tmpdir(), "bb-oct9-"));
  mkdirSync(SCRATCH, { recursive: true });
  const attachmentsRoot = join(SCRATCH, "oct9-attachments");
  const backupsRoot = join(SCRATCH, "oct9-backups");
  // The harness world has no folder options; an in-memory database would otherwise drop attachments into the working folder.
  const app2 = buildApi(w.r, { __unsafeDisableAuthForTests: true, attachmentStorageRoot: attachmentsRoot, backupsRoot });
  const go = async (text: string, method: "GET" | "POST", url: string, payload?: unknown) => {
    const res = await app2.inject({ method, url, ...(payload === undefined ? {} : { payload: payload as object }) });
    let body: any; try { body = res.json(); } catch { body = res.body; }
    const outcome = res.statusCode < 300 ? "done" : res.statusCode < 500 ? "refused" : "error";
    rec.result.steps.push({ text, method, url, ...(payload === undefined || typeof payload === "string" ? {} : { sent: (payload as any).contentBase64 ? { ...(payload as any), contentBase64: "(PDF bytes)" } : payload }), status: res.statusCode, outcome, ...(outcome === "done" ? {} : { message: String(body?.message ?? body?.error ?? res.body) }) });
    return { status: res.statusCode, ok: res.statusCode < 300, body, raw: res };
  };
  try {
    rec.how("API; the restore step has no route, so it calls the backup module's restoreBackup directly and reads the restored file with the repository");
    const tbBefore: any[] = await w.read("Trial Balance as at 31 Oct 2025 (before the close steps)", tbUrl(w, "2025-10-31"));
    recordTb(rec, "Trial Balance before close steps", tbBefore);

    const pdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF\n", "utf8");
    const att = await go("Attach PB-001.pdf to purchase bill PB-001", "POST", "/attachments", { entityType: "PURCHASE_BILL", entityId: b.pb001, fileName: "PB-001.pdf", mimeType: "application/pdf", contentBase64: pdf.toString("base64") });
    rec.got("Attach PDF", att.ok ? `ACCEPTED (${att.status})` : `Refused (${att.status}): ${JSON.stringify(att.body)}`);
    const listed = await go("List the attachments of PB-001", "GET", `/attachments?entityType=PURCHASE_BILL&entityId=${b.pb001}`);
    flat(rec, "Attachments listed for PB-001", Array.isArray(listed.body) ? listed.body : []);

    const csv = await w.download("Export the Trial Balance as CSV", `/exports/trial-balance?format=csv&companyId=${w.companyId}&businessId=${w.businessId}`);
    rec.got("CSV export", csv.ok ? `ACCEPTED (${csv.contentType})` : `Refused/failed (${csv.status})`);
    if (csv.ok) {
      const text = csv.bytes.toString("utf8").replace(/^\uFEFF/, "");
      rec.file("Trial Balance CSV", "trial-balance.csv", csv.bytes);
      const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
      rec.got("CSV header line", lines[0] ?? "");
      rec.table("Trial Balance CSV - every line as exported", ["Line"], lines.map((l) => [l]));
    }

    const bk = await go("Back up the database", "POST", "/backups", { scope: "DATABASE_ONLY", label: "October close" });
    rec.got("Backup", bk.ok ? `ACCEPTED (${bk.status}), status ${bk.body?.status}, id ${bk.body?.id}` : `Refused/failed (${bk.status}): ${JSON.stringify(bk.body)}`);
    if (bk.ok) {
      const target = join(dir, "restored", "book-buddha.db");
      const res = await restoreBackup({ folder: resolveBackupFolder(backupsRoot, bk.body.id), targetDbPath: target });
      rec.got("Restore checks", res.verification.map((c) => `${c.ok ? "ok" : "FAILED"}: ${(c as any).name ?? (c as any).label ?? (c as any).check ?? ""}`).join("; "));
      const restored = new AccountingRepository(target);
      try {
        const rtb = [...restored.getTrialBalance({ businessId: w.businessId, asAtDate: "2025-10-31" })];
        recordTb(rec, "Trial Balance from the restored database", rtb as any[]);
        rec.got("Restored Trial Balance identical to the live one (row by row)", JSON.stringify(rtb) === JSON.stringify(tbBefore) ? "Yes" : "NO");
      } finally { restored.close(); }
    }

    const lock = await w.step("Lock financial year 2025-26", "POST", `/financial-years/${b.fy}/lock`, { locked: true });
    rec.got("Lock FY 2025-26", lock.ok ? "ACCEPTED" : `Refused (${lock.status}): ${JSON.stringify(lock.body)}`);
    const mark = w.entryCount();
    const draft = await w.step("Draft a Rs 500 cash expense dated 31 Oct 2025", "POST", "/expenses",
      { id: "exp-locked", businessId: w.businessId, number: "EXP-LOCKED", expenseDate: "2025-10-31", description: "Late cash expense", amountPaise: 50_000, paymentAccount: "CASH", moneyAccount: "CASH" });
    rec.got("Draft the expense", draft.ok ? `ACCEPTED (${draft.status})` : `Refused (${draft.status}): ${JSON.stringify(draft.body)}`);
    if (draft.ok) {
      const fin = await w.step("Finalise the Rs 500 cash expense", "POST", "/expenses/exp-locked/finalize", {});
      rec.got("Finalise the expense", fin.ok ? "ACCEPTED" : `Refused (${fin.status}): ${JSON.stringify(fin.body)}`);
    }
    rec.got("Journal entries posted by the expense attempt", w.entryCount() - mark);
    const tbAfter: any[] = await w.read("Trial Balance as at 31 Oct 2025 (after the lock attempt)", tbUrl(w, "2025-10-31"));
    recordTb(rec, "Trial Balance after lock attempt", tbAfter);
    rec.got("Trial Balance unchanged by the attempt (row by row)", JSON.stringify(tbAfter) === JSON.stringify(tbBefore) ? "Yes" : "NO");
    const audit = await w.step("Verify the audit chain", "GET", "/audit/verify");
    rec.got("Audit chain", audit.ok ? JSON.stringify(audit.body) : `Failed (${audit.status}): ${JSON.stringify(audit.body)}`);
  } finally { await app2.close(); await w.close(); }
});
