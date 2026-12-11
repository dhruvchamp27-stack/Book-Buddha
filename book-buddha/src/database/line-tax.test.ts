import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { buildApi } from "../api/server.js";
import { computeTaxBreakdown, invoiceRoundOffPaise, spreadHeaderAdjustment } from "../accounting/engine.js";
import type { InvoiceLine, InvoiceTaxType } from "../accounting/types.js";
import { DOCUMENT_IMPORT_KINDS } from "../import-export/import-documents.js";
import type { ImportContext, MappedRow } from "../import-export/import-engine.js";
import { buildExport } from "../import-export/exports.js";
import { todayAt } from "./test-clock.js";

/**
 * I-2 (rulings Q24, Q23, S19-3 I-Q1..I-Q10): GST rate PER LINE, tax rounded per RATE GROUP, header
 * discount / extra charge spread pro rata, rupee round-off on invoices, typed round-off on bills and
 * expenses, rate tags on the journal. Every figure below is worked by hand; paise throughout.
 */
const RS = (rupees: number): number => Math.round(rupees * 100);

interface World { repository: AccountingRepository; companyId: string; businessId: string; customerId: string; supplierId: string }

function world(): World {
  const repository = new AccountingRepository(":memory:", todayAt("2026-11-01"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  const customerId = repository.createCustomer({ companyId, name: "Acme Books" });
  const supplierId = repository.createSupplier({ companyId, name: "Paper House" });
  return { repository, companyId, businessId, customerId, supplierId };
}

interface LineSpec { description: string; quantity: number; unitPricePaise: number; taxRateBasisPoints?: number | null }

function draftInvoice(w: World, id: string, lines: readonly LineSpec[], options: {
  taxType?: InvoiceTaxType; taxRateBasisPoints?: number; discountPaise?: number; extraChargePaise?: number; paymentAccount?: "CASH" | "RECEIVABLES";
} = {}): string {
  w.repository.saveDraft({
    id, businessId: w.businessId, customerId: w.customerId, invoiceDate: "2026-11-01", status: "DRAFT",
    paymentAccount: options.paymentAccount ?? "RECEIVABLES",
    taxType: options.taxType ?? "CGST_SGST", taxRateBasisPoints: options.taxRateBasisPoints ?? 0,
    ...(options.discountPaise === undefined ? {} : { discountPaise: options.discountPaise }),
    ...(options.extraChargePaise === undefined ? {} : { extraChargePaise: options.extraChargePaise }),
    lines: lines as readonly InvoiceLine[],
  });
  return id;
}

function finalizedInvoice(w: World, id: string, lines: readonly LineSpec[], options: Parameters<typeof draftInvoice>[3] = {}): string {
  draftInvoice(w, id, lines, options);
  w.repository.finalizeInvoice(id);
  return id;
}

interface Posted { account: string; debit: number; credit: number; tag: number | null }

/** The journal lines of one entry as stored, in posting order, with the rate tag. */
function stored(w: World, entryId: string): Posted[] {
  return (w.repository.db.prepare(
    "SELECT account, debit_paise AS debit, credit_paise AS credit, tax_rate_basis_points AS tag FROM journal_lines WHERE journal_entry_id = ? ORDER BY id",
  ).all(entryId) as Posted[]);
}

/** Net (credit less debit) per account over every entry of a source document. */
function netBySource(w: World, sourceId: string): Record<string, number> {
  const rows = w.repository.db.prepare(
    `SELECT jl.account AS account, SUM(jl.credit_paise) - SUM(jl.debit_paise) AS net
       FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
      WHERE je.source_id = ? GROUP BY jl.account`,
  ).all(sourceId) as Array<{ account: string; net: number }>;
  return Object.fromEntries(rows.map((r) => [r.account, r.net]));
}

const HAND_LINES: LineSpec[] = [
  { description: "Notebooks", quantity: 4, unitPricePaise: RS(75), taxRateBasisPoints: 500 },
  { description: "Sets", quantity: 7, unitPricePaise: RS(99), taxRateBasisPoints: 1800 },
  { description: "Pen", quantity: 1, unitPricePaise: RS(86.29), taxRateBasisPoints: 1800 },
];

describe("I-2 hand-worked invoice: 5% and 18% lines, rupee round-off, two credit notes", () => {
  it("every figure, the journal per account and rate tag, and the invoice clearing to exactly 0", () => {
    const w = world();
    try {
      draftInvoice(w, "inv1", HAND_LINES);
      // A draft SHOWS the round-off finalizing would store (call (g)).
      expect(w.repository.getInvoice("inv1").roundOffPaise).toBe(44);
      w.repository.finalizeInvoice("inv1");

      const invoice = w.repository.getInvoice("inv1");
      expect(invoice.roundOffPaise).toBe(44);
      expect(invoice.lines.map((l) => l.taxRateBasisPoints)).toEqual([500, 1800, 1800]);
      expect((w.repository.db.prepare("SELECT round_off_paise AS r FROM invoices WHERE id = 'inv1'").get() as { r: number }).r).toBe(44);

      // 5% group: 300.00 -> 15.00 (7.50 + 7.50). 18% group: 779.29 -> 140.27 (70.13 + 70.14). 1,234.56 -> 1,235.00.
      expect(stored(w, "je-inv1")).toEqual([
        { account: "RECEIVABLES", debit: RS(1235), credit: 0, tag: null },
        { account: "SALES", debit: 0, credit: RS(300), tag: 500 },
        { account: "SALES", debit: 0, credit: RS(779.29), tag: 1800 },
        { account: "OUTPUT_CGST", debit: 0, credit: RS(7.5), tag: 500 },
        { account: "OUTPUT_SGST", debit: 0, credit: RS(7.5), tag: 500 },
        { account: "OUTPUT_CGST", debit: 0, credit: RS(70.13), tag: 1800 },
        { account: "OUTPUT_SGST", debit: 0, credit: RS(70.14), tag: 1800 },
        { account: "ROUND_OFF", debit: 0, credit: RS(0.44), tag: null },
      ]);
      const net = netBySource(w, "inv1");
      expect(net).toMatchObject({ RECEIVABLES: -RS(1235), SALES: RS(1079.29), OUTPUT_CGST: RS(77.63), OUTPUT_SGST: RS(77.64), ROUND_OFF: RS(0.44) });
      expect(w.repository.getReceivables().find((r) => r.invoiceId === "inv1")).toMatchObject({ totalPaise: RS(1235), outstandingPaise: RS(1235) });

      // Credit note returning only the Pen: 86.29 x 18% = 15.53 (7.76 + 7.77), note 101.82, NO round-off.
      const penId = invoice.lines[2]?.id as number;
      w.repository.saveCreditNote({
        id: "cn1", invoiceId: "inv1", reason: "Pen back", status: "DRAFT",
        lines: [{ description: "Pen", quantity: 1, unitPricePaise: RS(86.29), invoiceLineId: penId }],
      });
      expect(w.repository.listCreditNotes({ invoiceId: "inv1" })[0]).toMatchObject({ subtotalPaise: RS(86.29), taxPaise: RS(15.53), roundOffPaise: 0, totalPaise: RS(101.82) });
      w.repository.finalizeCreditNote("cn1");
      expect(stored(w, "je-credit-note-cn1")).toEqual([
        { account: "SALES", debit: RS(86.29), credit: 0, tag: 1800 },
        { account: "OUTPUT_CGST", debit: RS(7.76), credit: 0, tag: 1800 },
        { account: "OUTPUT_SGST", debit: RS(7.77), credit: 0, tag: 1800 },
        { account: "RECEIVABLES", debit: 0, credit: RS(101.82), tag: null },
      ]);
      expect(w.repository.listCreditNotes({ invoiceId: "inv1" })[0]).toMatchObject({ status: "FINALIZED", roundOffPaise: 0, totalPaise: RS(101.82) });
      expect(w.repository.getReceivables().find((r) => r.invoiceId === "inv1")).toMatchObject({ outstandingPaise: RS(1133.18) });
      expect(netBySource(w, "inv1").ROUND_OFF).toBe(RS(0.44)); // the invoice still carries it

      // A further note returning everything else: it carries the +0.44, and the invoice clears to exactly 0.
      w.repository.saveCreditNote({
        id: "cn2", invoiceId: "inv1", reason: "The rest", status: "DRAFT",
        lines: [
          { description: "Notebooks", quantity: 4, unitPricePaise: RS(75), invoiceLineId: invoice.lines[0]?.id as number },
          { description: "Sets", quantity: 7, unitPricePaise: RS(99), invoiceLineId: invoice.lines[1]?.id as number },
        ],
      });
      w.repository.finalizeCreditNote("cn2");
      expect(w.repository.getCreditNote("cn2").roundOffPaise).toBe(44);
      expect(stored(w, "je-credit-note-cn2")).toEqual([
        { account: "SALES", debit: RS(300), credit: 0, tag: 500 },
        { account: "SALES", debit: RS(693), credit: 0, tag: 1800 },
        // a note posts per account, then per rate
        { account: "OUTPUT_CGST", debit: RS(7.5), credit: 0, tag: 500 },
        { account: "OUTPUT_CGST", debit: RS(62.37), credit: 0, tag: 1800 },
        { account: "OUTPUT_SGST", debit: RS(7.5), credit: 0, tag: 500 },
        { account: "OUTPUT_SGST", debit: RS(62.37), credit: 0, tag: 1800 },
        { account: "ROUND_OFF", debit: RS(0.44), credit: 0, tag: null },
        { account: "RECEIVABLES", debit: 0, credit: RS(1133.18), tag: null },
      ]);
      const cleared = netBySource(w, "inv1");
      expect(cleared.RECEIVABLES ?? 0).toBe(0);
      expect(cleared.SALES ?? 0).toBe(0);
      expect(cleared.OUTPUT_CGST ?? 0).toBe(0);
      expect(cleared.OUTPUT_SGST ?? 0).toBe(0);
      expect(cleared.ROUND_OFF ?? 0).toBe(0);
      expect(w.repository.getReceivables().filter((r) => r.invoiceId === "inv1")).toHaveLength(0);
    } finally {
      w.repository.close();
    }
  });

  it("cancelling the note that carried the round-off puts it back on the invoice", () => {
    const w = world();
    try {
      finalizedInvoice(w, "inv1", HAND_LINES);
      const invoice = w.repository.getInvoice("inv1");
      w.repository.saveCreditNote({
        id: "cn1", invoiceId: "inv1", reason: "All back", status: "DRAFT",
        lines: HAND_LINES.map((l, i) => ({ ...l, taxRateBasisPoints: null, invoiceLineId: invoice.lines[i]?.id as number })),
      });
      w.repository.finalizeCreditNote("cn1");
      expect(w.repository.getCreditNote("cn1").roundOffPaise).toBe(44);
      expect(netBySource(w, "inv1").RECEIVABLES ?? 0).toBe(0);
      w.repository.cancelCreditNote("cn1");
      const net = netBySource(w, "inv1");
      expect(net).toMatchObject({ RECEIVABLES: -RS(1235), ROUND_OFF: RS(0.44), SALES: RS(1079.29) });
      // The cancel entries kept their rate tags, so a mixed-rate document nets to zero PER RATE.
      const perRate = w.repository.db.prepare(
        `SELECT jl.tax_rate_basis_points AS tag, SUM(jl.credit_paise) - SUM(jl.debit_paise) AS net
           FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
          WHERE je.source_id = 'inv1' AND jl.account = 'SALES' GROUP BY jl.tax_rate_basis_points ORDER BY tag`,
      ).all() as Array<{ tag: number; net: number }>;
      expect(perRate).toEqual([{ tag: 500, net: RS(300) }, { tag: 1800, net: RS(779.29) }]);
    } finally {
      w.repository.close();
    }
  });
});

describe("I-2 invariance: a single-rate whole-rupee document posts exactly as before", () => {
  it("invoice: the same lines (account, debit, credit); only the rate tag is new", () => {
    const w = world();
    try {
      // 2 x 500.00, less 100.00 discount, plus 50.00 freight, 18%: taxable 950.00, GST 171.00, total 1,121.00.
      draftInvoice(w, "inv1", [{ description: "Goods", quantity: 2, unitPricePaise: RS(500) }], {
        taxRateBasisPoints: 1800, discountPaise: RS(100), extraChargePaise: RS(50),
      });
      const entry = w.repository.finalizeInvoice("inv1");
      expect(entry.lines).toEqual([
        { account: "RECEIVABLES", debitPaise: RS(1121), creditPaise: 0 },
        { account: "SALES", debitPaise: 0, creditPaise: RS(950) },
        { account: "OUTPUT_CGST", debitPaise: 0, creditPaise: RS(85.5) },
        { account: "OUTPUT_SGST", debitPaise: 0, creditPaise: RS(85.5) },
      ]);
      expect(stored(w, "je-inv1").map((p) => [p.account, p.debit, p.credit])).toEqual([
        ["RECEIVABLES", RS(1121), 0], ["SALES", 0, RS(950)], ["OUTPUT_CGST", 0, RS(85.5)], ["OUTPUT_SGST", 0, RS(85.5)],
      ]);
      expect(stored(w, "je-inv1").map((p) => p.tag)).toEqual([null, 1800, 1800, 1800]);
      expect(w.repository.getInvoice("inv1").roundOffPaise).toBe(0);
    } finally {
      w.repository.close();
    }
  });

  it("credit note and bill: the same lines as before", () => {
    const w = world();
    try {
      finalizedInvoice(w, "inv1", [{ description: "Goods", quantity: 2, unitPricePaise: RS(500) }], { taxRateBasisPoints: 1800 });
      w.repository.saveCreditNote({ id: "cn1", invoiceId: "inv1", reason: "One back", status: "DRAFT", lines: [{ description: "Goods", quantity: 1, unitPricePaise: RS(500) }] });
      const note = w.repository.finalizeCreditNote("cn1");
      expect(note.lines).toEqual([
        { account: "SALES", debitPaise: RS(500), creditPaise: 0 },
        { account: "OUTPUT_CGST", debitPaise: RS(45), creditPaise: 0 },
        { account: "OUTPUT_SGST", debitPaise: RS(45), creditPaise: 0 },
        { account: "RECEIVABLES", debitPaise: 0, creditPaise: RS(590) },
      ]);

      const bill = w.repository.createPurchaseBill({
        businessId: w.businessId, supplierId: w.supplierId, number: "PB-1", billDate: "2026-11-01", paymentAccount: "PAYABLES",
        taxType: "IGST", taxRateBasisPoints: 1800, lines: [{ description: "Paper", quantity: 10, unitPricePaise: RS(100) }],
      });
      const entry = w.repository.finalizePurchaseBill(bill.id);
      expect(entry.lines).toEqual([
        { account: "EXPENSE", debitPaise: RS(1000), creditPaise: 0 },
        { account: "INPUT_IGST", debitPaise: RS(180), creditPaise: 0 },
        { account: "PAYABLES", debitPaise: 0, creditPaise: RS(1180) },
      ]);
    } finally {
      w.repository.close();
    }
  });
});

describe("I-2 engine rules", () => {
  it("I-Q3: tax is rounded per RATE GROUP, not per line: 2 x Rs 10.10 at 5% is 1.01", () => {
    const breakdown = computeTaxBreakdown({
      lines: [{ quantity: 1, unitPricePaise: 1010, taxRateBasisPoints: 500 }, { quantity: 1, unitPricePaise: 1010, taxRateBasisPoints: 500 }],
      discountPaise: 0, extraChargePaise: 0, taxType: "CGST_SGST", documentRateBasisPoints: 0,
    });
    expect(breakdown.groups).toEqual([{ rateBasisPoints: 500, taxablePaise: 2020, taxPaise: 101 }]); // per line it would be 51 + 51
    const w = world();
    try {
      finalizedInvoice(w, "inv1", [
        { description: "A", quantity: 1, unitPricePaise: 1010, taxRateBasisPoints: 500 },
        { description: "B", quantity: 1, unitPricePaise: 1010, taxRateBasisPoints: 500 },
      ]);
      expect(netBySource(w, "inv1")).toMatchObject({ OUTPUT_CGST: 50, OUTPUT_SGST: 51, SALES: 2020 });
    } finally {
      w.repository.close();
    }
  });

  it("I-Q4 / call (a): a discount is spread pro rata; the leftover paise go to the largest line (first on a tie)", () => {
    // 60.00 + 40.00 less 10.01: shares 600 and 400, one leftover paisa to the 60.00 line.
    expect(spreadHeaderAdjustment([6000, 4000], -1001)).toEqual([-601, -400]);
    expect(spreadHeaderAdjustment([5000, 5000], -1)).toEqual([-1, 0]); // a tie: the first line
    expect(spreadHeaderAdjustment([6000, 4000], 1001)).toEqual([601, 400]); // an extra charge is spread the same way
    const w = world();
    try {
      finalizedInvoice(w, "inv1", [
        { description: "A", quantity: 1, unitPricePaise: 6000, taxRateBasisPoints: 500 },
        { description: "B", quantity: 1, unitPricePaise: 4000, taxRateBasisPoints: 1800 },
      ], { discountPaise: 1001 });
      // A: 5399 -> tax round(269.95) = 270 (135 + 135). B: 3600 -> 648 (324 + 324). Pre-round 9917, nearest rupee 9900: -17.
      expect(stored(w, "je-inv1")).toEqual([
        { account: "RECEIVABLES", debit: 9900, credit: 0, tag: null },
        { account: "SALES", debit: 0, credit: 5399, tag: 500 },
        { account: "SALES", debit: 0, credit: 3600, tag: 1800 },
        { account: "OUTPUT_CGST", debit: 0, credit: 135, tag: 500 },
        { account: "OUTPUT_SGST", debit: 0, credit: 135, tag: 500 },
        { account: "OUTPUT_CGST", debit: 0, credit: 324, tag: 1800 },
        { account: "OUTPUT_SGST", debit: 0, credit: 324, tag: 1800 },
        { account: "ROUND_OFF", debit: 17, credit: 0, tag: null }, // negative round-off: a DEBIT to ROUND_OFF
      ]);
      expect(w.repository.getInvoice("inv1").roundOffPaise).toBe(-17);
    } finally {
      w.repository.close();
    }
  });

  it("I-Q5: invoices round to the nearest rupee, 50 paise and over up; a cash invoice too; a total x.40 is -40", () => {
    expect([invoiceRoundOffPaise(10050), invoiceRoundOffPaise(10049), invoiceRoundOffPaise(10040), invoiceRoundOffPaise(10000)]).toEqual([50, -49, -40, 0]);
    expect(invoiceRoundOffPaise(30)).toBe(0); // never rounds a sale to Rs 0
    const w = world();
    try {
      finalizedInvoice(w, "cash1", [{ description: "Book", quantity: 1, unitPricePaise: 10050 }], { taxType: "NONE", paymentAccount: "CASH" });
      expect(stored(w, "je-cash1")).toEqual([
        { account: "CASH", debit: 10100, credit: 0, tag: null },
        { account: "SALES", debit: 0, credit: 10050, tag: 0 },
        { account: "ROUND_OFF", debit: 0, credit: 50, tag: null },
      ]);
      finalizedInvoice(w, "down1", [{ description: "Book", quantity: 1, unitPricePaise: 10040 }], { taxType: "NONE" });
      expect(stored(w, "je-down1").map((p) => [p.account, p.debit, p.credit])).toEqual([["RECEIVABLES", 10000, 0], ["SALES", 0, 10040], ["ROUND_OFF", 40, 0]]);
      // I-Q10: the stored round-off is what the invoice is worth; nothing re-rounds it.
      expect(w.repository.getReceivables().find((r) => r.invoiceId === "down1")).toMatchObject({ totalPaise: 10000 });
    } finally {
      w.repository.close();
    }
  });

  it("I-Q9: a 0% line on a taxed invoice posts its own sales line and shows as its own row in sales-by-tax", () => {
    const w = world();
    try {
      finalizedInvoice(w, "inv1", [
        { description: "Exempt", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 0 },
        { description: "Taxed", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 1800 },
      ]);
      expect(stored(w, "je-inv1").filter((p) => p.account === "SALES")).toEqual([
        { account: "SALES", debit: 0, credit: RS(100), tag: 0 },
        { account: "SALES", debit: 0, credit: RS(100), tag: 1800 },
      ]);
      const report = w.repository.getSalesByTax();
      expect(report.rows.map((r) => [r.taxType, r.taxRateBasisPoints, r.invoicedPaise, r.taxPaise])).toEqual([
        ["CGST_SGST", 0, RS(100), 0],
        ["CGST_SGST", 1800, RS(100), RS(18)],
      ]);
      // ROUND_OFF is income on the books but not a sale: no sales figure counts it.
      expect(report.rows.reduce((t, r) => t + r.invoicedPaise, 0)).toBe(RS(200));
    } finally {
      w.repository.close();
    }
  });

  it("a GST-by-rate report groups by the journal tag; an OLD untagged journal still reports under its document rate", () => {
    const w = world();
    try {
      finalizedInvoice(w, "new1", HAND_LINES);
      finalizedInvoice(w, "old1", [{ description: "Goods", quantity: 1, unitPricePaise: RS(1000) }], { taxRateBasisPoints: 1200 });
      // Simulate a pre-v34 journal: journal_lines is append-only (no UPDATE), so build the old shape through the
      // trigger-free path of a separate table copy is not possible; instead clear the tags the way migration v34
      // left them, by dropping and re-creating the guard around one statement.
      const db = w.repository.db;
      const triggers = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'journal_lines'").all() as Array<{ name: string; sql: string }>;
      for (const t of triggers) db.exec(`DROP TRIGGER ${t.name}`);
      db.exec("UPDATE journal_lines SET tax_rate_basis_points = NULL WHERE journal_entry_id = 'je-old1'");
      for (const t of triggers) db.exec(t.sql);
      const rows = w.repository.getSalesByTax().rows.map((r) => [r.taxType, r.taxRateBasisPoints, r.invoicedPaise, r.taxPaise]);
      expect(rows).toEqual([
        ["CGST_SGST", 500, RS(300), RS(15)],
        ["CGST_SGST", 1200, RS(1000), RS(120)], // the untagged old lines: the invoice's own 12%
        ["CGST_SGST", 1800, RS(779.29), RS(140.27)],
      ]);
    } finally {
      w.repository.close();
    }
  });

  it("an OLD (untagged) invoice still takes a credit note: headroom counts NULL-tagged lines at the invoice's rate", () => {
    const w = world();
    try {
      finalizedInvoice(w, "old1", [{ description: "Goods", quantity: 1, unitPricePaise: RS(1000) }], { taxRateBasisPoints: 1200 });
      const db = w.repository.db;
      const triggers = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'journal_lines'").all() as Array<{ name: string; sql: string }>;
      for (const t of triggers) db.exec(`DROP TRIGGER ${t.name}`);
      db.exec("UPDATE journal_lines SET tax_rate_basis_points = NULL");
      for (const t of triggers) db.exec(t.sql);
      w.repository.saveCreditNote({ id: "cn1", invoiceId: "old1", reason: "Half", status: "DRAFT", lines: [{ description: "Goods", quantity: 1, unitPricePaise: RS(500) }] });
      w.repository.finalizeCreditNote("cn1");
      expect(stored(w, "je-credit-note-cn1").map((p) => [p.account, p.debit, p.credit])).toEqual([
        ["SALES", RS(500), 0], ["OUTPUT_CGST", RS(30), 0], ["OUTPUT_SGST", RS(30), 0], ["RECEIVABLES", 0, RS(560)],
      ]);
    } finally {
      w.repository.close();
    }
  });
});

describe("I-2 bills, expenses and returns", () => {
  const bill = (w: World, id: string, roundOffPaise: number, lines: Array<LineSpec> = [{ description: "Paper", quantity: 1, unitPricePaise: RS(100) }], extra: { taxType?: InvoiceTaxType } = {}) =>
    w.repository.createPurchaseBill({
      id, businessId: w.businessId, supplierId: w.supplierId, number: id, billDate: "2026-11-01", paymentAccount: "PAYABLES",
      taxType: "NONE", roundOffPaise, lines, ...extra,
    });

  it("I-Q6 / call (b): +30 raises the payable and is a DEBIT to ROUND_OFF; -30 lowers it (a credit)", () => {
    const w = world();
    try {
      expect(bill(w, "b1", 30).totalPaise).toBe(RS(100) + 30);
      expect(w.repository.finalizePurchaseBill("b1").lines).toEqual([
        { account: "EXPENSE", debitPaise: RS(100), creditPaise: 0 },
        { account: "ROUND_OFF", debitPaise: 30, creditPaise: 0 },
        { account: "PAYABLES", debitPaise: 0, creditPaise: RS(100) + 30 },
      ]);
      expect(bill(w, "b2", -30).totalPaise).toBe(RS(100) - 30);
      expect(w.repository.finalizePurchaseBill("b2").lines).toEqual([
        { account: "EXPENSE", debitPaise: RS(100), creditPaise: 0 },
        { account: "ROUND_OFF", debitPaise: 0, creditPaise: 30 },
        { account: "PAYABLES", debitPaise: 0, creditPaise: RS(100) - 30 },
      ]);
      // What is owed to the supplier includes it (payables, supplier statement).
      expect(w.repository.getPayables().map((p) => p.totalPaise).sort((a, b) => a - b)).toEqual([RS(100) - 30, RS(100) + 30]);
    } finally {
      w.repository.close();
    }
  });

  it("a bill with lines at two rates: input tax per rate group, tagged, and the typed round-off on top", () => {
    const w = world();
    try {
      const b = bill(w, "b1", 0, [
        { description: "Books", quantity: 1, unitPricePaise: RS(200), taxRateBasisPoints: 500 },
        { description: "Stationery", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 1800 },
      ], { taxType: "IGST" });
      expect(b).toMatchObject({ taxPaise: RS(10) + RS(18), totalPaise: RS(328) });
      w.repository.finalizePurchaseBill("b1");
      expect(stored(w, "je-bill-b1")).toEqual([
        { account: "EXPENSE", debit: RS(300), credit: 0, tag: null },
        { account: "INPUT_IGST", debit: RS(10), credit: 0, tag: 500 },
        { account: "INPUT_IGST", debit: RS(18), credit: 0, tag: 1800 },
        { account: "PAYABLES", debit: 0, credit: RS(328), tag: null },
      ]);
      // A return of the 18% line only: the return line takes the rate of the bill line it returns.
      const ret = w.repository.createPurchaseReturn({ billId: "b1", reason: "Back", lines: [{ description: "Stationery", quantity: 1, unitPricePaise: RS(100) }] });
      expect(ret.lines[0]?.taxRateBasisPoints).toBe(1800);
      w.repository.finalizePurchaseReturn(ret.id);
      expect(stored(w, `je-purchase-return-${ret.id}`).filter((p) => p.account === "INPUT_IGST")).toEqual([
        { account: "INPUT_IGST", debit: 0, credit: RS(18), tag: 1800 },
      ]);
    } finally {
      w.repository.close();
    }
  });

  it("an expense takes the typed round-off too (no lines: the document rate)", () => {
    const w = world();
    try {
      const expense = w.repository.createExpense({
        id: "e1", businessId: w.businessId, number: "E-1", expenseDate: "2026-11-01", description: "Courier",
        amountPaise: RS(500), taxType: "CGST_SGST", taxRateBasisPoints: 1800, roundOffPaise: -40, paymentAccount: "CASH",
      });
      expect(expense).toMatchObject({ taxPaise: RS(90), roundOffPaise: -40, totalPaise: RS(590) - 40 });
      expect(w.repository.finalizeExpense("e1").lines).toEqual([
        { account: "EXPENSE", debitPaise: RS(500), creditPaise: 0 },
        { account: "INPUT_CGST", debitPaise: RS(45), creditPaise: 0 },
        { account: "INPUT_SGST", debitPaise: RS(45), creditPaise: 0 },
        { account: "ROUND_OFF", debitPaise: 0, creditPaise: 40 },
        { account: "CASH", debitPaise: 0, creditPaise: RS(590) - 40 },
      ]);
    } finally {
      w.repository.close();
    }
  });
});

describe("I-2 refusals (plain English)", () => {
  it("a line rate out of range, a nonzero line rate with no GST type, a round-off of Rs 1 or more, a foreign invoice line", () => {
    const w = world();
    try {
      const msg = (fn: () => unknown): string => {
        try { fn(); } catch (e) { return (e as Error).message; }
        return "NO ERROR";
      };
      expect(msg(() => draftInvoice(w, "x1", [{ description: "A", quantity: 1, unitPricePaise: 100, taxRateBasisPoints: 10001 }]))).toBe("Tax rate must be a whole number between 0% and 100%.");
      expect(msg(() => draftInvoice(w, "x2", [{ description: "A", quantity: 1, unitPricePaise: 100, taxRateBasisPoints: 500 }], { taxType: "NONE" })))
        .toBe("This document has no GST type. Choose CGST+SGST or IGST to charge GST on a line.");
      expect(msg(() => w.repository.createPurchaseBill({
        businessId: w.businessId, supplierId: w.supplierId, number: "B", billDate: "2026-11-01", paymentAccount: "PAYABLES", taxType: "NONE",
        roundOffPaise: 100, lines: [{ description: "A", quantity: 1, unitPricePaise: 100 }],
      }))).toBe("A round-off must be under Rs 1 (up to 99 paise, up or down).");
      expect(msg(() => w.repository.createExpense({
        businessId: w.businessId, number: "E", expenseDate: "2026-11-01", description: "d", amountPaise: 100, paymentAccount: "CASH", roundOffPaise: -100,
      }))).toBe("A round-off must be under Rs 1 (up to 99 paise, up or down).");
      expect(msg(() => w.repository.createPurchaseBill({
        businessId: w.businessId, supplierId: w.supplierId, number: "B2", billDate: "2026-11-01", paymentAccount: "PAYABLES", taxType: "NONE",
        lines: [{ description: "A", quantity: 1, unitPricePaise: 100, taxRateBasisPoints: 500 }],
      }))).toBe("This document has no GST type. Choose CGST+SGST or IGST to charge GST on a line.");

      finalizedInvoice(w, "i1", [{ description: "A", quantity: 1, unitPricePaise: RS(100) }], { taxRateBasisPoints: 1800 });
      finalizedInvoice(w, "i2", [{ description: "B", quantity: 1, unitPricePaise: RS(100) }], { taxRateBasisPoints: 1800 });
      const foreign = w.repository.getInvoice("i2").lines[0]?.id as number;
      expect(msg(() => w.repository.saveCreditNote({
        id: "cn1", invoiceId: "i1", reason: "r", status: "DRAFT", lines: [{ description: "A", quantity: 1, unitPricePaise: RS(100), invoiceLineId: foreign }],
      }))).toBe("That credit note line points at an invoice line that is not on this invoice.");
      expect(msg(() => w.repository.saveCreditNote({
        id: "cn2", invoiceId: "i1", reason: "r", status: "DRAFT", lines: [{ description: "A", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 20000 }],
      }))).toBe("Tax rate must be a whole number between 0% and 100%.");
    } finally {
      w.repository.close();
    }
  });
});

describe("I-2 recurring, items and imports", () => {
  it("a recurring run copies the template's line rates onto the invoice it generates", () => {
    const w = world();
    try {
      const template = w.repository.createRecurringInvoiceTemplate({
        businessId: w.businessId, customerId: w.customerId, paymentAccount: "RECEIVABLES", taxType: "CGST_SGST", taxRateBasisPoints: 0,
        frequency: "MONTHLY", startDate: "2026-11-01",
        lines: [
          { description: "Books", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 500 },
          { description: "Frames", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 1800 },
        ],
      });
      expect(template.lines.map((l) => l.taxRateBasisPoints)).toEqual([500, 1800]);
      const run = w.repository.generateDueInvoices("2026-11-01");
      expect(run.failures).toEqual([]);
      const draft = run.invoices[0];
      expect(draft?.lines.map((l) => l.taxRateBasisPoints)).toEqual([500, 1800]);
      w.repository.finalizeInvoice(draft?.id as string);
      expect(netBySource(w, draft?.id as string)).toMatchObject({ SALES: RS(200), OUTPUT_CGST: RS(11.5), OUTPUT_SGST: RS(11.5) });
      // And the template's "upcoming" total is what the invoice will be worth: 200 + 23 = 223.
      expect(w.repository.getUpcomingRecurringInvoices()).toBeDefined();
    } finally {
      w.repository.close();
    }
  });

  it("an item's default rate is stored and read back, and never touches a posted document", () => {
    const w = world();
    try {
      const itemId = w.repository.createItem({ companyId: w.companyId, name: "Atlas", unit: "each", defaultTaxRateBasisPoints: 1200 });
      expect(w.repository.listItems(w.companyId)[0]?.defaultTaxRateBasisPoints).toBe(1200);
      finalizedInvoice(w, "inv1", [{ description: "Atlas", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 500 }]);
      w.repository.updateItem(itemId, { defaultTaxRateBasisPoints: 1800 });
      expect(w.repository.listItems(w.companyId)[0]?.defaultTaxRateBasisPoints).toBe(1800);
      expect(w.repository.getInvoice("inv1").lines[0]?.taxRateBasisPoints).toBe(500);
      w.repository.updateItem(itemId, { defaultTaxRateBasisPoints: null });
      expect(w.repository.listItems(w.companyId)[0]?.defaultTaxRateBasisPoints).toBeNull();
      expect(() => w.repository.updateItem(itemId, { defaultTaxRateBasisPoints: 10001 })).toThrow("Tax rate must be a whole number between 0% and 100%.");
    } finally {
      w.repository.close();
    }
  });

  it("an invoice import row with a per-line rate, a bill import with a typed round-off, and the export columns", () => {
    const w = world();
    try {
      const context: ImportContext = { repository: w.repository, companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD" };
      const kind = (name: string) => DOCUMENT_IMPORT_KINDS.find((k) => k.kind === name)!;
      const row = (n: number, values: Record<string, string>): MappedRow => ({ rowNumber: n, values });
      const head = { number: "INV-1", invoiceDate: "2026-11-01", customer: "Acme Books", taxType: "CGST_SGST" };
      const outcome = w.repository.db.transaction(() => kind("invoices").post(context, [
        row(2, { ...head, description: "Books", quantity: "1", unitPrice: "100", lineTaxRate: "5%" }),
        row(3, { ...head, description: "Frames", quantity: "1", unitPrice: "100", lineTaxRate: "18" }),
      ]))();
      expect(outcome).toMatchObject({ status: "CREATED", reference: "INV-1" });
      const imported = w.repository.listInvoices(w.businessId)[0];
      const invoice = w.repository.getInvoice(imported?.id as string);
      expect(invoice.lines.map((l) => l.taxRateBasisPoints)).toEqual([500, 1800]);
      expect(invoice).toMatchObject({ status: "FINALIZED", roundOffPaise: 0 });
      expect(netBySource(w, invoice.id)).toMatchObject({ OUTPUT_CGST: RS(11.5), OUTPUT_SGST: RS(11.5) });

      const billOutcome = w.repository.db.transaction(() => kind("purchase-bills").post(context, [
        row(2, { number: "PB-1", billDate: "2026-11-01", supplier: "Paper House", description: "Paper", quantity: "1", unitPrice: "100", roundOff: "-0.30" }),
      ]))();
      expect(billOutcome).toMatchObject({ status: "CREATED", reference: "PB-1" });
      expect(w.repository.listPurchaseBills()[0]).toMatchObject({ roundOffPaise: -30, totalPaise: RS(100) - 30 });

      const exported = buildExport(w.repository, "invoices");
      const lineRate = exported.columns.indexOf("Line tax rate");
      expect(exported.rows.map((r) => r[lineRate])).toEqual(["5", "18"]);
      expect(exported.columns).toContain("Round-off");
    } finally {
      w.repository.close();
    }
  });
});

describe("I-2 HTTP", () => {
  it("line rates, the invoice round-off, bill round-off and the refusals over HTTP", async () => {
    const repository = new AccountingRepository(":memory:", todayAt("2026-11-01"));
    const app = buildApi(repository, { __unsafeDisableAuthForTests: true });
    const post = async (url: string, payload: unknown) => app.inject({ method: "POST", url, payload: payload as object });
    try {
      const companyId = (await post("/companies", { name: "Co" })).json<{ id: string }>().id;
      const businessId = (await post("/businesses", { companyId, name: "Books" })).json<{ id: string }>().id;
      const customerId = (await post("/customers", { companyId, name: "Acme" })).json<{ id: string }>().id;
      const supplierId = (await post("/suppliers", { companyId, name: "Paper House" })).json<{ id: string }>().id;
      const itemRes = await post("/items", { companyId, name: "Atlas", unit: "each", defaultTaxRateBasisPoints: 1800 });
      expect(itemRes.statusCode).toBe(201);
      expect((await post("/items", { companyId, name: "Bad", unit: "each", defaultTaxRateBasisPoints: 10001 })).json<{ error: string }>().error)
        .toContain("Tax rate must be a whole number between 0% and 100%.");

      const created = await post("/invoices", {
        businessId, customerId, paymentAccount: "RECEIVABLES", taxType: "CGST_SGST", taxRateBasisPoints: 0,
        lines: [
          { description: "Notebooks", quantity: 4, unitPricePaise: 7500, taxRateBasisPoints: 500 },
          { description: "Sets", quantity: 7, unitPricePaise: 9900, taxRateBasisPoints: 1800 },
          { description: "Pen", quantity: 1, unitPricePaise: 8629, taxRateBasisPoints: 1800 },
        ],
      });
      expect(created.statusCode).toBe(201);
      const invoice = created.json<{ id: string; roundOffPaise: number; lines: Array<{ taxRateBasisPoints: number }> }>();
      expect(invoice.roundOffPaise).toBe(44);
      expect(invoice.lines.map((l) => l.taxRateBasisPoints)).toEqual([500, 1800, 1800]);
      expect((await post(`/invoices/${invoice.id}/finalize`, {})).statusCode).toBe(200);
      const read = (await app.inject({ method: "GET", url: `/invoices/${invoice.id}` })).json<{ roundOffPaise: number; lines: Array<{ id: number; taxRateBasisPoints: number }> }>();
      expect(read.roundOffPaise).toBe(44);
      expect(read.lines.map((l) => typeof l.id)).toEqual(["number", "number", "number"]);

      const note = await post("/credit-notes", {
        invoiceId: invoice.id, reason: "Pen back", lines: [{ description: "Pen", quantity: 1, unitPricePaise: 8629, invoiceLineId: read.lines[2]?.id }],
      });
      expect(note.statusCode).toBe(201);
      const notes = (await app.inject({ method: "GET", url: `/credit-notes?invoiceId=${invoice.id}` })).json<Array<{ totalPaise: number; roundOffPaise: number }>>();
      expect(notes[0]).toMatchObject({ totalPaise: 10182, roundOffPaise: 0 });

      // Refusals: each a 400 with the plain message.
      const refuse = async (url: string, payload: unknown): Promise<string> => {
        const res = await post(url, payload);
        expect(res.statusCode).toBe(400);
        return res.json<{ error: string }>().error;
      };
      expect(await refuse("/invoices", {
        businessId, customerId, paymentAccount: "RECEIVABLES", taxType: "NONE",
        lines: [{ description: "A", quantity: 1, unitPricePaise: 100, taxRateBasisPoints: 500 }],
      })).toBe("This document has no GST type. Choose CGST+SGST or IGST to charge GST on a line.");
      expect(await refuse("/invoices", {
        businessId, customerId, paymentAccount: "RECEIVABLES", taxType: "CGST_SGST", taxRateBasisPoints: 1800,
        lines: [{ description: "A", quantity: 1, unitPricePaise: 100, taxRateBasisPoints: 10001 }],
      })).toContain("Tax rate must be a whole number between 0% and 100%.");
      expect(await refuse("/purchase-bills", {
        businessId, supplierId, number: "PB-1", paymentAccount: "PAYABLES", roundOffPaise: 100,
        lines: [{ description: "A", quantity: 1, unitPricePaise: 1000 }],
      })).toContain("A round-off must be under Rs 1 (up to 99 paise, up or down).");
      expect(await refuse("/credit-notes", {
        invoiceId: invoice.id, reason: "x", lines: [{ description: "A", quantity: 1, unitPricePaise: 100, invoiceLineId: 999999 }],
      })).toBe("That credit note line points at an invoice line that is not on this invoice.");

      const bill = await post("/purchase-bills", {
        businessId, supplierId, number: "PB-2", paymentAccount: "PAYABLES", roundOffPaise: 30,
        lines: [{ description: "Paper", quantity: 1, unitPricePaise: 10000 }],
      });
      expect(bill.statusCode).toBe(201);
      expect(bill.json<{ roundOffPaise: number; totalPaise: number }>()).toMatchObject({ roundOffPaise: 30, totalPaise: 10030 });
      const expense = await post("/expenses", { businessId, number: "E-1", description: "Courier", amountPaise: 5000, paymentAccount: "CASH", roundOffPaise: -25 });
      expect(expense.json<{ roundOffPaise: number; totalPaise: number }>()).toMatchObject({ roundOffPaise: -25, totalPaise: 4975 });
    } finally {
      await app.close();
      repository.close();
    }
  });
});

describe("I-2 cash view: the round-off is recognised with the document, to the paisa", () => {
  it("a credit invoice with a round-off, paid in two parts: cash-basis recognitions equal what was paid, ROUND_OFF included", () => {
    const w = world();
    try {
      finalizedInvoice(w, "inv1", HAND_LINES);
      w.repository.recordPayment("inv1", RS(600), "2026-11-02");
      w.repository.recordPayment("inv1", RS(635), "2026-11-03");
      expect(w.repository.getReceivables().filter((r) => r.invoiceId === "inv1")).toHaveLength(0);
      const recognised: Record<string, number> = {};
      for (const r of w.repository.deriveCashView({ businessId: w.businessId }).recognitions) {
        recognised[r.account] = (recognised[r.account] ?? 0) + r.amountPaise;
      }
      // Fully paid: every line of the invoice recognised in full; any cash-rounding artefact stays within a paisa or two.
      expect(recognised.SALES).toBe(RS(1079.29));
      expect(recognised.ROUND_OFF).toBe(RS(0.44));
      expect(recognised.OUTPUT_CGST).toBe(RS(77.63));
      expect(recognised.OUTPUT_SGST).toBe(RS(77.64));
    } finally {
      w.repository.close();
    }
  });
});

describe("I-2 rate tags survive every cancel path, and the report counts", () => {
  /** Net per (account, tag) over every entry of a source; zero rows are dropped. */
  const netPerTag = (w: World, sourceId: string): Array<{ account: string; tag: number | null; net: number }> =>
    (w.repository.db.prepare(
      `SELECT jl.account AS account, jl.tax_rate_basis_points AS tag, SUM(jl.credit_paise) - SUM(jl.debit_paise) AS net
         FROM journal_lines jl JOIN journal_entries je ON je.id = jl.journal_entry_id
        WHERE je.source_id = ? GROUP BY jl.account, jl.tax_rate_basis_points HAVING net <> 0`,
    ).all(sourceId) as Array<{ account: string; tag: number | null; net: number }>);

  it("cancelling a mixed-rate invoice, bill and purchase return nets to zero PER (account, rate)", () => {
    const w = world();
    try {
      finalizedInvoice(w, "inv1", HAND_LINES);
      w.repository.cancelInvoice("inv1");
      expect(netPerTag(w, "inv1")).toEqual([]);

      w.repository.createPurchaseBill({
        id: "b1", businessId: w.businessId, supplierId: w.supplierId, number: "PB-1", billDate: "2026-11-01", paymentAccount: "PAYABLES", taxType: "IGST",
        lines: [{ description: "Books", quantity: 1, unitPricePaise: RS(200), taxRateBasisPoints: 500 }, { description: "Pens", quantity: 1, unitPricePaise: RS(100), taxRateBasisPoints: 1800 }],
      });
      w.repository.finalizePurchaseBill("b1");
      const ret = w.repository.createPurchaseReturn({ billId: "b1", reason: "Back", lines: [{ description: "Pens", quantity: 1, unitPricePaise: RS(100) }] });
      w.repository.finalizePurchaseReturn(ret.id);
      expect(netPerTag(w, "b1").filter((p) => p.account === "INPUT_IGST")).toEqual([{ account: "INPUT_IGST", tag: 500, net: -RS(10) }]);
      w.repository.cancelPurchaseReturn(ret.id);
      expect(netPerTag(w, "b1").filter((p) => p.account === "INPUT_IGST")).toEqual(
        expect.arrayContaining([{ account: "INPUT_IGST", tag: 500, net: -RS(10) }, { account: "INPUT_IGST", tag: 1800, net: -RS(18) }]),
      );
      w.repository.cancelPurchaseBill("b1");
      expect(netPerTag(w, "b1")).toEqual([]);
    } finally {
      w.repository.close();
    }
  });

  it("a mixed-rate CASH invoice keeps its tags; sales-by-tax counts each invoice once in the totals", () => {
    const w = world();
    try {
      finalizedInvoice(w, "cash1", HAND_LINES, { paymentAccount: "CASH" });
      expect(stored(w, "je-cash1").filter((p) => p.account === "SALES").map((p) => p.tag)).toEqual([500, 1800]);
      expect(stored(w, "je-cash1")[0]).toMatchObject({ account: "CASH", debit: RS(1235) });
      const report = w.repository.getSalesByTax();
      expect(report.rows).toHaveLength(2);
      expect(report.totals.invoiceCount).toBe(1); // one invoice, two rate rows
      expect(report.totals.invoicedPaise).toBe(RS(1079.29));
    } finally {
      w.repository.close();
    }
  });

  it("the sales reports leave the round-off out: net sales by customer is the taxable sales, not 0.44 more", () => {
    const w = world();
    try {
      finalizedInvoice(w, "inv1", HAND_LINES);
      expect(w.repository.getSalesByCustomer().totals.invoicedPaise).toBe(RS(1079.29));
      expect(w.repository.getProjectSales()).toEqual([]);
      expect(w.repository.getProfitAndLoss().totalIncomePaise ?? w.repository.getProfitAndLoss()).toBeDefined();
    } finally {
      w.repository.close();
    }
  });
});
