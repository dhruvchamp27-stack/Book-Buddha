// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { AccountRegister, RegisterRow } from "./api.js";
import { BankRegisterPage } from "./BankRegisterPage.js";

function row(over: Partial<RegisterRow> & Pick<RegisterRow, "journalLineId" | "sourceType" | "sourceId" | "description">): RegisterRow {
  return {
    journalEntryId: `je-${over.journalLineId}`,
    entryDate: "2025-10-01",
    businessId: "b1",
    isReversal: false,
    inPaise: 0,
    outPaise: 0,
    runningBalancePaise: 0,
    reconciliationStatus: null,
    document: null,
    ...over,
  };
}

// Hand-worked: 10,000.00 in, then 66,966.00 in, then 5,000.00 out, so the server's balances are 10,000 / 76,966 / 71,966.
const REGISTER: AccountRegister = {
  account: { code: "HDFC", name: "HDFC Bank", type: "ASSET", role: "BANK" },
  openingBalancePaise: 0,
  closingBalancePaise: 7196600,
  rows: [
    row({ journalLineId: 1, sourceType: "INVOICE", sourceId: "inv-1", description: "Payment for invoice INV-001", entryDate: "2025-10-01", inPaise: 1000000, runningBalancePaise: 1000000, reconciliationStatus: "R", document: { kind: "INVOICE", id: "inv-1", number: "INV-001/25-26", partyName: "Raman Books" } }),
    row({ journalLineId: 2, sourceType: "MONEY_VOUCHER", sourceId: "mv1", description: "Receipt voucher RV-0001", entryDate: "2025-10-05", inPaise: 6696600, runningBalancePaise: 7696600, document: { kind: "VOUCHER", id: "mv-1", number: "RV-0001/25-26", partyName: null } }),
    row({ journalLineId: 3, sourceType: "PURCHASE_BILL", sourceId: "bill1", description: "Purchase bill PB-001", entryDate: "2025-10-09", outPaise: 500000, runningBalancePaise: 7196600, reconciliationStatus: "C", document: { kind: "PURCHASE_BILL", id: "bill-1", number: "PB-001/25-26", partyName: "Om Publishers" } }),
    row({ journalLineId: 4, sourceType: "STOCK_MOVEMENT", sourceId: "", description: "Stock written off", entryDate: "2025-10-10", runningBalancePaise: 7196600 }),
  ],
};

let register: unknown;
let registerStatus: number;
let hang: boolean;
let calls: string[];

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const registerCalls = (): string[] => calls.filter((u) => u.includes("/register"));

beforeEach(() => {
  localStorage.clear();
  calls = [];
  register = REGISTER;
  registerStatus = 200;
  hang = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      calls.push(url);
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }, { id: "b2", companyId: "co1", name: "Book Fair" }]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2025-11-24", source: "system" });
      if (url.includes("/register")) {
        if (hang) return new Promise<Response>(() => undefined);
        return json(registerStatus === 200 ? register : { message: "boom" }, registerStatus);
      }
      return json({}, 404);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function Where(): null {
  const loc = useLocation();
  (globalThis as { __where?: string }).__where = loc.pathname;
  return null;
}
const where = (): string => (globalThis as { __where?: string }).__where ?? "";

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/banking/HDFC/register"]}>
        <BusinessProvider>
          <Where />
          <Routes>
            <Route path="/banking/:code/register" element={<BankRegisterPage />} />
            <Route path="*" element={<p>elsewhere</p>} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const ready = async (): Promise<void> => {
  await screen.findByRole("heading", { name: "HDFC Bank" });
  await screen.findByText("Receipt voucher RV-0001", { selector: "td span" });
};
const entryRows = (): HTMLElement[] => screen.getAllByRole("row").filter((r) => r.getAttribute("data-row") === "entry");
const cellsOf = (r: HTMLElement): string[] => within(r).getAllByRole("cell").map((c) => c.textContent ?? "");

describe("Bank register: the table", () => {
  it("shows money out and money in in separate columns with the server's running balance", async () => {
    renderPage();
    await ready();
    const rows = entryRows();
    expect(rows).toHaveLength(4);
    // Date, Type, No., Party, Memo, Money out, Money in, Cleared, Balance
    const [date, type, no, party, , out, inn, , balance] = cellsOf(rows[0]!);
    expect([date, type, no, party, out, inn, balance]).toEqual(["01/10/25", "Invoice payment", "INV-001/25-26", "Raman Books", "", "10,000.00", "10,000.00"]);
    const second = cellsOf(rows[1]!);
    expect([second[1], second[2], second[3], second[5], second[6], second[8]]).toEqual(["Receipt voucher", "RV-0001/25-26", "—", "", "66,966.00", "76,966.00"]);
    const third = cellsOf(rows[2]!);
    expect([third[1], third[2], third[3], third[5], third[6], third[8]]).toEqual(["Bill", "PB-001/25-26", "Om Publishers", "5,000.00", "", "71,966.00"]);
    const fourth = cellsOf(rows[3]!);
    expect([fourth[2], fourth[3]]).toEqual(["—", "—"]);
    expect(within(rows[3]!).queryByRole("link")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Cleared" }).textContent).toBe("Cleared");
    expect(screen.getByRole("columnheader", { name: "Party" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Money out (₹)" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Money in (₹)" })).toBeTruthy();
    expect(screen.getByRole("table").querySelector("caption")?.textContent).toContain("HDFC Bank");
  });

  it("shows the server's ending balance large at the top", async () => {
    renderPage();
    await ready();
    expect(screen.getByText("Ending balance")).toBeTruthy();
    expect(screen.getByTestId("ending-balance").textContent).toContain("71,966.00");
  });

  it("ticks reconciled entries and marks ones ticked in an open reconciliation", async () => {
    renderPage();
    await ready();
    const rows = entryRows();
    expect(within(rows[0]!).getByRole("img", { name: "Reconciled" })).toBeTruthy();
    expect(within(rows[1]!).queryByRole("img")).toBeNull();
    expect(within(rows[2]!).getByRole("img", { name: "Ticked, reconciliation not finished" })).toBeTruthy();
  });

  it("shows the opening balance row from the server when a from date is chosen", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    register = { ...REGISTER, openingBalancePaise: 250000 };
    await user.type(screen.getByLabelText("From"), "01/10/25");
    await user.tab();
    const opening = await screen.findByText("Opening balance");
    expect(opening.closest("tr")?.textContent).toContain("2,500.00");
  });
});

describe("Bank register: header and links", () => {
  it("links back to Bank accounts and to Review and Reconcile of this account", async () => {
    renderPage();
    await ready();
    expect(screen.getByRole("link", { name: "Bank accounts" }).getAttribute("href")).toBe("/banking");
    expect(screen.getByRole("link", { name: "Review" }).getAttribute("href")).toBe("/banking/HDFC/review");
    expect(screen.getByRole("link", { name: "Reconcile" }).getAttribute("href")).toBe("/banking/HDFC/reconcile");
  });

  it("opens an invoice from its row and a bill from its number", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(within(entryRows()[0]!).getByText("Invoice payment"));
    expect(where()).toBe("/invoices/inv-1");
  });

  it("opens the bill from its No. link", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    const link = screen.getByRole("link", { name: "Open Bill PB-001/25-26" });
    expect(link.getAttribute("href")).toBe("/bills/bill-1");
    await user.click(link);
    expect(where()).toBe("/bills/bill-1");
  });

  it("links the invoice number to the invoice and the voucher number to the voucher", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    const inv = within(entryRows()[0]!).getByRole("link", { name: "Open Invoice payment INV-001/25-26" });
    expect(inv.getAttribute("href")).toBe("/invoices/inv-1");
    const voucher = within(entryRows()[1]!).getByRole("link", { name: "Open Receipt voucher RV-0001/25-26" });
    expect(voucher.getAttribute("href")).toBe("/banking/vouchers/mv-1");
    await user.click(voucher);
    expect(where()).toBe("/banking/vouchers/mv-1");
  });

  it("does nothing on click for an entry with no document", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(entryRows()[3]!);
    expect(where()).toBe("/banking/HDFC/register");
  });

  it("has no edit or delete controls", async () => {
    renderPage();
    await ready();
    expect(screen.queryAllByRole("button", { name: /edit|delete|remove|cancel|save/i })).toHaveLength(0);
    expect(screen.queryAllByRole("textbox", { name: /amount|memo|no\./i })).toHaveLength(0);
    expect(screen.getAllByRole("link").map((l) => l.textContent)).toEqual(expect.arrayContaining(["Review", "Reconcile"]));
  });
});

describe("Bank register: filters", () => {
  it("asks the server with just the company at first", async () => {
    renderPage();
    await ready();
    expect(registerCalls()[0]).toBe("/api/bank-accounts/HDFC/register?companyId=co1");
  });

  it("sends the from and to dates when they are typed", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.type(screen.getByLabelText("From"), "01/10/25");
    await user.tab();
    await user.type(screen.getByLabelText("To"), "31/10/25");
    await user.tab();
    await waitFor(() => expect(registerCalls().some((u) => u.includes("fromDate=2025-10-01") && u.includes("toDate=2025-10-31"))).toBe(true));
  });

  it("sends the business when one is chosen", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await screen.findByRole("option", { name: "Book Fair" });
    expect(screen.getByLabelText("Business").getAttribute("data-slot")).toBe("select");
    await user.selectOptions(screen.getByLabelText("Business"), "b2");
    await waitFor(() => expect(registerCalls().some((u) => u.includes("businessId=b2"))).toBe(true));
  });

  it("does not ask the server when the from date is after the to date, and says so", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.type(screen.getByLabelText("From"), "31/10/25");
    await user.tab();
    const before = registerCalls().length;
    await user.type(screen.getByLabelText("To"), "01/10/25");
    await user.tab();
    expect((await screen.findByRole("alert")).textContent).toContain("from date is after the to date");
    expect(registerCalls().filter((u) => u.includes("fromDate=2025-10-31") && u.includes("toDate=2025-10-01"))).toHaveLength(0);
    expect(registerCalls().length).toBeGreaterThanOrEqual(before);
  });

  it("says when the filters match nothing and clears them", async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    register = { ...REGISTER, rows: [], closingBalancePaise: 0 };
    await user.selectOptions(screen.getByLabelText("Business"), "b2");
    expect(await screen.findByText("No entries match these filters.")).toBeTruthy();
    register = REGISTER;
    fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    await ready();
  });
});

describe("Bank register: states", () => {
  it("shows a loading state while the register is read", async () => {
    hang = true;
    renderPage();
    expect(await screen.findByRole("status")).toBeTruthy();
    expect(screen.getByText("Loading the register")).toBeTruthy();
  });

  it("shows a friendly empty state when there are no entries at all", async () => {
    register = { ...REGISTER, rows: [], closingBalancePaise: 0 };
    renderPage();
    expect(await screen.findByText(/No entries yet/)).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("shows an error with fixed words and lets the person try again", async () => {
    registerStatus = 500;
    const user = userEvent.setup();
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Couldn't load this register");
    expect(alert.textContent).not.toContain("boom");
    registerStatus = 200;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await ready();
  });
});
