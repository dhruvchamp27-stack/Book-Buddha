// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { BUSINESSES, CUSTOMERS, PROJECTS, FIXTURE_TODAY, INVOICES, INVOICES_WITHOUT_AMOUNTS, SUMMARY } from "./fixtures.js";
import { InvoiceListPage } from "./InvoiceListPage.js";

type Mode = {
  invoices: unknown;
  invoicesStatus: number;
  summary: "ok" | "404" | "500";
  pending: boolean;
};
let mode: Mode;
let urls: string[];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  localStorage.clear();
  urls = [];
  mode = { invoices: INVOICES, invoicesStatus: 200, summary: "ok", pending: false };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      urls.push(url);
      if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json(BUSINESSES);
      if (url.startsWith("/api/customers")) return json(CUSTOMERS);
      if (url.startsWith("/api/projects")) return json(PROJECTS);
      if (url.startsWith("/api/settings/today")) return json({ today: FIXTURE_TODAY, source: "system" });
      // The summary route must be matched before the list route: one is a prefix of the other.
      if (url.startsWith("/api/invoices/summary")) {
        if (mode.summary === "ok") return json(SUMMARY);
        return json({ message: "nope" }, mode.summary === "404" ? 404 : 500);
      }
      if (url.startsWith("/api/invoices")) {
        if (mode.pending) return new Promise<Response>(() => undefined);
        return json(mode.invoicesStatus === 200 ? mode.invoices : { message: "boom" }, mode.invoicesStatus);
      }
      return new Response("{}", { status: 404 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function SwitchTo({ id }: { id: string }) {
  const { setBusinessId } = useCurrentBusiness();
  return <button onClick={() => setBusinessId(id)}>Switch business</button>;
}

function Where() {
  const loc = useLocation();
  return <output aria-label="where">{loc.pathname + loc.search}</output>;
}
const where = (): string => screen.getByLabelText("where").textContent ?? "";

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <BusinessProvider>
          <SwitchTo id="b1" />
          <InvoiceListPage />
          <Where />
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const tab = (name: RegExp): HTMLElement => screen.getByRole("tab", { name });
const rowOf = (n: string): HTMLElement => screen.getByText(n).closest("tr") as HTMLElement;

async function loaded(): Promise<void> {
  await screen.findByText("INV-001/25-26");
}

describe("Invoice list page", () => {
  it("never shows a quotation", async () => {
    renderPage();
    await loaded();
    expect(screen.queryByText("QUO-001/25-26")).toBeNull();
    expect(screen.getAllByText(/^INV-00\d\/25-26$/)).toHaveLength(5);
  });

  it("counts every tab from the rows: All 5, Drafts 1, Unpaid 2, Overdue 1, Paid 1, Cancelled 1", async () => {
    renderPage();
    await loaded();
    expect(tab(/^All\s*5$/)).toBeTruthy();
    expect(tab(/^Drafts\s*1$/)).toBeTruthy();
    expect(tab(/^Unpaid\s*2$/)).toBeTruthy();
    expect(tab(/^Overdue\s*1$/)).toBeTruthy();
    expect(tab(/^Paid\s*1$/)).toBeTruthy();
    expect(tab(/^Cancelled\s*1$/)).toBeTruthy();
  });

  it("is a real tablist: arrow keys move between tabs and filter the rows", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    const list = screen.getByRole("tablist", { name: "Filter by status" });
    expect(within(list).getAllByRole("tab")).toHaveLength(6);
    tab(/^All/).focus();
    await user.keyboard("{ArrowRight}");
    expect(tab(/^Drafts/).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByText("INV-002/25-26")).toBeNull();
    expect(screen.getByText("INV-001/25-26")).toBeTruthy();
    await user.keyboard("{End}");
    expect(tab(/^Cancelled/).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText("INV-005/25-26")).toBeTruthy();
  });

  it("Unpaid tab = issued + partly paid; Overdue tab = the ones with days overdue", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(tab(/^Unpaid/));
    expect(screen.getByText("INV-002/25-26")).toBeTruthy();
    expect(screen.getByText("INV-003/25-26")).toBeTruthy();
    expect(screen.queryByText("INV-004/25-26")).toBeNull();
    await user.click(tab(/^Overdue/));
    expect(screen.queryByText("INV-002/25-26")).toBeNull();
    expect(screen.getByText("INV-003/25-26")).toBeTruthy();
  });

  it("shows the totals row: the sum of the given amounts of shown, non-cancelled invoices", async () => {
    renderPage();
    await loaded();
    const foot = screen.getByText("Total · 5 invoices shown").closest("tr") as HTMLElement;
    expect(within(foot).getByText("10,500.00")).toBeTruthy();
    expect(within(foot).getByText("7,000.00")).toBeTruthy();
    expect(screen.getByText("Showing 1–5 of 5")).toBeTruthy();
  });

  it("fills the four money tiles from the summary; clicking Overdue selects the Overdue tab, again returns to All", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    const overdue = await screen.findByRole("button", { name: /Overdue.*₹4,000\.00/ });
    expect(overdue.getAttribute("aria-pressed")).toBe("false");
    expect(within(overdue).getByText("1 invoice · oldest 11 days late")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Not due yet.*₹2,000\.00/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Drafts.*₹1,000\.00/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Paid, last 30 days.*₹3,000\.00/ })).toBeTruthy();
    await user.click(overdue);
    expect(tab(/^Overdue/).getAttribute("aria-selected")).toBe("true");
    expect(overdue.getAttribute("aria-pressed")).toBe("true");
    await user.click(overdue);
    expect(tab(/^All/).getAttribute("aria-selected")).toBe("true");
    expect(overdue.getAttribute("aria-pressed")).toBe("false");
  });

  it("asks the summary only for the filters it knows (never tab or search)", async () => {
    renderPage();
    await loaded();
    await screen.findByRole("button", { name: /Overdue.*₹4,000/ });
    const call = urls.find((u) => u.startsWith("/api/invoices/summary"));
    expect(call).toBeDefined();
    expect(call).not.toMatch(/tab|search/);
  });

  it("shows — in the tiles when the summary does not exist yet (404) and the list still works", async () => {
    mode.summary = "404";
    renderPage();
    await loaded();
    const overdue = screen.getByRole("button", { name: /Overdue/ });
    await waitFor(() => expect(within(overdue).getByText("—", { selector: "span.bb-tile-amount" })).toBeTruthy());
    expect(screen.getAllByText("INV-003/25-26").length).toBe(1);
  });

  it("New invoice goes to /invoices/new", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(screen.getByRole("button", { name: "New invoice" }));
    expect(where()).toBe("/invoices/new");
  });

  it("the empty state's button goes to /invoices/new too", async () => {
    mode.invoices = [];
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("No invoices yet");
    await user.click(screen.getByRole("button", { name: /New invoice/ }));
    expect(where()).toBe("/invoices/new");
  });

  it("a row click opens the invoice; a draft opens in the editor", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(within(rowOf("INV-003/25-26")).getAllByRole("cell")[1] as HTMLElement);
    expect(where()).toBe("/invoices/i3");
    await user.click(within(rowOf("INV-001/25-26")).getByRole("button", { name: "INV-001/25-26" }));
    expect(where()).toBe("/invoices/i1/edit");
    await user.click(within(rowOf("INV-005/25-26")).getByRole("button", { name: "INV-005/25-26" }));
    expect(where()).toBe("/invoices/i5");
  });

  it("the row action depends on the status and goes to the right page", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    const pick = async (num: string): Promise<void> => {
      await user.click(within(rowOf(num)).getByRole("button", { name: `Actions for ${num}` }));
      await user.click((within(await screen.findByRole("menu")).getAllByRole("menuitem")[0]) as HTMLElement);
    };
    await pick("INV-003/25-26");
    expect(where()).toBe("/invoices/i3/pay");
    await pick("INV-001/25-26");
    expect(where()).toBe("/invoices/i1/edit");
    await pick("INV-004/25-26");
    expect(where()).toBe("/invoices/i4");
  });

  it("row menu: See payments and Print go to the invoice page", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Actions for INV-004/25-26" }));
    await user.click(await screen.findByRole("menuitem", { name: "See payments" }));
    expect(where()).toBe("/invoices/i4?tab=payments");
    await user.click(screen.getByRole("button", { name: "Actions for INV-004/25-26" }));
    await user.click(await screen.findByRole("menuitem", { name: "Print" }));
    expect(where()).toBe("/invoices/i4");
  });

  it("row menu: Cancel invoice… opens the dialog, posts the cancel and refreshes the list", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    const fetchMock = vi.mocked(fetch);
    await user.click(screen.getByRole("button", { name: "Actions for INV-003/25-26" }));
    await user.click(await screen.findByRole("menuitem", { name: "Cancel invoice…" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Cancel INV-003/25-26?")).toBeTruthy();
    expect(where()).toBe("/");
    const listCalls = (): number => urls.filter((u) => u === "/api/invoices" || u.startsWith("/api/invoices?")).length;
    const before = listCalls();
    await user.click(within(dialog).getByRole("button", { name: "Cancel invoice" }));
    await waitFor(() => expect(urls).toContain("/api/invoices/i3/cancel"));
    expect(fetchMock.mock.calls.some(([u, init]) => u === "/api/invoices/i3/cancel" && (init as RequestInit | undefined)?.method === "POST")).toBe(true);
    await waitFor(() => expect(listCalls()).toBeGreaterThan(before));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("clicking each tile sets its tab", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    for (const [name, tabName] of [[/Not due yet/, /^Unpaid/], [/Drafts.*₹/, /^Drafts/], [/Paid, last 30 days/, /^Paid/], [/Overdue.*₹/, /^Overdue/]] as const) {
      await user.click(await screen.findByRole("button", { name }));
      expect(tab(tabName).getAttribute("aria-selected")).toBe("true");
    }
  });

  it("shows each row's amount and balance from the server; a cancelled row has no balance", async () => {
    renderPage();
    await loaded();
    const partly = within(rowOf("INV-002/25-26")).getAllByRole("cell");
    expect(partly[6]?.textContent).toBe("2,500.00");
    expect(partly[7]?.textContent).toBe("2,000.00");
    const cancelled = within(rowOf("INV-005/25-26")).getAllByRole("cell");
    expect(cancelled[6]?.textContent).toBe("500.00");
    expect(cancelled[7]?.textContent).toBe("");
  });

  it("shows — for money the backend did not send, and derives tabs from the old status", async () => {
    mode.invoices = INVOICES_WITHOUT_AMOUNTS;
    mode.summary = "404";
    renderPage();
    await loaded();
    const cells = within(rowOf("INV-002/25-26")).getAllByRole("cell");
    // All businesses is on: select, date, number, customer, business, project, then Amount and Balance.
    expect(cells[6]?.textContent).toBe("—");
    expect(cells[7]?.textContent).toBe("—");
    expect(within(rowOf("INV-002/25-26")).getByText("Issued")).toBeTruthy();
    expect(tab(/^Drafts\s*1$/)).toBeTruthy();
    expect(tab(/^Cancelled\s*1$/)).toBeTruthy();
  });

  it("shows a loading state while the list is on its way", async () => {
    mode.pending = true;
    renderPage();
    expect(await screen.findByText("Loading invoices")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Invoice list" }).getAttribute("aria-busy")).toBe("true");
  });

  it("shows the first-time empty state with New invoice when there are no invoices", async () => {
    mode.invoices = [];
    renderPage();
    expect(await screen.findByText("No invoices yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New invoice" })).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("treats a business with only quotations as having no invoices yet", async () => {
    mode.invoices = INVOICES.filter((r) => r.listStatus === "QUOTATION");
    renderPage();
    expect(await screen.findByText("No invoices yet")).toBeTruthy();
  });

  it("shows a load error with Try again, never the raw message, and recovers", async () => {
    const user = userEvent.setup();
    mode.invoicesStatus = 500;
    renderPage();
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Couldn't load your invoices")).toBeTruthy();
    expect(screen.queryByText("boom")).toBeNull();
    mode.invoicesStatus = 200;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    await loaded();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows 'No invoices match these filters.' with Clear filters when a search finds nothing", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.type(screen.getByRole("searchbox", { name: "Search invoices" }), "zzzz");
    expect(await screen.findByText("No invoices match these filters.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(await screen.findByText("INV-001/25-26")).toBeTruthy();
  });

  it("searches by number, customer and project name", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    const box = screen.getByRole("searchbox", { name: "Search invoices" });
    await user.type(box, "book fair");
    expect(screen.getByText("INV-002/25-26")).toBeTruthy();
    expect(screen.queryByText("INV-001/25-26")).toBeNull();
  });

  it("All businesses: shows a Business column with each invoice's business name", async () => {
    renderPage();
    await loaded();
    expect(screen.getByRole("columnheader", { name: "Business" })).toBeTruthy();
    await waitFor(() => expect(within(rowOf("INV-001/25-26")).getByText("Main Store")).toBeTruthy());
    expect(within(rowOf("INV-002/25-26")).getByText("Magazines Desk")).toBeTruthy();
  });

  it("one business chosen: no Business column", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Switch business" }));
    await screen.findByText("INV-002/25-26");
    expect(screen.queryByRole("columnheader", { name: "Business" })).toBeNull();
    expect(screen.queryByText("Magazines Desk")).toBeNull();
  });

  it("an unknown business id shows — in the Business column, never the raw id", async () => {
    mode.invoices = INVOICES.map((r) => (r.id === "i1" ? { ...r, businessId: "gone-b9" } : r));
    renderPage();
    await loaded();
    await waitFor(() => expect(within(rowOf("INV-002/25-26")).getByText("Magazines Desk")).toBeTruthy());
    const cells = within(rowOf("INV-001/25-26")).getAllByRole("cell");
    expect(cells[4]?.textContent).toBe("—");
    expect(screen.queryByText("gone-b9")).toBeNull();
  });

  it("All businesses: the search box also matches the business name (case-insensitive)", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await waitFor(() => expect(within(rowOf("INV-002/25-26")).getByText("Magazines Desk")).toBeTruthy());
    await user.type(screen.getByRole("searchbox", { name: "Search invoices" }), "MAGAZINES");
    expect(screen.getByText("INV-002/25-26")).toBeTruthy();
    expect(screen.getByText("INV-004/25-26")).toBeTruthy();
    expect(screen.queryByText("INV-001/25-26")).toBeNull();
    expect(screen.queryByText("INV-003/25-26")).toBeNull();
  });

  it("keeps keyboard focus on a row checkbox after ticking it", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    const box = screen.getByRole("checkbox", { name: "Select INV-001/25-26" });
    box.focus();
    await user.keyboard(" ");
    expect(screen.getByText("1 selected")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("checkbox", { name: "Select INV-001/25-26" }));
  });

  it("selecting rows shows a selection count", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(screen.getByRole("checkbox", { name: "Select INV-001/25-26" }));
    expect(screen.getByText("1 selected")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear selection" }));
    expect(screen.queryByText("1 selected")).toBeNull();
  });

  it("starts clean when the business changes: ticked rows, tab and search do not carry over", async () => {
    const user = userEvent.setup();
    renderPage();
    await loaded();
    await user.click(tab(/^Drafts/));
    await user.click(screen.getByRole("checkbox", { name: "Select INV-001/25-26" }));
    expect(screen.getByText("1 selected")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Switch business" }));
    await screen.findByText("INV-002/25-26");
    expect(screen.queryByText("1 selected")).toBeNull();
    expect(tab(/^All/).getAttribute("aria-selected")).toBe("true");
  });

  it("pages 25 at a time, and the totals row still covers every shown invoice", async () => {
    const user = userEvent.setup();
    mode.invoices = Array.from({ length: 30 }, (_, i) => ({
      ...INVOICES[2]!,
      id: `p${i}`,
      number: `INV-${String(100 + i)}/25-26`,
      daysOverdue: null,
      totalPaise: 10000,
      balanceDuePaise: 10000,
    }));
    renderPage();
    await screen.findByText("INV-100/25-26");
    expect(screen.getByText("Showing 1–25 of 30")).toBeTruthy();
    expect(screen.queryByText("INV-125/25-26")).toBeNull();
    expect(screen.getByText("Total · 30 invoices shown")).toBeTruthy();
    expect(within(screen.getByText("Total · 30 invoices shown").closest("tr") as HTMLElement).getAllByText("3,000.00")).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Showing 26–30 of 30")).toBeTruthy();
    expect(screen.getByText("INV-125/25-26")).toBeTruthy();
    expect(screen.queryByText("INV-100/25-26")).toBeNull();
  });
});
