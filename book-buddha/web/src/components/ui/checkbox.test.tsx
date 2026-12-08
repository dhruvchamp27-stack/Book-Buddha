// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox.js";

afterEach(cleanup);

describe("Checkbox", () => {
  it("is found by its label and toggles on a click of the label", async () => {
    const onChange = vi.fn();
    render(
      <label>
        <Checkbox onCheckedChange={onChange} />
        <span>I agree</span>
      </label>,
    );
    const box = screen.getByRole("checkbox", { name: "I agree" });
    expect(box.getAttribute("aria-checked")).toBe("false");
    await userEvent.click(screen.getByText("I agree"));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(box.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles with the space key and can be disabled", async () => {
    render(<><Checkbox aria-label="a" /><Checkbox aria-label="b" disabled /></>);
    await userEvent.tab();
    await userEvent.keyboard(" ");
    expect(screen.getByRole("checkbox", { name: "a" }).getAttribute("aria-checked")).toBe("true");
    expect((screen.getByRole("checkbox", { name: "b" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
