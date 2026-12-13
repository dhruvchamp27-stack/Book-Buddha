// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { BillPayRoute, ExpensePayRoute } from "./PaySupplierPanel.js";
import { SupplierPaymentListPage } from "./SupplierPaymentListPage.js";
import { SupplierStatementPanel } from "./SupplierStatementPanel.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const json = (b: unknown, status = 200): Response => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const CONFIRM = { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } };

const BILL = { id: "b1", number: "PB-001", supplierId: "s1", status: "FINALIZED", paymentAccount: "PAYABLES", totalPaise: 1_800_000, paidPaise: 0 };
const EXPENSE = { id: "e1", number: "EXP-002", supplierId: "s1", status: "FINALIZED", paymentAccount: "PAYABLES", totalPaise: 118_000, paidPaise: 18_000 };

const base = { kind: "supplier", cancelledAt: null, cancellationReason: null, paymentMode: null, paymentReference: null, moneyAccount: "CASH", partyId: "s1", partyName: "Om Publishers" };
const ROWS = [
  { ...base, id: "p1", source: "DOCUMENT", documentId: "b1", documentNumber: "PB-001", amountPaise: 1_800_000, paidAt: "2025-10-15", cancelled: false, moneyAccount: "HDFC", paymentMode: "CHEQUE", paymentReference: "CHQ 000451" },
  { ...base, id: "p2", source: "DOCUMENT", documentId: "b2", documentNumber: "PB-002", amountPaise: 77_703, paidAt: "2025-10-20", cancelled: true, cancelledAt: "2025-10-21" },
  { ...base, id: "p3", source: "DOCUMENT", documentId: "e1", documentNumber: "EXP-002", amountPaise: 18_000, paidAt: "2025-10-22", cancelled: false },
  { ...base, id: "p4", source: "OPENING_BALANCE", documentId: "o1", documentNumber: "Opening balance", amountPaise: 5_001, paidAt: "2025-10-10", cancelled: false },
];
const STATEMENT = {
  supplierId: "s1",
  supplierName: "Om Publishers",
  rows: [
    { date: "2025-10-10", type: "BILL", documentId: "b1", reference: "PB-001", amountPaise: 1_800_000, balancePaise: 1_800_000 },
    { date: "2025-10-15", type: "PAYMENT", documentId: "b1", reference: "PB-001", amountPaise: -1_000_000, balancePaise: 800_000 },
    { date: "2025-10-20", type: "RETURN", documentId: "b1", reference: "PR-001", amountPaise: -900_000, balancePaise: -100_000 },
  ],
  closingBalancePaise: -100_000,
};

let bill: Record<string, unknown>;
let postReplies: Array<{ status: number; body: unknown }>;
let posts: Array<{ url: string; body: Record<string, unknown> }>;
let cancelReply: () => Response;
let gate: Promise<void> | null;

beforeEach(() => {
  localStorage.clear();
  bill = { ...BILL };
  posts = [];
  postReplies = [{ status: 201, body: { id: "sp9" } }];
  cancelReply = () => json({ reversalEntry: {} });
  gate = null;
  toast.success.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        posts.push({ url, body: JSON.parse(String(init.body ?? "{}")) as Record<string, unknown> });
        if (url.includes("/cancel")) return cancelReply();
        if (gate !== null) await gate;
        const reply = postReplies.shift() ?? { status: 201, body: {} };
        return json(reply.body, reply.status);
      }
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Shop" }]);
      if (url.startsWith("/api/suppliers")) return json([{ id: "s1", name: "Om Publishers" }]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2025-11-24", source: "system" });
      if (url.startsWith("/api/bank-accounts")) return json({ bankAccounts: [{ code: "CASH", name: "Cash", type: "ASSET", active: true }, { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (url.startsWith("/api/payment-modes")) return json({ paymentModes: [{ code: "CHEQUE", label: "Cheque", active: true }, { code: "UPI", label: "UPI", active: true }] });
      if (url.startsWith("/api/purchase-bills/b1")) return json(bill);
      if (url.startsWith("/api/purchase-bills")) return json([{ id: "b1" }, { id: "b2" }]);
      if (url.startsWith("/api/expenses/e1")) return json(EXPENSE);
      if (url.startsWith("/api/payments")) return json(ROWS);
      if (url.startsWith("/api/reports/supplier-statement")) return json(STATEMENT);
      return json({}, 404);
    }),
  );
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

function renderAt(path: string): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <BusinessProvider>
          <Where />
          <Routes>
            <Route path="/bills/:id/pay" element={<BillPayRoute />} />
            <Route path="/bills/:id" element={<p>Bill page</p>} />
            <Route path="/expenses/:id/pay" element={<ExpensePayRoute />} />
            <Route path="/expenses/:id" element={<p>Expense page</p>} />
            <Route path="/supplier-payments" element={<SupplierPaymentListPage />} />
            <Route path="/suppliers/:id/statement" element={<SupplierStatementPanel />} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const panel = async (): Promise<HTMLElement> => screen.findByRole("dialog", { name: "Pay supplier" });
const amountBox = (p: HTMLElement): HTMLInputElement => within(p).getByLabelText("Amount") as HTMLInputElement;
const accountBox = (p: HTMLElement): HTMLSelectElement => within(p).getByLabelText(/^Paid from/) as HTMLSelectElement;
/** The account is never suggested, so a test that wants to save picks one first (unless it already did). */
async function pickCash(p: HTMLElement): Promise<void> {
  if (accountBox(p).value === "") await userEvent.selectOptions(accountBox(p), "CASH");
}
const payButton = (p: HTMLElement): HTMLElement => within(p).getByRole("button", { name: /^(Pay|Saving…)$/ });

async function openBillPanel(): Promise<HTMLElement> {
  renderAt("/bills/b1/pay");
  const p = await panel();
  await within(p).findByText("₹18,000.00");
  await waitFor(() => expect(amountBox(p).value).toBe("18,000.00"));
  return p;
}

describe("Pay supplier panel", () => {
  it("shows the summary and prefills the server's balance, with no discount field", async () => {
    const p = await openBillPanel();
    expect(within(p).getByRole("status").textContent).toBe("PB-001 · Om Publishers · Balance due ₹18,000.00");
    expect((within(p).getByLabelText(/^Date/) as HTMLInputElement).value).toBe("24/11/25");
    expect(accountBox(p).value).toBe("");
    expect(within(p).queryByText(/discount|remainder/i)).toBeNull();
  });

  it("makes you choose the account: nothing is sent until one is picked", async () => {
    const p = await openBillPanel();
    await userEvent.click(payButton(p));
    expect(await within(p).findByText("Choose the account the money was paid from.")).toBeTruthy();
    expect(posts).toHaveLength(0);
    await userEvent.selectOptions(accountBox(p), "HDFC");
    await userEvent.click(payButton(p));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body["moneyAccount"]).toBe("HDFC");
  });

  it("October: pays PB-001 18,000 on 15/10/25 from HDFC by Cheque, body matches the backend schema", async () => {
    const p = await openBillPanel();
    const date = within(p).getByLabelText(/^Date/);
    await userEvent.clear(date);
    await userEvent.type(date, "15/10/25");
    await userEvent.tab();
    await userEvent.selectOptions(within(p).getByLabelText(/^Paid from/), "HDFC");
    await userEvent.selectOptions(within(p).getByLabelText("Method"), "CHEQUE");
    await userEvent.type(within(p).getByLabelText("Reference"), "CHQ 000451");
    await pickCash(p);
    await userEvent.click(payButton(p));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: "/api/supplier-payments",
      body: { billId: "b1", amountPaise: 1_800_000, paidOn: "2025-10-15", moneyAccount: "HDFC", paymentMode: "CHEQUE", paymentReference: "CHQ 000451" },
    });
    const keys = Object.keys(posts[0]?.body ?? {});
    expect(keys).not.toContain("settlementDiscountPaise");
    expect(keys).not.toContain("remainder");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("₹18,000.00 paid. PB-001 updated."));
    await waitFor(() => expect(where()).toBe("/bills/b1"));
  });

  it("pays one expense with expenseId and its own balance", async () => {
    renderAt("/expenses/e1/pay");
    const p = await panel();
    await waitFor(() => expect(amountBox(p).value).toBe("1,000.00"));
    await pickCash(p);
    await userEvent.click(payButton(p));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]?.body).toEqual({ expenseId: "e1", amountPaise: 100_000, paidOn: "2025-11-24", moneyAccount: "CASH" });
    await waitFor(() => expect(where()).toBe("/expenses/e1"));
  });

  it("blocks an amount above the balance, then shows the server's refusal in its own words", async () => {
    const p = await openBillPanel();
    await userEvent.clear(amountBox(p));
    await userEvent.type(amountBox(p), "20000");
    expect(within(p).getByText("That's more than the ₹18,000.00 still owed.")).toBeTruthy();
    expect((payButton(p) as HTMLButtonElement).disabled).toBe(true);
    expect(posts).toHaveLength(0);

    postReplies = [{ status: 400, body: { message: "Payment cannot exceed what is still owed on this bill." } }];
    await userEvent.clear(amountBox(p));
    await userEvent.type(amountBox(p), "17000");
    await pickCash(p);
    await userEvent.click(payButton(p));
    expect((await within(p).findByRole("alert")).textContent).toBe("Payment cannot exceed what is still owed on this bill.");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("asks once on CONFIRMATION_REQUIRED, then retries with the flag", async () => {
    postReplies = [{ status: 409, body: CONFIRM }, { status: 201, body: {} }];
    const p = await openBillPanel();
    await pickCash(p);
    await userEvent.click(payButton(p));
    const ask = await screen.findByRole("dialog", { name: "Post with this date?" });
    expect(posts).toHaveLength(1);
    await userEvent.click(within(ask).getByRole("checkbox"));
    await userEvent.click(within(ask).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[1]?.body["confirmBackdatedMonth"]).toBe(true);
    expect(posts[0]?.body["confirmBackdatedMonth"]).toBeUndefined();
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("posts once on a double click", async () => {
    let release = (): void => undefined;
    gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const p = await openBillPanel();
    await pickCash(p);
    await userEvent.dblClick(payButton(p));
    release();
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(posts).toHaveLength(1);
  });

  it("asks before discarding typing, and closes straight away when nothing was typed", async () => {
    const p = await openBillPanel();
    await userEvent.click(within(p).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(where()).toBe("/bills/b1"));

    renderAt("/bills/b1/pay");
    const again = await panel();
    await userEvent.type(await within(again).findByLabelText("Reference"), "x");
    await userEvent.keyboard("{Escape}");
    const ask = await screen.findByRole("dialog", { name: "Discard this payment?" });
    await userEvent.click(within(ask).getByRole("button", { name: "Keep editing" }));
    expect(posts).toHaveLength(0);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(await screen.findByRole("dialog", { name: "Discard this payment?" })).getByRole("button", { name: "Discard" }));
    expect(posts).toHaveLength(0);
  });

  it("offers nothing to pay on a fully paid bill", async () => {
    bill = { ...BILL, paidPaise: 1_800_000 };
    renderAt("/bills/b1/pay");
    const p = await panel();
    await within(p).findByText("This bill has nothing left to pay.");
    expect(within(p).queryByLabelText("Amount")).toBeNull();
  });
});

const rowOf = (n: string): HTMLElement => screen.getByText(n).closest("tr") as HTMLElement;

describe("Supplier payments list", () => {
  it("shows server rows, greys cancelled, links bills and expenses, tags opening balance", async () => {
    renderAt("/supplier-payments");
    await screen.findByText("PB-001");
    const live = rowOf("PB-001");
    expect(within(live).getByText("18,000.00")).toBeTruthy();
    expect(within(live).getByText("Paid")).toBeTruthy();
    expect(within(live).getByText("HDFC Current")).toBeTruthy();
    expect(within(live).getByText("Cheque")).toBeTruthy();
    expect(within(live).getByText("CHQ 000451")).toBeTruthy();
    await waitFor(() => expect(within(live).getByRole("link", { name: "PB-001" }).getAttribute("href")).toBe("/bills/b1"));
    expect(within(rowOf("EXP-002")).getByRole("link", { name: "EXP-002" }).getAttribute("href")).toBe("/expenses/e1");
    const cancelled = rowOf("PB-002");
    expect(within(cancelled).getByText("Cancelled")).toBeTruthy();
    expect(within(cancelled).getByText("777.03")).toBeTruthy();
    expect(cancelled.className).toContain("text-text-muted");
    const opening = screen.getByText("Opening balance").closest("tr") as HTMLElement;
    await userEvent.click(within(opening).getByRole("button", { name: /more actions/i }));
    expect(screen.queryByRole("menuitem", { name: /cancel payment/i })).toBeNull();
  });

  it("cancels a live payment with the typed reason", async () => {
    renderAt("/supplier-payments");
    await screen.findByText("PB-001");
    await userEvent.click(within(rowOf("PB-002")).getByRole("button", { name: /more actions/i }));
    expect(screen.queryByRole("menuitem", { name: /cancel payment/i })).toBeNull();
    await userEvent.keyboard("{Escape}");
    await userEvent.click(within(rowOf("PB-001")).getByRole("button", { name: /more actions/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: /cancel payment/i }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/₹18,000\.00 paid on 15\/10\/25 for PB-001 goes back to owed/)).toBeTruthy();
    await userEvent.type(within(dialog).getByLabelText(/reason/i), "Cheque bounced");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel payment" }));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({ url: "/api/supplier-payments/p1/cancel", body: { reason: "Cheque bounced" } });
  });

  it("sends an empty body when no reason is typed and shows the server's refusal in place", async () => {
    cancelReply = () => json({ message: "This payment is on a bank line." }, 400);
    renderAt("/supplier-payments");
    await screen.findByText("PB-001");
    await userEvent.click(within(rowOf("PB-001")).getByRole("button", { name: /more actions/i }));
    await userEvent.click(screen.getByRole("menuitem", { name: /cancel payment/i }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel payment" }));
    await within(dialog).findByText("This payment is on a bank line.");
    expect(posts[0]?.body).toEqual({});
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("narrows by search", async () => {
    renderAt("/supplier-payments");
    await screen.findByText("PB-001");
    await userEvent.type(await screen.findByLabelText("Search"), "chq 0004");
    expect(screen.getByText("PB-001")).toBeTruthy();
    expect(screen.queryByText("PB-002")).toBeNull();
  });
});

describe("Supplier statement", () => {
  it("shows the server's figures verbatim, negatives in brackets, and the closing balance", async () => {
    renderAt("/suppliers/s1/statement");
    await screen.findByText("Statement for Om Publishers");
    expect(screen.getAllByText("18,000.00").length).toBe(2);
    expect(screen.getAllByText("(10,000.00)").length).toBe(1);
    expect(screen.getAllByText("(9,000.00)").length).toBe(1);
    expect(screen.getAllByText("(1,000.00)").length).toBe(2);
    expect(screen.getByText(/Closing balance/).textContent).toContain("(1,000.00)");
    expect(screen.getByText("Debit note")).toBeTruthy();
    expect(screen.queryByText("Purchase return")).toBeNull();
    await waitFor(() => expect(screen.getAllByRole("link", { name: "PB-001" })[0]?.getAttribute("href")).toBe("/bills/b1"));
  });
});
