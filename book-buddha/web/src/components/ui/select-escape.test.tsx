// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./sheet";
import * as selectModule from "./select";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("isOpenSelect", () => {
  it("is false for null, non-selects and a select where :open is unsupported", () => {
    expect(selectModule.isOpenSelect(null)).toBe(false);
    expect(selectModule.isOpenSelect(document.createElement("div"))).toBe(false);
    expect(selectModule.isOpenSelect(document.createElement("select"))).toBe(false);
  });

  it("is true for a focused option inside an open select (Chrome focuses the option while the list is open)", () => {
    const select = document.createElement("select");
    const option = document.createElement("option");
    select.append(option);
    vi.spyOn(select, "matches").mockReturnValue(true);
    expect(selectModule.isOpenSelect(option)).toBe(true);
    expect(selectModule.isOpenSelect(select)).toBe(true);
  });
});

describe("stopEscapeForOpenSelect", () => {
  function focusedSelect(open: boolean): HTMLSelectElement {
    const select = document.createElement("select");
    document.body.append(select);
    select.focus();
    vi.spyOn(select, "matches").mockReturnValue(open);
    return select;
  }

  it("stops Escape reaching dialogs while a list is open, but does NOT preventDefault (Chrome must still close the list)", () => {
    const select = focusedSelect(true);
    const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    const stop = vi.spyOn(event, "stopPropagation");
    selectModule.stopEscapeForOpenSelect(event);
    expect(stop).toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    select.remove();
  });

  it("leaves Escape alone when no list is open", () => {
    const select = focusedSelect(false);
    const event = new KeyboardEvent("keydown", { key: "Escape", cancelable: true });
    const stop = vi.spyOn(event, "stopPropagation");
    selectModule.stopEscapeForOpenSelect(event);
    expect(stop).not.toHaveBeenCalled();
    select.remove();
  });

  it("ignores keys other than Escape", () => {
    const select = focusedSelect(true);
    const event = new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true });
    const stop = vi.spyOn(event, "stopPropagation");
    selectModule.stopEscapeForOpenSelect(event);
    expect(stop).not.toHaveBeenCalled();
    select.remove();
  });
});

describe("dialog and sheet Escape", () => {
  it("DialogContent runs the caller's onEscapeKeyDown on Escape", async () => {
    const onEsc = vi.fn();
    render(
      <Dialog open>
        <DialogContent onEscapeKeyDown={onEsc}>
          <DialogTitle>T</DialogTitle>
          <DialogDescription>D</DialogDescription>
        </DialogContent>
      </Dialog>,
    );
    await userEvent.setup().keyboard("{Escape}");
    expect(onEsc).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("SheetContent skips the caller's handler and stays open while a select is open", async () => {
    const onEsc = vi.fn();
    const onOpenChange = vi.fn();
    vi.spyOn(HTMLSelectElement.prototype, "matches").mockReturnValue(true);
    render(
      <Sheet open onOpenChange={onOpenChange}>
        <SheetContent onEscapeKeyDown={onEsc}>
          <SheetTitle>T</SheetTitle>
          <SheetDescription>D</SheetDescription>
          <selectModule.Select aria-label="Pick" autoFocus>
            <option value="a">A</option>
          </selectModule.Select>
        </SheetContent>
      </Sheet>,
    );
    screen.getByLabelText("Pick").focus();
    await userEvent.setup().keyboard("{Escape}");
    expect(onEsc).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
