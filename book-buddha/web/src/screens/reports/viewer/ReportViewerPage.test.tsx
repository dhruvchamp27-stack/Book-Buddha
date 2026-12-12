// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { presetPeriod } from "./periods.js";
import { ReportViewerPage } from "./ReportViewerPage.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const PNL = {
  income: [{ account: "4000", debitPaise: 0, creditPaise: 5000000, balancePaise: -5000000 }, { account: "4100", debitPaise: 0, creditPaise: 0, balancePaise: 0 }],
  expenses: [{ account: "5100", debitPaise: 3615000, creditPaise: 0, balancePaise: 3615000 }],
  totalIncomePaise: 5000000,
  totalExpensesPaise: 3615000,
  netProfitPaise: 1385000,
  basis: "ACCRUAL",
};

let urls: string[];
let pdfCheck: { ok: boolean; count: number; samples: unknown[] };

beforeEach(() => {
  localStorage.clear();
  urls = [];
  pdfCheck = { ok: true, count: 0, samples: [] };
  Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    urls.push(url);
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/settings/today")) return json({ today: "2025-10-31", source: "test" });
    if (url.startsWith("/api/accounts")) return json([{ code: "4000", name: "Sales", type: "INCOME", companyId: null, role: null, parentCode: null, active: true, system: true }, { code: "5100", name: "Rent", type: "EXPENSE", companyId: null, role: null, parentCode: null, active: true, system: true }]);
    if (url.startsWith("/api/projects")) return json([]);
    if (url.startsWith("/api/customers")) return json([{ id: "c1", name: "Asha Traders", active: true }, { id: "c2", name: "Bharat Books", active: true }]);
    if (url.startsWith("/api/suppliers")) return json([{ id: "s1", name: "Paper Mill", active: true }]);
    if (url.startsWith("/api/items")) return json([{ id: "i1", name: "Notebook A5", unit: "pcs", active: true }]);
    if (url.startsWith("/api/reports/sales-by-customer")) return json({ rows: [], totals: { invoicedPaise: 0, creditNotesPaise: 0, netSalesPaise: 0, invoiceCount: 0, creditNoteCount: 0 } });
    if (url.startsWith("/api/reports/sales-by-item")) return json([]);
    if (url.startsWith("/api/reports/profit-and-loss")) return json(PNL);
    if (url.includes("/pdf-check")) return json(pdfCheck);
    if (url.startsWith("/api/exports/")) return new Response("data", { status: 200, headers: { "content-disposition": 'attachment; filename="profit-and-loss.pdf"' } });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderAt(path: string): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/reports/:key" element={<><Link to="/reports/sales-by-item">go to sales by item</Link><ReportViewerPage /></>} />
          </Routes>
        </MemoryRouter>
      </BusinessProvider>
    </QueryClientProvider>,
  );
}

const pnlUrls = (): URLSearchParams[] => urls.filter((u) => u.startsWith("/api/reports/profit-and-loss")).map((u) => new URL(u, "http://x").searchParams);

describe("Report viewer", () => {
  it("shows the server's totals and account names, with a back link and the accrual footer", async () => {
    renderAt("/reports/profit-and-loss");
    // Waits generously: the figures, the account names and "today" (footer) come from three separate calls, which can
    // land a moment apart when the whole suite runs at once.
    expect(await screen.findByText("Sales", {}, { timeout: 5000 })).toBeTruthy();
    expect(await screen.findByText("Rent", {}, { timeout: 5000 })).toBeTruthy();
    const net = screen.getByRole("row", { name: /Net profit/ });
    expect(net.textContent).toContain("₹ 13,850.00");
    expect(screen.getByText("Total for Income").closest("tr")?.textContent).toContain("₹ 50,000.00");
    expect(screen.getByRole("link", { name: /Back to reports/ }).getAttribute("href")).toBe("/reports");
    expect(await screen.findByText(/Accrual basis · prepared 31 Oct 2025/, {}, { timeout: 5000 })).toBeTruthy();
    // account rows carry no rupee sign
    expect(screen.getByText("Sales").closest("tr")?.textContent).not.toContain("₹");
    // Income is a credit balance (negative from the server) and is shown as a plain positive figure, never in brackets.
    expect(screen.getByText("Sales").closest("tr")?.textContent).toContain("50,000.00");
    expect(screen.getByText("Sales").closest("tr")?.textContent).not.toContain("(");
  });

  it("Customize > Show rows 'Non-zero' hides zero rows without refetching", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    expect(screen.getByText("4100")).toBeTruthy();
    const before = pnlUrls().length;
    expect(screen.queryByRole("checkbox", { name: "Show non-zero only" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Customize" }));
    await user.click(screen.getByRole("radio", { name: "Non-zero" }));
    await user.click(screen.getByRole("button", { name: "Apply changes" }));
    expect(screen.queryByText("4100")).toBeNull();
    expect(pnlUrls().length).toBe(before);
  });

  it("the Cash toggle refetches with basis=CASH", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    expect(pnlUrls().at(-1)?.get("basis")).toBe("ACCRUAL");
    await user.click(screen.getByRole("button", { name: "Cash" }));
    await waitFor(() => expect(pnlUrls().some((p) => p.get("basis") === "CASH")).toBe(true));
    expect(await screen.findByText(/Cash basis · prepared/)).toBeTruthy();
  });

  it("'This financial year' asks for 2025-04-01 to 2026-03-31 when today is 2025-10-31", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    await user.selectOptions(screen.getByLabelText("Period"), "This financial year");
    await waitFor(() => expect(pnlUrls().some((p) => p.get("fromDate") === "2025-04-01" && p.get("toDate") === "2026-03-31")).toBe(true));
    expect(presetPeriod("last-fy", "2025-10-31")).toEqual({ from: "2024-04-01", to: "2025-03-31" });
    expect(presetPeriod("this-fy", "2026-02-10")).toEqual({ from: "2025-04-01", to: "2026-03-31" });
    expect(presetPeriod("this-quarter", "2025-10-31")).toEqual({ from: "2025-10-01", to: "2025-12-31" });
    expect(presetPeriod("last-month", "2026-01-15")).toEqual({ from: "2025-12-01", to: "2025-12-31" });
  });

  it("PDF export warns about characters that print as '?' and waits for Continue", async () => {
    const user = userEvent.setup();
    pdfCheck = { ok: false, count: 1, samples: [{ column: "Account", row: 2, text: "આશા", characters: ["આ"] }] };
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "PDF" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/આશા/)).toBeTruthy();
    expect(urls.some((u) => u.startsWith("/api/exports/profit-and-loss/pdf-check"))).toBe(true);
    expect(urls.filter((u) => u.startsWith("/api/exports/") && !u.includes("/pdf-check"))).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(urls.filter((u) => u.startsWith("/api/exports/") && !u.includes("/pdf-check"))).toHaveLength(1));
    const sent = new URL(urls.filter((u) => u.startsWith("/api/exports/") && !u.includes("/pdf-check"))[0] ?? "", "http://x").searchParams;
    expect(sent.get("format")).toBe("pdf");
    expect(sent.get("basis")).toBe("ACCRUAL");
  });

  it("Cancel on the warning downloads nothing", async () => {
    const user = userEvent.setup();
    pdfCheck = { ok: false, count: 1, samples: [] };
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "PDF" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Cancel" }));
    expect(urls.filter((u) => u.startsWith("/api/exports/") && !u.includes("/pdf-check"))).toHaveLength(0);
  });

  it("a report the server cannot export yet has its Export items switched off", async () => {
    // Every catalogue report now has a renderer (9.3-9.6); "Sales by Business" has no server export dataset (9.0b).
    const user = userEvent.setup();
    renderAt("/reports/sales-by-business");
    await user.click(await screen.findByRole("button", { name: /Export/ }));
    expect(screen.getByRole("menuitem", { name: "Excel" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("menuitem", { name: "PDF" }).getAttribute("aria-disabled")).toBe("true");
  });

  it("picking a customer refetches sales by customer with customerId, carries into Export, and resets on another report", async () => {
    const user = userEvent.setup();
    renderAt("/reports/sales-by-customer");
    const picker = await screen.findByLabelText("Customer");
    await screen.findByRole("option", { name: "Bharat Books" });
    expect(screen.queryByLabelText("Item")).toBeNull(); // this route takes no item
    expect(screen.queryByLabelText("Supplier")).toBeNull();
    const salesUrls = (): URLSearchParams[] => urls.filter((u) => u.startsWith("/api/reports/sales-by-customer")).map((u) => new URL(u, "http://x").searchParams);
    expect(salesUrls().every((p) => !p.has("customerId"))).toBe(true);
    await user.selectOptions(picker, "c2");
    await waitFor(() => expect(salesUrls().some((p) => p.get("customerId") === "c2")).toBe(true));
    await user.click(screen.getByRole("button", { name: /Export/ }));
    await user.click(screen.getByRole("menuitem", { name: "Excel" }));
    await waitFor(() => expect(urls.some((u) => u.startsWith("/api/exports/sales-by-customer") && u.includes("customerId=c2"))).toBe(true));
    // Another report starts with every filter cleared.
    await user.click(screen.getByRole("link", { name: "go to sales by item" }));
    const customer = (await screen.findByLabelText("Customer")) as HTMLSelectElement;
    expect(await screen.findByLabelText("Item")).toBeTruthy();
    expect(customer.value).toBe("");
  });

  it("Refresh fetches the report again", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    const before = pnlUrls().length;
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(pnlUrls().length).toBe(before + 1));
  });

  it("Send by email and Send as message say 'Coming soon' and send nothing", async () => {
    const user = userEvent.setup();
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    const before = urls.length;
    for (const name of ["Send by email", "Send as message"]) {
      const button = screen.getByRole("button", { name });
      expect(button.getAttribute("aria-disabled")).toBe("true");
      await user.hover(button);
      expect((await screen.findAllByText("Coming soon")).length).toBeGreaterThan(0);
      await user.click(button);
      await user.unhover(button);
    }
    expect(urls.length).toBe(before);
  });

  it("the toolbar has Refresh, Email, Message, Print and Export icon buttons in that order", async () => {
    renderAt("/reports/profit-and-loss");
    await screen.findByText("Sales");
    const names = ["Refresh", "Send by email", "Send as message", "Print", "Export"];
    const buttons = names.map((name) => screen.getByRole("button", { name }));
    for (let i = 1; i < buttons.length; i++) {
      expect(buttons[i - 1]?.compareDocumentPosition(buttons[i] as Node) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    }
  });

  it("shows a plain error with Retry when the report fails", async () => {
    const user = userEvent.setup();
    const original = globalThis.fetch;
    let fail = true;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (fail && url.startsWith("/api/reports/profit-and-loss")) return json({ message: "Something broke." }, 500);
      return original(url, init);
    }));
    renderAt("/reports/profit-and-loss");
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Retry");
    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Sales")).toBeTruthy();
  });
});
