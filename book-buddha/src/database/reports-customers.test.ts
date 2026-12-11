import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountingRepository } from "./repository.js";
import { existingOn, openCustomerItemRows } from "./open-items.js";
import {
  buildCollectionsReport, buildCustomerBalanceDetail, buildCustomerStatement,
  type CustomerStatement,
} from "./reports-customers.js";
import { todayAt } from "./test-clock.js";

/**
 * Session 12, reports 1, 2 and 3: customer statement, Customer Balance Detail and Collections.
 * Money is paise (Rs 1 = 100). Only `Date` is faked, never timers. Every database is a throwaway
 * in-memory one.
 *
 * THE HAND EXAMPLE (definitions section 1), as built here:
 *
 *   date    event                              effect     running balance
 *   31 Mar  INV-0 (the credit's source)        +5,000      5,000   } the two extra rows a
 *   31 Mar  receipt for INV-0                  -5,000          0   } real credit forces
 *    1 Apr  opening balance                   +10,000     10,000
 *    5 Apr  invoice INV-1                     +25,000     35,000
 *    7 Apr  credit note CN-1                   -5,000     30,000
 *    9 Apr  receipt                           -12,000     18,000
 *   11 Apr  receipt, later CANCELLED               0      18,000   (no row: see below)
 *   13 Apr  credit CN-0 (3,000) applied        -3,000     15,000
 *   15 Apr  credit note CN-2, later CANCELLED: note -2,000 -> 13,000, reversal +2,000 -> 15,000
 *
 * OPTION (a), S26-1 (his OK 1 Dec 2026): the statement is one running balance = Receivables -
 * Customer Credits. CN-0 (6 Apr, -5,000), its use (13 Apr, +3,000) and its refund (14 Apr,
 * +1,000) are now rows too, so the closing is 14,000: the 15,000 owed less the 1,000 credit
 * still held. Point (1) below about CN-0 having no row no longer holds. Exact rows: first test.
 *
 * WHAT DIFFERS FROM THE TABLE, AND WHY. (1) The table's credit applied to INV-1 needs a customer
 * credit to exist, and `applyCreditNote` refuses the note's own invoice, so the credit comes from a
 * second, fully paid invoice INV-0. INV-0 and its receipt are two extra rows, dated the same day
 * so they net to nil and every tabulated balance survives. INV-0's note (CN-0) posts nothing to
 * receivables (all of it is refundable), so it has no row. (2) The table says the cancelled
 * receipt shows "both rows"; the definition's own row-type table and the brief say a cancelled
 * payment is EXCLUDED, so it has no row at all and the balance holds at 18,000 either way.
 * (3) The cancelled note's two rows net to nil as the table says, but a note and its reversal are
 * two rows, so the balance passes through 13,000 between them.
 */

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-04-01T06:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
});

const at = (isoDate: string): void => { vi.setSystemTime(new Date(`${isoDate}T06:00:00.000Z`)); };

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-03-31"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Host School", email: "school@example.test", phone: "111" });
  const otherCustomerId = repository.createCustomer({ companyId, name: "Another School" });
  const itemId = repository.createItem({ companyId, name: "Novel", unit: "each", trackStock: false });
  const invoice = (
    id: string, paise: number, invoiceDate: string,
    opts: { customerId?: string; dueDate?: string; projectId?: string } = {},
  ): void => {
    repository.saveDraft({
      id, number: id.toUpperCase(), businessId, customerId: opts.customerId ?? customerId,
      paymentAccount: "RECEIVABLES", status: "DRAFT", taxType: "NONE", taxRateBasisPoints: 0, invoiceDate,
      ...(opts.dueDate === undefined ? {} : { dueDate: opts.dueDate }),
      ...(opts.projectId === undefined ? {} : { projectId: opts.projectId }),
      // 100 units, so several credit notes can each return one without exceeding the quantity sold.
      lines: [{ itemId, description: "Novel", quantity: 100, unitPricePaise: paise / 100 }],
    });
    repository.finalizeInvoice(id, { confirmBackdatedMonth: true });
  };
  const note = (id: string, invoiceId: string, paise: number, noteDate: string): void => {
    repository.saveCreditNote({
      id, invoiceId, number: id.toUpperCase(), reason: "Return", status: "DRAFT", noteDate,
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: paise }],
    });
    repository.finalizeCreditNote(id);
  };
  return { repository, companyId, businessId, customerId, otherCustomerId, itemId, invoice, note };
}
type World = ReturnType<typeof world>;

/** Runs the hand example in table order, stepping the clock with each event. */
function handExample(w: World): { cancelledPaymentId: string } {
  const r = w.repository;
  at("2026-04-01");
  w.invoice("inv0", 500000, "2026-03-31");
  r.recordPayment("inv0", 500000, "2026-03-31", {}, { confirmBackdatedMonth: true });
  r.saveOpeningCustomerBalance({ id: "ocb1", businessId: w.businessId, customerId: w.customerId, asAt: "2026-04-01", amountPaise: 1000000, incomePaise: 0, confirmOpeningOverlap: true });
  at("2026-04-05");
  w.invoice("inv1", 2500000, "2026-04-05");
  at("2026-04-06");
  w.note("cn0", "inv0", 500000, "2026-04-06"); // all refundable: INV-0 owes nothing
  at("2026-04-07");
  w.note("cn1", "inv1", 500000, "2026-04-07");
  at("2026-04-09");
  r.recordPayment("inv1", 1200000, "2026-04-09", {}, { confirmBackdatedMonth: true });
  at("2026-04-11");
  const cancelled = r.recordPayment("inv1", 400000, "2026-04-11", {}, { confirmBackdatedMonth: true });
  r.cancelPayment(cancelled.id, "Cheque bounced");
  at("2026-04-13");
  r.applyCreditNote({ id: "ap1", creditNoteId: "cn0", invoiceId: "inv1", amountPaise: 300000, appliedOn: "2026-04-13" });
  at("2026-04-14");
  r.recordCreditNoteRefund({ id: "rf1", creditNoteId: "cn0", amountPaise: 100000, refundedOn: "2026-04-14", paymentAccount: "CASH" });
  at("2026-04-15");
  w.note("cn2", "inv1", 200000, "2026-04-15");
  r.cancelCreditNote("cn2");
  return { cancelledPaymentId: cancelled.id };
}

function shape(s: CustomerStatement) {
  return s.rows.map((row) => [row.date, row.type, row.reference, row.amountPaise, row.balancePaise] as const);
}

describe("customer statement", () => {
  it("HAND EXAMPLE: every running balance, and the closing Rs 15,000 that getReceivables agrees with", () => {
    const w = world();
    try {
      handExample(w);
      const s = buildCustomerStatement(w.repository.db, { customerId: w.customerId });
      // Option (a), S26-1 (re-accepted by him 1 Dec 2026): CN-0 is a minus row even though INV-0
      // was paid, and its use (+3,000) and refund (+1,000) are plus rows. Closing 14,000 =
      // Receivables 15,000 - Customer Credits 1,000 (was 15,000 with the credit beside it).
      expect(shape(s)).toEqual([
        ["2026-03-31", "INVOICE", "INV0", 500000, 500000],
        ["2026-03-31", "PAYMENT", "INV0", -500000, 0],
        ["2026-04-01", "OPENING", "Opening balance", 1000000, 1000000],
        ["2026-04-05", "INVOICE", "INV1", 2500000, 3500000],
        ["2026-04-06", "CREDIT_NOTE", "CN0", -500000, 3000000],
        ["2026-04-07", "CREDIT_NOTE", "CN1", -500000, 2500000],
        ["2026-04-09", "PAYMENT", "INV1", -1200000, 1300000],
        ["2026-04-13", "CREDIT_USED", "INV1", 300000, 1600000],
        ["2026-04-13", "CREDIT_APPLIED", "CN0", -300000, 1300000],
        ["2026-04-14", "CREDIT_NOTE_REFUND", "CN0", 100000, 1400000],
        ["2026-04-15", "CREDIT_NOTE", "CN2", -200000, 1200000],
        ["2026-04-15", "CREDIT_NOTE", "CN2", 200000, 1400000],
      ]);
      expect(s.closingBalancePaise).toBe(1400000);
      // Receivables (open items) stay 15,000; the statement nets the 1,000 credit still held.
      const receivables = w.repository.getReceivables({ customerId: w.customerId });
      expect(receivables.reduce((sum, row) => sum + row.outstandingPaise, 0)).toBe(1500000);
      // The tie-out the definitions name: the shared open-items query says the same.
      expect(openCustomerItemRows(w.repository.db, { customerId: w.customerId }).reduce((sum, i) => sum + i.outstandingPaise, 0)).toBe(1500000);
      expect(s.closingBalancePaise).toBe(1500000 - s.unappliedCreditPaise);
    } finally {
      w.repository.close();
    }
  });

  it("a cancelled receipt has no row, and INV-0's credit note (all refundable) now has one (option a)", () => {
    const w = world();
    try {
      const { cancelledPaymentId } = handExample(w);
      const s = buildCustomerStatement(w.repository.db, { customerId: w.customerId });
      expect(s.rows.some((row) => row.date === "2026-04-11")).toBe(false);
      expect(s.rows.filter((row) => row.type === "PAYMENT" && row.documentId === "inv1")).toHaveLength(1);
      expect(s.rows.some((row) => row.reference === "CN0" && row.type === "CREDIT_NOTE")).toBe(true);
      // The payment really is cancelled in the books, so the absence is the rule, not luck.
      const row = w.repository.db.prepare("SELECT cancelled_at FROM payments WHERE id = ?").get(cancelledPaymentId) as { cancelled_at: string | null };
      expect(row.cancelled_at).not.toBeNull();
    } finally {
      w.repository.close();
    }
  });

  it("TIE-OUT per document: the rows under each document sum to what it still owes, less credit its notes still hold (option a)", () => {
    const w = world();
    try {
      handExample(w);
      const s = buildCustomerStatement(w.repository.db, { customerId: w.customerId });
      expect(s.documents.map((d) => d.documentId).sort()).toEqual(["inv0", "inv1", "ocb1"]);
      // Under option (a) a note's credit, its use and its refund sit under the note's invoice, so
      // the rows no longer sum to settledPaise. INV-0: owes 0, CN-0 still holds 1,000 -> -1,000.
      const creditHeld: Record<string, number> = { inv0: 100000, inv1: 0, ocb1: 0 };
      for (const doc of s.documents) {
        const rows = s.rows.filter((row) => row.documentId === doc.documentId);
        expect(rows.reduce((sum, row) => sum + row.amountPaise, 0)).toBe(doc.outstandingPaise - (creditHeld[doc.documentId] ?? 0));
        const own = rows.filter((row) => row.type === "INVOICE" || row.type === "OPENING");
        expect(own.map((row) => row.amountPaise)).toEqual([doc.totalPaise]);
      }
      expect(s.documents.find((d) => d.documentId === "inv0")?.outstandingPaise).toBe(0);
      const inv1 = s.documents.find((d) => d.documentId === "inv1");
      expect(inv1?.settledPaise).toBe(2000000); // 12,000 receipt + 3,000 credit + 5,000 note
      expect(inv1?.outstandingPaise).toBe(500000);
    } finally {
      w.repository.close();
    }
  });

  it("a cancelled credit note shows as TWO rows netting to nil, the reversal flagged", () => {
    const w = world();
    try {
      handExample(w);
      const s = buildCustomerStatement(w.repository.db, { customerId: w.customerId });
      const rows = s.rows.filter((row) => row.reference === "CN2");
      expect(rows.map((row) => row.isReversal)).toEqual([false, true]);
      expect(rows.reduce((sum, row) => sum + row.amountPaise, 0)).toBe(0);
    } finally {
      w.repository.close();
    }
  });

  it("a refund is a plus row under the note's invoice (option a, S26-1)", () => {
    const w = world();
    try {
      handExample(w); // includes a 1,000 refund of CN-0 on 14 Apr
      const refundEntry = w.repository.db.prepare("SELECT 1 FROM journal_entries WHERE id = 'je-refund-rf1'").get();
      expect(refundEntry).toBeDefined();
      const s = buildCustomerStatement(w.repository.db, { customerId: w.customerId });
      const refundRows = s.rows.filter((row) => row.date === "2026-04-14");
      expect(refundRows.map((row) => [row.type, row.reference, row.documentId, row.amountPaise])).toEqual([
        ["CREDIT_NOTE_REFUND", "CN0", "inv0", 100000],
      ]);
      expect(s.closingBalancePaise).toBe(1400000);
    } finally {
      w.repository.close();
    }
  });

  it("unappliedCreditPaise is still reported, and the closing now nets it (option a, S26-1)", () => {
    const w = world();
    try {
      handExample(w);
      const s = buildCustomerStatement(w.repository.db, { customerId: w.customerId });
      // CN-0: 5,000 refundable - 3,000 applied - 1,000 refunded = 1,000 still owed back to them.
      expect(s.unappliedCreditPaise).toBe(100000);
      const balances = w.repository.listCreditNotes().map((n) => w.repository.getCreditNoteBalance(n.id).outstandingPaise);
      expect(balances.reduce((sum, n) => sum + n, 0)).toBe(s.unappliedCreditPaise);
      expect(s.closingBalancePaise).toBe(1400000); // Receivables 15,000 - Customer Credits 1,000 (was 15,000 before S26-1)
    } finally {
      w.repository.close();
    }
  });

  it("refuses an unknown customer", () => {
    const w = world();
    try {
      expect(() => buildCustomerStatement(w.repository.db, { customerId: "nobody" })).toThrow(/not found/);
    } finally {
      w.repository.close();
    }
  });
});

describe("customer balance detail", () => {
  it("TIE-OUT: the report total equals getReceivables less unused credits (opening and, DEF-5, credit notes), with and without an as-at", () => {
    const w = world();
    try {
      handExample(w);
      w.invoice("invz", 700000, "2026-04-10", { customerId: w.otherCustomerId });
      const db = w.repository.db;
      const sum = (rows: ReadonlyArray<{ outstandingPaise: number }>): number => rows.reduce((t, r) => t + r.outstandingPaise, 0);

      // The hand example holds credit note CN-0 with Rs 1,000 still unused (5,000 less 3,000 used, 1,000 refunded):
      // DEF-5 shows it as a minus line, so every total is Receivables LESS the credits the report itself reports.
      const net = (report: { totalPaise: number; openingCreditsPaise: number; creditNoteCreditsPaise: number }, receivables: number): number =>
        receivables + report.openingCreditsPaise + report.creditNoteCreditsPaise;

      const all = buildCustomerBalanceDetail(db, {});
      expect(all.creditNoteCreditsPaise).toBe(-100000);
      expect(all.totalPaise).toBe(net(all, sum(w.repository.getReceivables())));
      expect(all.totalPaise).toBe(1500000 + 700000 - 100000);
      expect(all.groups.map((g) => [g.customerName, g.subtotalPaise])).toEqual([["Another School", 700000], ["Host School", 1500000 - 100000]]);

      const one = buildCustomerBalanceDetail(db, { customerId: w.customerId });
      expect(one.totalPaise).toBe(net(one, sum(w.repository.getReceivables({ customerId: w.customerId }))));

      const asAt = buildCustomerBalanceDetail(db, { asAtDate: "2026-04-08" });
      expect(asAt.totalPaise).toBe(net(asAt, sum(w.repository.getReceivables({ asAtDate: "2026-04-08" }))));
      expect(asAt.groups.flatMap((g) => g.items).some((i) => i.documentId === "invz")).toBe(false);

      const business = buildCustomerBalanceDetail(db, { businessId: w.businessId });
      expect(business.totalPaise).toBe(net(business, sum(w.repository.getReceivables({ businessId: w.businessId }))));
      // Each group's subtotal is the sum of its own items, and unapplied credit is not netted in.
      for (const group of all.groups) expect(group.subtotalPaise).toBe(sum(group.items));
    } finally {
      w.repository.close();
    }
  });

  it("AS-AT: a document dated after the as-at is excluded; a settlement after it is NOT rolled back", () => {
    const w = world();
    try {
      at("2026-01-10");
      w.invoice("a", 300000, "2026-01-10");
      w.invoice("b", 900000, "2026-05-01");
      at("2026-03-01");
      w.repository.recordPayment("a", 100000, "2026-03-01", {}, { confirmBackdatedMonth: true }); // AFTER the as-at below
      at("2026-06-01");
      const detail = buildCustomerBalanceDetail(w.repository.db, { asAtDate: "2026-02-01" });
      const items = detail.groups.flatMap((g) => g.items);
      expect(items.map((i) => i.documentId)).toEqual(["a"]); // b did not yet exist
      // Established meaning: the March payment still counts, so A shows Rs 2,000, not Rs 3,000.
      expect(items[0]?.outstandingPaise).toBe(200000);
      expect(detail.totalPaise).toBe(200000);
      const collections = buildCollectionsReport(w.repository.db, { asAtDate: "2026-02-01" });
      expect(collections.rows.map((row) => row.documentId)).toEqual(["a"]);
      expect(collections.rows[0]?.outstandingPaise).toBe(200000);
    } finally {
      w.repository.close();
    }
  });

  it("existingOn: no date keeps everything; a date drops later documents and keeps the day itself", () => {
    const rows = [{ date: "2026-01-01" }, { date: "2026-02-01T10:00:00Z" }, { date: "2026-02-02" }];
    expect(existingOn(rows)).toBe(rows);
    expect(existingOn(rows, "2026-02-01").map((r) => r.date)).toEqual(["2026-01-01", "2026-02-01T10:00:00Z"]);
  });
});

describe("collections", () => {
  function collectionsWorld(): World {
    const w = world();
    handExample(w);
    at("2026-04-10");
    w.invoice("invz", 700000, "2026-04-10", { customerId: w.otherCustomerId, dueDate: "2026-05-30" }); // not yet due
    w.invoice("invy", 400000, "2026-04-02", { customerId: w.otherCustomerId, dueDate: "2026-04-20" }); // overdue, has a due date
    return w;
  }

  it("lists only overdue documents, oldest first, saying which date it used, with contact details", () => {
    const w = collectionsWorld();
    try {
      const report = buildCollectionsReport(w.repository.db, { asAtDate: "2026-04-30" });
      expect(report.asAtDate).toBe("2026-04-30");
      expect(report.rows.map((r) => [r.documentId, r.dueOn, r.dueDateBasis, r.daysOverdue])).toEqual([
        ["ocb1", "2026-04-01", "INVOICE_DATE", 29], // opening balance: its own as-at
        ["inv1", "2026-04-05", "INVOICE_DATE", 25], // no due date set
        ["invy", "2026-04-20", "DUE_DATE", 10],
      ]);
      expect(report.rows.find((r) => r.documentId === "invz")).toBeUndefined(); // due 30 May
      expect(report.totalOverduePaise).toBe(1000000 + 500000 + 400000);
      const school = report.rows.find((r) => r.documentId === "inv1");
      expect(school).toMatchObject({ customerName: "Host School", email: "school@example.test", phone: "111", phone2: null });
    } finally {
      w.repository.close();
    }
  });

  it("is a strict subset of Balance Detail for the same as-at, with identical outstanding per row", () => {
    const w = collectionsWorld();
    try {
      const asAtDate = "2026-04-30";
      const detail = buildCustomerBalanceDetail(w.repository.db, { asAtDate });
      const detailItems = new Map(detail.groups.flatMap((g) => g.items).map((i) => [i.documentId, i.outstandingPaise]));
      const collections = buildCollectionsReport(w.repository.db, { asAtDate });
      expect(collections.rows.length).toBeGreaterThan(0);
      expect(collections.rows.length).toBeLessThan(detailItems.size);
      for (const row of collections.rows) expect(detailItems.get(row.documentId)).toBe(row.outstandingPaise);
    } finally {
      w.repository.close();
    }
  });

  it("defaults the as-at to today in IST, not the UTC date", () => {
    const w = world();
    try {
      at("2026-04-01");
      w.invoice("late", 100000, "2026-04-01", { dueDate: "2026-04-10" });
      // 20:00 UTC on 10 Apr is 01:30 IST on 11 Apr: the invoice (due 10 Apr) is overdue by one day.
      vi.setSystemTime(new Date("2026-04-10T20:00:00.000Z"));
      const report = buildCollectionsReport(w.repository.db, {});
      expect(report.asAtDate).toBe("2026-04-11");
      expect(report.rows.map((r) => r.daysOverdue)).toEqual([1]);
    } finally {
      w.repository.close();
    }
  });
});

describe("project filter", () => {
  function projectWorld() {
    const w = world();
    const projectId = w.repository.createProject({ companyId: w.companyId, customerId: w.customerId, name: "Kochi Project" });
    at("2026-04-01");
    w.repository.saveOpeningCustomerBalance({ id: "ocb1", businessId: w.businessId, customerId: w.customerId, asAt: "2026-04-01", amountPaise: 1000000, incomePaise: 0, confirmOpeningOverlap: true });
    w.invoice("projectinv", 500000, "2026-04-05", { projectId });
    w.invoice("plain", 300000, "2026-04-06");
    return { w, projectId };
  }

  it("an unknown project THROWS from all three, never an empty report", () => {
    const w = world();
    try {
      const db = w.repository.db;
      expect(() => buildCustomerStatement(db, { customerId: w.customerId, projectId: "no-such-project" })).toThrow(/not found/);
      expect(() => buildCustomerBalanceDetail(db, { projectId: "no-such-project" })).toThrow(/not found/);
      expect(() => buildCollectionsReport(db, { projectId: "no-such-project" })).toThrow(/not found/);
    } finally {
      w.repository.close();
    }
  });

  it("reports excludedOpeningBalancesPaise under a project, and only that project's documents", () => {
    const { w, projectId } = projectWorld();
    try {
      const db = w.repository.db;
      const statement = buildCustomerStatement(db, { customerId: w.customerId, projectId });
      expect(statement.rows.map((r) => r.documentId)).toEqual(["projectinv"]);
      expect(statement.closingBalancePaise).toBe(500000);
      expect(statement.excludedOpeningBalancesPaise).toBe(1000000);

      const detail = buildCustomerBalanceDetail(db, { projectId });
      expect(detail.totalPaise).toBe(500000);
      expect(detail.excludedOpeningBalancesPaise).toBe(1000000);
      expect(detail.totalPaise).toBe(openCustomerItemRows(db, { projectId }).reduce((t, i) => t + i.outstandingPaise, 0));

      at("2026-05-01");
      const collections = buildCollectionsReport(db, { projectId });
      expect(collections.rows.map((r) => r.documentId)).toEqual(["projectinv"]);
      expect(collections.excludedOpeningBalancesPaise).toBe(1000000);

      // Consolidated: nothing is excluded, so the disclosure is 0 and the whole account shows.
      const whole = buildCustomerStatement(db, { customerId: w.customerId });
      expect(whole.excludedOpeningBalancesPaise).toBe(0);
      expect(whole.closingBalancePaise).toBe(1000000 + 500000 + 300000);
    } finally {
      w.repository.close();
    }
  });
});
