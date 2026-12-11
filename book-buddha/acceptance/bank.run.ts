/**
 * Area "bank" - Banking (5 runnable cards TST-R12-1..5). RECORD ONLY (S30-1): no expected figures live here.
 * October helpers are copied from oct.run.ts (buildOctober minus event 23, the charges, which the cards post).
 */
import { area, d, rs, type Recorder, type World } from "./harness.js";

const { card } = area("bank");

const RS = (rupees: number): number => rupees * 100;
const OCT_STATEMENT = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "03/10/25,CASH DEPOSIT-FAIR,,03/10/25,,\"12,000.00\",\"62,000.00\"",
  "08/10/25,NEFT CR-RAMAN BOOKS,UTR123,08/10/25,,\"23,600.00\",\"85,600.00\"",
  "20/10/25,UPI-PRINTING HOUSE,UPI-20OCT,20/10/25,\"1,180.00\",,\"84,420.00\"",
  "31/10/25,CHGS INCL GST,,31/10/25,354.00,,\"84,066.00\"",
].join("\r\n");

/** Builds the whole October 2025 month (events 1-23) through the routes. "Today" is 31 Oct 2025. */
interface Built { hdfc: string; cashAccount: string; fy: string; project: string; raman: string; sunrise: string; om: string; pb001: string; marks: Record<string, number>; fifoBeforeInv004: any }
async function buildOctoberUntilCharges(w: World): Promise<Built> {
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

  // Event 22 (31 Oct)
  await w.setup(`Event 22: the ${d("2025-10-25")} payment of ${rs(RS(5_000))} cancelled by reversal (today is ${d("2025-10-31")})`, "POST", `/payments/${pay}/cancel`, { reason: "Recorded in error" });
  // Event 23 (the 354 bank charges) is NOT done here: the cards post it themselves.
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

function flat(rec: Recorder, title: string, rows: any[]): void {
  if (!Array.isArray(rows) || rows.length === 0) { rec.table(title, ["(no rows)"], [["(the app returned no rows)"]]); return; }
  const cols: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  rec.table(title, cols, rows.map((r) => cols.map((c) => fmt(c, r[c]))));
}

/** A read that must not stop the card: a refusal or 5xx is written down as the finding. */
async function tryRead(rec: Recorder, w: World, text: string, url: string): Promise<any | null> {
  const r = await w.step(text, "GET", url);
  if (!r.ok) { rec.got(`${text} - ANSWER`, `Refused/failed (${r.status}): ${JSON.stringify(r.body)}`); return null; }
  return r.body;
}
/** A write that must not stop the card. */
async function tryStep(rec: Recorder, w: World, label: string, text: string, method: string, url: string, body?: unknown): Promise<any | null> {
  const r = await w.step(text, method, url, body);
  rec.got(label, r.ok ? `ACCEPTED (${r.status})` : `Refused/failed (${r.status}): ${JSON.stringify(r.body)}`);
  return r.ok ? r.body : null;
}

/** Register as date / what / amount / running balance so it can be footed independently. */
function recordRegister(rec: Recorder, title: string, reg: any): void {
  const rows: any[] = reg?.rows ?? [];
  rec.table(title, ["Date", "What", "Source", "Amount", "Running balance"],
    rows.map((r) => [d(r.entryDate), String(r.description ?? ""), String(r.sourceType ?? ""), rs((r.inPaise ?? 0) - (r.outPaise ?? 0)), rs(r.runningBalancePaise)]));
  for (const k of Object.keys(reg ?? {})) if (k !== "rows" && (reg[k] === null || typeof reg[k] !== "object")) rec.got(`${title} - ${k}`, fmt(k, reg[k]));
  rec.got(`${title} - rows`, rows.length);
}

/** Reconciliation screen: every line offered, ticked or not, plus the figures the app shows. */
function recordRec(rec: Recorder, title: string, r: any): void {
  const cands: any[] = r?.candidates ?? [];
  rec.table(`${title} - lines`, ["Date", "What", "Source", "Money in", "Money out", "Ticked"],
    cands.map((c) => [d(c.entryDate), String(c.description ?? ""), String(c.sourceType ?? ""), rs(c.inPaise), rs(c.outPaise), c.ticked ? "yes" : "no"]));
  for (const k of Object.keys(r ?? {})) if (k !== "candidates" && k !== "header" && (r[k] === null || typeof r[k] !== "object")) rec.got(`${title} - ${k}`, fmt(k, r[k]));
  if (r?.header) rec.got(`${title} - header`, JSON.stringify(r.header));
}

/** The bank feed lines of one account, one table per status the app knows. */
async function recordBankLines(rec: Recorder, w: World, hdfc: string, title: string): Promise<void> {
  const rows: string[][] = [];
  for (const status of ["FOR_REVIEW", "ADDED", "MATCHED", "TRANSFERRED", "EXCLUDED"]) {
    const q = await tryRead(rec, w, `Bank feed lines with status ${status}`, `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}&status=${status}`);
    for (const e of (q?.lines ?? []) as any[]) rows.push([d(e.line.txnDate), String(e.line.description ?? ""), rs(e.line.amountPaise), String(e.line.status ?? status), String(e.line.reference ?? "")]);
  }
  rec.table(title, ["Date", "Narration", "Amount (in books' sign)", "Status", "Reference"], rows);
}

const regUrl = (w: World, code: string, from?: string): string => `/bank-accounts/${code}/register?companyId=${w.companyId}${from ? `&fromDate=${from}` : ""}`;
const lineIdOn = async (w: World, hdfc: string, date: string, status?: string): Promise<string> => {
  const q = await w.read(`Open the bank feed for HDFC (to find the ${d(date)} line)`, `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}${status ? `&status=${status}` : ""}`);
  return (q.lines as any[]).find((x) => x.line.txnDate === date).line.id as string;
};
const CHARGES_SPLITS = [{ accountCode: "BANK_CHARGES", amountPaise: RS(300) }, { accountCode: "INPUT_CGST", amountPaise: RS(27) }, { accountCode: "INPUT_SGST", amountPaise: RS(27) }];

// ---------------------------------------------------------------------------------------------
card("TST-R12-1", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    rec.how("API (October world through event 22 with the statement loaded and its 3 matchable lines matched/added; the 354 charges line is left waiting)");
    const b = await buildOctoberUntilCharges(w);
    await recordBankLines(rec, w, b.hdfc, "Bank lines before the reconciliation");
    recordRegister(rec, "HDFC register before reconciling", await w.read("Open the HDFC register", regUrl(w, b.hdfc)));

    const created = await w.step("Start a reconciliation of HDFC to 31 Oct 2025, statement ending balance Rs 84,066", "POST", "/reconciliations",
      { companyId: w.companyId, accountCode: b.hdfc, statementEndDate: "2025-10-31", statementEndingBalancePaise: 8_406_600 });
    rec.got("Reconciliation started", created.ok ? "ACCEPTED" : `Refused (${created.status}): ${JSON.stringify(created.body)}`);
    if (!created.ok) return;
    let r = created.body;
    const id = r.header.id as string;
    recordRec(rec, "Reconciliation as first opened", r);
    const opening = (r.candidates as any[]).find((c) => c.entryDate === "2025-10-01");
    if (opening) {
      const t = await w.step("Tick the 1 Oct opening line by hand", "POST", `/reconciliations/${id}/ticks`, { journalLineIds: [opening.journalLineId], ticked: true });
      if (t.ok) r = t.body; else rec.got("Tick opening line", `Refused (${t.status}): ${JSON.stringify(t.body)}`);
    } else rec.note("No candidate line dated 1 Oct was offered, so nothing was ticked by hand");
    recordRec(rec, "Reconciliation after ticking the opening line (charges not yet posted)", r);

    const mark0 = w.entryCount();
    const fin1 = await w.step("Try to finish the reconciliation while the difference is not nil", "POST", `/reconciliations/${id}/finish`, {});
    rec.got("Finish attempt 1 (charges not posted)", fin1.ok ? `ACCEPTED (status ${fin1.body?.header?.status})` : `Refused (${fin1.status}): ${JSON.stringify(fin1.body)}`);
    rec.got("Journal entries posted by finish attempt 1", w.entryCount() - mark0);

    const mark1 = w.entryCount();
    const lineId = await lineIdOn(w, b.hdfc, "2025-10-31");
    await w.step("Post the Rs 354 bank charges from the feed (Bank Charges 300 + GST 54)", "POST", `/bank-feed/lines/${lineId}/add`, { splits: CHARGES_SPLITS, partyName: "HDFC Bank", confirm: true });
    w.journalsSince(mark1, "Bank charges posted from the feed");

    const again = await tryRead(rec, w, "Open the same reconciliation again after the charges were posted", `/reconciliations/${id}`);
    if (again) { r = again; recordRec(rec, "Reconciliation after the charges were posted (as the app shows it, before any further tick)", r); }
    if (r.differencePaise !== 0) {
      const un = ((r.candidates ?? []) as any[]).filter((c) => !c.ticked && c.entryDate === "2025-10-31");
      if (un.length) {
        const t = await w.step("Tick the 31 Oct charges line (the app had not ticked it)", "POST", `/reconciliations/${id}/ticks`, { journalLineIds: un.map((c) => c.journalLineId), ticked: true });
        if (t.ok) { r = t.body; recordRec(rec, "Reconciliation after ticking the charges line by hand", r); } else rec.got("Tick charges line", `Refused (${t.status}): ${JSON.stringify(t.body)}`);
      } else rec.note("Difference is not nil and no unticked 31 Oct line exists to tick");
    }
    const fin2 = await w.step("Finish the reconciliation", "POST", `/reconciliations/${id}/finish`, {});
    rec.got("Finish attempt 2", fin2.ok ? `ACCEPTED (status ${fin2.body?.header?.status})` : `Refused (${fin2.status}): ${JSON.stringify(fin2.body)}`);
    const rep = await tryRead(rec, w, "Reconciliation report", `/reconciliations/${id}/report`);
    if (rep) {
      flat(rec, "Reconciliation report - uncleared lines", rep.unclearedLines ?? []);
      for (const k of Object.keys(rep)) if (rep[k] === null || typeof rep[k] !== "object") rec.got(`Reconciliation report - ${k}`, fmt(k, rep[k]));
      const unc = (rep.unclearedLines ?? []).reduce((t: number, l: any) => t + (l.inPaise ?? 0) - (l.outPaise ?? 0), 0);
      rec.got("Cleared balance + uncleared in - uncleared out", rs((r.clearedBalancePaise ?? 0) + unc));
      rec.got("Uncleared items count", (rep.unclearedLines ?? []).length);
    }
    const reg = await w.read("Open the HDFC register after finishing", regUrl(w, b.hdfc));
    recordRegister(rec, "HDFC register after charges", reg);
    rec.got("Beginning balance the app would carry into November", (rep?.endingBalancePaise !== undefined) ? rs(rep.endingBalancePaise) : "not shown");
    const hist = await tryRead(rec, w, "Reconciliation history for HDFC", `/reconciliations?companyId=${w.companyId}&accountCode=${b.hdfc}`);
    if (hist) flat(rec, "Reconciliation history", Array.isArray(hist) ? hist.map((h: any) => h.header ?? h) : (hist.rows ?? [hist]));
    // The next reconciliation (November) - what does it start from?
    const nov = await w.step("Start the next reconciliation (HDFC to 30 Nov 2025, statement ending Rs 84,066, to see its beginning balance)", "POST", "/reconciliations",
      { companyId: w.companyId, accountCode: b.hdfc, statementEndDate: "2025-11-30", statementEndingBalancePaise: 8_406_600 });
    if (nov.ok) {
      recordRec(rec, "November reconciliation as first opened", nov.body);
      rec.got("November reconciliation header", JSON.stringify(nov.body.header));
    } else rec.got("Start November reconciliation", `Refused (${nov.status}): ${JSON.stringify(nov.body)}`);
  } finally { await w.close(); }
});

card("TST-R12-2", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    rec.how("API (October world through event 22; register read before and after the Rs 354 charges)");
    const b = await buildOctoberUntilCharges(w);
    recordRegister(rec, "HDFC register for October (before the charges)", await w.read("Open the HDFC register for October", regUrl(w, b.hdfc)));
    const from10 = await tryRead(rec, w, "Open the HDFC register starting from 10 Oct 2025", regUrl(w, b.hdfc, "2025-10-10"));
    if (from10) recordRegister(rec, "HDFC register from 10 Oct 2025", from10);
    recordRegister(rec, "Cash register for October", await w.read("Open the Cash register", regUrl(w, "CASH")));
    const mark = w.entryCount();
    const lineId = await lineIdOn(w, b.hdfc, "2025-10-31");
    await w.step("Post the Rs 354 bank charges from the feed (Bank Charges 300 + GST 54)", "POST", `/bank-feed/lines/${lineId}/add`, { splits: CHARGES_SPLITS, partyName: "HDFC Bank", confirm: true });
    w.journalsSince(mark, "Bank charges posted from the feed");
    recordRegister(rec, "HDFC register after the charges", await w.read("Open the HDFC register again after the charges", regUrl(w, b.hdfc)));
    const from10b = await tryRead(rec, w, "Open the HDFC register from 10 Oct 2025 again", regUrl(w, b.hdfc, "2025-10-10"));
    if (from10b) recordRegister(rec, "HDFC register from 10 Oct 2025 (after charges)", from10b);
    const tb: any[] = await w.read("Trial Balance at 31 Oct 2025 (to tie the register closings)", `/reports/trial-balance?businessId=${w.businessId}&asAtDate=2025-10-31`);
    rec.table("HDFC and Cash in the Trial Balance", ["Account", "Debit", "Credit"], tb.filter((x) => x.account === b.hdfc || x.account === "CASH").map((x) => [String(x.account), rs(x.debitPaise), rs(x.creditPaise)]));
  } finally { await w.close(); }
});

card("TST-R12-3", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    rec.how("API (company with HDFC opening Rs 50,000; the 4-line HDFC CSV inspected, previewed, committed, then re-imported)");
    await w.company("Demo Books");
    await w.setup("Add the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
    const hdfc = await w.bank("HDFC Current");
    await w.setup(`Opening balance: HDFC ${rs(RS(50_000))} at ${d("2025-10-01")}`, "POST", "/opening-balances",
      { businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] });
    const tbUrl = `/reports/trial-balance?businessId=${w.businessId}&asAtDate=2025-10-31`;
    const tbBefore = await w.read("Trial Balance before the statement is imported", tbUrl);
    const jlBefore = (w.r.db.prepare("SELECT COUNT(*) AS n FROM journal_lines").get() as { n: number }).n;
    const sl = (): number => (w.r.db.prepare("SELECT COUNT(*) AS n FROM bank_statement_lines").get() as { n: number }).n;

    const file = { fileName: "hdfc-oct.csv", contentBase64: Buffer.from(OCT_STATEMENT, "utf8").toString("base64") };
    const inspected = await w.step("Read the HDFC October bank statement file", "POST", "/bank-statements/inspect", file);
    rec.got("Inspect", inspected.ok ? JSON.stringify({ headers: inspected.body.headers, rowCount: inspected.body.rowCount, suggestedMap: inspected.body.suggestedMap }) : `Refused (${inspected.status}): ${JSON.stringify(inspected.body)}`);
    if (!inspected.ok) return;
    const run = { ...file, companyId: w.companyId, accountCode: hdfc, businessId: w.businessId, columnMap: inspected.body.suggestedMap, dateFormat: "DD/MM/YYYY" };
    const logImport = (label: string, r: any): void => {
      rec.got(`${label} - answer`, r.ok ? "ACCEPTED" : `Refused/failed (${r.status}): ${JSON.stringify(r.body)}`);
      if (r.ok) for (const k of Object.keys(r.body)) rec.got(`${label} - ${k}`, fmt(k, r.body[k]));
    };
    const prev = await w.step("Preview the import (nothing should be written)", "POST", "/bank-statements/preview", run);
    logImport("Preview", prev);
    rec.got("Statement lines stored after the preview", sl());
    const com = await w.step("Commit the import", "POST", "/bank-statements/commit", run);
    logImport("Commit", com);
    rec.got("Statement lines stored after the commit", sl());
    const again = await w.step("Import the same file again", "POST", "/bank-statements/commit", run);
    logImport("Re-import", again);
    rec.got("Statement lines stored after the re-import", sl());
    const imports = await tryRead(rec, w, "Import history for HDFC", `/bank-statements/imports?companyId=${w.companyId}&accountCode=${hdfc}`);
    if (imports) flat(rec, "Import history", Array.isArray(imports) ? imports : (imports.imports ?? [imports]));
    await recordBankLines(rec, w, hdfc, "Bank lines after the import");
    rec.got("Journal lines before the statement", jlBefore);
    rec.got("Journal lines after the statement (books unchanged if equal)", (w.r.db.prepare("SELECT COUNT(*) AS n FROM journal_lines").get() as { n: number }).n);
    const tbAfter = await w.read("Trial Balance after the statement is imported", tbUrl);
    rec.got("Trial Balance identical before and after the import", JSON.stringify(tbBefore) === JSON.stringify(tbAfter) ? "Yes" : "NO");
  } finally { await w.close(); }
});

/** Lean October for card 4: INV-001 on credit, the Cash to HDFC transfer, the statement loaded, the charges rule. Nothing matched yet. */
async function leanWorld(w: World): Promise<{ hdfc: string; raman: string }> {
  await w.company("Demo Books");
  await w.setup("Add the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
  const raman = await w.customer("Raman Books");
  const novel = await w.item("Novel A", { trackStock: true });
  await w.setup('Add expense account "Bank Charges"', "POST", "/accounts", { companyId: w.companyId, code: "BANK_CHARGES", name: "Bank Charges", type: "EXPENSE" });
  const hdfc = await w.bank("HDFC Current");
  await w.setup("Opening balances at 1 Oct 2025: HDFC Rs 50,000, Cash Rs 20,000", "POST", "/opening-balances",
    { businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] });
  await w.setup("Opening stock, 150 Novel A at Rs 100 each", "POST", "/inventory/movements", { itemId: novel, movementType: "OPENING", quantity: 150, unitCostPaise: RS(100), businessId: w.businessId, occurredOn: "2025-10-01" });
  await w.setup("Invoice INV-001 to Raman Books on credit, 118 Novel A at Rs 200, 2 Oct 2025", "POST", "/invoices", {
    id: "inv-001", businessId: w.businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0,
    lines: [{ itemId: novel, description: "Novel A", quantity: 118, unitPricePaise: RS(200) }],
  });
  await w.setup("Finalise INV-001", "POST", "/invoices/inv-001/finalize", {});
  await w.setup("Fair cash banked: Rs 12,000 moved from Cash to HDFC on 3 Oct 2025", "POST", "/internal-transfers",
    { businessId: w.businessId, date: "2025-10-03", fromAccount: "CASH", toAccount: hdfc, amountPaise: RS(12_000), memo: "Fair cash banked" });
  const file = { fileName: "hdfc-oct.csv", contentBase64: Buffer.from(OCT_STATEMENT, "utf8").toString("base64") };
  const inspected = await w.setup("Read the HDFC October bank statement file (4 lines)", "POST", "/bank-statements/inspect", file);
  await w.setup("Load the HDFC October statement into the bank feed", "POST", "/bank-statements/commit",
    { ...file, companyId: w.companyId, accountCode: hdfc, businessId: w.businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" });
  await w.setup('Bank rule "Bank charges" (pre-fill only)', "POST", "/bank-rules",
    { companyId: w.companyId, name: "Bank charges", action: "ADD", targetAccount: "BANK_CHARGES", direction: "OUT", conditions: [{ field: "DESCRIPTION", operator: "CONTAINS", valueText: "chgs" }] });
  return { hdfc, raman };
}

card("TST-R12-4", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    rec.how("API (lean October: INV-001 on credit, Cash to HDFC transfer, statement loaded; then the three card steps)");
    const { hdfc, raman } = await leanWorld(w);
    const pnl = (basis: string): string => `/reports/profit-and-loss?businessId=${w.businessId}&fromDate=2025-10-01&toDate=2025-10-31&basis=${basis}`;
    const cf = `/reports/cash-flow?businessId=${w.businessId}&from=2025-10-01&to=2025-10-31`;
    const rcv = async (text: string, title: string): Promise<void> => {
      const x = await tryRead(rec, w, text, `/reports/receivables?businessId=${w.businessId}`);
      if (x) { flat(rec, title, x); rec.got(`${title} - total outstanding`, rs((x as any[]).reduce((t, r) => t + (r.outstandingPaise ?? 0), 0))); }
    };
    await rcv("Receivables list before the match", "Receivables before the INV-001 match");
    await recordBankLines(rec, w, hdfc, "Bank lines before any match");

    // Step 1: match the 8 Oct NEFT to INV-001
    const m1 = w.entryCount();
    const neft = await lineIdOn(w, hdfc, "2025-10-08");
    const r1 = await tryStep(rec, w, "Step 1: match the 8 Oct NEFT to INV-001", "Match the Rs 23,600 NEFT of 8 Oct to INV-001 as its payment", "POST", `/bank-feed/lines/${neft}/match`,
      { documents: [{ kind: "INVOICE", id: "inv-001", amountPaise: RS(23_600) }], paymentMode: "NEFT", confirm: true });
    if (r1) rec.got("Step 1 - bank line status after the match", String(r1.line?.status ?? ""));
    w.journalsSince(m1, "Step 1: INV-001 match");
    rec.got("Step 1 - journal entries posted", w.entryCount() - m1);
    await rcv("Receivables list after the match", "Receivables after the INV-001 match");
    const st = await tryRead(rec, w, "Open Raman Books' statement", `/reports/customer-statement?customerId=${raman}&businessId=${w.businessId}`);
    if (st) { flat(rec, "Raman statement", st.rows ?? []); for (const k of Object.keys(st)) if (k !== "rows" && (st[k] === null || typeof st[k] !== "object")) rec.got(`Raman statement - ${k}`, fmt(k, st[k])); }

    // Before the transfer match: P&L and cash-flow for October
    const pnlCashBefore = await tryRead(rec, w, "P&L 1-31 Oct, cash basis, before the transfer match", pnl("CASH"));
    const cfBefore = await tryRead(rec, w, "Cash-flow 1-31 Oct before the transfer match", cf);

    // Step 2: match the 12,000 cash deposit to the transfer
    const m2 = w.entryCount();
    const dep = await lineIdOn(w, hdfc, "2025-10-03");
    const cand = await tryRead(rec, w, "Ask which books entries the 3 Oct Rs 12,000 bank line could match", `/bank-feed/lines/${dep}/matches`);
    if (cand) flat(rec, "Possible matches for the 12,000 deposit", cand.postedLines ?? []);
    const tr = (cand?.postedLines as any[] | undefined)?.find((p) => p.sourceType === "INTERNAL_TRANSFER");
    if (tr) {
      const r2 = await tryStep(rec, w, "Step 2: match the 12,000 deposit to the transfer", "Match the Rs 12,000 cash deposit to the Cash to HDFC transfer of 3 Oct", "POST", `/bank-feed/lines/${dep}/match`, { journalLineIds: [tr.journalLineId] });
      if (r2) rec.got("Step 2 - bank line status after the match", String(r2.line?.status ?? ""));
    } else rec.note("The app offered no internal-transfer entry to match the 12,000 deposit against");
    w.journalsSince(m2, "Step 2: transfer match");
    rec.got("Step 2 - journal entries posted", w.entryCount() - m2);
    const pnlCashAfter = await tryRead(rec, w, "P&L 1-31 Oct, cash basis, after the transfer match", pnl("CASH"));
    const cfAfter = await tryRead(rec, w, "Cash-flow 1-31 Oct after the transfer match", cf);
    rec.got("P&L cash basis identical before and after the transfer match", JSON.stringify(pnlCashBefore) === JSON.stringify(pnlCashAfter) ? "Yes" : "NO");
    rec.got("Cash-flow identical before and after the transfer match", JSON.stringify(cfBefore) === JSON.stringify(cfAfter) ? "Yes" : "NO");
    rec.got("P&L cash basis after the transfer match (full)", JSON.stringify(pnlCashAfter));
    rec.got("Cash-flow after the transfer match (full)", JSON.stringify(cfAfter));

    // Step 3: charges
    const m3 = w.entryCount();
    const chg = await lineIdOn(w, hdfc, "2025-10-31");
    const q = await tryRead(rec, w, "Open the queue entry for the 31 Oct charges line (to see the rule's pre-fill)", `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}&status=FOR_REVIEW`);
    const e = (q?.lines as any[] | undefined)?.find((x) => x.line.id === chg);
    rec.got("Rule suggestion on the charges line", e ? JSON.stringify(e.suggestion) : "not shown");
    const r3 = await tryStep(rec, w, "Step 3: add the charges line", "Add the Rs 354 charges: Bank Charges 300 + Input CGST 27 + Input SGST 27", "POST", `/bank-feed/lines/${chg}/add`, { splits: CHARGES_SPLITS, partyName: "HDFC Bank", confirm: true });
    if (r3) rec.got("Step 3 - bank line status after the add", String(r3.line?.status ?? ""));
    w.journalsSince(m3, "Step 3: bank charges added");
    rec.got("Step 3 - journal entries posted", w.entryCount() - m3);
    await recordBankLines(rec, w, hdfc, "Bank lines after the three steps");
    recordRegister(rec, "HDFC register after the three steps", await w.read("Open the HDFC register", regUrl(w, hdfc)));
    const tb: any[] = await w.read("Trial Balance at 31 Oct 2025", `/reports/trial-balance?businessId=${w.businessId}&asAtDate=2025-10-31`);
    rec.table("Trial Balance (accounts touched)", ["Account", "Debit", "Credit"], tb.filter((x) => /HDFC|CASH|RECEIVABLES|BANK_CHARGES|INPUT/.test(String(x.account))).map((x) => [String(x.account), rs(x.debitPaise), rs(x.creditPaise)]));
  } finally { await w.close(); }
});

card("TST-R12-5", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    rec.how("API (a cheque payment recorded by hand, matched to a bank statement line, then cancelled from its own document)");
    await w.company("Project Books");
    await w.setup("Add the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
    const hdfc = await w.bank("HDFC Current");
    await w.setup("Opening balances at 1 Oct 2025: HDFC Rs 50,000", "POST", "/opening-balances",
      { businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] });
    const asha = await w.customer("Asha School");
    await w.setup("Invoice INV-A to Asha School on credit, Rs 5,900, 2 Oct 2025", "POST", "/invoices", {
      id: "inv-a", businessId: w.businessId, customerId: asha, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0,
      lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(5_900) }],
    });
    await w.setup("Finalise INV-A", "POST", "/invoices/inv-a/finalize", {});
    const pay = await w.setup("Record the Rs 5,900 cheque payment into HDFC, 28 Oct 2025", "POST", "/invoices/inv-a/payments", { amountPaise: RS(5_900), paidOn: "2025-10-28", moneyAccount: hdfc, paymentMode: "CHEQUE" });
    const csv = ["Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance", "30/10/25,CLG CHQ ASHA,,30/10/25,,\"5,900.00\",\"55,900.00\""].join("\r\n");
    const file = { fileName: "hdfc-chq.csv", contentBase64: Buffer.from(csv, "utf8").toString("base64") };
    const inspected = await w.setup("Read the bank statement file (1 line)", "POST", "/bank-statements/inspect", file);
    await w.setup("Load the statement into the bank feed", "POST", "/bank-statements/commit", { ...file, companyId: w.companyId, accountCode: hdfc, businessId: w.businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" });
    const lineId = await lineIdOn(w, hdfc, "2025-10-30");
    const cand = await tryRead(rec, w, "Ask which books entries the 30 Oct Rs 5,900 bank line could match", `/bank-feed/lines/${lineId}/matches`);
    if (cand) flat(rec, "Possible matches for the bank line", cand.postedLines ?? []);
    const pl = (cand?.postedLines as any[] | undefined)?.find((p) => p.sourceType === "INVOICE") ?? (cand?.postedLines as any[] | undefined)?.[0];
    if (!pl) { rec.note("The app offered no entry to match the bank line against, so the cancel guard could not be tried"); return; }
    const m = w.entryCount();
    const mt = await tryStep(rec, w, "Step 1: match the payment to the bank line", "Match the payment to the bank line", "POST", `/bank-feed/lines/${lineId}/match`, { journalLineIds: [pl.journalLineId] });
    if (mt) rec.got("Bank line status after the match", String(mt.line?.status ?? ""));
    rec.got("Journal entries posted by the match", w.entryCount() - m);
    const m2 = w.entryCount();
    const c = await w.step("Step 2: cancel the payment from its own document", "POST", `/payments/${pay.id}/cancel`, { reason: "test" });
    rec.got("Cancel the matched payment", c.ok ? `ACCEPTED (${c.status}) - the cancel went through` : `Refused (${c.status}): ${JSON.stringify(c.body)}`);
    rec.got("Journal entries posted by the cancel attempt", w.entryCount() - m2);
    await recordBankLines(rec, w, hdfc, "Bank lines after the cancel attempt");
    recordRegister(rec, "HDFC register after the cancel attempt", await w.read("Open the HDFC register", regUrl(w, hdfc)));
  } finally { await w.close(); }
});
