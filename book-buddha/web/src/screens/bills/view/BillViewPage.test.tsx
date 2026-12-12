// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { PurchaseBill } from "../api.js";
import { BillViewPage } from "./BillViewPage.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// Figures are deliberately NOT qty x rate: the page must show the server's numbers, never work its own.
function make(over: Partial<PurchaseBill> = {}): PurchaseBill {
  return {
    id: "p1",
    businessId: "b1",
    supplierId: "s1",
    number: "PB-002",
    supplierInvoiceNumber: "OM-1042",
    billDate: "2025-10-22",
    dueDate: "2025-11-21",
    notes: "Delivered to the shop.",
    taxType: "CGST_SGST",
    taxRateBasisPoints: 1800,
    paymentAccount: "PAYABLES",
    status: "FINALIZED",
    projectId: "f1",
    lines: [
      { description: "Maths book", quantity: 3, unitPricePaise: 25000, taxRateBasisPoints: 500 },
      { description: "Atlas", quantity: 2, unitPricePaise: 10000 },
    ],
    subtotalPaise: 1234567,
    discountPaise: 10000,
    extraChargePaise: 5000,
    taxablePaise: 1229567,
    taxPaise: 221322,
    roundOffPaise: 11,
    totalPaise: 1450900,
    paidPaise: 123400,
    moneyAccount: "CASH",
    paymentMode: null,
    paymentReference: null,
    beforeOpening: false,
    cancellationReason: null,
    ...over,
  };
}

let bill: PurchaseBill | { status: number; body: unknown };
/** Set to make the fake server send a balance that is NOT total minus paid. */
let balanceOverride: number | null;
let payments: unknown;
let returns: unknown;
let cancelResult: { status: number; body: unknown };
let finalizeResults: Array<{ status: number; body: unknown }>;
let calls: Array<{ method: string; url: string; body?: unknown }>;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  localStorage.clear();
  calls = [];
  bill = make();
  balanceOverride = null;
  payments = [];
  returns = [];
  cancelResult = { status: 200, body: { reversalEntry: {} } };
  finalizeResults = [{ status: 200, body: { journalEntry: {} } }];
  toast.success.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      calls.push({ method, url, ...(init?.body ? { body: JSON.parse(String(init.body)) } : {}) });
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
      if (url.startsWith("/api/suppliers")) return json([{ id: "s1", companyId: "co1", name: "Om Publishers" }]);
      if (url.startsWith("/api/projects")) return json([{ id: "f1", companyId: "co1", name: "Book fair Oct" }]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2025-11-24", source: "system" });
      if (url.startsWith("/api/bank-accounts")) return json({ bankAccounts: [{ code: "HDFC", name: "HDFC Current" }] });
      if (url.startsWith("/api/payment-modes")) return json({ paymentModes: [{ code: "CHEQUE", label: "Cheque" }] });
      if (url.startsWith("/api/supplier-payments")) return json(payments);
      if (url.startsWith("/api/purchase-returns")) return json(returns);
      if (url.startsWith("/api/purchase-bills/p1/cancel")) return json(cancelResult.body, cancelResult.status);
      if (url.startsWith("/api/purchase-bills/p1/finalize")) {
        const next = finalizeResults.length > 1 ? finalizeResults.shift() : finalizeResults[0];
        return json(next?.body, next?.status);
      }
      if (url.startsWith("/api/purchase-bills/p1/totals")) {
        if (!("number" in bill)) return json(bill.body, bill.status);
        const owed = bill.status === "FINALIZED" && bill.paymentAccount === "PAYABLES";
        return json({ paidPaise: bill.paidPaise, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: balanceOverride ?? (owed ? bill.totalPaise - bill.paidPaise : 0) });
      }
      if (url.startsWith("/api/purchase-bills/")) {
        if ("number" in bill) return json(bill);
        return json(bill.body, bill.status);
      }
      if (url.startsWith("/api/attachments")) return json([]);
      if (url.startsWith("/api/audit-events")) return json([{ action: "PURCHASE_BILL_FINALIZED", entityId: "p1", occurredAt: "2025-10-22T09:30:00.000Z" }]);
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
      <MemoryRouter initialEntries={["/bills/p1"]}>
        <BusinessProvider>
          <Where />
          <Routes>
            <Route path="/bills/:id" element={<BillViewPage />} />
            <Route path="/bills/:id/pay" element={<p>Pay page</p>} />
            <Route path="/bills/:id/return" element={<p>Return page</p>} />
            <Route path="/bills" element={<p>Bill list page</p>} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const loaded = (): Promise<HTMLElement> => screen.findByRole("heading", { name: "PB-002" });
const button = (name: string | RegExp): HTMLElement | null => screen.queryByRole("button", { name });

describe("Bill view: figures", () => {
  it("leads back to the Bills list (11.3)", async () => {
    renderPage();
    await loaded();
    expect(screen.getByRole("link", { name: "Bills" }).getAttribute("href")).toBe("/bills");
  });

  it("shows the server's totals without working any out", async () => {
    renderPage();
    await loaded();
    const doc = screen.getByRole("article");
    const totals = within(doc).getByRole("region", { name: "Totals" });
    const row = (label: string): string => totals.textContent?.match(new RegExp(`${label}([-()\\d,.]+)`))?.[1] ?? "";
    expect(row("Subtotal")).toBe("12,345.67");
    expect(row("Discount")).toBe("(100.00)");
    expect(row("Extra charge")).toBe("50.00");
    expect(row("Taxable value")).toBe("12,295.67");
    expect(row("GST")).toBe("2,213.22");
    expect(row("Round off")).toBe("0.11");
    expect(row("Total")).toBe("14,509.00");
    expect(row("Paid")).toBe("1,234.00");
    expect(row("Balance due")).toBe("13,275.00"); // the server's balance
    expect(await within(doc).findByText("Om Publishers")).toBeTruthy();
    expect(within(doc).getByText("OM-1042")).toBeTruthy();
    expect(await within(doc).findByText("Book fair Oct")).toBeTruthy();
    expect(within(doc).getByText("22/10/25")).toBeTruthy();
    expect(within(doc).getByText("Delivered to the shop.")).toBeTruthy();
  });

  it("shows the server's balance even when it differs from total minus paid", async () => {
    balanceOverride = 424200; // total 14,509.00 less paid 1,234.00 would be 13,275.00
    renderPage();
    await screen.findByLabelText("Bill actions");
    const rail = screen.getByLabelText("Bill actions").textContent ?? "";
    expect(rail).toContain("4,242.00");
    expect(rail).not.toContain("13,275.00");
    const doc = screen.getByLabelText("Bill PB-002").textContent ?? "";
    expect(doc).toContain("Balance due");
    expect(doc).toContain("4,242.00");
    expect(doc).not.toContain("13,275.00");
  });

  it("shows each line's quantity, rate and GST %, falling back to the bill's rate", async () => {
    renderPage();
    await loaded();
    const doc = within(screen.getByRole("article"));
    const maths = doc.getByText("Maths book").closest("tr") as HTMLElement;
    expect(within(maths).getByText("5")).toBeTruthy();
    expect(within(maths).getByText("250.00")).toBeTruthy();
    const atlas = doc.getByText("Atlas").closest("tr") as HTMLElement;
    expect(within(atlas).getByText("18")).toBeTruthy();
  });

  it("shows the state, an overdue note, and a print marker", async () => {
    renderPage();
    await loaded();
    expect(screen.getAllByText("Partly paid").length).toBeGreaterThan(0);
    await screen.findByText("Overdue by 3 days");
    const doc = screen.getByRole("article");
    expect(doc.classList.contains("bill-print-doc")).toBe(true);
    expect(document.querySelector(".bill-view-page")).not.toBeNull();
  });

  it("marks a settled bill PAID", async () => {
    bill = make({ paidPaise: 1450900 });
    renderPage();
    await loaded();
    expect(screen.getByRole("article").querySelector(".bill-print-mark")?.textContent).toBe("PAID");
  });

  it("a bill paid at once shows Paid = the total, in the document and the rail, with the paid-at-the-time note", async () => {
    bill = make({ paymentAccount: "CASH", paidPaise: 0, totalPaise: 295000 });
    renderPage();
    await loaded();
    const doc = screen.getByLabelText("Bill PB-002").textContent ?? "";
    expect(doc).toMatch(/Paid2,950\.00/);
    expect(doc).toContain("Paid in cash/bank at the time");
    expect(screen.getByLabelText("Bill actions").textContent).toMatch(/Paid2,950\.00/);
    expect(screen.getByLabelText("Bill actions").textContent).toMatch(/Balance due₹ 0\.00/);
  });

  it("says when a bill cannot be found", async () => {
    bill = { status: 404, body: { message: "Purchase bill p1 was not found." } };
    renderPage();
    expect(await screen.findByText("This bill was not found.")).toBeTruthy();
  });
});

describe("Bill view: actions by state", () => {
  it("posted and owing: Pay, New return, Cancel, Print", async () => {
    renderPage();
    await loaded();
    expect(button("Pay")).not.toBeNull();
    expect(button("New debit note")).not.toBeNull();
    expect(button("Cancel bill…")).not.toBeNull();
    expect(button("Print")).not.toBeNull();
    expect(button("Post")).toBeNull();
  });

  it("paid: no Pay, but return and cancel stay", async () => {
    bill = make({ paidPaise: 1450900 });
    renderPage();
    await loaded();
    expect(button("Pay")).toBeNull();
    expect(button("New debit note")).not.toBeNull();
    expect(button("Cancel bill…")).not.toBeNull();
  });

  it("cancelled: only Print", async () => {
    bill = make({ status: "CANCELLED", cancellationReason: "Wrong supplier" });
    renderPage();
    await loaded();
    expect(button("Pay")).toBeNull();
    expect(button("New debit note")).toBeNull();
    expect(button("Cancel bill…")).toBeNull();
    expect(screen.getByText(/Reason: Wrong supplier/)).toBeTruthy();
  });

  it("Pay and New return go to their routes", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("Pay") as HTMLElement);
    expect(where()).toBe("/bills/p1/pay");
  });

  it("New return goes to its route", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("New debit note") as HTMLElement);
    expect(where()).toBe("/bills/p1/return");
  });
});

describe("Bill view: Post a draft", () => {
  beforeEach(() => {
    bill = make({ status: "DRAFT", paidPaise: 0 });
  });

  it("shows the banner and the Post button, and no Pay, return or cancel", async () => {
    renderPage();
    await loaded();
    expect(screen.getByText("Not posted yet")).toBeTruthy();
    expect(button("Post")).not.toBeNull();
    expect(button("Pay")).toBeNull();
    expect(button("New debit note")).toBeNull();
    expect(button("Cancel bill…")).toBeNull();
  });

  it("posts once with no flags", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("Post") as HTMLElement);
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("PB-002 posted."));
    const posts = calls.filter((c) => c.url === "/api/purchase-bills/p1/finalize");
    expect(posts).toHaveLength(1);
    expect(posts[0]?.body).toEqual({});
  });

  it("asks for confirmation once, then retries with the flags", async () => {
    finalizeResults = [
      { status: 409, body: { code: "CONFIRMATION_REQUIRED", message: "confirm", details: { needs: ["BACKDATED_MONTH", "BEFORE_OPENING"], openingDate: "2025-04-01" } } },
      { status: 200, body: { journalEntry: {} } },
    ];
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("Post") as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    const anyway = within(dialog).getByRole("button", { name: "Post anyway" }) as HTMLButtonElement;
    expect(anyway.disabled).toBe(true);
    for (const box of within(dialog).getAllByRole("checkbox")) await user.click(box);
    await user.click(anyway);
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const posts = calls.filter((c) => c.url === "/api/purchase-bills/p1/finalize");
    expect(posts).toHaveLength(2);
    expect(posts[1]?.body).toEqual({ confirmBackdatedMonth: true, confirmBeforeOpening: true });
  });

  it("posts nothing when the person goes back", async () => {
    finalizeResults = [{ status: 409, body: { code: "CONFIRMATION_REQUIRED", message: "confirm", details: { needs: ["BACKDATED_MONTH"] } } }];
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("Post") as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Go back" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.filter((c) => c.url === "/api/purchase-bills/p1/finalize")).toHaveLength(1);
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("Bill view: cancel", () => {
  it("sends the optional reason and confirms", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("Cancel bill…") as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("Reason (optional)"), "Entered twice");
    await user.click(within(dialog).getByRole("button", { name: "Cancel bill" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("PB-002 cancelled. A reversal was posted."));
    const call = calls.find((c) => c.url === "/api/purchase-bills/p1/cancel");
    expect(call?.body).toEqual({ reason: "Entered twice" });
  });

  it("sends no reason when left blank", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("Cancel bill…") as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel bill" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(calls.find((c) => c.url === "/api/purchase-bills/p1/cancel")?.body).toEqual({});
  });

  it("shows the server's refusal in place and stays open", async () => {
    cancelResult = { status: 400, body: { message: "Bill PB-002 has payments. Cancel them first." } };
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(button("Cancel bill…") as HTMLElement);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel bill" }));
    expect((await within(dialog).findByRole("alert")).textContent).toBe("Bill PB-002 has payments. Cancel them first.");
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("Bill view: tabs", () => {
  it("lists payments and returns", async () => {
    payments = [
      { id: "pay1", billId: "p1", amountPaise: 123400, paidAt: "2025-11-02", cancelledAt: null, cancellationReason: null, moneyAccount: "HDFC", paymentMode: "CHEQUE", paymentReference: "CHQ 000451" },
      { id: "pay2", billId: "p1", amountPaise: 5000, paidAt: "2025-11-03", cancelledAt: "2025-11-04T10:00:00.000Z", cancellationReason: null },
    ];
    returns = [{ id: "r1", billId: "p1", number: "PR-001", returnDate: "2025-11-10", status: "FINALIZED", valuePaise: 150000, postedValuePaise: 150000 }];
    const user = userEvent.setup();
    renderPage();
    await loaded();
    const table = await screen.findByRole("table", { name: "Payments made on this bill" });
    expect(within(table).getByText("HDFC Current")).toBeTruthy();
    expect(within(table).getByText("Cheque")).toBeTruthy();
    expect(within(table).getByText("CHQ 000451")).toBeTruthy();
    expect(within(table).getByText("Paid")).toBeTruthy();
    expect(within(table).getByText("Cancelled 04/11/25")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /^Debit notes/ }));
    const rt = await screen.findByRole("table", { name: "Debit notes on this bill" });
    expect(within(rt).getByText("PR-001")).toBeTruthy();
    expect(within(rt).getByText("1,500.00")).toBeTruthy();
    expect(within(rt).getByText("Posted")).toBeTruthy();
  });

  it("shows empty words, the attachments area and the history", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    expect(await screen.findByText("No payments made yet.")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /^Debit notes/ }));
    expect(await screen.findByText("No debit notes on this bill.")).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: /^Attachments/ }));
    expect(await screen.findByText(/PDF, JPG, PNG/)).toBeTruthy();
    expect(calls.some((c) => c.url.startsWith("/api/attachments?") && c.url.includes("entityType=PURCHASE_BILL"))).toBe(true);
    await user.click(screen.getByRole("tab", { name: "History" }));
    expect(await screen.findByText("Purchase bill finalized")).toBeTruthy();
    expect(calls.some((c) => c.url === "/api/audit-events?entityId=p1")).toBe(true);
  });
});
