// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { CreditNoteViewPage } from "../credit-notes/CreditNoteViewPage.js";
import { CustomerCreditsPanel } from "./CustomerCreditsPanel.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

const NodeRequest = globalThis.Request;
beforeAll(() => {
  globalThis.Request = class extends NodeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init ? { ...init, signal: null } : init);
    }
  } as typeof Request;
});
afterAll(() => {
  globalThis.Request = NodeRequest;
});

interface Call { method: string; path: string; url: string; body: Record<string, unknown> | undefined }
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const CONFIRM = { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } };

const INV2 = { id: "i2", number: "INV-002/25-26", businessId: "b1", customerId: "c1", status: "FINALIZED", paymentAccount: "RECEIVABLES", invoiceDate: "2025-10-21", balanceDuePaise: 60000, lines: [] };
const INV3 = { ...INV2, id: "i3", number: "INV-003/25-26", customerId: "c2", balanceDuePaise: 50000 };
const INV4 = { ...INV2, id: "i4", number: "INV-004/25-26", balanceDuePaise: 0 };

interface Fake {
  calls: Call[];
  left: number;
  post: Array<{ status: number; body: unknown }>;
  refunds: unknown[];
  uses: unknown[];
  credits: unknown[];
}
let fake: Fake;
const writes = (): Call[] => fake.calls.filter((c) => c.method !== "GET");

beforeEach(() => {
  localStorage.clear();
  toast.success.mockClear();
  fake = { calls: [], left: 100000, post: [], refunds: [], uses: [], credits: [] };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const path = url.replace(/^\/api/, "").replace(/\?.*$/, "");
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
      fake.calls.push({ method, path, url, body });
      if (method !== "GET") {
        const next = fake.post.shift() ?? { status: 200, body: { ok: true } };
        return json(next.body, next.status);
      }
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
      if (path === "/customers") return json([{ id: "c1", companyId: "co1", name: "Sunrise Public School", active: true }]);
      if (path === "/settings/today") return json({ today: "2025-11-24", source: "system" });
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "CASH", name: "Cash", type: "ASSET", active: true }, { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      if (path === "/invoices/i2") return json(INV2);
      if (path === "/invoices") return json([INV2, INV3, INV4]);
      if (path === "/credit-notes/cn1/balance") return json({ refundablePaise: 100000, dischargedPaise: 100000 - fake.left, outstandingPaise: fake.left });
      if (path === "/credit-notes/cn1/refunds") return json(fake.refunds);
      if (path === "/credit-notes/cn1/applications") return json(fake.uses);
      if (path === "/credit-notes/cn1") {
        return json({ id: "cn1", invoiceId: "i2", number: "CN-001/25-26", reason: "Returned", status: "FINALIZED", noteDate: "2025-10-22", roundOffPaise: 0, lines: [], totals: null });
      }
      if (path === "/customers/c1/credits") return json(fake.credits);
      if (path === "/attachments") return json([]);
      return json({}, 404);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(routes: RouteObject[], at: string): void {
  const router = createMemoryRouter(routes, { initialEntries: [at] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
}
const openNote = (): ReturnType<typeof userEvent.setup> => {
  mount([{ path: "/credit-notes/:id", element: <CreditNoteViewPage /> }], "/credit-notes/cn1");
  return userEvent.setup();
};

describe("Refund panel", () => {
  it("starts with no date and no account, refuses to send, and blocks more than is left", async () => {
    const user = openNote();
    await user.click(await screen.findByRole("button", { name: "Refund" }));
    expect(await screen.findByText("Refund ₹1,000.00 from CN-001/25-26", { selector: "h2" })).toBeTruthy();
    expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/^Paid from/) as HTMLSelectElement).value).toBe("");
    expect(screen.getByRole("option", { name: "Choose account" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Refund customer" }));
    expect(await screen.findByText("Enter the date the refund was paid.")).toBeTruthy();
    expect(screen.getByText("Choose the account the refund is paid from.")).toBeTruthy();
    await user.type(screen.getByLabelText("Amount"), "1500");
    expect(await screen.findByText("Only ₹1,000.00 is left on this credit.")).toBeTruthy();
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.selectOptions(screen.getByLabelText(/^Paid from/), "HDFC");
    await user.click(screen.getByRole("button", { name: "Refund customer" }));
    expect(writes()).toEqual([]);
  });

  it("sends the chosen account and date (after the backdated confirm), then shows the refreshed credit left", async () => {
    fake.post.push({ status: 400, body: CONFIRM });
    const user = openNote();
    await user.click(await screen.findByRole("button", { name: "Refund" }));
    await user.type(await screen.findByLabelText("Amount"), "400");
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.selectOptions(screen.getByLabelText(/^Paid from/), "HDFC");
    fake.left = 0;
    await user.click(screen.getByRole("button", { name: "Refund customer" }));
    await user.click(await screen.findByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Post anyway/ }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]).toMatchObject({ path: "/credit-notes/cn1/refunds", body: { amountPaise: 40000, refundedOn: "2025-10-22", moneyAccount: "HDFC", confirmBackdatedMonth: true } });
    expect(writes()[1]?.body).not.toHaveProperty("paymentMode");
    const left = await screen.findByLabelText("Credit left");
    await waitFor(() => expect(within(left).getByText("0.00", { exact: false })).toBeTruthy());
  });
});

describe("Use credit panel", () => {
  it("lists only this customer's open invoices, guards the amount from server figures, and posts", async () => {
    const user = openNote();
    await user.click(await screen.findByRole("button", { name: "Use on an invoice" }));
    const options = await screen.findAllByRole("option", { name: /INV-/ });
    expect(options.map((o) => o.textContent)).toEqual(["INV-002/25-26 (owes ₹600.00)"]);
    await user.selectOptions(screen.getByLabelText(/^Invoice/), "i2");
    expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe("24/11/25");
    await user.type(screen.getByLabelText("Amount"), "700");
    expect(await screen.findByText("INV-002/25-26 owes only ₹600.00.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Use credit" }));
    expect(writes()).toEqual([]);
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "600");
    fake.left = 40000;
    await user.click(screen.getByRole("button", { name: "Use credit" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/credit-notes/cn1/applications", body: { invoiceId: "i2", amountPaise: 60000, appliedOn: "2025-11-24" } });
    const left = await screen.findByLabelText("Credit left");
    await waitFor(() => expect(within(left).getByText("400.00", { exact: false })).toBeTruthy());
  });

  it("blocks more than the credit left", async () => {
    fake.left = 30000;
    const user = openNote();
    await user.click(await screen.findByRole("button", { name: "Use on an invoice" }));
    await user.type(await screen.findByLabelText("Amount"), "400");
    expect(await screen.findByText("Only ₹300.00 of credit is left.")).toBeTruthy();
  });
});

describe("Cancel a refund and undo a use", () => {
  it("cancels with no reason unless typed, and shows a refusal", async () => {
    fake.refunds = [{ id: "r1", amountPaise: 40000, date: "2025-10-22", moneyAccount: "HDFC", paymentMode: null, paymentReference: null, cancelledOn: null, cancellationReason: null }];
    fake.post.push({ status: 400, body: { error: "That refund was already cancelled." } });
    const user = openNote();
    await user.click(await screen.findByRole("button", { name: /Cancel refund of 400.00/ }));
    expect(await screen.findByText("₹400.00 paid back on 22/10/25 is reversed today and the credit becomes available again.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel refund" }));
    expect(await screen.findByText("That refund was already cancelled.")).toBeTruthy();
    expect(writes()[0]).toMatchObject({ path: "/credit-note-refunds/r1/cancel", body: {} });
    await user.type(screen.getByLabelText(/^Reason/), "Paid in error");
    await user.click(screen.getByRole("button", { name: "Cancel refund" }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]?.body).toEqual({ reason: "Paid in error" });
  });

  it("undoes a use with the date, naming the invoice", async () => {
    fake.uses = [{ id: "u1", invoiceId: "i2", amountPaise: 60000, appliedOn: "2025-11-01", reversedOn: null }];
    const user = openNote();
    await user.click(await screen.findByRole("tab", { name: /Uses/ }));
    await user.click(await screen.findByRole("button", { name: /Undo use of 600.00/ }));
    expect(await screen.findByText("₹600.00 goes back to the credit and INV-002/25-26 owes it again.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Undo use" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/credit-note-applications/u1/undo", body: { reversedOn: "2025-11-24" } });
  });
});

describe("Customer credits", () => {
  const routes: RouteObject[] = [{ path: "/customers/:id/credits", element: <CustomerCreditsPanel /> }];

  it("shows the server's rows verbatim with no total, and an opening credit uses the opening routes", async () => {
    fake.credits = [
      { kind: "CREDIT_NOTE", id: "cn1", number: "CN-001/25-26", date: "2025-10-22", totalPaise: 123457, leftPaise: 98765, sourceInvoiceId: "i2" },
      { kind: "OPENING_CREDIT", id: "oc1", number: null, date: "2025-04-01", totalPaise: 50001, leftPaise: 50001, sourceInvoiceId: null },
    ];
    mount(routes, "/customers/c1/credits");
    expect(await screen.findByRole("heading", { name: "Credits for Sunrise Public School" })).toBeTruthy();
    const rows = await screen.findAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]!).getByText("1,234.57")).toBeTruthy();
    expect(within(rows[1]!).getByText("987.65")).toBeTruthy();
    expect(within(rows[2]!).getByText("Opening credit")).toBeTruthy();
    expect(screen.queryByText("1,487.66")).toBeNull();
    expect(screen.getByText(/see each credit below/i)).toBeTruthy();

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Refund Opening credit" }));
    expect(await screen.findByText("Refund ₹500.01 from Opening credit", { selector: "h2" })).toBeTruthy();
    await user.type(screen.getByLabelText("Amount"), "500.01");
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.selectOptions(screen.getByLabelText(/^Paid from/), "CASH");
    await user.click(screen.getByRole("button", { name: "Refund customer" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/opening-customer-credits/oc1/refunds", body: { amountPaise: 50001, refundedOn: "2025-10-22", moneyAccount: "CASH" } });
  });

  it("asks for used-up credits only when the box is ticked", async () => {
    mount(routes, "/customers/c1/credits");
    await screen.findByLabelText("Show used-up credits");
    expect(fake.calls.some((c) => c.url.includes("all=true"))).toBe(false);
    await userEvent.setup().click(screen.getByLabelText("Show used-up credits"));
    await waitFor(() => expect(fake.calls.some((c) => c.url.includes("/customers/c1/credits") && c.url.includes("all=true"))).toBe(true));
  });
});
