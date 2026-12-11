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
const client = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });import { SettingsShell, SETTINGS_ITEMS } from "./SettingsShell.js";

describe("SettingsShell", () => {
  function open(at: string) {
    const router = createMemoryRouter(
      [
        {
          path: "/settings",
          element: <SettingsShell />,
          children: [
            { index: true, element: <Navigate to="/settings/business" replace /> },
            ...SETTINGS_ITEMS.map((i) => ({ path: i.path, element: <h1>Page {i.path}</h1> })),
          ],
        },
      ],
      { initialEntries: [at] },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  it("lists the ten pages in order", () => {
    open("/settings/today");
    const nav = screen.getByRole("navigation", { name: "Settings pages" });
    expect(within(nav).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Business", "Today's date", "Chart of accounts", "Financial years", "Security",
      "Import", "Export", "Backups", "Audit log", "Books check",
    ]);
    expect(screen.getByRole("heading", { name: "Page today" })).toBeTruthy();
  });

  it("sends /settings to Business and highlights the open page", async () => {
    const router = open("/settings");
    await screen.findByRole("heading", { name: "Page business" });
    expect(router.state.location.pathname).toBe("/settings/business");
    const nav = screen.getByRole("navigation", { name: "Settings pages" });
    expect(within(nav).getByRole("link", { name: "Business" }).className).toContain("bg-primary-tint");
    expect(within(nav).getByRole("link", { name: "Backups" }).className).not.toContain("bg-primary-tint");
  });

  it("the narrow-window drop-down changes page", async () => {
    const router = open("/settings/business");
    await userEvent.setup().selectOptions(screen.getByLabelText("Settings page"), "check");
    expect(router.state.location.pathname).toBe("/settings/check");
  });
});