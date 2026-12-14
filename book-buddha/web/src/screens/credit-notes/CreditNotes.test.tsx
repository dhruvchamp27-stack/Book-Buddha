// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { CreditNoteEditorPage } from "./CreditNoteEditorPage.js";
import { CreditNoteListPage } from "./CreditNoteListPage.js";
import { CreditNoteViewPage } from "./CreditNoteViewPage.js";
import { ReturnRefundPanel } from "./ReturnRefundPanel.js";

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

interface Call { method: string; path: string; body: Record<string, unknown> | undefined }
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// INV-002: 30 books at Rs 200, paid in cash. Preview figures are deliberately odd (not qty x rate).
const INVOICE = { id: "i2", number: "INV-002/25-26", businessId: "b1", customerId: "c1", status: "FINALIZED", paymentAccount: "CASH", listStatus: "PAID", balanceDuePaise: 0, lines: [] };
const RETURNABLE = [{ invoiceLineId: 7, itemId: "it1", description: "Book", soldQuantity: 30, returnedQuantity: 0, returnableQuantity: 30, unitPricePaise: 20000, taxRateBasisPoints: 0 }];
const PREVIEW = { subtotalPaise: 123457, taxType: "NONE", lines: [{ amountPaise: 123457 }], groups: [], taxPaise: 0, roundOffPaise: 0, totalPaise: 123457 };
const PREVIEW_1000 = { ...PREVIEW, subtotalPaise: 100000, lines: [{ amountPaise: 100000 }], totalPaise: 100000 };
const CONFIRM = { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } };

interface Fake {
  calls: Call[];
  preview: unknown;
  finalize: Array<{ status: number; body: unknown }>;
  refund: Array<{ status: number; body: unknown }>;
  cancel: { status: number; body: unknown };
  notes: unknown[];
  note: unknown;
  /** GET /subscription-lines answers. */
  subLines: Array<Record<string, unknown>>;
}
let fake: Fake;
const writes = (): Call[] => fake.calls.filter((c) => c.method !== "GET" && c.path !== "/credit-notes/preview");

beforeEach(() => {
  localStorage.clear();
  toast.success.mockClear();
  fake = {
    calls: [],
    preview: PREVIEW_1000,
    finalize: [],
    refund: [],
    cancel: { status: 200, body: { journalEntry: {} } },
    notes: [],
    subLines: [],
    note: {
      id: "cn1", invoiceId: "i2", number: "CN-001/25-26", reason: "Returned", status: "FINALIZED", noteDate: "2025-10-22", roundOffPaise: 0,
      lines: [{ description: "Book", quantity: 5, unitPricePaise: 20000, invoiceLineId: 7 }], totals: PREVIEW_1000,
    },
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const path = url.replace(/^\/api/, "").replace(/\?.*$/, "");
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
      fake.calls.push({ method, path, body });
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
      if (path === "/customers") return json([{ id: "c1", companyId: "co1", name: "Sunrise Public School", active: true }]);
      if (path === "/settings/today") return json({ today: "2025-11-24", source: "system" });
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "CASH", name: "Cash", type: "ASSET", active: true }, { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      if (path === "/subscription-lines") return json(fake.subLines);
      if (path === "/invoices/i2/returnable") return json(RETURNABLE);
      if (path === "/invoices/i2") return json(INVOICE);
      if (path === "/invoices") return json([{ ...INVOICE, invoiceDate: "2025-10-21" }]);
      if (path === "/credit-notes/preview") return json(fake.preview);
      if (path === "/credit-notes/return-and-refund") {
        const next = fake.refund.shift() ?? { status: 201, body: { creditNoteId: "cn1", refundId: "r1", balance: { refundablePaise: 100000, dischargedPaise: 100000, outstandingPaise: 0 } } };
        return json(next.body, next.status);
      }
      if (path === "/credit-notes" && method === "POST") return json({ id: "cn1", number: "CN-001/25-26" }, 201);
      if (path === "/credit-notes/cn1/finalize") {
        const next = fake.finalize.shift() ?? { status: 200, body: { journalEntry: {} } };
        return json(next.body, next.status);
      }
      if (path === "/credit-notes/cn1/cancel") return json(fake.cancel.body, fake.cancel.status);
      if (path === "/credit-notes/cn1/balance") return json({ refundablePaise: 100000, dischargedPaise: 0, outstandingPaise: 100000 });
      if (path === "/credit-notes/cn1/refunds" || path === "/credit-notes/cn1/applications") return json([]);
      if (path === "/credit-notes/cn1") return json(fake.note);
      if (path === "/credit-notes") return json(fake.notes);
      if (path === "/attachments") return json([]);
      return json({}, 404);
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
  { path: "/credit-notes/new", element: <CreditNoteEditorPage /> },
  { path: "/credit-notes/:id", element: <CreditNoteViewPage /> },
  { path: "/credit-notes", element: <p>List page</p> },
];

async function openEditor() {
  const user = userEvent.setup();
  const router = mount(editorRoutes, "/credit-notes/new?invoiceId=i2");
  const qty = await screen.findByRole("textbox", { name: "Return quantity for Book" });
  return { user, router, qty };
}

describe("Credit note editor", () => {
  it("shows the lotus CREDIT NOTE title, the invoice it is against and what can be returned", async () => {
    const { qty } = await openEditor();
    expect(screen.getByRole("heading", { name: "CREDIT NOTE" })).toBeTruthy();
    expect(await screen.findByText("Sunrise Public School", { exact: false })).toBeTruthy();
    expect(screen.getByRole("link", { name: "INV-002/25-26" })).toBeTruthy();
    expect(qty).toBeTruthy();
    expect((screen.getByLabelText(/^Note date/) as HTMLInputElement).value).toBe("24/11/25");
  });

  it("blocks a return above what is left, inline, and saves nothing", async () => {
    const { user, qty } = await openEditor();
    await user.type(qty, "31");
    expect(await screen.findByText("Only 30 can still be returned")).toBeTruthy();
    await user.type(screen.getByLabelText(/^Reason/), "Damaged");
    await user.click(screen.getByRole("button", { name: "Issue credit note" }));
    expect(await screen.findByText("Fix the quantities marked above.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("shows the server's preview figures, never its own", async () => {
    fake.preview = PREVIEW;
    const { user, qty } = await openEditor();
    await user.type(qty, "5");
    const totals = await screen.findByRole("region", { name: "Totals" });
    await waitFor(() => expect(within(totals).getAllByText("1,234.57").length).toBe(2)); // subtotal and total // not 5 x 200 = 1,000.00
    expect(screen.getAllByText("1,234.57").length).toBe(3); // the line amount, the subtotal and the total
    expect(fake.calls.find((c) => c.path === "/credit-notes/preview")?.body).toEqual({
      invoiceId: "i2",
      reason: "Return",
      lines: [{ itemId: "it1", description: "Book", quantity: 5, unitPricePaise: 20000, taxRateBasisPoints: 0, invoiceLineId: 7 }],
    });
  });

  it("needs a reason before it saves anything", async () => {
    const { user, qty } = await openEditor();
    await user.type(qty, "5");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Say why the goods came back.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("creates and issues 5 x Rs 200 = 1,000.00 with ONE confirm dialog, then opens the note", async () => {
    fake.finalize.push({ status: 400, body: CONFIRM });
    const { user, router, qty } = await openEditor();
    await user.type(qty, "5");
    await user.type(screen.getByLabelText(/^Reason/), "Customer returned books");
    await waitFor(() => expect(fake.calls.some((c) => c.path === "/credit-notes/preview")).toBe(true));
    expect((await screen.findAllByText("1,000.00")).length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Issue credit note" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(1);
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/credit-notes/cn1"));
    const w = writes();
    expect(w.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /credit-notes", "POST /credit-notes/cn1/finalize", "POST /credit-notes/cn1/finalize"]);
    expect(w[0]?.body).toEqual({
      invoiceId: "i2",
      reason: "Customer returned books",
      noteDate: "2025-11-24",
      lines: [{ itemId: "it1", description: "Book", quantity: 5, unitPricePaise: 20000, taxRateBasisPoints: 0, invoiceLineId: 7 }],
    });
    expect(w[1]?.body).toEqual({});
    expect(w[2]?.body).toEqual({ confirmBackdatedMonth: true });
    expect(await screen.findByText("CN-001/25-26 issued.")).toBeTruthy();
    expect(await screen.findByLabelText("Credit left")).toBeTruthy();
  });
});

describe("Credit note editor: previous subscription balance", () => {
  const SUB = (invoiceLineId: number, invoiceId: string, over: Record<string, unknown> = {}) => ({
    invoiceLineId, invoiceId, invoiceNumber: invoiceId === "i2" ? "INV-002/25-26" : "INV-099/25-26", itemId: "m1", itemName: "Wisdom Monthly",
    periodFrom: "2025-04-01", periodTo: "2026-03-31", toCollectOrPayBackPaise: 6000, balancePaise: 0, ...over,
  });
  beforeEach(() => {
    fake.subLines = [SUB(21, "i2"), SUB(22, "i2", { itemName: "Annual Digest", toCollectOrPayBackPaise: -9000 }), SUB(23, "other")];
    fake.preview = { subtotalPaise: 555500, taxType: "NONE", lines: [], groups: [], taxPaise: 0, roundOffPaise: 0, totalPaise: 555500 };
  });
  const add = async (user: ReturnType<typeof userEvent.setup>) =>
    user.click(await screen.findByRole("button", { name: "Add previous subscription balance" }));

  it("offers only this invoice's open lines, with the server's wording, and prefills the pay-back figure", async () => {
    const { user } = await openEditor();
    await add(user);
    const select = screen.getByLabelText("Subscription line, row 1");
    await waitFor(() => expect(within(select).queryAllByText(/Wisdom Monthly/, { exact: false }).length).toBeGreaterThan(0));
    expect(within(select).getByText("Sunrise Public School · INV-002/25-26 · Wisdom Monthly · ₹60.00 to pay back")).toBeTruthy();
    expect(within(select).getByText("Sunrise Public School · INV-002/25-26 · Annual Digest · ₹90.00 to collect")).toBeTruthy();
    expect(within(select).queryByText(/INV-099/, { exact: false })).toBeNull();
    expect(fake.calls.some((c) => c.path === "/subscription-lines")).toBe(true);
    await user.selectOptions(select, "21");
    expect((screen.getByLabelText("Amount (₹), row 1") as HTMLInputElement).value).toBe("60.00");
  });

  it("with only a balance row (no return quantity), previews, shows the server's total and saves the rows", async () => {
    const { user } = await openEditor();
    await add(user);
    const select = screen.getByLabelText("Subscription line, row 1");
    await waitFor(() => expect(within(select).queryAllByText(/Wisdom Monthly/, { exact: false }).length).toBeGreaterThan(0));
    await user.selectOptions(select, "21");
    const totals = await screen.findByRole("region", { name: "Totals" });
    await waitFor(() => expect(within(totals).getByText("Total").parentElement!.textContent).toContain("5,555.00"));
    const preview = fake.calls.filter((c) => c.path === "/credit-notes/preview").at(-1)!;
    expect(preview.body!.subscriptionSettlements).toEqual([{ invoiceLineId: 21, amountPaise: 6000 }]);
    expect(preview.body!.lines).toEqual([]);
    await user.type(screen.getByLabelText(/^Reason/), "Short delivery");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]!.body).toMatchObject({ invoiceId: "i2", reason: "Short delivery", lines: [], subscriptionSettlements: [{ invoiceLineId: 21, amountPaise: 6000 }] });
  });

  it("refuses a negative or zero amount on screen and saves nothing", async () => {
    const { user } = await openEditor();
    await add(user);
    const select = screen.getByLabelText("Subscription line, row 1");
    await waitFor(() => expect(within(select).queryAllByText(/Wisdom Monthly/, { exact: false }).length).toBeGreaterThan(0));
    await user.selectOptions(select, "21");
    await user.type(screen.getByLabelText(/^Reason/), "Short delivery");
    const amount = screen.getByLabelText("Amount (₹), row 1");
    await user.clear(amount);
    await user.type(amount, "-50");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Enter an amount above zero.")).toBeTruthy();
    expect(writes()).toHaveLength(0);
    expect(fake.calls.filter((c) => c.path === "/credit-notes/preview").every((c) => (c.body!.subscriptionSettlements as unknown[] | undefined) === undefined)).toBe(true);
    await user.clear(amount);
    await user.type(amount, "0");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Enter an amount above zero.")).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });

  it("without a return quantity or a balance row it still asks for one", async () => {
    const { user } = await openEditor();
    await user.type(screen.getByLabelText(/^Reason/), "x");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Enter a return quantity for at least one line.")).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });
});

describe("Credit note view", () => {
  const viewRoutes: RouteObject[] = [{ path: "/credit-notes/:id", element: <CreditNoteViewPage /> }];

  it("shows credit left from the balance and the Refund and Use buttons", async () => {
    mount(viewRoutes, "/credit-notes/cn1");
    const card = await screen.findByLabelText("Credit left");
    await waitFor(() => expect(within(card).getByText("1,000.00")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Refund" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Use on an invoice" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Refunds/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Uses/ })).toBeTruthy();
    expect(screen.getByRole("tab", { name: /Attachments/ })).toBeTruthy();
  });

  it("shows a row per previous subscription balance with the settled invoice and magazine", async () => {
    fake.note = {
      ...(fake.note as object), lines: [],
      subscriptionSettlements: [{ invoiceLineId: 21, amountPaise: 6000, invoiceNumber: "INV-004/25-26", itemName: "Sunrise Monthly" }],
      totals: { ...PREVIEW, subtotalPaise: 6000, lines: [], totalPaise: 6000 },
    };
    mount(viewRoutes, "/credit-notes/cn1");
    const label = await screen.findByText("Previous subscription balance — INV-004/25-26 · Sunrise Monthly");
    expect(within(label.closest("tr") as HTMLElement).getByText("60.00")).toBeTruthy();
  });

  it("shows the server's own words when cancelling is refused", async () => {
    fake.cancel = { status: 400, body: { error: "Cancel the refunds on this credit note first." } };
    const user = userEvent.setup();
    mount(viewRoutes, "/credit-notes/cn1");
    await user.click(await screen.findByRole("button", { name: "Cancel credit note…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel credit note" }));
    expect(await within(dialog).findByText("Cancel the refunds on this credit note first.")).toBeTruthy();
  });
});

describe("Credit note list", () => {
  it("offers a new credit note", async () => {
    mount([{ path: "/credit-notes", element: <CreditNoteListPage /> }], "/credit-notes");
    expect((await screen.findAllByRole("button", { name: "New credit note" })).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "New credit note" }).length).toBeGreaterThan(0);
  });

  it("lists notes with the invoice, customer, status and credit left", async () => {
    fake.notes = [{ id: "cn1", invoiceId: "i2", invoiceNumber: "INV-002/25-26", number: "CN-001/25-26", reason: "r", status: "FINALIZED", createdAt: "2025-10-22T09:00:00.000Z", totalPaise: 100000 }];
    mount([{ path: "/credit-notes", element: <CreditNoteListPage /> }], "/credit-notes");
    const row = (await screen.findByRole("link", { name: "CN-001/25-26" })).closest("tr")!;
    expect(await within(row).findByText("Sunrise Public School")).toBeTruthy();
    expect(within(row).getByRole("link", { name: "INV-002/25-26" })).toBeTruthy();
    expect(within(row).getByText("Issued")).toBeTruthy();
    await waitFor(() => expect(within(row).getAllByText("1,000.00")).toHaveLength(2)); // total, then credit left
  });
});

describe("Return goods and refund now", () => {
  function openPanel() {
    const user = userEvent.setup();
    mount([
      { path: "/invoices/i2", element: <ReturnRefundPanel invoice={{ id: "i2", number: "INV-002/25-26" }} open onOpenChange={() => undefined} /> },
      { path: "/credit-notes/:id", element: <p>Note page</p> },
    ], "/invoices/i2");
    return user;
  }

  it("starts on today with no account, and asks for the rest (nothing is sent)", async () => {
    const user = openPanel();
    expect(await screen.findByText("Return goods and refund now", { selector: "h2" })).toBeTruthy();
    expect(screen.getByText("Invoice INV-002/25-26 (paid at the time)")).toBeTruthy();
    await waitFor(() => expect((screen.getByLabelText(/^Date/) as HTMLInputElement).value).toBe("24/11/25"));
    await user.clear(screen.getByLabelText(/^Date/));
    expect((screen.getByLabelText(/^Refund from/) as HTMLSelectElement).value).toBe("");
    expect(screen.getByRole("option", { name: "Choose account" })).toBeTruthy();
    await screen.findByRole("textbox", { name: "Return quantity for Book" });
    await user.click(screen.getByRole("button", { name: "Return and refund" }));
    expect(await screen.findByText("Say why the goods came back.")).toBeTruthy();
    expect(screen.getByText("Enter the date of the return.")).toBeTruthy();
    expect(screen.getByText("Enter a return quantity for at least one line.")).toBeTruthy();
    expect(screen.getByText("Choose the account the refund is paid from.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("sends the schema's body, shows the server's summary, and reports success with a link", async () => {
    fake.refund.push({ status: 400, body: CONFIRM });
    const user = openPanel();
    const qty = await screen.findByRole("textbox", { name: "Return quantity for Book" });
    await user.type(screen.getByLabelText(/^Reason/), "Customer returned books");
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.type(qty, "5");
    await user.selectOptions(screen.getByLabelText(/^Refund from/), "CASH");
    await user.selectOptions(screen.getByLabelText("Mode"), "UPI");
    await user.type(screen.getByLabelText("Reference"), "UTR 99");
    expect(await screen.findByText("This returns goods worth ₹1,000.00 and pays ₹1,000.00 back from Cash.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Return and refund" }));
    const dialog = await screen.findByRole("dialog", { name: "Post with this date?" });
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    const posts = writes();
    expect(posts.map((c) => c.path)).toEqual(["/credit-notes/return-and-refund", "/credit-notes/return-and-refund"]);
    const body = {
      invoiceId: "i2",
      reason: "Customer returned books",
      noteDate: "2025-10-22",
      lines: [{ itemId: "it1", description: "Book", quantity: 5, unitPricePaise: 20000, taxRateBasisPoints: 0, invoiceLineId: 7 }],
      moneyAccount: "CASH",
      paymentMode: "UPI",
      paymentReference: "UTR 99",
    };
    expect(posts[0]?.body).toEqual(body);
    expect(posts[1]?.body).toEqual({ ...body, confirmBackdatedMonth: true });
    expect(toast.success.mock.calls[0]?.[0]).toBe("Returned and refunded ₹1,000.00");
    expect(toast.success.mock.calls[0]?.[1]).toMatchObject({ action: { label: "Open credit note" } });
  });

  it("keeps the panel and shows the server's text when it refuses", async () => {
    fake.refund.push({ status: 400, body: { error: "Pick the account the refund was paid from." } });
    const user = openPanel();
    const qty = await screen.findByRole("textbox", { name: "Return quantity for Book" });
    await user.type(screen.getByLabelText(/^Reason/), "x");
    await user.type(screen.getByLabelText(/^Date/), "22/10/25");
    await user.type(qty, "5");
    await user.selectOptions(screen.getByLabelText(/^Refund from/), "HDFC");
    await user.click(screen.getByRole("button", { name: "Return and refund" }));
    expect(await screen.findByText("Pick the account the refund was paid from.")).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
    expect((screen.getByLabelText(/^Reason/) as HTMLTextAreaElement).value).toBe("x");
  });
});
