import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { parseTabular } from "../import-export/codec.js";
import { buildExport } from "../import-export/exports.js";
import { runImport, suggestColumnMap } from "../import-export/import-engine.js";
import { normaliseBarcode } from "./barcode.js";
import { RepositoryValidationError } from "./errors.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/** S23-2: barcode on items, scan lookup, warn-and-allow duplicates, import/export column. */

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  return { repository, companyId, businessId };
}

describe("normaliseBarcode", () => {
  it("converts a valid ISBN-10 to ISBN-13", () => {
    expect(normaliseBarcode("0-306-40615-2")).toBe("9780306406157");
    expect(normaliseBarcode("0 8044 2957 X")).toBe("9780804429573");
    expect(normaliseBarcode("0 8044 2957 x")).toBe("9780804429573");
  });
  it("keeps an ISBN-13 and strips hyphens", () => {
    expect(normaliseBarcode("978-0-306-40615-7")).toBe("9780306406157");
  });
  it("returns null for blank input", () => {
    expect(normaliseBarcode("  ")).toBeNull();
    expect(normaliseBarcode("")).toBeNull();
  });
  it("keeps a 10-character code with a bad check digit as typed", () => {
    expect(normaliseBarcode("0306406153")).toBe("0306406153");
  });
  it("keeps other codes (EAN-8, UPC-A, in-house) as they are", () => {
    expect(normaliseBarcode("96385074")).toBe("96385074");
    expect(normaliseBarcode("036000291452")).toBe("036000291452");
    expect(normaliseBarcode("SHELF-A12")).toBe("SHELFA12");
  });
  it("refuses a code over 64 characters or with odd characters", () => {
    expect(() => normaliseBarcode("1".repeat(65))).toThrow(RepositoryValidationError);
    expect(() => normaliseBarcode("12*34")).toThrow(RepositoryValidationError);
  });
});

describe("items with barcodes", () => {
  it("stores the normalised barcode on create and reads it back as null when absent", () => {
    const w = world();
    const a = w.repository.createItem({ companyId: w.companyId, name: "Atlas", unit: "each", barcode: "0-306-40615-2" });
    const b = w.repository.createItem({ companyId: w.companyId, name: "Plain", unit: "each" });
    expect(w.repository.getItem(a).barcode).toBe("9780306406157");
    expect(w.repository.getItem(b).barcode).toBeNull();
  });

  it("patch changes then clears the barcode; a refused barcode changes nothing", () => {
    const w = world();
    const id = w.repository.createItem({ companyId: w.companyId, name: "Atlas", unit: "each", barcode: "111" });
    w.repository.updateItem(id, { barcode: "978-0-306-40615-7" });
    expect(w.repository.getItem(id).barcode).toBe("9780306406157");
    expect(() => w.repository.updateItem(id, { barcode: "bad*code" })).toThrow(RepositoryValidationError);
    expect(w.repository.getItem(id).barcode).toBe("9780306406157");
    w.repository.updateItem(id, { barcode: null });
    expect(w.repository.getItem(id).barcode).toBeNull();
  });

  it("scanning an ISBN-10 finds the ISBN-13 item, with price and stock on hand", () => {
    const w = world();
    const id = w.repository.createItem({
      companyId: w.companyId, name: "Atlas", unit: "each", trackStock: true, barcode: "9780306406157",
      sellingPricePaise: 45_000, costPricePaise: 30_000, mrpPaise: 50_000, defaultTaxRateBasisPoints: 500,
    });
    w.repository.addStockMovement({ itemId: id, movementType: "OPENING", quantity: 12, unitCostPaise: 30_000, businessId: w.businessId });
    const hits = w.repository.findItemsByBarcode(w.companyId, "0 306 40615 2");
    expect(hits).toEqual([{
      id, name: "Atlas", unit: "each", barcode: "9780306406157", sellingPricePaise: 45_000, costPricePaise: 30_000,
      mrpPaise: 50_000, defaultTaxRateBasisPoints: 500, stockOnHand: 12, active: true,
    }]);
  });

  it("returns null stock for a non-tracked item and nothing for blank or unusable scans", () => {
    const w = world();
    w.repository.createItem({ companyId: w.companyId, name: "Service", unit: "each", barcode: "ABC123" });
    expect(w.repository.findItemsByBarcode(w.companyId, "abc123")).toEqual([]);
    expect(w.repository.findItemsByBarcode(w.companyId, "ABC123")[0]?.stockOnHand).toBeNull();
    expect(w.repository.findItemsByBarcode(w.companyId, "   ")).toEqual([]);
    expect(w.repository.findItemsByBarcode(w.companyId, "no*pe")).toEqual([]);
  });

  it("allows two items to share a code; a scan returns both, active first, inactive flagged", () => {
    const w = world();
    const zed = w.repository.createItem({ companyId: w.companyId, name: "Zed Atlas", unit: "each", barcode: "9780306406157" });
    const old = w.repository.createItem({ companyId: w.companyId, name: "Aaa Old Atlas", unit: "each", barcode: "9780306406157" });
    w.repository.setItemActive(old, false);
    const hits = w.repository.findItemsByBarcode(w.companyId, "9780306406157");
    expect(hits.map((h) => [h.id, h.active])).toEqual([[zed, true], [old, false]]);
  });

  it("does not match another company's item", () => {
    const w = world();
    const other = w.repository.createCompany({ name: "Other" });
    w.repository.createItem({ companyId: other, name: "Theirs", unit: "each", barcode: "555" });
    expect(w.repository.findItemsByBarcode(w.companyId, "555")).toEqual([]);
  });

  it("findDuplicateItems returns the others with the same code and excludes the item itself", () => {
    const w = world();
    const a = w.repository.createItem({ companyId: w.companyId, name: "A", unit: "each", barcode: "0-306-40615-2" });
    const b = w.repository.createItem({ companyId: w.companyId, name: "B", unit: "each", barcode: "9780306406157" });
    expect(w.repository.findDuplicateItems(w.companyId, { barcode: "9780306406157" }).map((i) => i.id).sort()).toEqual([a, b].sort());
    expect(w.repository.findDuplicateItems(w.companyId, { barcode: "9780306406157", excludeItemId: a }).map((i) => i.id)).toEqual([b]);
    expect(w.repository.findDuplicateItems(w.companyId, { barcode: " " })).toEqual([]);
  });
});

describe("item barcode routes", () => {
  it("POST and PATCH carry barcode; both GET routes answer", async () => {
    const w = world();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    const created = await app.inject({ method: "POST", url: "/items", payload: { companyId: w.companyId, name: "Atlas", unit: "each", barcode: "0-306-40615-2" } });
    expect(created.statusCode).toBe(201);
    const id = (created.json() as { id: string }).id;
    expect(w.repository.getItem(id).barcode).toBe("9780306406157");

    const scan = await app.inject({ method: "GET", url: `/items/by-barcode?companyId=${w.companyId}&code=0306406152` });
    expect(scan.statusCode).toBe(200);
    expect((scan.json() as Array<{ id: string }>).map((r) => r.id)).toEqual([id]);

    const dup = await app.inject({ method: "GET", url: `/items/duplicates?companyId=${w.companyId}&barcode=9780306406157` });
    expect((dup.json() as Array<{ id: string }>).map((r) => r.id)).toEqual([id]);
    const dupSelf = await app.inject({ method: "GET", url: `/items/duplicates?companyId=${w.companyId}&barcode=9780306406157&excludeItemId=${id}` });
    expect(dupSelf.json()).toEqual([]);

    const patched = await app.inject({ method: "PATCH", url: `/items/${id}`, payload: { barcode: null } });
    expect(patched.statusCode).toBe(200);
    expect(w.repository.getItem(id).barcode).toBeNull();
    const bad = await app.inject({ method: "PATCH", url: `/items/${id}`, payload: { barcode: "no*pe" } });
    expect(bad.statusCode).toBe(400);
    const noCompany = await app.inject({ method: "GET", url: "/items/by-barcode?code=1" });
    expect(noCompany.statusCode).toBe(400);
  });
});

describe("item barcode import and export", () => {
  const csv = (rows: readonly (readonly string[])[]): string => `${rows.map((r) => r.join(",")).join("\r\n")}\r\n`;
  function run(w: ReturnType<typeof world>, text: string) {
    const parsed = parseTabular({ fileName: "items.csv", bytes: new TextEncoder().encode(text) });
    return runImport({
      repository: w.repository, kind: "items", parsed, columnMap: suggestColumnMap("items", parsed.headers),
      companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD", mode: "COMMIT",
    });
  }

  it("imports a Barcode column (normalised), and a blank cell later does not clear it", () => {
    const w = world();
    const r = run(w, csv([["Name", "Unit", "Barcode"], ["Atlas", "each", "0-306-40615-2"]]));
    expect(r.outcomes.map((o) => o.status)).toEqual(["CREATED"]);
    expect(w.repository.listItems(w.companyId)[0]?.barcode).toBe("9780306406157");
    const again = run(w, csv([["Name", "Unit", "Barcode", "Selling price"], ["Atlas", "each", "", "100"]]));
    expect(again.outcomes.map((o) => o.status)).toEqual(["UPDATED"]);
    expect(w.repository.listItems(w.companyId)[0]?.barcode).toBe("9780306406157");
  });

  it("a Barcode cell on an existing item updates it", () => {
    const w = world();
    w.repository.createItem({ companyId: w.companyId, name: "Atlas", unit: "each" });
    const r = run(w, csv([["Name", "Barcode"], ["Atlas", "ABC-1"]]));
    expect(r.outcomes.map((o) => o.status)).toEqual(["UPDATED"]);
    expect(w.repository.listItems(w.companyId)[0]?.barcode).toBe("ABC1");
  });

  it("exports a Barcode column", () => {
    const w = world();
    w.repository.createItem({ companyId: w.companyId, name: "Atlas", unit: "each", barcode: "9780306406157" });
    const table = buildExport(w.repository, "items", { companyId: w.companyId });
    const col = table.columns.indexOf("Barcode");
    expect(col).toBeGreaterThanOrEqual(0);
    expect(table.rows[0]?.[col]).toBe("9780306406157");
  });
});
