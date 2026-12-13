import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { OpeningBalancesPage } from "./OpeningBalancesPage.js";
import type { ChartAccount } from "./api.js";

export interface Call {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
}

export interface FakeOpening {
  calls: Call[];
  /** Answer for each GET list, keyed by path ("/opening-balances"). */
  lists: Record<string, unknown[]>;
  /** GET /opening-balances answers 500 while true. */
  failLists: boolean;
  /** GET /customers and /suppliers answer an empty list. */
  noParties: boolean;
  secondBusiness: boolean;
  /** Refusals for a write, keyed "METHOD /path", used one at a time and then gone. */
  refuse: Record<string, Array<{ status: number; body: Record<string, unknown> }>>;
}

export const CHART: ChartAccount[] = [
  { code: "CASH", name: "Cash", type: "ASSET", role: "CASH", active: true },
  { code: "BANK", name: "Bank", type: "ASSET", role: "BANK", active: true },
  { code: "ACCOUNTS_RECEIVABLE", name: "Receivables", type: "ASSET", role: "RECEIVABLES", active: true },
  { code: "INVENTORY", name: "Inventory", type: "ASSET", role: "INVENTORY", active: true },
  { code: "ACCOUNTS_PAYABLE", name: "Payables", type: "LIABILITY", role: "PAYABLES", active: true },
  { code: "CUSTOMER_CREDITS", name: "Customer credits", type: "LIABILITY", role: "CUSTOMER_CREDITS", active: true },
  { code: "LOANS", name: "Bank loan", type: "LIABILITY", role: null, active: true },
  { code: "SUPPLIER_CREDITS", name: "Supplier Credits Receivable", type: "ASSET", role: null, active: true },
  { code: "CAPITAL", name: "Owner's capital", type: "EQUITY", role: null, active: true },
  { code: "OPENING_BALANCE_EQUITY", name: "Opening Balance Equity", type: "EQUITY", role: null, active: true },
  { code: "SALES", name: "Sales", type: "INCOME", role: null, active: true },
];

export function newFake(): FakeOpening {
  return {
    calls: [],
    lists: {
      "/opening-balances": [],
      "/opening-customer-balances": [],
      "/opening-customer-credits": [],
      "/opening-supplier-balances": [],
      "/opening-supplier-credits": [],
      "/items": [],
      "/inventory/movements": [],
    },
    failLists: false,
    noParties: false,
    secondBusiness: false,
    refuse: {},
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export function installFake(fake: FakeOpening): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input, "http://x");
      const path = url.pathname.replace(/^\/api/, "");
      const method = init?.method ?? "GET";
      const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
      fake.calls.push({ method, path: path + url.search, body });
      if (method === "GET") {
        if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
        if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Book Fairs" }, ...(fake.secondBusiness ? [{ id: "b2", companyId: "co1", name: "Lotus Stationers" }] : [])]);
        if (path === "/accounts") return json(CHART);
        if (path === "/customers") return json(fake.noParties ? [] : [
          { id: "c1", companyId: "co1", name: "Sunrise School", active: true },
          { id: "c2", companyId: "co1", name: "Old Library", active: false },
        ]);
        if (path === "/suppliers") return json(fake.noParties ? [] : [{ id: "s1", companyId: "co1", name: "Paper Co", active: true }]);
        if (path === "/settings/today") return json({ today: "2025-11-05", source: "clock" });
        const list = fake.lists[path];
        if (list !== undefined) return fake.failLists ? json({ error: "boom" }, 500) : json(list);
        return json({}, 404);
      }
      const refusal = fake.refuse[`${method} ${path}`]?.shift();
      if (refusal !== undefined) return json(refusal.body, refusal.status);
      if (method === "POST" && !path.endsWith("/reverse")) return json({ id: "new1" }, 201);
      return json({ ok: true });
    }),
  );
}

export function writes(fake: FakeOpening): Call[] {
  return fake.calls.filter((c) => c.method !== "GET");
}

/** Renders the page. `businessId` null = the switcher is on "All businesses". Resolves once the company has loaded. */
export async function renderOpening(businessId: string | null): Promise<QueryClient> {
  localStorage.clear();
  if (businessId !== null) localStorage.setItem("bb.businessId", businessId);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/opening-balances"]}>
        <BusinessProvider>
          <Routes>
            <Route path="/opening-balances" element={<OpeningBalancesPage />} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.getQueryData(["companies"])).toBeTruthy());
  return client;
}
