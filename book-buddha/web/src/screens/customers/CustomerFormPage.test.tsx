// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, installFake, newFake, renderCustomers, writes, type FakeCustomers } from "./testHarness.js";

let fake: FakeCustomers;

beforeEach(() => {
  localStorage.clear();
  fake = newFake([
    customer({
      id: "c1",
      name: "Aarav Books",
      customerNumber: "RET0001",
      classification: "Individual",
      phone: "98765 43210",
      email: "aarav@example.com",
      gstin: "27ABCDE1234F1Z5",
    }),
    customer({ id: "c9", name: "Old Library", customerNumber: "LIB0001", active: false }),
  ]);
  installFake(fake);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function fillNew(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.type(screen.getByLabelText(/^Name/), "Dhruv Stationers");
  await user.selectOptions(screen.getByLabelText(/^Classification/), "Business");
  await user.selectOptions(screen.getByLabelText(/^Numbering category/), "RET");
}

describe("New customer form", () => {
  it("blank Save shows the Name, Classification and Numbering errors and sends nothing", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter the customer's name.")).toBeTruthy();
    expect(screen.getByText("Choose a classification.")).toBeTruthy();
    expect(screen.getByText("Choose a numbering category.")).toBeTruthy();
    expect(fake.calls.filter((c) => c.method !== "GET" || c.path.startsWith("/customers/duplicates"))).toHaveLength(0);
  });

  it("blank Save puts focus on the Name box so the first error is in view", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Enter the customer's name.");
    expect(document.activeElement).toBe(screen.getByLabelText(/^Name/));
  });

  it("shows words with the numbering codes and still sends the bare code", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    const select = screen.getByLabelText(/^Numbering category/) as HTMLSelectElement;
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual([
      "Select…", "School (SCH)", "Library (LIB)", "College (CLG)", "Retail (RET)", "General (GEN)",
    ]);
    await user.selectOptions(select, "Library (LIB)");
    expect(select.value).toBe("LIB");
  });

  it("checks the email before sending", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    await user.type(screen.getByLabelText(/^Email/), "not-an-email");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Enter a valid email address/)).toBeTruthy();
    expect(fake.calls.filter((c) => c.method !== "GET" || c.path.startsWith("/customers/duplicates"))).toHaveLength(0);
  });

  it("checks for duplicates with only the filled fields, then creates and goes back to the list", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    await user.type(screen.getByLabelText(/^Phone/), "99999");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Customers" });
    const dup = fake.calls.find((c) => c.path.startsWith("/customers/duplicates"));
    expect(dup?.path).toBe("/customers/duplicates?companyId=co1&name=Dhruv+Stationers&phone=99999");
    expect(writes(fake)).toEqual([
      {
        method: "POST",
        path: "/customers",
        body: { companyId: "co1", name: "Dhruv Stationers", classification: "Business", phone: "99999", numberingCategory: "RET" },
      },
    ]);
  });

  it("shows the duplicates banner and only creates after Save anyway", async () => {
    fake.duplicates = [customer({ id: "c1", name: "Aarav Books", customerNumber: "RET0001" })];
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("region", { name: "Possible duplicates" });
    expect(within(banner).getByText("RET0001 · Aarav Books")).toBeTruthy();
    expect(writes(fake)).toHaveLength(0);
    await user.click(within(banner).getByRole("button", { name: "Save anyway" }));
    await screen.findByRole("heading", { name: "Customers" });
    expect(writes(fake)).toHaveLength(1);
    expect(fake.calls.filter((c) => c.path.startsWith("/customers/duplicates"))).toHaveLength(1);
  });

  it("Change details on the banner keeps the form and creates nothing", async () => {
    fake.duplicates = [customer({ id: "c1", name: "Aarav Books", customerNumber: "RET0001" })];
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("region", { name: "Possible duplicates" });
    await user.click(within(banner).getByRole("button", { name: "Change details" }));
    expect(screen.queryByRole("region", { name: "Possible duplicates" })).toBeNull();
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("Dhruv Stationers");
    expect(writes(fake)).toHaveLength(0);
  });

  it("a double click on Save creates one customer", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    await user.dblClick(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Customers" });
    expect(writes(fake).filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("shows the server's refusal and keeps what was typed", async () => {
    fake.refuse["POST /customers"] = { status: 400, body: { error: "That name is not allowed." } };
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("That name is not allowed.");
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("Dhruv Stationers");
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("disabled", false);
  });

  it("opens as a panel over the customer list", async () => {
    await renderCustomers("/customers/new");
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("heading", { name: "New customer" })).toBeTruthy();
    expect(within(dialog).getByRole("button", { name: "Close" })).toBeTruthy();
    // The list is still mounted behind the panel.
    expect(document.querySelector('[aria-label="Customer list"]')).not.toBeNull();
  });

  it("Esc with nothing typed closes the panel at once", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await screen.findByRole("dialog");
    await user.keyboard("{Escape}");
    await screen.findByRole("heading", { name: "Customers" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Esc after typing asks Discard changes?; Keep editing keeps the form, Discard closes it", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await user.type(screen.getByLabelText(/^Name/), "Half typed");
    await user.keyboard("{Escape}");
    expect(await screen.findByText("Discard changes?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(screen.queryByText("Discard changes?")).toBeNull();
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("Half typed");
    await user.click(screen.getByRole("button", { name: "Close" }));
    await user.click(await screen.findByRole("button", { name: "Discard" }));
    await screen.findByRole("heading", { name: "Customers" });
    expect(writes(fake)).toHaveLength(0);
  });

  it("Ship to same as Bill to is ticked and sends the bill-to text as ship-to", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    expect((screen.getByLabelText("Ship to same as Bill to") as HTMLInputElement).checked).toBe(true);
    expect(screen.queryByLabelText("Ship to")).toBeNull();
    await user.type(screen.getByLabelText("Bill to"), "12 Park Road");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Customers" });
    expect(writes(fake)[0]?.body).toMatchObject({ billingAddress: "12 Park Road", shippingAddress: "12 Park Road" });
  });

  it("unticking Ship to same as Bill to shows Ship to filled from Bill to", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await user.type(screen.getByLabelText("Bill to"), "12 Park Road");
    await user.click(screen.getByLabelText("Ship to same as Bill to"));
    expect((screen.getByLabelText("Ship to") as HTMLTextAreaElement).value).toBe("12 Park Road");
  });

  it("shows the state from the first two GSTIN digits, in capitals, without blocking Save", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await user.type(screen.getByLabelText(/^GSTIN/), "24abc");
    expect((screen.getByLabelText(/^GSTIN/) as HTMLInputElement).value).toBe("24ABC");
    expect(screen.getByText("24 · Gujarat")).toBeTruthy();
    await user.clear(screen.getByLabelText(/^GSTIN/));
    await user.type(screen.getByLabelText(/^GSTIN/), "25");
    expect(screen.queryByText(/^25 ·/)).toBeNull();
  });

  it("+ Add second phone reveals the field", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    expect(screen.queryByLabelText("Second phone")).toBeNull();
    await user.click(screen.getByRole("button", { name: "+ Add second phone" }));
    expect(screen.getByLabelText("Second phone")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "+ Add second phone" })).toBeNull();
  });

  it("shows the duplicate warning in the footer, with the Save button", async () => {
    fake.duplicates = [customer({ id: "c1", name: "Aarav Books", customerNumber: "RET0001" })];
    const user = userEvent.setup();
    await renderCustomers("/customers/new");
    await fillNew(user);
    await user.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("region", { name: "Possible duplicates" });
    expect(banner.closest('[data-slot="sheet-footer"]')).not.toBeNull();
  });
});

describe("Edit customer form", () => {
  it("fills the form from the list, shows the number read-only and no numbering category", async () => {
    await renderCustomers("/customers/c1/edit");
    await screen.findByRole("heading", { name: "Aarav Books" });
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("Aarav Books");
    expect((screen.getByLabelText("Customer No.") as HTMLInputElement).readOnly).toBe(true);
    expect((screen.getByLabelText("Customer No.") as HTMLInputElement).value).toBe("RET0001");
    expect(screen.queryByLabelText(/^Numbering category/)).toBeNull();
  });

  it("sends only the changed fields, and null for a cleared one", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/c1/edit");
    await screen.findByRole("heading", { name: "Aarav Books" });
    await user.clear(screen.getByLabelText(/^Phone/));
    await user.click(screen.getByRole("button", { name: "+ Add second phone" }));
    await user.type(screen.getByLabelText("Second phone"), "011 2222");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Customers" });
    expect(writes(fake)).toEqual([
      { method: "PATCH", path: "/customers/c1", body: { phone: null, phone2: "011 2222" } },
    ]);
    expect(fake.calls.some((c) => c.path.startsWith("/customers/duplicates"))).toBe(false);
  });

  it("an edit with an old Ship to that differs starts unticked", async () => {
    fake.rows.push(customer({ id: "c5", name: "Split Ship", billingAddress: "A", shippingAddress: "B" }));
    await renderCustomers("/customers/c5/edit");
    await screen.findByRole("heading", { name: "Split Ship" });
    expect((screen.getByLabelText("Ship to same as Bill to") as HTMLInputElement).checked).toBe(false);
    expect((screen.getByLabelText("Ship to") as HTMLTextAreaElement).value).toBe("B");
  });

  it("says Customer not found for an unknown id", async () => {
    await renderCustomers("/customers/zzz/edit");
    await screen.findByRole("heading", { name: "Customer not found" });
  });

  it("shows an inactive note with Mark active", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers/c9/edit");
    await screen.findByText("This customer is inactive.");
    await user.click(screen.getByRole("button", { name: "Mark active" }));
    await waitFor(() =>
      expect(writes(fake)).toEqual([{ method: "POST", path: "/customers/c9/active", body: { active: true } }]),
    );
  });
});
