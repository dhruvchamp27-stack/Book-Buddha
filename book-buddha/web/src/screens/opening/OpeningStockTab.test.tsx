// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ItemRow } from "../items/api.js";
import type { StockMovement } from "./api.js";
import { installFake, newFake, renderOpening, writes, type FakeOpening } from "./testHarness.js";

let fake: FakeOpening;

const item = (id: string, name: string, over: Partial<ItemRow> = {}): ItemRow => ({
  id,
  companyId: "co1",
  name,
  unit: "pcs",
  trackStock: true,
  description: null,
  sellingPricePaise: null,
  costPricePaise: null,
  mrpPaise: null,
  reorderThreshold: null,
  defaultTaxRateBasisPoints: null,
  barcode: null,
  active: true,
  ...over,
});

const ITEMS: ItemRow[] = [
  item("i1", "Novel A"),
  item("i2", "Notebook"),
  item("i3", "Novel B"),
  item("i4", "Service visit", { trackStock: false }),
  item("i5", "Old stock", { active: false }),
];

beforeEach(() => {
  fake = newFake();
  fake.lists["/items"] = ITEMS;
  installFake(fake);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const BACKDATED = {
  status: 400,
  body: {
    error: "This movement is dated 31 October 2025, in a month that has already passed. Confirm and save it again.",
    code: "CONFIRMATION_REQUIRED",
    details: { needs: ["BACKDATED_MONTH"] },
  },
};

type User = ReturnType<typeof userEvent.setup>;

async function open(): Promise<User> {
  const user = userEvent.setup();
  await renderOpening("b1");
  await screen.findByRole("tablist");
  const box = screen.getByLabelText("Opening date");
  await user.clear(box);
  await user.type(box, "31/10/2025");
  await user.click(screen.getByRole("tab", { name: "Opening stock" }));
  await screen.findByRole("heading", { name: "Books and items on hand" });
  return user;
}

async function fill(user: User, n: number, name: string, qty: string, cost: string): Promise<void> {
  await waitFor(() => expect(within(screen.getByLabelText(`Item ${n}`)).getAllByRole("option").length).toBeGreaterThan(1));
  await user.selectOptions(screen.getByLabelText(`Item ${n}`), name);
  if (qty !== "") await user.type(screen.getByLabelText(`Quantity for row ${n}`), qty);
  if (cost !== "") await user.type(screen.getByLabelText(`Unit cost for row ${n}`), cost);
}

const save = (user: User): Promise<void> => user.click(screen.getByRole("button", { name: "Save opening stock" }));
const posts = (): ReturnType<typeof writes> => writes(fake).filter((c) => c.path === "/inventory/movements");

describe("Opening stock tab: typing", () => {
  it("sends one OPENING movement per row, in order, and previews each value", async () => {
    const user = await open();
    await fill(user, 1, "Novel A", "300", "100");
    await user.click(screen.getByRole("button", { name: "Add row" }));
    await fill(user, 2, "Notebook", "100", "20");
    expect(screen.getByLabelText("Value for row 1").textContent).toBe("₹30,000.00");
    expect(screen.getByLabelText("Value for row 2").textContent).toBe("₹2,000.00");
    expect(screen.getByText(/adds the stock to Inventory and the same amount to Opening Balance Equity/)).toBeTruthy();
    await save(user);
    await screen.findByText("Saved.");
    const sent = posts();
    expect(sent.map((c) => c.body)).toEqual([
      { itemId: "i1", quantity: 300, unitCostPaise: 10000, movementType: "OPENING", businessId: "b1", occurredOn: "2025-10-31" },
      { itemId: "i2", quantity: 100, unitCostPaise: 2000, movementType: "OPENING", businessId: "b1", occurredOn: "2025-10-31" },
    ]);
    expect(document.body.textContent?.toLowerCase()).not.toContain("debit");
  });

  it("turns a cost of 10.5 into 1050 paise", async () => {
    const user = await open();
    await fill(user, 1, "Novel A", "2", "10.5");
    await save(user);
    await screen.findByText("Saved.");
    expect(posts()[0]?.body?.["unitCostPaise"]).toBe(1050);
  });

  it.each([["1.5"], ["0"], ["-1"], [""]])("refuses quantity %j and sends nothing", async (qty) => {
    const user = await open();
    await fill(user, 1, "Novel A", qty, "10");
    await save(user);
    expect(await screen.findByText("Enter a whole number above zero, like 300.")).toBeTruthy();
    expect(posts()).toEqual([]);
  });

  it.each([["-5"], [""]])("refuses unit cost %j and sends nothing", async (cost) => {
    const user = await open();
    await fill(user, 1, "Novel A", "5", cost);
    await save(user);
    expect(await screen.findByText(/Enter a cost in rupees/)).toBeTruthy();
    expect(posts()).toEqual([]);
  });

  it("accepts a cost of zero", async () => {
    const user = await open();
    await fill(user, 1, "Novel A", "5", "0");
    await save(user);
    await screen.findByText("Saved.");
    expect(posts()[0]?.body?.["unitCostPaise"]).toBe(0);
  });

  it("blocks the same item twice", async () => {
    const user = await open();
    await fill(user, 1, "Novel A", "5", "10");
    await user.click(screen.getByRole("button", { name: "Add row" }));
    await fill(user, 2, "Novel A", "6", "10");
    await save(user);
    expect(await screen.findByText(/already in another row/)).toBeTruthy();
    expect(posts()).toEqual([]);
  });

  it("offers only active tracked items", async () => {
    await open();
    await waitFor(() => expect(within(screen.getByLabelText("Item 1")).getAllByRole("option").length).toBeGreaterThan(1));
    const names = within(screen.getByLabelText("Item 1")).getAllByRole("option").map((o) => o.textContent);
    expect(names).toEqual(["Select an item…", "Novel A", "Notebook", "Novel B"]);
  });

  it("links to Add an item when nothing is tracked", async () => {
    fake.lists["/items"] = [item("i4", "Service visit", { trackStock: false })];
    await open();
    const link = await screen.findByRole("link", { name: "Add an item" });
    expect(link.getAttribute("href")).toBe("/items/new");
    expect(screen.getByText(/No stock-tracked items yet/)).toBeTruthy();
  });
});

describe("Opening stock tab: confirmation and partial failure", () => {
  it("asks once, then resends row one and sends row two with the same flag", async () => {
    fake.refuse["POST /inventory/movements"] = [BACKDATED];
    const user = await open();
    await fill(user, 1, "Novel A", "300", "100");
    await user.click(screen.getByRole("button", { name: "Add row" }));
    await fill(user, 2, "Notebook", "100", "20");
    await save(user);
    expect(await screen.findByText(/one confirmation covers all the rows/i)).toBeTruthy();
    expect(posts()).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Confirm and save" }));
    await screen.findByText("Saved.");
    const sent = posts();
    expect(sent).toHaveLength(3);
    expect(sent[1]?.body).toMatchObject({ itemId: "i1", confirmBackdatedMonth: true });
    expect(sent[2]?.body).toMatchObject({ itemId: "i2", confirmBackdatedMonth: true });
  });

  it("cancel sends nothing more and keeps the rows", async () => {
    fake.refuse["POST /inventory/movements"] = [BACKDATED];
    const user = await open();
    await fill(user, 1, "Novel A", "300", "100");
    await save(user);
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(posts()).toHaveLength(1);
    expect((screen.getByLabelText("Quantity for row 1") as HTMLInputElement).value).toBe("300");
  });

  it("a failed second row keeps only that row and never resends the first", async () => {
    const user = await open();
    await fill(user, 1, "Novel A", "300", "100");
    await user.click(screen.getByRole("button", { name: "Add row" }));
    await fill(user, 2, "Notebook", "100", "20");
    // First POST passes (no refusal queued yet); queue the refusal after it is sent.
    const real = globalThis.fetch;
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST" && String(input).endsWith("/inventory/movements")) {
        n += 1;
        if (n === 2) {
          fake.calls.push({ method: "POST", path: "/inventory/movements", body: JSON.parse(String(init?.body)) });
          return new Response(JSON.stringify({ error: "Item is not tracked." }), { status: 400, headers: { "content-type": "application/json" } });
        }
      }
      return real(input, init);
    }));
    await save(user);
    expect(await screen.findByText("1 of 2 saved. Notebook was not saved: Item is not tracked.")).toBeTruthy();
    expect(screen.queryByLabelText("Quantity for row 2")).toBeNull();
    expect((screen.getByLabelText("Quantity for row 1") as HTMLInputElement).value).toBe("100");
    expect(within(screen.getByLabelText("Item 1")).getByRole("option", { name: "Notebook", selected: true })).toBeTruthy();
    await save(user);
    await waitFor(() => expect(posts()).toHaveLength(3));
    expect(posts().filter((c) => c.body?.["itemId"] === "i1")).toHaveLength(1);
  });
});

describe("Opening stock tab: recorded list", () => {
  const mv = (over: Partial<StockMovement> & Pick<StockMovement, "id" | "itemId" | "movementType">): StockMovement => ({
    sourceId: null,
    quantityDelta: 1,
    unitCostPaise: 100,
    occurredAt: "2025-11-05T10:00:00.000Z",
    ...over,
  });

  beforeEach(() => {
    fake.lists["/inventory/movements"] = [
      mv({ id: "m1", itemId: "i1", movementType: "OPENING", quantityDelta: 300, unitCostPaise: 10000 }),
      mv({ id: "m2", itemId: "i2", movementType: "OPENING", quantityDelta: 100, unitCostPaise: 2000 }),
      mv({ id: "m3", itemId: "i2", movementType: "ADJUSTMENT_REVERSAL", sourceId: "m2", quantityDelta: -100, unitCostPaise: 2000 }),
      mv({ id: "m4", itemId: "i1", movementType: "ADJUSTMENT", quantityDelta: 5 }),
    ];
  });

  it("lists opening rows only, marks the reversed one, and reverses once", async () => {
    const user = await open();
    const table = await screen.findByRole("table", { name: "Recorded opening stock" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText("₹30,000.00")).toBeTruthy();
    expect(within(rows[0]!).getByText("Live")).toBeTruthy();
    expect(within(rows[1]!).getByText("Reversed")).toBeTruthy();
    expect(within(rows[1]!).queryByRole("button", { name: /Reverse/ })).toBeNull();
    expect(screen.getByText("Shows opening stock recorded for all businesses.")).toBeTruthy();

    await user.click(within(rows[0]!).getByRole("button", { name: /Reverse opening stock of Novel A/ }));
    await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Reverse" }));
    await screen.findByText("Reversed.");
    const rev = writes(fake).filter((c) => c.path === "/inventory/movements/m1/reverse");
    expect(rev).toHaveLength(1);
    expect(rev[0]?.body).toEqual({ reason: "Opening stock entered wrongly" });
  });

  it("shows the empty line", async () => {
    fake.lists["/inventory/movements"] = [];
    await open();
    expect(await screen.findByText("No opening stock recorded yet.")).toBeTruthy();
  });
});
