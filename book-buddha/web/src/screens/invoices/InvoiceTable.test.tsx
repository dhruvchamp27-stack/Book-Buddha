// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BUSINESSES, FIXTURE_TODAY, INVOICES, INVOICES_WITHOUT_AMOUNTS } from "./fixtures.js";
import { InvoiceTable } from "./InvoiceTable.js";
import type { InvoiceRow } from "./api.js";

afterEach(cleanup);

const customers = new Map([["c1", "Green Valley Public School"], ["c2", "Sunrise Montessori"]]);
const projects = new Map([["f1", "GVPS Book Fair, Nov 26"]]);
const businesses = new Map(BUSINESSES.map((b) => [b.id, b.name]));
const shown = INVOICES.filter((r) => r.listStatus !== "QUOTATION");

function show(rows: InvoiceRow[], extra: Partial<Parameters<typeof InvoiceTable>[0]> = {}) {
  const onAction = vi.fn();
  const onToggle = vi.fn();
  const onToggleAll = vi.fn();
  render(
    <InvoiceTable
      rows={rows}
      allRows={rows}
      customers={customers}
      projects={projects}
      today={FIXTURE_TODAY}
      selected={new Set()}
      onToggle={onToggle}
      onToggleAll={onToggleAll}
      onAction={onAction}
      {...extra}
    />,
  );
  return { onAction, onToggle, onToggleAll };
}

const rowOf = (n: string): HTMLElement => screen.getByText(n).closest("tr") as HTMLElement;
const statusCell = (n: string): HTMLElement => {
  const cells = within(rowOf(n)).getAllByRole("cell");
  return cells[cells.length - 2] as HTMLElement; // Status is the last column but one (Action is last)
};

describe("InvoiceTable", () => {
  it("has real column headers", () => {
    show(shown);
    for (const name of ["Date", "Number", "Customer", "Project", "Amount (₹)", "Balance due (₹)", "Status", "Action"]) {
      expect(screen.getByRole("columnheader", { name })).toBeTruthy();
    }
  });

  it("Business column: only when the map is passed; after Customer; name, tooltip, — for unknown, muted when cancelled", () => {
    const { unmount } = render(
      <InvoiceTable rows={shown} allRows={shown} customers={customers} projects={projects} today={FIXTURE_TODAY} selected={new Set()} onToggle={vi.fn()} onToggleAll={vi.fn()} onAction={vi.fn()} />,
    );
    expect(screen.queryByRole("columnheader", { name: "Business" })).toBeNull();
    unmount();
    const rows = [...shown, { ...shown[0]!, id: "x9", number: "INV-009/25-26", businessId: "nope" }];
    show(rows, { businesses });
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads.indexOf("Business")).toBe(heads.indexOf("Customer") + 1);
    const row = rowOf("INV-002/25-26");
    expect(within(row).getByText("Magazines Desk").className).toContain("truncate");
    expect(within(rowOf("INV-001/25-26")).getByText("Main Store")).toBeTruthy();
    expect(within(within(rowOf("INV-009/25-26")).getAllByRole("cell")[4] as HTMLElement).getByText("—")).toBeTruthy();
    expect(rowOf("INV-009/25-26").innerHTML).not.toContain("nope");
    expect(rowOf("INV-005/25-26").className).toContain("text-text-muted");
    expect(rowOf("INV-005/25-26").innerHTML).not.toContain("line-through");
  });

  it("shows the due note: overdue in words, due in N days from the app's today, or no due date", () => {
    show(shown);
    expect(within(statusCell("INV-003/25-26")).getByText("Overdue · 11 days")).toBeTruthy();
    expect(within(statusCell("INV-002/25-26")).getByText("Due in 15 days")).toBeTruthy();
    expect(within(statusCell("INV-001/25-26")).getByText("No due date")).toBeTruthy();
  });

  it("has no Due column; the overdue row's Status cell holds both the chip word and the note", () => {
    show(shown);
    expect(screen.queryByRole("columnheader", { name: "Due" })).toBeNull();
    const cell = statusCell("INV-003/25-26");
    expect(within(cell).getByText("Issued")).toBeTruthy();
    expect(within(cell).getByText("Overdue · 11 days")).toBeTruthy();
  });

  it("shows only the due date when the app's date is unknown and the row has no day count", () => {
    show(INVOICES_WITHOUT_AMOUNTS.filter((r) => r.id === "i2"), { today: undefined });
    const row = rowOf("INV-002/25-26");
    expect(within(statusCell("INV-002/25-26")).getByText("Due 15/04/2026")).toBeTruthy();
    expect(within(row).queryByText(/Due in/)).toBeNull();
  });

  it("derives overdue days from the app's today when the row has no day count", () => {
    show(INVOICES_WITHOUT_AMOUNTS.filter((r) => r.id === "i3"));
    expect(within(statusCell("INV-003/25-26")).getByText("Overdue · 11 days")).toBeTruthy();
  });

  it("shows the status as a word, not only a colour", () => {
    show(shown);
    expect(within(rowOf("INV-001/25-26")).getByText("Draft")).toBeTruthy();
    expect(within(rowOf("INV-002/25-26")).getByText("Partly paid")).toBeTruthy();
    expect(within(rowOf("INV-003/25-26")).getByText("Issued")).toBeTruthy();
    expect(within(rowOf("INV-004/25-26")).getByText("Paid")).toBeTruthy();
    expect(within(rowOf("INV-005/25-26")).getByText("Cancelled")).toBeTruthy();
  });

  it("never strikes through a cancelled row (Dhruv, 5 Dec) and leaves its balance blank", () => {
    show(shown);
    const row = rowOf("INV-005/25-26");
    expect(row.innerHTML).not.toContain("line-through");
    const cells = within(row).getAllByRole("cell");
    expect(cells[cells.length - 3]?.textContent).toBe(""); // Balance is the third column from the end
    expect(cells[cells.length - 4]?.textContent).toBe("500.00");
  });

  it("shows a cancelled row in muted text only, its number link included, still a working link", async () => {
    const { onAction } = show(shown);
    const row = rowOf("INV-005/25-26");
    expect(row.className).toContain("text-text-muted");
    const link = within(row).getByRole("button", { name: "INV-005/25-26" });
    expect(link.className).toContain("text-text-muted");
    expect(link.className).not.toContain("text-primary");
    expect(row.innerHTML).not.toMatch(/line-through|opacity/);
    await userEvent.click(link);
    expect(onAction).toHaveBeenCalledWith("Open", expect.objectContaining({ id: "i5" }));
    expect(rowOf("INV-003/25-26").className).not.toContain("text-text-muted");
  });

  it("cuts long cells short and shows the full text in a tooltip, not a title attribute", async () => {
    show(shown);
    const row = rowOf("INV-002/25-26");
    expect(within(row).getByText("Sunrise Montessori").className).toContain("truncate");
    expect(within(row).getByText("INV-002/25-26").className).toContain("truncate");
    expect(document.querySelector("[title]")).toBeNull();
    const name = within(row).getByText("Sunrise Montessori");
    Object.defineProperty(name, "scrollWidth", { configurable: true, value: 200 });
    Object.defineProperty(name, "clientWidth", { configurable: true, value: 50 });
    await userEvent.setup().hover(name);
    expect((await screen.findAllByText("Sunrise Montessori")).length).toBeGreaterThan(1);
  });

  it("sets the totals figures in the strong weight and the label in the medium weight", () => {
    show(shown);
    const foot = screen.getAllByRole("row").at(-1) as HTMLElement;
    expect(within(foot).getByText(/^Total · /).className).toContain("text-body-medium");
    expect(foot.querySelectorAll("td.text-body-strong").length).toBe(2);
  });

  it("each row has exactly one action button; its first menu item is the bold main action for the status", async () => {
    const user = userEvent.setup();
    const { onAction } = show(shown);
    for (const [num, main] of [["INV-001/25-26", "Continue editing"], ["INV-002/25-26", "Receive payment"], ["INV-004/25-26", "View"], ["INV-005/25-26", "View"]] as const) {
      const row = rowOf(num);
      expect(within(row).getAllByRole("button", { name: /^Actions for / })).toHaveLength(1);
      expect(within(row).queryByRole("button", { name: main })).toBeNull();
      await user.click(within(row).getByRole("button", { name: `Actions for ${num}` }));
      const first = within(await screen.findByRole("menu")).getAllByRole("menuitem")[0] as HTMLElement;
      expect(first.textContent).toBe(main);
      expect(first.className).toContain("font-semibold");
      await user.keyboard("{Escape}");
      await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    }
    expect(onAction).not.toHaveBeenCalled();
  });

  it("reports the main action to the page, and opening the menu does not open the row", async () => {
    const user = userEvent.setup();
    const { onAction } = show(shown);
    await user.click(within(rowOf("INV-003/25-26")).getByRole("button", { name: "Actions for INV-003/25-26" }));
    expect(onAction).not.toHaveBeenCalled();
    await user.click((within(await screen.findByRole("menu")).getAllByRole("menuitem")[0]) as HTMLElement);
    expect(onAction).toHaveBeenCalledWith("Receive payment", expect.objectContaining({ id: "i3" }));
  });

  it("labels each row checkbox with the invoice number and has a select-all", async () => {
    const { onToggle, onToggleAll } = show(shown);
    await userEvent.click(screen.getByRole("checkbox", { name: "Select INV-003/25-26" }));
    expect(onToggle).toHaveBeenCalledWith("i3");
    await userEvent.click(screen.getByRole("checkbox", { name: "Select all shown invoices" }));
    expect(onToggleAll).toHaveBeenCalledWith(shown.map((r) => r.id), true);
  });

  it("sums only given paise, skipping cancelled rows, in the totals row", () => {
    show(shown);
    const foot = screen.getByText("Total · 5 invoices shown").closest("tr") as HTMLElement;
    expect(within(foot).getByText("10,500.00")).toBeTruthy();
    expect(within(foot).getByText("7,000.00")).toBeTruthy();
  });

  it("shows — for every figure the backend did not send, totals included", () => {
    show(INVOICES_WITHOUT_AMOUNTS.filter((r) => r.id !== "q1"));
    const row = rowOf("INV-002/25-26");
    const cells = within(row).getAllByRole("cell");
    expect(cells[5]?.textContent).toBe("—");
    expect(cells[6]?.textContent).toBe("—");
    const foot = screen.getByText(/invoices shown/).closest("tr") as HTMLElement;
    expect(within(foot).getAllByText("—")).toHaveLength(2);
  });

  it("row menu: no Edit and no Delete draft; unbuilt items are disabled with a Coming soon tag", async () => {
    const user = userEvent.setup();
    const { onAction } = show(shown);
    await user.click(screen.getByRole("button", { name: "Actions for INV-003/25-26" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByRole("menuitem", { name: /^Edit/ })).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: /Duplicate/ }).getAttribute("aria-disabled")).toBe("true");
    expect(within(menu).getAllByText("Coming soon").length).toBeGreaterThan(3);
    // The main action appears once only: first and bold, not repeated lower down (S50-3).
    expect(within(menu).getAllByRole("menuitem", { name: "Receive payment" })).toHaveLength(1);
    await user.click(within(menu).getByRole("menuitem", { name: "Receive payment" }));
    expect(onAction).toHaveBeenCalledWith("Receive payment", expect.objectContaining({ id: "i3" }));
  });

  it("draft row menu has no Delete draft", async () => {
    const user = userEvent.setup();
    show(shown);
    await user.click(screen.getByRole("button", { name: "Actions for INV-001/25-26" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByText(/Delete/)).toBeNull();
    expect(within(menu).getAllByRole("menuitem", { name: "Continue editing" })).toHaveLength(1);
  });
});
