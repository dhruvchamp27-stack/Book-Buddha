import { describe, expect, it } from "vitest";
import { REPORTS } from "../catalogue.js";
import type { ColumnsOptions } from "./choices.js";
import { columnsDataset, isColumnsView } from "./columnsQuery.js";
import { buildReportExportQuery } from "./ExportMenu.js";
import type { ReportParams } from "./types.js";

/**
 * The filters each export dataset accepts, copied from REPORT_PARAMS in src/import-export/exports.ts. The server
 * refuses (400) a filter its dataset does not take, so a report must never send one. If a dataset changes there,
 * this table and the catalogue flags change together.
 */
const SERVER_ACCEPTS: Record<string, readonly string[]> = {
  "trial-balance": ["businessId", "projectId", "asAtDate"],
  "profit-and-loss": ["businessId", "projectId", "fromDate", "toDate", "basis"],
  "balance-sheet": ["businessId", "asAtDate"],
  "customer-statement": ["customerId", "businessId", "projectId"],
  "customer-balance-detail": ["businessId", "customerId", "projectId", "asAtDate"],
  "collections": ["businessId", "customerId", "projectId", "asAtDate"],
  "stock-ageing": ["asAtDate"],
  "inventory-valuation-detail": ["asAtDate"],
  "item-profitability": ["businessId", "projectId", "itemId", "fromDate", "toDate"],
  "supplier-balance-detail": ["businessId", "supplierId", "asAtDate"],
  "cash-flow": ["businessId", "projectId", "fromDate", "toDate"],
  "general-ledger": ["businessId", "projectId", "fromDate", "toDate"],
  "transaction-detail": ["businessId", "projectId", "customerId", "account", "fromDate", "toDate"],
  "supplier-statement": ["supplierId"],
  "receivables": ["businessId", "customerId", "projectId", "asAtDate"],
  "receivables-ageing": ["businessId", "customerId", "asAtDate"],
  "payables": ["businessId", "supplierId", "asAtDate"],
  "payables-ageing": ["businessId", "supplierId", "asAtDate"],
  "sales-by-customer": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
  "sales-by-project": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
  "sales-by-item": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
  "credit-notes-report": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
  "sales-returns": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
  "transactions": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
  "subscription-reconciliation": ["businessId", "customerId", "itemId", "asAtDate", "status"],
  "inventory-valuation": [],
  "low-stock": [],
  "stock-movements-report": ["itemId", "projectId", "customerId", "fromDate", "toDate"],
};

const everything: ReportParams = {
  fromDate: "2025-10-01",
  toDate: "2025-10-31",
  asAtDate: "2025-10-31",
  businessId: "b1",
  projectId: "p1",
  customerId: "c1",
  supplierId: "s1",
  itemId: "i1",
  basis: "CASH",
  nonZeroOnly: false,
};

describe("buildReportExportQuery", () => {
  it("never sends a filter the report's dataset refuses (every report in the catalogue)", () => {
    for (const def of REPORTS) {
      if (def.exportDataset === null) continue;
      const accepted = SERVER_ACCEPTS[def.exportDataset];
      expect(accepted, `${def.key}: dataset ${def.exportDataset} is unknown to the server table`).toBeDefined();
      for (const key of Object.keys(buildReportExportQuery(def, everything, null))) {
        expect(accepted, `${def.key} sends ${key} to ${def.exportDataset}`).toContain(key);
      }
    }
  });

  it("passes the picked customer, supplier and item where the report has that filter", () => {
    const def = (key: string) => REPORTS.find((r) => r.key === key)!;
    expect(buildReportExportQuery(def("sales-by-customer"), everything, "co1")["customerId"]).toBe("c1");
    expect(buildReportExportQuery(def("sales-by-item"), everything, null)["itemId"]).toBe("i1");
    expect(buildReportExportQuery(def("payables"), everything, null)["supplierId"]).toBe("s1");
    expect(buildReportExportQuery(def("sales-by-customer"), everything, null)["itemId"]).toBeUndefined();
    expect(buildReportExportQuery(def("sales-by-customer"), { ...everything, customerId: null }, null)["customerId"]).toBeUndefined();
  });
});

describe("buildReportExportQuery: the columns view", () => {
  const def = (key: string) => REPORTS.find((r) => r.key === key)!;
  const plainColumns: ColumnsOptions = { columnsBy: "total", compare: "none", percent: "none", account: [], accountType: [] };
  /** The keys the *-columns datasets accept (REPORT_PARAMS in src/import-export/exports.ts) plus companyId. */
  const ACCEPTS: Record<string, readonly string[]> = {
    "profit-and-loss": ["companyId", "businessId", "projectId", "account", "accountType", "fromDate", "toDate", "basis", "columnsBy", "compare", "percent"],
    "balance-sheet": ["companyId", "businessId", "asAtDate", "columnsBy", "compare"],
    "trial-balance": ["companyId", "businessId", "projectId", "asAtDate", "columnsBy", "compare"],
  };

  it("keeps the plain query when every option is plain", () => {
    expect(buildReportExportQuery(def("profit-and-loss"), { ...everything, columns: { ...plainColumns } }, null)).toEqual(buildReportExportQuery(def("profit-and-loss"), everything, null));
    expect(isColumnsView(def("profit-and-loss"), { ...plainColumns })).toBe(false);
    expect(isColumnsView(def("cash-flow"), { ...plainColumns, columnsBy: "month" })).toBe(false);
  });

  it("carries columnsBy, compare, percent, account, accountType, dates, business, project and basis", () => {
    const params = { ...everything, columns: { columnsBy: "total", compare: "previous-year", percent: "income", account: ["4000", "5100"], accountType: ["INCOME"] } } as ReportParams;
    const q = buildReportExportQuery(def("profit-and-loss"), params, "co1");
    expect(q).toEqual({
      companyId: "co1", businessId: "b1", projectId: "p1", fromDate: "2025-10-01", toDate: "2025-10-31", basis: "CASH",
      compare: "previous-year", percent: "income", account: "4000,5100", accountType: "INCOME",
    });
    expect(columnsDataset(def("profit-and-loss"))).toBe("profit-and-loss-columns");
    for (const key of Object.keys(q)) expect(ACCEPTS["profit-and-loss"]).toContain(key);
  });

  it("business columns leave the business filter out, project columns the project filter", () => {
    const by = (columnsBy: "business" | "project"): Record<string, string | undefined> =>
      buildReportExportQuery(def("profit-and-loss"), { ...everything, columns: { ...plainColumns, columnsBy } }, null);
    expect(by("business")["businessId"]).toBeUndefined();
    expect(by("business")["projectId"]).toBe("p1");
    expect(by("project")["projectId"]).toBeUndefined();
    expect(by("project")["columnsBy"]).toBe("project");
  });

  it("the Balance Sheet and Trial Balance send only the keys their columns datasets take", () => {
    for (const key of ["balance-sheet", "trial-balance"]) {
      const q = buildReportExportQuery(def(key), { ...everything, columns: { columnsBy: "month", compare: "none", percent: "income", account: ["4000"], accountType: ["INCOME"] } }, "co1");
      expect(columnsDataset(def(key))).toBe(`${key}-columns`);
      expect(q["columnsBy"]).toBe("month");
      expect(q["asAtDate"]).toBe("2025-10-31");
      expect(q["percent"] ?? q["account"] ?? q["accountType"] ?? q["basis"] ?? q["fromDate"]).toBeUndefined();
      for (const k of Object.keys(q)) expect(ACCEPTS[key], `${key} sends ${k}`).toContain(k);
    }
    expect(buildReportExportQuery(def("balance-sheet"), { ...everything, columns: { ...plainColumns, columnsBy: "month" } }, null)["projectId"]).toBeUndefined();
  });
});
