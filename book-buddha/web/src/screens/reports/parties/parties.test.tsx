// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REPORTS } from "../catalogue.js";
import type { ReportParams, ReportRendererProps } from "../viewer/types.js";
import { PayablesAgeingRenderer, ReceivablesAgeingRenderer } from "./AgeingRenderer.js";
import { CustomerBalanceDetailRenderer, SupplierBalanceDetailRenderer } from "./BalanceDetailRenderer.js";
import { CollectionsRenderer } from "./CollectionsRenderer.js";
import { OpenBillsRenderer, OpenInvoicesRenderer } from "./OpenItemsRenderer.js";
import { CustomerStatementRenderer } from "./StatementPickerRenderer.js";
import "./register.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const line = (over: Record<string, unknown>) => ({ documentId: "d", kind: "INVOICE", number: "INV-1", date: "2025-10-05", dueDate: "2025-11-04", projectId: null, totalPaise: 100000, settledPaise: 0, outstandingPaise: 100000, ...over });

const CUSTOMER_DETAIL = {
  asAtDate: null,
  groups: [
    { customerId: "c1", customerName: "Asha Traders", subtotalPaise: 150000, items: [line({ documentId: "i1", number: "INV-1" }), line({ documentId: "i2", number: "INV-2", totalPaise: 70000, settledPaise: 20000, outstandingPaise: 50000, dueDate: null }), line({ documentId: "cn1", kind: "CREDIT_NOTE", number: "CN-1", totalPaise: -10000, outstandingPaise: -10000 })] },
    { customerId: "c2", customerName: "Bharat Books", subtotalPaise: 25000, items: [line({ documentId: "i3", number: "INV-3", totalPaise: 25000, outstandingPaise: 25000 })] },
  ],
  totalPaise: 175000,
};
const SUPPLIER_DETAIL = {
  asAtDate: null,
  groups: [{ supplierId: "s1", supplierName: "Paper Mill", subtotalPaise: 80000, items: [line({ documentId: "b1", kind: "BILL", number: "BILL-1", totalPaise: 80000, outstandingPaise: 80000 })] }],
  totalPaise: 80000,
};
const bucket = (label: string, outstandingPaise: number) => ({ label, fromDays: 0, toDays: null, outstandingPaise, documentCount: 1 });
const AGEING = {
  asAtDate: "2025-10-31",
  rows: [{ partyId: "c1", partyName: "Asha Traders", outstandingPaise: 600, buckets: [bucket("0-30 days", 100), bucket("31-60 days", 200), bucket("61-90 days", 0), bucket("Over 90 days", 300)] }],
  buckets: [bucket("0-30 days", 100), bucket("31-60 days", 200), bucket("61-90 days", 0), bucket("Over 90 days", 300)],
  totalOutstandingPaise: 600,
  dueDateBasis: "DUE_DATE",
};
const RECEIVABLES = [{ kind: "INVOICE", invoiceId: "i1", invoiceNumber: "INV-1", customerId: "c1", customerName: "Asha Traders (from server)", invoiceDate: "2025-10-05", totalPaise: 100000, paidPaise: 20000, creditedPaise: 0, outstandingPaise: 80000, ageDays: 26 }];
const PAYABLES = [{ documentType: "BILL", documentId: "b1", documentNumber: "BILL-1", supplierId: "s1", supplierName: "Paper Mill (from server)", documentDate: "2025-10-05", totalPaise: 80000, paidPaise: 0, outstandingPaise: 80000, ageDays: 26 }];
const COLLECTIONS = {
  asAtDate: "2025-10-31",
  rows: [{ documentId: "i1", kind: "INVOICE", number: "INV-1", customerId: "c1", customerName: "Asha Traders", email: null, phone: "98200 00000", phone2: null, date: "2025-09-01", dueOn: "2025-09-30", dueDateBasis: "DUE_DATE", daysOverdue: 31, totalPaise: 100000, outstandingPaise: 80000, projectId: null }],
  totalOverduePaise: 80000,
  excludedOpeningBalancesPaise: 0,
};

let urls: string[];
beforeEach(() => {
  urls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/customers")) return json([{ id: "c1", name: "Asha Traders", active: true }, { id: "c2", name: "Bharat Books", active: true }]);
    if (url.startsWith("/api/suppliers")) return json([{ id: "s1", name: "Paper Mill", active: true }]);
    if (url.startsWith("/api/reports/customer-balance-detail")) return json(CUSTOMER_DETAIL);
    if (url.startsWith("/api/reports/supplier-balance-detail")) return json(SUPPLIER_DETAIL);
    if (url.startsWith("/api/reports/receivables-ageing") || url.startsWith("/api/reports/payables-ageing")) return json(AGEING);
    if (url.startsWith("/api/reports/receivables/totals")) return json({ totalPaise: 80000, count: 1 });
    if (url.startsWith("/api/reports/payables/totals")) return json({ totalPaise: 80000, count: 1 });
    if (url.startsWith("/api/reports/receivables")) return json(RECEIVABLES);
    if (url.startsWith("/api/reports/payables")) return json(PAYABLES);
    if (url.startsWith("/api/reports/collections")) return json(COLLECTIONS);
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const params: ReportParams = { fromDate: "", toDate: "", asAtDate: "2025-10-31", businessId: null, projectId: null, customerId: null, supplierId: null, itemId: null, basis: "ACCRUAL", nonZeroOnly: false };
const props = (key: string): ReportRendererProps => ({ def: REPORTS.find((r) => r.key === key)!, params, expandSignal: { mode: "expand", n: 0 }, accountNames: undefined });

function Where(): ReactElement {
  return <p data-testid="where">{useLocation().pathname}</p>;
}
function show(el: ReactElement): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={el} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Party reports", () => {
  it("balance detail: a group per customer, its lines, group totals and the server's grand total", async () => {
    show(<CustomerBalanceDetailRenderer {...props("customer-balance-detail")} />);
    expect(await screen.findByRole("button", { name: "Asha Traders" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bharat Books" })).toBeTruthy();
    expect(screen.getByText("Total for Asha Traders").closest("tr")?.textContent).toContain("₹ 1,500.00");
    expect(screen.getByText("Total for Bharat Books").closest("tr")?.textContent).toContain("₹ 250.00");
    expect(screen.getByText("Total owed by customers").closest("tr")?.textContent).toContain("₹ 1,750.00");
    // dd/mm/yyyy, plain-words type, and the credit note as a minus line
    const cn = screen.getByText("CN-1").closest("tr")!;
    expect(cn.textContent).toContain("Credit note");
    expect(cn.textContent).toContain("(100.00)");
    expect(screen.getAllByText("05/10/2025").length).toBeGreaterThan(0);
    expect(screen.getByText("INV-1").getAttribute("href")).toBe("/invoices/i1");
    expect(screen.getByText("CN-1").getAttribute("href")).toBe("/credit-notes/cn1");
    expect(urls.some((u) => u.startsWith("/api/reports/customer-balance-detail?asAtDate=2025-10-31"))).toBe(true);
  });

  it("balance detail: a group closes; the control bar's customer is the one party filter (no dropdown of its own)", async () => {
    const user = userEvent.setup();
    show(<CustomerBalanceDetailRenderer {...props("customer-balance-detail")} />);
    await user.click(await screen.findByRole("button", { name: "Asha Traders" }));
    expect(screen.queryByText("INV-1")).toBeNull();
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(urls.some((u) => u.includes("customerId"))).toBe(false);
    cleanup();
    urls.length = 0;
    show(<CustomerBalanceDetailRenderer {...props("customer-balance-detail")} params={{ ...params, customerId: "c2" }} />);
    await screen.findByRole("button", { name: "Asha Traders" });
    expect(urls.some((u) => u.startsWith("/api/reports/customer-balance-detail") && u.includes("customerId=c2"))).toBe(true);
  });

  it("each party report sends only the party and project the route takes", async () => {
    const sent = async (key: string, Comp: (p: ReportRendererProps) => ReactElement, p: ReportParams): Promise<URLSearchParams> => {
      urls.length = 0;
      show(<Comp {...props(key)} params={p} />);
      await vi.waitFor(() => expect(urls.some((u) => u.startsWith(`/api/reports/${key}`))).toBe(true));
      cleanup();
      return new URL(urls.find((u) => u.startsWith(`/api/reports/${key}`)) ?? "", "http://x").searchParams;
    };
    const both = { ...params, customerId: "c1", supplierId: "s1", itemId: "i1", projectId: "p1" };
    const ageing = await sent("receivables-ageing", ReceivablesAgeingRenderer, both);
    expect(ageing.get("customerId")).toBe("c1");
    for (const k of ["supplierId", "itemId", "projectId"]) expect(ageing.has(k), k).toBe(false);
    const payAgeing = await sent("payables-ageing", PayablesAgeingRenderer, both);
    expect(payAgeing.get("supplierId")).toBe("s1");
    for (const k of ["customerId", "itemId", "projectId"]) expect(payAgeing.has(k), k).toBe(false);
    const coll = await sent("collections", CollectionsRenderer, both);
    expect(coll.get("customerId")).toBe("c1");
    expect(coll.get("projectId")).toBe("p1");
    expect(coll.has("supplierId")).toBe(false);
    const supp = await sent("supplier-balance-detail", SupplierBalanceDetailRenderer, both);
    expect(supp.get("supplierId")).toBe("s1");
    for (const k of ["customerId", "projectId"]) expect(supp.has(k), k).toBe(false);
  });

  it("supplier balance detail uses supplier wording and bill links", async () => {
    show(<SupplierBalanceDetailRenderer {...props("supplier-balance-detail")} />);
    expect(await screen.findByRole("button", { name: "Paper Mill" })).toBeTruthy();
    expect(screen.getByText("Total owed to suppliers").closest("tr")?.textContent).toContain("₹ 800.00");
    expect(screen.getByText("BILL-1").getAttribute("href")).toBe("/bills/b1");
    expect(screen.queryByText(/customer/i)).toBeNull();
    expect(urls.some((u) => u.startsWith("/api/reports/supplier-balance-detail"))).toBe(true);
  });

  it("ageing: columns follow the server's band order, then Total, with the server's total row", async () => {
    show(<ReceivablesAgeingRenderer {...props("receivables-ageing")} />);
    await screen.findByText("Asha Traders", { selector: "th" });
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Customer", "0-30 days", "31-60 days", "61-90 days", "Over 90 days", "Total"]);
    const total = screen.getByText("Total", { selector: "tfoot th" }).closest("tr")!;
    expect(within(total).getAllByRole("cell").map((c) => c.textContent)).toEqual(["₹ 1.00", "₹ 2.00", "₹ 0.00", "₹ 3.00", "₹ 6.00"]);
    expect(urls.some((u) => u.includes("projectId"))).toBe(false);
  });

  it("payables ageing says Supplier", async () => {
    show(<PayablesAgeingRenderer {...props("payables-ageing")} />);
    expect(await screen.findByRole("columnheader", { name: "Supplier" })).toBeTruthy();
  });

  it("open invoices and collections show the server rows; collections shows the server total", async () => {
    show(<OpenInvoicesRenderer {...props("receivables")} />);
    expect(await screen.findByText("INV-1")).toBeTruthy();
    // The name comes with the row from the server, not from the customer list.
    expect(await screen.findByText("Asha Traders (from server)", { selector: "td" })).toBeTruthy();
    // The total is the server's own (/receivables/totals), keyed with the same query as the rows.
    const total = await screen.findByText("Total open", { selector: "th" });
    expect(total.closest("tr")?.textContent).toContain("₹ 800.00");
    expect(urls).toContain("/api/reports/receivables/totals?asAtDate=2025-10-31");
    cleanup();
    show(<CollectionsRenderer {...props("collections")} />);
    expect(await screen.findByText("Total overdue")).toBeTruthy();
    expect(screen.getByText("Total overdue").closest("tr")?.textContent).toContain("₹ 800.00");
    expect(screen.getByText("98200 00000")).toBeTruthy();
  });

  it("open bills show the supplier name and total from the server", async () => {
    show(<OpenBillsRenderer {...props("payables")} />);
    expect(await screen.findByText("Paper Mill (from server)", { selector: "td" })).toBeTruthy();
    expect((await screen.findByText("Total open", { selector: "th" })).closest("tr")?.textContent).toContain("₹ 800.00");
    expect(urls).toContain("/api/reports/payables/totals?asAtDate=2025-10-31");
  });

  it("open invoices fall back to the customer list when the server sends no name", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/customers")) return json([{ id: "c1", name: "Asha Traders", active: true }]);
      if (url.startsWith("/api/reports/receivables/totals")) return json({ totalPaise: 80000, count: 1 });
      if (url.startsWith("/api/reports/receivables")) return json(RECEIVABLES.map(({ customerName: _n, ...rest }) => rest));
      return json({}, 404);
    }));
    show(<OpenInvoicesRenderer {...props("receivables")} />);
    expect(await screen.findByText("Asha Traders", { selector: "td" })).toBeTruthy();
  });

  it("customer statement: picking a customer opens /customers/<id>/statement", async () => {
    const user = userEvent.setup();
    show(<CustomerStatementRenderer {...props("customer-statement")} />);
    await screen.findByRole("option", { name: "Asha Traders" });
    await user.selectOptions(screen.getByLabelText("Which customer?"), "c1");
    expect((await screen.findByTestId("where")).textContent).toBe("/customers/c1/statement");
  });

  it("registers all nine catalogue keys", async () => {
    const { getReportRenderer } = await import("../viewer/registry.js");
    for (const k of ["customer-balance-detail", "supplier-balance-detail", "receivables", "payables", "receivables-ageing", "payables-ageing", "collections", "customer-statement", "supplier-statement"]) {
      expect(getReportRenderer(k), k).toBeDefined();
    }
  });
});
