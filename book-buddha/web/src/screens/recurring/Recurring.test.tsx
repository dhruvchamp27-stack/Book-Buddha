// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { everyLabel, nextRunDates, scheduleSentence } from "./api.js";
import { RecurringListPage } from "./RecurringListPage.js";
import { RecurringNewPage } from "./RecurringNewPage.js";
import { RecurringViewPage } from "./RecurringViewPage.js";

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
let calls: Call[];
let templates: Array<Record<string, unknown>>;
let generate: Record<string, unknown>;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const TOTALS = {
  subtotalPaise: 600000, discountPaise: 0, extraChargePaise: 0, taxablePaise: 600000, taxType: "NONE", groups: [],
  taxPaise: 0, preRoundTotalPaise: 600000, roundOffPaise: 0, totalPaise: 600000, lines: [{ amountPaise: 600000 }],
};
const tpl = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "t1", businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", taxType: "NONE", taxRateBasisPoints: 0,
  discountPaise: 0, extraChargePaise: 0, frequency: "MONTHLY", intervalCount: 1, startDate: "2025-10-01", nextRunDate: "2025-11-01",
  endDate: "2026-03-31", active: true, createdAt: "2025-10-01T00:00:00Z",
  lines: [{ description: "Monthly fee", quantity: 12, unitPricePaise: 50000 }], ...over,
});

beforeEach(() => {
  localStorage.clear();
  calls = [];
  templates = [tpl(), tpl({ id: "t2", customerId: "c2", frequency: "MONTHLY", intervalCount: 6, active: false, endDate: undefined })];
  generate = { asOfDate: "2025-11-05", invoices: [], failures: [] };
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path: path + url.search, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
      if (path === "/settings/today") return json({ today: "2025-11-05", source: "setting" });
      if (path === "/customers") return json([{ id: "c1", name: "Sunrise School", active: true }, { id: "c2", name: "Raman", active: true }]);
      if (path === "/projects") return json([]);
      if (path === "/items") return json([]);
      if (path === "/recurring-invoices") return json(templates);
      const m = /^\/recurring-invoices\/([^/]+)$/.exec(path);
      if (m !== null) {
        const t = templates.find((x) => x["id"] === m[1]);
        return t === undefined ? json({ error: "Recurring template x was not found." }, 400) : json(t);
      }
      return json({}, 404);
    }
    if (path === "/invoices/preview") return json(TOTALS);
    if (method === "POST" && path === "/recurring-invoices/generate") return json(generate);
    if (method === "POST" && path === "/recurring-invoices") return json(tpl({ id: String(body?.["id"]) }), 201);
    if (method === "POST" && path.endsWith("/deactivate")) return json(tpl({ active: false }));
    if (method === "PATCH") return json(tpl());
    return json({}, 404);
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
      { path: "/recurring", element: <RecurringListPage /> },
      { path: "/recurring/new", element: <RecurringNewPage /> },
      { path: "/recurring/:id", element: <RecurringViewPage /> },
      { path: "/invoices/:id/edit", element: <p>Invoice editor</p> },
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
const writes = (): Call[] => calls.filter((c) => c.method !== "GET" && c.path !== "/invoices/preview");

describe("schedule helpers", () => {
  it("words and dates follow the server's month-end rule", () => {
    expect(everyLabel("MONTHLY", 6)).toBe("6 months");
    expect(everyLabel("WEEKLY", 1)).toBe("1 week");
    expect(scheduleSentence("MONTHLY", 1, "2026-04-01", "2027-03-31")).toBe("Every month from 01/04/26 until 31/03/27.");
    expect(nextRunDates("2026-01-31", "MONTHLY", 1, "2026-01-31", undefined)).toEqual(["2026-01-31", "2026-02-28", "2026-03-31"]);
    expect(nextRunDates("2026-04-01", "MONTHLY", 1, "2026-04-01", "2026-05-15")).toEqual(["2026-04-01", "2026-05-01"]);
  });
});

describe("Recurring list", () => {
  it("shows each template with its status and the drafts line", async () => {
    setup("/recurring");
    const table = await screen.findByRole("table");
    await within(table).findByText("Sunrise School");
    expect(within(table).getByText("Active")).toBeTruthy();
    expect(within(table).getByText("Paused")).toBeTruthy();
    expect(within(table).getByText("1 month")).toBeTruthy();
    expect(within(table).getByText("6 months")).toBeTruthy();
    expect(within(table).getAllByText("01/11/25")).toHaveLength(2);
    expect(within(table).getByText("31/03/26")).toBeTruthy();
    expect(within(table).getByText("No end")).toBeTruthy();
    expect(screen.getByText("Invoices made this way are drafts. You issue them.")).toBeTruthy();
  });

  it("explains what a template is when there are none", async () => {
    templates = [];
    setup("/recurring");
    expect(await screen.findByText(/A template is an invoice you send again and again/)).toBeTruthy();
  });

  it("Pause sends PATCH active false; Resume sends true", async () => {
    const { user } = setup("/recurring");
    await user.click(await screen.findByRole("button", { name: "Pause Sunrise School" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: "PATCH", path: "/recurring-invoices/t1", body: { active: false } });
    await user.click(await screen.findByRole("button", { name: "Resume Raman" }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1]).toMatchObject({ method: "PATCH", path: "/recurring-invoices/t2", body: { active: true } });
  });

  it("Stop asks first, then calls deactivate", async () => {
    const { user } = setup("/recurring");
    await user.click(await screen.findByRole("button", { name: "Stop Sunrise School" }));
    expect(writes()).toHaveLength(0);
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/No more invoices will be made from it/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Stop template" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: "POST", path: "/recurring-invoices/t1/deactivate" });
  });

  it("Run due now names today, then lists the drafts made and the failures", async () => {
    generate = {
      asOfDate: "2025-11-05",
      invoices: [{ id: "i9", number: "INV-009/25-26", customerId: "c1" }],
      failures: [{ templateId: "t2", error: "The customer is inactive. Reactivate it first." }],
    };
    const { user } = setup("/recurring");
    await screen.findByText("Sunrise School");
    await user.click(screen.getByRole("button", { name: "Run due now" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Today is 05\/11\/25/)).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Run now" }));
    const panel = await screen.findByRole("region", { name: "Run result" });
    const link = within(panel).getByRole("link", { name: "INV-009/25-26" });
    expect(link.getAttribute("href")).toBe("/invoices/i9/edit");
    expect(within(panel).getByText(/The customer is inactive\. Reactivate it first\./)).toBeTruthy();
    expect(writes()[0]).toMatchObject({ method: "POST", path: "/recurring-invoices/generate", body: { asOfDate: "2025-11-05" } });
  });
});

describe("New template", () => {
  it("saves 'Every 6 months' as MONTHLY x 6 with paise and a client id, then opens the template", async () => {
    const { user, router } = setup("/recurring/new");
    await screen.findByLabelText(/^Customer/);
    await waitFor(() => expect(within(screen.getByLabelText(/^Customer/)).queryByText("Sunrise School")).toBeTruthy());
    await waitFor(() => expect(calls.some((c) => c.path.startsWith("/businesses"))).toBe(true));
    await user.selectOptions(screen.getByLabelText(/^Customer/), "c1");
    await user.type(screen.getByLabelText("Description, line 1"), "Monthly fee");
    await user.clear(screen.getByLabelText("Quantity, line 1"));
    await user.type(screen.getByLabelText("Quantity, line 1"), "12");
    await user.type(screen.getByLabelText("Rate, line 1"), "500.50");
    await user.click(screen.getByRole("button", { name: "Every 6 months" }));
    expect((screen.getByLabelText("Every") as HTMLInputElement).value).toBe("6");
    const start = screen.getByLabelText(/^Start date/);
    await user.clear(start);
    await user.type(start, "01/04/26");
    await user.tab();
    const end = screen.getByLabelText(/^End date/);
    await user.type(end, "31/03/27");
    await user.tab();
    expect(await screen.findByText(/Every 6 months from 01\/04\/26 until 31\/03\/27\. Next: 01\/04\/26, 01\/10\/26\./)).toBeTruthy();
    // The total on screen is the server's figure.
    expect((await screen.findAllByText("6,000.00")).length).toBeGreaterThan(0);
    await user.dblClick(screen.getByRole("button", { name: "Save template" }));
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/recurring\/.+/));
    const posts = writes().filter((c) => c.path === "/recurring-invoices");
    expect(posts).toHaveLength(1);
    const body = posts[0]!.body!;
    expect(body).toMatchObject({
      businessId: "b1", customerId: "c1", paymentAccount: "RECEIVABLES", frequency: "MONTHLY", intervalCount: 6,
      startDate: "2026-04-01", endDate: "2027-03-31", discountPaise: 0, extraChargePaise: 0, taxType: "NONE", taxRateBasisPoints: 0,
      lines: [{ description: "Monthly fee", quantity: 12, unitPricePaise: 50050 }],
    });
    expect(typeof body["id"]).toBe("string");
    expect("status" in body).toBe(false);
  });

  it("asks for a customer and a description before saving", async () => {
    const { user } = setup("/recurring/new");
    await user.click(await screen.findByRole("button", { name: "Save template" }));
    expect(await screen.findByText("Choose a customer.")).toBeTruthy();
    expect(screen.getByText("Enter a description.")).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });
});

describe("Template page", () => {
  it("shows the schedule, the lines with server totals and the no-edit note", async () => {
    setup("/recurring/t1");
    expect(await screen.findByRole("heading", { name: "Sunrise School" })).toBeTruthy();
    expect(screen.getByText(/stop this template and make a new one/)).toBeTruthy();
    expect(screen.getByText("Monthly fee")).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText("6,000.00").length).toBeGreaterThan(0));
    expect(screen.getByText(/Next run: 01\/11\/25\. After that: 01\/12\/25, 01\/01\/26\./)).toBeTruthy();
  });

  it("changing the next run date sends PATCH nextRunDate", async () => {
    const { user } = setup("/recurring/t1");
    await user.click(await screen.findByRole("button", { name: "Change next run date" }));
    const box = screen.getByLabelText(/^Next run date/);
    await user.clear(box);
    await user.type(box, "01/12/25");
    await user.tab();
    await user.click(screen.getByRole("button", { name: "Save date" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: "PATCH", path: "/recurring-invoices/t1", body: { nextRunDate: "2025-12-01" } });
  });

  it("Stop on the page confirms then deactivates", async () => {
    const { user } = setup("/recurring/t1");
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Stop template" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: "POST", path: "/recurring-invoices/t1/deactivate" });
  });
});
