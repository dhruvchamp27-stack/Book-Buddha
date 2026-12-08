// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "./sheet.js";
import { Tip } from "./tooltip.js";

afterEach(cleanup);

function renderSheet(onOpenChange = vi.fn()) {
  render(
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Edit invoice</SheetTitle>
          <SheetDescription>Change the details</SheetDescription>
        </SheetHeader>
        <SheetBody>body</SheetBody>
      </SheetContent>
    </Sheet>,
  );
  return onOpenChange;
}

describe("Sheet", () => {
  it("renders its title inside a dialog", () => {
    renderSheet();
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Edit invoice");
  });

  it("calls onOpenChange(false) on Escape", async () => {
    const onOpenChange = renderSheet();
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("Tip", () => {
  it("shows its label when the trigger is focused", async () => {
    render(
      <Tip label="Create a new invoice">
        <button type="button">New</button>
      </Tip>,
    );
    await userEvent.tab();
    expect(await screen.findByRole("tooltip")).toBeTruthy();
    expect((await screen.findByRole("tooltip")).textContent).toContain("Create a new invoice");
  });

  it("returns children unchanged when label is empty", () => {
    render(
      <Tip label="">
        <button type="button">Plain</button>
      </Tip>,
    );
    expect(screen.getByRole("button", { name: "Plain" })).toBeTruthy();
  });
});
