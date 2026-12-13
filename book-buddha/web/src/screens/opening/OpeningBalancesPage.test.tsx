// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFake, newFake, renderOpening, writes, type FakeOpening } from "./testHarness.js";

let fake: FakeOpening;

beforeEach(() => {
  fake = newFake();
  installFake(fake);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const BACKDATED = {
  status: 400,
  body: {
    error: "This opening balance is dated 31 October 2025, in a month that has already passed. Confirm and save it again.",
    code: "CONFIRMATION_REQUIRED",
    details: { needs: ["BACKDATED_MONTH"] },
  },
};

async function open(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  await renderOpening("b1");
  await screen.findByRole("tablist");
  return user;
}

async function setDate(user: ReturnType<typeof userEvent.setup>, text: string): Promise<void> {
  const box = screen.getByLabelText("Opening date");
  await user.clear(box);
  await user.type(box, text);
}

async function fillRow(user: ReturnType<typeof userEvent.setup>, n: number, account: string, amount: string, side?: string): Promise<void> {
  await user.selectOptions(screen.getByLabelText(`Account ${n}`), account);
  if (side !== undefined) await user.selectOptions(screen.getByLabelText(`Side for row ${n}`), side);
  await user.type(screen.getByLabelText(`Amount for row ${n}`), amount);
}

describe("business choice", () => {
  it("on All businesses with one business, uses it without asking", async () => {
    await renderOpening(null);
    expect(await screen.findByRole("tablist")).toBeTruthy();
    expect(screen.queryByLabelText("Business")).toBeNull();
  });

  it("on All businesses with several asks for a business and loads nothing", async () => {
    fake.secondBusiness = true;
    await renderOpening(null);
    expect(await screen.findByLabelText("Business")).toBeTruthy();
    expect(screen.queryByRole("tablist")).toBeNull();
    await new Promise((r) => setTimeout(r, 30));
    expect(fake.calls.filter((c) => c.path.startsWith("/opening") || c.path.startsWith("/accounts"))).toEqual([]);
  });
});

describe("Accounts tab", () => {
  it("offers only typable accounts, in plain words", async () => {
    const user = await open();
    const options = within(screen.getByLabelText("Account 1")).getAllByRole("option").map((o) => o.textContent);
    expect(options).toEqual(["Select an account…", "Cash", "Bank", "Bank loan", "Owner's capital"]);
    expect(options).not.toContain("Supplier Credits Receivable");
    await user.selectOptions(screen.getByLabelText("Account 1"), "CASH");
    expect(within(screen.getByLabelText("Side for row 1")).getAllByRole("option").map((o) => o.textContent)).toEqual(["We have", "Overdrawn"]);
    await user.selectOptions(screen.getByLabelText("Account 1"), "LOANS");
    expect(within(screen.getByLabelText("Side for row 1")).getAllByRole("option").map((o) => o.textContent)).toEqual(["We owe / capital", "In our favour"]);
  });

  it("sends the right paise for an asset and a capital row, and previews the difference exactly", async () => {
    const user = await open();
    await setDate(user, "31/10/2025");
    await fillRow(user, 1, "CASH", "10,000");
    await user.click(screen.getByRole("button", { name: "Add row" }));
    await fillRow(user, 2, "CAPITAL", "6000.50");
    const preview = screen.getByLabelText("Preview");
    expect(preview.textContent).toContain("₹3,999.50");
    expect(preview.textContent).toContain("we have more than we owe");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    await screen.findByText("Saved.");
    expect(writes(fake)).toEqual([
      {
        method: "POST",
        path: "/opening-balances",
        body: {
          businessId: "b1",
          asAt: "2025-10-31",
          lines: [
            { account: "CASH", debitPaise: 1000000, creditPaise: 0 },
            { account: "CAPITAL", debitPaise: 0, creditPaise: 600050 },
          ],
        },
      },
    ]);
  });

  it("an overdrawn bank goes the other way, and a liability row is a credit", async () => {
    const user = await open();
    await setDate(user, "31/10/2025");
    await fillRow(user, 1, "BANK", "2,500", "opposite");
    await user.click(screen.getByRole("button", { name: "Add row" }));
    await fillRow(user, 2, "LOANS", "100.05");
    expect(screen.getByLabelText("Preview").textContent).toContain("₹2,600.05");
    expect(screen.getByLabelText("Preview").textContent).toContain("we owe more than we have");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    await screen.findByText("Saved.");
    expect(writes(fake)[0]?.body?.["lines"]).toEqual([
      { account: "BANK", debitPaise: 0, creditPaise: 250000 },
      { account: "LOANS", debitPaise: 0, creditPaise: 10005 },
    ]);
  });

  it("refuses a bad amount, a missing account and a bad date, and sends nothing", async () => {
    const user = await open();
    await user.type(screen.getByLabelText("Amount for row 1"), "-5");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    expect(await screen.findByText("Pick an account.")).toBeTruthy();
    expect(screen.getByText(/Enter rupees, like 150 or 150.50/)).toBeTruthy();
    await user.selectOptions(screen.getByLabelText("Account 1"), "CASH");
    await user.clear(screen.getByLabelText("Amount for row 1"));
    await user.type(screen.getByLabelText("Amount for row 1"), "0");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    expect(await screen.findByText("Enter an amount above zero.")).toBeTruthy();
    await user.clear(screen.getByLabelText("Amount for row 1"));
    await user.type(screen.getByLabelText("Amount for row 1"), "5");
    await setDate(user, "31/13/2025");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    expect(await screen.findByText("Enter the date as DD/MM/YYYY, like 31/10/2025.")).toBeTruthy();
    expect(writes(fake)).toEqual([]);
  });

  it("a confirmation answer opens a dialog; Confirm and save resends the same body with only the flag", async () => {
    fake.refuse["POST /opening-balances"] = [BACKDATED];
    const user = await open();
    await setDate(user, "31/10/2025");
    await fillRow(user, 1, "CASH", "10,000");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/in a month that has already passed/)).toBeTruthy();
    expect(writes(fake)).toHaveLength(1);
    await user.click(within(dialog).getByRole("button", { name: "Confirm and save" }));
    await screen.findByText("Saved.");
    const sent = writes(fake);
    expect(sent).toHaveLength(2);
    const { confirmBackdatedMonth, ...rest } = sent[1]!.body!;
    expect(confirmBackdatedMonth).toBe(true);
    expect(rest).toEqual(sent[0]!.body);
    expect(sent[0]!.body).not.toHaveProperty("confirmBackdatedMonth");
  });

  it("Cancel in the confirmation dialog sends nothing more and keeps what was typed", async () => {
    fake.refuse["POST /opening-balances"] = [BACKDATED];
    const user = await open();
    await setDate(user, "31/10/2025");
    await fillRow(user, 1, "CASH", "10,000");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(writes(fake)).toHaveLength(1);
    expect((screen.getByLabelText("Amount for row 1") as HTMLInputElement).value).toBe("10,000.00");
  });

  it("any other refusal shows the server message inline and keeps what was typed", async () => {
    fake.refuse["POST /opening-balances"] = [{ status: 400, body: { error: "Your opening date is 31 March 2025.", code: "BAD_REQUEST" } }];
    const user = await open();
    await setDate(user, "31/10/2025");
    await fillRow(user, 1, "CASH", "10,000");
    await user.click(screen.getByRole("button", { name: "Save balances" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Your opening date is 31 March 2025.");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(writes(fake)).toHaveLength(1);
    expect((screen.getByLabelText("Amount for row 1") as HTMLInputElement).value).toBe("10,000.00");
  });

  it("lists saved sets in plain words and Reverse sends today's date after a plain explanation", async () => {
    fake.lists["/opening-balances"] = [
      {
        id: "set1",
        businessId: "b1",
        asAt: "2025-10-31",
        reversedAt: null,
        lines: [
          { account: "CASH", debitPaise: 1000000, creditPaise: 0 },
          { account: "BANK", debitPaise: 0, creditPaise: 25000 },
        ],
        balancingLine: { account: "OPENING_BALANCE_EQUITY", debitPaise: 0, creditPaise: 975000 },
      },
    ];
    const user = await open();
    const table = screen.getByRole("table");
    expect(within(table).getByText("Cash: ₹10,000.00 (We have)")).toBeTruthy();
    expect(within(table).getByText("Bank: ₹250.00 (Overdrawn)")).toBeTruthy();
    expect(within(table).getByText("Parked in Opening Balance Equity: ₹9,750.00")).toBeTruthy();
    expect(within(table).getByText("Live")).toBeTruthy();
    expect((screen.getByLabelText("Opening date") as HTMLInputElement).value).toBe("31/10/2025");
    await user.click(screen.getByRole("button", { name: "Reverse these opening balances" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/original stays on record/)).toBeTruthy();
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Reverse" })).toHaveProperty("disabled", false));
    await user.click(within(dialog).getByRole("button", { name: "Reverse" }));
    await screen.findByText("Reversed.");
    expect(writes(fake)).toEqual([{ method: "POST", path: "/opening-balances/set1/reverse", body: { reversedOn: "2025-11-05" } }]);
  });

  it("shows an empty line, and a Try again button when the lists fail", async () => {
    await open();
    expect(screen.getByText("No opening balances yet.")).toBeTruthy();
    cleanup();
    fake.failLists = true;
    await renderOpening("b1");
    expect(await screen.findByText("Couldn't load the opening balances")).toBeTruthy();
    fake.failLists = false;
    await userEvent.setup().click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByRole("tablist");
  });
});

describe("Customers and Suppliers tabs", () => {
  async function onTab(name: string): Promise<ReturnType<typeof userEvent.setup>> {
    const user = await open();
    await setDate(user, "31/10/2025");
    await user.click(screen.getByRole("tab", { name }));
    return user;
  }

  it("a customer who owed 5,000 posts to /opening-customer-balances", async () => {
    const user = await onTab("Customers");
    const section = screen.getByRole("region", { name: "Customers who owed you" });
    await user.selectOptions(within(section).getByLabelText("Customer"), "c1");
    await user.type(within(section).getByLabelText("Amount a customer owed you"), "5,000");
    await user.click(within(section).getByRole("button", { name: "Add customer who owed you" }));
    await screen.findByText("Saved.");
    expect(writes(fake)).toEqual([
      { method: "POST", path: "/opening-customer-balances", body: { businessId: "b1", customerId: "c1", asAt: "2025-10-31", amountPaise: 500000 } },
    ]);
  });

  it("only active customers are offered", async () => {
    const user = await onTab("Customers");
    const section = screen.getByRole("region", { name: "Customers who owed you" });
    const names = within(within(section).getByLabelText("Customer")).getAllByRole("option").map((o) => o.textContent);
    expect(names).toEqual(["Select a customer…", "Sunrise School"]);
    await user.click(within(section).getByRole("button", { name: "Add customer who owed you" }));
    expect(within(section).getByText("Pick a customer.")).toBeTruthy();
    expect(writes(fake)).toEqual([]);
  });

  it("a customer in credit posts to /opening-customer-credits", async () => {
    const user = await onTab("Customers");
    const section = screen.getByRole("region", { name: "Customers you owed (in credit)" });
    await user.selectOptions(within(section).getByLabelText("Customer"), "c1");
    await user.type(within(section).getByLabelText("Amount you owed a customer"), "750.50");
    await user.click(within(section).getByRole("button", { name: "Add customer in credit" }));
    await screen.findByText("Saved.");
    expect(writes(fake)).toEqual([
      { method: "POST", path: "/opening-customer-credits", body: { businessId: "b1", customerId: "c1", asAt: "2025-10-31", amountPaise: 75050 } },
    ]);
  });

  it("a supplier we owed posts to /opening-supplier-balances", async () => {
    const user = await onTab("Suppliers");
    const section = screen.getByRole("region", { name: "Suppliers you owed" });
    await user.selectOptions(within(section).getByLabelText("Supplier"), "s1");
    await user.type(within(section).getByLabelText("Amount you owed a supplier"), "1200");
    await user.click(within(section).getByRole("button", { name: "Add supplier you owed" }));
    await screen.findByText("Saved.");
    expect(writes(fake)).toEqual([
      { method: "POST", path: "/opening-supplier-balances", body: { businessId: "b1", supplierId: "s1", asAt: "2025-10-31", amountPaise: 120000 } },
    ]);
  });

  it("a supplier in credit posts to /opening-supplier-credits", async () => {
    const user = await onTab("Suppliers");
    const section = screen.getByRole("region", { name: "Suppliers who owed you (in credit)" });
    await user.selectOptions(within(section).getByLabelText("Supplier"), "s1");
    await user.type(within(section).getByLabelText("Amount a supplier owed you"), "99");
    await user.click(within(section).getByRole("button", { name: "Add supplier in credit" }));
    await screen.findByText("Saved.");
    expect(writes(fake)).toEqual([
      { method: "POST", path: "/opening-supplier-credits", body: { businessId: "b1", supplierId: "s1", asAt: "2025-10-31", amountPaise: 9900 } },
    ]);
  });

  it("an overlap confirmation on a customer balance resends with confirmOpeningOverlap only", async () => {
    fake.refuse["POST /opening-customer-balances"] = [
      { status: 400, body: { error: "3 posted documents would be counted twice. Confirm to save anyway.", code: "CONFIRMATION_REQUIRED", details: { needs: ["OPENING_OVERLAP"], count: 3 } } },
    ];
    const user = await onTab("Customers");
    const section = screen.getByRole("region", { name: "Customers who owed you" });
    await user.selectOptions(within(section).getByLabelText("Customer"), "c1");
    await user.type(within(section).getByLabelText("Amount a customer owed you"), "5000");
    await user.click(within(section).getByRole("button", { name: "Add customer who owed you" }));
    await user.click(await screen.findByRole("button", { name: "Confirm and save" }));
    await screen.findByText("Saved.");
    const sent = writes(fake);
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body).toEqual({ ...sent[0]!.body, confirmOpeningOverlap: true });
  });

  it("shows the server's Left figure and names the customer, and Reverse sends reversedOn", async () => {
    fake.lists["/opening-customer-credits"] = [
      { id: "cc1", businessId: "b1", customerId: "c1", asAt: "2025-10-31", amountPaise: 100000, reversedAt: null, refundedPaise: 10000, appliedPaise: 20000, outstandingPaise: 70000 },
    ];
    fake.lists["/opening-customer-balances"] = [
      { id: "cb1", businessId: "b1", customerId: "c1", asAt: "2025-10-31", amountPaise: 500000, reversedAt: null, receivedPaise: 120000 },
    ];
    const user = await open();
    await user.click(screen.getByRole("tab", { name: "Customers" }));
    const credits = screen.getByRole("table", { name: "Customers you owed (in credit)" });
    const row = within(credits).getByText("Sunrise School").closest("tr")!;
    expect(within(row).getByText("1,000.00")).toBeTruthy();
    expect(within(row).getByText("300.00")).toBeTruthy();
    expect(within(row).getByText("700.00")).toBeTruthy();
    const owed = within(screen.getByRole("table", { name: "Customers who owed you" })).getByText("Sunrise School").closest("tr")!;
    expect(within(owed).getByText("3,800.00")).toBeTruthy();
    await user.click(within(row).getByRole("button", { name: /^Reverse/ }));
    const dialog = await screen.findByRole("dialog");
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Reverse" })).toHaveProperty("disabled", false));
    await user.click(within(dialog).getByRole("button", { name: "Reverse" }));
    await screen.findByText("Reversed.");
    expect(writes(fake)).toEqual([{ method: "POST", path: "/opening-customer-credits/cc1/reverse", body: { reversedOn: "2025-11-05" } }]);
  });
});

describe("no customers or suppliers yet", () => {
  it("shows a link to add the first one instead of an add row", async () => {
    fake.noParties = true;
    const user = await open();
    await user.click(screen.getByRole("tab", { name: "Customers" }));
    for (const title of ["Customers who owed you", "Customers you owed (in credit)"]) {
      const section = screen.getByRole("region", { name: title });
      expect(within(section).getByText(/No customers yet\./)).toBeTruthy();
      expect(within(section).getByRole("link", { name: "Add a customer" }).getAttribute("href")).toBe("/customers/new");
      expect(within(section).queryByRole("button", { name: /^Add / })).toBeNull();
    }
    await user.click(screen.getByRole("tab", { name: "Suppliers" }));
    const section = screen.getByRole("region", { name: "Suppliers you owed" });
    expect(within(section).getByText(/No suppliers yet\./)).toBeTruthy();
    expect(within(section).getByRole("link", { name: "Add a supplier" }).getAttribute("href")).toBe("/suppliers/new");
    expect(within(section).queryByRole("combobox")).toBeNull();
  });
});

describe("plain words", () => {
  it("never shows debit, and never a lone Credit label, on any tab", async () => {
    fake.lists["/opening-balances"] = [
      { id: "set1", businessId: "b1", asAt: "2025-10-31", reversedAt: null, lines: [{ account: "CASH", debitPaise: 100, creditPaise: 0 }], balancingLine: null },
    ];
    const user = await open();
    for (const name of ["Accounts", "Customers", "Suppliers"]) {
      await user.click(screen.getByRole("tab", { name }));
      const text = document.body.textContent ?? "";
      expect(text).not.toMatch(/\bdebit\b/i);
      for (const el of screen.queryAllByText(/^credit$/i)) throw new Error(`Lone Credit label: ${el.outerHTML}`);
      expect(screen.queryByRole("columnheader", { name: /^credit$/i })).toBeNull();
    }
  });
});
