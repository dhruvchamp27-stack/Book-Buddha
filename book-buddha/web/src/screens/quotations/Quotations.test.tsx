// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { QuotationEditPage } from "./QuotationEditPage.js";
import { QuotationListPage } from "./QuotationListPage.js";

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

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const row = (o: Record<string, unknown>) => ({
  businessId: "b1", customerId: "c1", invoiceDate: "2026-03-10", dueDate: "2026-03-25", status: "QUOTATION", listStatus: "QUOTATION",
  paymentAccount: "RECEIVABLES", totalPaise: 472000, paidPaise: 0, balanceDuePaise: 0, ...o,
});
const ROWS = [
  row({ id: "q3", number: "QUO-003/25-26", customerId: "c1", totalPaise: 472000 }),
  row({ id: "q2", number: "QUO-002/25-26", customerId: "c2", invoiceDate: "2026-03-02", totalPaise: 900000, convertedInvoiceId: "i1" }),
  row({ id: "i1", number: "INV-001/26-27", customerId: "c2", status: "DRAFT", listStatus: "DRAFT", totalPaise: 900000 }),
];

let calls: string[];
let convertAnswer: Response;
let rows: unknown[];
let details: Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
  calls = [];
  rows = ROWS;
  details = {};
  convertAnswer = json({ id: "i2", number: "INV-002/26-27", status: "DRAFT" }, 201);
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push(`${method} ${path}${url.search}`);
    if (method === "POST" && path.endsWith("/convert")) return convertAnswer.clone();
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
      if (path === "/settings/today") return json({ today: "2026-04-02", source: "setting" });
      if (path === "/customers") return json([{ id: "c1", name: "Raman", active: true }, { id: "c2", name: "Sunrise School", active: true }]);
      if (path === "/invoices") return json(rows);
      const m = /^\/invoices\/([^/]+)$/.exec(path);
      if (m !== null && details[m[1]!] !== undefined) return json(details[m[1]!]);
    }
    return json({ error: "not found" }, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(at: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/quotations", element: <QuotationListPage /> },
      { path: "/quotations/:id/edit", element: <QuotationEditPage /> },
      { path: "/invoices/:id/edit", element: <p>Invoice editor</p> },
      { path: "/invoices/:id", element: <p>Invoice view</p> },
    ],
    { initialEntries: [at] },
  );
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
  return { router, user: userEvent.setup() };
}

describe("Quotation list", () => {
  it("shows only quotations, with the server's totals, status and the invoice a converted one became", async () => {
    setup("/quotations");
    expect(screen.getByRole("heading", { name: "Quotations" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "New quotation" }).getAttribute("href")).toBe("/quotations/new");
    const draft = (await screen.findByRole("link", { name: "QUO-003/25-26" })).closest("tr") as HTMLElement;
    expect(within(draft).getByText("4,720.00")).toBeTruthy();
    expect(within(draft).getByText("Draft")).toBeTruthy();
    expect(within(draft).getByRole("button", { name: /Convert to invoice/ })).toBeTruthy();
    const done = screen.getByRole("link", { name: "QUO-002/25-26" }).closest("tr") as HTMLElement;
    expect(within(done).getByText("Converted")).toBeTruthy();
    expect(within(done).getByRole("link", { name: "→ INV-001/26-27" }).getAttribute("href")).toBe("/invoices/i1");
    expect(within(done).queryByRole("button", { name: /Convert to invoice/ })).toBeNull();
    // The invoice row in the same answer is not listed here.
    expect(screen.queryByRole("link", { name: "INV-001/26-27" })).toBeNull();
  });

  it("filters by number or customer", async () => {
    const { user } = setup("/quotations");
    await screen.findByRole("link", { name: "QUO-003/25-26" });
    await user.type(screen.getByRole("searchbox", { name: "Search quotations" }), "sunrise");
    expect(screen.queryByRole("link", { name: "QUO-003/25-26" })).toBeNull();
    expect(screen.getByRole("link", { name: "QUO-002/25-26" })).toBeTruthy();
  });

  it("says what a quotation is when there are none", async () => {
    rows = [];
    setup("/quotations");
    expect(await screen.findByText("No quotations yet")).toBeTruthy();
    expect(screen.getByText("A quotation shows a customer the price before you invoice. It posts nothing to your books.")).toBeTruthy();
  });

  it("Convert asks first, calls the convert route with no body, then opens the new invoice", async () => {
    const { user, router } = setup("/quotations");
    await user.click(await screen.findByRole("button", { name: /Convert to invoice, QUO-003/ }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Convert QUO-003/25-26 to an invoice?")).toBeTruthy();
    expect(within(dialog).getByText("A new draft invoice is made, dated today, with the next invoice number. The quotation is kept.")).toBeTruthy();
    expect(calls.some((c) => c.includes("/convert"))).toBe(false);
    await user.click(within(dialog).getByRole("button", { name: "Convert" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/invoices/i2/edit"));
    expect(calls.filter((c) => c.includes("/convert"))).toEqual(["POST /quotations/q3/convert"]);
    // The invoice lists are read again.
    await waitFor(() => expect(calls.filter((c) => c === "GET /invoices").length).toBeGreaterThan(1));
  });

  it("Keep as quotation closes the dialog and converts nothing", async () => {
    const { user } = setup("/quotations");
    await user.click(await screen.findByRole("button", { name: /Convert to invoice, QUO-003/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Keep as quotation" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(calls.some((c) => c.includes("/convert"))).toBe(false);
  });

  it("a second convert is refused in the server's words, with a link to the invoice it made", async () => {
    convertAnswer = json({ error: "This quotation has already been converted." }, 400);
    const { user, router } = setup("/quotations");
    await user.click(await screen.findByRole("button", { name: /Convert to invoice, QUO-003/ }));
    const dialog = await screen.findByRole("dialog");
    // Someone else converted it meanwhile: the next read of the list knows the invoice.
    rows = [{ ...(ROWS[0] as object), convertedInvoiceId: "i1" }, ROWS[1], ROWS[2]];
    await user.click(within(dialog).getByRole("button", { name: "Convert" }));
    expect(await within(dialog).findByText("This quotation has already been converted.")).toBeTruthy();
    const link = await within(dialog).findByRole("link", { name: "Open INV-001/26-27" });
    expect(link.getAttribute("href")).toBe("/invoices/i1");
    expect(router.state.location.pathname).toBe("/quotations");
  });

  it("row click opens the quotation editor", async () => {
    const { user, router } = setup("/quotations");
    const r = (await screen.findByRole("link", { name: "QUO-003/25-26" })).closest("tr") as HTMLElement;
    await user.click(await within(r).findByText("Raman"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/quotations/q3/edit"));
  });
});

describe("Converted quotation", () => {
  it("opens read-only with a link to the invoice and the server's totals", async () => {
    details["q2"] = {
      id: "q2", number: "QUO-002/25-26", status: "QUOTATION", businessId: "b1", customerId: "c2", invoiceDate: "2026-03-02",
      discountPaise: 0, extraChargePaise: 0, taxType: "NONE", taxRateBasisPoints: 0, paymentAccount: "RECEIVABLES",
      convertedInvoiceIds: ["i1"], convertedInvoiceId: "i1",
      lines: [{ id: "l1", description: "Atlas set", quantity: 10, unitPricePaise: 90000 }],
      totals: {
        subtotalPaise: 900000, discountPaise: 0, extraChargePaise: 0, taxablePaise: 900000, taxType: "NONE", groups: [], taxPaise: 0,
        preRoundTotalPaise: 900000, roundOffPaise: 0, totalPaise: 900000, lines: [{ amountPaise: 900000 }],
      },
    };
    details["i1"] = { id: "i1", number: "INV-001/26-27" };
    setup("/quotations/q2/edit");
    expect(await screen.findByRole("heading", { name: "Quotation QUO-002/25-26" })).toBeTruthy();
    const link = await screen.findByRole("link", { name: "INV-001/26-27" });
    expect(link.getAttribute("href")).toBe("/invoices/i1");
    expect(screen.getByText(/Converted to/)).toBeTruthy();
    expect(screen.getByText("Atlas set")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Totals" })).getAllByText("9,000.00").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Save quotation" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
