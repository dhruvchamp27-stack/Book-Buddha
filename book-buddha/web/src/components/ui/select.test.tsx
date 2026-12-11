// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Select } from "./select";

afterEach(cleanup);

describe("Select", () => {
  it("renders a native select with data-slot and its options", () => {
    render(
      <Select aria-label="Pick">
        <option value="">Choose</option>
        <option value="a">Alpha</option>
      </Select>,
    );
    const el = screen.getByRole("combobox", { name: "Pick" });
    expect(el.tagName).toBe("SELECT");
    expect(el.getAttribute("data-slot")).toBe("select");
    expect(screen.getByRole("option", { name: "Alpha" })).toBeTruthy();
  });

  it("fires onChange when an option is picked", async () => {
    const onChange = vi.fn();
    render(
      <Select aria-label="Pick" onChange={(e) => onChange(e.target.value)}>
        <option value="">Choose</option>
        <option value="a">Alpha</option>
      </Select>,
    );
    await userEvent.setup().selectOptions(screen.getByLabelText("Pick"), "a");
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("keeps aria-invalid and disabled", () => {
    render(
      <Select aria-label="Pick" aria-invalid disabled>
        <option value="a">Alpha</option>
      </Select>,
    );
    const el = screen.getByLabelText("Pick") as HTMLSelectElement;
    expect(el.getAttribute("aria-invalid")).toBe("true");
    expect(el.disabled).toBe(true);
  });
});
