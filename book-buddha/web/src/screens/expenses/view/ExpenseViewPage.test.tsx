// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { ExpenseRecord } from "../api.js";
import { ExpenseViewPage } from "./ExpenseViewPage.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function make(over: Partial<ExpenseRecord> = {}): ExpenseRecord {
  return {
    id: "e1", businessId: "b1", supplierId: "s1", categoryId: "cat1", number: "EXP-001", expenseDate: "2025-10-22", description: "Fair stall rent",
    amountPaise: 200000, taxType: "CGST_SGST", taxRateBasisPoints: 1800, paymentAccount: "PAYABLES", status: "FINALIZED", taxPaise: 36000,
    roundOffPaise: 0, totalPaise: 236000, paidPaise: 100000, projectId: "f1", moneyAccount: "CASH", paymentMode: null, paymentReference: null,
    beforeOpening: false, cancellationReason: null, ...over,
  };
}
let expense: ExpenseRecord;
/** Set to make the fake server send a balance that is NOT total minus paid. */
let balanceOverride: number | null;
let cancelResult: { status: number; body: unknown };
let finalizeResult: { status: number; body: unknown };
let calls: Array<{ method: string; url: string; body?: unknown }>;

beforeEach(() => {
  localStorage.clear();
  calls = [];
  expense = make();
  balanceOverride = null;
  cancelResult = { status: 200, body: { reversalEntry: {} } };
  finalizeResult = { status: 200, body: { journalEntry: {} } };
  toast.success.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url, ...(init?.body !== undefined ? { body: JSON.parse(String(init.body)) } : {}) });
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/suppliers")) return json([{ id: "s1", name: "Om Publishers" }]);
    if (url.startsWith("/api/expense-categories")) return json([{ id: "cat1", name: "Rent" }]);
    if (url.startsWith("/api/projects")) return json([{ id: "f1", name: "Book fair Oct" }]);
    if (url.startsWith("/api/bank-accounts")) return json({ bankAccounts: [{ code: "HDFC", name: "HDFC Current" }] });
    if (url.startsWith("/api/payment-modes")) return json({ paymentModes: [{ code: "UPI", label: "UPI" }] });
    if (url.startsWith("/api/supplier-payments")) return json([{ id: "p1", amountPaise: 100000, paidAt: "2025-10-25", cancelledAt: null, moneyAccount: "HDFC", paymentMode: "UPI", paymentReference: "U1" }]);
    if (url.startsWith("/api/attachments")) return json([]);
    if (url.startsWith("/api/audit-events")) return json([{ action: "expense.finalized", entityId: "e1", occurredAt: "2025-10-22T09:30:00.000Z" }]);
    if (url === "/api/expenses/e1/cancel") return json(cancelResult.body, cancelResult.status);
    if (url === "/api/expenses/e1/finalize") return json(finalizeResult.body, finalizeResult.status);
    if (url === "/api/expenses/e1/totals") {
      const owed = expense.status === "FINALIZED" && expense.paymentAccount === "PAYABLES";
      return json({ paidPaise: expense.paidPaise, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: balanceOverride ?? (owed ? expense.totalPaise - expense.paidPaise : 0) });
    }
    if (url === "/api/expenses/e1") return json(expense);
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPage(state?: unknown): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[{ pathname: "/expenses/e1", state }]}>
        <BusinessProvider>
          <Routes>
            <Route path="/expenses/:id" element={<ExpenseViewPage />} />
            <Route path="/expenses" element={<p>Expense list page</p>} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const loaded = (): Promise<HTMLElement> => screen.findByRole("heading", { name: "EXP-001" });

describe("Expense view", () => {
  it("leads back to the Expenses list (11.3)", async () => {
    renderPage();
    await loaded();
    expect(screen.getByRole("link", { name: "Expenses" }).getAttribute("href")).toBe("/expenses");
  });

  it("shows the document and the rail with the server's total, paid and balance, and a Pay button that says it is coming next", async () => {
    renderPage();
    await loaded();
    const doc = screen.getByRole("article");
    expect(within(doc).getByText("Fair stall rent")).toBeTruthy();
    expect(await within(doc).findByText("Om Publishers")).toBeTruthy();
    expect(await within(doc).findByText("Book fair Oct")).toBeTruthy();
    const totals = within(doc).getByRole("region", { name: "Totals" });
    expect(totals.textContent).toContain("2,360.00");
    expect(totals.textContent).toContain("GST 18% (CGST + SGST)360.00");
    const rail = screen.getByRole("complementary", { name: "Expense actions" });
    expect(rail.textContent).toContain("Paid1,000.00");
    expect(rail.textContent).toContain("Balance1,360.00");
    expect(within(rail).getByRole("button", { name: "Pay" }).hasAttribute("disabled")).toBe(true);
    expect(within(rail).getByRole("button", { name: "Print" })).toBeTruthy();
    expect(within(rail).getByRole("button", { name: "Cancel expense…" })).toBeTruthy();
  });

  it("shows the server's balance even when it differs from total minus paid", async () => {
    balanceOverride = 555500; // 2,360.00 total less 1,000.00 paid would be 1,360.00
    renderPage();
    await loaded();
    const rail = screen.getByRole("complementary", { name: "Expense actions" });
    expect(rail.textContent).toContain("Balance5,555.00");
    expect(rail.textContent).not.toContain("1,360.00");
  });

  it("lists payments, attachments and history in tabs", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    expect(await screen.findByRole("tab", { name: "Payments (1)" })).toBeTruthy();
    expect(await screen.findByText("HDFC Current")).toBeTruthy();
    expect(calls.some((c) => c.url === "/api/supplier-payments?expenseId=e1")).toBe(true);
    await user.click(screen.getByRole("tab", { name: "History" }));
    expect(await screen.findByText("Expense finalized")).toBeTruthy();
    expect(calls.some((c) => c.url === "/api/audit-events?entityId=e1")).toBe(true);
    await user.click(screen.getByRole("tab", { name: /^Attachments/ }));
    expect(calls.some((c) => c.url.startsWith("/api/attachments?entityType=EXPENSE&entityId=e1"))).toBe(true);
  });

  it("offers the receipt drop right after posting", async () => {
    renderPage({ posted: "EXP-001" });
    await loaded();
    const posted = screen.getByRole("region", { name: "Posted" });
    expect(posted.textContent).toContain("EXP-001 is posted.");
    expect(posted.querySelector("input[type=file]")).not.toBeNull();
  });

  it("a paid-now expense shows paid in full and no Pay button", async () => {
    expense = make({ paymentAccount: "CASH", paidPaise: 0 });
    renderPage();
    await loaded();
    const rail = screen.getByRole("complementary", { name: "Expense actions" });
    expect(rail.textContent).toContain("Paid2,360.00");
    expect(rail.textContent).toContain("Balance0.00");
    expect(within(rail).queryByRole("button", { name: "Pay" })).toBeNull();
  });

  it("Cancel asks first, sends the optional reason, then names the number", async () => {
    const user = userEvent.setup();
    expense = make({ paymentAccount: "CASH", paidPaise: 0 });
    renderPage();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Cancel expense…" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason (optional)"), "wrong party");
    await user.click(within(dialog).getByRole("button", { name: "Cancel expense" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("EXP-001 cancelled. A reversal was posted."));
    expect(calls.find((c) => c.url === "/api/expenses/e1/cancel")?.body).toEqual({ reason: "wrong party" });
  });

  it("shows the server's refusal inside the dialog and nothing else changes", async () => {
    const user = userEvent.setup();
    cancelResult = { status: 400, body: { error: "An expense with recorded supplier payments cannot be cancelled." } };
    renderPage();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Cancel expense…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel expense" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("An expense with recorded supplier payments cannot be cancelled.");
    expect(calls.find((c) => c.url === "/api/expenses/e1/cancel")?.body).toEqual({});
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("a draft offers Post (and no Cancel); a cancelled expense offers neither", async () => {
    expense = make({ status: "DRAFT", paidPaise: 0 });
    renderPage();
    await loaded();
    expect(screen.getByRole("button", { name: "Post" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Cancel expense/ })).toBeNull();
    cleanup();
    expense = make({ status: "CANCELLED", cancellationReason: "wrong party" });
    renderPage();
    await loaded();
    expect(screen.queryByRole("button", { name: "Post" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Cancel expense/ })).toBeNull();
    expect(screen.getByText(/Reason: wrong party/)).toBeTruthy();
  });

  it("says plainly when the expense is not found", async () => {
    expense = undefined as unknown as ExpenseRecord;
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "not found" }, 400)));
    renderPage();
    expect(await screen.findByText("This expense was not found.")).toBeTruthy();
  });
});
