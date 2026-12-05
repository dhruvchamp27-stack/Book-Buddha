/**
 * Area "sales" - Sales and GST (TST-I-1 .. TST-I-6, plus the engine side of TST-C12). RECORD ONLY (S30-1):
 * no expected figures live here. Each card follows the workbook card's steps through the HTTP routes and
 * writes down what the app answered. The per-rate tax table is read from the journal lines the app posted
 * (read-only query on journal_lines: no route returns the rate tag).
 */
import { area, d, rs, type CallResult, type Recorder, type World } from "./harness.js";

const TODAY = "2026-11-01";
const { card } = area("sales");

const said = (r: CallResult): string => (r.ok ? "ACCEPTED" : `Refused (${r.status}): ${r.body?.message ?? r.body?.error ?? JSON.stringify(r.body)}`);
const pct = (bp: number | null | undefined): string => (bp === null || bp === undefined ? "document rate" : `${bp / 100}%`);

interface Line { description: string; quantity: number; unitPricePaise: number; taxRateBasisPoints?: number | null; invoiceLineId?: number }

/** One step whose answer is recorded (accepted or refused) with every journal entry it posted. */
async function act(rec: Recorder, w: World, label: string, text: string, method: string, url: string, body?: unknown): Promise<CallResult> {
  const m = w.entryCount();
  const res = await w.step(text, method, url, body);
  rec.got(label, said(res));
  w.journalsSince(m, label);
  return res;
}

/** The journal lines the app posted since `mark`, with the GST rate tag each line carries. */
function taxTable(rec: Recorder, w: World, mark: number, title: string): void {
  const rows: string[][] = [];
  for (const e of w.entries().slice(mark)) {
    const lines = w.r.db.prepare(
      "SELECT jl.account AS account, jl.debit_paise AS dr, jl.credit_paise AS cr, jl.tax_rate_basis_points AS tag FROM journal_lines jl WHERE jl.journal_entry_id = ? ORDER BY jl.id",
    ).all(e.id) as Array<{ account: string; dr: number; cr: number; tag: number | null }>;
    for (const l of lines) rows.push([String(e.description ?? e.id), l.account, l.tag === null ? "-" : pct(l.tag), l.dr ? rs(l.dr) : "", l.cr ? rs(l.cr) : ""]);
  }
  rec.table(title, ["Entry", "Account", "Rate tag", "Debit", "Credit"], rows);
}

/** Every paise figure of a document as the app reports it, plus its lines. */
function showDoc(rec: Recorder, title: string, doc: any): void {
  const figs = Object.entries(doc ?? {}).filter(([k, v]) => k.endsWith("Paise") && typeof v === "number").map(([k, v]) => `${k.replace(/Paise$/, "")} ${rs(v as number)}`).join("; ");
  rec.got(`${title} - figures the app holds`, figs || "none");
  rec.table(`${title} - lines`, ["Line", "Qty", "Unit price", "GST rate", "Line value"],
    (doc?.lines ?? []).map((l: any) => [String(l.description), String(l.quantity), rs(l.unitPricePaise), pct(l.taxRateBasisPoints), rs(l.quantity * l.unitPricePaise)]));
}

interface InvOpts { taxType?: "NONE" | "CGST_SGST" | "IGST"; docRate?: number; discountPaise?: number; extraChargePaise?: number; account?: "CASH" | "RECEIVABLES"; date?: string }
/** Draft an invoice (recorded), finalise it (recorded with its journal), return its id. */
async function invoice(rec: Recorder, w: World, customerId: string, name: string, lines: Line[], o: InvOpts = {}): Promise<{ id: string; ok: boolean }> {
  const draft = await w.step(`Create a draft invoice ${name}`, "POST", "/invoices", {
    businessId: w.businessId, customerId, paymentAccount: o.account ?? "RECEIVABLES", invoiceDate: o.date ?? w.today,
    taxType: o.taxType ?? "CGST_SGST", taxRateBasisPoints: o.docRate ?? 0,
    ...(o.discountPaise === undefined ? {} : { discountPaise: o.discountPaise }),
    ...(o.extraChargePaise === undefined ? {} : { extraChargePaise: o.extraChargePaise }),
    lines,
  });
  rec.got(`${name} - draft`, said(draft));
  if (!draft.ok) return { id: "", ok: false };
  const id = draft.body.id as string;
  showDoc(rec, `${name} draft`, draft.body);
  rec.got(`${name} - round-off shown on the draft`, rs(draft.body.roundOffPaise));
  const m = w.entryCount();
  const fin = await w.step(`Finalise invoice ${name}`, "POST", `/invoices/${id}/finalize`, {});
  rec.got(`${name} - finalise`, said(fin));
  w.journalsSince(m, `Invoice ${name}`);
  taxTable(rec, w, m, `${name}: what the journal posted, with GST rate tag`);
  if (fin.ok) {
    const got = await w.read(`Read invoice ${name} back`, `/invoices/${id}`);
    rec.got(`${name} - round-off stored`, rs(got.roundOffPaise));
    const recv = await w.read("Open the receivables list", `/reports/receivables?businessId=${w.businessId}`);
    const row = (recv as any[]).find((r) => r.invoiceId === id);
    rec.got(`${name} - total owed on the receivables list`, row === undefined ? "Not on the list" : `total ${rs(row.totalPaise)}, outstanding ${rs(row.outstandingPaise)}`);
  }
  return { id, ok: fin.ok };
}

async function owed(w: World, invoiceId: string): Promise<string> {
  const rows = await w.read("Open the receivables list", `/reports/receivables?businessId=${w.businessId}`);
  const row = (rows as any[]).find((r) => r.invoiceId === invoiceId);
  return row === undefined ? "Not on the list (owes nothing)" : rs(row.outstandingPaise);
}
async function ledger(w: World, account: string): Promise<string> {
  const tb = await w.read("Open the trial balance", `/reports/trial-balance?businessId=${w.businessId}`);
  const row = (tb as any[]).find((r) => r.account === account);
  const net = row === undefined ? 0 : row.debitPaise - row.creditPaise;
  return net === 0 ? "nil" : net > 0 ? `Dr ${rs(net)}` : `Cr ${rs(-net)}`;
}
/** Any array of objects as a table; Paise fields shown in rupees. */
function rowsTable(rec: Recorder, title: string, rows: any): void {
  const list: any[] = Array.isArray(rows) ? rows : Array.isArray(rows?.rows) ? rows.rows : rows === undefined ? [] : [rows];
  const cols = [...new Set(list.flatMap((r) => Object.keys(r ?? {})))].filter((k) => typeof (list.find((r) => r?.[k] !== undefined)?.[k]) !== "object");
  rec.table(title, cols.map((c) => c.replace(/Paise$/, "")), list.map((r) => cols.map((c) => (c.endsWith("Paise") && typeof r[c] === "number" ? rs(r[c]) : r[c] === undefined || r[c] === null ? "" : String(r[c])))));
}
async function plAndSales(rec: Recorder, w: World, tag: string): Promise<void> {
  for (const basis of ["ACCRUAL", "CASH"] as const) {
    const p = await w.read(`Open the ${basis.toLowerCase()}-basis profit and loss (${tag})`, `/reports/profit-and-loss?businessId=${w.businessId}&fromDate=2026-11-01&toDate=2026-11-30&basis=${basis}`);
    rec.table(`${tag}: ${basis.toLowerCase()}-basis profit and loss`, ["Side", "Account", "Amount"], [
      ...(p.income as any[]).map((r) => ["Income", String(r.account), rs(r.creditPaise - r.debitPaise)]),
      ...(p.expenses as any[]).map((r) => ["Expense", String(r.account), rs(r.balancePaise)]),
      ["Total", "Income", rs(p.totalIncomePaise)], ["Total", "Expenses", rs(p.totalExpensesPaise)], ["Total", "Net profit", rs(p.netProfitPaise)],
    ]);
  }
  rowsTable(rec, `${tag}: sales by customer`, await w.read("Open sales by customer", `/reports/sales-by-customer?businessId=${w.businessId}`));
  rowsTable(rec, `${tag}: sales by tax`, await w.read("Open sales by tax", `/reports/sales-by-tax?businessId=${w.businessId}`));
}

const HAND_LINES: Line[] = [
  { description: "Notebooks", quantity: 4, unitPricePaise: 7500, taxRateBasisPoints: 500 },
  { description: "Sets", quantity: 7, unitPricePaise: 9900, taxRateBasisPoints: 1800 },
  { description: "Pen", quantity: 1, unitPricePaise: 8629, taxRateBasisPoints: 1800 },
];

async function base(w: World): Promise<string> {
  await w.company();
  return w.customer("Acme Books");
}

// ---------------------------------------------------------------------------------------------
card("TST-I-1", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const customerId = await base(w);
    await invoice(rec, w, customerId, "INV (5% and 18% lines)", HAND_LINES);
    rec.got("Round off ledger after the invoice", await ledger(w, "ROUND_OFF"));
    rec.got("Output CGST ledger", await ledger(w, "OUTPUT_CGST"));
    rec.got("Output SGST ledger", await ledger(w, "OUTPUT_SGST"));
    rec.got("Sales ledger", await ledger(w, "SALES"));
  } finally {
    await w.close();
  }
});

card("TST-I-2", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const customerId = await base(w);
    const two = await invoice(rec, w, customerId, "A: two lines of 10.10 at 5%", [
      { description: "Pencil A", quantity: 1, unitPricePaise: 1010, taxRateBasisPoints: 500 },
      { description: "Pencil B", quantity: 1, unitPricePaise: 1010, taxRateBasisPoints: 500 },
    ]);
    rec.got("A: sales-by-tax is read below", two.ok ? "see table" : "invoice not posted");
    await invoice(rec, w, customerId, "B: one 5% line and one 0% line", [
      { description: "Taxed book", quantity: 1, unitPricePaise: 10000, taxRateBasisPoints: 500 },
      { description: "Exempt book", quantity: 1, unitPricePaise: 5000, taxRateBasisPoints: 0 },
    ]);
    await invoice(rec, w, customerId, "C: old style, one 18% rate on the whole invoice, lines carry no rate", [
      { description: "Atlas", quantity: 2, unitPricePaise: 15000 },
    ], { docRate: 1800 });
    rowsTable(rec, "Sales by tax after all three", await w.read("Open sales by tax", `/reports/sales-by-tax?businessId=${w.businessId}`));
  } finally {
    await w.close();
  }
});

card("TST-I-3", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const customerId = await base(w);
    const inv = await invoice(rec, w, customerId, "INV (the TST-I-1 invoice)", HAND_LINES);
    const read = await w.read("Read the invoice with its line ids", `/invoices/${inv.id}`);
    const ids: number[] = read.lines.map((l: any) => l.id);
    rec.got("Owed on the invoice before any note", await owed(w, inv.id));

    const n1 = await w.setup("Draft credit note 1: the Pen back", "POST", "/credit-notes", {
      invoiceId: inv.id, reason: "Pen back", noteDate: TODAY, lines: [{ description: "Pen", quantity: 1, unitPricePaise: 8629, invoiceLineId: ids[2] }],
    });
    await act(rec, w, "Credit note 1 finalise", "Finalise credit note 1", "POST", `/credit-notes/${n1.id}/finalize`, {});
    rowsTable(rec, "Credit notes after note 1", await w.read("List credit notes", `/credit-notes?invoiceId=${inv.id}`));
    rec.got("Owed on the invoice after note 1", await owed(w, inv.id));
    rec.got("Round off ledger after note 1", await ledger(w, "ROUND_OFF"));

    const n2 = await w.setup("Draft credit note 2: everything else", "POST", "/credit-notes", {
      invoiceId: inv.id, reason: "The rest", noteDate: TODAY, lines: [
        { description: "Notebooks", quantity: 4, unitPricePaise: 7500, invoiceLineId: ids[0] },
        { description: "Sets", quantity: 7, unitPricePaise: 9900, invoiceLineId: ids[1] },
      ],
    });
    const m2 = w.entryCount();
    await act(rec, w, "Credit note 2 finalise", "Finalise credit note 2", "POST", `/credit-notes/${n2.id}/finalize`, {});
    taxTable(rec, w, m2, "Credit note 2: journal with GST rate tag");
    rowsTable(rec, "Credit notes after note 2", await w.read("List credit notes", `/credit-notes?invoiceId=${inv.id}`));
    rec.got("Owed on the invoice after note 2", await owed(w, inv.id));
    rec.got("Round off ledger after note 2", await ledger(w, "ROUND_OFF"));
    rec.got("Receivables ledger after note 2", await ledger(w, "RECEIVABLES"));

    const m3 = w.entryCount();
    await act(rec, w, "Cancel credit note 2", "Cancel credit note 2", "POST", `/credit-notes/${n2.id}/cancel`, { reason: "Cancelled to test" });
    taxTable(rec, w, m3, "Cancelling note 2: journal with GST rate tag");
    rowsTable(rec, "Credit notes after cancelling note 2", await w.read("List credit notes", `/credit-notes?invoiceId=${inv.id}`));
    rec.got("Owed on the invoice after cancelling note 2", await owed(w, inv.id));
    rec.got("Round off ledger after cancelling note 2", await ledger(w, "ROUND_OFF"));
  } finally {
    await w.close();
  }
});

card("TST-I-4", async (rec) => {
  const w = rec.world(TODAY);
  rec.how("API");
  let n = 0;
  const bill = async (label: string, lines: Line[], roundOffPaise: number): Promise<string | undefined> => {
    const draft = await w.step(`Create draft bill ${label} with a typed round-off of ${roundOffPaise} paise`, "POST", "/purchase-bills", {
      businessId: w.businessId, supplierId, number: `PB-${++n}`, billDate: TODAY, paymentAccount: "PAYABLES", taxType: "NONE", roundOffPaise, lines,
    });
    rec.got(`${label} - draft`, said(draft));
    if (!draft.ok) return undefined;
    showDoc(rec, `${label} draft`, draft.body);
    const m = w.entryCount();
    const fin = await w.step(`Finalise bill ${label}`, "POST", `/purchase-bills/${draft.body.id}/finalize`, {});
    rec.got(`${label} - finalise`, said(fin));
    w.journalsSince(m, `Bill ${label}`);
    const pay = await w.read("Open the payables list", `/reports/payables?businessId=${w.businessId}`);
    const row = (pay as any[]).find((r) => r.documentId === draft.body.id);
    rec.got(`${label} - owed to the supplier`, row === undefined ? "Not on the list" : `total ${rs(row.totalPaise)}, outstanding ${rs(row.outstandingPaise)}`);
    return draft.body.id;
  };
  const owedBill = async (id: string): Promise<string> => {
    const pay = await w.read("Open the payables list", `/reports/payables?businessId=${w.businessId}`);
    const row = (pay as any[]).find((r) => r.documentId === id);
    return row === undefined ? "Not on the list (owes nothing)" : rs(row.outstandingPaise);
  };
  const ret = async (label: string, billId: string, lines: Line[]): Promise<void> => {
    const draft = await w.step(`Draft purchase return ${label}`, "POST", "/purchase-returns", { billId, reason: "Goods back", returnDate: TODAY, lines });
    rec.got(`${label} - draft`, said(draft));
    if (!draft.ok) return;
    showDoc(rec, `${label} draft`, draft.body);
    await act(rec, w, `${label} - finalise`, `Finalise purchase return ${label}`, "POST", `/purchase-returns/${draft.body.id}/finalize`, {});
  };
  let supplierId = "";
  try {
    await w.company();
    supplierId = await w.supplier("Paper House");

    const a = await bill("Bill 1 (Paper 60, Ink 40, round-off +0.30)", [
      { description: "Paper", quantity: 1, unitPricePaise: 6000 }, { description: "Ink", quantity: 1, unitPricePaise: 4000 },
    ], 30);
    rec.got("Round off ledger after bill 1", await ledger(w, "ROUND_OFF"));
    if (a) {
      await ret("Return 1a (Paper only)", a, [{ description: "Paper", quantity: 1, unitPricePaise: 6000 }]);
      rec.got("Bill 1 owed after return 1a", await owedBill(a));
      await ret("Return 1b (Ink, the rest)", a, [{ description: "Ink", quantity: 1, unitPricePaise: 4000 }]);
      rec.got("Bill 1 owed after return 1b", await owedBill(a));
      rec.got("Round off ledger after bill 1 fully returned", await ledger(w, "ROUND_OFF"));
    }

    const b = await bill("Bill 2 (Paper 100.00, Pin 0.20, round-off +0.30)", [
      { description: "Paper", quantity: 1, unitPricePaise: 10000 }, { description: "Pin", quantity: 1, unitPricePaise: 20 },
    ], 30);
    if (b) {
      await ret("Return 2a (Paper only)", b, [{ description: "Paper", quantity: 1, unitPricePaise: 10000 }]);
      await ret("Return 2b (final return: Pin 0.20, worth less than the round-off)", b, [{ description: "Pin", quantity: 1, unitPricePaise: 20 }]);
      rec.got("Bill 2 owed after the attempts", await owedBill(b));
    }

    // Extra: the same final-return test with a NEGATIVE typed round-off, the case where the refusal can bite.
    const c = await bill("Bill 3 (Paper 100.00, Pin 0.20, round-off -0.30)", [
      { description: "Paper", quantity: 1, unitPricePaise: 10000 }, { description: "Pin", quantity: 1, unitPricePaise: 20 },
    ], -30);
    if (c) {
      await ret("Return 3a (Paper only)", c, [{ description: "Paper", quantity: 1, unitPricePaise: 10000 }]);
      await ret("Return 3b (final return: Pin 0.20, round-off -0.30)", c, [{ description: "Pin", quantity: 1, unitPricePaise: 20 }]);
      rec.got("Bill 3 owed after the attempts", await owedBill(c));
    }
    rec.note("Bill 3 (negative round-off) is an extra case, not on the card: with a +0.30 round-off the final return can only grow, so the 'worth less than the round-off' refusal was also tried with -0.30.");
  } finally {
    await w.close();
  }
});

card("TST-I-5", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const customerId = await base(w);
    const one = await invoice(rec, w, customerId, "1,234.56 (the TST-I-1 invoice)", HAND_LINES);
    await invoice(rec, w, customerId, "Total ending .40 (500.40, no GST)", [{ description: "Atlas", quantity: 1, unitPricePaise: 50040 }], { taxType: "NONE" });
    await invoice(rec, w, customerId, "Total ending .50 (100.50, no GST) - 50 paise rule", [{ description: "Guide", quantity: 1, unitPricePaise: 10050 }], { taxType: "NONE" });
    await invoice(rec, w, customerId, "Total under 0.50 (0.30, no GST)", [{ description: "Sticker", quantity: 1, unitPricePaise: 30 }], { taxType: "NONE" });
    if (one.ok) {
      const m = w.entryCount();
      await w.step("Receive Rs 500 on the 1,234.56 invoice (part payment, for the cash basis)", "POST", `/invoices/${one.id}/payments`, { amountPaise: 50000, paidOn: TODAY });
      w.journalsSince(m, "Part payment of Rs 500");
    }
    await plAndSales(rec, w, "After the four invoices and the part payment");
    rec.got("Round off ledger", await ledger(w, "ROUND_OFF"));
    rec.note("The sales reports (sales by customer, sales by tax) are tabled above: compare their totals with the Sales ledger to see whether Round off is left out of them.");
  } finally {
    await w.close();
  }
});

card("TST-I-6", async (rec) => {
  const w = rec.world(TODAY);
  try {
    const customerId = await base(w);
    await invoice(rec, w, customerId, "Simple: A 1,000 at 5%, B 1,000 at 18%, discount 200, freight 100 (CGST+SGST)", [
      { description: "Item A", quantity: 10, unitPricePaise: 10000, taxRateBasisPoints: 500 },
      { description: "Item B", quantity: 5, unitPricePaise: 20000, taxRateBasisPoints: 1800 },
    ], { discountPaise: 20000, extraChargePaise: 10000 });
    await invoice(rec, w, customerId, "Awkward paise: A 3 x 33.33 at 5%, B 150.01 at 18%, discount 25.00, freight 7.00 (CGST+SGST)", [
      { description: "Item A", quantity: 3, unitPricePaise: 3333, taxRateBasisPoints: 500 },
      { description: "Item B", quantity: 1, unitPricePaise: 15001, taxRateBasisPoints: 1800 },
    ], { discountPaise: 2500, extraChargePaise: 700 });
    await invoice(rec, w, customerId, "Simple again as inter-state (IGST), discount 200, freight 100", [
      { description: "Item A", quantity: 10, unitPricePaise: 10000, taxRateBasisPoints: 500 },
      { description: "Item B", quantity: 5, unitPricePaise: 20000, taxRateBasisPoints: 1800 },
    ], { taxType: "IGST", discountPaise: 20000, extraChargePaise: 10000 });
    rowsTable(rec, "Sales by tax", await w.read("Open sales by tax", `/reports/sales-by-tax?businessId=${w.businessId}`));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-C12", async (rec) => {
  const w = rec.world("2026-03-15");
  rec.how("API (engine side only; screens not built)");
  const doc = (customerId: string, id: string, invoiceDate: string, status = "DRAFT", extra: object = {}): any => ({
    id, businessId: w.businessId, customerId, paymentAccount: "RECEIVABLES", invoiceDate, status,
    lines: [{ description: "Service", quantity: 1, unitPricePaise: 10000 }], ...extra,
  });
  const numberOf = async (id: string): Promise<string> => (await w.read(`Read the number of ${id}`, `/invoices/${id}`)).number as string;
  try {
    const customerId = await base(w);

    await w.setup("Create draft invoice 'issued' dated today", "POST", "/invoices", doc(customerId, "issued", "2026-03-15"));
    await w.setup("Finalise 'issued'", "POST", "/invoices/issued/finalize", {});
    await act(rec, w, "Edit the issued invoice", "Edit the issued invoice (PUT)", "PUT", "/invoices/issued", doc(customerId, "issued", "2026-03-15"));
    await w.setup("Create draft invoice 'gone' dated today", "POST", "/invoices", doc(customerId, "gone", "2026-03-15"));
    await w.setup("Finalise 'gone'", "POST", "/invoices/gone/finalize", {});
    await w.setup("Cancel 'gone'", "POST", "/invoices/gone/cancel", { reason: "Mistake", confirmBackdatedMonth: true });
    await act(rec, w, "Edit the cancelled invoice", "Edit the cancelled invoice (PUT)", "PUT", "/invoices/gone", doc(customerId, "gone", "2026-03-15"));

    await w.setup("Create draft invoice 'a' dated 20 Mar 2026", "POST", "/invoices", doc(customerId, "a", "2026-03-20"));
    rec.got("Number of draft a when dated 20 Mar 2026", await numberOf("a"));
    await w.step("Re-date draft a to 5 Apr 2026", "PUT", "/invoices/a", doc(customerId, "a", "2026-04-05"));
    rec.got("Number of draft a after re-dating to 5 Apr 2026", await numberOf("a"));
    await w.step("Re-date draft a again to 9 May 2026 (same year)", "PUT", "/invoices/a", doc(customerId, "a", "2026-05-09"));
    rec.got("Number of draft a after a second re-date inside 2026-27", await numberOf("a"));
    await w.setup("Create draft invoice 'b' dated 21 Mar 2026 (old year, after a left)", "POST", "/invoices", doc(customerId, "b", "2026-03-21"));
    rec.got("Number of the next draft in the old year (b, 21 Mar 2026)", await numberOf("b"));
    await w.setup("Create draft invoice 'c' dated 22 Mar 2026", "POST", "/invoices", doc(customerId, "c", "2026-03-22"));
    await w.setup("Create draft invoice 'd' dated 23 Mar 2026", "POST", "/invoices", doc(customerId, "d", "2026-03-23"));
    const cNo = await numberOf("c");
    await w.step("Re-date draft c to 5 Apr 2026 (leaves a gap behind)", "PUT", "/invoices/c", doc(customerId, "c", "2026-04-05"));
    rec.got("Number of c before and after moving to 2026-27", `${cNo} -> ${await numberOf("c")}`);
    await w.setup("Create draft invoice 'e' dated 24 Mar 2026 (old year, after the gap)", "POST", "/invoices", doc(customerId, "e", "2026-03-24"));
    rec.got("Number of e (old year, after a gap was left)", await numberOf("e"));
    await w.setup("Create draft invoice 's' dated 21 Mar 2026", "POST", "/invoices", doc(customerId, "s", "2026-03-21"));
    const sNo = await numberOf("s");
    await w.step("Re-date draft s to 28 Mar 2026 (same financial year)", "PUT", "/invoices/s", doc(customerId, "s", "2026-03-28"));
    rec.got("Same-year re-date: number before and after", `${sNo} -> ${await numberOf("s")}`);

    const ev = await w.read("Open the audit trail of draft a", "/audit-events?entityId=a");
    rec.table("Audit events for draft a", ["Action", "Detail"], (ev as any[]).map((e) => [String(e.action ?? e.type ?? ""), JSON.stringify(e).slice(0, 400)]));
    // The audit route returns only action / entity / time; the old and new numbers sit in the stored event row (read-only query).
    const stored = w.r.db.prepare("SELECT * FROM audit_events WHERE action = 'invoice.draft_updated' AND entity_id = 'a' ORDER BY rowid").all() as Array<Record<string, unknown>>;
    rec.table("Audit events for draft a as stored (read from the audit table, no route shows the detail)", ["Stored event"], stored.map((e) => [JSON.stringify(e).slice(0, 600)]));

    await w.setup("Create a quotation dated 10 Mar 2026, due 25 Mar 2026", "POST", "/quotations", doc(customerId, "q", "2026-03-10", "QUOTATION", { dueDate: "2026-03-25" }));
    await w.setup("Create a quotation dated 10 Mar 2026 with no due date", "POST", "/quotations", doc(customerId, "q2", "2026-03-10", "QUOTATION"));
    w.moveToday("2026-04-02");
    const conv = await w.step("Convert the quotation on 2 Apr 2026", "POST", "/quotations/q/convert", {});
    rec.got("Convert quotation (due date given)", said(conv));
    if (conv.ok) {
      rec.got("Converted invoice: number, status, date, due date", `${conv.body.number}, ${conv.body.status}, ${d(conv.body.invoiceDate)}, due ${d(conv.body.dueDate)}`);
      rec.got("Converted invoice links back to the quotation", String(conv.body.sourceQuotationId));
      const q = await w.read("Read the quotation back", "/invoices/q");
      rec.got("Quotation links forward to the invoice", JSON.stringify(q.convertedInvoiceIds ?? null));
    }
    const conv2 = await w.step("Convert the quotation with no due date on 2 Apr 2026", "POST", "/quotations/q2/convert", {});
    rec.got("Convert quotation (no due date)", said(conv2));
    if (conv2.ok) rec.got("Converted invoice 2: number, date, due date", `${conv2.body.number}, ${d(conv2.body.invoiceDate)}, due ${conv2.body.dueDate ? d(conv2.body.dueDate) : "none"}`);
    rec.note("Screens for this card are not built (frontend phase 4): only the engine side was run.");
  } finally {
    await w.close();
  }
});
