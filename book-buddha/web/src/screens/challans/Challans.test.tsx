// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider, type RouteObject } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { ChallanEditorPage } from "./ChallanEditorPage.js";
import { ChallanListPage } from "./ChallanListPage.js";
import { ChallanViewPage } from "./ChallanViewPage.js";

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

// INV-005: Bal Bharti, 2 copies an issue for 6 issues = 12 ordered, 4 already delivered. Prices exist on the server only.
const INVOICE = {
  id: "i5", number: "INV-005/26-27", businessId: "b1", customerId: "c1", status: "FINALIZED", listStatus: "ISSUED",
  lines: [{ id: "7", itemId: "it1", description: "Bal Bharti", quantity: 12, unitPricePaise: 5000, copiesPerIssue: 2, issues: 6 }],
};
const DELIVERY = [{ invoiceLineId: 7, itemId: "it1", itemName: "Bal Bharti", ordered: 12, delivered: 4, pending: 8, challans: [] }];
const challan = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "ch1", businessId: "b1", customerId: "c1", invoiceId: "i5", invoiceNumber: "INV-005/26-27", customerName: "Sunrise Public School",
  number: "CH-001/26-27", challanDate: "2026-12-10", status: "FINALIZED", notes: null, cancelReason: null, totalPaise: 10000,
  lines: [{ id: "l1", invoiceLineId: 7, itemId: "it1", itemName: "Bal Bharti", copies: 2, ratePaise: 5000, amountPaise: 10000 }],
  ...over,
});

interface Fake {
  calls: Call[];
  finalize: Array<{ status: number; body: unknown }>;
  create: { status: number; body: unknown };
  cancel: { status: number; body: unknown };
  list: unknown[];
  one: unknown;
}
let fake: Fake;
const writes = (): Call[] => fake.calls.filter((c) => c.method !== "GET");

beforeEach(() => {
  localStorage.clear();
  toast.success.mockClear();
  fake = {
    calls: [],
    finalize: [],
    create: { status: 201, body: challan({ status: "DRAFT", number: "CH-002/26-27", id: "ch2" }) },
    cancel: { status: 200, body: challan({ status: "CANCELLED", cancelReason: "Wrong customer" }) },
    list: [challan()],
    one: challan(),
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const [rawPath = "", query = ""] = url.replace(/^\/api/, "").split("?");
      const path = rawPath;
      const body = typeof init?.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined;
      fake.calls.push({ method, path, query, body });
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
      if (path === "/customers") return json([{ id: "c1", companyId: "co1", name: "Sunrise Public School", active: true }]);
      if (path === "/settings/today") return json({ today: "2026-12-14", source: "system" });
      if (path === "/subscription-lines") return json([{ invoiceLineId: 7, invoiceId: "i5", invoiceNumber: "INV-005/26-27" }]);
      if (path === "/invoices/i5/subscription") return json(DELIVERY);
      if (path === "/invoices/i5") return json(INVOICE);
      if (path === "/challans" && method === "POST") return json(fake.create.body, fake.create.status);
      if (path === "/challans") return json(fake.list);
      if (path === "/challans/ch2/finalize") {
        const next = fake.finalize.shift() ?? { status: 200, body: challan({ id: "ch2", number: "CH-002/26-27" }) };
        return json(next.body, next.status);
      }
      if (path === "/challans/ch1/finalize") {
        const next = fake.finalize.shift() ?? { status: 200, body: challan() };
        return json(next.body, next.status);
      }
      if (path === "/challans/ch1/cancel") return json(fake.cancel.body, fake.cancel.status);
      if (path === "/challans/ch2" && method === "GET") return json(challan({ id: "ch2", number: "CH-002/26-27" }));
      if (path === "/challans/ch1") return json(fake.one);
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

const routes: RouteObject[] = [
  { path: "/challans", element: <ChallanListPage /> },
  { path: "/challans/new", element: <ChallanEditorPage /> },
  { path: "/challans/:id/edit", element: <ChallanEditorPage /> },
  { path: "/challans/:id", element: <ChallanViewPage /> },
  { path: "/invoices/:id", element: <p>Invoice page</p> },
];

describe("Challan list", () => {
  it("shows number, date, customer, invoice, magazines, copies and status, and a row opens the challan", async () => {
    const user = userEvent.setup();
    const router = mount(routes, "/challans");
    const row = (await screen.findByRole("link", { name: "CH-001/26-27" })).closest("tr")!;
    expect(within(row).getByText("10/12/26")).toBeTruthy();
    expect(within(row).getByText("Sunrise Public School")).toBeTruthy();
    expect(within(row).getByRole("link", { name: "INV-005/26-27" }).getAttribute("href")).toBe("/invoices/i5");
    expect(within(row).getByText("Bal Bharti")).toBeTruthy();
    expect(within(row).getByText("Finalised")).toBeTruthy();
    expect(screen.queryByText(/₹/)).toBeNull();
    await user.click(within(row).getByRole("link", { name: "CH-001/26-27" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/challans/ch1"));
  });

  it("passes ?invoiceLineId= (and invoiceId, customerId) through to GET /challans", async () => {
    mount(routes, "/challans?invoiceLineId=7&invoiceId=i5&customerId=c1");
    await screen.findByRole("link", { name: "CH-001/26-27" });
    const q = new URLSearchParams(fake.calls.find((c) => c.path === "/challans")?.query);
    expect(q.get("invoiceLineId")).toBe("7");
    expect(q.get("invoiceId")).toBe("i5");
    expect(q.get("customerId")).toBe("c1");
  });

  it("filters by status with a tab, asking the server", async () => {
    const user = userEvent.setup();
    mount(routes, "/challans");
    await screen.findByRole("link", { name: "CH-001/26-27" });
    await user.click(screen.getByRole("tab", { name: "Drafts" }));
    await waitFor(() => expect(fake.calls.some((c) => c.path === "/challans" && new URLSearchParams(c.query).get("status") === "DRAFT")).toBe(true));
  });
});

describe("Challan editor", () => {
  async function openFromInvoice() {
    const user = userEvent.setup();
    const router = mount(routes, "/challans/new?invoiceId=i5");
    const copies = await screen.findByRole("textbox", { name: "Copies for Bal Bharti" });
    return { user, router, copies: copies as HTMLInputElement };
  }

  it("preselects the customer and invoice from ?invoiceId= and prefills copies per issue, with Ordered / Delivered / Pending and no money", async () => {
    const { copies } = await openFromInvoice();
    expect(copies.value).toBe("2");
    expect((await screen.findByLabelText(/^Customer/) as HTMLSelectElement).value).toBe("c1");
    await waitFor(() => expect((screen.getByLabelText(/^Invoice/) as HTMLSelectElement).value).toBe("i5"));
    const row = copies.closest("tr")!;
    expect(within(row).getByText("12")).toBeTruthy(); // ordered
    expect(within(row).getByText("4")).toBeTruthy(); // delivered
    expect(within(row).getByText("8")).toBeTruthy(); // pending
    expect(document.body.textContent).not.toMatch(/₹|Rs/);
    expect((screen.getByLabelText(/^Challan date/) as HTMLInputElement).value).toBe("14/12/26");
  });

  it("pairs copies per issue by line id when the invoice and delivery lists come in different orders", async () => {
    const two = {
      ...INVOICE,
      lines: [
        { id: "8", itemId: "it2", description: "Champak", quantity: 36, unitPricePaise: 3000, copiesPerIssue: 3, issues: 12 },
        { id: "7", itemId: "it1", description: "Bal Bharti", quantity: 12, unitPricePaise: 5000, copiesPerIssue: 2, issues: 6 },
      ],
    };
    const delivery = [...DELIVERY, { invoiceLineId: 8, itemId: "it2", itemName: "Champak", ordered: 36, delivered: 0, pending: 36, challans: [] }];
    const base = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url === "/api/invoices/i5") return json(two);
      if (url === "/api/invoices/i5/subscription") return json(delivery);
      return base(url, init);
    }));
    mount(routes, "/challans/new?invoiceId=i5");
    expect(((await screen.findByRole("textbox", { name: "Copies for Bal Bharti" })) as HTMLInputElement).value).toBe("2");
    expect((screen.getByRole("textbox", { name: "Copies for Champak" }) as HTMLInputElement).value).toBe("3");
  });

  it("sends notes: null when Notes is cleared on a draft", async () => {
    fake.one = challan({ status: "DRAFT", notes: "Old note" });
    const user = userEvent.setup();
    mount(routes, "/challans/ch1/edit");
    const notes = (await screen.findByLabelText("Notes")) as HTMLTextAreaElement;
    await waitFor(() => expect(notes.value).toBe("Old note"));
    await user.clear(notes);
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(writes().length).toBe(1));
    expect(writes()[0]?.body).toMatchObject({ notes: null });
  });

  it("saves a draft without a number, sending only the lines with copies", async () => {
    const { user, router, copies } = await openFromInvoice();
    await user.clear(copies);
    await user.type(copies, "3");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/challans/ch2"));
    const post = writes()[0]!;
    expect(post.path).toBe("/challans");
    expect(post.body).toEqual({ businessId: "b1", customerId: "c1", invoiceId: "i5", challanDate: "2026-12-14", lines: [{ invoiceLineId: 7, copies: 3 }] });
    expect(post.body).not.toHaveProperty("number");
  });

  it("skips a line left at 0 or blank, and needs at least one line", async () => {
    const { user, copies } = await openFromInvoice();
    await user.clear(copies);
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    expect(await screen.findByText("Enter copies for at least one magazine.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });

  it("finalises with ONE back-dating confirm, retries with confirmBackdatedMonth, and shows the number", async () => {
    fake.finalize = [{ status: 400, body: CONFIRM }];
    const { user, router } = await openFromInvoice();
    await user.click(screen.getByRole("button", { name: "Finalise" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/challans/ch2"));
    const fin = writes().filter((c) => c.path === "/challans/ch2/finalize");
    expect(fin.map((c) => c.body)).toEqual([{}, { confirmBackdatedMonth: true }]);
    expect(await screen.findByText("CH-002/26-27 finalised.")).toBeTruthy();
  });

  it("shows the server's short message when it refuses (over-delivery)", async () => {
    fake.create = { status: 400, body: { error: "Only 8 copies are left to deliver.", code: "VALIDATION" } };
    const { user } = await openFromInvoice();
    await user.click(screen.getByRole("button", { name: "Finalise" }));
    expect(await screen.findByText("Only 8 copies are left to deliver.")).toBeTruthy();
  });

  it("edits a draft with its own copies and sends them with PUT", async () => {
    fake.one = challan({ status: "DRAFT", number: "CH-001/26-27", lines: [{ id: "l1", invoiceLineId: 7, itemId: "it1", itemName: "Bal Bharti", copies: 5, ratePaise: 0, amountPaise: 0 }] });
    const user = userEvent.setup();
    mount(routes, "/challans/ch1/edit");
    const copies = (await screen.findByRole("textbox", { name: "Copies for Bal Bharti" })) as HTMLInputElement;
    expect(copies.value).toBe("5");
    await user.clear(copies);
    await user.type(copies, "4");
    await user.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(writes().length).toBe(1));
    expect(writes()[0]).toMatchObject({ method: "PUT", path: "/challans/ch1", body: { challanDate: "2026-12-10", lines: [{ invoiceLineId: 7, copies: 4 }] } });
  });
});

describe("Challan view", () => {
  it("shows number, date, customer, invoice link, lines and status, with Print and Cancel for a finalised challan", async () => {
    mount(routes, "/challans/ch1");
    expect(await screen.findByRole("heading", { name: "CH-001/26-27" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "INV-005/26-27" }).getAttribute("href")).toBe("/invoices/i5");
    expect(screen.getAllByText("Bal Bharti").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Finalised").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Print" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel challan…" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Finalise" })).toBeNull();
  });

  it("prints with window.print() and the page shows no ₹ figures at all", async () => {
    const print = vi.fn();
    vi.stubGlobal("print", print);
    const user = userEvent.setup();
    mount(routes, "/challans/ch1");
    await screen.findByRole("heading", { name: "CH-001/26-27" });
    expect(document.body.textContent).not.toMatch(/₹|Rs|100\.00|50\.00/);
    // everything but the document is marked to hide when printing
    expect(document.querySelectorAll('[data-print="hide"]').length).toBeGreaterThan(0);
    await user.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledTimes(1);
  });

  it("a draft offers Edit and Finalise (with the back-dating confirm) and no Cancel", async () => {
    fake.one = challan({ status: "DRAFT" });
    fake.finalize = [{ status: 400, body: CONFIRM }];
    const user = userEvent.setup();
    mount(routes, "/challans/ch1");
    await screen.findByRole("heading", { name: "CH-001/26-27" });
    expect(screen.getByRole("link", { name: "Edit" }).getAttribute("href")).toBe("/challans/ch1/edit");
    expect(screen.queryByRole("button", { name: "Cancel challan…" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Finalise" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(writes().filter((c) => c.path === "/challans/ch1/finalize").length).toBe(2));
    expect(writes()[1]?.body).toEqual({ confirmBackdatedMonth: true });
  });

  it("I4: a challan dated on or before the opening date asks the same confirm and resends with confirmBeforeOpening", async () => {
    fake.one = challan({ status: "DRAFT" });
    fake.finalize = [{ status: 400, body: { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BEFORE_OPENING"], openingDate: "2026-04-01" } } }];
    const user = userEvent.setup();
    mount(routes, "/challans/ch1");
    await screen.findByRole("heading", { name: "CH-001/26-27" });
    await user.click(screen.getByRole("button", { name: "Finalise" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("on or before your opening date");
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(writes().filter((c) => c.path === "/challans/ch1/finalize").length).toBe(2));
    expect(writes()[1]?.body).toEqual({ confirmBeforeOpening: true });
  });

  it("cancel needs a reason, then posts it", async () => {
    const user = userEvent.setup();
    mount(routes, "/challans/ch1");
    await user.click(await screen.findByRole("button", { name: "Cancel challan…" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel challan" }));
    expect(await within(dialog).findByText("Say why the challan is cancelled.")).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.type(within(dialog).getByLabelText(/^Reason/), "Wrong customer");
    await user.click(within(dialog).getByRole("button", { name: "Cancel challan" }));
    await waitFor(() => expect(writes().length).toBe(1));
    expect(writes()[0]).toMatchObject({ path: "/challans/ch1/cancel", body: { reason: "Wrong customer" } });
    expect(toast.success).toHaveBeenCalled();
  });
});
