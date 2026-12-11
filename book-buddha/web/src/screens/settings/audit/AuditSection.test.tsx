// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { AuditSection, NOTHING_RECORDED } from "./AuditSection.js";

const NodeRequest = globalThis.Request;
beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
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
const ev = (o: Record<string, unknown>): Record<string, unknown> => ({
  actorId: "u1", actorName: "Asha", reason: null, before: null, after: null, entityType: "INVOICE", entityId: "inv1", action: "INVOICE_FINALIZED", ...o,
});

let urls: URLSearchParams[];
let verify: Record<string, unknown>;
let timeline: (q: URLSearchParams) => { events: unknown[]; nextBefore: number | null } | undefined;

beforeEach(() => {
  localStorage.clear();
  urls = [];
  verify = { ok: true, checked: 12 };
  timeline = () => ({ events: [], nextBefore: null });
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
    if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
    if (path === "/settings/today") return json({ today: "2026-12-11", source: "system" });
    if (path === "/audit/verify") return json(verify);
    if (path === "/audit-events/types") {
      return json({
        entityTypes: [{ value: "purchase_bill", label: "Bills" }, { value: "invoice", label: "Invoices" }],
        actions: [{ value: "INVOICE_FINALIZED", label: "Invoice posted" }],
      });
    }
    if (path === "/audit-events") {
      urls.push(url.searchParams);
      const out = timeline(url.searchParams);
      return out === undefined ? json({ error: "boom" }, 500) : json(out);
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(): void {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "/", element: <BusinessProvider><AuditSection /></BusinessProvider> }]);
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
}

describe("AuditSection", () => {
  it("groups by India day and shows time, summary and who", async () => {
    timeline = () => ({
      events: [
        ev({ id: 3, occurredAt: "2025-10-30T20:00:00Z", summary: "Invoice INV-004 posted" }), // 01:30 on 31 Oct IST
        ev({ id: 2, occurredAt: "2025-10-30T10:00:00Z", summary: "Bill B-2 posted", actorName: undefined, reason: "Month end" }),
      ],
      nextBefore: null,
    });
    open();
    expect(await screen.findByRole("heading", { name: "Fri 31 Oct 2025" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Thu 30 Oct 2025" })).toBeTruthy();
    expect(screen.getByText("01:30")).toBeTruthy();
    expect(screen.getByText("Invoice INV-004 posted")).toBeTruthy();
    expect(screen.getByText("System · Month end")).toBeTruthy();
    expect(await screen.findByText("Change history verified · 12 entries")).toBeTruthy();
  });

  it("expands to show only changed fields, with money formatted", async () => {
    timeline = () => ({
      events: [ev({
        id: 5, occurredAt: "2025-10-30T10:00:00Z", summary: "Invoice INV-004 edited",
        before: { totalPaise: 123450, dueDate: "2025-11-01", note: "same", status: "DRAFT" },
        after: { totalPaise: 250000, dueDate: "2025-11-15", note: "same", status: "DRAFT" },
      })],
      nextBefore: null,
    });
    open();
    const row = await screen.findByRole("button", { name: /Invoice INV-004 edited/ });
    expect(row.getAttribute("aria-expanded")).toBe("false");
    await userEvent.setup().click(row);
    expect(row.getAttribute("aria-expanded")).toBe("true");
    const panel = document.getElementById(row.getAttribute("aria-controls") ?? "") as HTMLElement;
    const p = within(panel);
    expect(p.getByText("Total")).toBeTruthy();
    expect(p.getByText("1,234.50")).toBeTruthy();
    expect(p.getByText("2,500.00")).toBeTruthy();
    expect(p.getByText("Due date")).toBeTruthy();
    expect(p.getByText("01/11/2025")).toBeTruthy();
    expect(p.getByText("15/11/2025")).toBeTruthy();
    expect(p.queryByText("Note")).toBeNull();
    expect(p.queryByText("Status")).toBeNull();
    expect(p.getByRole("link", { name: "Open record" }).getAttribute("href")).toBe("/invoices/inv1");
  });

  it("Show older sends before=<nextBefore> and appends", async () => {
    timeline = (q) =>
      q.get("before") === "40"
        ? { events: [ev({ id: 39, occurredAt: "2025-10-29T10:00:00Z", summary: "Older entry" })], nextBefore: null }
        : { events: [ev({ id: 41, occurredAt: "2025-10-30T10:00:00Z", summary: "Newer entry" })], nextBefore: 40 };
    open();
    await screen.findByText("Newer entry");
    await userEvent.setup().click(screen.getByRole("button", { name: "Show older" }));
    await screen.findByText("Older entry");
    expect(screen.getByText("Newer entry")).toBeTruthy();
    expect(urls[urls.length - 1]?.get("before")).toBe("40");
    expect(screen.queryByRole("button", { name: "Show older" })).toBeNull();
  });

  it("a filter change sends the filter and starts paging again", async () => {
    timeline = (q) => ({ events: [ev({ id: q.get("before") === "40" ? 39 : 41, occurredAt: "2025-10-30T10:00:00Z", summary: "Entry" })], nextBefore: q.get("entityType") === null ? 40 : null });
    open();
    await screen.findByText("Entry");
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Show older" }));
    await waitFor(() => expect(urls.some((u) => u.get("before") === "40")).toBe(true));
    const before = urls.length;
    await screen.findByRole("option", { name: "Bills" });
    await user.selectOptions(screen.getByLabelText("What"), "purchase_bill");
    await waitFor(() => expect(urls.length).toBeGreaterThan(before));
    const last = urls[urls.length - 1];
    expect(last?.get("entityType")).toBe("purchase_bill");
    expect(last?.get("before")).toBeNull();
    const dateFrom = screen.getByLabelText("Date from");
    await user.type(dateFrom, "01/10/2025");
    await user.tab();
    await waitFor(() => expect(urls[urls.length - 1]?.get("fromDate")).toBe("2025-10-01"));
    expect(urls[urls.length - 1]?.get("before")).toBeNull();
  });

  it("fills What and Action from the server's list of recorded kinds", async () => {
    open();
    const what = within(screen.getByLabelText("What"));
    await what.findByRole("option", { name: "Bills" });
    expect(what.getAllByRole("option").map((o) => o.textContent)).toEqual(["Everything", "Bills", "Invoices"]);
    const action = within(screen.getByLabelText("Action"));
    expect(await action.findByRole("option", { name: "Invoice posted" })).toBeTruthy();
    await userEvent.setup().selectOptions(screen.getByLabelText("Action"), "INVOICE_FINALIZED");
    await waitFor(() => expect(urls[urls.length - 1]?.get("action")).toBe("INVOICE_FINALIZED"));
  });

  it("names the first broken entry when the history does not verify", async () => {
    verify = { ok: false, checked: 9, firstBrokenId: 7, failure: "HASH_MISMATCH", message: "x" };
    open();
    expect(await screen.findByText(/entry #7/)).toBeTruthy();
  });

  it("shows the empty state and an error with Retry", async () => {
    open();
    expect(await screen.findByText(NOTHING_RECORDED)).toBeTruthy();
    cleanup();
    timeline = () => undefined;
    open();
    expect(await screen.findByText("Couldn't load the audit log.")).toBeTruthy();
    timeline = () => ({ events: [ev({ id: 1, occurredAt: "2025-10-30T10:00:00Z", summary: "Back again" })], nextBefore: null });
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Back again")).toBeTruthy();
  });
});
