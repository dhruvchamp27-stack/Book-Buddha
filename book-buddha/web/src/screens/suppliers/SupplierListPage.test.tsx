// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFake, newFake, renderSuppliers, supplier, writes, type FakeSuppliers } from "./testHarness.js";

let fake: FakeSuppliers;

const ROWS = [
  supplier({ id: "s2", name: "zenith printers", phone: "98765 43210", gstin: "27ABCDE1234F1Z5" }),
  supplier({ id: "s1", name: "Aarav Paper", email: "aarav@example.com", classification: "Company" }),
  supplier({ id: "s3", name: "Old Binders", active: false, phone2: "011 5550 1234" }),
  supplier({ id: "s4", name: "Bharat Publishers" }),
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
    .map((r) => within(r).getAllByRole("cell")[0]?.textContent ?? "");

describe("Supplier list", () => {
  it("shows the active suppliers from GET /suppliers, A to Z ignoring capitals, with no Owed column", async () => {
    await renderSuppliers("/suppliers");
    await screen.findByText("Aarav Paper");
    expect(names()).toEqual(["Aarav Paper", "Bharat Publishers", "zenith printers"]);
    expect(screen.queryByText("Old Binders")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "GSTIN" })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: /owed/i })).toBeNull();
  });

  it("hides inactive by default and shows them under Inactive or All", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    await screen.findByText("Aarav Paper");
    await user.click(screen.getByRole("button", { name: /^Inactive/ }));
    expect(names()).toEqual(["Old Binders"]);
    await user.click(screen.getByRole("button", { name: /^All/ }));
    expect(names()).toHaveLength(4);
  });

  it("narrows by part of a phone number, by GSTIN and by second phone", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    await screen.findByText("Aarav Paper");
    const box = screen.getByRole("searchbox", { name: "Search suppliers" });
    await user.type(box, "43210");
    expect(names()).toEqual(["zenith printers"]);
    await user.clear(box);
    await user.type(box, "abcde1234f");
    expect(names()).toEqual(["zenith printers"]);
    await user.clear(box);
    await user.click(screen.getByRole("button", { name: /^All/ }));
    await user.type(box, "5550");
    expect(names()).toEqual(["Old Binders"]);
  });

  it("says so when nothing matches the search, and Clear search brings the list back", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    await screen.findByText("Aarav Paper");
    await user.type(screen.getByRole("searchbox"), "nobody");
    expect(screen.getByText("No suppliers match “nobody”.")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(names()).toHaveLength(3);
  });

  it("offers Show all suppliers when the Active filter is empty", async () => {
    fake.rows = ROWS.map((r) => ({ ...r, active: false }));
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    await screen.findByText("No active suppliers.");
    await user.click(screen.getByRole("button", { name: "Show all suppliers" }));
    expect(names()).toHaveLength(4);
  });

  it("shows the first-time empty state with an Add your first supplier button", async () => {
    fake.rows = [];
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    await screen.findByText("No suppliers yet");
    await user.click(screen.getByRole("button", { name: "Add your first supplier" }));
    await screen.findByRole("heading", { name: "New supplier" });
  });

  it("shows an error with Try again, and recovers", async () => {
    fake.failList = true;
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    await screen.findByText("Couldn't load your suppliers");
    fake.failList = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Aarav Paper");
  });

  it("opens the edit form when a row is clicked", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    const cell = await screen.findByText("Bharat Publishers");
    await user.click(cell.closest("tr")!.querySelectorAll("td")[1]!);
    await screen.findByRole("heading", { name: "Bharat Publishers" });
  });

  it("marks a supplier inactive from the row menu, and has no Delete", async () => {
    const user = userEvent.setup();
    await renderSuppliers("/suppliers");
    await screen.findByText("Aarav Paper");
    await user.click(screen.getByRole("button", { name: "More actions for Aarav Paper" }));
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
    await user.click(await screen.findByRole("menuitem", { name: "Mark inactive" }));
    await waitFor(() =>
      expect(writes(fake)).toEqual([{ method: "POST", path: "/suppliers/s1/active", body: { active: false } }]),
    );
  });
});
