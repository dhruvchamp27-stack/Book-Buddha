/**
 * Area "dates" - Dates, locks and audit (11 cards). RECORD ONLY (S30-1): no expected figures live here.
 * Each card follows the workbook card's own steps, through the HTTP routes. Where no route exists
 * (restore of a backup; tampering with the stored audit log) the script says so on the card.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { area, d, rs, type CallResult, type Recorder, type World } from "./harness.js";
import { buildApi, resolveBackupsRoot } from "../src/api/server.js";
import { AccountingRepository } from "../src/database/repository.js";
import { todayAt } from "../src/database/test-clock.js";
import { istDateOf, registerToday } from "../src/database/ist-date.js";
import { resolveBackupFolder, restoreBackup } from "../src/backup/backup.js";

const C = { confirmBackdatedMonth: true } as const;
const { card } = area("dates");

// ---------------------------------------------------------------------------------------------
// Shared helpers (record only; none of them knows an expected figure).
// ---------------------------------------------------------------------------------------------
const said = (r: CallResult): string => (r.ok ? "ACCEPTED" : `Refused (${r.status}): ${r.body?.message ?? r.body?.error ?? JSON.stringify(r.body)}`);

/** One step whose answer is recorded (accepted or refused) together with every journal entry it posted. */
async function act(rec: Recorder, w: World, label: string, text: string, method: string, url: string, body?: unknown): Promise<CallResult> {
  const m = w.entryCount();
  const res = await w.step(text, method, url, body);
  rec.got(label, said(res));
  w.journalsSince(m, label);
  return res;
}

async function draftInvoice(w: World, customerId: string, amountPaise: number, date: string, businessId = w.businessId, account: "RECEIVABLES" | "CASH" = "RECEIVABLES"): Promise<string> {
  const inv = await w.setup(`Create a draft invoice of ${rs(amountPaise)} dated ${d(date)}${account === "CASH" ? " (paid at once in cash)" : ""}`, "POST", "/invoices", {
    businessId, customerId, paymentAccount: account, ...(account === "CASH" ? { moneyAccount: "CASH" } : {}), invoiceDate: date,
    lines: [{ description: "Books", quantity: 1, unitPricePaise: amountPaise }],
  });
  return inv.id;
}

/** Audit rows as a table, straight from the stored log. */
function auditTable(rec: Recorder, title: string, db: any, where = "", args: unknown[] = []): any[] {
  const rows = db.prepare(`SELECT id, action, actor_id, entity_type, entity_id, reason, before_values, after_values FROM audit_events ${where} ORDER BY id`).all(...args) as any[];
  rec.table(title, ["Event id", "Action", "Actor", "Entity type", "Entity id", "Reason", "Before", "After"],
    rows.map((r) => [r.id, r.action, r.actor_id ?? "(blank)", r.entity_type ?? "", r.entity_id ?? "", r.reason ?? "", r.before_values ?? "", r.after_values ?? ""]));
  return rows;
}

function dropAuditTriggers(db: any): void {
  const triggers = db.prepare("SELECT name FROM sqlite_master WHERE type='trigger' AND tbl_name='audit_events'").all() as Array<{ name: string }>;
  for (const t of triggers) db.exec(`DROP TRIGGER "${t.name}"`);
}

/** Trial balance as a table plus a flat string, to show "unchanged". */
async function trialBalance(rec: Recorder, w: World, title: string): Promise<string> {
  const tb = (await w.read(`Open the trial balance (${title})`, `/reports/trial-balance?businessId=${w.businessId}`)) as any[];
  rec.table(`Trial balance ${title}`, ["Account", "Debit", "Credit"], tb.map((r) => [String(r.account), rs(r.debitPaise), rs(r.creditPaise)]));
  return JSON.stringify(tb.map((r) => [r.account, r.debitPaise, r.creditPaise]));
}

/** Takes a backup through POST /backups, restores it through the library (there is no restore route) into a fresh folder. */
async function backupAndRestore(rec: Recorder, backupRes: any, backupsRoot: string): Promise<{ target: string; result: any }> {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bb-accept-restore-"));
  const target = path.join(tmp, "restored", "book-buddha.db");
  const result = await restoreBackup({ folder: resolveBackupFolder(backupsRoot, backupRes.id), targetDbPath: target });
  rec.note("Restore is not a route: the app has deliberately no restore HTTP route (backup.ts header). The restore was run by calling the app's restoreBackup function on the backup the route made, into a fresh folder.");
  return { target, result };
}

const CSV_B64 = (rows: string[]): string => Buffer.from(rows.join("\n")).toString("base64");
const IMPORT_MAP = { number: "Number", invoiceDate: "Date", customer: "Customer", description: "Description", quantity: "Qty", unitPrice: "Price" };

// ---------------------------------------------------------------------------------------------
card("TST-G-1", async (rec) => {
  const w = rec.world("2026-03-15");
  try {
    await w.company();
    const customer = await w.customer("Host School");
    const fy = await w.setup("Add the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
    const cashSale = await draftInvoice(w, customer, 1_000_000, "2026-03-10", w.businessId, "CASH");
    await act(rec, w, "Setup: cash sale dated 10 Mar (so the till holds money)", "Finalise the cash sale", "POST", `/invoices/${cashSale}/finalize`, {});
    const feb = await draftInvoice(w, customer, 100_000, "2026-02-10");
    const mar = await draftInvoice(w, customer, 100_000, "2026-03-10");
    const feb2 = await draftInvoice(w, customer, 100_000, "2026-02-12");

    await act(rec, w, "Feb invoice (dated 10 Feb), no confirm", "Finalise the invoice dated 10 Feb 2026 with no confirm", "POST", `/invoices/${feb}/finalize`, {});
    await act(rec, w, "Feb invoice (dated 10 Feb), with the confirm", "Finalise the same invoice with confirmBackdatedMonth", "POST", `/invoices/${feb}/finalize`, C);
    await act(rec, w, "Mar invoice (dated 10 Mar), no confirm", "Finalise the invoice dated 10 Mar 2026 with no confirm", "POST", `/invoices/${mar}/finalize`, {});
    await act(rec, w, "Cancel the Feb invoice (no confirm)", "Cancel the Feb invoice with no confirm (the reversal is dated today)", "POST", `/invoices/${feb}/cancel`, {});

    await w.setup("Lock the financial year 2025-26", "POST", `/financial-years/${fy.id}/lock`, { locked: true });
    await act(rec, w, "Second Feb invoice, year locked, no confirm", "Finalise the second Feb invoice (12 Feb) with the year locked, no confirm", "POST", `/invoices/${feb2}/finalize`, {});
    await act(rec, w, "Second Feb invoice, year locked, WITH confirm", "Finalise the second Feb invoice with the year locked AND confirmBackdatedMonth", "POST", `/invoices/${feb2}/finalize`, C);
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-G-2", async (rec) => {
  const w = rec.world("2026-12-01");
  try {
    await w.company();
    const customer = await w.customer("Host School");
    const nov30 = await draftInvoice(w, customer, 100_000, "2026-11-30");
    const dec1 = await draftInvoice(w, customer, 100_000, "2026-12-01");
    await act(rec, w, "Today 1 Dec, entry dated 30 Nov, no confirm", "With today 1 Dec 2026, finalise the invoice dated 30 Nov 2026, no confirm", "POST", `/invoices/${nov30}/finalize`, {});
    w.moveToday("2026-12-31");
    await act(rec, w, "Today 31 Dec, entry dated 1 Dec, no confirm", "With today 31 Dec 2026, finalise the invoice dated 1 Dec 2026, no confirm", "POST", `/invoices/${dec1}/finalize`, {});
    const today = await w.read("Read the app's today", "/settings/today");
    rec.got("App's today at the second step", JSON.stringify(today));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-G-3", async (rec) => {
  const w = rec.world("2026-03-15");
  try {
    await w.company();
    const customer = await w.customer("Host School");
    const hdfc = await w.bank("HDFC");
    const cashSale = await draftInvoice(w, customer, 1_000_000, "2026-03-10", w.businessId, "CASH");
    await act(rec, w, "Setup: cash sale dated 10 Mar", "Finalise the cash sale so the till holds money", "POST", `/invoices/${cashSale}/finalize`, {});

    const transfer = { businessId: w.businessId, date: "2026-02-10", fromAccount: "CASH", toAccount: hdfc, amountPaise: 100_000, memo: "Back-dated transfer" };
    await act(rec, w, "Internal transfer dated 10 Feb, no confirm", `Move ${rs(100_000)} from Cash to HDFC dated 10 Feb, no confirm`, "POST", "/internal-transfers", transfer);
    await act(rec, w, "Internal transfer dated 10 Feb, with confirm", "Same transfer with confirmBackdatedMonth", "POST", "/internal-transfers", { ...transfer, ...C });

    const voucher = { kind: "PAYMENT", businessId: w.businessId, date: "2026-02-11", moneyAccount: "CASH", lines: [{ account: "EXPENSE", amountPaise: 50_000, description: "Stationery" }], partyName: "Shop", narration: "Back-dated voucher" };
    await act(rec, w, "Money voucher dated 11 Feb, no confirm", `Pay ${rs(50_000)} out of Cash by voucher dated 11 Feb, no confirm`, "POST", "/vouchers", voucher);
    await act(rec, w, "Money voucher dated 11 Feb, with confirm", "Same voucher with confirmBackdatedMonth", "POST", "/vouchers", { ...voucher, ...C });

    const csv = ["Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance", "12/02/2026,UPI-OFFICE,REF-1,12/02/2026,\"2,000.00\",,\"1,000.00\""].join("\r\n");
    const file = { fileName: "hdfc-feb.csv", contentBase64: Buffer.from(csv, "utf8").toString("base64") };
    const inspected = await w.setup("Read the HDFC February statement file (1 line)", "POST", "/bank-statements/inspect", file);
    await w.setup("Load the statement into the bank feed", "POST", "/bank-statements/commit", { ...file, companyId: w.companyId, accountCode: hdfc, businessId: w.businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" });
    const q = await w.read("Open the bank feed for HDFC", `/bank-feed/lines?companyId=${w.companyId}&accountCode=${hdfc}`);
    const lineId = (q.lines as any[])[0].line.id as string;
    const add = { splits: [{ accountCode: "EXPENSE", amountPaise: 200_000 }], partyName: "Office", paymentMode: "UPI", confirm: true };
    await act(rec, w, "Bank-feed Add of the 12 Feb line, no confirm", "Add the 12 Feb bank line as an expense, no back-dated confirm", "POST", `/bank-feed/lines/${lineId}/add`, add);
    await act(rec, w, "Bank-feed Add of the 12 Feb line, with confirm", "Add the same line with confirmBackdatedMonth", "POST", `/bank-feed/lines/${lineId}/add`, { ...add, ...C });
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-N2-1", async (rec) => {
  const w = rec.world("2026-03-15");
  try {
    // The harness pins today in memory, and a pinned clock beats the stored setting. This card is about the stored
    // setting, so the pin is removed and today is set to 15 Mar the way a user would (with a reason: it moves back).
    registerToday(w.r.db, () => (w.r as any).storedToday() ?? istDateOf()); // the repository's own default clock
    rec.note("Script workaround: the harness's in-memory pin of today was replaced by the repository's own default clock (stored setting, else the real date) for this card, because a pinned clock wins over the stored setting. Today was then SET to 15 Mar 2026 through the same route, with a reason because the real date is later.");
    await w.step("Set today to 15 Mar 2026 (set-up for the card, reason given because it moves back from the real date)", "PUT", "/settings/today", { today: "2026-03-15", reason: "Set up the card: start at 15 Mar" });
    rec.got("Today at the start", JSON.stringify(await w.read("Read today", "/settings/today")));

    const noReason = await w.step("Set today to 1 Mar 2026 with NO reason", "PUT", "/settings/today", { today: "2026-03-01" });
    rec.got("1 Mar, no reason", said(noReason));
    rec.got("Today after the refusal", JSON.stringify(await w.read("Read today", "/settings/today")));
    const withReason = await w.step("Set today to 1 Mar 2026 WITH a reason", "PUT", "/settings/today", { today: "2026-03-01", reason: "Catching up February" });
    rec.got("1 Mar, with reason", said(withReason) + " " + JSON.stringify(withReason.body));
    const fwd = await w.step("Set today to 20 Mar 2026 with no reason", "PUT", "/settings/today", { today: "2026-03-20" });
    rec.got("20 Mar, no reason", said(fwd) + " " + JSON.stringify(fwd.body));
    auditTable(rec, "Audit log: today changes", w.r.db, "WHERE action = 'settings.today_changed'");
    const v = await w.read("Verify the audit chain", "/audit/verify");
    rec.got("Audit verify", JSON.stringify(v));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-N2-2", async (rec) => {
  const w = rec.world("2026-03-15");
  try {
    await w.company();
    await w.customer("Host School");
    const csv = ["Number,Date,Customer,Description,Qty,Price", "IMP-FEB,2026-02-10,Host School,Design,1,100", "IMP-MAR,2026-03-10,Host School,Design,1,100"];
    const body = { kind: "invoices", fileName: "inv.csv", contentBase64: CSV_B64(csv), companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD", columnMap: IMPORT_MAP };
    const prev = await w.step("Preview the import (a Feb row and a Mar row)", "POST", "/imports/preview", body);
    rec.got("Preview", said(prev) + " " + JSON.stringify({ created: prev.body?.created, failed: prev.body?.failed, backdated: prev.body?.backdated }));
    const before = w.entryCount();
    const noConfirm = await w.step("Commit the import with no confirm", "POST", "/imports/commit", body);
    rec.got("Commit without confirm", said(noConfirm));
    rec.got("Journal entries posted by the refused commit", w.entryCount() - before);
    const m = w.entryCount();
    const confirmed = await w.step("Commit the import with confirmBackdatedMonth", "POST", "/imports/commit", { ...body, ...C });
    rec.got("Commit with confirm", said(confirmed) + " " + JSON.stringify({ created: confirmed.body?.created, skipped: confirmed.body?.skipped, failed: confirmed.body?.failed, backdated: confirmed.body?.backdated }));
    w.journalsSince(m, "Import commit");
    auditTable(rec, "Audit log: import events", w.r.db, "WHERE action = 'import.committed'");

    // Restore part
    const set = await w.step("Set today to 20 Mar 2026 (the stored setting)", "PUT", "/settings/today", { today: "2026-03-20" });
    rec.got("Today stored before the backup", JSON.stringify(set.body));
    const backup = await w.step("Take a backup (database only)", "POST", "/backups", { scope: "DATABASE_ONLY", label: "n2-2" });
    rec.got("Backup", said(backup) + (backup.ok ? ` id ${backup.body.id}` : ""));
    if (backup.ok) {
      const { target, result } = await backupAndRestore(rec, backup.body, resolveBackupsRoot(":memory:"));
      rec.got("Restore warnings", (result.warnings ?? []).join(" | "));
      const first = new AccountingRepository(target);
      rec.got("Today right after the restore", JSON.stringify(first.getTodaySetting()));
      auditTable(rec, "Restored books: today and restore audit events", first.db, "WHERE action IN ('settings.today_changed','backup.restored')");
      rec.got("Restored books: audit verify", JSON.stringify(first.verifyAuditChain()));
      first.close();
      const second = new AccountingRepository(target);
      rec.got("Today after closing and re-opening the restored books (a restart)", JSON.stringify(second.getTodaySetting()));
      second.close();
      fs.rmSync(path.dirname(path.dirname(target)), { recursive: true, force: true });
    }
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-N4", async (rec) => {
  const w = rec.world("2026-03-15");
  try {
    await w.company();
    const customer = await w.customer("Host School");
    const supplier = await w.supplier("Paper Co");

    // 1. Cancel a bill and an expense with a reason.
    const bill = await w.setup(`Create a draft purchase bill of ${rs(200_000)} dated ${d("2026-03-10")}`, "POST", "/purchase-bills",
      { businessId: w.businessId, supplierId: supplier, number: "PB-1", billDate: "2026-03-10", paymentAccount: "PAYABLES", lines: [{ description: "Paper", quantity: 1, unitPricePaise: 200_000 }] });
    await act(rec, w, "Finalise the bill", "Finalise the bill", "POST", `/purchase-bills/${bill.id}/finalize`, {});
    await act(rec, w, "Cancel the bill with a reason", "Cancel the bill, reason \"Entered twice\"", "POST", `/purchase-bills/${bill.id}/cancel`, { reason: "Entered twice" });
    const exp = await w.setup(`Create a draft cash expense of ${rs(50_000)} dated ${d("2026-03-10")}`, "POST", "/expenses",
      { businessId: w.businessId, number: "EXP-1", expenseDate: "2026-03-10", description: "Stall rent", amountPaise: 50_000, paymentAccount: "CASH", moneyAccount: "CASH" });
    await act(rec, w, "Finalise the expense", "Finalise the expense", "POST", `/expenses/${exp.id}/finalize`, {});
    await act(rec, w, "Cancel the expense with a reason", "Cancel the expense, reason \"Wrong amount\"", "POST", `/expenses/${exp.id}/cancel`, { reason: "Wrong amount" });
    auditTable(rec, "Audit events for the bill and the expense", w.r.db, "WHERE entity_id IN (?, ?)", [bill.id, exp.id]);

    // 2. Open a project by id and edit it.
    const project = await w.setup("Create the project \"Pune Book Fair\"", "POST", "/projects", { companyId: w.companyId, customerId: customer, name: "Pune Book Fair", startsAt: "2026-03-10", endsAt: "2026-03-12" });
    const g1 = await w.read("Open the project by its id", `/projects/${project.id}`);
    rec.got("Project as opened", JSON.stringify(g1));
    const patch = await w.step("Edit the project: new name and end date", "PATCH", `/projects/${project.id}`, { name: "Pune Book Fair 2026", endsAt: "2026-03-14" });
    rec.got("Project edit", said(patch));
    const g2 = await w.read("Open the project again", `/projects/${project.id}`);
    rec.got("Project after the edit", JSON.stringify(g2));
    auditTable(rec, "Audit events for the project", w.r.db, "WHERE entity_id = ?", [project.id]);

    // 3. All-payments list.
    const inv = await draftInvoice(w, customer, 500_000, "2026-03-10");
    await act(rec, w, "Finalise the invoice", "Finalise the Rs 5,000 invoice", "POST", `/invoices/${inv}/finalize`, {});
    const p1 = await act(rec, w, "Receipt 1 (Rs 2,000, 11 Mar)", "Receive Rs 2,000 on 11 Mar", "POST", `/invoices/${inv}/payments`, { amountPaise: 200_000, paidOn: "2026-03-11" });
    await act(rec, w, "Receipt 2 (Rs 1,000, 12 Mar)", "Receive Rs 1,000 on 12 Mar", "POST", `/invoices/${inv}/payments`, { amountPaise: 100_000, paidOn: "2026-03-12" });
    await act(rec, w, "Cancel receipt 1", "Cancel receipt 1", "POST", `/payments/${p1.body.id}/cancel`, { reason: "Cheque bounced" });
    const bill2 = await w.setup("Create a second draft purchase bill of Rs 1,500 dated 10 Mar 2026", "POST", "/purchase-bills", { businessId: w.businessId, supplierId: supplier, number: "PB-2", billDate: "2026-03-10", paymentAccount: "PAYABLES", lines: [{ description: "Paper", quantity: 1, unitPricePaise: 150_000 }] });
    await act(rec, w, "Finalise the second bill", "Finalise the second bill", "POST", `/purchase-bills/${bill2.id}/finalize`, {});
    await act(rec, w, "Pay the second bill Rs 1,000 on 13 Mar", "Pay the supplier Rs 1,000 on 13 Mar", "POST", "/supplier-payments", { billId: bill2.id, amountPaise: 100_000, paidOn: "2026-03-13", moneyAccount: "CASH" });
    const pays = await w.read("Open the all-payments list (customer)", `/payments?companyId=${w.companyId}`);
    rec.table("All payments (customer)", ["Raw row"], (pays as any[]).map((p) => [JSON.stringify(p)]));
    const spays = await w.read("Open the all-payments list (supplier)", `/payments?companyId=${w.companyId}&kind=supplier`);
    rec.table("All payments (supplier)", ["Raw row"], (spays as any[]).map((p) => [JSON.stringify(p)]));

    // 4. Opening set overlapping posted documents.
    const op = { businessId: w.businessId, asAt: "2026-03-20", lines: [{ account: "CASH", debitPaise: 1_000_000, creditPaise: 0 }] };
    await act(rec, w, "Opening set dated 20 Mar (after posted documents), no confirm", "Save an opening set dated 20 Mar 2026 with documents already posted before it, no confirm", "POST", "/opening-balances", op);
    await act(rec, w, "Opening set dated 20 Mar, with confirmOpeningOverlap", "Same opening set with confirmOpeningOverlap", "POST", "/opening-balances", { ...op, confirmOpeningOverlap: true });
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-FY-1", async (rec) => {
  const w = rec.world("2026-01-20");
  try {
    await w.company();
    const customer = await w.customer("Host School");
    const fy = await w.setup("Add the financial year 2025-26", "POST", "/financial-years", { businessId: w.businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
    const biz2 = (await w.setup("Create a second business \"Stationery\"", "POST", "/businesses", { companyId: w.companyId, name: "Stationery" })).id as string;
    const invB = await draftInvoice(w, customer, 100_000, "2026-01-05");
    await act(rec, w, "Setup: invoice B (5 Jan) finalised before the lock", "Finalise invoice B dated 5 Jan 2026", "POST", `/invoices/${invB}/finalize`, {});
    const invA = await draftInvoice(w, customer, 200_000, "2026-01-10");
    const inv2 = await draftInvoice(w, customer, 300_000, "2026-01-11", biz2);

    await w.setup("Lock FY 2025-26 (first business)", "POST", `/financial-years/${fy.id}/lock`, { locked: true });
    await act(rec, w, "Finalise invoice A dated 10 Jan, year locked", "Finalise the invoice dated 10 Jan 2026 in the locked year", "POST", `/invoices/${invA}/finalize`, {});
    await act(rec, w, "Payment dated 12 Jan, year locked", "Record a payment of Rs 500 on invoice B dated 12 Jan 2026 in the locked year", "POST", `/invoices/${invB}/payments`, { amountPaise: 50_000, paidOn: "2026-01-12" });
    await act(rec, w, "Cancel invoice B (Jan 2026 invoice) today, year locked", "Cancel invoice B today (20 Jan 2026)", "POST", `/invoices/${invB}/cancel`, {});
    await act(rec, w, "Other business: finalise an invoice dated 11 Jan while the first business is locked", "Finalise a Jan invoice for the second business", "POST", `/invoices/${inv2}/finalize`, {});

    const csv = ["Number,Date,Customer,Description,Qty,Price", "IMP-L1,2026-01-11,Host School,Design,1,100", "IMP-L2,2026-01-12,Host School,Design,1,200"];
    const imp = await w.step("Import two January rows into the locked business", "POST", "/imports/commit",
      { kind: "invoices", fileName: "inv.csv", contentBase64: CSV_B64(csv), companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD", columnMap: IMPORT_MAP });
    rec.got("Import into the locked year", said(imp) + (imp.ok ? " " + JSON.stringify(imp.body).slice(0, 1200) : ""));

    // The sheet says the cancel works and its reversal is dated today. Today (20 Jan) is INSIDE the locked year, so it is also tried once today is after the year end.
    w.moveToday("2026-04-10");
    await act(rec, w, "Cancel invoice B with today moved to 10 Apr 2026 (after the year end), year locked", "Cancel invoice B today (10 Apr 2026)", "POST", `/invoices/${invB}/cancel`, {});

    await act(rec, w, "Reopen the year with NO reason", "Reopen FY 2025-26 with no reason", "POST", `/financial-years/${fy.id}/lock`, { locked: false });
    await act(rec, w, "Lock the year again", "Lock FY 2025-26 again", "POST", `/financial-years/${fy.id}/lock`, { locked: true });
    await act(rec, w, "Reopen the year WITH a reason", "Reopen FY 2025-26, reason \"Late bill to post\"", "POST", `/financial-years/${fy.id}/lock`, { locked: false, reason: "Late bill to post" });
    await act(rec, w, "Finalise invoice A after reopening (today is now April, so the past-month confirm is given)", "Finalise invoice A dated 10 Jan 2026 again, with the past-month confirm", "POST", `/invoices/${invA}/finalize`, C);
    auditTable(rec, "Audit events for the financial year (lock and reopen)", w.r.db, "WHERE entity_id = ?", [fy.id]);
    const v = await w.read("Verify the audit chain", "/audit/verify");
    rec.got("Audit verify", JSON.stringify(v));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
// The October 2025 world (same as rep.run.ts, copied; not imported)
// ---------------------------------------------------------------------------------------------
const OCT_STATEMENT = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "03/10/25,CASH DEPOSIT-FAIR,,03/10/25,,\"12,000.00\",\"62,000.00\"",
  "08/10/25,NEFT CR-RAMAN BOOKS,UTR123,08/10/25,,\"23,600.00\",\"85,600.00\"",
  "20/10/25,UPI-PRINTING HOUSE,UPI-20OCT,20/10/25,\"1,180.00\",,\"84,420.00\"",
  "31/10/25,CHGS INCL GST,,31/10/25,354.00,,\"84,066.00\"",
].join("\r\n");

const RS = (rupees: number): number => rupees * 100;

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

  await w.setup(`Event 1: opening balances at ${d("2025-10-01")}: HDFC ${rs(RS(50_000))}, Cash ${rs(RS(20_000))}`, "POST", "/opening-balances",
    { businessId: w.businessId, asAt: "2025-10-01", lines: [{ account: hdfc, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] });
  const openRaman = (await w.setup(`Event 2: Raman Books owes ${rs(RS(5_900))} at ${d("2025-10-01")} (opening balance)`, "POST", "/opening-customer-balances",
    { businessId: w.businessId, customerId: raman, asAt: "2025-10-01", amountPaise: RS(5_900), incomePaise: 0 })).id;
  const openOm = (await w.setup(`Event 3: we owe Om Publishers ${rs(RS(3_000))} at ${d("2025-10-01")} (opening balance)`, "POST", "/opening-supplier-balances",
    { businessId: w.businessId, supplierId: om, asAt: "2025-10-01", amountPaise: RS(3_000) })).id;
  await w.setup(`Event 4: opening stock, 150 Novel A at ${rs(RS(100))} each`, "POST", "/inventory/movements",
    { itemId: novel, movementType: "OPENING", quantity: 150, unitCostPaise: RS(100), businessId: w.businessId, occurredOn: "2025-10-01" });

  await w.setup(`Event 5: invoice INV-001 to Raman Books on credit, 118 Novel A at ${rs(RS(200))}, ${d("2025-10-02")}`, "POST", "/invoices", {
    id: "inv-001", businessId: w.businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0,
    lines: [{ itemId: novel, description: "Novel A", quantity: 118, unitPricePaise: RS(200) }],
  });
  await w.setup("Finalise INV-001", "POST", "/invoices/inv-001/finalize", {});
  await w.setup(`Event 6: project cash banked, ${rs(RS(12_000))} moved from Cash to HDFC on ${d("2025-10-03")}`, "POST", "/internal-transfers",
    { businessId: w.businessId, date: "2025-10-03", fromAccount: "CASH", toAccount: hdfc, amountPaise: RS(12_000), memo: "Fair cash banked" });
  await w.setup(`Event 7: the opening balance owed to Om Publishers paid in cash, ${rs(RS(3_000))}, ${d("2025-10-06")}`, "POST", `/opening-supplier-balances/${openOm}/settlements`,
    { amountPaise: RS(3_000), paidOn: "2025-10-06", moneyAccount: "CASH" });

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

  await w.setup(`Event 22: the ${d("2025-10-25")} payment of ${rs(RS(5_000))} cancelled by reversal (today is ${d("2025-10-31")})`, "POST", `/payments/${pay}/cancel`, { reason: "Recorded in error" });
  await w.setup(`Event 23: the ${rs(RS(354))} bank charges of ${d("2025-10-31")} added as Bank Charges ${rs(RS(300))} plus GST ${rs(RS(54))}`, "POST", `/bank-feed/lines/${await lineOn("2025-10-31")}/add`, {
    splits: [{ accountCode: "BANK_CHARGES", amountPaise: RS(300) }, { accountCode: "INPUT_CGST", amountPaise: RS(27) }, { accountCode: "INPUT_SGST", amountPaise: RS(27) }],
    partyName: "HDFC Bank", confirm: true,
  });
  return { hdfc, cashAccount: "CASH" };
}

card("TST-FY-2", async (rec) => {
  const w = rec.world("2025-10-31");
  try {
    await buildOctober(w);
    const before = await trialBalance(rec, w, "before the lock (October world)");
    const v0 = await w.read("Verify the audit chain before the lock", "/audit/verify");
    rec.got("Audit verify before the lock", JSON.stringify(v0));
    const years = await w.read("Find the financial year", `/financial-years?businessId=${w.businessId}`);
    const fyId = (years as any[])[0].id as string;
    await w.setup("Lock FY 2025-26", "POST", `/financial-years/${fyId}/lock`, { locked: true });
    const m = w.entryCount();
    const draft = await w.step(`Create a draft cash expense of ${rs(RS(500))} dated ${d("2025-10-31")}`, "POST", "/expenses",
      { id: "exp-locked", businessId: w.businessId, number: "EXP-LOCKED", expenseDate: "2025-10-31", description: "Late cash expense", amountPaise: RS(500), paymentAccount: "CASH", moneyAccount: "CASH" });
    rec.got("Creating the draft expense in the locked year", said(draft));
    if (draft.ok) {
      const fin = await w.step("Finalise the cash expense", "POST", "/expenses/exp-locked/finalize", {});
      rec.got("Finalising the cash expense in the locked year", said(fin));
    }
    w.journalsSince(m, "Cash expense in the locked year");
    const after = await trialBalance(rec, w, "after the refused expense");
    rec.got("Trial balance identical before and after", before === after ? "Yes, identical" : "NO, it changed");
    const v = await w.read("Verify the audit chain", "/audit/verify");
    rec.got("Audit verify after", JSON.stringify(v));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-R6-1", async (rec) => {
  rec.how("API + stored-database edit (no route edits the audit log, so the tamper is SQL on the throwaway in-memory database, which is the copy)");
  const w = rec.world("2026-03-15");
  try {
    await w.company();
    const customer = await w.customer("Host School");
    const inv = await draftInvoice(w, customer, 100_000, "2026-03-10");
    await w.setup("Finalise the invoice", "POST", `/invoices/${inv}/finalize`, {});
    await w.setup("Set today to 16 Mar (stored)", "PUT", "/settings/today", { today: "2026-03-16", reason: "catch-up" });
    await w.setup("Set today to 17 Mar (stored)", "PUT", "/settings/today", { today: "2026-03-17" });
    const clean = await w.read("Verify the audit chain on the clean log", "/audit/verify");
    rec.got("Clean verify", JSON.stringify(clean));
    const rows = auditTable(rec, "Audit log before the tamper", w.r.db);
    const target = rows.find((r) => r.action === "settings.today_changed");
    rec.got("Event chosen for the tamper", `event ${target.id} (${target.action}), reason before: ${target.reason ?? "none"}`);
    try { w.r.db.prepare("UPDATE audit_events SET reason = 'forged' WHERE id = ?").run(target.id); rec.got("Edit with the guard in place", "ACCEPTED"); }
    catch (e) { rec.got("Edit with the guard in place", `Blocked: ${(e as Error).message}`); }
    dropAuditTriggers(w.r.db);
    rec.note("Not a user action: to simulate a tamperer who bypasses the app, the append-only guards were dropped on the in-memory copy, then the reason was changed to \"forged\".");
    w.r.db.prepare("UPDATE audit_events SET reason = 'forged' WHERE id = ?").run(target.id);
    const broken = await w.read("Verify the audit chain after the edit", "/audit/verify");
    rec.got("Verify after the edit", JSON.stringify(broken));
  } finally {
    await w.close();
  }

  // The five-event log, three ways.
  const fiveEvents = async (label: string, tamper: (db: any) => void): Promise<void> => {
    const f = rec.world("2026-03-15");
    try {
      for (const day of ["16", "17", "18", "19", "20"]) await f.setup(`Five-event log (${label}): set today to ${day} Mar`, "PUT", "/settings/today", { today: `2026-03-${day}`, reason: `step ${day}` });
      const n = (f.r.db.prepare("SELECT COUNT(*) AS n FROM audit_events").get() as { n: number }).n;
      const ok = await f.read(`Five-event log (${label}): verify before the tamper`, "/audit/verify");
      rec.got(`Five-event log, ${label}: events / verify before`, `${n} events; ${JSON.stringify(ok)}`);
      dropAuditTriggers(f.r.db);
      tamper(f.r.db);
      const res = await f.read(`Five-event log (${label}): verify after the tamper`, "/audit/verify");
      rec.got(`Five-event log, ${label}: verify after`, JSON.stringify(res));
    } finally {
      await f.close();
    }
  };
  await fiveEvents("edit event 3", (db) => db.prepare("UPDATE audit_events SET reason = 'forged' WHERE id = 3").run());
  await fiveEvents("delete event 3", (db) => db.prepare("DELETE FROM audit_events WHERE id = 3").run());
  await fiveEvents("append a row with no fingerprint", (db) => db.exec("INSERT INTO audit_events (action, entity_id, occurred_at) VALUES ('RAW', 'x', '2026-01-01')"));
});

// ---------------------------------------------------------------------------------------------
card("TST-R6-2", async (rec) => {
  rec.how("API + database level (no route edits or deletes a posted entry or an audit row, so the attempts are SQL on the in-memory database)");
  const w = rec.world("2026-03-15");
  try {
    await w.company();
    const customer = await w.customer("Host School");
    const inv = await draftInvoice(w, customer, 100_000, "2026-03-10");
    await act(rec, w, "Setup: finalise an invoice", "Finalise the invoice", "POST", `/invoices/${inv}/finalize`, {});
    const entry = w.entries()[0]!;
    const db: any = w.r.db;
    const linesBefore = (db.prepare("SELECT COUNT(*) AS n FROM journal_lines").get() as any).n;
    const entriesBefore = (db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as any).n;
    const eventsBefore = (db.prepare("SELECT COUNT(*) AS n FROM audit_events").get() as any).n;
    const line = db.prepare("SELECT id FROM journal_lines WHERE journal_entry_id = ? ORDER BY id LIMIT 1").get(entry.id) as { id: number };
    const attempt = (label: string, sql: string, ...args: unknown[]): void => {
      try { const r = db.prepare(sql).run(...args); rec.got(label, `ACCEPTED (${r.changes} row(s) changed)`); }
      catch (e) { rec.got(label, `Refused: ${(e as Error).message}`); }
    };
    attempt("Change the amount of a posted journal line", "UPDATE journal_lines SET debit_paise = debit_paise + 100 WHERE id = ?", line.id);
    attempt("Change the account of a posted journal line", "UPDATE journal_lines SET account = 'CASH' WHERE id = ?", line.id);
    attempt("Delete a posted journal line", "DELETE FROM journal_lines WHERE id = ?", line.id);
    attempt("Delete a posted journal entry", "DELETE FROM journal_entries WHERE id = ?", entry.id);
    attempt("Change the date of a posted journal entry", "UPDATE journal_entries SET entry_date = '2026-01-01' WHERE id = ?", entry.id);
    attempt("Edit the reason of an audit row", "UPDATE audit_events SET reason = 'forged' WHERE id = (SELECT MIN(id) FROM audit_events)");
    attempt("Delete an audit row", "DELETE FROM audit_events WHERE id = (SELECT MIN(id) FROM audit_events)");
    const linesAfter = (db.prepare("SELECT COUNT(*) AS n FROM journal_lines").get() as any).n;
    const entriesAfter = (db.prepare("SELECT COUNT(*) AS n FROM journal_entries").get() as any).n;
    const eventsAfter = (db.prepare("SELECT COUNT(*) AS n FROM audit_events").get() as any).n;
    rec.got("Rows before / after (journal lines, journal entries, audit events)", `${linesBefore}/${entriesBefore}/${eventsBefore} before; ${linesAfter}/${entriesAfter}/${eventsAfter} after`);
    w.journalsSince(0, "Posted entry after the attempts");

    // The routes: is there any way in over HTTP?
    for (const [method, url] of [["PUT", `/journal-entries/${entry.id}`], ["PATCH", `/journal-entries/${entry.id}`], ["DELETE", `/journal-entries/${entry.id}`], ["DELETE", "/audit-events/1"], ["PUT", "/audit-events/1"]] as const) {
      const r = await w.step(`Try ${method} ${url} over HTTP`, method, url, method === "DELETE" ? undefined : { reason: "forged" });
      rec.got(`${method} ${url}`, said(r));
    }
    const v = await w.read("Verify the audit chain after the attempts", "/audit/verify");
    rec.got("Audit verify after the attempts", JSON.stringify(v));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-R6-3", async (rec) => {
  rec.how("API with sign-in switched ON (own app, signed in as the admin), plus the restore function (no restore route)");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bb-accept-r63-"));
  const repo = new AccountingRepository(":memory:", todayAt("2026-03-15"));
  const backupsRoot = path.join(tmp, "backups");
  const app = buildApi(repo, { attachmentStorageRoot: path.join(tmp, "attachments"), backupsRoot });
  let headers: Record<string, string> = {};
  const call = async (text: string, method: string, url: string, body?: unknown, secret = false): Promise<CallResult> => {
    const res = await app.inject({ method: method as "GET", url, headers, ...(body === undefined ? {} : { payload: body as object }) });
    let parsed: any; try { parsed = res.json(); } catch { parsed = res.body; }
    const outcome = res.statusCode < 300 ? "done" : res.statusCode < 500 ? "refused" : "error";
    const message = outcome === "done" ? undefined : String(parsed?.message ?? parsed?.error ?? res.body);
    rec.result.steps.push({ text, method, url, ...(body === undefined || secret ? {} : { sent: body }), status: res.statusCode, outcome, ...(message === undefined ? {} : { message }) });
    return { status: res.statusCode, ok: outcome === "done", body: parsed };
  };
  try {
    rec.result.today = "2026-03-15";
    const setup = await call("Create the admin sign-in (test password, not recorded)", "POST", "/auth/setup", { password: "Secret123" }, true);
    const login = await call("Sign in", "POST", "/auth/login", { password: "Secret123" }, true);
    headers = { authorization: `Bearer ${login.body.token}` };
    rec.got("Signed-in user id", String(setup.body?.id));
    const company = (await call("Create company", "POST", "/companies", { name: "Test Co", accountingBasis: "ACCRUAL" })).body.id as string;
    const business = (await call("Create business", "POST", "/businesses", { companyId: company, name: "Books" })).body.id as string;
    const customer = (await call("Create customer", "POST", "/customers", { companyId: company, name: "Host School" })).body.id as string;
    const inv = (await call("Create a draft invoice", "POST", "/invoices", { businessId: business, customerId: customer, paymentAccount: "RECEIVABLES", invoiceDate: "2026-03-10", lines: [{ description: "Books", quantity: 1, unitPricePaise: 100_000 }] })).body.id as string;

    const pdf = Buffer.alloc(200, 0x41); pdf.write("%PDF-1.4\n", 0, "latin1");
    const up = await call("Upload an attachment (a small PDF) to the invoice", "POST", "/attachments", { entityType: "INVOICE", entityId: inv, fileName: "scan.pdf", mimeType: "application/pdf", contentBase64: pdf.toString("base64") });
    rec.got("Upload", said(up));
    if (up.ok) {
      const del = await call("Delete the attachment", "DELETE", `/attachments/${up.body.id}`);
      rec.got("Delete", said(del));
    }
    const bk = await call("Take a backup", "POST", "/backups", { scope: "DATABASE_ONLY", label: "r6-3 backup" });
    rec.got("Backup", said(bk));
    let restoredDb: AccountingRepository | undefined;
    if (bk.ok) {
      const { target, result } = await backupAndRestore(rec, bk.body, backupsRoot);
      rec.got("Restore warnings", (result.warnings ?? []).join(" | "));
      restoredDb = new AccountingRepository(target);
    }
    auditTable(rec, "Audit log of the live books", repo.db);
    if (restoredDb !== undefined) {
      auditTable(rec, "Audit log of the restored books", restoredDb.db);
      rec.got("Restored books: audit verify", JSON.stringify(restoredDb.verifyAuditChain()));
      restoredDb.close();
    }
    const blank = (repo.db.prepare("SELECT COUNT(*) AS n FROM audit_events WHERE actor_id IS NULL OR actor_id = ''").get() as any).n;
    rec.got("Live books: audit events with an empty actor", blank);
  } finally {
    await app.close();
    repo.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
