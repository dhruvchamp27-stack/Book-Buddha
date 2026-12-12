import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACCOUNT_TYPES, PNL_ACCOUNT_TYPES } from "./accountTypes.js";
import { choicesToSearch, coerceChoices, searchToChoices, type ReportChoices } from "./choices.js";
import { DEFAULT_FORMAT } from "./customize/format.js";
import { PRESETS } from "./periods.js";

describe("ReportChoices <-> page address", () => {
  it("round-trips every key", () => {
    const choices: ReportChoices = {
      columnsBy: "month",
      compare: "none",
      percent: "income",
      account: ["4000", "5100"],
      accountType: ["INCOME", "EXPENSE"],
      preset: "this-fy",
      fromDate: "2025-04-01",
      toDate: "2026-03-31",
      asAtDate: "2025-10-31",
      businessId: "b1",
      projectId: "p1",
      basis: "CASH",
      format: { gridlines: "full", bandedRows: true, sectionTitles: { income: "Sales" } },
    };
    const search = choicesToSearch(choices);
    expect(search.getAll("account")).toEqual(["4000", "5100"]);
    expect(search.getAll("accountType")).toEqual(["INCOME", "EXPENSE"]);
    expect(searchToChoices(search.toString())).toEqual(choices);
  });

  it("writes only what is set, with the keys the page address uses", () => {
    expect(choicesToSearch({ columnsBy: "month", preset: "this-fy" }).toString()).toBe("preset=this-fy&columnsBy=month");
    expect(choicesToSearch({}).toString()).toBe("");
  });

  it("ignores unknown or invalid values and unknown keys", () => {
    const got = searchToChoices("columnsBy=customer&compare=sideways&percent=half&preset=next-week&fromDate=1-Oct&basis=cash&x=1&businessId=&account=&format=%7Bnot-json&asAtDate=2025-10-31");
    expect(got).toEqual({ asAtDate: "2025-10-31" });
  });

  it("keeps only valid format fields", () => {
    const f = JSON.stringify({ gridlines: "wavy", bandedRows: "yes", decimals: "whole", bogus: 1, sectionTitles: { a: "B", c: 3 } });
    expect(searchToChoices(new URLSearchParams({ format: f })).format).toEqual({ decimals: "whole", sectionTitles: { a: "B" } });
    expect(Object.keys(DEFAULT_FORMAT)).toContain("gridlines");
  });

  it("every period preset id is accepted", () => {
    for (const p of PRESETS) expect(searchToChoices(`preset=${p.id}`).preset).toBe(p.id);
  });
});

describe("saved id and server choices", () => {
  it("carries the saved id first in the address, and reads it back", () => {
    expect(choicesToSearch({ columnsBy: "month", saved: "s1" }).toString()).toBe("saved=s1&columnsBy=month");
    expect(searchToChoices("saved=s1&columnsBy=month")).toEqual({ saved: "s1", columnsBy: "month" });
  });

  it("coerceChoices drops anything of the wrong kind and the saved key", () => {
    expect(coerceChoices({ columnsBy: "month", compare: 5, account: ["4000", 7], saved: "x", bogus: 1, format: { gridlines: "full", nope: 1 } })).toEqual({ columnsBy: "month", account: ["4000"], format: { gridlines: "full" } });
    expect(coerceChoices("text")).toEqual({});
    expect(coerceChoices(null)).toEqual({});
  });
});

describe("account types", () => {
  it("match ACCOUNT_TYPES on the server", () => {
    const source = readFileSync(new URL("../../../../../src/database/chart-accounts-schema.ts", import.meta.url), "utf8");
    const match = /export const ACCOUNT_TYPES = \[([^\]]+)\] as const/.exec(source);
    const server = (match?.[1] ?? "").split(",").map((t) => t.trim().replace(/"/g, "")).filter((t) => t !== "");
    expect([...ACCOUNT_TYPES]).toEqual(server);
  });

  it("the Profit and Loss filter offers only types the Profit and Loss has", () => {
    expect(PNL_ACCOUNT_TYPES.map((t) => t.value)).toEqual(["INCOME", "EXPENSE"]);
  });
});

describe("hasControls (an empty control bar is hidden)", () => {
  it("current-stock reports have nothing to pick; dated or filtered reports do", async () => {
    const { hasControls } = await import("./ControlBar.js");
    const { findReport } = await import("../catalogue.js");
    expect(hasControls(findReport("inventory-valuation")!)).toBe(false);
    expect(hasControls(findReport("low-stock")!)).toBe(false);
    expect(hasControls(findReport("inventory-valuation-detail")!)).toBe(true);
    expect(hasControls(findReport("profit-and-loss")!)).toBe(true);
  });
});

describe("a saved list report keeps its customer, supplier or item", () => {
  it("round-trips through the page address and back into the controls", async () => {
    const { initialControlState, stateToChoices } = await import("./viewerState.js");
    const { findReport } = await import("../catalogue.js");
    const back = searchToChoices(choicesToSearch({ customerId: "c1", supplierId: "s1", itemId: "i1" }));
    expect(back).toMatchObject({ customerId: "c1", supplierId: "s1", itemId: "i1" });
    expect(coerceChoices({ customerId: "c1", itemId: 5 })).toMatchObject({ customerId: "c1" });
    const sales = findReport("sales-by-item")!;
    const state = initialControlState(sales, { customerId: "c1", itemId: "i1", supplierId: "s1" }, "2025-10-31", null);
    expect(state.customerId).toBe("c1");
    expect(state.itemId).toBe("i1");
    expect(state.supplierId).toBeNull(); // this report takes no supplier
    expect(stateToChoices(sales, state, "2025-10-31")).toMatchObject({ customerId: "c1", itemId: "i1" });
  });
});
