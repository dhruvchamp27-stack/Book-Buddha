// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { SupplierReturnEditorPage } from "./editor/SupplierReturnEditorPage.js";
import { ReturnAndRefundPanel } from "./ReturnAndRefundPanel.js";
import { SupplierRefundPanel } from "./SupplierRefundPanel.js";
import { SupplierReturnViewPage } from "./view/SupplierReturnViewPage.js";

const toast = vi.hoisted(() => ({ success: vi.fn() }));
vi.mock("sonner", () => ({ toast }));

// jsdom's AbortSignal is not the one Node's Request accepts; a real navigation builds a Request.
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

interface Call { method: string; path: string; query: string; body: Record<string, unknown> | undefined }
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const CONFIRM = { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } };

// PB-001: 120 x Novel A at Rs 150, paid at once. An earlier posted return already took 20 back.
const BILL = {
  id: "b1", businessId: "bz1", supplierId: "s1", number: "PB-001/25-26", billDate: "2025-10-01", taxType: "NONE", taxRateBasisPoints: 0,
  paymentAccount: "CASH", status: "FINALIZED", lines: [{ itemId: "it1", description: "Novel A", quantity: 120, unitPricePaise: 15000 }],
};
const EARLIER = { id: "pr0", billId: "b1", number: "PR-000/25-26", reason: "Old", returnDate: "2025-10-05", status: "FINALIZED", lines: [{ itemId: "it1", description: "Novel A", quantity: 20, unitPricePaise: 15000 }], valuePaise: 300000, postedValuePaise: 300000 };
const DRAFT_ELSEWHERE = { ...EARLIER, id: "pr9", status: "DRAFT" }; // a draft must not count as returned
const PR1 = { id: "pr1", billId: "b1", number: "PR-001/25-26", reason: "Damaged", returnDate: "2025-10-22", status: "FINALIZED", lines: [{ itemId: "it1", description: "Novel A", quantity: 10, unitPricePaise: 15000 }], valuePaise: 150000, postedValuePaise: 150000 };

interface Fake {
  calls: Call[];
  finalize: Array<{ status: number; body: unknown }>;
  refund: Array<{ status: number; body: unknown }>;
  cancel: { status: number; body: unknown };
  create: { status: number; body: unknown };
  balance: unknown;
  refunds: unknown[];
  preview: { status: number; body: unknown };
}
let fake: Fake;
const writes = (): Call[] => fake.calls.filter((c) => c.method !== "GET" && c.path !== "/purchase-returns/preview"); // the preview saves nothing

beforeEach(() => {
  localStorage.clear();
  toast.success.mockClear();
  fake = {
    calls: [], finalize: [], refund: [],
    cancel: { status: 200, body: { journalEntry: {} } },
    create: { status: 201, body: { id: "pr1", number: "PR-001/25-26" } },
    balance: { creditPaise: 150000, refundedPaise: 0, outstandingPaise: 150000 },
    refunds: [],
    preview: { status: 404, body: { error: "not found" } },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const [rawPath = "", query = ""] = url.split("?");
      const path = rawPath.replace(/^\/api/, "");
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
      fake.calls.push({ method, path, query, body });
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (path === "/businesses") return json([{ id: "bz1", companyId: "co1", name: "Main Store" }]);
      if (path === "/suppliers") return json([{ id: "s1", companyId: "co1", name: "Om Publishers", active: true }]);
      if (path === "/settings/today") return json({ today: "2025-11-24", source: "system" });
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "CASH", name: "Cash", type: "ASSET", active: true }, { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      if (path === "/purchase-bills/b1") return json(BILL);
      if (path === "/purchase-returns/preview") return json(fake.preview.body, fake.preview.status);
      if (path === "/purchase-returns" && method === "GET") return json([EARLIER, DRAFT_ELSEWHERE]);
      if (path === "/purchase-returns" && method === "POST") return json(fake.create.body, fake.create.status);
      if (path === "/purchase-returns/return-and-refund") {
        const next = fake.refund.shift() ?? { status: 201, body: { purchaseReturnId: "pr1", refundId: "r1", balance: { creditPaise: 150000, refundedPaise: 150000, outstandingPaise: 0 } } };
        return json(next.body, next.status);
      }
      if (path === "/purchase-returns/pr1/finalize") {
        const next = fake.finalize.shift() ?? { status: 200, body: { journalEntry: {} } };
        return json(next.body, next.status);
      }
      if (path === "/purchase-returns/pr1/cancel") return json(fake.cancel.body, fake.cancel.status);
      if (path === "/purchase-returns/pr1/balance") return json(fake.balance);
      if (path === "/purchase-returns/pr1/refunds" && method === "POST") {
        const next = fake.refund.shift() ?? { status: 201, body: { id: "r2", journalEntry: {}, balance: {} } };
        return json(next.body, next.status);
      }
      if (path === "/purchase-returns/pr1/refunds") return json(fake.refunds);
      if (path === "/purchase-returns/pr1") return json(PR1);
      if (path === "/supplier-refunds/r1/cancel") return json(fake.cancel.body, fake.cancel.status);
      if (path === "/audit-events") return json([{ action: "purchase_return.finalized", entityId: "pr1", occurredAt: "2025-10-22T09:00:00.000Z" }]);
      return json({ error: "not found" }, 404);
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function mount(routes: RouteObject[], at: string): ReturnType<typeof createMemoryRouter> {
  const router = createMemoryRouter(routes, { initialEntries: [at] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
  return router;
}

const editorRoutes: RouteObject[] = [
  { path: "/bills/:id/return", element: <SupplierReturnEditorPage /> },
  { path: "/supplier-returns/:returnId", element: <SupplierReturnViewPage /> },
  { path: "/bills/:id", element: <p>Bill page</p> },
];

async function openEditor() {
  const user = userEvent.setup();
  const router = mount(editorRoutes, "/bills/b1/return");
  const qty = await screen.findByRole("textbox", { name: "Return quantity for Novel A" });
  return { user, router, qty };
}

describe("Supplier return editor", () => {
  it("is titled Supplier return with the debit-note sub-line, and shows bought and already returned (posted returns only)", async () => {
    await openEditor();
    expect(screen.getByRole("heading", { name: "Debit note to supplier" })).toBeTruthy();
    expect(screen.getByText("Not a GST document")).toBeTruthy();
    await waitFor(() => expect(document.body.textContent).toContain("Om Publishers"), { timeout: 4000 });
    expect(screen.getByRole("link", { name: "PB-001/25-26" })).toBeTruthy();
    const row = screen.getByRole("textbox", { name: "Return quantity for Novel A" }).closest("tr")!;
    const cells = within(row).getAllByRole("cell").map((c) => c.textContent);
    expect(cells[1]).toBe("120"); // bought
    expect(cells[2]).toBe("20"); // already returned: the draft is not counted
    expect(fake.calls.some((c) => c.path === "/purchase-returns" && c.query === "billId=b1")).toBe(true);
    expect((screen.getByLabelText(/^Return date/) as HTMLInputElement).value).toBe("24/11/25");
  });

  it("blocks a return above 120 - 20 already returned, inline, and saves nothing", async () => {
    const { user, qty } = await openEditor();
    await user.type(qty, "101");
    expect(await screen.findByText("Only 100 can still be returned")).toBeTruthy();
    await user.type(screen.getByLabelText(/^Reason/), "Damaged");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByText("Fix the quantities marked above.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("needs a reason before it saves anything", async () => {
    const { user, qty } = await openEditor();
    await user.type(qty, "10");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByText("Say why the goods went back.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("does no money arithmetic: the callout names no figure before the server has one", async () => {
    const { user, qty } = await openEditor();
    await user.type(qty, "10");
    expect(screen.queryByText(/1,500/)).toBeNull();
  });

  it("shows what the return does from the server's preview: reduces what is owed", async () => {
    fake.preview = { status: 200, body: { totalPaise: 150000, fromPayablesPaise: 150000, toSupplierCreditsPaise: 0 } };
    const { user, qty } = await openEditor();
    await user.type(qty, "10");
    expect(await screen.findByText("This reduces what you owe Om Publishers by ₹1,500.00.", {}, { timeout: 3000 })).toBeTruthy();
    const call = fake.calls.find((c) => c.path === "/purchase-returns/preview")!;
    expect(call.body).toEqual({ billId: "b1", returnDate: "2025-11-24", lines: [{ itemId: "it1", description: "Novel A", quantity: 10, unitPricePaise: 15000 }] });
  });

  it("shows credit with the supplier when the server says the bill is already paid", async () => {
    fake.preview = { status: 200, body: { totalPaise: 150000, fromPayablesPaise: 0, toSupplierCreditsPaise: 150000 } };
    const { user, qty } = await openEditor();
    await user.type(qty, "10");
    expect(await screen.findByText("This gives you ₹1,500.00 credit with Om Publishers.", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("shows the server's own words when the preview is refused", async () => {
    fake.preview = { status: 400, body: { error: "Only 100 of Novel A can still be returned." } };
    const { user, qty } = await openEditor();
    await user.type(qty, "10");
    expect(await screen.findByText("Only 100 of Novel A can still be returned.", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("creates PR-001 (10 x Rs 150) with the schema's body and no number, posts it with ONE confirm, then shows the server's credit", async () => {
    fake.finalize.push({ status: 400, body: CONFIRM });
    const { user, router, qty } = await openEditor();
    await user.type(qty, "10");
    await user.type(screen.getByLabelText(/^Reason/), "Damaged in transit");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(1);
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/supplier-returns/pr1"));
    const w = writes();
    expect(w.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /purchase-returns", "POST /purchase-returns/pr1/finalize", "POST /purchase-returns/pr1/finalize"]);
    expect(w[0]?.body).toEqual({
      billId: "b1",
      reason: "Damaged in transit",
      returnDate: "2025-11-24",
      lines: [{ itemId: "it1", description: "Novel A", quantity: 10, unitPricePaise: 15000 }],
    });
    expect(w[0]?.body).not.toHaveProperty("number");
    expect(w[1]?.body).toEqual({});
    expect(w[2]?.body).toEqual({ confirmBackdatedMonth: true });
    expect(await screen.findByText("PR-001/25-26 posted.")).toBeTruthy();
    const card = await screen.findByLabelText("Credit left");
    await waitFor(() => expect(within(card).getByText("1,500.00")).toBeTruthy()); // the server's figure
  });

  it("shows the server's own words when it refuses the return, and keeps the typing", async () => {
    fake.create = { status: 400, body: { error: "Only 100 of Novel A can still be returned." } };
    const { user, qty } = await openEditor();
    await user.type(qty, "10");
    await user.type(screen.getByLabelText(/^Reason/), "Damaged");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByText("Only 100 of Novel A can still be returned.")).toBeTruthy();
    expect((screen.getByLabelText(/^Reason/) as HTMLTextAreaElement).value).toBe("Damaged");
  });
});

describe("Supplier return view", () => {
  const viewRoutes: RouteObject[] = [{ path: "/supplier-returns/:returnId", element: <SupplierReturnViewPage /> }];

  it("shows the number as the server sent it, the title, credit left and the three tabs", async () => {
    mount(viewRoutes, "/supplier-returns/pr1");
    expect(await screen.findByText("Number: PR-001/25-26")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Debit note to supplier" })).toBeTruthy();
    expect(screen.getAllByText("Not a GST document")).toHaveLength(1);
    const card = await screen.findByLabelText("Credit left");
    await waitFor(() => expect(within(card).getByText("1,500.00")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Refund" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Refunds/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Attachments" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "History" })).toBeTruthy();
  });

  it("shows the server's own words when cancelling is refused", async () => {
    fake.cancel = { status: 400, body: { error: "Cancel the refunds on this return first." } };
    const user = userEvent.setup();
    mount(viewRoutes, "/supplier-returns/pr1");
    await user.click(await screen.findByRole("button", { name: "Cancel debit note…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel debit note" }));
    expect(await within(dialog).findByText("Cancel the refunds on this return first.")).toBeTruthy();
    expect(writes()[0]?.body).toBeUndefined(); // the route takes no body
  });

  it("cancels a refund from the Refunds tab with the optional reason, and shows the server's refusal", async () => {
    fake.refunds = [{ id: "r1", amountPaise: 50000, date: "2025-10-25", moneyAccount: "HDFC", paymentMode: "UPI", paymentReference: "UTR1", cancelledOn: null, cancellationReason: null }];
    fake.cancel = { status: 400, body: { error: "This refund is on a bank line already reconciled." } };
    const user = userEvent.setup();
    mount(viewRoutes, "/supplier-returns/pr1");
    await user.click(await screen.findByRole("button", { name: /Cancel refund of 500.00/ }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText(/Reason/), "Wrong account");
    await user.click(within(dialog).getByRole("button", { name: "Cancel refund" }));
    expect(await within(dialog).findByText("This refund is on a bank line already reconciled.")).toBeTruthy();
    expect(writes()[0]).toMatchObject({ path: "/supplier-refunds/r1/cancel", body: { reason: "Wrong account" } });
  });
});

describe("Supplier refund panel", () => {
  function openPanel() {
    const user = userEvent.setup();
    mount([{ path: "/x", element: <SupplierRefundPanel source={{ returnId: "pr1", label: "PR-001/25-26", leftPaise: 150000 }} open onOpenChange={() => undefined} /> }], "/x");
    return user;
  }

  it("starts on today with no account, requires a date and an account, and sends nothing, requires them, and sends nothing", async () => {
    const user = openPanel();
    expect(await screen.findByText("Refund ₹1,500.00 on PR-001/25-26", { selector: "h2" })).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe("24/11/25"));
    await user.clear(screen.getByLabelText(/^Date/));
    expect((screen.getByLabelText(/^Refunded into/) as HTMLSelectElement).value).toBe("");
    await user.type(screen.getByLabelText("Amount"), "500");
    await user.click(screen.getByRole("button", { name: "Record refund" }));
    expect(await screen.findByText("Enter the date the refund was received.")).toBeTruthy();
    expect(screen.getByText("Choose the account the refund was received into.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("refuses more than the credit left and sends the schema's body with a picked account", async () => {
    fake.refund.push({ status: 400, body: CONFIRM });
    const user = openPanel();
    await user.type(screen.getByLabelText("Amount"), "1500.01");
    expect(await screen.findByText("Only ₹1,500.00 is left to get back on this return.")).toBeTruthy();
    await user.clear(screen.getByLabelText("Amount"));
    await user.type(screen.getByLabelText("Amount"), "1500");
    await user.type(screen.getByLabelText(/^Date/), "25/10/25");
    await user.selectOptions(screen.getByLabelText(/^Refunded into/), "HDFC");
    await user.selectOptions(screen.getByLabelText("Mode"), "UPI");
    await user.type(screen.getByLabelText("Reference"), "UTR 7");
    await user.click(screen.getByRole("button", { name: "Record refund" }));
    const dialog = await screen.findByRole("dialog", { name: "Post with this date?" });
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const body = { amountPaise: 150000, refundedOn: "2025-10-25", moneyAccount: "HDFC", paymentMode: "UPI", paymentReference: "UTR 7" };
    expect(writes().map((c) => c.path)).toEqual(["/purchase-returns/pr1/refunds", "/purchase-returns/pr1/refunds"]);
    expect(writes()[0]?.body).toEqual(body);
    expect(writes()[1]?.body).toEqual({ ...body, confirmBackdatedMonth: true });
  });
});

describe("Return and refund now (supplier)", () => {
  function openPanel() {
    const user = userEvent.setup();
    mount([
      { path: "/bills/b1", element: <ReturnAndRefundPanel billId="b1" open onOpenChange={() => undefined} /> },
      { path: "/supplier-returns/:returnId", element: <p>Return page</p> },
    ], "/bills/b1");
    return user;
  }

  it("starts with no date and no account, and asks for them (nothing is sent)", async () => {
    const user = openPanel();
    expect(await screen.findByText("Return goods and get the money back now", { selector: "h2" })).toBeTruthy();
    expect(await screen.findByText("Bill PB-001/25-26 (paid at the time)")).toBeTruthy();
    expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/^Refund received into/) as HTMLSelectElement).value).toBe("");
    await screen.findByRole("textbox", { name: "Return quantity for Novel A" });
    await user.click(screen.getByRole("button", { name: "Return and refund" }));
    expect(await screen.findByText("Say why the goods went back.")).toBeTruthy();
    expect(screen.getByText("Enter the date of the return.")).toBeTruthy();
    expect(screen.getByText("Enter a return quantity for at least one line.")).toBeTruthy();
    expect(screen.getByText("Choose the account the refund is received into.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("names the refund amount from the server's preview", async () => {
    fake.preview = { status: 200, body: { totalPaise: 150000, fromPayablesPaise: 0, toSupplierCreditsPaise: 150000 } };
    const user = openPanel();
    const qty = await screen.findByRole("textbox", { name: "Return quantity for Novel A" });
    await user.type(screen.getByLabelText(/^Date/), "24/11/25");
    await user.type(qty, "10");
    expect(await screen.findByText(/The supplier pays back ₹1,500\.00\./, {}, { timeout: 3000 })).toBeTruthy();
  });

  it("sends the schema's body with no number, and reports the server's refunded figure", async () => {
    const user = openPanel();
    const qty = await screen.findByRole("textbox", { name: "Return quantity for Novel A" });
    await user.type(screen.getByLabelText(/^Reason/), "Damaged");
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.type(qty, "10");
    await user.selectOptions(screen.getByLabelText(/^Refund received into/), "CASH");
    await user.selectOptions(screen.getByLabelText("Mode"), "UPI");
    await user.type(screen.getByLabelText("Reference"), "UTR 99");
    await user.click(screen.getByRole("button", { name: "Return and refund" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(writes()).toHaveLength(1);
    expect(writes()[0]?.path).toBe("/purchase-returns/return-and-refund");
    expect(writes()[0]?.body).toEqual({
      billId: "b1",
      reason: "Damaged",
      returnDate: "2025-10-22",
      lines: [{ itemId: "it1", description: "Novel A", quantity: 10, unitPricePaise: 15000 }],
      moneyAccount: "CASH",
      paymentMode: "UPI",
      paymentReference: "UTR 99",
    });
    expect(toast.success.mock.calls[0]?.[0]).toBe("Returned and refunded ₹1,500.00");
    expect(toast.success.mock.calls[0]?.[1]).toMatchObject({ action: { label: "Open debit note" } });
  });

  it("keeps the panel and shows the server's text when it refuses", async () => {
    fake.refund.push({ status: 400, body: { error: "This bill was on credit: make the purchase return, then record the refund of what is left." } });
    const user = openPanel();
    const qty = await screen.findByRole("textbox", { name: "Return quantity for Novel A" });
    await user.type(screen.getByLabelText(/^Reason/), "x");
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.type(qty, "10");
    await user.selectOptions(screen.getByLabelText(/^Refund received into/), "HDFC");
    await user.click(screen.getByRole("button", { name: "Return and refund" }));
    expect(await screen.findByText(/This bill was on credit/)).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/^Reason/) as HTMLTextAreaElement).value).toBe("x");
  });
});
