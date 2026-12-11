// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { ProjectRecord } from "../api.js";
import { ProjectPage } from "./ProjectPage.js";

interface Call {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
}
let calls: Call[];
let patchReply: { status: number; body: unknown };
let project: ProjectRecord;

const PROJECT: ProjectRecord = {
  id: "p1",
  companyId: "co1",
  customerId: "c1",
  name: "Pune Book Fair",
  startsAt: "2025-10-20",
  endsAt: "2025-10-22",
  status: "IN_PROGRESS",
  notes: "Host: Sunrise School",
  active: true,
};
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const pnl = (basis: string) => ({
  // As the server sends it: balance = debit − credit, so an income account is negative.
  income: [{ account: "4000", debitPaise: 100000, creditPaise: 1300000, balancePaise: -1200000 }],
  expenses: [
    { account: "5000", debitPaise: 665000, creditPaise: 0, balancePaise: 665000 },
    { account: "5100", debitPaise: 200000, creditPaise: 0, balancePaise: 200000 },
  ],
  totalIncomePaise: 1200000,
  totalExpensesPaise: 865000,
  netProfitPaise: 335000,
  basis,
  grossSalesPaise: 1300000,
  gstOnSalesPaise: 0,
});
const inv = (id: string, number: string, date: string, total: number) => ({ id, number, businessId: "b1", customerId: "c1", projectId: "p1", invoiceDate: date, status: "FINALIZED", paymentAccount: "PAYABLES", totalPaise: total });

function install(): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input, "http://x");
      const path = url.pathname.replace(/^\/api/, "");
      const method = init?.method ?? "GET";
      const body = init?.body === undefined || typeof init.body !== "string" ? undefined : (JSON.parse(init.body) as Record<string, unknown>);
      calls.push({ method, path: path + url.search, body });
      if (method === "PATCH") return json(patchReply.body, patchReply.status);
      if (method !== "GET") return json({ id: "a2" }, 201);
      switch (path) {
        case "/companies": return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
        case "/businesses": return json([]);
        case "/customers": return json([{ id: "c1", name: "Sunrise School" }]);
        case "/suppliers": return json([]);
        case "/projects/p1": return json(project);
        case "/projects/summary": return json([{ projectId: "p1", incomePaise: 1200000, costsPaise: 865000, profitPaise: 335000, marginBasisPoints: 2792 }]);
        case "/reports/profit-and-loss": return json(pnl(url.searchParams.get("basis") ?? ""));
        case "/invoices/summary": return json({ today: "2025-10-31", overdue: { amountPaise: 0, count: 0, oldestDaysLate: null }, notDueYet: { amountPaise: 500000, count: 1 }, drafts: { amountPaise: 0, count: 0 }, paidLast30Days: { amountPaise: 0, count: 0 } });
        case "/invoices": return json([inv("i2", "INV-002", "2025-10-20", 600000), inv("i3", "INV-003", "2025-10-21", 200000), inv("i4", "INV-004", "2025-10-22", 500000)]);
        case "/credit-notes": return json([{ id: "n1", invoiceId: "i2", invoiceNumber: "INV-002", number: "CN-001", reason: "Returned", status: "FINALIZED", createdAt: "2025-10-23T08:00:00.000Z", totalPaise: 100000 }]);
        case "/purchase-bills": return json([]);
        case "/expenses": return json([{ id: "e1", businessId: "b1", supplierId: null, categoryId: null, number: "EXP-001", expenseDate: "2025-10-19", description: "Stall rent", amountPaise: 200000, totalPaise: 200000, status: "FINALIZED", paidPaise: 0, projectId: "p1" }]);
        case "/accounts": return json([{ code: "4000", name: "Book sales", type: "INCOME", role: null, active: true }, { code: "5000", name: "Cost of books", type: "EXPENSE", role: null, active: true }, { code: "5100", name: "Stall rent", type: "EXPENSE", role: null, active: true }]);
        case "/settings/today": return json({ today: "2025-10-31", source: "system" });
        case "/attachments": return json([{ id: "a1", entityType: "PROJECT", entityId: "p1", originalFilename: "agreement.pdf", mimeType: "application/pdf", sizeBytes: 122880, createdAt: "2025-10-22T08:00:00.000Z" }]);
        default: return json({}, 404);
      }
    }),
  );
}

async function renderPage(at = "/projects/p1", onEdit?: (p: ProjectRecord) => void): Promise<void> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <BusinessProvider>
          <Routes>
            <Route path="/projects/:projectId" element={<ProjectPage {...(onEdit ? { onEdit } : {})} />} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "Pune Book Fair" });
}

beforeEach(() => {
  calls = [];
  patchReply = { status: 200, body: { ok: true } };
  project = PROJECT;
  install();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const card = (name: string): HTMLElement => screen.getByRole("region", { name });

describe("Project page - header", () => {
  it("shows name, status, customer link, dates and an Add to project menu with the real paths", async () => {
    const user = userEvent.setup();
    await renderPage();
    expect(screen.getByRole("button", { name: /Status: In progress/ })).toBeTruthy();
    const customer = await screen.findByRole("link", { name: "Sunrise School" });
    expect(customer.getAttribute("href")).toBe("/customers/c1/statement");
    expect(screen.getByText("20/10/2025 to 22/10/2025")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: /Add to project/ }));
    expect(screen.getByRole("menuitem", { name: "Invoice" }).getAttribute("href")).toBe("/invoices/new?projectId=p1");
    expect(screen.getByRole("menuitem", { name: "Receive payment" })).toBeTruthy();
    expect(screen.getByRole("menuitem", { name: "Expense" }).getAttribute("href")).toBe("/expenses/new?projectId=p1");
    expect(screen.getByRole("menuitem", { name: "Bill" }).getAttribute("href")).toBe("/bills/new?projectId=p1");
  });

  it("Receive payment opens the which-invoice step for the project's customer", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: /Add to project/ }));
    await user.click(screen.getByRole("menuitem", { name: "Receive payment" }));
    expect(await screen.findByText("Which invoice is this payment for?")).toBeTruthy();
    expect(screen.getByText("Unpaid invoices of Sunrise School.")).toBeTruthy();
  });

  it("a completed project cannot take new documents and says why", async () => {
    project = { ...PROJECT, status: "COMPLETED", active: false };
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: /Add to project/ }));
    expect(screen.getByRole("menuitem", { name: "Invoice" }).getAttribute("href")).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Invoice" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByRole("menuitem", { name: "Bill" }).getAttribute("aria-disabled")).toBe("true");
    expect(screen.getByText("This project is closed. Reopen it to add new documents.")).toBeTruthy();
  });

  it("changes the status in place with a PATCH", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: /Status: In progress/ }));
    await user.click(screen.getByRole("menuitem", { name: "Completed" }));
    await waitFor(() => expect(calls.find((c) => c.method === "PATCH")).toBeTruthy());
    const patch = calls.find((c) => c.method === "PATCH");
    expect(patch?.path).toBe("/projects/p1");
    expect(patch?.body).toEqual({ status: "COMPLETED" });
  });

  it("shows the server's refusal in its own words", async () => {
    patchReply = { status: 409, body: { message: "Finish or delete the draft invoices first." } };
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: /Status: In progress/ }));
    await user.click(screen.getByRole("menuitem", { name: "Completed" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Finish or delete the draft invoices first.");
  });

  it("calls onEdit from the Edit button", async () => {
    const onEdit = vi.fn();
    const user = userEvent.setup();
    await renderPage("/projects/p1", onEdit);
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "p1" }));
  });
});

describe("Project page - Overview", () => {
  it("shows the Pune Book Fair accrual figures from the server", async () => {
    await renderPage();
    await waitFor(() => expect(within(card("Income vs costs")).getByText("12,000.00")).toBeTruthy());
    expect(within(card("Income vs costs")).getByText("8,650.00")).toBeTruthy();
    expect(within(card("Profit margin")).getByText("27.9 %")).toBeTruthy();
    await waitFor(() => expect(within(card("Not due yet")).getByText("5,000.00")).toBeTruthy());
    expect(within(card("Not due yet")).getByText("1 invoice")).toBeTruthy();
    const strip = await screen.findByRole("group", { name: "Income minus costs equals profit" });
    expect(within(strip).getByText("3,350.00")).toBeTruthy();
    expect(within(strip).getByText("12,000.00")).toBeTruthy();
    expect(within(strip).getByText("8,650.00")).toBeTruthy();
    // Account codes read as names.
    const income = card("Income by account");
    expect(within(income).getByText("Book sales")).toBeTruthy();
    // Income reads as a plain figure, never "(12,000.00)" or "minus" (S48 browser check).
    expect(within(income).getByText("12,000.00")).toBeTruthy();
    expect(within(income).queryByText(/minus|\(/)).toBeNull();
    expect(within(card("Costs by account")).getByText("Cost of books")).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/reports/profit-and-loss") && c.path.includes("basis=ACCRUAL") && c.path.includes("projectId=p1"))).toBe(true);
    expect(calls.some((c) => c.path.startsWith("/invoices/summary") && c.path.includes("projectId=p1"))).toBe(true);
  });

  it("asks the server for the Cash basis when toggled", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("button", { name: "Cash" }));
    await waitFor(() => expect(calls.some((c) => c.path.startsWith("/reports/profit-and-loss") && c.path.includes("basis=CASH"))).toBe(true));
    expect(calls.some((c) => c.path.startsWith("/projects/summary") && c.path.includes("basis=CASH"))).toBe(true);
  });

  it("opens the profitability statement", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(await screen.findByRole("button", { name: "Open profitability" }));
    const table = screen.getByRole("table", { name: "Project profitability" });
    expect(within(table).getByText("Net profit")).toBeTruthy();
    expect(within(table).getByText("Total expenses")).toBeTruthy();
    expect(within(table).getByText("Stall rent")).toBeTruthy();
  });
});

describe("Project page - Transactions", () => {
  it("lists invoices, the credit note and the expense, each list asked with projectId", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("tab", { name: "Transactions" }));
    for (const no of ["INV-002", "INV-003", "INV-004", "CN-001", "EXP-001"]) expect(await screen.findByRole("link", { name: no })).toBeTruthy();
    for (const p of ["/invoices", "/credit-notes", "/purchase-bills", "/expenses"]) {
      expect(calls.some((c) => c.path === `${p}?projectId=p1`)).toBe(true);
    }
    expect(screen.getByRole("link", { name: "INV-002" }).getAttribute("href")).toBe("/invoices/i2");
    expect(screen.getByRole("link", { name: "CN-001" }).getAttribute("href")).toBe("/credit-notes/n1");
    // Newest first: the credit note (23 Oct) leads.
    const rows = screen.getAllByRole("row").slice(1);
    expect(within(rows[0] as HTMLElement).getByText("CN-001")).toBeTruthy();
  });

  it("filters by type", async () => {
    const user = userEvent.setup();
    await renderPage("/projects/p1?tab=transactions");
    await screen.findByRole("link", { name: "EXP-001" });
    await user.selectOptions(screen.getByLabelText("Type"), "EXPENSE");
    expect(screen.queryByRole("link", { name: "INV-002" })).toBeNull();
    expect(screen.getByRole("link", { name: "EXP-001" })).toBeTruthy();
  });
});

describe("Project page - Details and Files", () => {
  it("shows the details read-only", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("tab", { name: "Details" }));
    const details = screen.getByRole("region", { name: "Project details" });
    expect(within(details).getByText("Host: Sunrise School")).toBeTruthy();
    expect(within(details).getByText("In progress")).toBeTruthy();
    expect(within(details).getByText("22/10/2025")).toBeTruthy();
  });

  it("lists the project's files", async () => {
    const user = userEvent.setup();
    await renderPage();
    await user.click(screen.getByRole("tab", { name: "Files" }));
    expect(await screen.findByText("agreement.pdf")).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/attachments") && c.path.includes("entityType=PROJECT") && c.path.includes("entityId=p1"))).toBe(true);
  });
});
