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
  describe("whenTruncated", () => {
    function stub(el: HTMLElement, scrollWidth: number, clientWidth: number) {
      Object.defineProperty(el, "scrollWidth", { configurable: true, value: scrollWidth });
      Object.defineProperty(el, "clientWidth", { configurable: true, value: clientWidth });
    }

    it("does not open when the text fits", async () => {
      render(
        <Tip whenTruncated label="Full name">
          <span className="truncate">Short</span>
        </Tip>,
      );
      const el = screen.getByText("Short");
      stub(el, 40, 100);
      await userEvent.setup().hover(el);
      await new Promise((r) => setTimeout(r, 450));
      expect(screen.queryByRole("tooltip")).toBeNull();
    });

    it("opens when the text is cut off, and keeps the child's own ref", async () => {
      const own = { current: null as HTMLElement | null };
      render(
        <Tip whenTruncated label="Full name">
          <span className="truncate" ref={own}>Cut</span>
        </Tip>,
      );
      const el = screen.getByText("Cut");
      stub(el, 200, 50);
      await userEvent.setup().hover(el);
      expect((await screen.findByRole("tooltip")).textContent).toContain("Full name");
      expect(own.current).toBe(el);
    });

    it("measures a child with the truncate class when the trigger is a wrapper", async () => {
      render(
        <Tip whenTruncated label="Full name">
          <div>
            <span className="truncate">Inner</span>
          </div>
        </Tip>,
      );
      const inner = screen.getByText("Inner");
      stub(inner, 200, 50);
      await userEvent.setup().hover(inner);
      expect(await screen.findByRole("tooltip")).toBeTruthy();
    });
  });
});
