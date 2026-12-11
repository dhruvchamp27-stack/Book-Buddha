import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { verifyAuditChain } from "../database/audit-log.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

/**
 * DEF-8: a bank entry added or matched from a statement line WHILE a reconciliation is IN_PROGRESS
 * arrives ticked in it (when the statement line is dated on or before the end date), so the
 * difference moves without a manual tick. Same HDFC October world as R12 set two.
 *
 * Hand figures: statement 84,066. Ticked by hand: opening 50,000. Linked and ticked: deposit +12,000,
 * NEFT +23,600, UPI -1,180 = cleared 84,420, difference 84,066 - 84,420 = -354 (the charges line).
 * Adding the charges (-354) makes cleared 84,066, difference 0. Books 71,966 = 84,066 - 18,000 + 5,900.
 */

const RS = (rupees: number): number => rupees * 100;

let repository: AccountingRepository;
let app: FastifyInstance;

beforeEach(async () => {
  repository = new AccountingRepository(":memory:", todayAt("2025-10-01"));
  app = buildApi(repository, { __unsafeDisableAuthForTests: true });
  await app.ready();
});
afterEach(async () => {
  await app.close();
  repository.close();
});

async function call<T>(method: "GET" | "POST" | "PATCH", url: string, payload?: object, status = 200): Promise<T> {
  const res = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
  expect(res.statusCode, `${method} ${url}: ${res.body}`).toBe(status);
  return res.json<T>();
}

interface QueueEntry { line: { id: string; txnDate: string; amountPaise: number; status: string }; links: Array<{ journalLineId: number }> }
interface Detail { header: { id: string; status: string }; candidates: Array<{ journalLineId: number; entryDate: string; ticked: boolean }>; clearedBalancePaise: number; differencePaise: number }

const STATEMENT = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "03/10/25,CASH DEPOSIT-FAIR,,03/10/25,,\"12,000.00\",\"62,000.00\"",
  "08/10/25,NEFT CR-ASHA SCHOOL,UTR8OCT,08/10/25,,\"23,600.00\",\"85,600.00\"",
  "20/10/25,UPI-PRINTING HOUSE,UPI-20OCT,20/10/25,\"1,180.00\",,\"84,420.00\"",
  "31/10/25,CHGS INCL GST,,31/10/25,354.00,,\"84,066.00\"",
  "02/11/25,NOV CHGS,,02/11/25,354.00,,\"83,712.00\"",
].join("\r\n");
const SBI_STATEMENT = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "15/10/25,SBI PRINTING,,15/10/25,500.00,,\"-500.00\"",
].join("\r\n");

async function world() {
  const { id: companyId } = await call<{ id: string }>("POST", "/companies", { name: "Project Books", accountingBasis: "ACCRUAL" }, 201);
  const { id: businessId } = await call<{ id: string }>("POST", "/businesses", { companyId, name: "Book Fair" }, 201);
  const { id: customerId } = await call<{ id: string }>("POST", "/customers", { companyId, name: "Asha School" }, 201);
  const { id: supplierId } = await call<{ id: string }>("POST", "/suppliers", { companyId, name: "Paper Co" }, 201);
  await call("POST", "/accounts", { companyId, code: "BANK_CHARGES", name: "Bank Charges", type: "EXPENSE" }, 201);
  await call("POST", "/accounts", { companyId, code: "PRINTING", name: "Printing", type: "EXPENSE" }, 201);
  const HDFC = (await call<{ bankAccount: { code: string } }>("POST", "/bank-accounts", { companyId, name: "HDFC Current", kind: "CURRENT" }, 201)).bankAccount.code;
  const SBI = (await call<{ bankAccount: { code: string } }>("POST", "/bank-accounts", { companyId, name: "SBI Current", kind: "CURRENT" }, 201)).bankAccount.code;

  await call("POST", "/opening-balances", {
    businessId, asAt: "2025-10-01",
    lines: [{ account: HDFC, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }],
  }, 201);
  await call("POST", "/internal-transfers", { businessId, date: "2025-10-03", fromAccount: "CASH", toAccount: HDFC, amountPaise: RS(12_000), memo: "Fair cash banked" }, 201);
  await call("POST", "/invoices", { id: "inv-a", businessId, customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(23_600) }] }, 201);
  await call("POST", "/invoices/inv-a/finalize", {});
  const bill = await call<{ id: string }>("POST", "/purchase-bills", { businessId, supplierId, number: "PB-001", billDate: "2025-10-10", paymentAccount: "PAYABLES", lines: [{ description: "Paper", quantity: 1, unitPricePaise: RS(18_000) }] }, 201);
  await call("POST", `/purchase-bills/${bill.id}/finalize`, {});
  await call("POST", "/supplier-payments", { billId: bill.id, amountPaise: RS(18_000), paidOn: "2025-10-15", moneyAccount: HDFC, paymentMode: "CHEQUE", paymentReference: "CHQ 000451" }, 201);
  await call("POST", "/invoices", { id: "inv-b", businessId, customerId, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-25", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(5_900) }] }, 201);
  await call("POST", "/invoices/inv-b/finalize", {});
  await call("POST", "/invoices/inv-b/payments", { amountPaise: RS(5_900), paidOn: "2025-10-28", moneyAccount: HDFC, paymentMode: "CHEQUE" }, 201);

  for (const [accountCode, text] of [[HDFC, STATEMENT], [SBI, SBI_STATEMENT]] as const) {
    const file = { fileName: `${accountCode}.csv`, contentBase64: Buffer.from(text, "utf8").toString("base64") };
    const inspected = await call<{ suggestedMap: Record<string, string> }>("POST", "/bank-statements/inspect", file);
    await call("POST", "/bank-statements/commit", { ...file, companyId, accountCode, businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" });
  }
  const queue = async (accountCode: string): Promise<QueueEntry[]> =>
    (await call<{ lines: QueueEntry[] }>("GET", `/bank-feed/lines?companyId=${companyId}&accountCode=${accountCode}`)).lines;
  const hdfc = await queue(HDFC);
  const [deposit, neft, upi, charges, novCharges] = hdfc.map((q) => q.line.id) as [string, string, string, string, string];
  const sbiLine = (await queue(SBI))[0]!.line.id;

  const matchDeposit = async (): Promise<number> => {
    const m = await call<{ postedLines: Array<{ journalLineId: number }> }>("GET", `/bank-feed/lines/${deposit}/matches`);
    const journalLineId = m.postedLines[0]!.journalLineId;
    await call("POST", `/bank-feed/lines/${deposit}/match`, { journalLineIds: [journalLineId] });
    return journalLineId;
  };
  const matchNeft = (): Promise<unknown> =>
    call("POST", `/bank-feed/lines/${neft}/match`, { documents: [{ kind: "INVOICE", id: "inv-a", amountPaise: RS(23_600) }], paymentMode: "NEFT", confirm: true });
  const addUpi = (): Promise<unknown> =>
    call("POST", `/bank-feed/lines/${upi}/add`, {
      splits: [{ accountCode: "PRINTING", amountPaise: RS(1_000) }, { accountCode: "INPUT_CGST", amountPaise: RS(90) }, { accountCode: "INPUT_SGST", amountPaise: RS(90) }],
      partyName: "Printing House", paymentMode: "UPI", confirm: true,
    });
  const addCharges = async (lineId: string, rupees: number): Promise<number> => {
    const base = Math.round(rupees / 1.18);
    const gst = (rupees - base) / 2;
    const res = await call<{ links: Array<{ journalLineId: number }> }>("POST", `/bank-feed/lines/${lineId}/add`, {
      splits: [{ accountCode: "BANK_CHARGES", amountPaise: RS(base) }, { accountCode: "INPUT_CGST", amountPaise: RS(gst) }, { accountCode: "INPUT_SGST", amountPaise: RS(gst) }],
      partyName: "HDFC Bank", confirm: true,
    });
    return res.links[0]!.journalLineId;
  };
  const start = (accountCode: string, statementEndDate: string, balance: number): Promise<Detail> =>
    call<Detail>("POST", "/reconciliations", { companyId, accountCode, statementEndDate, statementEndingBalancePaise: balance }, 201);
  const ticks = (recId: string): number[] =>
    (repository.db.prepare("SELECT journal_line_id AS id FROM bank_reconciliation_lines WHERE reconciliation_id = ?").all(recId) as Array<{ id: number }>).map((r) => r.id);
  return { companyId, HDFC, SBI, deposit, neft, upi, charges, novCharges, sbiLine, matchDeposit, matchNeft, addUpi, addCharges, start, ticks };
}

describe("DEF-8: entries from the bank feed arrive ticked in a reconciliation in progress", () => {
  it("1. Add the charges mid-reconciliation: difference -354 -> 0 with no manual tick, finish accepted, books 71,966", async () => {
    const w = await world();
    await w.matchDeposit();
    await w.matchNeft();
    await w.addUpi();
    let rec = await w.start(w.HDFC, "2025-10-31", RS(84_066));
    const opening = rec.candidates.find((c) => c.entryDate === "2025-10-01")!.journalLineId;
    rec = await call<Detail>("POST", `/reconciliations/${rec.header.id}/ticks`, { journalLineIds: [opening], ticked: true });
    expect(rec.differencePaise).toBe(-RS(354));

    const chargesLine = await w.addCharges(w.charges, 354); // Dr charges 300, Dr CGST 27, Dr SGST 27, Cr HDFC 354
    expect(w.ticks(rec.header.id)).toContain(chargesLine);
    rec = await call<Detail>("GET", `/reconciliations/${rec.header.id}`);
    expect(rec.differencePaise).toBe(0);
    expect((await call<Detail>("POST", `/reconciliations/${rec.header.id}/finish`, {})).header.status).toBe("FINISHED");

    const report = await call<{ unclearedLines: Array<{ entryDate: string; inPaise: number; outPaise: number }> }>("GET", `/reconciliations/${rec.header.id}/report`);
    expect(report.unclearedLines.map((l) => [l.entryDate, l.inPaise, l.outPaise])).toEqual([["2025-10-15", 0, RS(18_000)], ["2025-10-28", RS(5_900), 0]]);
    const register = await call<{ closingBalancePaise: number }>("GET", `/bank-accounts/${w.HDFC}/register?companyId=${w.companyId}`);
    expect(register.closingBalancePaise).toBe(RS(84_066 - 18_000 + 5_900)); // 71,966
    expect(verifyAuditChain(repository.db).ok).toBe(true);
  });

  it("2. a statement line dated AFTER the end date is not ticked", async () => {
    const w = await world();
    const rec = await w.start(w.HDFC, "2025-10-31", RS(84_066));
    const novLine = await w.addCharges(w.novCharges, 354); // 2 Nov
    expect(w.ticks(rec.header.id)).not.toContain(novLine);
  });

  it("3. an entry added from a line on ANOTHER bank account is not ticked", async () => {
    const w = await world();
    const rec = await w.start(w.HDFC, "2025-10-31", RS(84_066));
    const res = await call<{ links: Array<{ journalLineId: number }> }>("POST", `/bank-feed/lines/${w.sbiLine}/add`, {
      splits: [{ accountCode: "PRINTING", amountPaise: RS(500) }], partyName: "SBI Printer", confirm: true,
    });
    expect(w.ticks(rec.header.id)).not.toContain(res.links[0]!.journalLineId);
    expect(w.ticks(rec.header.id)).toEqual([]);
  });

  it("4. undo of the Add in the review queue removes the tick: difference back to -354", async () => {
    const w = await world();
    await w.matchDeposit();
    await w.matchNeft();
    await w.addUpi();
    let rec = await w.start(w.HDFC, "2025-10-31", RS(84_066));
    const opening = rec.candidates.find((c) => c.entryDate === "2025-10-01")!.journalLineId;
    await call<Detail>("POST", `/reconciliations/${rec.header.id}/ticks`, { journalLineIds: [opening], ticked: true });
    const chargesLine = await w.addCharges(w.charges, 354);
    expect(w.ticks(rec.header.id)).toContain(chargesLine);

    await call("POST", `/bank-feed/lines/${w.charges}/undo`, { reason: "added by mistake", confirm: true });
    expect(w.ticks(rec.header.id)).not.toContain(chargesLine);
    rec = await call<Detail>("GET", `/reconciliations/${rec.header.id}`);
    // The cancelled entry (and its reversal) are out of the way; the statement still lacks 354 in the books.
    expect(rec.differencePaise).toBe(-RS(354));
  });

  it("5. matching an existing book entry (not Add) during the reconciliation is ticked too", async () => {
    const w = await world();
    const rec = await w.start(w.HDFC, "2025-10-31", RS(84_066));
    expect(rec.clearedBalancePaise).toBe(0);
    const transferLine = await w.matchDeposit(); // the 12,000 Internal Transfer already in the books
    expect(w.ticks(rec.header.id)).toContain(transferLine);
    const after = await call<Detail>("GET", `/reconciliations/${rec.header.id}`);
    expect(after.clearedBalancePaise).toBe(RS(12_000));
    expect(after.candidates.find((c) => c.journalLineId === transferLine)!.ticked).toBe(true);
  });
});
