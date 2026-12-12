/**
 * OCTOBER 2025 SEED (slice 9.0c). Enters the October 2025 world of src/e2e/october.e2e.test.ts (events 1-23, the
 * "Demo Books" company with one business "Book Fairs") through the HTTP API of a RUNNING server, so the Reports
 * screens can be checked against the hand-worked figures. It only talks HTTP; it never opens the database itself.
 * Use a FRESH, empty database: the first-run password setup must still be open.
 *
 * Run (PowerShell, from the book-buddha folder; no new packages, Node 24 runs .ts directly, dist/ must already be built):
 *   $db = "C:\Users\Admin\AppData\Local\Temp\claude\s\555194112291\scratchpad\oct\oct.db"
 *   New-Item -ItemType Directory -Force (Split-Path $db) | Out-Null
 *   # terminal 1 - the API on a fresh DB, port 3002:
 *   $env:BOOK_BUDDHA_DATABASE = $db; $env:BOOK_BUDDHA_PORT = "3002"; node dist/api/main.js
 *   # terminal 2 - the seed (argument or BOOK_BUDDHA_BASE_URL; default http://localhost:3002):
 *   node web/e2e/seed-october.ts            # or: node web/e2e/seed-october.ts http://localhost:3002
 *
 * Sign-in: the dev owner password is read as TEXT from ./seed-dev.ts (DEV_ADMIN_PASSWORD / DEV_ADMIN_EMAIL). seed-dev.ts
 * cannot be imported: importing it would run its whole seed and rebuild its own dev database. BOOK_BUDDHA_SEED_PASSWORD
 * overrides. The password is never printed.
 *
 * "Today" is set to 31 Oct 2025 first (as the test pins its clock), so every cancellation lands on 31 Oct and
 * all later postings are back-dated relative to the server's real date. The script ends by printing the headline
 * figures; it exits non-zero if a step is refused.
 */
import fs from "node:fs";

const BASE = (process.argv[2] ?? process.env["BOOK_BUDDHA_BASE_URL"] ?? "http://localhost:3002").replace(/\/+$/, "");
const RS = (rupees: number): number => rupees * 100;

function devCredentials(): { password: string; email: string } {
  const text = fs.readFileSync(new URL("./seed-dev.ts", import.meta.url), "utf8");
  const pick = (name: string): string | undefined => new RegExp(`export const ${name}\\s*=\\s*"([^"]*)"`).exec(text)?.[1];
  const password = process.env["BOOK_BUDDHA_SEED_PASSWORD"] ?? pick("DEV_ADMIN_PASSWORD");
  const email = pick("DEV_ADMIN_EMAIL") ?? "dev-owner@example.test";
  if (password === undefined || password === "") throw new Error("Could not find DEV_ADMIN_PASSWORD in seed-dev.ts; set BOOK_BUDDHA_SEED_PASSWORD.");
  return { password, email };
}

let token = "";
async function call<T = any>(method: "GET" | "POST" | "PUT", url: string, payload?: object, expected = 200): Promise<T> {
  const res = await fetch(BASE + url, {
    method,
    headers: { ...(payload === undefined ? {} : { "content-type": "application/json" }), ...(token === "" ? {} : { authorization: `Bearer ${token}` }) },
    ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
  });
  const text = await res.text();
  if (res.status !== expected) throw new Error(`${method} ${url} -> ${res.status} (wanted ${expected}): ${text}`);
  return (text === "" ? undefined : JSON.parse(text)) as T;
}
const id = async (url: string, body: object): Promise<string> => (await call<{ id: string }>("POST", url, body, 201)).id;

const OCT_STATEMENT = [
  "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
  "03/10/25,CASH DEPOSIT-FAIR,,03/10/25,,\"12,000.00\",\"62,000.00\"",
  "08/10/25,NEFT CR-RAMAN BOOKS,UTR123,08/10/25,,\"23,600.00\",\"85,600.00\"",
  "20/10/25,UPI-PRINTING HOUSE,UPI-20OCT,20/10/25,\"1,180.00\",,\"84,420.00\"",
  "31/10/25,CHGS INCL GST,,31/10/25,354.00,,\"84,066.00\"",
].join("\r\n");

const { password, email } = devCredentials();
await call("POST", "/auth/setup", { password, email }, 201);
token = (await call<{ token: string }>("POST", "/auth/login", { password })).token;
await call("PUT", "/settings/today", { today: "2025-10-31", reason: "October 2025 seed" });

// ---- The world (section 1) and openings (events 1-4)
const companyId = await id("/companies", { name: "Demo Books", accountingBasis: "ACCRUAL" });
const businessId = await id("/businesses", { companyId, name: "Book Fairs" });
await id("/financial-years", { businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
const raman = await id("/customers", { companyId, name: "Raman Books" });
const sunrise = await id("/customers", { companyId, name: "Sunrise School" });
const om = await id("/suppliers", { companyId, name: "Om Publishers" });
const printHub = await id("/suppliers", { companyId, name: "Print Hub" });
const novel = await id("/items", { companyId, name: "Novel A", unit: "each", trackStock: true });
const notebook = await id("/items", { companyId, name: "Notebook", unit: "each", trackStock: true });
await id("/accounts", { companyId, code: "PRINTING", name: "Printing", type: "EXPENSE" });
await id("/accounts", { companyId, code: "BANK_CHARGES", name: "Bank Charges", type: "EXPENSE" });
const HDFC = (await call<{ bankAccount: { code: string } }>("POST", "/bank-accounts", { companyId, name: "HDFC Current", kind: "CURRENT" }, 201)).bankAccount.code;
const projectId = await id("/projects", { companyId, customerId: sunrise, name: "Pune Book Fair", startsAt: "2025-10-20", endsAt: "2025-10-22" });

await call("POST", "/opening-balances", { businessId, asAt: "2025-10-01", lines: [{ account: HDFC, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] }, 201); // event 1
const openingRamanId = await id("/opening-customer-balances", { businessId, customerId: raman, asAt: "2025-10-01", amountPaise: RS(5_900), incomePaise: 0 }); // event 2
const openingOmId = await id("/opening-supplier-balances", { businessId, supplierId: om, asAt: "2025-10-01", amountPaise: RS(3_000) }); // event 3
await call("POST", "/inventory/movements", { itemId: novel, movementType: "OPENING", quantity: 150, unitCostPaise: RS(100), businessId, occurredOn: "2025-10-01" }, 201); // event 4 (before any bill: FIFO is insertion order)

// ---- Events 5-7
await call("POST", "/invoices", { id: "inv-001", businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 118, unitPricePaise: RS(200) }] }, 201);
await call("POST", "/invoices/inv-001/finalize", {});
await call("POST", "/internal-transfers", { businessId, date: "2025-10-03", fromAccount: "CASH", toAccount: HDFC, amountPaise: RS(12_000), memo: "Fair cash banked" }, 201);
await call("POST", `/opening-supplier-balances/${openingOmId}/settlements`, { amountPaise: RS(3_000), paidOn: "2025-10-06", moneyAccount: "CASH" }, 201);

// ---- Bank statement, rule, and events 6 (bank side) and 8
const file = { fileName: "hdfc-oct.csv", contentBase64: Buffer.from(OCT_STATEMENT, "utf8").toString("base64") };
const inspected = await call<{ suggestedMap: Record<string, string> }>("POST", "/bank-statements/inspect", file);
await call("POST", "/bank-statements/commit", { ...file, companyId, accountCode: HDFC, businessId, columnMap: inspected.suggestedMap, dateFormat: "DD/MM/YYYY" });
await call("POST", "/bank-rules", { companyId, name: "Bank charges", action: "ADD", targetAccount: "BANK_CHARGES", direction: "OUT", conditions: [{ field: "DESCRIPTION", operator: "CONTAINS", valueText: "chgs" }] }, 201);
const lineOn = async (date: string): Promise<string> => {
  const q = await call<{ lines: Array<{ line: { id: string; txnDate: string } }> }>("GET", `/bank-feed/lines?companyId=${companyId}&accountCode=${HDFC}`);
  const hit = q.lines.find((x) => x.line.txnDate === date);
  if (hit === undefined) throw new Error(`No bank-feed line dated ${date}`);
  return hit.line.id;
};
{
  const depositId = await lineOn("2025-10-03");
  const m = await call<{ postedLines: Array<{ journalLineId: number; sourceType: string }> }>("GET", `/bank-feed/lines/${depositId}/matches`);
  const tr = m.postedLines.find((p) => p.sourceType === "INTERNAL_TRANSFER");
  if (tr === undefined) throw new Error("The 12,000 deposit did not offer the internal transfer as a match.");
  await call("POST", `/bank-feed/lines/${depositId}/match`, { journalLineIds: [tr.journalLineId] }); // event 6, bank side (posts nothing)
}
await call("POST", `/bank-feed/lines/${await lineOn("2025-10-08")}/match`, { documents: [{ kind: "INVOICE", id: "inv-001", amountPaise: RS(23_600) }], paymentMode: "NEFT", confirm: true }); // event 8

// ---- Events 9-12
const pb001 = await id("/purchase-bills", { businessId, supplierId: om, number: "PB-001", billDate: "2025-10-10", paymentAccount: "PAYABLES", lines: [{ itemId: novel, description: "Novel A", quantity: 120, unitPricePaise: RS(150) }] });
await call("POST", `/purchase-bills/${pb001}/finalize`, {});
await call("POST", "/supplier-payments", { billId: pb001, amountPaise: RS(18_000), paidOn: "2025-10-15", moneyAccount: HDFC, paymentMode: "CHEQUE", paymentReference: "CHQ 000451" }, 201);
const pb002 = await id("/purchase-bills", { businessId, supplierId: printHub, number: "PB-002", billDate: "2025-10-16", paymentAccount: "CASH", moneyAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 100, unitPricePaise: RS(25) }] });
await call("POST", `/purchase-bills/${pb002}/finalize`, {});
const pr001 = await id("/purchase-returns", { billId: pb001, reason: "Damaged copies", returnDate: "2025-10-18", lines: [{ itemId: novel, description: "Novel A", quantity: 10, unitPricePaise: RS(150) }] });
await call("POST", `/purchase-returns/${pr001}/finalize`, {});

// ---- Events 13-21
await call("POST", `/bank-feed/lines/${await lineOn("2025-10-20")}/add`, { splits: [{ accountCode: "PRINTING", amountPaise: RS(1_000) }, { accountCode: "INPUT_CGST", amountPaise: RS(90) }, { accountCode: "INPUT_SGST", amountPaise: RS(90) }], partyName: "Printing House", paymentMode: "UPI", confirm: true }); // event 13
await call("POST", "/invoices", { id: "inv-002", businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId, invoiceDate: "2025-10-21", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 30, unitPricePaise: RS(200) }] }, 201);
await call("POST", "/invoices/inv-002/finalize", {});
await call("POST", "/invoices", { id: "inv-003", businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId, invoiceDate: "2025-10-21", taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 50, unitPricePaise: RS(40) }] }, 201);
await call("POST", "/invoices/inv-003/finalize", {});
const exp = await id("/expenses", { businessId, number: "EXP-001", expenseDate: "2025-10-21", description: "Fair stall rent", amountPaise: RS(2_000), paymentAccount: "CASH", moneyAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800, projectId });
await call("POST", `/expenses/${exp}/finalize`, {});
await call("POST", "/credit-notes/return-and-refund", { invoiceId: "inv-002", reason: "Customer returned 5 books", noteDate: "2025-10-22", paymentAccount: "CASH", moneyAccount: "CASH", lines: [{ itemId: novel, description: "Novel A", quantity: 5, unitPricePaise: RS(200) }] }, 201);
await call("POST", "/invoices", { id: "inv-004", businessId, customerId: sunrise, paymentAccount: "RECEIVABLES", projectId, invoiceDate: "2025-10-22", taxType: "NONE", taxRateBasisPoints: 0, lines: [{ itemId: novel, description: "Novel A", quantity: 20, unitPricePaise: RS(250) }] }, 201);
await call("POST", "/invoices/inv-004/finalize", {});
await call("POST", `/purchase-returns/${pr001}/refunds`, { amountPaise: RS(1_500), refundedOn: "2025-10-24", moneyAccount: "CASH" }, 201); // event 19
const payInError = await id("/invoices/inv-004/payments", { amountPaise: RS(5_000), paidOn: "2025-10-25", moneyAccount: "CASH" }); // event 20 (cancelled in 22)
await call("POST", `/opening-customer-balances/${openingRamanId}/receipts`, { amountPaise: RS(5_900), receivedOn: "2025-10-28", moneyAccount: HDFC, paymentMode: "CHEQUE" }, 201); // event 21

// ---- Events 22-23 (31 Oct = today)
await call("POST", `/payments/${payInError}/cancel`, { reason: "Recorded in error" });
await call("POST", `/bank-feed/lines/${await lineOn("2025-10-31")}/add`, { splits: [{ accountCode: "BANK_CHARGES", amountPaise: RS(300) }, { accountCode: "INPUT_CGST", amountPaise: RS(27) }, { accountCode: "INPUT_SGST", amountPaise: RS(27) }], partyName: "HDFC Bank", confirm: true });

// ---- Headline figures (hand-worked: see src/e2e/october.e2e.test.ts)
const b = `businessId=${businessId}`;
const accrual = await call("GET", `/reports/profit-and-loss?${b}&fromDate=2025-10-01&toDate=2025-10-31`);
const cash = await call("GET", `/reports/profit-and-loss?${b}&fromDate=2025-10-01&toDate=2025-10-31&basis=CASH`);
const flow = await call("GET", `/reports/cash-flow?${b}&from=2025-10-01&to=2025-10-31`);
const sheet = await call("GET", `/reports/balance-sheet?${b}&asAtDate=2025-10-31`);
console.log(`October 2025 seed finished against ${BASE} (business "Book Fairs", id ${businessId}).`);
console.log(`P&L accrual   income ${accrual.totalIncomePaise}  expenses ${accrual.totalExpensesPaise}  net ${accrual.netProfitPaise}   (expect net 1385000)`);
console.log(`P&L cash      income ${cash.totalIncomePaise}  expenses ${cash.totalExpensesPaise}  net ${cash.netProfitPaise}`);
console.log(`Cash flow     opening ${flow.openingCashPaise}  closing ${flow.closingCashPaise}  tie ok ${flow.tie?.ok}   (expect 7000000 / 8051600)`);
console.log(`Balance sheet assets ${sheet.totalAssetsPaise}  liabilities ${sheet.totalLiabilitiesPaise}  equity ${sheet.totalEquityPaise}   (expect 10211000 = 36000 + 10175000)`);
