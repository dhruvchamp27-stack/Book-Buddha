import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, vi } from "vitest";
import { BusinessProvider } from "../../app/BusinessSwitcher.js";
import { ItemFormPage } from "./ItemFormPage.js";
import { ItemListPage } from "./ItemListPage.js";
import type { ItemRow, ItemWarning, LowStockRow, StockRow } from "./api.js";

export function item(over: Partial<ItemRow> & Pick<ItemRow, "id" | "name">): ItemRow {
  return {
    companyId: "co1",
    unit: "each",
    trackStock: false,
    description: null,
    sellingPricePaise: null,
    costPricePaise: null,
    mrpPaise: null,
    reorderThreshold: null,
    defaultTaxRateBasisPoints: null,
    barcode: null,
    active: true,
    issueFrequency: null,
    currentPricePaise: null,
    ...over,
  };
}

export interface Call {
  method: string;
  path: string;
  body: Record<string, unknown> | undefined;
}

export interface FakeItems {
  rows: ItemRow[];
  stock: StockRow[];
  low: LowStockRow[];
  calls: Call[];
  /** GET /items answers 500 while true. */
  failList: boolean;
  /** Warnings the next create or edit answers with. */
  warnings: ItemWarning[];
  /** What the server stores for a barcode that was sent (default: as sent). */
  storeBarcode: (sent: string) => string;
  /** Refusal for a write, keyed "METHOD /path". */
  refuse: Record<string, { status: number; body: Record<string, unknown> }>;
  /** Dated prices per item id (any order; GET sorts newest first). */
  prices: Record<string, Array<{ id: string; pricePaise: number; effectiveFrom: string }>>;
  /** What POST /items/:id/prices answers as frozenChallans. */
  frozenChallans: number;
}

export function newFake(rows: ItemRow[] = []): FakeItems {
  return { rows, stock: [], low: [], calls: [], failList: false, warnings: [], storeBarcode: (s) => s, refuse: {}, prices: {}, frozenChallans: 0 };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export function installFake(fake: FakeItems): void {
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
        if (path === "/items") return fake.failList ? json({ message: "boom" }, 500) : json(fake.rows);
        if (path === "/inventory/stock") return json(fake.stock);
        if (path === "/reports/low-stock") return json(fake.low);
        if (path === "/settings/today") return json({ today: "2026-12-14", source: "system" });
        const priceList = /^\/items\/([^/]+)\/prices$/.exec(path);
        if (priceList !== null) {
          const rows = [...(fake.prices[priceList[1] ?? ""] ?? [])];
          return json(rows.sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)));
        }
        if (path === "/items/duplicates") {
          const code = url.searchParams.get("barcode") ?? "";
          const exclude = url.searchParams.get("excludeItemId");
          const stored = fake.storeBarcode(code);
          return json(fake.rows.filter((r) => r.barcode === stored && r.id !== exclude));
        }
        return json({}, 404);
      }
      const refusal = fake.refuse[`${method} ${path}`];
      if (refusal !== undefined) return json(refusal.body, refusal.status);
      const withWarnings = <T extends object>(base: T): T & { warnings?: ItemWarning[] } =>
        fake.warnings.length > 0 ? { ...base, warnings: fake.warnings } : base;
      if (method === "POST" && path === "/items" && body !== undefined) {
        const sent = typeof body.barcode === "string" ? body.barcode : null;
        fake.rows.push(
          item({
            id: "new1",
            name: String(body.name),
            unit: String(body.unit),
            trackStock: body.trackStock === true,
            barcode: sent === null ? null : fake.storeBarcode(sent),
          }),
        );
        return json(withWarnings({ id: "new1" }), 201);
      }
      const priceAdd = /^\/items\/([^/]+)\/prices$/.exec(path);
      if (method === "POST" && priceAdd !== null && body !== undefined) {
        const id = priceAdd[1] ?? "";
        const created = { id: `p${(fake.prices[id]?.length ?? 0) + 1}`, pricePaise: Number(body.pricePaise), effectiveFrom: String(body.effectiveFrom) };
        fake.prices[id] = [...(fake.prices[id] ?? []), created];
        return json({ id: created.id, frozenChallans: fake.frozenChallans }, 201);
      }
      const priceDel = /^\/items\/([^/]+)\/prices\/([^/]+)$/.exec(path);
      if (method === "DELETE" && priceDel !== null) {
        const id = priceDel[1] ?? "";
        fake.prices[id] = (fake.prices[id] ?? []).filter((p) => p.id !== priceDel[2]);
        return json({ ok: true });
      }
      const patch = /^\/items\/([^/]+)$/.exec(path);
      if (method === "PATCH" && patch !== null && body !== undefined) {
        const row = fake.rows.find((r) => r.id === patch[1]);
        if (row !== undefined && "barcode" in body) {
          row.barcode = typeof body.barcode === "string" ? fake.storeBarcode(body.barcode) : null;
        }
        return json(withWarnings({ ok: true }));
      }
      return json({ ok: true });
    }),
  );
}

export function writes(fake: FakeItems): Call[] {
  return fake.calls.filter((c) => c.method !== "GET");
}

/** Renders the item routes at `at`. Resolves once the company has loaded, so a Save is not sent before it. */
export async function renderItems(at: string): Promise<QueryClient> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[at]}>
        <BusinessProvider>
          <Routes>
            <Route path="/items" element={<ItemListPage />} />
            <Route path="/items/new" element={<ItemFormPage />} />
            <Route path="/items/:id" element={<ItemFormPage />} />
          </Routes>
        </BusinessProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.getQueryData(["companies"])).toBeTruthy());
  return client;
}
