/**
 * Area "mast" - Masters and barcode (8 runnable cards). RECORD ONLY (S30-1): no expected figures live here.
 * Each card follows the workbook card's own steps, through the HTTP routes.
 */
import { area, d, type CallResult, type Recorder, type World } from "./harness.js";

const { card } = area("mast");
const TODAY = "2025-12-01";
const C = { confirmBackdatedMonth: true } as const;

const said = (r: CallResult): string => (r.ok ? "ACCEPTED" : `Refused (${r.status}): ${r.body?.message ?? r.body?.error ?? JSON.stringify(r.body)}`);

async function attempt(rec: Recorder, w: World, label: string, text: string, method: string, url: string, body?: unknown): Promise<CallResult> {
  const before = w.entryCount();
  const res = await w.step(text, method, url, body);
  rec.got(label, said(res));
  rec.got(`${label} - journal entries posted`, w.entryCount() - before);
  return res;
}

async function draftInvoice(w: World, customerId: string, amountPaise: number, number?: string): Promise<CallResult> {
  return w.step(`Create a draft invoice of Rs ${amountPaise / 100} dated ${d(TODAY)}`, "POST", "/invoices",
    { businessId: w.businessId, customerId, paymentAccount: "RECEIVABLES", invoiceDate: TODAY, ...(number === undefined ? {} : { number }), lines: [{ description: "Books", quantity: 1, unitPricePaise: amountPaise }] });
}

const b64 = (text: string): string => Buffer.from(text, "utf8").toString("base64");
const csv = (rows: readonly (readonly string[])[]): string => `${rows.map((r) => r.join(",")).join("\r\n")}\r\n`;

/** Inspect (to get the app's suggested column map) then commit a CSV import; records every outcome row. */
async function importCsv(rec: Recorder, w: World, label: string, kind: string, rows: readonly (readonly string[])[]): Promise<any> {
  const contentBase64 = b64(csv(rows));
  const fileName = `${kind}.csv`;
  const insp = await w.setup(`Upload ${kind} file for "${label}" (the app suggests which column is which)`, "POST", "/imports/inspect", { kind, fileName, contentBase64 });
  const res = await w.step(`Import ${kind}: ${label}`, "POST", "/imports/commit",
    { kind, fileName, contentBase64, columnMap: insp.suggestedColumnMap, companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD" });
  rec.got(`${label} - import answer`, said(res));
  const outcomes: any[] = res.body?.outcomes ?? [];
  rec.table(`Import outcome: ${label}`, ["Row reference", "Status", "Message"], outcomes.map((o) => [String(o.reference ?? ""), String(o.status), String(o.message ?? "")]));
  return res.body;
}

const listItems = async (w: World, active = false): Promise<any[]> =>
  await w.read(`Open the items list${active ? " (active only)" : ""}`, `/items?companyId=${w.companyId}${active ? "&activeOnly=true" : ""}`);

// ---------------------------------------------------------------------------------------------
card("TST-R14-1", async (rec) => {
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    const cust = await w.customer("Acme Books");
    const inv = await draftInvoice(w, cust, 100_000);
    rec.got("Draft invoice created", said(inv));
    await attempt(rec, w, "Make inactive with an open draft invoice", "Make Acme Books inactive (open draft invoice)", "POST", `/customers/${cust}/active`, { active: false });

    const m = w.entryCount();
    await w.setup("Finalise the invoice (1,000 unpaid)", "POST", `/invoices/${inv.body.id}/finalize`, C);
    w.journalsSince(m, "Invoice finalised (unpaid)");
    await attempt(rec, w, "Make inactive with the invoice unpaid", "Make Acme Books inactive (invoice unpaid)", "POST", `/customers/${cust}/active`, { active: false });

    const m2 = w.entryCount();
    await w.setup("Receive 1,000 on the invoice", "POST", `/invoices/${inv.body.id}/payments`, { amountPaise: 100_000, paidOn: TODAY, ...C });
    w.journalsSince(m2, "Receipt of 1,000");
    await attempt(rec, w, "Make inactive after the receipt", "Make Acme Books inactive (invoice fully paid)", "POST", `/customers/${cust}/active`, { active: false });

    const ev = await w.read("Open the audit log for Acme Books", `/audit-events?entityId=${cust}`);
    rec.table("Audit log for Acme Books", ["Action"], (ev as any[]).map((e) => [String(e.action)]));
    const c = await w.read("Open the customer", `/customers?companyId=${w.companyId}`);
    rec.got("Acme Books active flag after the steps", String((c as any[]).find((x) => x.id === cust)?.active));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-R14-2", async (rec) => {
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    const cust = await w.customer("Acme Books");
    await attempt(rec, w, "Make Acme inactive (nothing open)", "Make Acme Books inactive", "POST", `/customers/${cust}/active`, { active: false });
    const inv = await w.step("Try a new invoice for inactive Acme", "POST", "/invoices",
      { businessId: w.businessId, customerId: cust, paymentAccount: "RECEIVABLES", invoiceDate: TODAY, lines: [{ description: "Books", quantity: 1, unitPricePaise: 100_000 }] });
    rec.got("New invoice for inactive customer", said(inv));
    await attempt(rec, w, "Rename inactive Acme", "Rename inactive Acme to Acme Renamed", "PATCH", `/customers/${cust}`, { name: "Acme Renamed" });
    await attempt(rec, w, "Reactivate Acme", "Reactivate Acme Books", "POST", `/customers/${cust}/active`, { active: true });
    const inv2 = await w.step("New invoice after reactivating", "POST", "/invoices",
      { businessId: w.businessId, customerId: cust, paymentAccount: "RECEIVABLES", invoiceDate: TODAY, lines: [{ description: "Books", quantity: 1, unitPricePaise: 100_000 }] });
    rec.got("New invoice after reactivating", said(inv2));

    const atlas = await w.item("Atlas", { trackStock: true });
    const mv = await w.step("Put 3 Atlas in stock (opening stock at 1.00 each)", "POST", "/inventory/movements",
      { itemId: atlas, movementType: "OPENING", quantity: 3, unitCostPaise: 100, businessId: w.businessId, occurredOn: "2025-11-01", ...C });
    rec.got("Opening stock for Atlas", said(mv));
    const service = await w.item("Delivery service", { trackStock: false });
    await attempt(rec, w, "Make Atlas (3 in stock) inactive", "Make Atlas inactive", "POST", `/items/${atlas}/active`, { active: false });
    await attempt(rec, w, "Make the service item inactive", "Make the service item inactive", "POST", `/items/${service}/active`, { active: false });
    const act = await listItems(w, true);
    rec.table("Active items list", ["Name", "Active"], act.map((i) => [i.name, String(i.active)]));
    const all = await listItems(w);
    rec.table("Full items list", ["Name", "Active"], all.map((i) => [i.name, String(i.active)]));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-R14-3", async (rec) => {
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    const host = await w.customer("Host School");
    const mk = async (name: string, endsAt?: string): Promise<string> =>
      (await w.setup(`Create project "${name}"${endsAt === undefined ? " with no end date" : ` ending ${d(endsAt)}`}`, "POST", "/projects",
        { companyId: w.companyId, customerId: host, name, ...(endsAt === undefined ? {} : { endsAt }) })).id;
    const noEnd = await mk("No end project");
    const future = await mk("Future project", "2027-01-01");
    const over = await mk("Over project", "2025-01-01");
    await attempt(rec, w, "Make the project with no end date inactive", "Make 'No end project' inactive", "POST", `/projects/${noEnd}/active`, { active: false });
    await attempt(rec, w, "Make the project ending 1 Jan 2027 inactive", "Make 'Future project' inactive", "POST", `/projects/${future}/active`, { active: false });
    await attempt(rec, w, "Make the project ended 1 Jan 2025 inactive", "Make 'Over project' inactive", "POST", `/projects/${over}/active`, { active: false });
    const act = await w.read("Open the active projects list", `/projects?companyId=${w.companyId}&activeOnly=true`);
    rec.table("Active projects list", ["Name", "Active"], (act as any[]).map((f) => [f.name, String(f.active)]));
    const all = await w.read("Open the full projects list", `/projects?companyId=${w.companyId}`);
    rec.table("Full projects list", ["Name", "Active"], (all as any[]).map((f) => [f.name, String(f.active)]));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-R14-4", async (rec) => {
  rec.how("API (/imports/inspect and /imports/commit, as the import screen uses them)");
  // World 1: Atlas imported with Active = no; then price update with Active = no; then inactive + import.
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    await importCsv(rec, w, "Atlas with Active = no", "items", [["Name", "Unit", "Active"], ["Atlas", "each", "no"]]);
    const items1 = await listItems(w);
    rec.table("Items after Atlas Active=no import", ["Name", "Active"], items1.map((i) => [i.name, String(i.active)]));
    await importCsv(rec, w, "Active Atlas, price 99, Active = no", "items", [["Name", "Selling price", "Active"], ["Atlas", "99", "no"]]);
    const items2 = await listItems(w);
    rec.table("Items after price update with Active=no", ["Name", "Selling price paise", "Active"], items2.map((i) => [i.name, String(i.sellingPricePaise), String(i.active)]));
    const atlasId = items2.find((i) => i.name === "Atlas")?.id;
    await attempt(rec, w, "Make Atlas inactive by hand", "Make Atlas inactive by hand", "POST", `/items/${atlasId}/active`, { active: false });
    await importCsv(rec, w, "Inactive Atlas row, price 99, Active = yes", "items", [["Name", "Selling price", "Active"], ["Atlas", "98", "yes"]]);
    const items3 = await listItems(w);
    rec.table("Items after import on inactive Atlas", ["Name", "Selling price paise", "Active"], items3.map((i) => [i.name, String(i.sellingPricePaise), String(i.active)]));

    // Invoice import naming an inactive customer.
    const cust = await w.customer("Acme Books");
    await attempt(rec, w, "Make Acme inactive", "Make Acme Books inactive", "POST", `/customers/${cust}/active`, { active: false });
    const before = w.entryCount();
    await importCsv(rec, w, "Invoice naming inactive Acme Books", "invoices",
      [["Number", "Invoice date", "Customer", "Description", "Quantity", "Unit price"], ["IMP-1", TODAY, "Acme Books", "Books", "1", "1000"]]);
    rec.got("Journal entries posted by the invoice import", w.entryCount() - before);

    // Customer / supplier import with Active values.
    await importCsv(rec, w, "Customer with Active = maybe", "customers", [["Name", "Active"], ["Maybe School", "maybe"]]);
    await importCsv(rec, w, "New customer with Active = no", "customers", [["Name", "Active"], ["No School", "no"]]);
    await importCsv(rec, w, "New supplier with Active = no", "suppliers", [["Name", "Active"], ["No Supplier", "no"]]);
    const cs = await w.read("Open the customers list", `/customers?companyId=${w.companyId}`);
    rec.table("Customers after imports", ["Name", "Active"], (cs as any[]).map((c) => [c.name, String(c.active)]));
    const ss = await w.read("Open the suppliers list", `/suppliers?companyId=${w.companyId}`);
    rec.table("Suppliers after imports", ["Name", "Active"], (ss as any[]).map((c) => [c.name, String(c.active)]));
  } finally {
    await w.close();
  }
  // World 2: Atlas with opening stock 40 at 300 and Active = no.
  const w2 = rec.world(TODAY);
  try {
    await w2.company("Test Co 2");
    await importCsv(rec, w2, "Atlas with Active = no, opening stock 40 at 300", "items",
      [["Name", "Unit", "Track stock", "Active", "Opening quantity", "Opening unit cost"], ["Atlas", "each", "yes", "no", "40", "300"]]);
    const it = await listItems(w2);
    rec.table("Items after import with opening stock", ["Name", "Active"], it.map((i) => [i.name, String(i.active)]));
    const st = await w2.read("Open stock balances", "/inventory/stock");
    rec.table("Stock balances", ["Item", "Quantity"], (st as any[]).map((s) => [String(s.itemName), String(s.quantity)]));
  } finally {
    await w2.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-BC-1", async (rec) => {
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    const codes = ["0-306-40615-2", "0 8044 2957 X", "978-0-306-40615-7", "0306406153", "96385074", "036000291452", "SHELF-A12"];
    const ids: string[] = [];
    for (const [i, code] of codes.entries()) {
      const res = await w.step(`Save item B${i + 1} with barcode "${code}"`, "POST", "/items", { companyId: w.companyId, name: `B${i + 1}`, unit: "each", barcode: code });
      rec.got(`Save barcode "${code}"`, said(res));
      ids.push(res.body?.id);
    }
    const list = await listItems(w);
    rec.table("Barcodes as stored", ["Item", "Typed", "Stored"], codes.map((c, i) => [`B${i + 1}`, c, String(list.find((x) => x.id === ids[i])?.barcode ?? "—")]));
    const long = "1".repeat(65);
    const before = (await listItems(w)).length;
    const r65 = await w.step("Save an item with a 65-character barcode (create)", "POST", "/items", { companyId: w.companyId, name: "Long", unit: "each", barcode: long });
    rec.got("65-character barcode on create", said(r65));
    const rStar = await w.step("Save an item with barcode 12*34 (create)", "POST", "/items", { companyId: w.companyId, name: "Star", unit: "each", barcode: "12*34" });
    rec.got("12*34 on create", said(rStar));
    const p65 = await w.step("Change B5's barcode to 65 characters (patch)", "PATCH", `/items/${ids[4]}`, { barcode: long });
    rec.got("65-character barcode on patch", said(p65));
    const pStar = await w.step("Change B5's barcode to 12*34 (patch)", "PATCH", `/items/${ids[4]}`, { barcode: "12*34" });
    rec.got("12*34 on patch", said(pStar));
    const after = await listItems(w);
    rec.got("Items before / after the refused saves", `${before} / ${after.length}`);
    rec.got("B5 barcode after the refused patches", String(after.find((x) => x.id === ids[4])?.barcode));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-BC-2", async (rec) => {
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    const atlas = await w.item("Atlas", { trackStock: true, barcode: "9780306406157", sellingPricePaise: 45_000, costPricePaise: 30_000, mrpPaise: 50_000, defaultTaxRateBasisPoints: 500 });
    await w.setup("Put 12 Atlas in stock at 300.00", "POST", "/inventory/movements", { itemId: atlas, movementType: "OPENING", quantity: 12, unitCostPaise: 30_000, businessId: w.businessId, occurredOn: "2025-11-01", ...C });
    const scan = await w.step("Scan 0 306 40615 2", "GET", `/items/by-barcode?companyId=${w.companyId}&code=${encodeURIComponent("0 306 40615 2")}`);
    rec.got("Scan answer", said(scan));
    rec.table("Scan result", ["Name", "Unit", "Barcode", "Selling paise", "Cost paise", "MRP paise", "GST basis points", "Stock", "Active"],
      ((scan.body as any[]) ?? []).map((h) => [h.name, h.unit, h.barcode, h.sellingPricePaise, h.costPricePaise, h.mrpPaise, h.defaultTaxRateBasisPoints, h.stockOnHand, h.active].map(String)));
    rec.got("Raw scan answer", JSON.stringify(scan.body));
    const other = (await w.setup("Create a second company", "POST", "/companies", { name: "Other Co", accountingBasis: "ACCRUAL" })).id;
    await w.setup("Second company's own item with the same barcode", "POST", "/items", { companyId: other, name: "Theirs", unit: "each", barcode: "9780306406157" });
    const scanOther = await w.step("Scan the same code asking about the second company", "GET", `/items/by-barcode?companyId=${other}&code=9780306406157`);
    rec.table("Scan asking about the second company", ["Name"], ((scanOther.body as any[]) ?? []).map((h) => [h.name]));
    const scanNoCo = await w.step("Scan with no company given", "GET", "/items/by-barcode?code=9780306406157");
    rec.got("Scan with no company", said(scanNoCo));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-BC-3", async (rec) => {
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    const code = "9780306406157";
    const zed = await w.item("Zed Atlas", { barcode: code });
    const old = await w.step("Save Aaa Old Atlas with the same barcode", "POST", "/items", { companyId: w.companyId, name: "Aaa Old Atlas", unit: "each", trackStock: false, barcode: code });
    rec.got("Second item with the same barcode", said(old));
    await attempt(rec, w, "Make Aaa Old Atlas inactive", "Make Aaa Old Atlas inactive", "POST", `/items/${old.body.id}/active`, { active: false });
    const scan = await w.step("Scan the code", "GET", `/items/by-barcode?companyId=${w.companyId}&code=${code}`);
    rec.table("Scan result (in the order the app gave)", ["Name", "Active"], ((scan.body as any[]) ?? []).map((h) => [h.name, String(h.active)]));
    const dup = await w.step("Duplicate check for the code (nothing excluded)", "GET", `/items/duplicates?companyId=${w.companyId}&barcode=${code}`);
    rec.table("Duplicate check, nothing excluded", ["Name"], ((dup.body as any[]) ?? []).map((h) => [h.name]));
    const dupEx = await w.step("Duplicate check while editing Zed Atlas", "GET", `/items/duplicates?companyId=${w.companyId}&barcode=${code}&excludeItemId=${zed}`);
    rec.table("Duplicate check while editing Zed Atlas", ["Name"], ((dupEx.body as any[]) ?? []).map((h) => [h.name]));
    const dupEx2 = await w.step("Duplicate check while editing Aaa Old Atlas", "GET", `/items/duplicates?companyId=${w.companyId}&barcode=${code}&excludeItemId=${old.body.id}`);
    rec.table("Duplicate check while editing Aaa Old Atlas", ["Name"], ((dupEx2.body as any[]) ?? []).map((h) => [h.name]));
  } finally {
    await w.close();
  }
});

// ---------------------------------------------------------------------------------------------
card("TST-BC-4", async (rec) => {
  rec.how("API (/imports/inspect, /imports/commit, /exports/items)");
  const w = rec.world(TODAY);
  try {
    await w.company("Test Co");
    await importCsv(rec, w, "Atlas with Barcode 0-306-40615-2", "items", [["Name", "Unit", "Barcode"], ["Atlas", "each", "0-306-40615-2"]]);
    const l1 = await listItems(w);
    rec.table("Items after the first import", ["Name", "Barcode"], l1.map((i) => [i.name, String(i.barcode)]));
    await importCsv(rec, w, "Atlas again, price 99, blank Barcode cell", "items", [["Name", "Selling price", "Barcode"], ["Atlas", "99", ""]]);
    const l2 = await listItems(w);
    rec.table("Items after the blank-barcode import", ["Name", "Selling price paise", "Barcode"], l2.map((i) => [i.name, String(i.sellingPricePaise), String(i.barcode)]));
    const exp = await w.download("Export items (CSV)", `/exports/items?companyId=${w.companyId}`);
    rec.got("Export answer", exp.ok ? `ACCEPTED (${exp.contentType})` : `Refused (${exp.status})`);
    const text = exp.bytes.toString("utf8").replace(/^﻿/, "");
    rec.file("Items export (CSV)", "items.csv", exp.bytes);
    const lines = text.split("\r\n").filter((x) => x !== "");
    rec.got("Export header row", lines[0] ?? "");
    rec.got("Export first item row", lines[1] ?? "");
  } finally {
    await w.close();
  }
});
