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
const client = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });import { AppShell } from "./AppShell.js";

describe("Sidebar Settings link", () => {
  it("goes to /settings and is highlighted on any /settings page", async () => {
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      if (input.startsWith("/api/companies")) return json([{ id: "c1", name: "Lotus", accountingBasis: "accrual" }]);
      if (input.startsWith("/api/businesses")) return json([]);
      return json({}, 404);
    }));
    const router = createMemoryRouter(
      [{ element: <AppShell />, children: [{ path: "*", element: <h1>page</h1> }] }],
      { initialEntries: ["/settings/years"] },
    );
    render(<QueryClientProvider client={client()}><RouterProvider router={router} /></QueryClientProvider>);
    const link = (await screen.findAllByRole("link", { name: /^Settings$/ }))[0]!;
    expect(link.getAttribute("href")).toBe("/settings");
    expect(link.className).toContain("bg-primary-tint");
  });
});