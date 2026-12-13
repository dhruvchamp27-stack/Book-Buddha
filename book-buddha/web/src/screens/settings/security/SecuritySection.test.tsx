// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SecuritySection } from "./SecuritySection.js";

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
let refuse: { status: number; message: string } | undefined;
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => {
  calls = [];
  refuse = undefined;
  toast.success.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const path = new URL(input, "http://x").pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    calls.push({ method, path, body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>) });
    if (refuse !== undefined) return json({ error: refuse.message }, refuse.status);
    if (path === "/auth/recovery-code") return json({ recoveryCode: "ABCD-EFGH-JKLM-NPQR" });
    return json({ ok: true });
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function open(): ReturnType<typeof userEvent.setup> {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter([{ path: "/", element: <SecuritySection /> }]);
  render(<QueryClientProvider client={client}><RouterProvider router={router} /></QueryClientProvider>);
  return userEvent.setup();
}

const writes = (): Call[] => calls.filter((c) => c.method !== "GET");

describe("Change password", () => {
  it("checks the new password before sending anything", async () => {
    const user = open();
    await user.type(await screen.findByLabelText("Current password"), "old-pass-1");
    await user.type(screen.getByLabelText("New password"), "short");
    await user.click(screen.getByRole("button", { name: "Save password" }));
    expect(await screen.findByText("Use at least 8 characters.")).toBeTruthy();
    await user.clear(screen.getByLabelText("New password"));
    await user.type(screen.getByLabelText("New password"), "longenough1");
    await user.type(screen.getByLabelText("Type the new password again"), "different1");
    await user.click(screen.getByRole("button", { name: "Save password" }));
    expect(await screen.findByText("The two new passwords are not the same.")).toBeTruthy();
    expect(writes()).toHaveLength(0);
  });

  it("sends both passwords and clears the form", async () => {
    const user = open();
    await user.type(await screen.findByLabelText("Current password"), "old-pass-1");
    await user.type(screen.getByLabelText("New password"), "longenough1");
    await user.type(screen.getByLabelText("Type the new password again"), "longenough1");
    await user.click(screen.getByRole("button", { name: "Save password" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]).toMatchObject({ path: "/auth/change-password", body: { currentPassword: "old-pass-1", newPassword: "longenough1" } });
    await waitFor(() => expect((screen.getByLabelText("Current password") as HTMLInputElement).value).toBe(""));
  });

  it("shows the server's words when it refuses", async () => {
    refuse = { status: 400, message: "Current password is incorrect." };
    const user = open();
    await user.type(await screen.findByLabelText("Current password"), "wrong-pass1");
    await user.type(screen.getByLabelText("New password"), "longenough1");
    await user.type(screen.getByLabelText("Type the new password again"), "longenough1");
    await user.click(screen.getByRole("button", { name: "Save password" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Current password is incorrect.");
  });
});

describe("Recovery code", () => {
  it("shows the new code once, then it is gone", async () => {
    const user = open();
    await user.click(await screen.findByRole("button", { name: "Make a new recovery code" }));
    await user.type(await screen.findByLabelText("Current password", { selector: "#rc-password" }), "old-pass-1");
    await user.click(screen.getByRole("button", { name: "Make the code" }));
    expect((await screen.findByTestId("recovery-code")).textContent).toBe("ABCD-EFGH-JKLM-NPQR");
    expect(screen.getByText("Save this code. It's the only way back in if you forget your password.")).toBeTruthy();
    expect(writes()[0]).toMatchObject({ path: "/auth/recovery-code", body: { currentPassword: "old-pass-1" } });
    await user.click(screen.getByRole("button", { name: "I have written it down" }));
    await waitFor(() => expect(screen.queryByTestId("recovery-code")).toBeNull());
    expect(screen.queryByText("ABCD-EFGH-JKLM-NPQR")).toBeNull();
  });

  it("asks for the password first and says so when it is wrong", async () => {
    refuse = { status: 400, message: "Current password is incorrect." };
    const user = open();
    await user.click(await screen.findByRole("button", { name: "Make a new recovery code" }));
    await user.type(await screen.findByLabelText("Current password", { selector: "#rc-password" }), "nope");
    await user.click(screen.getByRole("button", { name: "Make the code" }));
    expect(await screen.findByText("Current password is incorrect.")).toBeTruthy();
    expect(screen.queryByTestId("recovery-code")).toBeNull();
  });
});
