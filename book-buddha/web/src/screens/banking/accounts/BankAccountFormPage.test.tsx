// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { BankAccountFormPage } from "./BankAccountFormPage.js";

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("sonner", () => ({ toast }));

// jsdom's AbortSignal is not the one Node's Request accepts; a real navigation builds a Request.
const NodeRequest = globalThis.Request;
beforeAll(() => {
  // Radix's checkbox, inside a form, measures itself; jsdom has no ResizeObserver.
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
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
let accounts: Record<string, unknown>[];
let writeReply: { status: number; body: unknown };

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const HDFC = {
  code: "BANK_HDFC", name: "HDFC Current", type: "ASSET", kind: "CURRENT", bankName: "HDFC Bank", branch: "Andheri", accountNumberLast4: "1234",
  ifsc: "HDFC0001234", partOfCashManagement: true, sanctionedLimitPaise: null, active: true, isSystem: false, balancePaise: 0,
};
const OD = {
  ...HDFC, code: "BANK_OD", name: "SBI Overdraft", kind: "OVERDRAFT", type: "LIABILITY", bankName: null, branch: null, accountNumberLast4: null, ifsc: null,
  partOfCashManagement: false, sanctionedLimitPaise: 50000000,
};
const SYSTEM = { ...HDFC, code: "BANK", name: "Bank", kind: null, isSystem: true, bankName: null, branch: null, accountNumberLast4: null, ifsc: null };

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  toast.success.mockClear();
  calls = [];
  accounts = [HDFC, OD, SYSTEM];
  writeReply = { status: 200, body: { bankAccount: {} } };
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
      if (path === "/bank-accounts") return json({ bankAccounts: accounts });
      return json({}, 404);
    }
    return json(writeReply.body, writeReply.status);
  }));
});
afterEach(() => {
  cleanup();
});

function setup(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/banking", element: <p>Bank accounts home</p> },
      { path: "/banking/accounts/new", element: <BankAccountFormPage /> },
      { path: "/banking/accounts/:code/edit", element: <BankAccountFormPage /> },
    ],
    { initialEntries: [entry] },
  );
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
  return router;
}
const writes = (): Call[] => calls.filter((c) => c.method !== "GET");

describe("Add a bank account", () => {
  it("sends the name and kind, the optional details, and no code", async () => {
    const router = setup("/banking/accounts/new");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Account name"), "  Axis Savings ");
    await user.selectOptions(screen.getByLabelText("Kind"), "SAVINGS");
    await user.type(screen.getByLabelText("Bank name (optional)"), "Axis Bank");
    await user.type(screen.getByLabelText("Last 4 digits of the account number (optional)"), "9876");
    await user.type(screen.getByLabelText("IFSC (optional)"), "utib0000123");
    await user.click(screen.getByRole("button", { name: "Add account" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/banking"));
    expect(writes()).toEqual([{
      method: "POST", path: "/bank-accounts",
      body: { companyId: "co1", name: "Axis Savings", kind: "SAVINGS", bankName: "Axis Bank", accountNumberLast4: "9876", ifsc: "UTIB0000123" },
    }]);
    expect(writes()[0]!.body).not.toHaveProperty("code");
    expect(toast.success).toHaveBeenCalledWith("Axis Savings added.");
  });

  it("shows the sanctioned limit only for an overdraft or cash credit, and sends it in paise", async () => {
    setup("/banking/accounts/new");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Account name"), "SBI OD");
    expect(screen.queryByLabelText("Sanctioned limit (₹)")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Kind"), "OVERDRAFT");
    await user.type(screen.getByLabelText("Sanctioned limit (₹)"), "5,00,000");
    await user.selectOptions(screen.getByLabelText("Kind"), "CASH_CREDIT");
    expect(screen.getByLabelText("Sanctioned limit (₹)")).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Kind"), "OVERDRAFT");
    await user.click(screen.getByRole("button", { name: "Add account" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    // A loan-type account is not cash by default, which the server already knows, so nothing is sent for it.
    expect(writes()[0]!.body).toEqual({ companyId: "co1", name: "SBI OD", kind: "OVERDRAFT", sanctionedLimitPaise: 50000000 });
  });

  it("asks for a name and a well-shaped IFSC before sending anything", async () => {
    setup("/banking/accounts/new");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("IFSC (optional)"), "bad");
    await user.click(screen.getByRole("button", { name: "Add account" }));
    expect(writes()).toHaveLength(0);
    const name = screen.getByLabelText("Account name");
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(name.getAttribute("aria-describedby")).toContain("ba-name-error");
    expect(screen.getByText(/An IFSC is 4 letters/)).toBeTruthy();
  });

  it("shows the server's words when it refuses", async () => {
    writeReply = { status: 400, body: { error: 'A bank account named "HDFC Current" already exists.' } };
    setup("/banking/accounts/new");
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Account name"), "HDFC Current");
    await user.click(screen.getByRole("button", { name: "Add account" }));
    expect((await screen.findByRole("alert")).textContent).toContain('A bank account named "HDFC Current" already exists.');
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe("Edit a bank account", () => {
  it("loads the account, shows the kind read-only, and sends only what changed", async () => {
    const router = setup("/banking/accounts/BANK_HDFC/edit");
    const user = userEvent.setup();
    const name = await screen.findByLabelText("Account name");
    await waitFor(() => expect((name as HTMLInputElement).value).toBe("HDFC Current"));
    expect(screen.queryByLabelText("Kind")).toBeNull();
    expect(screen.getByText(/cannot be changed after the account is created/)).toBeTruthy();
    expect((screen.getByLabelText("IFSC (optional)") as HTMLInputElement).value).toBe("HDFC0001234");
    await user.clear(name);
    await user.type(name, "HDFC Main");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/banking"));
    expect(writes()).toEqual([{ method: "PATCH", path: "/bank-accounts/BANK_HDFC", body: { companyId: "co1", name: "HDFC Main" } }]);
  });

  it("sends null for a field that was cleared", async () => {
    setup("/banking/accounts/BANK_HDFC/edit");
    const user = userEvent.setup();
    const branch = await screen.findByLabelText("Branch (optional)");
    await waitFor(() => expect((branch as HTMLInputElement).value).toBe("Andheri"));
    await user.clear(branch);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]!.body).toEqual({ companyId: "co1", branch: null });
  });

  it("shows an overdraft's limit as rupees and sends a changed limit in paise", async () => {
    setup("/banking/accounts/BANK_OD/edit");
    const user = userEvent.setup();
    const limit = await screen.findByLabelText("Sanctioned limit (₹)");
    await waitFor(() => expect((limit as HTMLInputElement).value).toBe("5,00,000.00"));
    await user.clear(limit);
    await user.type(limit, "7,50,000");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0]!.body).toEqual({ companyId: "co1", sanctionedLimitPaise: 75000000 });
  });

  it("asks first, then deactivates, and shows the server's refusal", async () => {
    writeReply = { status: 400, body: { error: "HDFC Current (BANK_HDFC) still has a balance of 500.00. Bring it to zero before deactivating it." } };
    const router = setup("/banking/accounts/BANK_HDFC/edit");
    const user = userEvent.setup();
    await screen.findByRole("heading", { name: "Edit bank account" });
    await user.click(await screen.findByRole("button", { name: "Deactivate" }));
    const dialog = await screen.findByRole("dialog");
    expect(writes()).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    expect((await within(dialog).findByRole("alert")).textContent).toContain("still has a balance of 500.00");
    expect(router.state.location.pathname).toBe("/banking/accounts/BANK_HDFC/edit");

    writeReply = { status: 200, body: { bankAccount: {} } };
    await user.click(within(dialog).getByRole("button", { name: "Deactivate" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/banking"));
    expect(writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /bank-accounts/BANK_HDFC/deactivate", "POST /bank-accounts/BANK_HDFC/deactivate"]);
    expect(writes()[1]!.body).toEqual({ companyId: "co1" });
  });

  it("offers Reactivate for an inactive account", async () => {
    accounts = [{ ...HDFC, active: false }];
    const router = setup("/banking/accounts/BANK_HDFC/edit");
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Reactivate" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/banking"));
    expect(writes()).toEqual([{ method: "POST", path: "/bank-accounts/BANK_HDFC/reactivate", body: { companyId: "co1" } }]);
  });

  it("shows the built-in account read-only, with no form", async () => {
    setup("/banking/accounts/BANK/edit");
    expect(await screen.findByText(/built-in account/)).toBeTruthy();
    expect(screen.queryByLabelText("Account name")).toBeNull();
    expect(screen.queryByRole("button", { name: "Deactivate" })).toBeNull();
  });
});
