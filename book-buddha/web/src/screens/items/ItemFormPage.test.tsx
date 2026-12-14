// @vitest-environment jsdom
import { cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: toastSuccess } }));
import { installFake, item, newFake, renderItems, writes, type FakeItems } from "./testHarness.js";

let fake: FakeItems;

const ISBN_WARNING = "This looks like an ISBN-10 but its check digit does not match. Check it against the book. You can still save it.";

beforeEach(() => {
  toastSuccess.mockClear();
  localStorage.clear();
  fake = newFake([
    item({ id: "i1", name: "Atlas of India", trackStock: true, sellingPricePaise: 45000, barcode: "9780306406157", reorderThreshold: 5 }),
    item({ id: "i9", name: "Old Calendar", active: false }),
  ]);
  installFake(fake);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Opens /items/new and waits until the item list (used for the name check) has loaded. */
async function openNew(): Promise<ReturnType<typeof userEvent.setup>> {
  const user = userEvent.setup();
  await renderItems("/items/new");
  await screen.findByRole("heading", { name: "New item" });
  await waitFor(() => expect(fake.calls.some((c) => c.path === "/items?companyId=co1")).toBe(true));
  await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("disabled", false));
  return user;
}

const posts = (): number => writes(fake).filter((c) => c.method === "POST").length;

describe("New item form", () => {
  it("a name-only save sends unit each, creates one item and goes back to the list", async () => {
    const user = await openNew();
    expect((screen.getByLabelText(/^Unit/) as HTMLInputElement).value).toBe("each");
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(writes(fake)).toEqual([{ method: "POST", path: "/items", body: { companyId: "co1", name: "Pencil", unit: "each", trackStock: true } }]);
  });

  it("blocks a blank name, focuses it and sends nothing", async () => {
    const user = await openNew();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter the item's name.")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/^Name/));
    expect(writes(fake)).toHaveLength(0);
  });

  it("refuses a negative or invalid price and moves the cursor to it", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    await user.type(screen.getByLabelText("Selling price"), "-5");
    await user.type(screen.getByLabelText("MRP"), "1.234");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect((await screen.findAllByText(/Enter rupees, like 150 or 150.50/)).length).toBe(2);
    expect(document.activeElement).toBe(screen.getByLabelText("Selling price"));
    expect(writes(fake)).toHaveLength(0);
  });

  it("refuses a reorder level that is not a whole number", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    await user.type(screen.getByLabelText("Reorder level"), "2.5");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText(/Enter a whole number/)).toBeTruthy();
    expect(writes(fake)).toHaveLength(0);
  });

  it("sends prices as exact paise, track stock and the reorder level", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    await user.type(screen.getByLabelText("Selling price"), "10.5");
    await user.type(screen.getByLabelText("Cost price"), "0.07");
    await user.type(screen.getByLabelText("MRP"), "1,234.50");
    await user.type(screen.getByLabelText("Reorder level"), "5");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(writes(fake)).toEqual([
      {
        method: "POST",
        path: "/items",
        body: {
          companyId: "co1",
          name: "Pencil",
          unit: "each",
          trackStock: true,
          sellingPricePaise: 1050,
          costPricePaise: 7,
          mrpPaise: 123450,
          reorderThreshold: 5,
        },
      },
    ]);
  });

  it("an ISBN-10 with a bad check digit is saved once, the server's warning is shown, and there is no way to post again", async () => {
    fake.warnings = [{ code: "ISBN10_BAD_CHECK_DIGIT", message: ISBN_WARNING }];
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Mystery Book");
    await user.type(screen.getByLabelText(/^Barcode/), "0306406153");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText(ISBN_WARNING);
    expect(posts()).toBe(1);
    expect(writes(fake)[0]?.body).toMatchObject({ barcode: "0306406153" });
    // Now on the saved item's page: its barcode box shows what was stored, and nothing offers a second save of a new item.
    expect(await screen.findByRole("heading", { name: "Mystery Book" })).toBeTruthy();
    expect((screen.getByLabelText(/^Barcode/) as HTMLInputElement).value).toBe("0306406153");
    expect(screen.queryByRole("button", { name: /save anyway/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /add another/i })).toBeNull();
    expect(posts()).toBe(1);
  });

  it("shows the stored 13-digit form when the server normalises a valid ISBN-10", async () => {
    fake.storeBarcode = (s) => (s === "0306406152" ? "9780306406157" : s);
    fake.rows = []; // no clash with the Atlas row
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Valid Book");
    await user.type(screen.getByLabelText(/^Barcode/), "0306406152");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("The barcode was saved as 9780306406157.");
    expect((screen.getByLabelText(/^Barcode/) as HTMLInputElement).value).toBe("9780306406157");
    expect(posts()).toBe(1);
  });

  it("warns about a barcode already in use, and Save anyway still creates once", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Another Atlas");
    await user.type(screen.getByLabelText(/^Barcode/), "9780306406157");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("region", { name: "Possible duplicates" });
    expect(within(banner).getByText(/Atlas of India/)).toBeTruthy();
    expect(fake.calls.some((c) => c.path.startsWith("/items/duplicates?") && c.path.includes("barcode=9780306406157"))).toBe(true);
    expect(writes(fake)).toHaveLength(0);
    await user.click(within(banner).getByRole("button", { name: "Save anyway" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(posts()).toBe(1);
  });

  it("warns about a same name in other capitals, and Cancel keeps the form and creates nothing", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "  ATLAS of india ");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("region", { name: "Possible duplicates" });
    await user.click(within(banner).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("region", { name: "Possible duplicates" })).toBeNull();
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("  ATLAS of india ");
    expect(writes(fake)).toHaveLength(0);
  });

  it("Save and add another creates the item and leaves a fresh form", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    await user.type(screen.getByLabelText("Selling price"), "5");
    await user.click(screen.getByRole("button", { name: "Save and add another" }));
    await screen.findByText("Saved “Pencil”.");
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Selling price") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText(/^Unit/) as HTMLInputElement).value).toBe("each");
    expect(posts()).toBe(1);
  });

  it("shows the server's refusal and keeps what was typed", async () => {
    fake.refuse["POST /items"] = { status: 400, body: { error: "That name is not allowed." } };
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("That name is not allowed.");
    expect((screen.getByLabelText(/^Name/) as HTMLInputElement).value).toBe("Pencil");
  });
});

describe("Edit item form", () => {
  it("fills the form from the list and shows Track stock as fixed, with the reason", async () => {
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    expect((screen.getByLabelText(/^Unit/) as HTMLInputElement).value).toBe("each");
    expect((screen.getByLabelText("Selling price") as HTMLInputElement).value).toBe("450.00");
    expect((screen.getByLabelText("Reorder level") as HTMLInputElement).value).toBe("5");
    const sw = screen.getByRole("switch", { name: "Track stock" }) as HTMLInputElement;
    expect(sw.checked).toBe(true);
    expect(sw.disabled).toBe(true);
    expect(screen.getByText("Can't be changed later.")).toBeTruthy();
  });

  it("sends only the changed fields, and null for a cleared one, never trackStock", async () => {
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.clear(screen.getByLabelText("Reorder level"));
    await user.clear(screen.getByLabelText("Selling price"));
    await user.type(screen.getByLabelText("MRP"), "500");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(writes(fake)).toEqual([
      { method: "PATCH", path: "/items/i1", body: { sellingPricePaise: null, mrpPaise: 50000, reorderThreshold: null } },
    ]);
  });

  it("a bad ISBN-10 on edit shows the warning once on the same page after one PATCH", async () => {
    fake.warnings = [{ code: "ISBN10_BAD_CHECK_DIGIT", message: ISBN_WARNING }];
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.clear(screen.getByLabelText(/^Barcode/));
    await user.type(screen.getByLabelText(/^Barcode/), "0306406153");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText(ISBN_WARNING);
    expect(writes(fake)).toEqual([{ method: "PATCH", path: "/items/i1", body: { barcode: "0306406153" } }]);
  });

  it("does not warn about its own barcode, and asks the server to leave this item out when the barcode changes", async () => {
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.type(screen.getByLabelText("Description"), "Big");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(fake.calls.some((c) => c.path.startsWith("/items/duplicates"))).toBe(false);
    expect(writes(fake)).toEqual([{ method: "PATCH", path: "/items/i1", body: { description: "Big" } }]);
  });

  it("excludes the item itself from the barcode check", async () => {
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.clear(screen.getByLabelText(/^Barcode/));
    await user.type(screen.getByLabelText(/^Barcode/), "12345");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(fake.calls.some((c) => c.path.includes("/items/duplicates") && c.path.includes("excludeItemId=i1"))).toBe(true);
  });

  it("says Item not found for an unknown id", async () => {
    await renderItems("/items/zzz");
    await screen.findByRole("heading", { name: "Item not found" });
  });

  it("shows an inactive note with Make active", async () => {
    const user = userEvent.setup();
    await renderItems("/items/i9");
    await screen.findByText("This item is inactive.");
    await user.click(screen.getByRole("button", { name: "Make active" }));
    await waitFor(() => expect(writes(fake)).toEqual([{ method: "POST", path: "/items/i9/active", body: { active: true } }]));
  });
});

describe("Item page layout", () => {
  it("tidies a money amount on blur (10.5 shows 10.50) and still sends 1050", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    const price = screen.getByLabelText("Selling price") as HTMLInputElement;
    await user.type(price, "10.5");
    await user.tab();
    expect(price.value).toBe("10.50");
    await user.type(screen.getByLabelText("MRP"), "1234");
    await user.tab();
    expect((screen.getByLabelText("MRP") as HTMLInputElement).value).toBe("1,234.00");
    expect(price.getAttribute("inputmode")).toBe("decimal");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(writes(fake)[0]?.body).toMatchObject({ sellingPricePaise: 1050, mrpPaise: 123400 });
  });

  it("leaves an invalid amount as typed on blur", async () => {
    const user = await openNew();
    const price = screen.getByLabelText("Selling price") as HTMLInputElement;
    await user.type(price, "1.234");
    await user.tab();
    expect(price.value).toBe("1.234");
  });

  it("create starts with Track stock on and only the short reason, no help panel", async () => {
    await openNew();
    expect((screen.getByRole("switch", { name: "Track stock" }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText("Can't be changed later.")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Stock on hand" })).toBeNull();
  });

  it("a tracked item shows quantity, stock value and Low stock from the server", async () => {
    fake.stock = [{ itemId: "i1", itemName: "Atlas of India", unit: "each", quantity: 3, valuePaise: 540050 }];
    fake.low = [{ itemId: "i1", itemName: "Atlas of India", unit: "each", quantity: 3, reorderThreshold: 5 }];
    await renderItems("/items/i1");
    const panel = await screen.findByRole("region", { name: "Stock on hand" });
    expect(await within(panel).findByText("3 each")).toBeTruthy();
    expect(within(panel).getByText("₹5,400.50")).toBeTruthy();
    expect(within(panel).getByText("5 each")).toBeTruthy();
    expect(within(panel).getByText("Low stock")).toBeTruthy();
    expect(screen.getByText("Tracked")).toBeTruthy();
  });

  it("an item above its reorder level shows no Low stock chip", async () => {
    fake.stock = [{ itemId: "i1", itemName: "Atlas of India", unit: "each", quantity: 40, valuePaise: 100 }];
    await renderItems("/items/i1");
    const panel = await screen.findByRole("region", { name: "Stock on hand" });
    await within(panel).findByText("40 each");
    expect(within(panel).queryByText("Low stock")).toBeNull();
  });

  it("an untracked item shows the not-tracked panel", async () => {
    await renderItems("/items/i9");
    await screen.findByRole("heading", { name: "Stock is not tracked for this item" });
    expect(screen.queryByRole("heading", { name: "Stock on hand" })).toBeNull();
    expect(screen.getByText("Not tracked")).toBeTruthy();
  });

  it("Make inactive posts once and shows the server's refusal", async () => {
    fake.refuse["POST /items/i1/active"] = { status: 400, body: { error: "Stock is still on hand." } };
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.click(screen.getByRole("button", { name: "Make inactive" }));
    await screen.findByText("Stock is still on hand.");
  });
});


describe("Item form money boxes and the saved message", () => {
  it("shows the rupee sign inside the price box and tidies 10.5 to 10.50 on leaving it", async () => {
    const user = await openNew();
    const box = screen.getByLabelText("Selling price") as HTMLInputElement;
    expect(box.parentElement?.textContent).toContain("₹");
    await user.type(box, "10.5");
    await user.tab();
    expect(box.value).toBe("10.50");
  });

  it("tells the person it saved after editing an existing item", async () => {
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.clear(screen.getByLabelText("MRP"));
    await user.type(screen.getByLabelText("MRP"), "500");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(toastSuccess).toHaveBeenCalledWith("Saved.");
  });

  it("does not show that message after creating a new item", async () => {
    const user = await openNew();
    await user.type(screen.getByLabelText(/^Name/), "Pencil");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});

describe("Issue frequency and dated prices", () => {
  it("saves the chosen issue frequency, and None clears it to null", async () => {
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.selectOptions(screen.getByLabelText("Issue frequency"), "MONTHLY");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(writes(fake)).toEqual([{ method: "PATCH", path: "/items/i1", body: { issueFrequency: "MONTHLY" } }]);
  });

  it("clearing the frequency sends null", async () => {
    fake.rows[0] = item({ id: "i1", name: "Atlas of India", issueFrequency: "WEEKLY" });
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    expect((screen.getByLabelText("Issue frequency") as HTMLSelectElement).value).toBe("WEEKLY");
    await user.selectOptions(screen.getByLabelText("Issue frequency"), "");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(writes(fake)).toEqual([{ method: "PATCH", path: "/items/i1", body: { issueFrequency: null } }]);
  });

  it("a new item can be created with a frequency, and shows no dated prices yet", async () => {
    const user = await openNew();
    expect(screen.queryByRole("button", { name: "Add price" })).toBeNull();
    await user.type(screen.getByLabelText(/^Name/), "Monthly Mag");
    await user.selectOptions(screen.getByLabelText("Issue frequency"), "QUARTERLY");
    await user.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Items & stock" });
    expect(writes(fake)[0]?.body).toMatchObject({ name: "Monthly Mag", issueFrequency: "QUARTERLY" });
  });

  it("adding a price posts to /items/:id/prices and the list shows both rows, newest first", async () => {
    fake.prices["i1"] = [{ id: "p1", pricePaise: 10000, effectiveFrom: "2026-04-01" }];
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    const table = await screen.findByRole("table", { name: "Dated prices" });
    await within(table).findByText("₹100.00");
    await user.type(screen.getByLabelText("Price from"), "01/10/26");
    await user.type(screen.getByLabelText("New price"), "120");
    await user.click(screen.getByRole("button", { name: "Add price" }));
    await waitFor(() => expect(writes(fake)).toEqual([{ method: "POST", path: "/items/i1/prices", body: { pricePaise: 12000, effectiveFrom: "2026-10-01" } }]));
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows[0]?.textContent).toContain("₹120.00");
    expect(rows[1]?.textContent).toContain("₹100.00");
    expect(toastSuccess).toHaveBeenCalledWith("Saved.");
  });

  it("says how many delivered challans keep their old rate", async () => {
    fake.frozenChallans = 2;
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.type(await screen.findByLabelText("Price from"), "01/04/26");
    await user.type(screen.getByLabelText("New price"), "95");
    await user.click(screen.getByRole("button", { name: "Add price" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Saved. 2 delivered challans keep their old rate."));
  });

  it("says it in the singular for one delivered challan", async () => {
    fake.frozenChallans = 1;
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.type(await screen.findByLabelText("Price from"), "01/04/26");
    await user.type(screen.getByLabelText("New price"), "95");
    await user.click(screen.getByRole("button", { name: "Add price" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Saved. 1 delivered challan keeps its old rate."));
  });

  it("removes a price, and shows the server's message when it refuses", async () => {
    fake.prices["i1"] = [
      { id: "p1", pricePaise: 10000, effectiveFrom: "2026-04-01" },
      { id: "p2", pricePaise: 12000, effectiveFrom: "2026-10-01" },
    ];
    const user = userEvent.setup();
    await renderItems("/items/i1");
    await screen.findByRole("heading", { name: "Atlas of India" });
    await user.click(await screen.findByRole("button", { name: "Remove price from 01/04/26" }));
    await waitFor(() => expect(writes(fake)).toEqual([{ method: "DELETE", path: "/items/i1/prices/p1", body: undefined }]));
    fake.refuse["DELETE /items/i1/prices/p2"] = { status: 400, body: { error: "A delivered challan uses this price." } };
    await user.click(await screen.findByRole("button", { name: "Remove price from 01/10/26" }));
    await screen.findByText("A delivered challan uses this price.");
  });

  it("shows the current price when it differs from the selling price", async () => {
    fake.rows[0] = item({ id: "i1", name: "Atlas of India", sellingPricePaise: 45000, currentPricePaise: 50000 });
    await renderItems("/items/i1");
    await screen.findByText(/Current price/);
    expect(screen.getByText(/Current price/).textContent).toContain("₹500.00");
  });
});
