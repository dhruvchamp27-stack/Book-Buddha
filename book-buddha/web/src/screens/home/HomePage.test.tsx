// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { HomePage } from "./HomePage.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const attention = (over: Record<string, unknown> = {}) => ({
  ok: true,
  overdueInvoices: { count: 0, oldestDaysLate: null },
  billsDue: { overdueCount: 0, dueSoonCount: 0 },
  bankToReview: [],
  draftInvoices: { count: 0 },
  recurringDueSoon: { count: 0 },
  lowStock: { count: 0 },
  ...over,
});
const profit = (period: string, from: string, to: string, net: number) => ({ ok: true, period, fromDate: from, toDate: to, incomePaise: net + 500000, expensesPaise: 500000, netPaise: net });
const base = () => ({
  today: "2025-10-31",
  isFresh: false,
  receivables: { ok: true, owedPaise: 500000, overduePaise: 123456, overdueCount: 2, oldestDaysLate: 12 },
  payables: { ok: true, owePaise: 250050, overduePaise: 0, overdueCount: 1, dueSoonPaise: 0, dueSoonCount: 3 },
  cash: { ok: true, totalPaise: 8051600, accounts: [{ code: "BANK_HDFC", name: "HDFC Current", balancePaise: 7196600 }, { code: "CASH", name: "Cash", balancePaise: 855000 }] },
  profit: profit("this-month", "2025-10-01", "2025-10-31", 1385000),
  attention: attention(),
});

let dash: Record<string, unknown>;
let dashFails = false;
let customers: unknown[];
let invoices: unknown[];
let banks: unknown[];
let dashCalls: URL[];

beforeEach(() => {
  localStorage.clear();
  dash = base();
  dashFails = false;
  customers = [{ id: "c1" }];
  invoices = [{ id: "i1" }];
  banks = [{ code: "BANK_HDFC", name: "HDFC Current", isSystem: false, active: true, balancePaise: 1 }];
  dashCalls = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = new URL(url, "http://x");
    if (u.pathname === "/api/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
    if (u.pathname === "/api/businesses") return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (u.pathname === "/api/customers") return json(customers);
    if (u.pathname === "/api/invoices") return json(invoices);
    if (u.pathname === "/api/bank-accounts") return json({ bankAccounts: banks });
    if (u.pathname === "/api/dashboard") {
      dashCalls.push(u);
      if (dashFails) return json({ error: "boom" }, 500);
      const period = u.searchParams.get("profitPeriod");
      if (period === "last-month") return json({ ...dash, profit: profit("last-month", "2025-09-01", "2025-09-30", 700000) });
      return json(dash);
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderHome(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/home"]}>
        <BusinessProvider>
          <Routes>
            <Route path="/home" element={<HomePage />} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const href = (name: string | RegExp): string | null => screen.getByRole("link", { name }).getAttribute("href");

describe("Home tiles", () => {
  it("shows the page title, the business and the four exact figures", async () => {
    renderHome();
    expect(screen.getByRole("heading", { name: "Home", level: 1 })).toBeTruthy();
    expect(await screen.findByText("All businesses")).toBeTruthy();
    const owed = await screen.findByRole("link", { name: /Owed to you/ });
    expect(owed.textContent).toContain("₹5,000.00");
    const overdue = screen.getByRole("link", { name: /Overdue/ });
    expect(overdue.textContent).toContain("₹1,234.56");
    expect(overdue.textContent).toContain("2 invoices, oldest 12 days late");
    const owe = screen.getByRole("link", { name: /You owe/ });
    expect(owe.textContent).toContain("₹2,500.50");
    expect(owe.textContent).toContain("1 overdue, 3 due in 7 days");
    const cash = screen.getByRole("link", { name: /Cash and bank/ });
    expect(cash.textContent).toContain("₹80,516.00");
    expect(within(cash).getByText("HDFC Current")).toBeTruthy();
    expect(cash.textContent).toContain("71,966.00");
  });

  it("leaves an empty account (like the system Bank) off the cash tile and keeps Overdue calm at zero", async () => {
    dash = {
      ...dash,
      receivables: { ok: true, owedPaise: 500000, overduePaise: 0, overdueCount: 0, oldestDaysLate: null },
      cash: { ok: true, totalPaise: 855000, accounts: [{ code: "BANK", name: "Bank", balancePaise: 0 }, { code: "CASH", name: "Cash", balancePaise: 855000 }] },
    };
    renderHome();
    const cash = await screen.findByRole("link", { name: /Cash and bank/ });
    expect(within(cash).queryByText("Bank")).toBeNull();
    expect(within(cash).getByText("Cash")).toBeTruthy();
    expect(cash.textContent).toContain("₹8,550.00");
    const label = within(screen.getByRole("link", { name: /Overdue/ })).getByText("Overdue");
    expect(label.className).not.toContain("text-danger");
  });

  it("opens the reports and the bank page", async () => {
    renderHome();
    await screen.findByRole("link", { name: /Owed to you/ });
    expect(href(/Owed to you/)).toBe("/reports/receivables");
    expect(href(/Overdue/)).toBe("/reports/receivables");
    expect(href(/You owe/)).toBe("/reports/payables");
    expect(href(/Cash and bank/)).toBe("/banking");
  });

  it("carries the chosen business into the report links and the request", async () => {
    localStorage.setItem("bb.businessId", "b1");
    renderHome();
    await screen.findByRole("link", { name: /Owed to you/ });
    expect(href(/Owed to you/)).toBe("/reports/receivables?businessId=b1");
    expect(dashCalls[0]?.searchParams.get("businessId")).toBe("b1");
    expect(await screen.findByText("Main Store")).toBeTruthy();
  });

  it("shows a skeleton per card while loading", () => {
    renderHome();
    expect(screen.getAllByRole("status").length).toBeGreaterThanOrEqual(6);
  });
});

describe("Home failures", () => {
  it("a failed section shows its own message and Retry while the others render", async () => {
    dash = { ...dash, payables: { ok: false, error: "x" } };
    renderHome();
    await screen.findByRole("link", { name: /Owed to you/ });
    const card = screen.getByRole("group", { name: "You owe" });
    expect(within(card).getByRole("alert").textContent).toBe("These figures could not be loaded just now.");
    expect(within(card).getByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.getByRole("link", { name: /Cash and bank/ })).toBeTruthy();
    expect(screen.getByText("Net profit")).toBeTruthy();
    dash = base();
    await userEvent.click(within(card).getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("link", { name: /You owe/ })).toBeTruthy();
  });

  it("a failed request gives every card its own message and Retry", async () => {
    dashFails = true;
    renderHome();
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Retry" })).toHaveLength(6));
    expect(screen.queryByText("Get started")).toBeNull();
  });
});

describe("Needs attention", () => {
  it("says so calmly when every count is zero", async () => {
    renderHome();
    expect(await screen.findByText("Nothing needs your attention.")).toBeTruthy();
  });

  it("lists only rows above zero, each opening its list", async () => {
    dash = {
      ...dash,
      attention: attention({
        overdueInvoices: { count: 1, oldestDaysLate: 1 },
        billsDue: { overdueCount: 0, dueSoonCount: 2 },
        bankToReview: [{ accountCode: "BANK_HDFC", name: "HDFC Current", count: 3 }],
        recurringDueSoon: { count: 4 },
        lowStock: { count: 5 },
      }),
    };
    renderHome();
    const card = await screen.findByRole("region", { name: "Needs attention" });
    const link = (n: string | RegExp): string | null => within(card).getByRole("link", { name: n }).getAttribute("href");
    expect(link("1 invoice is overdue, oldest 1 day late")).toBe("/invoices");
    expect(link("2 bills are due in the next 7 days")).toBe("/bills");
    expect(link("HDFC Current: 3 to review")).toBe("/banking/BANK_HDFC/review");
    expect(link("4 recurring invoices due in the next 7 days")).toBe("/recurring");
    expect(link("5 items are running low")).toBe("/reports/low-stock");
    expect(within(card).queryByText(/draft/)).toBeNull();
    expect(within(card).queryByText(/bills are overdue|bill is overdue/)).toBeNull();
    expect(within(card).queryByText("Nothing needs your attention.")).toBeNull();
  });
});

describe("Profit", () => {
  it("shows net, income, expenses, dates and the report link", async () => {
    renderHome();
    const card = await screen.findByRole("region", { name: "Profit" });
    expect(card.textContent).toContain("₹13,850.00");
    expect(card.textContent).toContain("18,850.00");
    expect(card.textContent).toContain("01/10/2025 to 31/10/2025");
    expect(card.textContent).toContain("Accrual basis");
    expect(within(card).getByRole("link", { name: "View Profit and Loss" }).getAttribute("href")).toBe(
      "/reports/profit-and-loss?fromDate=2025-10-01&toDate=2025-10-31&basis=ACCRUAL",
    );
  });

  it("switching the period asks again with profitPeriod and shows the returned dates", async () => {
    renderHome();
    const card = await screen.findByRole("region", { name: "Profit" });
    expect(dashCalls[0]?.searchParams.get("profitPeriod")).toBe("this-month");
    await userEvent.click(within(card).getByRole("button", { name: "Last month" }));
    await waitFor(() => expect(screen.getByRole("region", { name: "Profit" }).textContent).toContain("01/09/2025 to 30/09/2025"));
    expect(dashCalls.at(-1)?.searchParams.get("profitPeriod")).toBe("last-month");
    expect(screen.getByRole("region", { name: "Profit" }).textContent).toContain("₹7,000.00");
    expect(within(screen.getByRole("region", { name: "Profit" })).getByRole("button", { name: "Last month" }).getAttribute("aria-pressed")).toBe("true");
  });
});

describe("Get started", () => {
  it("a brand-new company sees only Get started, with nothing ticked", async () => {
    dash = { ...dash, isFresh: true };
    customers = [];
    invoices = [];
    banks = [{ code: "CASH", name: "Cash", isSystem: true, active: true, balancePaise: 0 }];
    renderHome();
    const card = await screen.findByRole("region", { name: "Get started" });
    expect(within(card).getByRole("link", { name: "Add a customer" }).getAttribute("href")).toBe("/customers/new");
    expect(within(card).getByRole("link", { name: "Create your first invoice" }).getAttribute("href")).toBe("/invoices/new");
    expect(within(card).getByRole("link", { name: "Set up your bank account" }).getAttribute("href")).toBe("/banking/accounts/new");
    expect(within(card).queryByText("Done")).toBeNull();
    expect(screen.queryByRole("link", { name: /Owed to you/ })).toBeNull();
    expect(screen.queryByRole("region", { name: "Profit" })).toBeNull();
  });

  it("ticks follow the lists: a customer and a bank account, no invoice", async () => {
    dash = { ...dash, isFresh: true };
    invoices = [];
    renderHome();
    const card = await screen.findByRole("region", { name: "Get started" });
    await waitFor(() => expect(within(card).getAllByText("Done")).toHaveLength(2));
    const items = within(card).getAllByRole("listitem");
    expect(within(items[0]!).queryByText("Done")).not.toBeNull();
    expect(within(items[1]!).queryByText("Done")).toBeNull();
    expect(within(items[2]!).queryByText("Done")).not.toBeNull();
  });

  it("a draft or a quotation does not tick 'Create your first invoice'; an issued one does", async () => {
    dash = { ...dash, isFresh: true };
    invoices = [{ id: "d1", status: "DRAFT" }, { id: "q1", status: "QUOTATION" }];
    renderHome();
    const card = await screen.findByRole("region", { name: "Get started" });
    await waitFor(() => expect(within(card).getAllByText("Done")).toHaveLength(2));
    expect(within(within(card).getAllByRole("listitem")[1]!).queryByText("Done")).toBeNull();
    cleanup();
    invoices = [{ id: "d1", status: "DRAFT" }, { id: "i2", status: "ISSUED" }];
    renderHome();
    const again = await screen.findByRole("region", { name: "Get started" });
    await waitFor(() => expect(within(within(again).getAllByRole("listitem")[1]!).queryByText("Done")).not.toBeNull());
  });

  it("after posting, the normal home shows with Get started on top until all three are done", async () => {
    invoices = [];
    renderHome();
    expect(await screen.findByRole("region", { name: "Get started" })).toBeTruthy();
    expect(await screen.findByRole("link", { name: /Owed to you/ })).toBeTruthy();
  });

  it("is gone once all three are done", async () => {
    renderHome();
    await screen.findByRole("link", { name: /Owed to you/ });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("region", { name: "Get started" })).toBeNull();
  });
});
