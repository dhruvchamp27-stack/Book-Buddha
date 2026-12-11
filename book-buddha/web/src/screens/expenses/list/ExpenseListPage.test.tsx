// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { ExpenseRecord } from "../api.js";
import { ExpenseListPage } from "./ExpenseListPage.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function make(over: Partial<ExpenseRecord>): ExpenseRecord {
  return {
    id: "e0", businessId: "b1", supplierId: null, categoryId: null, number: "EXP-000", expenseDate: "2025-10-20", description: "Tea",
    amountPaise: 10000, taxType: "NONE", taxRateBasisPoints: 0, paymentAccount: "CASH", status: "FINALIZED", taxPaise: 0, roundOffPaise: 0,
    totalPaise: 10000, paidPaise: 0, moneyAccount: "CASH", paymentMode: null, paymentReference: null, beforeOpening: false, cancellationReason: null,
    ...over,
  };
}
let list: ExpenseRecord[] | { status: number };
/** Balances the fake server sends; by default what the real one works out (only a posted on-credit expense owes). */
let balanceOverride: Record<string, number>;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  balanceOverride = {};
  list = [
    // Paid now: the whole total counts as paid, nothing owed.
    make({ id: "e1", number: "EXP-001", description: "Fair stall rent", amountPaise: 200000, taxType: "CGST_SGST", taxRateBasisPoints: 1800, taxPaise: 36000, totalPaise: 236000, projectId: "f1" }),
    // On credit, unpaid; on credit, part paid; on credit, fully paid by supplier payments.
    make({ id: "e2", number: "R-77", description: "Printing", supplierId: "s1", paymentAccount: "PAYABLES", totalPaise: 50000, amountPaise: 50000 }),
    make({ id: "e3", number: "R-78", description: "Courier", supplierId: "s1", paymentAccount: "PAYABLES", totalPaise: 80000, amountPaise: 80000, paidPaise: 30000 }),
    make({ id: "e4", number: "R-79", description: "Banners", supplierId: "s1", paymentAccount: "PAYABLES", totalPaise: 20000, amountPaise: 20000, paidPaise: 20000 }),
    make({ id: "e5", number: "EXP-005", description: "Mistake", status: "CANCELLED" }),
  ];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/suppliers")) return json([{ id: "s1", name: "Om Publishers" }]);
    if (url.startsWith("/api/projects")) return json([{ id: "f1", name: "Book fair Oct" }]);
    if (url.startsWith("/api/expenses/balances")) {
      if (!Array.isArray(list)) return json({ error: "boom" }, list.status);
      return json(list.map((e) => ({ id: e.id, paidPaise: e.paidPaise, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: balanceOverride[e.id] ?? (e.status === "FINALIZED" && e.paymentAccount === "PAYABLES" ? e.totalPaise - e.paidPaise : 0) })));
    }
    if (url.startsWith("/api/expenses")) return Array.isArray(list) ? json(list) : json({ error: "boom" }, list.status);
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Where(): null {
  (globalThis as { __where?: string }).__where = useLocation().pathname;
  return null;
}
const where = (): string => (globalThis as { __where?: string }).__where ?? "";

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/expenses"]}>
        <BusinessProvider>
          <Where />
          <Routes>
            <Route path="/expenses" element={<ExpenseListPage />} />
            <Route path="/expenses/new" element={<p>New expense page</p>} />
            <Route path="/expenses/:id" element={<p>Expense view page</p>} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const tab = (name: RegExp): HTMLElement => screen.getByRole("tab", { name });

describe("Expense list", () => {
  it("shows tab counts (no Draft tab while there is no draft) and one row per expense with the server's figures", async () => {
    renderPage();
    await screen.findByText("Fair stall rent");
    await screen.findByText("Book fair Oct");
    expect(tab(/^All/).textContent).toBe("All5");
    expect(tab(/^Unpaid/).textContent).toBe("Unpaid2");
    expect(tab(/^Paid/).textContent).toBe("Paid2");
    expect(tab(/^Cancelled/).textContent).toBe("Cancelled1");
    expect(screen.queryByRole("tab", { name: /^Draft/ })).toBeNull();
    const rent = screen.getByText("Fair stall rent").closest("tr")!;
    expect(within(rent).getByText("Book fair Oct")).toBeTruthy();
    expect(within(rent).getAllByText("2,360.00")).toHaveLength(2); // total and paid: paid now means paid in full
    expect(within(rent).getByText("0.00")).toBeTruthy(); // balance
    expect(within(rent).getByText("Paid")).toBeTruthy();
    const part = screen.getByText("Courier").closest("tr")!;
    expect(within(part).getByText("Om Publishers")).toBeTruthy();
    expect(within(part).getByText("Partly paid")).toBeTruthy();
    expect(within(part).getByText("500.00")).toBeTruthy(); // 800 total - 300 paid, from the server's two figures
  });

  it("shows the server's balance even when it differs from total minus paid", async () => {
    balanceOverride = { e3: 123400 }; // 800.00 total less 300.00 paid would be 500.00
    renderPage();
    await screen.findByText("Courier");
    const part = screen.getByText("Courier").closest("tr")!;
    expect(within(part).getByText("1,234.00")).toBeTruthy();
    expect(within(part).queryByText("500.00")).toBeNull();
  });

  it("filters by tab and by search, and shows a Draft tab once a draft exists", async () => {
    list = [...(list as ExpenseRecord[]), make({ id: "e6", number: "EXP-006", description: "Draft thing", status: "DRAFT" })];
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Fair stall rent");
    expect(tab(/^Draft/).textContent).toBe("Draft1");
    await user.click(tab(/^Unpaid/));
    expect(screen.queryByText("Fair stall rent")).toBeNull();
    expect(screen.getByText("Printing")).toBeTruthy();
    expect(screen.getByText("Courier")).toBeTruthy();
    await user.click(tab(/^All/));
    await user.type(screen.getByRole("searchbox", { name: "Search expenses" }), "om pub");
    expect(screen.queryByText("Fair stall rent")).toBeNull();
    expect(screen.getAllByRole("row")).toHaveLength(1 + 3);
    expect(tab(/^Unpaid/).textContent).toBe("Unpaid2");
  });

  it("New expense and a number link lead to the form and the expense", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Fair stall rent");
    await user.click(screen.getByRole("link", { name: "EXP-001" }));
    expect(where()).toBe("/expenses/e1");
    cleanup();
    renderPage();
    await user.click(await screen.findByRole("button", { name: "New expense" }));
    await waitFor(() => expect(where()).toBe("/expenses/new"));
  });

  it("says so when there are none, and when the list cannot be loaded", async () => {
    list = [];
    renderPage();
    expect(await screen.findByText("No expenses yet")).toBeTruthy();
    cleanup();
    list = { status: 500 };
    renderPage();
    expect(await screen.findByText("Couldn't load your expenses")).toBeTruthy();
  });
});
