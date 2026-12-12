// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountDrillPage } from "./AccountDrillPage.js";
import { GeneralLedgerRenderer, TransactionListRenderer } from "./LedgerRenderers.js";
import { documentLink, documentPath, rowDocument } from "./ledgerShared.js";
import type { ReportRendererProps } from "../viewer/types.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const SALES = {
  account: "4000", accountName: "Sales", type: "INCOME", role: null, openingBalancePaise: 100000,
  rows: [
    { date: "2025-10-05", entryId: "e1", description: "Invoice INV-1", sourceType: "INVOICE", businessId: "b1", projectId: null, debitPaise: 0, creditPaise: 500000, balancePaise: 600000 },
    { date: "2025-10-09", entryId: "e2", description: "Opening stock", sourceType: "STOCK_MOVEMENT", businessId: "b1", projectId: null, debitPaise: 0, creditPaise: 25000, balancePaise: 625000 },
  ],
  totalDebitPaise: 0, totalCreditPaise: 525000, closingBalancePaise: 625000,
};
const RENT = {
  account: "5100", accountName: "Rent", type: "EXPENSE", role: null, openingBalancePaise: 0,
  rows: [{ date: "2025-10-02", entryId: "e3", description: "October rent", sourceType: "EXPENSE", businessId: "b1", projectId: null, debitPaise: 120000, creditPaise: 0, balancePaise: 120000 }],
  totalDebitPaise: 120000, totalCreditPaise: 0, closingBalancePaise: 120000,
};
const TX = [
  { date: "2025-10-05", entryId: "e1", description: "Invoice INV-1", sourceType: "INVOICE", sourceId: "inv-77", isReversal: false, businessId: "b1", businessName: "Main Store", projectId: null, projectName: "", totalPaise: 500000 },
  { date: "2025-10-02", entryId: "e3", description: "October rent", sourceType: "EXPENSE", sourceId: "exp-9", isReversal: false, businessId: "b1", businessName: "Main Store", projectId: null, projectName: "", totalPaise: 120000 },
];

let urls: string[];
beforeEach(() => {
  urls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    if (url.startsWith("/api/reports/transaction-detail")) return json([RENT, SALES]);
    if (url.startsWith("/api/reports/transactions/totals")) return json({ totalPaise: 620000, count: 2 });
    if (url.startsWith("/api/reports/transactions")) return json(TX);
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function wrap(ui: ReactElementLike, path: string, route: string): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={route} element={ui} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
type ReactElementLike = React.ReactElement;

describe("Account drill page", () => {
  it("picks the right account block and shows opening, rows, total and closing from the server", async () => {
    wrap(<AccountDrillPage />, "/reports/account/4000?from=2025-10-01&to=2025-10-31", "/reports/account/:code");
    expect(await screen.findByRole("heading", { name: "Sales" })).toBeTruthy();
    expect(screen.getByText("1 Oct 2025 to 31 Oct 2025")).toBeTruthy();
    expect(screen.getByText("Opening balance").closest("tr")?.textContent).toContain("1,000.00");
    expect(screen.getByText("Invoice INV-1").closest("tr")?.textContent).toContain("05/10/2025");
    expect(screen.getByText("Invoice INV-1").closest("tr")?.textContent).toContain("6,000.00");
    expect(screen.getByText("Total").closest("tr")?.textContent).toContain("5,250.00");
    expect(screen.getByText("Closing balance").closest("tr")?.textContent).toContain("6,250.00");
    expect(screen.queryByText("October rent")).toBeNull();
    expect(urls.find((u) => u.startsWith("/api/reports/transaction-detail"))).toContain("account=4000");
  });

  it("links an invoice row to the invoice and leaves stock entries plain", async () => {
    wrap(<AccountDrillPage />, "/reports/account/4000?from=2025-10-01&to=2025-10-31", "/reports/account/:code");
    const link = await screen.findByRole("link", { name: /Open Invoice: Invoice INV-1/ });
    expect(link.getAttribute("href")).toBe("/invoices/inv-77");
    expect(screen.getByText("Stock adjustment").closest("a")).toBeNull();
  });

  it("shows a message when the account is not in the answer", async () => {
    wrap(<AccountDrillPage />, "/reports/account/9999", "/reports/account/:code");
    await waitFor(() => expect(screen.getByText("This account has no entries to show")).toBeTruthy());
  });
});

describe("General ledger renderer", () => {
  it("shows one section per account", async () => {
    const props = {
      params: { fromDate: "2025-10-01", toDate: "2025-10-31", asAtDate: "", businessId: null, projectId: null, basis: "ACCRUAL", nonZeroOnly: false },
      expandSignal: { mode: "expand", n: 0 }, accountNames: undefined,
    } as unknown as ReportRendererProps;
    wrap(<GeneralLedgerRenderer {...props} />, "/reports/general-ledger", "/reports/:key");
    expect(await screen.findByRole("region", { name: "Sales (4000)" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Rent (5100)" })).toBeTruthy();
    expect(screen.getAllByText("Closing balance")).toHaveLength(2);
  });
});

describe("Transaction list renderer", () => {
  const props = (customerId: string | null) => ({
    params: { fromDate: "2025-10-01", toDate: "2025-10-31", asAtDate: "", businessId: null, projectId: null, customerId, supplierId: null, itemId: null, basis: "ACCRUAL", nonZeroOnly: false },
    expandSignal: { mode: "expand", n: 0 }, accountNames: undefined,
  }) as unknown as ReportRendererProps;

  it("shows the server's total under the list and sends the picked customer to both routes", async () => {
    wrap(<TransactionListRenderer {...props("c1")} />, "/reports/transactions", "/reports/:key");
    const total = await screen.findByRole("row", { name: /^Total/ });
    expect(total.textContent).toContain("6,200.00");
    const sent = urls.filter((u) => u.startsWith("/api/reports/transactions"));
    expect(sent).toHaveLength(2);
    for (const u of sent) expect(new URL(u, "http://x").searchParams.get("customerId")).toBe("c1");
  });

  it("sends no customer when none is picked", async () => {
    wrap(<TransactionListRenderer {...props(null)} />, "/reports/transactions", "/reports/:key");
    await screen.findByRole("row", { name: /^Total/ });
    expect(urls.some((u) => u.includes("customerId"))).toBe(false);
  });
});

describe("documentPath", () => {
  it("maps source types to screens; unknown ones have none", () => {
    expect(documentPath("PURCHASE_BILL", "b1")).toBe("/bills/b1");
    expect(documentPath("MONEY_VOUCHER", "v1")).toBe("/banking/vouchers/v1");
    expect(documentPath("OPENING_BALANCE", "x")).toBeNull();
  });
});

describe("rowDocument (server document fields)", () => {
  const none = (): string | null => "/fallback";
  it("a credit note reads Credit note and opens the note, not its invoice", () => {
    expect(rowDocument({ sourceType: "INVOICE", documentType: "CREDIT_NOTE", documentId: "cn1" }, none)).toEqual({ label: "Credit note", to: "/credit-notes/cn1" });
    expect(rowDocument({ sourceType: "INVOICE", documentType: "CREDIT_NOTE_REFUND", documentId: "cn1" }, none)).toEqual({ label: "Credit note refund", to: "/credit-notes/cn1" });
  });
  it("a purchase return and its supplier refund open the return", () => {
    expect(rowDocument({ sourceType: "PURCHASE_BILL", documentType: "PURCHASE_RETURN", documentId: "r1" }, none)).toEqual({ label: "Purchase return", to: "/supplier-returns/r1" });
    expect(rowDocument({ sourceType: "PURCHASE_BILL", documentType: "SUPPLIER_REFUND", documentId: "r1" }, none)).toEqual({ label: "Supplier refund", to: "/supplier-returns/r1" });
  });
  it("payments and opening entries have no link; an older server falls back to the source", () => {
    expect(rowDocument({ sourceType: "INVOICE", documentType: "RECEIPT", documentId: "p1" }, none)).toEqual({ label: "Payment received", to: null });
    expect(rowDocument({ sourceType: "OPENING_BALANCE", documentType: "OPENING_BALANCE", documentId: null }, none)).toEqual({ label: "Opening balance", to: null });
    expect(rowDocument({ sourceType: "INVOICE" }, none)).toEqual({ label: "Invoice", to: "/fallback" });
    expect(documentLink("INVOICE", null)).toBeNull();
  });
});
