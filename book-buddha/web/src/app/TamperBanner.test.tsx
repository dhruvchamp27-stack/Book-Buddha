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
const client = (): QueryClient => new QueryClient({ defaultOptions: { queries: { retry: false } } });import { TamperBanner } from "./TamperBanner.js";

function open(): void {
  render(<QueryClientProvider client={client()}><MemoryRouter><TamperBanner /></MemoryRouter></QueryClientProvider>);
}

describe("TamperBanner", () => {
  it("shows the entry number and a link to the audit log when the history was altered", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ ok: false, checked: 40, firstBrokenId: 17, failure: "hash", message: "x" })));
    open();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("altered near entry #17");
    expect(within(alert).getByRole("link", { name: "See the audit log" }).getAttribute("href")).toBe("/settings/audit");
    expect(within(alert).queryByRole("button")).toBeNull();
  });

  it("shows nothing when the history is intact", async () => {
    const f = vi.fn(async () => json({ ok: true, checked: 40 }));
    vi.stubGlobal("fetch", f);
    open();
    await waitFor(() => expect(f).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows nothing when the check cannot be made", async () => {
    const f = vi.fn(async () => { throw new TypeError("network"); });
    vi.stubGlobal("fetch", f);
    open();
    await waitFor(() => expect(f).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});