// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountDrillPage } from "./AccountDrillPage.js";
import { GeneralLedgerRenderer, TransactionListRenderer } from "./LedgerRenderers.js";
import { documentLink, documentPath, openLink, rowDocument } from "./ledgerShared.js";
import type { ReportRendererProps } from "../viewer/types.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const SALES = {
  account: "4000", accountName: "Sales", type: "INCOME", role: null, openingBalancePaise: 100000,
  rows: [
    { date: "2025-10-05", entryId: "e1", description: "Invoice INV-1", sourceType: "INVOICE", documentType: "INVOICE", documentId: "inv-77", documentNumber: "INV-001/25-26", openType: "INVOICE", openId: "inv-77", businessId: "b1", projectId: null, debitPaise: 0, creditPaise: 500000, balancePaise: 600000 },
    { date: "2025-10-09", entryId: "e2", description: "Opening stock", sourceType: "STOCK_MOVEMENT", documentType: "STOCK_MOVEMENT", documentId: null, documentNumber: null, openType: "ITEM", openId: "item-5", businessId: "b1", projectId: null, debitPaise: 0, creditPaise: 25000, balancePaise: 625000 },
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

  it("links the Type word AND the amount to the same screen; the balance stays plain", async () => {
    wrap(<AccountDrillPage />, "/reports/account/4000?from=2025-10-01&to=2025-10-31", "/reports/account/:code");
    const type = await screen.findByRole("link", { name: "Open Invoice INV-001/25-26: Invoice INV-1" });
    expect(type.getAttribute("href")).toBe("/invoices/inv-77");
    const amount = screen.getByRole("link", { name: "Open Invoice INV-001/25-26: 5,000.00" });
    expect(amount.getAttribute("href")).toBe("/invoices/inv-77");
    expect(amount.className).toContain("tabular-nums");
    expect(amount.closest("td")?.className).toContain("text-right");
    // Stock entries open the item; the running balance is never a link.
    expect(screen.getByRole("link", { name: "Open Stock adjustment: Opening stock" }).getAttribute("href")).toBe("/items/item-5");
    expect(screen.getByRole("link", { name: "Open Stock adjustment: 250.00" }).getAttribute("href")).toBe("/items/item-5");
    expect(screen.getByText("Invoice INV-1").closest("tr")?.querySelectorAll("a")).toHaveLength(2);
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

  it("the amount opens the same screen as the Type word", async () => {
    wrap(<TransactionListRenderer {...props(null)} />, "/reports/transactions", "/reports/:key");
    const amount = await screen.findByRole("link", { name: /Open Invoice: 5,000.00/ });
    expect(amount.getAttribute("href")).toBe("/invoices/inv-77");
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
    expect(rowDocument({ sourceType: "INVOICE", documentType: "CREDIT_NOTE", documentId: "cn1" }, none)).toEqual({ label: "Credit note", to: "/credit-notes/cn1", number: null });
    expect(rowDocument({ sourceType: "INVOICE", documentType: "CREDIT_NOTE_REFUND", documentId: "cn1" }, none)).toEqual({ label: "Credit note refund", to: "/credit-notes/cn1", number: null });
  });
  it("a purchase return and its supplier refund open the return", () => {
    expect(rowDocument({ sourceType: "PURCHASE_BILL", documentType: "PURCHASE_RETURN", documentId: "r1" }, none)).toEqual({ label: "Purchase return", to: "/supplier-returns/r1", number: null });
    expect(rowDocument({ sourceType: "PURCHASE_BILL", documentType: "SUPPLIER_REFUND", documentId: "r1" }, none)).toEqual({ label: "Supplier refund", to: "/supplier-returns/r1", number: null });
  });
  it("payments and opening entries have no link; an older server falls back to the source", () => {
    expect(rowDocument({ sourceType: "INVOICE", documentType: "RECEIPT", documentId: "p1" }, none)).toEqual({ label: "Payment received", to: null, number: null });
    expect(rowDocument({ sourceType: "OPENING_BALANCE", documentType: "OPENING_BALANCE", documentId: null }, none)).toEqual({ label: "Opening balance", to: null, number: null });
    expect(rowDocument({ sourceType: "INVOICE" }, none)).toEqual({ label: "Invoice", to: "/fallback", number: null });
    expect(documentLink("INVOICE", null)).toBeNull();
  });
});

describe("openLink and the Transfer word", () => {
  it("maps every server open target to its screen", () => {
    expect(openLink("INVOICE", "i1")).toBe("/invoices/i1");
    expect(openLink("PURCHASE_BILL", "b1")).toBe("/bills/b1");
    expect(openLink("EXPENSE", "e1")).toBe("/expenses/e1");
    expect(openLink("CREDIT_NOTE_REFUND", "c1")).toBe("/credit-notes/c1");
    expect(openLink("SUPPLIER_REFUND", "r1")).toBe("/supplier-returns/r1");
    expect(openLink("MONEY_VOUCHER", "v1")).toBe("/banking/vouchers/v1");
    expect(openLink("INTERNAL_TRANSFER", "t1")).toBe("/banking/transfers/t1");
    expect(openLink("OPENING_BALANCE", null)).toBe("/opening-balances");
    expect(openLink("ITEM", "it1")).toBe("/items/it1");
    expect(openLink("ITEM", null)).toBeNull();
    expect(openLink(null, null)).toBeNull();
  });
  it("a payment keeps its words but opens the invoice the server names; a transfer reads just Transfer", () => {
    const none = (): string | null => null;
    expect(rowDocument({ sourceType: "INVOICE", documentType: "RECEIPT", documentId: "p1", documentNumber: null, openType: "INVOICE", openId: "inv-1" }, none)).toEqual({ label: "Payment received", to: "/invoices/inv-1", number: null });
    expect(rowDocument({ sourceType: "SUPPLIER_PAYMENT", documentType: "SUPPLIER_PAYMENT", documentId: null, openType: "EXPENSE", openId: "x1" }, none)).toMatchObject({ label: "Payment made", to: "/expenses/x1" });
    expect(rowDocument({ sourceType: "INTERNAL_TRANSFER", documentType: "INTERNAL_TRANSFER", documentId: "t1", documentNumber: "TRF-1", openType: "INTERNAL_TRANSFER", openId: "t1" }, none)).toEqual({ label: "Transfer", to: "/banking/transfers/t1", number: "TRF-1" });
    expect(rowDocument({ sourceType: "OPENING_BALANCE", documentType: "OPENING_BALANCE", documentId: null, openType: "OPENING_BALANCE", openId: null }, none)).toMatchObject({ label: "Opening balance", to: "/opening-balances" });
  });
});
