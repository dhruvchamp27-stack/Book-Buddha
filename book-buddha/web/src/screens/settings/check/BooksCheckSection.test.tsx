// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, MemoryRouter, Navigate, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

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
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const client = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { BooksCheckSection } from "./BooksCheckSection.js";

let urls: string[];
beforeEach(() => {
  urls = [];
  localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const u = new URL(input, "http://x");
    const path = u.pathname.replace(/^\/api/, "");
    if (path === "/companies") return json([{ id: "c1", name: "Lotus", accountingBasis: "accrual" }]);
    if (path === "/businesses") return json([{ id: "b1", companyId: "c1", name: "Main Store" }]);
    if (path === "/integrity-check") {
      urls.push(u.search);
      return json({
        ok: false,
        checkedAt: "2026-12-11T10:00:00.000Z",
        checks: [
          { key: "database", label: "The books file is healthy", ok: true, detail: "No damage found." },
          {
            key: "receivables", label: "Customer balances match the ledger", ok: false, detail: "Customers owe less than the ledger says.",
            figures: { leftLabel: "Customer balances", leftPaise: 100000, rightLabel: "Ledger", rightPaise: 105000, differencePaise: -5000 },
          },
        ],
      });
    }
    return json({}, 404);
  }));
});

describe("BooksCheckSection", () => {
  it("runs the check and shows a failing line with its figures", async () => {
    const router = createMemoryRouter([{ path: "/", element: <BusinessProvider><BooksCheckSection /></BusinessProvider> }]);
    render(<QueryClientProvider client={client()}><RouterProvider router={router} /></QueryClientProvider>);
    const button = screen.getByRole("button", { name: "Check my books" }) as HTMLButtonElement;
    await waitFor(() => expect(button.disabled).toBe(false));
    await userEvent.setup().click(button);
    expect(await screen.findByText("1 check needs a look")).toBeTruthy();
    const row = screen.getByTestId("check-receivables");
    expect(within(row).getByText("Customer balances match the ledger")).toBeTruthy();
    expect(within(row).getByText("Customers owe less than the ledger says.")).toBeTruthy();
    expect(row.textContent).toContain("Customer balances: ₹ 1,000.00");
    expect(row.textContent).toContain("Ledger: ₹ 1,050.00");
    expect(row.textContent).toContain("Difference: ₹ (50.00)");
    expect(within(row).getByText("Needs a look:")).toBeTruthy();
    expect(urls[0]).toBe("?companyId=c1");
  });
});