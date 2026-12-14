// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { findReport, REPORTS } from "../catalogue.js";
import { buildReportExportQuery } from "../viewer/ExportMenu.js";
import { initialControlState, stateToChoices } from "../viewer/viewerState.js";
import { choicesToSearch, searchToChoices } from "../viewer/choices.js";
import { getReportRenderer } from "../viewer/registry.js";
import type { ReportParams } from "../viewer/types.js";
import "./register.js";

const json = (body: unknown): Response => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
const params: ReportParams = { fromDate: "", toDate: "", asAtDate: "2027-03-31", businessId: "b1", projectId: null, customerId: "c1", supplierId: null, itemId: "i1", basis: "ACCRUAL", nonZeroOnly: false, status: "OPEN" };

const row = (over: Record<string, unknown>): Record<string, unknown> => ({
  invoiceLineId: 7, invoiceId: "inv1", invoiceNumber: "INV-001/26-27", customerId: "c1", customerName: "Sunrise Traders", itemId: "i1", itemName: "Monthly Digest",
  periodFrom: "2026-07-01", periodTo: "2027-06-30", copiesPerIssue: 2, issues: 12, ordered: 24, due: 18, delivered: 16, short: 2, stillToCome: 6,
  prepaidPaise: 240000, deliveredValuePaise: 160000, priceEffectPaise: 5000, settledPaise: 0, balancePaise: 75000, leftToDeliverPaise: 60000, toCollectOrPayBackPaise: -12000, ...over,
});

let urls: string[] = [];
function show(rows: unknown[]): void {
  urls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    return json(rows);
  }));
  const def = findReport("subscription-reconciliation");
  const Renderer = getReportRenderer("subscription-reconciliation");
  if (def === undefined || Renderer === undefined) throw new Error("not registered");
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <Renderer def={def} params={params} expandSignal={{ mode: "expand", n: 0 }} accountNames={undefined} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Subscription reconciliation report", () => {
  it("is in the Sales group as an as-at report with business, customer, item and status filters and a PDF/Excel dataset", () => {
    const def = REPORTS.find((r) => r.key === "subscription-reconciliation");
    expect(def).toMatchObject({ title: "Subscription reconciliation", group: "Sales", control: "asAt", exportDataset: "subscription-reconciliation", pdf: true, status: "ready" });
    expect(def?.filters).toMatchObject({ business: true, customer: true, item: true, status: true, project: false });
  });

  it("sends asOf and its filters to the server (not asAtDate)", async () => {
    show([row({})]);
    await screen.findByText("Sunrise Traders");
    const q = new URL(urls[0] ?? "", "http://x");
    expect(q.pathname).toBe("/api/reports/subscription-reconciliation");
    expect(Object.fromEntries(q.searchParams)).toEqual({ asOf: "2027-03-31", businessId: "b1", customerId: "c1", itemId: "i1", status: "OPEN" });
  });

  it("shows the Sunrise row: customer, invoice link, figures and drill links to the challan list", async () => {
    show([row({})]);
    const customer = await screen.findByRole("link", { name: "Sunrise Traders" });
    expect(customer.getAttribute("href")).toBe("/customers/c1/statement");
    const tr = customer.closest("tr") as HTMLElement;
    expect(screen.getByRole("link", { name: "INV-001/26-27" }).getAttribute("href")).toBe("/invoices/inv1");
    expect(tr.textContent).toContain("Monthly Digest");
    expect(tr.textContent).toContain("2,400.00");
    const delivered = tr.querySelector('a[href="/challans?invoiceLineId=7"]');
    expect(delivered?.textContent).toBe("16");
    expect(tr.querySelectorAll('a[href="/challans?invoiceLineId=7"]').length).toBe(2); // Delivered and Price effect
    for (const h of ["Customer", "Invoice", "Magazine", "Period", "Copies/issue", "Issues", "Ordered", "Due", "Delivered", "Short", "Still to come", "Prepaid", "Delivered value", "Price effect", "Settled", "Balance", "Left to deliver", "To collect / pay back"]) {
      expect(screen.getByRole("columnheader", { name: h }), h).toBeDefined();
    }
  });

  it("words the last column: to collect, to pay back, settled", async () => {
    show([row({ invoiceLineId: 1, toCollectOrPayBackPaise: -12000 }), row({ invoiceLineId: 2, toCollectOrPayBackPaise: 6000 }), row({ invoiceLineId: 3, toCollectOrPayBackPaise: 0, ordered: 24, due: 24, delivered: 24, short: 0, stillToCome: 0 }), row({ invoiceLineId: 4, toCollectOrPayBackPaise: 0 })]);
    await screen.findAllByText("Sunrise Traders");
    expect(screen.getAllByText("Nothing due").some((e) => e.tagName === "TD")).toBe(true); // 0 due but 6 still to come
    expect(screen.getByText("₹120.00 to collect")).toBeDefined();
    expect(screen.getByText("₹60.00 to pay back")).toBeDefined();
    expect(screen.getAllByText("Settled").some((e) => e.tagName === "TD")).toBe(true);
  });

  it("shows the server's 'Not linked to a subscription' row with its label and Balance only, and no links", async () => {
    show([row({}), { invoiceLineId: null, invoiceId: null, invoiceNumber: "", customerId: null, customerName: "Not linked to a subscription", unlinked: true, itemId: null, itemName: "Sunrise Books",
      periodFrom: "", periodTo: "", copiesPerIssue: 0, issues: 0, ordered: 0, due: 0, delivered: 0, short: 0, stillToCome: 0, prepaidPaise: 0, deliveredValuePaise: 0, priceEffectPaise: 0,
      settledPaise: 0, balancePaise: 700000, leftToDeliverPaise: 0, toCollectOrPayBackPaise: 0 }]);
    const cell = await screen.findByText("Not linked to a subscription");
    const tr = cell.closest("tr") as HTMLElement;
    expect(tr.querySelectorAll("a").length).toBe(0);
    expect(tr.textContent).toContain("7,000.00");
    expect(tr.textContent).not.toContain("Settled");
    expect(tr.textContent).not.toContain("Nothing due");
  });

  it("the status choice travels in the page address and the export, only for this report", () => {
    const def = findReport("subscription-reconciliation")!;
    expect(searchToChoices(choicesToSearch({ status: "SETTLED" })).status).toBe("SETTLED");
    expect(searchToChoices("status=NOPE").status).toBeUndefined();
    const state = initialControlState(def, { status: "SETTLED" }, "2027-03-31", null);
    expect(state.status).toBe("SETTLED");
    expect(stateToChoices(def, state, "2027-03-31").status).toBe("SETTLED");
    expect(stateToChoices(def, initialControlState(def, {}, "2027-03-31", null), "2027-03-31").status).toBeUndefined();
    expect(initialControlState(def, {}, "2027-03-31", null).status).toBe("ALL");
    expect(buildReportExportQuery(def, params, null)).toEqual({ businessId: "b1", customerId: "c1", itemId: "i1", asAtDate: "2027-03-31", status: "OPEN" });
    expect(buildReportExportQuery(findReport("sales-by-customer")!, params, null)["status"]).toBeUndefined();
  });
});
