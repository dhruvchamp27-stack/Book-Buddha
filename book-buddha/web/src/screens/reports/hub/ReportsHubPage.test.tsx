// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { REPORTS } from "../catalogue.js";
import { FAVOURITES_KEY } from "./favourites.js";
import { ReportsHubPage } from "./ReportsHubPage.js";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

interface Row { id: string; name: string; reportKey: string; choices: Record<string, unknown>; createdAt: string; updatedAt: string }
let saved: Row[];
let calls: Array<{ method: string; url: string; body: unknown }>;
let renameConflict: boolean;

beforeEach(() => {
  localStorage.clear();
  saved = [];
  calls = [];
  renameConflict = false;
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/saved-reports?")) return json({ reports: [...saved].sort((a, b) => a.name.localeCompare(b.name)) });
    const one = /^\/api\/saved-reports\/(.+)$/.exec(url);
    if (one !== null && method === "PATCH") {
      if (renameConflict) return json({ error: "A saved report called Taken already exists." }, 409);
      const row = saved.find((r) => r.id === one[1]);
      if (row !== undefined) row.name = (JSON.parse(String(init?.body)) as { name: string }).name;
      return json(row);
    }
    if (one !== null && method === "DELETE") {
      saved = saved.filter((r) => r.id !== one[1]);
      return new Response(null, { status: 204 });
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const seed = (id: string, name: string): Row => ({ id, name, reportKey: "profit-and-loss", choices: { columnsBy: "month", preset: "this-fy", format: { gridlines: "full" } }, createdAt: "2026-12-12", updatedAt: "2026-12-12" });

const page = () => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <BusinessProvider>
      <MemoryRouter>
        <ReportsHubPage />
      </MemoryRouter>
    </BusinessProvider>
  </QueryClientProvider>
);

describe("Reports hub", () => {
  it("lists the groups and hides sales by tax", () => {
    render(page());
    expect(screen.getByRole("heading", { level: 1, name: "Reports" })).toBeTruthy();
    for (const g of ["Favourites", "Business overview", "Who owes you", "What you owe", "Sales", "Stock", "Projects", "Bank", "For my accountant"]) {
      expect(screen.getByRole("region", { name: g })).toBeTruthy();
    }
    expect(REPORTS.some((r) => r.key === "sales-by-tax")).toBe(false);
  });

  it("search 'bal' finds Balance Sheet and both Balance Details, and hides unrelated reports", async () => {
    const user = userEvent.setup();
    render(page());
    await user.type(screen.getByLabelText("Find a report"), "bal");
    expect(screen.getByRole("link", { name: "Balance Sheet" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Customer Balance Detail" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Supplier Balance Detail" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Low Stock" })).toBeNull();
  });

  it("a row links to /reports/<key>", () => {
    render(page());
    expect(screen.getByRole("link", { name: "Profit and Loss" }).getAttribute("href")).toBe("/reports/profit-and-loss");
    expect(screen.getByRole("link", { name: "Bank Register" }).getAttribute("href")).toBe("/banking");
  });

  it("a star puts the report in Favourites and survives a remount", async () => {
    const user = userEvent.setup();
    const first = render(page());
    await user.click(screen.getByRole("button", { name: "Add Balance Sheet to favourites" }));
    const fav = screen.getByRole("region", { name: "Favourites" });
    expect(within(fav).getByRole("link", { name: "Balance Sheet" })).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(FAVOURITES_KEY) ?? "[]")).toEqual(["balance-sheet"]);
    first.unmount();

    render(page());
    expect(within(screen.getByRole("region", { name: "Favourites" })).getByRole("link", { name: "Balance Sheet" })).toBeTruthy();
    await user.click(within(screen.getByRole("region", { name: "Favourites" })).getByRole("button", { name: "Remove Balance Sheet from favourites" }));
    expect(JSON.parse(localStorage.getItem(FAVOURITES_KEY) ?? "[]")).toEqual([]);
  });

  it("search finds the preset variants and each link carries its choices", async () => {
    const user = userEvent.setup();
    render(page());
    await user.type(screen.getByLabelText("Find a report"), "month");
    expect(screen.getByRole("link", { name: "Profit and Loss by Month" }).getAttribute("href")).toBe("/reports/profit-and-loss-by-month?preset=this-fy&columnsBy=month");
    expect(screen.getByRole("link", { name: "Balance Sheet by Month" }).getAttribute("href")).toBe("/reports/balance-sheet-by-month?columnsBy=month");
    expect(screen.queryByRole("link", { name: "Profit and Loss Comparison" })).toBeNull();
    expect(screen.queryByRole("link", { name: /by Customer/ })).toBeNull();
  });

  it("My custom reports comes right after Favourites, with its empty state", async () => {
    render(page());
    const card = screen.getByRole("region", { name: "My custom reports" });
    expect(within(card).getByText("Customise any report and choose Save customization to keep it here.")).toBeTruthy();
    const regions = screen.getAllByRole("region").map((r) => r.getAttribute("aria-label"));
    expect(regions.slice(0, 3)).toEqual(["Favourites", "My custom reports", "Business overview"]);
  });

  it("lists saved reports with the base report's title, and each link opens the base report with its saved id and choices", async () => {
    saved = [seed("s2", "Zed"), seed("s1", "Monthly P&L")];
    render(page());
    const card = screen.getByRole("region", { name: "My custom reports" });
    const link = await within(card).findByRole("link", { name: "Monthly P&L" });
    expect(link.getAttribute("href")).toBe("/reports/profit-and-loss?saved=s1&preset=this-fy&columnsBy=month&format=%7B%22gridlines%22%3A%22full%22%7D");
    expect(within(card).getAllByText("Profit and Loss").length).toBe(2);
    expect(within(card).getAllByRole("link").map((l) => l.textContent)).toEqual(["Monthly P&L", "Zed"]);
    expect(calls.some((c) => c.url === "/api/saved-reports?companyId=co1")).toBe(true);
  });

  it("the search finds a saved report by name", async () => {
    saved = [seed("s1", "Monthly P&L"), seed("s2", "Zed")];
    const user = userEvent.setup();
    render(page());
    await screen.findByRole("link", { name: "Zed" });
    await user.type(screen.getByLabelText("Find a report"), "zed");
    expect(screen.getByRole("link", { name: "Zed" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Monthly P&L" })).toBeNull();
  });

  it("Rename sends PATCH with the new name and shows a duplicate-name message inline", async () => {
    saved = [seed("s1", "Monthly P&L")];
    const user = userEvent.setup();
    render(page());
    await screen.findByRole("link", { name: "Monthly P&L" });
    await user.click(screen.getByRole("button", { name: "Actions for Monthly P&L" }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const box = await screen.findByLabelText("Name");
    await user.clear(box);
    await user.type(box, "Taken");
    renameConflict = true;
    await user.click(screen.getByRole("button", { name: "Rename" }));
    expect((await screen.findByRole("alert")).textContent).toBe("A saved report called Taken already exists.");
    renameConflict = false;
    await user.clear(box);
    await user.type(box, "Fresh");
    await user.click(screen.getByRole("button", { name: "Rename" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH" && c.url === "/api/saved-reports/s1" && JSON.stringify(c.body) === JSON.stringify({ name: "Fresh" }))).toBe(true));
    expect(await screen.findByRole("link", { name: "Fresh" })).toBeTruthy();
  });

  it("Delete asks first, then sends DELETE and the report leaves the list", async () => {
    saved = [seed("s1", "Monthly P&L")];
    const user = userEvent.setup();
    render(page());
    await screen.findByRole("link", { name: "Monthly P&L" });
    await user.click(screen.getByRole("button", { name: "Actions for Monthly P&L" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Delete the saved report Monthly P&L? The report itself and your books are not changed.");
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls.some((c) => c.method === "DELETE" && c.url === "/api/saved-reports/s1")).toBe(true));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Monthly P&L" })).toBeNull());
    expect(await screen.findByText("Customise any report and choose Save customization to keep it here.")).toBeTruthy();
  });
});
