// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { AccountsSection } from "./AccountsSection.js";

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("sonner", () => ({ toast }));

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

interface Call { method: string; path: string; body: Record<string, unknown> | undefined }
let calls: Call[];
let refusals: Record<string, string>;
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const acct = (o: Record<string, unknown>): Record<string, unknown> => ({ companyId: "co1", role: null, parentCode: null, active: true, system: false, ...o });

const ACCOUNTS = [
  acct({ code: "SALES", name: "Sales", type: "INCOME", companyId: null, system: true }),
  acct({ code: "TRAVEL", name: "Travel", type: "EXPENSE" }),
  acct({ code: "OLD_FUND", name: "Old fund", type: "EQUITY", active: false }),
  acct({ code: "CASH", name: "Cash", type: "ASSET", companyId: null, system: true, role: "CASH" }),
];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  calls = [];
  refusals = {};
  toast.success.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push({ method, path: path + url.search, body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>) });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
      if (path === "/accounts") return json(ACCOUNTS);
      return json({}, 404);
    }
    const refusal = refusals[`${method} ${path}`];
    if (refusal !== undefined) return json({ error: refusal }, 400);
    if (method === "POST" && path === "/accounts") return json({ code: "NEW_ONE" }, 201);
    return json({ ok: true });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open(): Promise<ReturnType<typeof userEvent.setup>> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "/", element: <BusinessProvider><AccountsSection /></BusinessProvider> }]);
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  await screen.findByRole("heading", { name: "Income" });
  return userEvent.setup();
}
const writes = (): Call[] => calls.filter((c) => c.method !== "GET");

describe("Chart of accounts", () => {
  it("groups accounts by type, marks built-in ones and hides inactive ones", async () => {
    await open();
    for (const name of ["Income", "Expenses", "Assets"]) expect(screen.getByRole("heading", { name })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Equity" })).toBeNull();
    const salesRow = screen.getByRole("row", { name: /SALES/ });
    expect(within(salesRow).getByText("Built-in")).toBeTruthy();
    expect(within(salesRow).queryByRole("button")).toBeNull();
    expect(screen.queryByText("Old fund")).toBeNull();
  });

  it("shows inactive accounts when asked", async () => {
    const user = await open();
    await user.click(screen.getByRole("checkbox", { name: "Show inactive" }));
    const row = await screen.findByRole("row", { name: /OLD_FUND/ });
    expect(within(row).getByText("Inactive")).toBeTruthy();
    await user.click(within(row).getByRole("button", { name: "More actions for Old fund" }));
    expect(await screen.findByRole("menuitem", { name: "Mark active" })).toBeTruthy();
  });

  it("adds an account with a code, name and type", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Add account" }));
    await user.click(await screen.findByRole("button", { name: "Save account" }));
    expect(await screen.findByText("Enter a short code for the account.")).toBeTruthy();
    expect(writes()).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Code/), "fair_stall");
    await user.type(screen.getByLabelText(/^Name/), "Fair stall costs");
    await user.selectOptions(screen.getByLabelText(/^Type/), "EXPENSE");
    await user.selectOptions(screen.getByLabelText(/^Sits under/), "TRAVEL");
    await user.click(screen.getByRole("button", { name: "Save account" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: "POST", path: "/accounts", body: { companyId: "co1", code: "FAIR_STALL", name: "Fair stall costs", type: "EXPENSE", parentCode: "TRAVEL" } });
  });

  it("renames an account", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "More actions for Travel" }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const box = await screen.findByLabelText("Name");
    await user.clear(box);
    await user.type(box, "Travel and stay");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: "PATCH", path: "/accounts/TRAVEL", body: { name: "Travel and stay" } });
  });

  it("shows the server's words when it will not make an account inactive", async () => {
    refusals["POST /accounts/TRAVEL/active"] = "Travel still has a balance, so it cannot be made inactive.";
    const user = await open();
    await user.click(screen.getByRole("button", { name: "More actions for Travel" }));
    await user.click(await screen.findByRole("menuitem", { name: "Mark inactive" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Travel still has a balance, so it cannot be made inactive.");
    expect(writes()[0]).toMatchObject({ path: "/accounts/TRAVEL/active", body: { active: false } });
  });

  it("sets the cash-flow section of an account", async () => {
    const user = await open();
    await user.selectOptions(screen.getByLabelText("Cash-flow section for Travel"), "INVESTING");
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ method: "PUT", path: "/chart-accounts/TRAVEL/cash-flow-section", body: { section: "INVESTING" } });
    expect(screen.queryByLabelText("Cash-flow section for Sales")).toBeNull();
  });
});
