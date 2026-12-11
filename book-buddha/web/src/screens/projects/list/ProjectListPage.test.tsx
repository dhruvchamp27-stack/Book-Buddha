// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { ProjectRecord, ProjectSummaryRow } from "../api.js";
import { ProjectListPage } from "./ProjectListPage.js";

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function make(over: Partial<ProjectRecord>): ProjectRecord {
  return { id: "p0", companyId: "co1", customerId: "c1", name: "Project", startsAt: null, endsAt: null, status: "IN_PROGRESS", notes: null, active: true, ...over };
}

let list: ProjectRecord[] | { status: number };
let summary: ProjectSummaryRow[];
let patchReply: Response | undefined;
let calls: Array<{ method: string; url: string; body: unknown }>;

beforeEach(() => {
  localStorage.clear();
  calls = [];
  patchReply = undefined;
  list = [
    make({ id: "p1", name: "Pune Book Fair", startsAt: "2026-10-01", endsAt: "2026-10-31" }),
    make({ id: "p2", name: "Nashik Fair", customerId: "c2", status: "COMPLETED" }),
  ];
  summary = [{ projectId: "p1", incomePaise: 1200000, costsPaise: 865000, profitPaise: 335000, marginBasisPoints: 2792 }];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    calls.push({ method, url, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    if (url.startsWith("/api/companies")) return json([{ id: "co1", name: "Lotus Books", accountingBasis: "accrual" }]);
    if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "co1", name: "Main Store" }]);
    if (url.startsWith("/api/customers")) return json([{ id: "c1", companyId: "co1", name: "Pune School", active: true }, { id: "c2", companyId: "co1", name: "Nashik School", active: true }]);
    if (url.startsWith("/api/settings/today")) return json({ today: "2026-12-10", source: "test" });
    if (url.startsWith("/api/projects/summary")) return json(summary);
    if (url.startsWith("/api/projects") && method === "PATCH") return patchReply ?? json({ ok: true });
    if (url.startsWith("/api/projects")) return Array.isArray(list) ? json(list) : json({ error: "boom" }, list.status);
    return json({}, 404);
  }));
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

function renderPage(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/projects"]}>
        <BusinessProvider>
          <Where />
          <Routes>
            <Route path="/projects" element={<ProjectListPage />} />
            <Route path="/projects/:id" element={<p>Project page</p>} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("Project list", () => {
  it("shows the Pune Book Fair row with the server's income, costs and margin", async () => {
    renderPage();
    const row = (await screen.findByText("Pune Book Fair")).closest("tr")!;
    await within(row).findByText("12,000.00");
    expect(within(row).getByText("8,650.00")).toBeTruthy();
    expect(within(row).getByText("27.9 %")).toBeTruthy();
    expect(within(row).getByText("Pune School")).toBeTruthy();
    expect(within(row).getByText("01/10/26")).toBeTruthy();
    expect(within(row).getByText("In progress")).toBeTruthy();
  });

  it("starts on In progress (hides a completed project) and All brings it back", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Pune Book Fair");
    expect(screen.queryByText("Nashik Fair")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Status"), "ALL");
    expect(screen.getByText("Nashik Fair")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Customer"), "c2");
    expect(screen.queryByText("Pune Book Fair")).toBeNull();
    await user.type(screen.getByRole("searchbox", { name: "Search projects" }), "zzz");
    expect(screen.getByText("No projects match these filters.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("Pune Book Fair")).toBeTruthy();
  });

  it("opens the project when its row is clicked", async () => {
    const user = userEvent.setup();
    renderPage();
    const row = (await screen.findByText("Pune Book Fair")).closest("tr")!;
    await user.click(row);
    await waitFor(() => expect(where()).toBe("/projects/p1"));
  });

  it("Mark as Completed sends PATCH with only the status", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Pune Book Fair");
    await user.click(screen.getByRole("button", { name: "More actions for Pune Book Fair" }));
    await user.click(await screen.findByRole("menuitem", { name: "Mark as Completed" }));
    await waitFor(() => expect(calls.some((c) => c.method === "PATCH")).toBe(true));
    const patch = calls.find((c) => c.method === "PATCH")!;
    expect(patch.url).toBe("/api/projects/p1");
    expect(patch.body).toEqual({ status: "COMPLETED" });
    expect(where()).toBe("/projects");
  });

  it("shows the server's words when it refuses a status change", async () => {
    patchReply = json({ error: "Finish or cancel the 2 open drafts first." }, 409);
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Pune Book Fair");
    await user.click(screen.getByRole("button", { name: "More actions for Pune Book Fair" }));
    await user.click(await screen.findByRole("menuitem", { name: "Mark as Completed" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Finish or cancel the 2 open drafts first.");
    expect(screen.getByText("Pune Book Fair")).toBeTruthy();
  });

  it("New project opens the panel in create mode", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText("Pune Book Fair");
    await user.click(screen.getByRole("button", { name: "New project" }));
    expect(await screen.findByRole("heading", { name: "New project" })).toBeTruthy();
  });

  it("says so when there are none, and when the list cannot be loaded", async () => {
    list = [];
    renderPage();
    expect(await screen.findByText("No projects yet")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New project" })).toBeTruthy();
    cleanup();
    list = { status: 500 };
    renderPage();
    expect(await screen.findByText("Couldn't load your projects")).toBeTruthy();
  });
});
