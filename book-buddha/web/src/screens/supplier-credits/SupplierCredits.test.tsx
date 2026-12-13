// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { SupplierCreditsPanel } from "./SupplierCreditsPanel.js";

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

const RETURN_ROW = { kind: "PURCHASE_RETURN", id: "pr1", number: "PR-001/25-26", date: "2025-10-22", totalPaise: 123457, leftPaise: 98765, sourceBillId: "b1", sourceBillNumber: "BILL-001" };
const OPENING_ROW = { kind: "OPENING_CREDIT", id: "oc1", number: null, date: "2025-04-01", totalPaise: 50001, leftPaise: 50001, sourceBillId: null, sourceBillNumber: null };

const bill = (id: string, number: string, supplierId = "s1", status = "FINALIZED") => ({
  id, number, supplierId, businessId: "b1", status, billDate: "2025-10-21", totalPaise: 100000, paidPaise: 0, lines: [],
});

interface Fake {
  calls: Call[];
  credits: unknown[];
  uses: unknown[];
  receipts: unknown[];
  post: Array<{ status: number; body: unknown }>;
}
let fake: Fake;
const writes = (): Call[] => fake.calls.filter((c) => c.method !== "GET");
const creditReads = (): number => fake.calls.filter((c) => c.method === "GET" && c.path === "/suppliers/s1/credits").length;

beforeEach(() => {
  localStorage.clear();
  toast.success.mockClear();
  fake = { calls: [], credits: [], uses: [], receipts: [], post: [] };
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
      if (path === "/suppliers") return json([{ id: "s1", companyId: "co1", name: "Orient Paper Mills", active: true }]);
      if (path === "/settings/today") return json({ today: "2025-11-24", source: "system" });
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "CASH", name: "Cash", type: "ASSET", active: true }, { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      if (path === "/suppliers/s1/credits") return json(fake.credits);
      if (path === "/purchase-bills/balances") {
        return json([{ id: "b1", paidPaise: 0, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: 60000 }, { id: "b2", paidPaise: 100000, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: 0 }, { id: "b3", paidPaise: 0, returnedPaise: 0, creditUsedPaise: 0, balanceDuePaise: 90000 }]);
      }
      if (path === "/purchase-bills") return json([bill("b1", "BILL-001/25-26"), bill("b2", "BILL-002/25-26"), bill("b3", "BILL-003/25-26", "s2")]);
      if (path === "/opening-supplier-credit-applications") return json(fake.uses);
      if (path === "/opening-supplier-credits/oc1/receipts") return json(fake.receipts);
      return json({}, 404);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(): ReturnType<typeof userEvent.setup> {
  const router = createMemoryRouter(
    [
      { path: "/suppliers/:id", element: <SupplierCreditsPanel supplierId="s1" open onOpenChange={() => undefined} /> },
      { path: "/supplier-returns/:returnId", element: <p>Return page</p> },
    ],
    { initialEntries: ["/suppliers/s1"] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

describe("Supplier credits list", () => {
  it("shows the server's rows verbatim with no total, and asks for used-up credits only when ticked", async () => {
    fake.credits = [RETURN_ROW, OPENING_ROW];
    const user = mount();
    expect(await screen.findByText("Credits from Orient Paper Mills", { selector: "h2" })).toBeTruthy();
    const rows = await screen.findAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(within(rows[1]!).getByText("1,234.57")).toBeTruthy();
    expect(within(rows[1]!).getByText("987.65")).toBeTruthy();
    expect(within(rows[1]!).getByText("on bill BILL-001")).toBeTruthy();
    expect(within(rows[2]!).getByText("Opening credit")).toBeTruthy();
    expect(screen.queryByText("1,487.66")).toBeNull();
    expect(fake.calls.some((c) => c.url.includes("all=true"))).toBe(false);
    await user.click(screen.getByLabelText("Show used-up credits"));
    await waitFor(() => expect(fake.calls.some((c) => c.path === "/suppliers/s1/credits" && c.url.includes("all=true"))).toBe(true));
  });

  it("offers no use button on a return credit, only a refund link to the return", async () => {
    fake.credits = [RETURN_ROW];
    const user = mount();
    expect(await screen.findByRole("link", { name: "Refund PR-001/25-26" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Use PR-001/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /on a bill/ })).toBeNull();
    await user.click(screen.getByRole("link", { name: "Refund PR-001/25-26" }));
    expect(await screen.findByText("Return page")).toBeTruthy();
    expect(writes()).toEqual([]);
  });
});

describe("Use an opening credit on a bill", () => {
  it("lists only this supplier's owing bills, prefills the smaller server figure, posts once and refetches", async () => {
    fake.credits = [OPENING_ROW];
    fake.post.push({ status: 400, body: CONFIRM });
    const user = mount();
    await user.click(await screen.findByRole("button", { name: "Use Opening credit on a bill" }));
    const options = await screen.findAllByRole("option", { name: /BILL-/ });
    expect(options.map((o) => o.textContent)).toEqual(["BILL-001/25-26 (owes ₹600.00)"]);
    await user.selectOptions(screen.getByLabelText(/^Bill/), "b1");
    expect((screen.getByLabelText("Amount") as HTMLInputElement).value).toBe("500.01");
    expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe("24/11/25");
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "700");
    expect(await screen.findByText("Only ₹500.01 of credit is left.")).toBeTruthy();
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "500");
    const before = creditReads();
    fake.credits = [{ ...OPENING_ROW, leftPaise: 1 }];
    await user.dblClick(screen.getByRole("button", { name: "Use credit" }));
    await user.click(await screen.findByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /Post anyway/ }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[0]).toMatchObject({ path: "/opening-supplier-credits/oc1/applications", body: { billId: "b1", amountPaise: 50000, appliedOn: "2025-11-24" } });
    expect(writes()[1]).toMatchObject({ path: "/opening-supplier-credits/oc1/applications", body: { billId: "b1", amountPaise: 50000, confirmBackdatedMonth: true } });
    await waitFor(() => expect(creditReads()).toBeGreaterThan(before));
    expect(await screen.findByText("0.01")).toBeTruthy();
  });

  it("shows the server's refusal in its own words", async () => {
    fake.credits = [OPENING_ROW];
    fake.post.push({ status: 400, body: { error: "That bill belongs to another supplier." } });
    const user = mount();
    await user.click(await screen.findByRole("button", { name: "Use Opening credit on a bill" }));
    await screen.findAllByRole("option", { name: /BILL-/ });
    await user.selectOptions(screen.getByLabelText(/^Bill/), "b1");
    await user.click(screen.getByRole("button", { name: "Use credit" }));
    expect(await screen.findByText("That bill belongs to another supplier.")).toBeTruthy();
    expect(writes()).toHaveLength(1);
  });
});

describe("Undo a use", () => {
  it("undoes a live use with the date, naming the bill", async () => {
    fake.credits = [{ ...OPENING_ROW, leftPaise: 0 }];
    fake.uses = [
      { id: "u1", openingSupplierCreditId: "oc1", billId: "b1", amountPaise: 60000, appliedOn: "2025-11-01", reversedOn: null },
      { id: "u0", openingSupplierCreditId: "oc1", billId: "b1", amountPaise: 1000, appliedOn: "2025-10-01", reversedOn: "2025-10-02" },
    ];
    const user = mount();
    await user.click(await screen.findByRole("button", { name: /Undo use of 600.00/ }));
    expect(screen.queryByRole("button", { name: /Undo use of 10.00/ })).toBeNull();
    expect(await screen.findByText("₹600.00 goes back to the credit and BILL-001/25-26 owes it again.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Undo use" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/opening-supplier-credit-applications/u1/undo", body: { reversedOn: "2025-11-24" } });
  });
});

describe("Refund received from the supplier", () => {
  it("starts on today with no account, refuses to send until chosen, refuses to send until chosen, then posts the chosen account", async () => {
    fake.credits = [OPENING_ROW];
    const user = mount();
    await user.click(await screen.findByRole("button", { name: "Refund Opening credit" }));
    expect(await screen.findByText("Refund ₹500.01 from Opening credit", { selector: "h2" })).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe("24/11/25"));
    await user.clear(screen.getByLabelText(/^Date/));
    expect((screen.getByLabelText(/^Received into/) as HTMLSelectElement).value).toBe("");
    await user.type(screen.getByLabelText("Amount"), "600");
    await user.click(screen.getByRole("button", { name: "Record refund" }));
    expect(await screen.findByText("Enter the date the refund was received.")).toBeTruthy();
    expect(screen.getByText("Choose the account the refund was received into.")).toBeTruthy();
    expect(screen.getByText("Only ₹500.01 is left on this credit.")).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "500.01");
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.selectOptions(screen.getByLabelText(/^Received into/), "HDFC");
    await user.click(screen.getByRole("button", { name: "Record refund" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/opening-supplier-credits/oc1/receipts", body: { amountPaise: 50001, receivedOn: "2025-10-22", moneyAccount: "HDFC" } });
    expect(writes()[0]?.body).not.toHaveProperty("paymentMode");
  });
});

describe("Cancel a refund", () => {
  it("cancels with no reason unless typed, and shows a refusal", async () => {
    fake.credits = [OPENING_ROW];
    fake.receipts = [
      { id: "r1", amountPaise: 40000, date: "2025-10-22", moneyAccount: "HDFC", paymentMode: null, paymentReference: null, cancelledOn: null, cancellationReason: null },
      { id: "r0", amountPaise: 5000, date: "2025-10-01", moneyAccount: "HDFC", paymentMode: null, paymentReference: null, cancelledOn: "2025-10-02", cancellationReason: null },
    ];
    fake.post.push({ status: 400, body: { error: "That refund was already cancelled." } });
    const user = mount();
    await user.click(await screen.findByRole("button", { name: /Cancel refund of 400.00/ }));
    expect(screen.queryByRole("button", { name: /Cancel refund of 50.00/ })).toBeNull();
    expect(await screen.findByText("₹400.00 received on 22/10/25 is reversed today and the credit becomes available again.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel refund" }));
    expect(await screen.findByText("That refund was already cancelled.")).toBeTruthy();
    expect(writes()[0]).toMatchObject({ path: "/opening-supplier-credit-receipts/r1/cancel", body: {} });
    await user.type(screen.getByLabelText(/^Reason/), "Paid in error");
    await user.click(screen.getByRole("button", { name: "Cancel refund" }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]?.body).toEqual({ reason: "Paid in error" });
  });
});
