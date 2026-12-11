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
const client = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });import { BusinessSection } from "./BusinessSection.js";

interface Call { method: string; path: string; body: Record<string, unknown> | undefined }
let calls: Call[];
let rows: { id: string; companyId: string; name: string; address: string | null }[];
let refuse: string | undefined;

beforeEach(() => {
  calls = [];
  refuse = undefined;
  rows = [
    { id: "b1", companyId: "c1", name: "Main Store", address: "1 High Street" },
    { id: "b2", companyId: "c1", name: "Fair Stall", address: null },
  ];
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const path = new URL(input, "http://x").pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path, body });
    if (path === "/companies") return json([{ id: "c1", name: "Lotus", accountingBasis: "accrual" }]);
    if (path === "/businesses" && method === "GET") return json(rows);
    if (path.startsWith("/businesses/") && method === "PATCH") {
      if (refuse !== undefined) return json({ message: refuse }, 400);
      const row = rows.find((r) => path.endsWith(r.id));
      if (row && body?.name !== undefined) row.name = String(body.name);
      if (row && body && "address" in body) row.address = body.address as string | null;
      return json({ ok: true });
    }
    return json({}, 404);
  }));
});

async function open() {
  const router = createMemoryRouter([{ path: "/", element: <BusinessSection /> }]);
  render(<QueryClientProvider client={client()}><RouterProvider router={router} /></QueryClientProvider>);
  await screen.findByDisplayValue("Main Store");
  return userEvent.setup();
}
const patches = (): Call[] => calls.filter((c) => c.method === "PATCH");

describe("BusinessSection", () => {
  it("shows a card per business and the GST note", async () => {
    await open();
    expect(screen.getByDisplayValue("Fair Stall")).toBeTruthy();
    expect(screen.getByDisplayValue("1 High Street")).toBeTruthy();
    expect(screen.getByText("GSTIN and logo come with GST.")).toBeTruthy();
  });

  it("sends only the changed field", async () => {
    const user = await open();
    const card = screen.getByRole("region", { name: "Business: Main Store" });
    await user.type(within(card).getByLabelText("Address"), " North");
    await user.click(within(card).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(patches()).toHaveLength(1));
    expect(patches()[0]).toMatchObject({ path: "/businesses/b1", body: { address: "1 High Street North" } });
    expect(Object.keys(patches()[0]!.body!)).toEqual(["address"]);
  });

  it("keeps Save off until something changes, and sends a cleared address as null", async () => {
    const user = await open();
    const card = screen.getByRole("region", { name: "Business: Main Store" });
    const save = within(card).getByRole("button", { name: "Save" }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);
    await user.clear(within(card).getByLabelText("Address"));
    await user.click(save);
    await waitFor(() => expect(patches()[0]?.body).toEqual({ address: null }));
  });

  it("shows the server's refusal in its words", async () => {
    refuse = "Another business already has that name.";
    const user = await open();
    const card = screen.getByRole("region", { name: "Business: Main Store" });
    const name = within(card).getByLabelText("Business name");
    await user.clear(name);
    await user.type(name, "Fair Stall");
    await user.click(within(card).getByRole("button", { name: "Save" }));
    expect((await within(card).findByRole("alert")).textContent).toBe("Another business already has that name.");
    expect(patches()[0]?.body).toEqual({ name: "Fair Stall" });
  });
});