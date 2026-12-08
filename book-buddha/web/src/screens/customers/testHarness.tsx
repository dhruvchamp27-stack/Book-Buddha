import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { CustomerFormPage } from "./CustomerFormPage.js";
import { CustomerListPage } from "./CustomerListPage.js";
import type { CustomerRow } from "./api.js";

export function customer(over: Partial<CustomerRow> & Pick<CustomerRow, "id" | "name">): CustomerRow {
  return {
    companyId: "co1",
    email: null,
    phone: null,
    customerNumber: null,
    classification: "Business",
    gstin: null,
    website: null,
    phone2: null,
    billingAddress: null,
    shippingAddress: null,
    internalNotes: null,
    numberingCategory: null,
    active: true,
    ...over,
  };
}

export interface Call {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
}

export interface FakeCustomers {
  rows: CustomerRow[];
  calls: Call[];
  /** GET /customers answers 500 while true. */
  failList: boolean;
  /** Matches GET /customers/duplicates answers with. */
  duplicates: CustomerRow[];
  /** Refusal for a write, keyed "METHOD /path". */
  refuse: Record<string, { status: number; body: Record<string, unknown> }>;
}

export function newFake(rows: CustomerRow[] = []): FakeCustomers {
  return { rows, calls: [], failList: false, duplicates: [], refuse: {} };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export function installFake(fake: FakeCustomers): void {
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
        if (path === "/businesses") return json([]);
        if (path === "/customers/duplicates") return json(fake.duplicates);
        if (path === "/customers") return fake.failList ? json({ message: "boom" }, 500) : json(fake.rows);
        return json({}, 404);
      }
      const refusal = fake.refuse[`${method} ${path}`];
      if (refusal !== undefined) return json(refusal.body, refusal.status);
      if (method === "POST" && path === "/customers") return json({ id: "new1" }, 201);
      return json({ ok: true });
    }),
  );
}

export function writes(fake: FakeCustomers): Call[] {
  return fake.calls.filter((c) => c.method !== "GET");
}

/** Renders the customer routes at `at`. Resolves once the company has loaded, so a Save is not sent before it. */
export async function renderCustomers(at: string): Promise<QueryClient> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <BusinessProvider>
          <Routes>
            <Route path="/customers" element={<CustomerListPage />}>
              <Route path="new" element={<CustomerFormPage />} />
              <Route path=":id/edit" element={<CustomerFormPage />} />
            </Route>
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.getQueryData(["companies"])).toBeTruthy());
  return client;
}
