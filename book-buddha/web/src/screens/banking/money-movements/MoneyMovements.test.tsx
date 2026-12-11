// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import type { TransferRecord, VoucherRecord } from "./api.js";
import { MoneyMovementsPage } from "./MoneyMovementsPage.js";
import { TransferFormPage } from "./TransferFormPage.js";
import { TransferViewPage } from "./TransferViewPage.js";
import { VoucherFormPage } from "./VoucherFormPage.js";
import { VoucherViewPage } from "./VoucherViewPage.js";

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
let vouchers: VoucherRecord[];
let transfers: TransferRecord[];
let needBackdated: boolean;
let previewReply: { status: number; body: unknown };

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const PAYMENT: VoucherRecord = {
  id: "v1", companyId: "co1", businessId: "b1", projectId: null, kind: "PAYMENT", number: "PV-001", voucherDate: "2025-10-22",
  moneyAccount: "HDFC", paymentMode: null, paymentReference: null, partyName: "Sharma Press", narration: "Flyers", totalPaise: 118000,
  status: "POSTED", journalEntryId: "j1", reversalEntryId: null, createdAt: "2025-10-22T05:00:00Z", cancelledAt: null, cancellationReason: null,
  lines: [
    { lineNo: 1, account: "PRINTING", amountPaise: 100000, description: "Flyers" },
    { lineNo: 2, account: "INPUT_GST", amountPaise: 18000, description: null },
  ],
};
const RECEIPT: VoucherRecord = {
  ...PAYMENT, id: "v2", kind: "RECEIPT", number: "RV-001", moneyAccount: "HDFC", partyName: "Bank interest", totalPaise: 25000, lines: [{ lineNo: 1, account: "INTEREST", amountPaise: 25000, description: null }],
};
const TRANSFER: TransferRecord = {
  id: "t1", companyId: "co1", businessId: "b1", projectId: null, number: "TRF-001", transferDate: "2025-10-21", fromAccount: "HDFC", toAccount: "CASH",
  amountPaise: 500000, paymentMode: null, paymentReference: null, memo: "Petty cash", status: "POSTED", journalEntryId: "j2", reversalEntryId: null,
  createdAt: "2025-10-21T05:00:00Z", cancelledAt: null, cancellationReason: null,
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  calls = [];
  vouchers = [];
  transfers = [];
  needBackdated = false;
  previewReply = { status: 200, body: { totalPaise: 118000, lineCount: 2 } };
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
      if (path === "/bank-accounts") {
        return json({ bankAccounts: [
          { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true, balancePaise: 5000000 },
          { code: "CASH", name: "Cash", type: "ASSET", active: true, balancePaise: 120000 },
        ] });
      }
      if (path === "/payment-modes") return json({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] });
      if (path === "/accounts") {
        return json([
          { code: "PRINTING", name: "Printing", type: "EXPENSE", role: null, active: true },
          { code: "INPUT_GST", name: "INPUT GST", type: "ASSET", role: null, active: true },
          { code: "INTEREST", name: "Interest income", type: "INCOME", role: null, active: true },
          { code: "BANK", name: "Bank", type: "ASSET", role: "BANK", active: true },
          { code: "RECEIVABLES", name: "Receivables", type: "ASSET", role: "RECEIVABLES", active: true },
        ]);
      }
      if (path === "/vouchers") return json(vouchers);
      if (path === "/internal-transfers") return json(transfers);
      if (path === "/attachments") {
        const type = url.searchParams.get("entityType");
        return json(type === "VOUCHER" ? [{ id: "f1", entityType: "VOUCHER", entityId: "v1", originalFilename: "Bank advice.pdf", storedFilename: "f1.pdf", mimeType: "application/pdf", sizeBytes: 2048, sha256: "x", createdBy: null, createdAt: "2025-10-22T05:00:00Z" }] : []);
      }
      return json({}, 404);
    }
    if (method === "POST" && path === "/vouchers/preview") return json(previewReply.body, previewReply.status);
    if (method === "POST" && path === "/vouchers") {
      if (needBackdated && body?.["confirmBackdatedMonth"] !== true) {
        return json({ error: "This date is in an earlier month.", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } }, 400);
      }
      // The server works out the total: here it is 1,180.00 whatever the page might have added up.
      const made = { ...PAYMENT, kind: body?.["kind"] as VoucherRecord["kind"] };
      vouchers.push(made);
      return json(made, 201);
    }
    if (method === "POST" && path === "/internal-transfers") {
      transfers.push(TRANSFER);
      return json(TRANSFER, 201);
    }
    if (method === "POST" && path.endsWith("/cancel")) return json({ ok: true });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/banking/movements", element: <MoneyMovementsPage /> },
      { path: "/banking/vouchers/new", element: <VoucherFormPage /> },
      { path: "/banking/vouchers/:id", element: <VoucherViewPage /> },
      { path: "/banking/transfers/new", element: <TransferFormPage /> },
      { path: "/banking/transfers/:id", element: <TransferViewPage /> },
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

const writes = (): Call[] => calls.filter((c) => c.method !== "GET" && c.path !== "/vouchers/preview");
const previews = (): Call[] => calls.filter((c) => c.path === "/vouchers/preview");

async function voucherFormReady(kind = "PAYMENT") {
  setup(`/banking/vouchers/new?kind=${kind}`);
  const user = userEvent.setup();
  const account = await screen.findByLabelText(kind === "PAYMENT" ? "Paid from" : "Paid into");
  await waitFor(() => expect(within(account).queryByText("HDFC Current")).toBeTruthy());
  await waitFor(() => expect(within(screen.getByLabelText("Line 1 account")).queryByText("Printing")).toBeTruthy());
  return { user, account };
}

async function fillPayment(user: ReturnType<typeof userEvent.setup>) {
  await user.selectOptions(screen.getByLabelText("Paid from"), "HDFC");
  await user.selectOptions(screen.getByLabelText("Line 1 account"), "PRINTING");
  await user.type(screen.getByLabelText("Line 1 amount"), "1000");
  await user.click(screen.getByRole("button", { name: "Add line" }));
  await user.selectOptions(screen.getByLabelText("Line 2 account"), "INPUT_GST");
  await user.type(screen.getByLabelText("Line 2 amount"), "180");
}

describe("Payment voucher form", () => {
  it("asks first, then sends the body, and shows the server's number and total", async () => {
    const { user } = await voucherFormReady();
    expect(screen.getByRole("heading", { level: 1, name: "Payment voucher" })).toBeTruthy();
    expect(screen.getByText("Money in or out that is not on an invoice or bill.")).toBeTruthy();
    await fillPayment(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));

    // The confirm shows before anything is sent.
    expect(await screen.findByRole("heading", { name: "Post this payment voucher?" })).toBeTruthy();
    expect(writes()).toHaveLength(0);

    await user.click(screen.getByRole("button", { name: "Post now" }));
    expect(await screen.findByRole("heading", { level: 1, name: "PV-001" })).toBeTruthy();
    expect(writes()).toEqual([
      {
        method: "POST", path: "/vouchers",
        body: {
          kind: "PAYMENT", businessId: "b1", date: "2025-10-22", moneyAccount: "HDFC",
          lines: [{ account: "PRINTING", amountPaise: 100000 }, { account: "INPUT_GST", amountPaise: 18000 }],
        },
      },
    ]);
    // The total on the page is the server's.
    expect(await screen.findByText("₹ 1,180.00")).toBeTruthy();
  });

  it("shows the server's total as the lines are typed, sending only valid lines and adding nothing itself", async () => {
    const { user } = await voucherFormReady();
    expect(screen.getByTestId("voucher-total").textContent).toBe("—");
    await user.selectOptions(screen.getByLabelText("Paid from"), "HDFC");
    await user.selectOptions(screen.getByLabelText("Line 1 account"), "PRINTING");
    await user.type(screen.getByLabelText("Line 1 amount"), "1000");
    await user.click(screen.getByRole("button", { name: "Add line" }));
    await user.type(screen.getByLabelText("Line 2 amount"), "180");
    await waitFor(() => expect(screen.getByTestId("voucher-total").textContent).toContain("1,180.00"));
    const last = previews().at(-1)!;
    expect(last.body).toEqual({
      kind: "PAYMENT", businessId: "b1", moneyAccount: "HDFC",
      lines: [{ account: "PRINTING", amountPaise: 100000 }, { amountPaise: 18000 }],
    });
    // Whatever the server says is what shows, even when it is not the sum of the lines.
    previewReply = { status: 200, body: { totalPaise: 999900, lineCount: 2 } };
    await user.type(screen.getByLabelText("Line 2 amount"), "1");
    await waitFor(() => expect(screen.getByTestId("voucher-total").textContent).toContain("9,999.00"));
  });

  it("keeps the last total when the server refuses a preview, and asks for nothing without a valid amount", async () => {
    const { user } = await voucherFormReady();
    await user.type(screen.getByLabelText("Line 1 amount"), "abc");
    await new Promise((r) => setTimeout(r, 450));
    expect(previews()).toHaveLength(0);
    await user.clear(screen.getByLabelText("Line 1 amount"));
    await user.type(screen.getByLabelText("Line 1 amount"), "1000");
    await waitFor(() => expect(screen.getByTestId("voucher-total").textContent).toContain("1,180.00"));
    previewReply = { status: 400, body: { error: "Line 2 amount must be above zero." } };
    await user.type(screen.getByLabelText("Line 1 amount"), "0");
    await waitFor(() => expect(previews().length).toBeGreaterThanOrEqual(2));
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.getByTestId("voucher-total").textContent).toContain("1,180.00");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("goes back from the confirm without posting", async () => {
    const { user } = await voucherFormReady();
    await fillPayment(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await user.click(await screen.findByRole("button", { name: "Go back" }));
    expect(writes()).toHaveLength(0);
    expect(screen.queryByRole("heading", { name: "Post this payment voucher?" })).toBeNull();
  });

  it("asks about a back-dated month, then sends again with confirmBackdatedMonth", async () => {
    needBackdated = true;
    const { user } = await voucherFormReady();
    await fillPayment(user);
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    await user.click(await screen.findByRole("button", { name: "Post now" }));
    expect(await screen.findByRole("heading", { name: "Post with this date?" })).toBeTruthy();
    expect(writes()).toHaveLength(1);
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Post anyway" }));
    await screen.findByRole("heading", { level: 1, name: "PV-001" });
    const sent = writes();
    expect(sent).toHaveLength(2);
    expect(sent[0]!.body).not.toHaveProperty("confirmBackdatedMonth");
    expect(sent[1]!.body).toMatchObject({ kind: "PAYMENT", moneyAccount: "HDFC", confirmBackdatedMonth: true });
  });

  it("shows the account's balance from the server once it is picked", async () => {
    const { user } = await voucherFormReady();
    expect(screen.queryByText(/Balance in your books/)).toBeNull();
    await user.selectOptions(screen.getByLabelText("Paid from"), "HDFC");
    expect(await screen.findByText("50,000.00")).toBeTruthy();
  });

  it("refuses an empty form with plain sentences and sends nothing", async () => {
    const { user } = await voucherFormReady();
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByText(/things need fixing/)).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Post this payment voucher?" })).toBeNull();
    expect(writes()).toHaveLength(0);
  });

  it("does not offer bank, cash or control accounts on a line", async () => {
    await voucherFormReady();
    const options = within(screen.getByLabelText("Line 1 account")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toContain("Printing");
    expect(options).not.toContain("Bank");
    expect(options).not.toContain("Receivables");
  });

  it("uses the Receipt voucher words for kind=RECEIPT", async () => {
    await voucherFormReady("RECEIPT");
    expect(screen.getByRole("heading", { level: 1, name: "Receipt voucher" })).toBeTruthy();
  });
});

describe("Transfer form", () => {
  async function transferReady() {
    setup("/banking/transfers/new");
    const user = userEvent.setup();
    const from = await screen.findByLabelText("From account");
    await waitFor(() => expect(within(from).queryByText("HDFC Current")).toBeTruthy());
    return user;
  }

  it("sends HDFC to Cash, 5,000, after a confirm", async () => {
    const user = await transferReady();
    await user.selectOptions(screen.getByLabelText("From account"), "HDFC");
    await user.selectOptions(screen.getByLabelText("To account"), "CASH");
    await user.type(screen.getByLabelText("Amount to move (₹)"), "5000");
    await user.click(screen.getByRole("button", { name: "Save and post" }));
    expect(await screen.findByRole("heading", { name: "Post this transfer?" })).toBeTruthy();
    expect(writes()).toHaveLength(0);
    await user.click(screen.getByRole("button", { name: "Post now" }));
    expect(await screen.findByRole("heading", { level: 1, name: "TRF-001" })).toBeTruthy();
    expect(writes()).toEqual([
      { method: "POST", path: "/internal-transfers", body: { businessId: "b1", date: "2025-10-22", fromAccount: "HDFC", toAccount: "CASH", amountPaise: 500000 } },
    ]);
  });

  it("blocks the same account on both sides with a sentence", async () => {
    const user = await transferReady();
    await user.selectOptions(screen.getByLabelText("From account"), "HDFC");
    await user.selectOptions(screen.getByLabelText("To account"), "HDFC");
    await user.type(screen.getByLabelText("Amount to move (₹)"), "5000");
    expect(screen.getByText(/Choose two different accounts/)).toBeTruthy();
    const save = screen.getByRole("button", { name: "Save and post" });
    expect((save as HTMLButtonElement).disabled).toBe(true);
    await user.click(save);
    expect(writes()).toHaveLength(0);
  });

  it("shows both balances when the accounts are picked", async () => {
    const user = await transferReady();
    await user.selectOptions(screen.getByLabelText("From account"), "HDFC");
    await user.selectOptions(screen.getByLabelText("To account"), "CASH");
    expect(await screen.findByText("50,000.00")).toBeTruthy();
    expect(await screen.findByText("1,200.00")).toBeTruthy();
  });
});

describe("Voucher and transfer views", () => {
  it("7.8: a voucher and a transfer each have a Files section for their own files", async () => {
    vouchers = [PAYMENT];
    setup("/banking/vouchers/v1");
    await screen.findByRole("heading", { level: 1, name: "PV-001" });
    expect(screen.getByRole("heading", { level: 2, name: "Files" })).toBeTruthy();
    expect(await screen.findByText("Bank advice.pdf")).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith("/attachments?") && c.path.includes("entityType=VOUCHER") && c.path.includes("entityId=v1"))).toBe(true);
    cleanup();
    transfers = [TRANSFER];
    setup(`/banking/transfers/${TRANSFER.id}`);
    await screen.findByRole("heading", { level: 1, name: TRANSFER.number });
    expect(screen.getByRole("heading", { level: 2, name: "Files" })).toBeTruthy();
    await waitFor(() => expect(calls.some((c) => c.path.includes("entityType=INTERNAL_TRANSFER"))).toBe(true));
  });

  it("cancelling a voucher needs a reason, then posts it", async () => {
    vouchers = [PAYMENT];
    setup("/banking/vouchers/v1");
    const user = userEvent.setup();
    await screen.findByRole("heading", { level: 1, name: "PV-001" });
    expect(screen.getByText("₹ 1,180.00")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Cancel voucher…" }));
    await user.click(screen.getByRole("button", { name: "Cancel voucher" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Give a reason/);
    expect(writes()).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Reason/), "Entered twice");
    await user.click(screen.getByRole("button", { name: "Cancel voucher" }));
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", path: "/vouchers/v1/cancel", body: { reason: "Entered twice" } }]));
  });

  it("a cancelled voucher shows its reason and date, with no way to edit or cancel again", async () => {
    vouchers = [{ ...PAYMENT, status: "CANCELLED", cancelledAt: "2025-10-23T04:00:00Z", cancellationReason: "Entered twice" }];
    setup("/banking/vouchers/v1");
    await screen.findByRole("heading", { level: 1, name: "PV-001" });
    expect(screen.getByText(/Reason: Entered twice/)).toBeTruthy();
    expect(screen.getByText(/Cancelled on 23\/10\/25/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Cancel voucher/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /edit|delete/i })).toBeNull();
  });

  it("cancelling a transfer needs a reason, then posts it", async () => {
    transfers = [TRANSFER];
    setup("/banking/transfers/t1");
    const user = userEvent.setup();
    await screen.findByRole("heading", { level: 1, name: "TRF-001" });
    await user.click(screen.getByRole("button", { name: "Cancel transfer…" }));
    await user.click(screen.getByRole("button", { name: "Cancel transfer" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Give a reason/);
    expect(writes()).toHaveLength(0);
    await user.type(screen.getByLabelText(/^Reason/), "Wrong account");
    await user.click(screen.getByRole("button", { name: "Cancel transfer" }));
    await waitFor(() => expect(writes()).toEqual([{ method: "POST", path: "/internal-transfers/t1/cancel", body: { reason: "Wrong account" } }]));
  });

  it("a cancelled transfer shows its reason", async () => {
    transfers = [{ ...TRANSFER, status: "CANCELLED", cancelledAt: "2025-10-23T04:00:00Z", cancellationReason: "Wrong account" }];
    setup("/banking/transfers/t1");
    await screen.findByRole("heading", { level: 1, name: "TRF-001" });
    expect(screen.getByText(/Reason: Wrong account/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Cancel transfer/ })).toBeNull();
  });

  it("says plainly when a voucher is not found", async () => {
    setup("/banking/vouchers/nope");
    expect(await screen.findByText("This voucher was not found.")).toBeTruthy();
  });
});

describe("Transfers and vouchers lists", () => {
  it("shows a list under each of the three tabs, with its own New button", async () => {
    vouchers = [PAYMENT, RECEIPT];
    transfers = [TRANSFER];
    setup("/banking/movements");
    const user = userEvent.setup();

    expect(await screen.findByRole("link", { name: "RV-001" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "PV-001" })).toBeNull();
    expect(screen.getByRole("button", { name: "New receipt voucher" })).toBeTruthy();

    await user.click(screen.getByRole("tab", { name: "Payment vouchers" }));
    expect(await screen.findByRole("link", { name: "PV-001" })).toBeTruthy();
    expect(screen.getByText("Sharma Press")).toBeTruthy();
    expect(screen.getByText("1,180.00")).toBeTruthy();
    expect(screen.getByText("Posted")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New payment voucher" })).toBeTruthy();

    await user.click(screen.getByRole("tab", { name: "Transfers" }));
    expect(await screen.findByRole("link", { name: "TRF-001" })).toBeTruthy();
    expect(screen.getByText("5,000.00")).toBeTruthy();
    expect(screen.getByRole("button", { name: "New transfer" })).toBeTruthy();
  });

  it("opens a row's document when the row is clicked", async () => {
    transfers = [TRANSFER];
    const router = setup("/banking/movements?tab=transfers");
    const user = userEvent.setup();
    await user.click(await screen.findByText("Petty cash"));
    await waitFor(() => expect(router.state.location.pathname).toBe("/banking/transfers/t1"));
  });

  it("says what each empty list is for", async () => {
    setup("/banking/movements");
    expect(await screen.findByText("No receipt vouchers yet")).toBeTruthy();
  });
});
