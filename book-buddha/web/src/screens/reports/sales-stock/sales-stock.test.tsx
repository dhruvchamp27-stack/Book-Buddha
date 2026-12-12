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
const params: ReportParams = { fromDate: "2025-10-01", toDate: "2025-10-31", asAtDate: "2025-10-31", businessId: "b1", projectId: null, basis: "ACCRUAL", nonZeroOnly: false };
const signal = { mode: "expand" as const, n: 0 };

let urls: string[] = [];

function show(key: string, body: unknown, status = 200): void {
  urls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    return json(body, status);
  }));
  const def = findReport(key);
  const Renderer = getReportRenderer(key);
  if (def === undefined || Renderer === undefined) throw new Error(`no renderer for ${key}`);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Renderer def={def} params={params} expandSignal={signal} accountNames={undefined} />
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

  it("inventory valuation shows the server's rows and, since the server sends no totals, no totals row", async () => {
    show("inventory-valuation", [{ itemId: "i1", itemName: "Notebook A5", unit: "pcs", quantity: 120, valuePaise: 600000 }]);
    const link = await screen.findByRole("link", { name: "Notebook A5" });
    expect(link.getAttribute("href")).toBe("/items/i1");
    expect(link.closest("tr")?.textContent).toContain("120");
    expect(link.closest("tr")?.textContent).toContain("6,000.00");
    expect(screen.queryByRole("row", { name: /^Total/ })).toBeNull();
    expect(urls[0]).toBe("/api/reports/inventory-valuation");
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

  it("item profitability shows server rows, totals and a margin worked out from them", async () => {
    show("item-profitability", {
      rows: [{ itemId: "i1", itemName: "Notebook A5", unit: "pcs", netQuantity: 30, netSalesPaise: 400000, cogsPaise: 300000, grossMarginPaise: 100000 }],
      totals: { netSalesPaise: 400000, cogsPaise: 300000, grossMarginPaise: 100000 },
      notes: ["Revenue is quantity x unit price per line."],
    });
    const row = (await screen.findByRole("link", { name: "Notebook A5" })).closest("tr");
    expect(row?.textContent).toContain("4,000.00");
    expect(row?.textContent).toContain("3,000.00");
    expect(row?.textContent).toContain("25.0%");
    expect(screen.getByRole("row", { name: /^Total/ }).textContent).toContain("1,000.00");
    expect(screen.getByText("Revenue is quantity x unit price per line.")).toBeTruthy();
  });

  it("stock movements sends no business filter (the server refuses one) and keeps the server's signs", async () => {
    show("stock-movements", [{ movementId: "m1", itemId: "i1", itemName: "Notebook A5", unit: "pcs", date: "2025-10-05", occurredAt: "x", movementType: "SALE", sourceId: "s1", projectId: null, quantityIn: 0, quantityOut: 10, unitCostPaise: 5000, valuePaise: -50000, quantityOnHand: 110 }]);
    const row = (await screen.findByText("Sale")).closest("tr");
    expect(row?.textContent).toContain("(500.00)");
    expect(row?.textContent).toContain("05/10/2025");
    expect(new URL(urls[0] ?? "", "http://x").searchParams.has("businessId")).toBe(false);
  });

  it("an empty or unknown response shows the empty state", async () => {
    show("sales-by-customer", { rows: [], totals: { invoicedPaise: 0, creditNotesPaise: 0, netSalesPaise: 0, invoiceCount: 0, creditNoteCount: 0 } });
    expect(await screen.findByText("Nothing in this period")).toBeTruthy();
    cleanup();
    show("stock-ageing", { surprise: true });
    expect(await screen.findByText("Nothing in this period")).toBeTruthy();
    cleanup();
    show("low-stock", "nonsense");
    expect(await screen.findByText("Nothing in this period")).toBeTruthy();
  });

  it("a server error shows a plain message with Retry", async () => {
    show("credit-notes", { message: "Something broke." }, 500);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Retry"));
  });
});
