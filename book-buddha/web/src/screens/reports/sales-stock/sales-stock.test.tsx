// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findReport } from "../catalogue.js";
import { getReportRenderer } from "../viewer/registry.js";
import type { ReportParams } from "../viewer/types.js";
import "./register.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const params: ReportParams = { fromDate: "2025-10-01", toDate: "2025-10-31", asAtDate: "2025-10-31", businessId: "b1", projectId: null, customerId: null, supplierId: null, itemId: null, basis: "ACCRUAL", nonZeroOnly: false };
const signal = { mode: "expand" as const, n: 0 };

let urls: string[] = [];

/** `totals` is what GET /reports/<key>/totals answers; without it that route answers 404 (the row then simply is not shown). */
function show(key: string, body: unknown, status = 200, totals?: unknown, withParams: ReportParams = params): void {
  urls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    if (new URL(url, "http://x").pathname.endsWith("/totals")) return totals === undefined ? json({ message: "none" }, 404) : json(totals);
    return json(body, status);
  }));
  const def = findReport(key);
  const Renderer = getReportRenderer(key);
  if (def === undefined || Renderer === undefined) throw new Error(`no renderer for ${key}`);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Renderer def={def} params={withParams} expandSignal={signal} accountNames={undefined} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Sales and stock reports", () => {
  it("every catalogue key in Sales, Stock and Projects (bar the hidden tax report) has a renderer", () => {
    const keys = ["sales-by-customer", "sales-by-item", "sales-by-business", "credit-notes", "sales-returns", "upcoming-recurring-invoices", "inventory-valuation", "inventory-valuation-detail", "stock-ageing", "low-stock", "stock-movements", "item-profitability", "sales-by-project", "project-sales", "transactions"];
    for (const k of keys) expect(getReportRenderer(k), k).toBeDefined();
  });

  it("sales by customer shows the server's rows and totals row, with a link to the customer", async () => {
    show("sales-by-customer", {
      rows: [{ customerId: "c1", customerName: "Asha Traders", invoicedPaise: 1000000, creditNotesPaise: 100000, netSalesPaise: 900000, invoiceCount: 2, creditNoteCount: 1 }],
      totals: { invoicedPaise: 1000000, creditNotesPaise: 100000, netSalesPaise: 900000, invoiceCount: 2, creditNoteCount: 1 },
    });
    const link = await screen.findByRole("link", { name: "Asha Traders" });
    expect(link.getAttribute("href")).toBe("/customers/c1/statement");
    expect(link.closest("tr")?.textContent).toContain("10,000.00");
    expect(link.closest("tr")?.textContent).toContain("9,000.00");
    const total = screen.getByRole("row", { name: /^Total/ });
    expect(total.textContent).toContain("9,000.00");
    const q = new URL(urls[0] ?? "", "http://x").searchParams;
    expect(q.get("businessId")).toBe("b1");
    expect(q.get("fromDate")).toBe("2025-10-01");
  });

  it("inventory valuation shows the server's rows and its /totals row (quantity and value)", async () => {
    show("inventory-valuation", [{ itemId: "i1", itemName: "Notebook A5", unit: "pcs", quantity: 120, valuePaise: 600000 }], 200, { totalQuantity: 120, totalValuePaise: 600000, count: 1 });
    const link = await screen.findByRole("link", { name: "Notebook A5" });
    expect(link.getAttribute("href")).toBe("/items/i1");
    expect(link.closest("tr")?.textContent).toContain("120");
    expect(link.closest("tr")?.textContent).toContain("6,000.00");
    const total = await screen.findByRole("row", { name: /^Total/ });
    expect(total.textContent).toContain("120");
    expect(total.textContent).toContain("6,000.00");
    expect(urls).toContain("/api/reports/inventory-valuation");
    expect(urls).toContain("/api/reports/inventory-valuation/totals");
  });

  it("a report without a totals route (low stock) never asks for one", async () => {
    show("low-stock", [{ itemId: "i1", itemName: "Notebook A5", unit: "pcs", quantity: 2, reorderThreshold: 5 }]);
    await screen.findByRole("link", { name: "Notebook A5" });
    expect(urls.some((u) => u.includes("/totals"))).toBe(false);
  });

  it("sales by item, project sales and stock movements show their /totals rows", async () => {
    show(
      "sales-by-item",
      [{ itemId: "i1", itemName: "Notebook A5", unit: "pcs", quantity: 10, salesPaise: 100000, returnedQuantity: 1, returnsPaise: 10000, netQuantity: 9, netSalesPaise: 90000 }],
      200,
      { totalQuantity: 10, totalSalesPaise: 100000, totalReturnedQuantity: 1, totalReturnsPaise: 10000, totalNetQuantity: 9, totalNetSalesPaise: 90000, count: 1 },
    );
    expect((await screen.findByRole("row", { name: /^Total/ })).textContent).toContain("900.00");
    cleanup();
    show(
      "project-sales",
      [{ projectId: "p1", projectName: "Book Fair", invoiceCount: 2, creditNoteCount: 1, invoicedPaise: 500000, creditNotesPaise: 50000, netSalesPaise: 450000 }],
      200,
      { totalInvoiceCount: 2, totalInvoicedPaise: 500000, totalCreditNotesPaise: 50000, totalNetSalesPaise: 450000, totalCreditNoteCount: 1, count: 1 },
    );
    expect((await screen.findByRole("row", { name: /^Total/ })).textContent).toContain("4,500.00");
    cleanup();
    show(
      "stock-movements",
      [{ movementId: "m1", itemId: "i1", itemName: "Notebook A5", unit: "pcs", date: "2025-10-05", occurredAt: "x", movementType: "SALE", sourceId: "s1", projectId: null, quantityIn: 0, quantityOut: 10, unitCostPaise: 5000, valuePaise: -50000, quantityOnHand: 110 }],
      200,
      { totalQuantityIn: 0, totalQuantityOut: 10, netValuePaise: -50000, count: 1 },
    );
    // The server's sign is kept: stock going out is a negative value.
    expect((await screen.findByRole("row", { name: /^Total/ })).textContent).toContain("(500.00)");
  });

  it("Refresh (invalidating the reports) fetches the totals again with the rows", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    urls = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      urls.push(url);
      return new URL(url, "http://x").pathname.endsWith("/totals") ? json({ totalQuantity: 1, totalValuePaise: 100, count: 1 }) : json([{ itemId: "i1", itemName: "Notebook A5", unit: "pcs", quantity: 1, valuePaise: 100 }]);
    }));
    const def = findReport("inventory-valuation")!;
    const Renderer = getReportRenderer("inventory-valuation")!;
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <Renderer def={def} params={params} expandSignal={signal} accountNames={undefined} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    await screen.findByRole("row", { name: /^Total/ });
    const before = urls.filter((u) => u.endsWith("/totals")).length;
    await client.invalidateQueries({ queryKey: ["reports"] });
    await waitFor(() => expect(urls.filter((u) => u.endsWith("/totals")).length).toBe(before + 1));
  });

  it("stock ageing makes a column of each server band and shows the server totals", async () => {
    const b = (label: string, quantity: number, valuePaise: number) => ({ label, quantity, valuePaise });
    show("stock-ageing", {
      asAtDate: "2025-10-31",
      rows: [{ itemId: "i1", itemName: "Notebook A5", unit: "pcs", buckets: [b("0-30 days", 50, 250000), b("31-60 days", 0, 0), b("61-90 days", 0, 0), b("Over 90 days", 70, 350000)], quantity: 120, valuePaise: 600000 }],
      totals: { buckets: [b("0-30 days", 50, 250000), b("31-60 days", 0, 0), b("61-90 days", 0, 0), b("Over 90 days", 70, 350000)], quantity: 120, valuePaise: 600000 },
    });
    expect(await screen.findByRole("columnheader", { name: "Over 90 days" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "31-60 days" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Total value" })).toBeTruthy();
    const row = screen.getByRole("link", { name: "Notebook A5" }).closest("tr");
    expect(row?.textContent).toContain("2,500.00");
    expect(row?.textContent).toContain("3,500.00");
    expect(screen.getByRole("row", { name: /^Total/ }).textContent).toContain("6,000.00");
    const q = new URL(urls[0] ?? "", "http://x").searchParams;
    expect(q.get("asAtDate")).toBe("2025-10-31");
    expect([...q.keys()]).toEqual(["asAtDate"]);
  });

  it("item profitability shows the server's margin (basis points / 100) and a dash when it is null", async () => {
    show("item-profitability", {
      rows: [
        { itemId: "i1", itemName: "Notebook A5", unit: "pcs", netQuantity: 30, netSalesPaise: 400000, cogsPaise: 300000, grossMarginPaise: 100000, marginBasisPoints: 2500 },
        { itemId: "i2", itemName: "Free Sample", unit: "pcs", netQuantity: 5, netSalesPaise: 0, cogsPaise: 2000, grossMarginPaise: -2000, marginBasisPoints: null },
      ],
      totals: { netSalesPaise: 400000, cogsPaise: 302000, grossMarginPaise: 98000, marginBasisPoints: 2450 },
      notes: ["Revenue is quantity x unit price per line."],
    });
    const row = (await screen.findByRole("link", { name: "Notebook A5" })).closest("tr");
    expect(row?.textContent).toContain("4,000.00");
    expect(row?.textContent).toContain("3,000.00");
    expect(row?.textContent).toContain("25.00%");
    expect((await screen.findByRole("link", { name: "Free Sample" })).closest("tr")?.textContent).toMatch(/—$/);
    expect(screen.getByRole("row", { name: /^Total/ }).textContent).toContain("980.00");
    expect(screen.getByRole("row", { name: /^Total/ }).textContent).toContain("24.50%");
    expect(screen.getByText("Revenue is quantity x unit price per line.")).toBeTruthy();
  });

  it("stock movements sends no business filter (the server refuses one) and keeps the server's signs", async () => {
    show("stock-movements", [{ movementId: "m1", itemId: "i1", itemName: "Notebook A5", unit: "pcs", date: "2025-10-05", occurredAt: "x", movementType: "SALE", sourceId: "s1", projectId: null, quantityIn: 0, quantityOut: 10, unitCostPaise: 5000, valuePaise: -50000, quantityOnHand: 110 }]);
    const row = (await screen.findByText("Sale")).closest("tr");
    expect(row?.textContent).toContain("(500.00)");
    expect(row?.textContent).toContain("05/10/2025");
    expect(new URL(urls[0] ?? "", "http://x").searchParams.has("businessId")).toBe(false);
  });

  it("sales by customer sends the customer picked in the control bar, and no item", async () => {
    show("sales-by-customer", { rows: [], totals: {} }, 200, undefined, { ...params, customerId: "c9", itemId: "i9", supplierId: "s9" });
    await waitFor(() => expect(urls.length).toBeGreaterThan(0));
    const q = new URL(urls[0] ?? "", "http://x").searchParams;
    expect(q.get("customerId")).toBe("c9");
    expect(q.has("itemId")).toBe(false);
    expect(q.has("supplierId")).toBe(false);
  });

  it("every report sends only the filters its route takes", async () => {
    const all = { ...params, projectId: "p1", customerId: "c1", supplierId: "s1", itemId: "i1" };
    // key -> the filters the server's strict query accepts (server.ts: salesReportQuery, creditNoteReportQuery, stockMovementQuery, itemProfitabilityQuery)
    const accepts: Record<string, string[]> = {
      "sales-by-customer": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
      "sales-by-business": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
      "sales-by-project": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
      "project-sales": ["businessId", "projectId", "customerId", "fromDate", "toDate"],
      "sales-by-item": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
      "credit-notes": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
      "sales-returns": ["businessId", "projectId", "customerId", "itemId", "fromDate", "toDate"],
      "stock-movements": ["itemId", "projectId", "customerId", "fromDate", "toDate"],
      "item-profitability": ["businessId", "projectId", "itemId", "fromDate", "toDate"],
      "inventory-valuation": [],
      "low-stock": [],
    };
    for (const [key, allowed] of Object.entries(accepts)) {
      show(key, [], 200, undefined, all);
      await waitFor(() => expect(urls.length).toBeGreaterThan(0));
      for (const u of urls) {
        for (const k of new URL(u, "http://x").searchParams.keys()) expect(allowed, `${key} sent ${k}`).toContain(k);
      }
      cleanup();
    }
  });

  it("an empty or unknown response shows the empty state", async () => {
    show("sales-by-customer", { rows: [], totals: { invoicedPaise: 0, creditNotesPaise: 0, netSalesPaise: 0, invoiceCount: 0, creditNoteCount: 0 } });
    expect(await screen.findByText("Nothing in this period")).toBeTruthy();
    cleanup();
    show("stock-ageing", { surprise: true });
    expect(await screen.findByText("Nothing in this period")).toBeTruthy();
    cleanup();
    // Current stock has no period: its empty state says so in its own words.
    show("low-stock", "nonsense");
    expect(await screen.findByText("No items are running low.")).toBeTruthy();
  });

  it("a server error shows a plain message with Retry", async () => {
    show("credit-notes", { message: "Something broke." }, 500);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Retry"));
  });
});
