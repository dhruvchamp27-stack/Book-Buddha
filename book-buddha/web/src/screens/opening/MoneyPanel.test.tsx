// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFake, newFake, renderOpening, writes, type FakeOpening } from "./testHarness.js";

let fake: FakeOpening;

/** The shared fake knows nothing of bank accounts or payment modes; answer those two here and pass the rest on. */
function withBankAnswers(): void {
  const inner = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const path = new URL(input, "http://x").pathname.replace(/^\/api/, "");
      if ((init?.method ?? "GET") === "GET" && path === "/bank-accounts") {
        return new Response(
          JSON.stringify({
            bankAccounts: [
              { code: "CASH", name: "Cash", type: "ASSET", active: true },
              { code: "BANK", name: "Bank", type: "ASSET", active: true },
              { code: "OLD_BANK", name: "Old bank", type: "ASSET", active: false },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if ((init?.method ?? "GET") === "GET" && path === "/payment-modes") {
        return new Response(JSON.stringify({ paymentModes: [{ code: "UPI", label: "UPI", active: true }] }), { status: 200, headers: { "content-type": "application/json" } });
      }
      return inner(input, init);
    }),
  );
}

beforeEach(() => {
  fake = newFake();
  installFake(fake);
  withBankAnswers();
  fake.lists["/opening-customer-balances"] = [
    { id: "cb1", businessId: "b1", customerId: "c1", asAt: "2025-10-31", amountPaise: 1000000, reversedAt: null, receivedPaise: 410000 },
    { id: "cb2", businessId: "b1", customerId: "c2", asAt: "2025-10-31", amountPaise: 50000, reversedAt: "2025-11-01", receivedPaise: 0 },
    { id: "cb3", businessId: "b1", customerId: "c1", asAt: "2025-10-31", amountPaise: 30000, reversedAt: null, receivedPaise: 30000 },
  ];
  fake.lists["/opening-customer-credits"] = [
    { id: "cc1", businessId: "b1", customerId: "c1", asAt: "2025-10-31", amountPaise: 20000, reversedAt: null, refundedPaise: 0, appliedPaise: 0, outstandingPaise: 20000 },
  ];
  fake.lists["/opening-supplier-balances"] = [
    { id: "sb1", businessId: "b1", supplierId: "s1", asAt: "2025-10-31", amountPaise: 250000, reversedAt: null, paidPaise: 0 },
  ];
  fake.lists["/opening-supplier-credits"] = [
    { id: "sc1", businessId: "b1", supplierId: "s1", asAt: "2025-10-31", amountPaise: 9000, reversedAt: null, receivedPaise: 0, appliedPaise: 0, outstandingPaise: 9000 },
  ];
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

type User = ReturnType<typeof userEvent.setup>;

async function openTab(name: "Customers" | "Suppliers"): Promise<User> {
  const user = userEvent.setup();
  await renderOpening("b1");
  await user.click(await screen.findByRole("tab", { name }));
  return user;
}

async function fillSheet(user: User, opts: { date?: string; account?: string; amount?: string }): Promise<HTMLElement> {
  const sheet = await screen.findByRole("dialog");
  if (opts.amount !== undefined) {
    const box = within(sheet).getByLabelText(/^Amount/);
    await user.clear(box);
    await user.type(box, opts.amount);
  }
  if (opts.date !== undefined) await user.type(within(sheet).getByLabelText(/^Date/), opts.date);
  if (opts.account !== undefined) await user.selectOptions(within(sheet).getByLabelText(/^(Received into|Paid from)/), opts.account);
  return sheet;
}

describe("money button on the Opening balances screen", () => {
  it("shows per row, named for the party, only on open customer balances", async () => {
    await openTab("Customers");
    expect(await screen.findByRole("button", { name: "Receive payment from Sunrise School" })).toBeTruthy();
    // cb1 is open; cb2 is reversed and cb3 is fully paid, so exactly one button.
    expect(screen.getAllByRole("button", { name: /^Receive payment/ })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Receive payment from Sunrise School" }).textContent).toBe("Receive payment");
    // The "in credit" section has no money button: 3 balance rows + 1 credit row = 4 Reverse buttons for 1 money button.
    expect(screen.getAllByRole("button", { name: /^Reverse the opening figure/ })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /^Pay / })).toBeNull();
  });

  it("shows on an open supplier balance and not on the supplier credit", async () => {
    await openTab("Suppliers");
    const btn = await screen.findByRole("button", { name: "Pay Paper Co" });
    expect(btn.textContent).toBe("Pay");
    expect(screen.getAllByRole("button", { name: /^Pay / })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Receive payment/ })).toBeNull();
  });

  it("receive: opens with what is left, then posts the exact receipt body", async () => {
    const user = await openTab("Customers");
    await user.click(await screen.findByRole("button", { name: "Receive payment from Sunrise School" }));
    const sheet = await screen.findByRole("dialog");
    expect((within(sheet).getByLabelText(/^Amount/) as HTMLInputElement).value).toBe("5,900.00");
    expect(within(sheet).getAllByRole("option").map((o) => o.textContent)).toContain("Bank");
    expect(within(sheet).queryByRole("option", { name: "Old bank" })).toBeNull();
    // The pre-filled figure with its comma is accepted as it stands.
    await fillSheet(user, { date: "06/11/2025", account: "BANK" });
    await user.click(within(sheet).getByRole("button", { name: "Record payment received" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(writes(fake)).toEqual([
      {
        method: "POST",
        path: "/opening-customer-balances/cb1/receipts",
        body: { amountPaise: 590000, moneyAccount: "BANK", receivedOn: "2025-11-06" },
      },
    ]);
  });

  it("receive: a part payment with mode and reference sends them, and no paidOn", async () => {
    const user = await openTab("Customers");
    await user.click(await screen.findByRole("button", { name: "Receive payment from Sunrise School" }));
    const sheet = await fillSheet(user, { amount: "1000.50", date: "06/11/2025", account: "CASH" });
    await user.selectOptions(within(sheet).getByLabelText("Mode"), "UPI");
    await user.type(within(sheet).getByLabelText("Reference"), " UTR 1 ");
    await user.click(within(sheet).getByRole("button", { name: "Record payment received" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const body = writes(fake)[0]?.body;
    expect(body).toEqual({ amountPaise: 100050, moneyAccount: "CASH", paymentMode: "UPI", paymentReference: "UTR 1", receivedOn: "2025-11-06" });
    expect(body).not.toHaveProperty("paidOn");
  });

  it("pay: posts to /settlements with paidOn", async () => {
    const user = await openTab("Suppliers");
    await user.click(await screen.findByRole("button", { name: "Pay Paper Co" }));
    const sheet = await fillSheet(user, { amount: "1,000", date: "06/11/2025", account: "BANK" });
    await user.click(within(sheet).getByRole("button", { name: "Record payment made" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const sent = writes(fake);
    expect(sent).toEqual([
      { method: "POST", path: "/opening-supplier-balances/sb1/settlements", body: { amountPaise: 100000, moneyAccount: "BANK", paidOn: "2025-11-06" } },
    ]);
    expect(sent[0]?.body).not.toHaveProperty("receivedOn");
  });

  it("refuses more than is left and posts nothing", async () => {
    const user = await openTab("Customers");
    await user.click(await screen.findByRole("button", { name: "Receive payment from Sunrise School" }));
    const sheet = await fillSheet(user, { amount: "5,900.01", date: "06/11/2025", account: "BANK" });
    await user.click(within(sheet).getByRole("button", { name: "Record payment received" }));
    expect((await within(sheet).findAllByText(/Only ₹5,900\.00 is outstanding/)).length).toBeGreaterThan(0);
    expect(writes(fake)).toEqual([]);
  });

  it("refuses a missing date and a missing account, and posts nothing", async () => {
    const user = await openTab("Suppliers");
    await user.click(await screen.findByRole("button", { name: "Pay Paper Co" }));
    const sheet = await screen.findByRole("dialog");
    await waitFor(() => expect((within(sheet).getByLabelText(/^Date/) as HTMLInputElement).value).toBe("05/11/25"));
    await user.clear(within(sheet).getByLabelText(/^Date/));
    await user.click(within(sheet).getByRole("button", { name: "Record payment made" }));
    expect(await within(sheet).findByText("Enter the date the money was paid.")).toBeTruthy();
    expect(within(sheet).getByText("Choose the account the money was paid from.")).toBeTruthy();
    expect(writes(fake)).toEqual([]);
  });

  it("reopening after a part payment starts fresh with the new figure", async () => {
    const user = await openTab("Customers");
    await user.click(await screen.findByRole("button", { name: "Receive payment from Sunrise School" }));
    const sheet = await fillSheet(user, { amount: "100", date: "06/11/2025" });
    await user.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await user.click(await screen.findByRole("button", { name: "Receive payment from Sunrise School" }));
    const again = await screen.findByRole("dialog");
    expect((within(again).getByLabelText(/^Amount/) as HTMLInputElement).value).toBe("5,900.00");
    expect((within(again).getByLabelText(/^Date/) as HTMLInputElement).value).toBe("05/11/25");
  });
});
