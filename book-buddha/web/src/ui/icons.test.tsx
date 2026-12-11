// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../app/AppShell.js";
import {
  BankRulesIcon,
  ChallansIcon,
  FilterIcon,
  OpeningBalancesIcon,
  QuotationsIcon,
  ReportsIcon,
  TransfersIcon,
} from "./icons.js";

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      if (url.startsWith("/api/companies")) return json([{ id: "c1", name: "Lotus Books & Co.", accountingBasis: "accrual" }]);
      if (url.startsWith("/api/businesses")) return json([{ id: "b1", companyId: "c1", name: "Main Store" }]);
      if (url.startsWith("/api/settings/today")) return json({ today: "2026-03-31", source: "system" });
      return new Response("{}", { status: 404 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Every menu entry (live link or greyed one) inside the two sidebar menus. */
function renderMenuEntries(): HTMLElement[] {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const { container } = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/invoices"]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="*" element={<h1>Some page</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return Array.from(container.querySelectorAll<HTMLElement>("aside nav a, aside nav [aria-disabled='true']"));
}

describe("sidebar icons", () => {
  it("gives every menu entry exactly one decorative icon, unique except Customers and Suppliers", () => {
    const entries = renderMenuEntries();
    expect(entries.length).toBeGreaterThanOrEqual(20);
    const seen = new Map<string, string[]>();
    for (const entry of entries) {
      const svgs = entry.querySelectorAll("svg");
      expect(svgs.length, entry.textContent ?? "").toBe(1);
      expect(svgs[0]?.getAttribute("aria-hidden")).toBe("true");
      const id = svgs[0]?.getAttribute("data-icon") ?? "";
      expect(id).not.toBe("");
      seen.set(id, [...(seen.get(id) ?? []), (entry.textContent ?? "").replace("Coming soon", "").trim()]);
    }
    const shared = [...seen.entries()].filter(([, labels]) => labels.length > 1);
    expect(shared).toHaveLength(1);
    expect(shared[0]?.[1].sort()).toEqual(["Customers", "Suppliers"]);
  });

  it("marks every menu entry as an icon host, greyed Coming soon items too (the Challans lorry must drive)", () => {
    const entries = renderMenuEntries();
    const links = entries.filter((e) => e.tagName === "A");
    const greyed = entries.filter((e) => e.tagName !== "A");
    expect(links.length).toBeGreaterThan(0);
    expect(greyed.length).toBeGreaterThan(0);
    for (const e of entries) expect(e.hasAttribute("data-icon-host")).toBe(true);
    const challans = greyed.find((g) => (g.textContent ?? "").includes("Challans"));
    expect(challans?.querySelector('svg[data-motion="lorry"]')).not.toBeNull();
  });

  it("gives every sidebar icon a motion", () => {
    for (const entry of renderMenuEntries()) {
      expect(entry.querySelector("svg")?.getAttribute("data-motion"), entry.textContent ?? "").toBeTruthy();
    }
  });
});

describe("custom icons", () => {
  const parts = (el: ReactElementLike): string[] =>
    Array.from(render(el).container.querySelectorAll("[data-part]")).map((n) => n.getAttribute("data-part") ?? "");
  type ReactElementLike = Parameters<typeof render>[0];

  it("render the parts the motion CSS animates", () => {
    expect(parts(<ReportsIcon />)).toEqual(["line"]);
    cleanup();
    expect(parts(<BankRulesIcon />)).toEqual(["link", "box2"]);
    cleanup();
    expect(parts(<FilterIcon />)).toEqual(["mid", "low"]);
    cleanup();
    expect(parts(<OpeningBalancesIcon />)).toEqual(["left", "right"]);
    cleanup();
    expect(parts(<TransfersIcon />)).toEqual(["ray-top", "shaft", "head", "ray-bottom", "shaft", "head"]);
    cleanup();
    expect(parts(<QuotationsIcon />)).toEqual(["ink", "pen"]);
    cleanup();
    expect(parts(<ChallansIcon />)).toEqual(["speed", "speed", "speed", "truck"]);
  });

  it("let the speed lines draw outside the 24 box", () => {
    const { container } = render(<ChallansIcon />);
    expect(container.querySelector("svg")?.getAttribute("overflow")).toBe("visible");
  });
});
