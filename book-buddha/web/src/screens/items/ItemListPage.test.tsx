// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { installFake, item, newFake, renderItems, writes, type FakeItems } from "./testHarness.js";

let fake: FakeItems;

const ROWS = [
  item({ id: "i1", name: "Atlas of India", trackStock: true, sellingPricePaise: 45000, mrpPaise: 50000, barcode: "9780306406157" }),
  item({ id: "i2", name: "Binder clip", sellingPricePaise: 1050 }),
  item({ id: "i3", name: "Zen Notebook", trackStock: true, reorderThreshold: 5 }),
  item({ id: "i4", name: "Old Calendar", active: false }),
];

beforeEach(() => {
  localStorage.clear();
  fake = newFake(ROWS.map((r) => ({ ...r })));
  fake.stock = [
    { itemId: "i1", itemName: "Atlas of India", unit: "each", quantity: 10, valuePaise: 300000 },
    { itemId: "i3", itemName: "Zen Notebook", unit: "each", quantity: 3, valuePaise: 9000 },
  ];
  fake.low = [{ itemId: "i3", itemName: "Zen Notebook", unit: "each", quantity: 3, reorderThreshold: 5 }];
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

const rowOf = (name: string): HTMLElement => screen.getByText(name).closest("tr")!;

describe("Item list", () => {
  it("shows the first-time empty state with an Add your first item button", async () => {
    fake.rows = [];
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("No items yet");
    await user.click(screen.getByRole("button", { name: "Add your first item" }));
    await screen.findByRole("heading", { name: "New item" });
  });

  it("shows qty and value for a tracked item and blanks for an untracked one", async () => {
    await renderItems("/items");
    await screen.findByText("Atlas of India");
    await waitFor(() => expect(within(rowOf("Atlas of India")).getByText("10")).toBeTruthy());
    const tracked = within(rowOf("Atlas of India")).getAllByRole("cell").map((c) => c.textContent);
    expect(tracked.slice(0, 6)).toEqual(["Atlas of India", "each", "450.00", "500.00", "10", "3,000.00"]);
    const untracked = within(rowOf("Binder clip")).getAllByRole("cell").map((c) => c.textContent);
    expect(untracked.slice(0, 6)).toEqual(["Binder clip", "each", "10.50", "—", "", ""]);
  });

  it("puts the low-stock chip only on items the server lists as low", async () => {
    await renderItems("/items");
    await screen.findByText("Zen Notebook");
    await waitFor(() => expect(within(rowOf("Zen Notebook")).getByText("Low stock")).toBeTruthy());
    expect(within(rowOf("Atlas of India")).queryByText("Low stock")).toBeNull();
  });

  it("has no totals row and no Delete", async () => {
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Atlas of India");
    expect(screen.queryByText(/total/i)).toBeNull();
    await user.click(screen.getByRole("button", { name: "More actions for Atlas of India" }));
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
  });

  it("hides inactive by default and shows them under Inactive or All", async () => {
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Atlas of India");
    expect(names()).toEqual(["Atlas of India", "Binder clip", "Zen Notebook"]);
    await user.click(screen.getByRole("button", { name: /^Inactive/ }));
    expect(names()).toEqual(["Old Calendar"]);
    const statusGroup = screen.getByRole("group", { name: "Filter by status" });
    await user.click(within(statusGroup).getByRole("button", { name: /^All/ }));
    expect(names()).toHaveLength(4);
  });

  it("narrows the search by part of a name and by barcode", async () => {
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Atlas of India");
    const box = screen.getByRole("searchbox", { name: "Search items" });
    await user.type(box, "NOTE");
    expect(names()).toEqual(["Zen Notebook"]);
    await user.clear(box);
    await user.type(box, "0306406");
    expect(names()).toEqual(["Atlas of India"]);
    await user.clear(box);
    await user.type(box, "nobody");
    expect(screen.getByText("No items match “nobody”.")).toBeTruthy();
  });

  it("filters Tracked and Not tracked", async () => {
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Atlas of India");
    await user.click(screen.getByRole("button", { name: "Tracked" }));
    expect(names()).toEqual(["Atlas of India", "Zen Notebook"]);
    await user.click(screen.getByRole("button", { name: "Not tracked" }));
    expect(names()).toEqual(["Binder clip"]);
  });

  it("Low stock only keeps just the low items", async () => {
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Atlas of India");
    await waitFor(() => expect(within(rowOf("Zen Notebook")).getByText("Low stock")).toBeTruthy());
    await user.click(screen.getByRole("checkbox", { name: "Low stock only" }));
    expect(names()).toEqual(["Zen Notebook"]);
  });

  it("shows an error with Try again, and recovers", async () => {
    fake.failList = true;
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Couldn't load your items");
    fake.failList = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Atlas of India");
  });

  it("makes an item inactive from the row menu", async () => {
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Binder clip");
    await user.click(screen.getByRole("button", { name: "More actions for Binder clip" }));
    await user.click(await screen.findByRole("menuitem", { name: "Make inactive" }));
    await waitFor(() => expect(writes(fake)).toEqual([{ method: "POST", path: "/items/i2/active", body: { active: false } }]));
  });

  it("shows the server's refusal text when making an item inactive fails", async () => {
    fake.refuse["POST /items/i1/active"] = { status: 400, body: { error: "Stock is still on hand." } };
    const user = userEvent.setup();
    await renderItems("/items");
    await screen.findByText("Atlas of India");
    await user.click(screen.getByRole("button", { name: "More actions for Atlas of India" }));
    await user.click(await screen.findByRole("menuitem", { name: "Make inactive" }));
    await screen.findByText(/Stock is still on hand\./);
  });
});
