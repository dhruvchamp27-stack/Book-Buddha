// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { BillEditorPage } from "./BillEditorPage.js";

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
const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const CONFIRM = { error: "Confirm", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } };
// 10 x Rs 200 + 18% GST: whatever figures the server sends are the ones shown.
const TOTALS = {
  subtotalPaise: 200000, discountPaise: 0, extraChargePaise: 0, taxablePaise: 200000, taxType: "CGST_SGST",
  groups: [{ rateBasisPoints: 1800, taxablePaise: 200000, taxPaise: 36000, cgstPaise: 18000, sgstPaise: 18000, igstPaise: 0 }],
  taxPaise: 36000, preRoundTotalPaise: 236000, roundOffPaise: 0, totalPaise: 236000, lines: [{ amountPaise: 200000 }],
};

let calls: Call[];
let finalize: Array<{ status: number; body: unknown }>;
let create: { status: number; body: unknown };
let previewStatus: { status: number; body: unknown };
const writes = (): Call[] => calls.filter((c) => c.method !== "GET");
const posts = (path: string): Call[] => calls.filter((c) => c.method === "POST" && c.path === path);

beforeEach(() => {
  localStorage.clear();
  calls = [];
  finalize = [];
  create = { status: 201, body: { id: "pb1", number: "PB-009" } };
  previewStatus = { status: 200, body: TOTALS };
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "bz1", companyId: "co1", name: "Main Store" }]);
      if (path === "/settings/today") return json({ today: "2025-11-24", source: "setting" });
      if (path === "/suppliers") return json([{ id: "s1", companyId: "co1", name: "Om Publishers", active: true }]);
      if (path === "/projects") return json([{ id: "f1", name: "Book fair Oct", customerId: "c2", active: true }]);
      if (path === "/items") return json([{ id: "it1", name: "Atlas of India", description: null, sellingPricePaise: 45000, costPricePaise: 20000, defaultTaxRateBasisPoints: 1800, active: true }]);
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      return json({ error: "not found" }, 404);
    }
    if (path === "/purchase-bills/preview") return json(previewStatus.body, previewStatus.status);
    if (path === "/purchase-bills") return json(create.body, create.status);
    if (path === "/purchase-bills/pb1/finalize") {
      const next = finalize.shift() ?? { status: 200, body: { journalEntry: {} } };
      return json(next.body, next.status);
    }
    return json({ error: "not found" }, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function openEditor(at = "/bills/new") {
  const user = userEvent.setup();
  const router = createMemoryRouter(
    [
      { path: "/bills/new", element: <BillEditorPage /> },
      { path: "/bills/:id", element: <p>Bill page</p> },
      { path: "/bills", element: <p>Bills list</p> },
    ],
    { initialEntries: [at] },
  );
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
  await screen.findByRole("heading", { name: "New bill" });
  await screen.findByRole("option", { name: "Om Publishers" });
  return { user, router };
}

/** Supplier, bill no., one line at 10 x Rs 200 with 18% GST. */
async function fill(user: ReturnType<typeof userEvent.setup>, opts: { supplierInvoice?: string } = {}) {
  await user.selectOptions(screen.getByLabelText(/^Supplier/, { selector: "select" }), "s1");
  await user.type(screen.getByLabelText(/^Bill no\./), "PB-009");
  if (opts.supplierInvoice !== undefined) await user.type(screen.getByLabelText("Supplier's invoice no."), opts.supplierInvoice);
  await user.selectOptions(screen.getByLabelText("GST"), "CGST_SGST");
  expect((screen.getByLabelText("Default GST %") as HTMLInputElement).value).toBe("18"); // filled in when the GST type is picked
  await user.type(screen.getByLabelText("Description, line 1"), "Atlas");
  const qty = screen.getByLabelText("Quantity, line 1");
  await user.clear(qty);
  await user.type(qty, "10");
  await user.type(screen.getByLabelText("Rate, line 1"), "200");
}

describe("Bill editor", () => {
  it("opens with the project already chosen when the address has ?projectId=", async () => {
    await openEditor("/bills/new?projectId=f1");
    await waitFor(() => expect((screen.getByLabelText(/^Project/) as HTMLSelectElement).value).toBe("f1"));
  });

  it("has two number boxes and one button, and shows the totals the server sent", async () => {
    const { user } = await openEditor();
    expect(screen.getByLabelText(/^Bill no\./)).toBeTruthy();
    expect(screen.getByLabelText("Supplier's invoice no.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save and post" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /save draft/i })).toBeNull();
    await fill(user);
    const totals = await screen.findByRole("region", { name: "Totals" });
    expect(await within(totals).findByText("2,360.00", {}, { timeout: 3000 })).toBeTruthy();
    expect(within(totals).getByText("CGST 9%")).toBeTruthy();
    expect(posts("/purchase-bills/preview").length).toBeGreaterThan(0);
    expect(writes().filter((c) => c.path === "/purchase-bills")).toHaveLength(0);
  });

  it("sends number and supplierInvoiceNumber as two separate fields, then goes to the bill", async () => {
    const { user, router } = await openEditor();
    await fill(user, { supplierInvoice: "OM/778" });
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bills/pb1"));
    const made = posts("/purchase-bills")[0]!.body!;
    expect(made).toMatchObject({
      businessId: "bz1", supplierId: "s1", number: "PB-009", supplierInvoiceNumber: "OM/778", paymentAccount: "PAYABLES",
      taxType: "CGST_SGST", taxRateBasisPoints: 1800, roundOffPaise: 0,
      lines: [{ description: "Atlas", quantity: 10, unitPricePaise: 20000 }],
    });
    expect(typeof made["id"]).toBe("string");
    expect(posts("/purchase-bills/pb1/finalize")).toHaveLength(1);
  });

  it("paid now sends CASH with the money account", async () => {
    const { user } = await openEditor();
    await fill(user);
    await user.click(screen.getByRole("radio", { name: "Paid now" }));
    await user.selectOptions(screen.getByLabelText("Money account"), "HDFC");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(posts("/purchase-bills")).toHaveLength(1));
    expect(posts("/purchase-bills")[0]!.body).toMatchObject({ paymentAccount: "CASH", moneyAccount: "HDFC" });
  });

  it("asks nothing until the bill no. is filled in, and says so in place", async () => {
    const { user } = await openEditor();
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByText("Enter the bill number.")).toBeTruthy();
    expect(screen.getByText("Choose a supplier.")).toBeTruthy();
    expect(writes().filter((c) => c.path === "/purchase-bills")).toHaveLength(0);
  });

  it("a past-month date shows one dialog, then posts with the flag, creating the bill once", async () => {
    finalize = [{ status: 409, body: CONFIRM }];
    const { user, router } = await openEditor();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bills/pb1"));
    expect(posts("/purchase-bills")).toHaveLength(1);
    const fins = posts("/purchase-bills/pb1/finalize");
    expect(fins).toHaveLength(2);
    expect(fins[1]!.body).toEqual({ confirmBackdatedMonth: true });
  });

  it("if posting is refused after the bill is created, a retry reuses it and never creates a second", async () => {
    finalize = [{ status: 400, body: { error: "This bill cannot be posted yet." } }];
    const { user, router } = await openEditor();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect((await screen.findByRole("alert")).textContent).toContain("This bill cannot be posted yet.");
    expect(screen.getByRole("alert").textContent).toContain("PB-009 is saved as a draft");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bills/pb1"));
    expect(posts("/purchase-bills")).toHaveLength(1);
    expect(posts("/purchase-bills/pb1/finalize")).toHaveLength(2);
  });

  it("if the confirm dialog is dismissed, the bill stays a draft and a retry reuses it", async () => {
    finalize = [{ status: 409, body: CONFIRM }];
    const { user, router } = await openEditor();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Go back" }));
    expect((await screen.findByRole("alert")).textContent).toContain("saved as a draft but not posted yet");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bills/pb1"));
    expect(posts("/purchase-bills")).toHaveLength(1);
  });

  it("a double click posts once", async () => {
    const { user, router } = await openEditor();
    await fill(user);
    await user.dblClick(screen.getByRole("button", { name: "Save and post" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/bills/pb1"));
    expect(posts("/purchase-bills")).toHaveLength(1);
    expect(posts("/purchase-bills/pb1/finalize")).toHaveLength(1);
  });

  it("shows a server refusal of the create in its own words and keeps the typing", async () => {
    create = { status: 400, body: { error: "Bill discount cannot be more than the stock value." } };
    const { user } = await openEditor();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Bill discount cannot be more than the stock value.");
    expect((screen.getByLabelText(/^Bill no\./) as HTMLInputElement).value).toBe("PB-009");
    expect(posts("/purchase-bills/pb1/finalize")).toHaveLength(0);
  });

  it("does not ask 'Leave without saving?' when nothing was typed, even though the business and date filled in by themselves", async () => {
    const { router } = await openEditor();
    await waitFor(() => expect(posts("/purchase-bills")).toHaveLength(0));
    await act(async () => { await router.navigate("/bills"); });
    await waitFor(() => expect(router.state.location.pathname).toBe("/bills"));
    expect(screen.queryByText("Leave without saving?")).toBeNull();
  });

  it("does ask 'Leave without saving?' once something was typed", async () => {
    const { user, router } = await openEditor();
    await user.type(screen.getByLabelText(/^Bill no\./), "PB-1");
    await act(async () => { void router.navigate("/bills"); });
    expect(await screen.findByText("Leave without saving?")).toBeTruthy();
  });

  it("shows a GST rate the screen cannot read in the totals panel, not the idle text", async () => {
    const { user } = await openEditor();
    await fill(user);
    await user.type(screen.getByLabelText("GST percent, line 1"), "1818");
    const totals = screen.getByRole("region", { name: "Totals" });
    expect((await within(totals).findByRole("alert", {}, { timeout: 3000 })).textContent).toContain("GST rate between 0 and 100");
    expect(within(totals).queryByText(/Choose a supplier and fill in a line/)).toBeNull();
  });

  it("shows the server's own words when the totals call is refused with a 400", async () => {
    previewStatus = { status: 400, body: { error: "Line 1: GST rate is not one we can use." } };
    const { user } = await openEditor();
    await fill(user);
    const totals = screen.getByRole("region", { name: "Totals" });
    expect((await within(totals).findByRole("alert", {}, { timeout: 3000 })).textContent).toBe("Line 1: GST rate is not one we can use.");
    expect(within(totals).queryByText(/Choose a supplier and fill in a line/)).toBeNull();
  });
});
