// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { MOVE_BACK_NEEDS_REASON, TodaySection } from "./TodaySection.js";

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("sonner", () => ({ toast }));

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

interface Call { method: string; path: string; body: Record<string, unknown> | undefined }
let calls: Call[];
let state: { today: string; source: "system" | "set" };
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  calls = [];
  state = { today: "2026-12-11", source: "system" };
  toast.success.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const path = new URL(input, "http://x").pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path, body });
    if (path === "/settings/today" && method === "GET") return json(state);
    if (path === "/settings/today" && method === "PUT") {
      state = body?.today === null ? { today: "2026-12-11", source: "system" } : { today: String(body?.today), source: "set" };
      return json(state);
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open(): Promise<ReturnType<typeof userEvent.setup>> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "/", element: <TodaySection /> }]);
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  await screen.findByTestId("today-value");
  return userEvent.setup();
}

const puts = (): Call[] => calls.filter((c) => c.method === "PUT");
const gets = (): number => calls.filter((c) => c.method === "GET" && c.path === "/settings/today").length;

describe("Today's date", () => {
  it("shows the date and where it comes from", async () => {
    await open();
    expect(screen.getByTestId("today-value").textContent).toBe("11/12/2026");
    expect(screen.getByText("Using the computer's date")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Use the computer's date" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sends the new date with the reason and reads today again", async () => {
    const user = await open();
    const before = gets();
    const box = screen.getByLabelText("Change today's date to");
    await user.clear(box);
    await user.type(box, "15/12/26");
    await user.type(screen.getByLabelText(/^Reason/), "Month-end tidy up");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0]?.body).toEqual({ today: "2026-12-15", reason: "Month-end tidy up" });
    await waitFor(() => expect(gets()).toBeGreaterThan(before));
    expect(await screen.findByText("Set by you to 15/12/2026")).toBeTruthy();
  });

  it("will not move the date back without a reason", async () => {
    const user = await open();
    const box = screen.getByLabelText("Change today's date to");
    await user.clear(box);
    await user.type(box, "01/12/26");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findByRole("alert")).textContent).toBe(MOVE_BACK_NEEDS_REASON);
    expect(puts()).toHaveLength(0);
  });

  it("goes back to the computer's date with null", async () => {
    state = { today: "2026-12-20", source: "set" };
    const user = await open();
    expect(screen.getByText("Set by you to 20/12/2026")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Use the computer's date" }));
    await waitFor(() => expect(puts()).toHaveLength(1));
    expect(puts()[0]?.body).toEqual({ today: null });
    expect(await screen.findByText("Using the computer's date")).toBeTruthy();
  });
});
