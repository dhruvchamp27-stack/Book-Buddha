// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { YearsSection } from "./YearsSection.js";
import { LOCK_EXPLAINED, REOPEN_NEEDS_REASON, nextYearDates } from "./YearDialogs.js";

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
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const OPEN = { id: "fy1", businessId: "b1", startsOn: "2025-04-01", endsOn: "2026-03-31", status: "OPEN", lockedAt: null };
const LOCKED = { id: "fy0", businessId: "b1", startsOn: "2024-04-01", endsOn: "2025-03-31", status: "LOCKED", lockedAt: "2025-05-02T10:00:00.000Z" };

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  calls = [];
  toast.success.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const path = new URL(input, "http://x").pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push({ method, path, body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>) });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
      if (path === "/financial-years") return json([LOCKED, OPEN]);
      if (path === "/settings/today") return json({ today: "2026-12-11", source: "system" });
      return json({}, 404);
    }
    if (path === "/financial-years") return json({ id: "fy2" }, 201);
    return json({ ok: true });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open(): Promise<ReturnType<typeof userEvent.setup>> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "/", element: <BusinessProvider><YearsSection /></BusinessProvider> }]);
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  await screen.findByText("01/04/2025 to 31/03/2026");
  await waitFor(() => expect((screen.getByRole("button", { name: "Add next financial year" }) as HTMLButtonElement).disabled).toBe(false));
  return userEvent.setup();
}
const writes = (): Call[] => calls.filter((c) => c.method !== "GET");

describe("Financial years", () => {
  it("lists each year with its status", async () => {
    await open();
    expect(screen.getByText("Open")).toBeTruthy();
    expect(screen.getByText("Locked")).toBeTruthy();
  });

  it("explains the lock plainly, then sends locked true", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Lock 01/04/2025 to 31/03/2026" }));
    expect(await screen.findByText(new RegExp(LOCK_EXPLAINED.slice(0, 60)))).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Lock year" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/financial-years/fy1/lock", body: { locked: true } });
  });

  it("will not reopen without a reason, and sends it when given", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Reopen 01/04/2024 to 31/03/2025" }));
    await user.click(await screen.findByRole("button", { name: "Reopen year" }));
    expect((await screen.findByRole("alert")).textContent).toBe(REOPEN_NEEDS_REASON);
    expect(writes()).toHaveLength(0);
    await user.type(screen.getByLabelText("Why are you reopening it?"), "Late supplier bill");
    await user.click(screen.getByRole("button", { name: "Reopen year" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/financial-years/fy0/lock", body: { locked: false, reason: "Late supplier bill" } });
  });

  it("prefills the next year after the last one ends", async () => {
    const user = await open();
    await user.click(screen.getByRole("button", { name: "Add next financial year" }));
    expect((await screen.findByLabelText("First day") as HTMLInputElement).value).toBe("01/04/26");
    expect((screen.getByLabelText("Last day") as HTMLInputElement).value).toBe("31/03/27");
    await user.click(screen.getByRole("button", { name: "Add year" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/financial-years", body: { businessId: "b1", startsOn: "2026-04-01", endsOn: "2027-03-31" } });
  });
});

describe("nextYearDates", () => {
  it("handles a leap year end and an empty list", () => {
    expect(nextYearDates([{ ...OPEN, endsOn: "2027-12-31" } as never], "2026-12-11")).toEqual({ startsOn: "2028-01-01", endsOn: "2028-12-31" });
    expect(nextYearDates([], "2026-12-11")).toEqual({ startsOn: "2026-04-01", endsOn: "2027-03-31" });
  });
});
