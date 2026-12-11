// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { ExpenseFormPage } from "./ExpenseFormPage.js";

// jsdom's AbortSignal is not the one Node's Request accepts; a real navigation builds a Request.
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
let previewStatus: number;
let finalize: Array<{ status: number; body: Record<string, unknown> }>;
let createRefusal: string | undefined;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
// The server's own figures for 2,000 + 18% CGST+SGST. The page must show these, not work its own.
const TOTALS = {
  subtotalPaise: 200000, discountPaise: 0, extraChargePaise: 0, taxablePaise: 200000, taxType: "CGST_SGST",
  groups: [{ rateBasisPoints: 1800, taxablePaise: 200000, taxPaise: 36000, cgstPaise: 18000, sgstPaise: 18000, igstPaise: 0 }],
  taxPaise: 36000, preRoundTotalPaise: 236000, roundOffPaise: 0, totalPaise: 236000,
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  calls = [];
  previewStatus = 200;
  finalize = [];
  createRefusal = undefined;
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path: path + url.search, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Lotus Books" }]);
      if (path === "/settings/today") return json({ today: "2025-10-22", source: "setting" });
      if (path === "/suppliers") return json([{ id: "s1", name: "Om Publishers", active: true }, { id: "s2", name: "Old Supplier", active: false }]);
      if (path === "/expense-categories") return json([{ id: "cat1", name: "Rent", active: true }]);
      if (path === "/projects") return json([{ id: "f1", name: "Book fair Oct", customerId: "c2", active: true }]);
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      return json({}, 404);
    }
    if (path === "/expenses/preview") return previewStatus === 200 ? json(TOTALS) : json({ error: "gone" }, previewStatus);
    if (method === "POST" && path === "/expenses") {
      if (createRefusal !== undefined) return json({ error: createRefusal }, 400);
      return json({ ...body, id: "e1", status: "DRAFT" }, 201);
    }
    if (path.endsWith("/finalize")) {
      const next = finalize.shift() ?? { status: 200, body: { journalEntry: {} } };
      return json(next.body, next.status);
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/expenses", element: <p>Expense list</p> },
      { path: "/expenses/new", element: <ExpenseFormPage /> },
      { path: "/expenses/:id", element: <p>Expense view</p> },
    ],
    { initialEntries: ["/expenses/new"] },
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

async function ready() {
  const router = setup();
  const user = userEvent.setup();
  await screen.findByLabelText("Expense no.");
  await waitFor(() => expect(within(screen.getByLabelText(/^Supplier/)).queryByText("Om Publishers")).toBeTruthy());
  await waitFor(() => expect(within(screen.getByLabelText(/^Project/)).queryByText("Book fair Oct")).toBeTruthy());
  return { router, user };
}

/** EXP-001: "Fair stall rent", 2,000 + GST 18% (CGST + SGST), paid in cash, on the project. */
async function fillExp001(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Expense no."), "EXP-001");
  await user.type(screen.getByLabelText("What was it for?"), "Fair stall rent");
  await user.type(screen.getByLabelText(/^Amount/), "2000");
  await user.selectOptions(screen.getByLabelText("GST"), "CGST_SGST");
  await user.type(screen.getByLabelText("GST %"), "18");
  await user.selectOptions(screen.getByLabelText(/^Project/), "f1");
}

const writes = (): Call[] => calls.filter((c) => c.method !== "GET" && c.path !== "/expenses/preview");

describe("Expense form", () => {
  it("has one action button, Save and post, and the receipt hint under Expense no.", async () => {
    await ready();
    expect(screen.getByText("The number on the receipt or your own reference")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /save draft/i })).toBeNull();
    expect(screen.getByRole("button", { name: "Save and post" })).toBeTruthy();
    expect(within(screen.getByLabelText(/^Supplier/)).queryByText("Old Supplier")).toBeNull();
  });

  it("EXP-001: shows the server's figures and sends the exact backend body, creating and posting once even on a double click", async () => {
    const { user, router } = await ready();
    await fillExp001(user);
    // 2,000 + 360 = 2,360 comes from the (mocked) preview, never worked out here.
    const totals = (): string => screen.getByRole("region", { name: "Totals" }).textContent ?? "";
    await waitFor(() => expect(totals()).toContain("2,360.00"));
    expect(totals()).toContain("CGST 9%");
    const preview = calls.filter((c) => c.path === "/expenses/preview").at(-1)!;
    expect(preview.body).toEqual({
      businessId: "b1", number: "EXP-001", expenseDate: "2025-10-22", description: "Fair stall rent", amountPaise: 200000,
      paymentAccount: "CASH", moneyAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800, projectId: "f1",
    });

    await user.dblClick(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/expenses/e1"));
    expect(writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /expenses", "POST /expenses/e1/finalize"]);
    expect(writes()[0]!.body).toEqual({
      id: expect.any(String), businessId: "b1", number: "EXP-001", expenseDate: "2025-10-22", description: "Fair stall rent",
      amountPaise: 200000, paymentAccount: "CASH", moneyAccount: "CASH", taxType: "CGST_SGST", taxRateBasisPoints: 1800, projectId: "f1",
    });
    expect(router.state.location.state).toEqual({ posted: "EXP-001" });
  });

  it("on credit needs a supplier and sends PAYABLES with no money account", async () => {
    const { user, router } = await ready();
    await user.type(screen.getByLabelText("Expense no."), "R-77");
    await user.type(screen.getByLabelText("What was it for?"), "Printing");
    await user.type(screen.getByLabelText(/^Amount/), "500");
    await user.click(screen.getByLabelText("On credit"));
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByText("Choose the supplier you still have to pay.")).toBeTruthy();
    expect(writes()).toEqual([]);
    await user.selectOptions(screen.getByLabelText(/^Supplier/), "s1");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/expenses/e1"));
    expect(writes()[0]!.body).toEqual({
      id: expect.any(String), businessId: "b1", number: "R-77", expenseDate: "2025-10-22", description: "Printing", amountPaise: 50000,
      paymentAccount: "PAYABLES", supplierId: "s1", taxType: "NONE", taxRateBasisPoints: 0,
    });
  });

  it("a CONFIRMATION_REQUIRED answer opens one dialog, then posts the same draft again with the flag", async () => {
    finalize.push({ status: 400, body: { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } } });
    const { user, router } = await ready();
    await fillExp001(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getAllByRole("checkbox")).toHaveLength(1);
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/expenses/e1"));
    expect(writes().filter((c) => c.path === "/expenses")).toHaveLength(1);
    expect(writes().filter((c) => c.path.endsWith("/finalize")).map((c) => c.body)).toEqual([{}, { confirmBackdatedMonth: true }]);
  });

  it("a plain refusal from the server is shown above the buttons and Save and post tries the same draft again, never a second one", async () => {
    finalize.push({ status: 400, body: { error: "This supplier is inactive." } });
    const { user, router } = await ready();
    await fillExp001(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect((await screen.findByRole("alert")).textContent).toContain("This supplier is inactive.");
    expect(router.state.location.pathname).toBe("/expenses/new");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/expenses/e1"));
    expect(writes().map((c) => `${c.method} ${c.path}`)).toEqual(["POST /expenses", "POST /expenses/e1/finalize", "POST /expenses/e1/finalize"]);
  });

  it("a refusal on create shows the server's words and posts nothing", async () => {
    createRefusal = "Expense number EXP-001 is already used.";
    const { user } = await ready();
    await fillExp001(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Expense number EXP-001 is already used.");
    expect(writes().map((c) => c.path)).toEqual(["/expenses"]);
  });

  it("when the totals service is missing (404) it says figures appear after posting and still posts", async () => {
    previewStatus = 404;
    const { user, router } = await ready();
    await fillExp001(user);
    expect(await screen.findByText("Figures appear after posting.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/expenses/e1"));
  });

  it("names every missing field and sends nothing", async () => {
    const { user } = await ready();
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByText("Enter the expense number.")).toBeTruthy();
    expect(screen.getByText("Say what this expense was for.")).toBeTruthy();
    expect(screen.getByText("Enter rupees, like 150 or 150.50.")).toBeTruthy();
    expect(writes()).toEqual([]);
  });
});
