// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FIXTURE_TODAY, INVOICES, INVOICES_WITHOUT_AMOUNTS } from "./fixtures.js";
import { InvoiceTable } from "./InvoiceTable.js";
import type { InvoiceRow } from "./api.js";

afterEach(cleanup);

const customers = new Map([["c1", "Green Valley Public School"], ["c2", "Sunrise Montessori"]]);
const fairs = new Map([["f1", "GVPS Book Fair, Nov 26"]]);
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
      fairs={fairs}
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

describe("InvoiceTable", () => {
  it("has real column headers", () => {
    show(shown);
    for (const name of ["Date", "Number", "Customer", "Fair", "Due", "Amount (₹)", "Balance due (₹)", "Status", "Action"]) {
      expect(screen.getByRole("columnheader", { name })).toBeTruthy();
    }
  });

  it("shows the due note: overdue in words, due in N days from the app's today, or no due date", () => {
    show(shown);
    expect(within(rowOf("INV-003/25-26")).getByText("Overdue · 11 days")).toBeTruthy();
    expect(within(rowOf("INV-002/25-26")).getByText("Due in 15 days")).toBeTruthy();
    expect(within(rowOf("INV-001/25-26")).getByText("No due date")).toBeTruthy();
  });

  it("shows only the due date when the app's date is unknown and the row has no day count", () => {
    show(INVOICES_WITHOUT_AMOUNTS.filter((r) => r.id === "i2"), { today: undefined });
    const row = rowOf("INV-002/25-26");
    expect(within(row).getByText("15/04/2026")).toBeTruthy();
    expect(within(row).queryByText(/Due in/)).toBeNull();
  });

  it("derives overdue days from the app's today when the row has no day count", () => {
    show(INVOICES_WITHOUT_AMOUNTS.filter((r) => r.id === "i3"));
    expect(within(rowOf("INV-003/25-26")).getByText("Overdue · 11 days")).toBeTruthy();
  });

  it("shows the status as a word, not only a colour", () => {
    show(shown);
    expect(within(rowOf("INV-001/25-26")).getByText("Draft")).toBeTruthy();
    expect(within(rowOf("INV-002/25-26")).getByText("Partly paid")).toBeTruthy();
    expect(within(rowOf("INV-003/25-26")).getByText("Issued")).toBeTruthy();
    expect(within(rowOf("INV-004/25-26")).getByText("Paid")).toBeTruthy();
    expect(within(rowOf("INV-005/25-26")).getByText("Cancelled")).toBeTruthy();
  });

  it("strikes the number of a cancelled row and shows — as its balance", () => {
    show(shown);
    const row = rowOf("INV-005/25-26");
    expect(screen.getByText("INV-005/25-26").className).toContain("line-through");
    expect(within(row).getAllByText("—").length).toBeGreaterThan(0);
  });

  it("names row actions by status", () => {
    show(shown);
    expect(within(rowOf("INV-001/25-26")).getByRole("button", { name: "Continue" })).toBeTruthy();
    expect(within(rowOf("INV-002/25-26")).getByRole("button", { name: "Receive payment" })).toBeTruthy();
    expect(within(rowOf("INV-004/25-26")).getByRole("button", { name: "View" })).toBeTruthy();
    expect(within(rowOf("INV-005/25-26")).getByRole("button", { name: "View" })).toBeTruthy();
  });

  it("reports the action to the page", async () => {
    const { onAction } = show(shown);
    await userEvent.click(within(rowOf("INV-003/25-26")).getByRole("button", { name: "Receive payment" }));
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
    expect(cells[6]?.textContent).toBe("—");
    expect(cells[7]?.textContent).toBe("—");
    const foot = screen.getByText(/invoices shown/).closest("tr") as HTMLElement;
    expect(within(foot).getAllByText("—")).toHaveLength(2);
  });

  it("row menu: no Edit and no Delete draft; unbuilt items are disabled with a Coming soon tag", async () => {
    const user = userEvent.setup();
    const { onAction } = show(shown);
    await user.click(screen.getByRole("button", { name: "More actions for INV-003/25-26" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByRole("menuitem", { name: /^Edit/ })).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: /Duplicate/ }).getAttribute("aria-disabled")).toBe("true");
    expect(within(menu).getAllByText("Coming soon").length).toBeGreaterThan(3);
    await user.click(within(menu).getByRole("menuitem", { name: "Receive payment" }));
    expect(onAction).toHaveBeenCalledWith("Receive payment", expect.objectContaining({ id: "i3" }));
  });

  it("draft row menu has no Delete draft", async () => {
    const user = userEvent.setup();
    show(shown);
    await user.click(screen.getByRole("button", { name: "More actions for INV-001/25-26" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).queryByText(/Delete/)).toBeNull();
    expect(within(menu).getByRole("menuitem", { name: "Continue editing" })).toBeTruthy();
  });
});
