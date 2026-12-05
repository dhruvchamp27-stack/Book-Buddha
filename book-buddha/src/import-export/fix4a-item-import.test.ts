import { describe, expect, it } from "vitest";
import { AccountingRepository } from "../database/repository.js";
import { parseTabular } from "./codec.js";
import { runImport, suggestColumnMap, type ImportResult } from "./import-engine.js";
import { todayAt } from "../database/test-clock.js";

/** FIX-4a (owner ruling S21-1 #14): an imported item is ALWAYS Active; the user makes it inactive by hand. */

function world(): { repository: AccountingRepository; companyId: string; businessId: string } {
  const repository = new AccountingRepository(":memory:", todayAt("2026-03-31"));
  const companyId = repository.createCompany({ name: "Co" });
  const businessId = repository.createBusiness({ companyId, name: "Books" });
  return { repository, companyId, businessId };
}

const csv = (rows: readonly (readonly string[])[]): string => `${rows.map((r) => r.join(",")).join("\r\n")}\r\n`;

function run(w: ReturnType<typeof world>, text: string): ImportResult {
  const parsed = parseTabular({ fileName: "items.csv", bytes: new TextEncoder().encode(text) });
  return runImport({
    repository: w.repository, kind: "items", parsed, columnMap: suggestColumnMap("items", parsed.headers),
    companyId: w.companyId, businessId: w.businessId, dateFormat: "YYYY-MM-DD", mode: "COMMIT",
  });
}

const NOTE = "Imported as Active. Make it inactive by hand if needed.";

describe("FIX-4a: item import never makes an item inactive", () => {
  it("creates an item marked inactive as Active, with the note", () => {
    const w = world();
    const r = run(w, csv([["Name", "Unit", "Active"], ["Atlas", "each", "no"]]));
    expect(r.outcomes.map((o) => o.status)).toEqual(["CREATED"]);
    expect(r.outcomes[0]?.message).toBe(NOTE);
    expect(w.repository.listItems(w.companyId)[0]?.active).toBe(true);
  });

  it("creates an inactive-marked item with opening stock as Active, keeping its stock", () => {
    const w = world();
    const r = run(w, csv([
      ["Name", "Unit", "Track stock", "Active", "Opening quantity", "Opening unit cost"],
      ["Atlas", "each", "yes", "no", "40", "300"],
    ]));
    expect(r.outcomes.map((o) => o.status)).toEqual(["CREATED"]);
    expect(w.repository.listItems(w.companyId)[0]?.active).toBe(true);
    expect(w.repository.getStockBalances()).toMatchObject([{ itemName: "Atlas", quantity: 40 }]);
  });

  it("gives no note when the file does not ask for inactive", () => {
    const w = world();
    const r = run(w, csv([["Name", "Unit", "Active"], ["Atlas", "each", "yes"]]));
    expect(r.outcomes[0]?.message ?? "").not.toMatch(/inactive/);
  });

  it("still rejects a change to an existing INACTIVE item, and does not reactivate it", () => {
    const w = world();
    run(w, csv([["Name", "Unit"], ["Atlas", "each"]]));
    const id = w.repository.listItems(w.companyId)[0]?.id as string;
    w.repository.setItemActive(id, false);
    const r = run(w, csv([["Name", "Selling price", "Active"], ["Atlas", "99", "yes"]]));
    expect(r.outcomes.map((o) => o.status)).toEqual(["FAILED"]);
    expect(r.outcomes[0]?.message).toMatch(/Reactivate it first/);
    expect(w.repository.listItems(w.companyId)[0]?.active).toBe(false);
  });

  it("does not deactivate an existing active item whose row says inactive", () => {
    const w = world();
    run(w, csv([["Name", "Unit"], ["Atlas", "each"]]));
    const r = run(w, csv([["Name", "Selling price", "Active"], ["Atlas", "99", "no"]]));
    expect(r.outcomes.map((o) => o.status)).toEqual(["UPDATED"]);
    expect(w.repository.listItems(w.companyId)[0]?.active).toBe(true);
  });
});
