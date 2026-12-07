// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customer, installFake, newFake, renderCustomers, writes, type FakeCustomers } from "./testHarness.js";

let fake: FakeCustomers;

const ROWS = [
  customer({ id: "c2", name: "zenith public school", customerNumber: "SCH0002", phone: "98765 43210", gstin: "27ABCDE1234F1Z5" }),
  customer({ id: "c1", name: "Aarav Books", customerNumber: "RET0001", email: "aarav@example.com", classification: "Individual" }),
  customer({ id: "c3", name: "Old Library", customerNumber: "LIB0001", active: false, phone2: "011 5550 1234" }),
  customer({ id: "c4", name: "Bharat College", customerNumber: "CLG0001" }),
];

beforeEach(() => {
  localStorage.clear();
  fake = newFake(ROWS.map((r) => ({ ...r })));
  installFake(fake);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const names = (): string[] =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((r) => within(r).getAllByRole("cell")[1]?.textContent ?? "");

describe("Customer list", () => {
  it("shows the active customers from GET /customers, A to Z ignoring capitals", async () => {
    await renderCustomers("/customers");
    await screen.findByText("Aarav Books");
    expect(names()).toEqual(["Aarav Books", "Bharat College", "zenith public school"]);
    expect(screen.queryByText("Old Library")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Customer No." })).toBeTruthy();
    expect(screen.getAllByText("Active")).toHaveLength(4); // 3 chips + the filter button
  });

  it("hides inactive by default and shows them under Inactive or All", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("Aarav Books");
    await user.click(screen.getByRole("button", { name: /^Inactive/ }));
    expect(names()).toEqual(["Old Library"]);
    await user.click(screen.getByRole("button", { name: /^All/ }));
    expect(names()).toHaveLength(4);
  });

  it("narrows by part of a phone number, by second phone and by GSTIN", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("Aarav Books");
    const box = screen.getByRole("searchbox", { name: "Search customers" });
    await user.type(box, "43210");
    expect(names()).toEqual(["zenith public school"]);
    await user.clear(box);
    await user.type(box, "abcde1234f");
    expect(names()).toEqual(["zenith public school"]);
    await user.clear(box);
    await user.click(screen.getByRole("button", { name: /^All/ }));
    await user.type(box, "5550");
    expect(names()).toEqual(["Old Library"]);
  });

  it("says so when nothing matches the search, and Clear search brings the list back", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("Aarav Books");
    await user.type(screen.getByRole("searchbox"), "nobody");
    expect(screen.getByText("No customers match “nobody”.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(names()).toHaveLength(3);
  });

  it("shows the first-time empty state with an Add your first customer button", async () => {
    fake.rows = [];
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("No customers yet");
    await user.click(screen.getByRole("button", { name: "Add your first customer" }));
    await screen.findByRole("heading", { name: "New customer" });
  });

  it("shows an error with Try again, and recovers", async () => {
    fake.failList = true;
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("Couldn't load your customers");
    fake.failList = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Aarav Books");
  });

  it("opens the edit form when a row is clicked", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers");
    const cell = await screen.findByText("Bharat College");
    await user.click(cell.closest("tr")!.querySelectorAll("td")[2]!);
    await screen.findByRole("heading", { name: "Bharat College" });
  });

  it("marks a customer inactive from the row menu", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("Aarav Books");
    await user.click(screen.getByRole("button", { name: "More actions for Aarav Books" }));
    await user.click(await screen.findByRole("menuitem", { name: "Mark inactive" }));
    await waitFor(() =>
      expect(writes(fake)).toEqual([{ method: "POST", path: "/customers/c1/active", body: { active: false } }]),
    );
  });

  it("asks before deleting, then calls DELETE", async () => {
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("Aarav Books");
    await user.click(screen.getByRole("button", { name: "More actions for Aarav Books" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Delete Aarav Books?")).toBeTruthy();
    expect(within(dialog).getByText("This cannot be undone.")).toBeTruthy();
    expect(writes(fake)).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Delete customer" }));
    await waitFor(() => expect(writes(fake)).toEqual([{ method: "DELETE", path: "/customers/c1", body: undefined }]));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("shows the server's refusal when a delete is refused, and keeps the dialog open", async () => {
    fake.refuse["DELETE /customers/c1"] = { status: 409, body: { error: "Aarav Books has invoices, so it cannot be deleted." } };
    const user = userEvent.setup();
    await renderCustomers("/customers");
    await screen.findByText("Aarav Books");
    await user.click(screen.getByRole("button", { name: "More actions for Aarav Books" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete customer" }));
    await within(dialog).findByText("Aarav Books has invoices, so it cannot be deleted.");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});
