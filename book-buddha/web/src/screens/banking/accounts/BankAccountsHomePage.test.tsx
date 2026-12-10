// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { BankAccountsHomePage } from "./BankAccountsHomePage.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const acct = (code: string, name: string, balancePaise: number, over: Record<string, unknown> = {}) => ({
  code, name, type: "ASSET", kind: "CURRENT", bankName: null, active: true, isSystem: false, balancePaise, ...over,
});
const recon = (accountCode: string, status: string, statementEndDate: string, statementEndingBalancePaise: number) => ({
  id: `r-${accountCode}-${statementEndDate}`, accountCode, statementEndDate, statementEndingBalancePaise, status,
});
const line = (id: string) => ({ line: { id, status: "FOR_REVIEW" }, links: [], suggestion: null });

let accounts: unknown[] | { status: number };
let recons: Record<string, unknown[]>;
let lines: Record<string, unknown[]>;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  accounts = [acct("HDFC", "HDFC Current", 7196600), acct("SBI", "SBI Savings", 150000, { kind: "SAVINGS" }), acct("OLD", "Closed account", 100, { active: false })];
  recons = {
    HDFC: [recon("HDFC", "IN_PROGRESS", "2025-11-30", 9000000), recon("HDFC", "FINISHED", "2025-10-31", 7196600), recon("HDFC", "FINISHED", "2025-09-30", 100)],
    SBI: [recon("SBI", "UNDONE", "2025-10-31", 5)],
  };
  lines = { HDFC: [line("l1"), line("l2"), line("l3")], SBI: [] };
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const u = new URL(url, "http://x");
    const code = u.searchParams.get("accountCode") ?? "";
    if (u.pathname === "/api/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (u.pathname === "/api/businesses") return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (u.pathname === "/api/bank-accounts") return Array.isArray(accounts) ? json({ bankAccounts: accounts }) : json({ error: "boom" }, accounts.status);
    if (u.pathname === "/api/reconciliations") return json(recons[code] ?? []);
    if (u.pathname === "/api/bank-feed/lines") return json({ lines: lines[code] ?? [] });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/banking"]}>
        <BusinessProvider>
          <Routes>
            <Route path="/banking" element={<BankAccountsHomePage />} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const card = (name: string): HTMLElement => screen.getByRole("article", { name });

describe("Bank accounts home", () => {
  it("shows one card per active bank account under the business name", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "HDFC Current" });
    expect(screen.getByRole("heading", { name: "Bank accounts", level: 1 })).toBeTruthy();
    expect(await screen.findByText("Main Store")).toBeTruthy();
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.getByRole("heading", { name: "SBI Savings" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Closed account" })).toBeNull();
  });

  it("has an Add bank account button and an Edit link on each card", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "HDFC Current" });
    expect(screen.getByRole("link", { name: "Add bank account" }).getAttribute("href")).toBe("/banking/accounts/new");
    expect(within(card("HDFC Current")).getByRole("link", { name: "Edit" }).getAttribute("href")).toBe("/banking/accounts/HDFC/edit");
    expect(within(card("SBI Savings")).getByRole("link", { name: "Edit" }).getAttribute("href")).toBe("/banking/accounts/SBI/edit");
  });

  it("keeps inactive accounts in a collapsed section with an Edit link, and none for a built-in account", async () => {
    accounts = [acct("BANK", "Bank", 0, { kind: null, isSystem: true }), acct("OLD", "Closed account", 100, { active: false })];
    renderPage();
    await screen.findByText("Inactive accounts (1)");
    const section = screen.getByRole("list", { name: "Inactive accounts", hidden: true });
    expect(within(section).getByRole("link", { name: "Edit Closed account", hidden: true }).getAttribute("href")).toBe("/banking/accounts/OLD/edit");
    expect(within(card("Bank")).queryByRole("link", { name: "Edit" })).toBeNull();
  });

  it("shows the server's books balance on the card", async () => {
    renderPage();
    await screen.findByRole("heading", { name: "HDFC Current" });
    const c = card("HDFC Current");
    expect(within(c).getByText("In your books")).toBeTruthy();
    expect(within(c).getByText("71,966.00")).toBeTruthy();
    expect(within(card("SBI Savings")).getByText("1,500.00")).toBeTruthy();
  });

  it("shows the last FINISHED reconciliation, or says it has not been reconciled yet", async () => {
    renderPage();
    const c = await screen.findByRole("article", { name: "HDFC Current" });
    await within(c).findByText(/Last reconciled/);
    expect(c.textContent).toContain("Last reconciled");
    expect(c.textContent).toContain("71,966.00 on 31/10/25");
    // SBI has only an undone one: that does not count.
    expect(await within(card("SBI Savings")).findByText("Not reconciled yet")).toBeTruthy();
  });

  it("counts the lines waiting for review", async () => {
    renderPage();
    const c = await screen.findByRole("article", { name: "HDFC Current" });
    expect(await within(c).findByText("3 to review")).toBeTruthy();
    expect(await within(card("SBI Savings")).findByText("Nothing to review")).toBeTruthy();
  });

  it("links the four actions to the account's pages", async () => {
    renderPage();
    const c = await screen.findByRole("article", { name: "HDFC Current" });
    const href = (name: string): string | null => within(c).getByRole("link", { name }).getAttribute("href");
    expect(href("Import statement")).toBe("/banking/HDFC/import");
    expect(href("Review")).toBe("/banking/HDFC/review");
    expect(href("Register")).toBe("/banking/HDFC/register");
    expect(href("Reconcile")).toBe("/banking/HDFC/reconcile");
  });

  it("explains itself when there are no bank accounts", async () => {
    accounts = [acct("OLD", "Closed account", 0, { active: false })];
    renderPage();
    await screen.findByRole("heading", { name: "No bank accounts yet" });
    expect(screen.queryByRole("article")).toBeNull();
    expect(screen.getByRole("link", { name: "Add a bank account" }).getAttribute("href")).toBe("/banking/accounts/new");
  });

  it("shows a plain error with a way to try again when the accounts cannot be read", async () => {
    accounts = { status: 500 };
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load your bank accounts");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeTruthy();
  });
});
