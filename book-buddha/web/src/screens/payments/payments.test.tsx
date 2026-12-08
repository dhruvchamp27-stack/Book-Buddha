// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { CustomerStatementPanel } from "./CustomerStatementPanel.js";
import { PaymentListPage } from "./PaymentListPage.js";

const json = (b: unknown, status = 200): Response => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });

const base = { kind: "customer", cancelledAt: null, cancellationReason: null, paymentMode: null, paymentReference: null, moneyAccount: "CASH" };
const ROWS = [
  { ...base, id: "p1", source: "DOCUMENT", documentId: "i1", documentNumber: "INV-004/25-26", partyId: "c1", partyName: "Raman Traders", amountPaise: 123457, paidAt: "2025-10-25", cancelled: false, paymentReference: "UTR998" },
  { ...base, id: "p2", source: "DOCUMENT", documentId: "i2", documentNumber: "INV-002/25-26", partyId: "c2", partyName: "Om Stationers", amountPaise: 77703, paidAt: "2025-10-20", cancelled: true, cancelledAt: "2025-10-21" },
  { ...base, id: "p3", source: "OPENING_BALANCE", documentId: "o1", documentNumber: "Opening balance", partyId: "c1", partyName: "Raman Traders", amountPaise: 5001, paidAt: "2025-10-10", cancelled: false },
];
const STATEMENT = {
  customerId: "c1",
  customerName: "Raman Traders",
  rows: [
    { date: "2025-10-01", type: "INVOICE", documentId: "i1", reference: "INV-004/25-26", amountPaise: 1234567, balancePaise: 1234567, isReversal: false },
    { date: "2025-10-25", type: "CREDIT_NOTE", documentId: "i1", reference: "CN-001", amountPaise: -250033, balancePaise: 984534, isReversal: false },
  ],
  closingBalancePaise: 984534,
  unappliedCreditPaise: 4321,
};

let posts: Array<{ url: string; body: unknown }>;
let cancelReply: () => Response;

beforeEach(() => {
  localStorage.clear();
  posts = [];
  cancelReply = () => json({ reversalEntry: {} });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posts.push({ url, body: JSON.parse(String(init.body ?? "null")) });
        return cancelReply();
      }
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Shop" }]);
      if (url.startsWith("/api/customers")) return json([{ id: "c1", name: "Raman Traders" }, { id: "c2", name: "Om Stationers" }]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2025-11-01", source: "system" });
      if (url.startsWith("/api/bank-accounts")) return json({ bankAccounts: [] });
      if (url.startsWith("/api/payment-modes")) return json({ paymentModes: [] });
      if (url.startsWith("/api/payments")) return json(ROWS);
      if (url.startsWith("/api/reports/customer-statement")) return json(STATEMENT);
      return new Response("{}", { status: 404 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderAt(path: string): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <BusinessProvider>
          <Routes>
            <Route path="/payments" element={<PaymentListPage />} />
            <Route path="/customers/:id/statement" element={<CustomerStatementPanel />} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const rowOf = (n: string): HTMLElement => screen.getByText(n).closest("tr") as HTMLElement;

describe("Payments list", () => {
  it("shows server rows, greys cancelled, tags opening balance", async () => {
    renderAt("/payments");
    await screen.findByText("INV-004/25-26");
    expect(within(rowOf("INV-004/25-26")).getByText("1,234.57")).toBeTruthy();
    expect(within(rowOf("INV-004/25-26")).getByText("Received")).toBeTruthy();
    const cancelled = rowOf("INV-002/25-26");
    expect(within(cancelled).getByText("Cancelled")).toBeTruthy();
    expect(within(cancelled).getByText("777.03")).toBeTruthy();
    expect(cancelled.className).toContain("text-text-muted");
    expect(cancelled.innerHTML).not.toContain("line-through");
    const opening = screen.getByText("Opening balance").closest("tr") as HTMLElement;
    await userEvent.click(within(opening).getByRole("button", { name: /more actions/i }));
    expect(screen.queryByRole("menuitem", { name: /cancel payment/i })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /view statement/i })).toBeTruthy();
  });

  it("offers Cancel payment only on a live document payment, and cancels with the typed reason", async () => {
    renderAt("/payments");
    await screen.findByText("INV-004/25-26");
    await userEvent.click(within(rowOf("INV-002/25-26")).getByRole("button", { name: /more actions/i }));
    expect(screen.queryByRole("menuitem", { name: /cancel payment/i })).toBeNull();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(rowOf("INV-004/25-26")).getByRole("button", { name: /more actions/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: /cancel payment/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/₹1,234\.57 received on 25\/10\/25 for INV-004\/25-26 goes back to unpaid/)).toBeTruthy();
    expect(within(dialog).getByText(/dated today \(01\/11\/25\)/)).toBeTruthy();
    await userEvent.type(within(dialog).getByLabelText(/reason/i), "Cheque bounced");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel payment" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ url: "/api/payments/p1/cancel", body: { reason: "Cheque bounced" } });
  });

  it("sends an empty body when no reason is typed and shows the server's refusal", async () => {
    cancelReply = () => json({ message: "This payment is on a bank line." }, 400);
    renderAt("/payments");
    await screen.findByText("INV-004/25-26");
    await userEvent.click(within(rowOf("INV-004/25-26")).getByRole("button", { name: /more actions/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: /cancel payment/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel payment" }));
    await within(dialog).findByText("This payment is on a bank line.");
    expect(posts[0]?.body).toEqual({});
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("narrows by customer and by search", async () => {
    renderAt("/payments");
    await screen.findByText("INV-004/25-26");
    await userEvent.selectOptions(await screen.findByLabelText("Customer"), "c2");
    expect(screen.queryByText("INV-004/25-26")).toBeNull();
    expect(screen.getByText("INV-002/25-26")).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText("Customer"), "");
    await userEvent.type(screen.getByLabelText("Search"), "utr998");
    expect(screen.getByText("INV-004/25-26")).toBeTruthy();
    expect(screen.queryByText("INV-002/25-26")).toBeNull();
  });
});

describe("Customer statement", () => {
  it("shows the server's figures verbatim, negatives in brackets", async () => {
    renderAt("/customers/c1/statement");
    await screen.findByText("Statement for Raman Traders");
    expect(screen.getByText(/A date range comes in a later update/)).toBeTruthy();
    expect(screen.getAllByText("12,345.67").length).toBeGreaterThan(0);
    expect(screen.getAllByText("(2,500.33)").length).toBe(1);
    expect(screen.getAllByText("9,845.34").length).toBe(2);
    expect(screen.getByText(/Credit not yet used/).textContent).toContain("43.21");
  });
});
