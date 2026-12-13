// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { CustomerListPage } from "../../customers/CustomerListPage.js";
import { CustomerFormPage } from "../../customers/CustomerFormPage.js";
import { InvoiceViewPage } from "../../invoices/view/InvoiceViewPage.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const json = (b: unknown, status = 200): Response => new Response(JSON.stringify(b), { status, headers: { "content-type": "application/json" } });
const CONFIRM = { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } };

function invoiceOf(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "i1", number: "INV-004/25-26", businessId: "b1", customerId: "c1", invoiceDate: "2025-10-22", dueDate: "2025-11-21",
    discountPaise: 0, extraChargePaise: 0, taxType: "NONE", taxRateBasisPoints: 0, roundOffPaise: 0, paymentAccount: "RECEIVABLES",
    status: "FINALIZED", lines: [], totals: null, paidPaise: 0, creditedPaise: 0, balanceDuePaise: 500000, listStatus: "ISSUED", ...over,
  };
}
const receipt = (over: Record<string, unknown>): Record<string, unknown> => ({
  id: "p1", invoiceId: "i1", amountPaise: 100000, paidAt: "2025-11-01", cancelledAt: null, moneyAccount: "CASH", paymentMode: null, paymentReference: null, ...over,
});

let invoice: Record<string, unknown>;
let payments: unknown[];
let openRows: unknown[];
let postReplies: Array<{ status: number; body: unknown }>;
let posts: Array<{ url: string; body: Record<string, unknown> }>;
let afterPost: Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
  invoice = invoiceOf();
  payments = [];
  openRows = [];
  posts = [];
  postReplies = [{ status: 201, body: { id: "p9" } }];
  afterPost = invoiceOf({ balanceDuePaise: 0, paidPaise: 500000, listStatus: "PAID" });
  toast.success.mockClear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      if (method === "POST") {
        posts.push({ url, body: JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown> });
        if (url.startsWith("/api/payments/")) return json({ reversalEntry: {} });
        const reply = postReplies.shift() ?? { status: 201, body: {} };
        if (reply.status < 300) invoice = afterPost;
        return json(reply.body, reply.status);
      }
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Shop" }]);
      if (url.startsWith("/api/customers")) return json([{ id: "c1", companyId: "co1", name: "Sunrise Public School", classification: "Business", active: true }]);
      if (url.startsWith("/api/projects")) return json([]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2025-11-24", source: "system" });
      if (url.startsWith("/api/bank-accounts")) return json({ bankAccounts: [{ code: "CASH", name: "Cash", type: "ASSET", active: true }, { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (url.startsWith("/api/payment-modes")) return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      if (url.startsWith("/api/invoices/i1/payments")) return json(payments);
      if (url.startsWith("/api/invoices/i1")) return json(invoice);
      if (url.startsWith("/api/invoices")) return json(openRows);
      if (url.startsWith("/api/credit-notes")) return json([]);
      if (url.startsWith("/api/attachments")) return json([]);
      if (url.startsWith("/api/audit-events")) return json([]);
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

function renderAt(path: string): QueryClient {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <BusinessProvider>
          <Where />
          <Routes>
            <Route path="/invoices/:id" element={<InvoiceViewPage />}>
              <Route path="pay" element={null} />
            </Route>
            <Route path="/customers" element={<CustomerListPage />}>
              <Route path=":id/edit" element={<CustomerFormPage />} />
            </Route>
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const panel = async (): Promise<HTMLElement> => screen.findByRole("dialog", { name: "Receive payment" });
const amountBox = (p: HTMLElement): HTMLInputElement => within(p).getByLabelText("Amount") as HTMLInputElement;
const accountBox = (p: HTMLElement): HTMLSelectElement => within(p).getByLabelText(/^Received into/) as HTMLSelectElement;
/** The account is never suggested, so a test that wants to save picks one first. */
const pickCash = async (p: HTMLElement): Promise<void> => userEvent.selectOptions(accountBox(p), "CASH");
const save = (p: HTMLElement): HTMLElement => within(p).getByRole("button", { name: /Save payment|Saving/ });

async function openPanel(): Promise<HTMLElement> {
  renderAt("/invoices/i1");
  await screen.findByRole("heading", { name: "INV-004/25-26" });
  await userEvent.click(screen.getByRole("button", { name: "Receive payment" }));
  const p = await panel();
  await within(p).findByText("₹5,000.00");
  return p;
}

describe("Receive payment panel", () => {
  it("opens from the invoice page, shows the summary and prefills the server's balance", async () => {
    const p = await openPanel();
    expect(where()).toBe("/invoices/i1/pay");
    expect(within(p).getByRole("status").textContent).toBe("INV-004/25-26 · Sunrise Public School · Balance due ₹5,000.00");
    await waitFor(() => expect(amountBox(p).value).toBe("5,000.00"));
    expect((within(p).getByLabelText(/^Date/) as HTMLInputElement).value).toBe("24/11/25");
    expect(accountBox(p).value).toBe("");
    expect(within(p).getByRole("option", { name: "Not stated" })).toBeTruthy();
    expect(within(p).queryByText(/discount/i)).toBeNull();
  });

  it("makes you choose the account: nothing is sent until one is picked", async () => {
    const p = await openPanel();
    await userEvent.click(save(p));
    expect(await within(p).findByText("Choose the account the money was received into.")).toBeTruthy();
    expect(posts).toHaveLength(0);
  });

  it("/invoices/:id/pay opens the panel directly", async () => {
    renderAt("/invoices/i1/pay");
    const p = await panel();
    await waitFor(() => expect(amountBox(p).value).toBe("5,000.00"));
  });

  it("sends 100.50 as 10050 paise and says Partly paid from the refreshed status", async () => {
    afterPost = invoiceOf({ balanceDuePaise: 489950, paidPaise: 10050, listStatus: "PARTLY_PAID" });
    const p = await openPanel();
    await userEvent.clear(amountBox(p));
    await userEvent.type(amountBox(p), "100.50");
    await userEvent.selectOptions(within(p).getByLabelText("Method"), "UPI");
    await userEvent.type(within(p).getByLabelText("Reference"), "UTR1");
    await pickCash(p);
    await userEvent.click(save(p));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(posts[0]).toEqual({
      url: "/api/invoices/i1/payments",
      body: { amountPaise: 10050, paidOn: "2025-11-24", moneyAccount: "CASH", paymentMode: "UPI", paymentReference: "UTR1" },
    });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("₹100.50 received. INV-004/25-26 is now Partly paid."));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Receive payment" })).toBeNull());
    expect(where()).toBe("/invoices/i1");
  });

  it("says Paid after a full payment", async () => {
    const p = await openPanel();
    await pickCash(p);
    await userEvent.click(save(p));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("₹5,000.00 received. INV-004/25-26 is now Paid."));
    expect(posts[0]?.body).toEqual({ amountPaise: 500000, paidOn: "2025-11-24", moneyAccount: "CASH" });
  });

  it("blocks an amount above the balance, then shows the server's refusal in its own words", async () => {
    const p = await openPanel();
    await userEvent.clear(amountBox(p));
    await userEvent.type(amountBox(p), "6000");
    expect(within(p).getByText("That's more than the ₹5,000.00 still owed.")).toBeTruthy();
    expect((save(p) as HTMLButtonElement).disabled).toBe(true);
    expect(posts).toHaveLength(0);

    postReplies = [{ status: 400, body: { message: "Payment cannot exceed the balance due." } }];
    await userEvent.clear(amountBox(p));
    await userEvent.type(amountBox(p), "4000");
    await pickCash(p);
    await userEvent.click(save(p));
    expect((await within(p).findByRole("alert")).textContent).toBe("Payment cannot exceed the balance due.");
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("asks once on CONFIRMATION_REQUIRED, then retries with the flag", async () => {
    postReplies = [{ status: 409, body: CONFIRM }, { status: 201, body: {} }];
    const p = await openPanel();
    await pickCash(p);
    await userEvent.click(save(p));
    const ask = await screen.findByRole("dialog", { name: "Post with this date?" });
    expect(posts).toHaveLength(1);
    await userEvent.click(within(ask).getByRole("checkbox"));
    await userEvent.click(within(ask).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(posts).toHaveLength(2));
    expect(posts[1]?.body["confirmBackdatedMonth"]).toBe(true);
    expect(posts[0]?.body["confirmBackdatedMonth"]).toBeUndefined();
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
  });

  it("asks before discarding typing, and closes straight away when nothing was typed", async () => {
    const p = await openPanel();
    await userEvent.click(within(p).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Receive payment" })).toBeNull());

    await userEvent.click(screen.getByRole("button", { name: "Receive payment" }));
    const again = await panel();
    await userEvent.type(within(again).getByLabelText("Reference"), "x");
    await userEvent.click(within(again).getByRole("button", { name: "Cancel" }));
    const ask = await screen.findByRole("dialog", { name: "Discard this payment?" });
    await userEvent.click(within(ask).getByRole("button", { name: "Keep editing" }));
    expect((await panel()).textContent).toContain("Save payment");
    expect((within(await panel()).getByLabelText("Reference") as HTMLInputElement).value).toBe("x");
  });
});

describe("Cancel payment on the invoice page", () => {
  it("is offered only on live receipts and opens the cancel dialog", async () => {
    payments = [receipt({ id: "p1" }), receipt({ id: "p2", cancelledAt: "2025-11-02" })];
    renderAt("/invoices/i1");
    await screen.findByRole("heading", { name: "INV-004/25-26" });
    await screen.findAllByRole("row", { name: /Cancelled/ });
    expect(screen.getAllByRole("button", { name: "Cancel payment…" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Cancel payment…" }));
    const dialog = await screen.findByRole("dialog", { name: "Cancel this payment?" });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel payment" }));
    await waitFor(() => expect(posts.some((x) => x.url === "/api/payments/p1/cancel")).toBe(true));
  });
});

describe("Receive payment from the customer panel", () => {
  it("lists unpaid invoices, then opens the panel for the chosen one", async () => {
    openRows = [
      { id: "i1", number: "INV-004/25-26", customerId: "c1", invoiceDate: "2025-10-22", balanceDuePaise: 500000, status: "FINALIZED" },
      { id: "i2", number: "INV-005/25-26", customerId: "c1", invoiceDate: "2025-10-23", balanceDuePaise: 0, status: "FINALIZED" },
    ];
    renderAt("/customers/c1/edit");
    await userEvent.click(await screen.findByRole("button", { name: "Receive payment" }));
    const which = await screen.findByRole("dialog", { name: "Which invoice is this payment for?" });
    expect(await within(which).findByText("INV-004/25-26")).toBeTruthy();
    expect(within(which).queryByText("INV-005/25-26")).toBeNull();
    expect(within(which).getByText("5,000.00")).toBeTruthy();
    await userEvent.click(within(which).getByRole("button", { name: "Receive payment for INV-004/25-26" }));
    const p = await panel();
    await waitFor(() => expect(amountBox(p).value).toBe("5,000.00"));
  });

  it("says so when the customer has nothing unpaid", async () => {
    renderAt("/customers/c1/edit");
    await userEvent.click(await screen.findByRole("button", { name: "Receive payment" }));
    expect(await screen.findByText("Sunrise has no unpaid invoices.")).toBeTruthy();
  });
});
