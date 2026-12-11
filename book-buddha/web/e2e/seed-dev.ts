/**
 * DEV DATA SEED (Task 6, "Dev data"). Builds a SEPARATE dev database with the October 2025 world of
 * src/e2e/october.e2e.test.ts (company, business, customers, project, openings, INV-001..INV-004) plus a few
 * extra dummy invoices so every status of the Invoice list shows. Driven only through the API (in-process,
 * app.inject, auth ON). Dummy details only.
 *
 * Run (no new packages; Node 24 runs .ts directly, the API comes from the compiled dist/):
 *   npm run build
 *   node web/e2e/seed-dev.ts
 * Start the API on the dev DB afterwards:
 *   BOOK_BUDDHA_DATABASE=<DEV_DB> BOOK_BUDDHA_PORT=3000 node dist/api/main.js
 */
import fs from "node:fs";
import path from "node:path";
import { createApi } from "../../dist/api/server.js";

// ---- DEV-ONLY test credential. Not a real password. The app has ONE admin and no username: sign-in is password only.
export const DEV_ADMIN_PASSWORD = "Dev-Only-Seed-Pw-2025!x";
export const DEV_ADMIN_EMAIL = "dev-owner@example.test";

const PREVIEW_DIR = "C:\\Users\\Admin\\AppData\\Local\\Temp\\claude\\s\\601548263920\\scratchpad\\preview";
const norm = (p: string): string => path.resolve(p).toLowerCase();

function resolveTarget(): string {
  const fromEnv = process.env["BOOK_BUDDHA_DEV_DATABASE"];
  const target = path.resolve(fromEnv !== undefined && fromEnv !== "" ? fromEnv : path.join(PREVIEW_DIR, "dev.db"));
  const underPreview = norm(target).startsWith(norm(PREVIEW_DIR) + path.sep);
  const envDevDb = fromEnv !== undefined && fromEnv !== "" && path.basename(target).toLowerCase() === "dev.db";
  if (!underPreview && !envDevDb) throw new Error(`Refusing to run: ${target} is not under the preview folder and is not a BOOK_BUDDHA_DEV_DATABASE path ending in dev.db.`);
  if (!target.toLowerCase().endsWith(".db")) throw new Error("Refusing to run: target must be a .db file.");
  return target;
}

const RS = (rupees: number): number => rupees * 100;
const target = resolveTarget();
fs.mkdirSync(path.dirname(target), { recursive: true });
// Delete-and-recreate that one DB file (and its own SQLite sidecar files) only.
for (const suffix of ["", "-wal", "-shm", "-journal"]) fs.rmSync(target + suffix, { force: true });

const { app, repository } = createApi(target);
await app.ready();
let token = "";

async function call<T>(method: "GET" | "POST" | "PUT", url: string, payload?: object, expected = 200): Promise<T> {
  const res = await app.inject({
    method, url,
    headers: token === "" ? {} : { authorization: `Bearer ${token}` },
    ...(payload === undefined ? {} : { payload }),
  });
  if (res.statusCode !== expected) throw new Error(`${method} ${url} -> ${res.statusCode} (wanted ${expected}): ${res.body}`);
  return res.json<T>();
}
const id = async (url: string, body: object): Promise<string> => (await call<{ id: string }>("POST", url, body, 201)).id;

try {
  // 1. First-run password setup, then sign in.
  await call("POST", "/auth/setup", { password: DEV_ADMIN_PASSWORD, email: DEV_ADMIN_EMAIL }, 201);
  token = (await call<{ token: string }>("POST", "/auth/login", { password: DEV_ADMIN_PASSWORD })).token;

  // 2. "Today" = 31 Oct 2025 (set first, so cancellations land on 31 Oct).
  await call("PUT", "/settings/today", { today: "2025-10-31", reason: "Dev data seed" });

  // 3. The world (as in october.e2e.test.ts), with dummy business details.
  const companyId = await id("/companies", { name: "Demo Company", accountingBasis: "ACCRUAL" });
  // Two businesses (ruling S34-8: Books and Magazines). The October e2e world lives in Books.
  const businessId = await id("/businesses", { companyId, name: "Books" });
  await id("/financial-years", { businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
  const magazinesId = await id("/businesses", { companyId, name: "Magazines" });
  await id("/financial-years", { businessId: magazinesId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
  const raman = await id("/customers", { companyId, name: "Raman Books", phone: "9000000001", gstin: "27AAAAA0000A1Z5", billingAddress: "12 Sample Street, Pune 411001 (dummy)" });
  const sunrise = await id("/customers", { companyId, name: "Sunrise School", phone: "9000000002", gstin: "27BBBBB0000B1Z5", billingAddress: "7 Example Road, Pune 411002 (dummy)" });
  const lotus = await id("/customers", { companyId, name: "Lotus Reading Club", phone: "9000000003", billingAddress: "3 Placeholder Lane, Pune 411003 (dummy)" });
  const novel = await id("/items", { companyId, name: "Novel A", unit: "each", trackStock: true });
  const notebook = await id("/items", { companyId, name: "Notebook", unit: "each", trackStock: true });
  const magazine = await id("/items", { companyId, name: "Monthly Magazine", unit: "copy", trackStock: false });
  const bank = (await call<{ bankAccount: { code: string } }>("POST", "/bank-accounts", { companyId, name: "HDFC Current", kind: "CURRENT" }, 201)).bankAccount.code;
  const projectId = await id("/projects", { companyId, customerId: sunrise, name: "Pune Book Fair", startsAt: "2025-10-20", endsAt: "2025-10-22" });

  // Openings (events 1, 2 and 4). Stock is larger than the e2e's 150 so the extra invoices have books to sell.
  await call("POST", "/opening-balances", { businessId, asAt: "2025-10-01", lines: [{ account: bank, debitPaise: RS(50_000), creditPaise: 0 }, { account: "CASH", debitPaise: RS(20_000), creditPaise: 0 }] }, 201);
  await call("POST", "/opening-customer-balances", { businessId, customerId: raman, asAt: "2025-10-01", amountPaise: RS(5_900), incomePaise: 0 }, 201);
  await call("POST", "/inventory/movements", { itemId: novel, movementType: "OPENING", quantity: 300, unitCostPaise: RS(100), businessId, occurredOn: "2025-10-01" }, 201);
  await call("POST", "/inventory/movements", { itemId: notebook, movementType: "OPENING", quantity: 100, unitCostPaise: RS(20), businessId, occurredOn: "2025-10-01" }, 201);

  const issue = (invoiceId: string): Promise<unknown> => call("POST", `/invoices/${invoiceId}/finalize`, {});
  const novelLine = (qty: number, rupees: number): object => [{ itemId: novel, description: "Novel A", quantity: qty, unitPricePaise: RS(rupees) }];

  // INV-001 (event 5): Raman, on credit, 118 x 200 = 23,600, due 17 Oct -> part-paid below, overdue.
  await call("POST", "/invoices", { id: "inv-001", businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-02", dueDate: "2025-10-17", taxType: "NONE", taxRateBasisPoints: 0, lines: novelLine(118, 200) }, 201);
  await issue("inv-001");
  await call("POST", "/invoices/inv-001/payments", { amountPaise: RS(10_000), paidOn: "2025-10-15", moneyAccount: bank, paymentMode: "CHEQUE", paymentReference: "CHQ 000123" }, 201);

  // INV-002 / INV-003 (events 14, 15): project walk-in sales, paid in cash at once.
  await call("POST", "/invoices", { id: "inv-002", businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId, invoiceDate: "2025-10-21", taxType: "NONE", taxRateBasisPoints: 0, lines: novelLine(30, 200) }, 201);
  await issue("inv-002");
  await call("POST", "/invoices", { id: "inv-003", businessId, customerId: sunrise, buyerName: "Walk-in buyer", paymentAccount: "CASH", moneyAccount: "CASH", projectId, invoiceDate: "2025-10-21", taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ itemId: notebook, description: "Notebook", quantity: 50, unitPricePaise: RS(40) }] }, 201);
  await issue("inv-003");

  // INV-004 (event 18): Sunrise on credit, 20 x 250 = 5,000, due 25 Oct, unpaid -> issued and overdue.
  await call("POST", "/invoices", { id: "inv-004", businessId, customerId: sunrise, paymentAccount: "RECEIVABLES", projectId, invoiceDate: "2025-10-22", dueDate: "2025-10-25", taxType: "NONE", taxRateBasisPoints: 0, lines: novelLine(20, 250) }, 201);
  await issue("inv-004");

  // Extra dummy invoices so every status shows (not in the e2e):
  // INV-005 issued, not yet due. INV-006 draft. INV-007 issued then cancelled (reversal dated 31 Oct).
  await call("POST", "/invoices", { id: "inv-005", businessId, customerId: lotus, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-28", dueDate: "2025-11-15", taxType: "NONE", taxRateBasisPoints: 0, lines: novelLine(10, 220) }, 201);
  await issue("inv-005");
  await call("POST", "/invoices", { id: "inv-006", businessId, customerId: lotus, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-30", dueDate: "2025-11-14", taxType: "NONE", taxRateBasisPoints: 0, lines: novelLine(4, 220) }, 201);
  await call("POST", "/invoices", { id: "inv-007", businessId, customerId: raman, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-26", dueDate: "2025-11-10", taxType: "NONE", taxRateBasisPoints: 0, lines: novelLine(5, 200) }, 201);
  await issue("inv-007");
  await call("POST", "/invoices/inv-007/cancel", {});

  // Magazines business (dummy): its own invoices and its own INV numbering; customers are shared company-wide.
  const magLine = (qty: number, rupees: number): object => [{ itemId: magazine, description: "Monthly Magazine", quantity: qty, unitPricePaise: RS(rupees) }];
  // Issued on credit, due 20 Oct, unpaid -> overdue.
  await call("POST", "/invoices", { id: "mag-001", businessId: magazinesId, customerId: lotus, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-05", dueDate: "2025-10-20", taxType: "NONE", taxRateBasisPoints: 0, lines: magLine(12, 150) }, 201);
  await issue("mag-001");
  // Paid at once in cash -> paid.
  await call("POST", "/invoices", { id: "mag-002", businessId: magazinesId, customerId: raman, paymentAccount: "CASH", moneyAccount: "CASH", invoiceDate: "2025-10-12", taxType: "NONE", taxRateBasisPoints: 0, lines: magLine(10, 120) }, 201);
  await issue("mag-002");
  // Draft.
  await call("POST", "/invoices", { id: "mag-003", businessId: magazinesId, customerId: sunrise, paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-29", dueDate: "2025-11-28", taxType: "NONE", taxRateBasisPoints: 0, lines: magLine(25, 150) }, 201);


  console.log(`Seed finished. Dev database: ${target}`);
} finally {
  await app.close();
  repository.close();
}
