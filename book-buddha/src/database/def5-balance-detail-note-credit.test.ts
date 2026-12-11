import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";

/**
 * DEF-5 (S31-4): Customer Balance Detail shows a finalized credit note's UNUSED value as a minus
 * line, so the report agrees with Receivables less Customer Credits. Hand figures are acceptance
 * TST-OC4: opening credit 5,000 (31 Mar); invoice 8,000; 5,000 of the credit used on it; a full credit
 * note of 8,000 (Dr Sales 8,000 / Cr Receivables 3,000 / Cr Customer Credits 5,000); then the use is
 * undone. "Today" is 20 May 2026.
 */

const RS = (rupees: number): number => rupees * 100;
const C = { confirmBackdatedMonth: true } as const;

interface Item { kind: string; number: string; date: string; projectId: string | null; totalPaise: number; settledPaise: number; outstandingPaise: number }
interface Detail { groups: Array<{ customerName: string; items: Item[]; subtotalPaise: number }>; totalPaise: number; openingCreditsPaise: number; creditNoteCreditsPaise: number }

let repository: AccountingRepository;
let app: ReturnType<typeof buildApi>;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-05-20T06:30:00Z"));
  repository = new AccountingRepository();
  app = buildApi(repository, { __unsafeDisableAuthForTests: true });
  await app.ready();
});
afterEach(async () => {
  vi.useRealTimers();
  await app.close();
  repository.close();
});

async function call<T>(method: "GET" | "POST", url: string, payload?: object, status = 200): Promise<T> {
  const res = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
  expect(res.statusCode, `${method} ${url}: ${res.body}`).toBe(status);
  return res.json<T>();
}

async function invoice(w: { businessId: string; customerId: string }, id: string, paise: number, date: string): Promise<void> {
  await call("POST", "/invoices", {
    id, businessId: w.businessId, customerId: w.customerId, paymentAccount: "RECEIVABLES", invoiceDate: date,
    lines: [{ description: "Books", quantity: 1, unitPricePaise: paise }],
  }, 201);
  await call("POST", `/invoices/${id}/finalize`, C);
}

/** OC4 up to and including the undo of the credit use. */
async function oc4() {
  const companyId = (await call<{ id: string }>("POST", "/companies", { name: "Test Co", accountingBasis: "ACCRUAL" }, 201)).id;
  const businessId = (await call<{ id: string }>("POST", "/businesses", { companyId, name: "Books" }, 201)).id;
  const customerId = (await call<{ id: string }>("POST", "/customers", { companyId, name: "Host School" }, 201)).id;
  const bank = (await call<{ bankAccount: { code: string } }>("POST", "/bank-accounts", { companyId, name: "SBI", kind: "CURRENT" }, 201)).bankAccount.code;
  const creditId = (await call<{ id: string }>("POST", "/opening-customer-credits", { businessId, customerId, asAt: "2026-03-31", amountPaise: RS(5_000), ...C }, 201)).id;
  const w = { businessId, customerId };
  await invoice(w, "inv-1", RS(8_000), "2026-04-15");
  const use = await call<{ id: string }>("POST", `/opening-customer-credits/${creditId}/applications`, { invoiceId: "inv-1", amountPaise: RS(5_000), appliedOn: "2026-04-20", ...C }, 201);
  const note = await call<{ id: string; number: string }>("POST", "/credit-notes", {
    invoiceId: "inv-1", reason: "Goods returned", noteDate: "2026-05-20", lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(8_000) }],
  }, 201);
  await call("POST", `/credit-notes/${note.id}/finalize`, {});
  await call("POST", `/opening-credit-applications/${use.id}/undo`, { reversedOn: "2026-05-20" });
  return { companyId, businessId, customerId, bank, noteId: note.id, noteNumber: note.number };
}

const detailOf = (businessId: string, extra = ""): Promise<Detail> =>
  call<Detail>("GET", `/reports/customer-balance-detail?businessId=${businessId}${extra}`);
const linesOf = (d: Detail): Item[] => d.groups.flatMap((g) => g.items);
const ledger = (account: string): number => {
  const row = repository.db.prepare(
    "SELECT COALESCE(SUM(debit_paise - credit_paise), 0) AS n FROM journal_lines WHERE account = ?",
  ).get(account) as { n: number };
  return row.n;
};

describe("DEF-5: Customer Balance Detail lists unused credit-note credit (acceptance OC4)", () => {
  it("after the undo: invoice +5,000, opening credit -5,000, credit note -5,000; total -5,000 = Receivables - Customer Credits", async () => {
    const w = await oc4();
    const detail = await detailOf(w.businessId);
    const lines = linesOf(detail);
    expect(lines.map((l) => [l.kind, l.outstandingPaise])).toEqual([
      ["OPENING_CREDIT", -RS(5_000)], ["INVOICE", RS(5_000)], ["CREDIT_NOTE", -RS(5_000)],
    ]);
    const note = lines.find((l) => l.kind === "CREDIT_NOTE");
    expect(note).toMatchObject({ number: w.noteNumber, date: "2026-05-20", projectId: null, totalPaise: -RS(5_000), settledPaise: 0, outstandingPaise: -RS(5_000) });
    expect(detail.groups[0]?.subtotalPaise).toBe(-RS(5_000));
    expect(detail.totalPaise).toBe(-RS(5_000));
    // The two ledgers agree: Receivables 5,000 less Customer Credits 10,000.
    expect(ledger("RECEIVABLES")).toBe(RS(5_000));
    expect(ledger("CUSTOMER_CREDITS")).toBe(-RS(10_000));
    expect(detail.totalPaise).toBe(ledger("RECEIVABLES") + ledger("CUSTOMER_CREDITS"));
    // The new figure is exactly the sum of the credit-note lines.
    expect(detail.creditNoteCreditsPaise).toBe(lines.filter((l) => l.kind === "CREDIT_NOTE").reduce((s, l) => s + l.outstandingPaise, 0));
    expect(detail.creditNoteCreditsPaise).toBe(-RS(5_000));
    expect(detail.openingCreditsPaise).toBe(-RS(5_000));
  });

  it("refunding Rs 2,000 of the note leaves a -3,000 line and a -3,000 total", async () => {
    const w = await oc4();
    await call("POST", `/credit-notes/${w.noteId}/refunds`, { amountPaise: RS(2_000), refundedOn: "2026-05-20", moneyAccount: w.bank, ...C }, 201);
    const detail = await detailOf(w.businessId);
    const note = linesOf(detail).find((l) => l.kind === "CREDIT_NOTE");
    expect(note).toMatchObject({ totalPaise: -RS(5_000), settledPaise: -RS(2_000), outstandingPaise: -RS(3_000) });
    expect(detail.creditNoteCreditsPaise).toBe(-RS(3_000));
    expect(detail.totalPaise).toBe(-RS(3_000));
  });

  it("using the rest on a new invoice removes the line", async () => {
    const w = await oc4();
    await invoice(w, "inv-2", RS(6_000), "2026-05-20");
    await call("POST", `/credit-notes/${w.noteId}/applications`, { invoiceId: "inv-2", amountPaise: RS(5_000), appliedOn: "2026-05-20", ...C }, 201);
    const detail = await detailOf(w.businessId);
    expect(linesOf(detail).some((l) => l.kind === "CREDIT_NOTE")).toBe(false);
    expect(detail.creditNoteCreditsPaise).toBe(0);
    expect(detail.totalPaise).toBe(ledger("RECEIVABLES") + ledger("CUSTOMER_CREDITS"));
  });

  it("a cancelled note leaves no line", async () => {
    const w = await oc4();
    await call("POST", `/credit-notes/${w.noteId}/cancel`, {});
    const detail = await detailOf(w.businessId);
    expect(linesOf(detail).some((l) => l.kind === "CREDIT_NOTE")).toBe(false);
    expect(detail.creditNoteCreditsPaise).toBe(0);
  });

  it("an as-at date before the note's date leaves the line out; on or after it, the line is there", async () => {
    const w = await oc4();
    const before = await detailOf(w.businessId, "&asAtDate=2026-05-19");
    expect(linesOf(before).some((l) => l.kind === "CREDIT_NOTE")).toBe(false);
    expect(before.creditNoteCreditsPaise).toBe(0);
    const on = await detailOf(w.businessId, "&asAtDate=2026-05-20");
    expect(on.creditNoteCreditsPaise).toBe(-RS(5_000));
  });

  it("the customer filter applies; a filter on another project leaves the line out", async () => {
    const w = await oc4();
    const other = (await call<{ id: string }>("POST", "/customers", { companyId: w.companyId, name: "Other School" }, 201)).id;
    const forOther = await detailOf(w.businessId, `&customerId=${other}`);
    expect(linesOf(forOther)).toEqual([]);
    const forHost = await detailOf(w.businessId, `&customerId=${w.customerId}`);
    expect(forHost.creditNoteCreditsPaise).toBe(-RS(5_000));
    const project = (await call<{ id: string }>("POST", "/projects", { companyId: w.companyId, customerId: w.customerId, name: "Other Project", startsAt: "2026-05-01", endsAt: "2026-05-02" }, 201)).id;
    const onProject = await detailOf(w.businessId, `&projectId=${project}`);
    expect(linesOf(onProject).some((l) => l.kind === "CREDIT_NOTE")).toBe(false);
    expect(onProject.creditNoteCreditsPaise).toBe(0);
  });

  it("the CSV export prints the new kind as 'Credit note'", async () => {
    const w = await oc4();
    const res = await app.inject({ method: "GET", url: `/exports/customer-balance-detail?format=csv&companyId=${w.companyId}&businessId=${w.businessId}` });
    expect(res.statusCode, res.body).toBe(200);
    expect(res.body).toContain("Credit note");
    expect(res.body).not.toContain("CREDIT_NOTE");
  });
});
