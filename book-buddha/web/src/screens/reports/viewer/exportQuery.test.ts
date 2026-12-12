import { describe, expect, it } from "vitest";
import { REPORTS } from "../catalogue.js";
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
