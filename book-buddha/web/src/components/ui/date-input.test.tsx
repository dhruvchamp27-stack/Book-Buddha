// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { DateInput } from "./date-input.js";

afterEach(cleanup);

let latest = "";
function Harness(props: { initial?: string; required?: boolean; hint?: string; min?: string }): ReactElement {
  const [v, setV] = useState(props.initial ?? "");
  latest = v;
  return <DateInput id="d" label="Invoice date" value={v} onChange={setV} today="2025-10-22" required={props.required} hint={props.hint} min={props.min} />;
}
const box = (): HTMLInputElement => screen.getByLabelText(/Invoice date/) as HTMLInputElement;

describe("DateInput", () => {
  it("shows an ISO value as DD/MM/YY", () => {
    render(<Harness initial="2025-10-02" />);
    expect(box().value).toBe("02/10/25");
  });
  it("tidies 221025 to 22/10/25 on blur and reports the ISO date", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(box(), "221025");
    await user.tab();
    expect(box().value).toBe("22/10/25");
    expect(latest).toBe("2025-10-22");
  });
  it("clicking a filled box selects its text so typing replaces it", async () => {
    const user = userEvent.setup();
    render(<Harness initial="2025-10-31" />);
    await user.click(box());
    await user.keyboard("011125");
    expect(box().value).toBe("011125");
    await user.tab();
    expect(box().value).toBe("01/11/25");
  });
  it("T gives today and M the first of the month", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(box(), "t");
    await user.tab();
    expect(box().value).toBe("22/10/25");
    await user.clear(box());
    await user.type(box(), "M");
    await user.tab();
    expect(box().value).toBe("01/10/25");
    expect(latest).toBe("2025-10-01");
  });
  it("shows the error on blur for a bad date and links it with aria-describedby", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.type(box(), "31/04/25");
    await user.tab();
    expect(screen.getByText("Enter a date like 22/10/26, or just 2210.")).toBeTruthy();
    expect(box().getAttribute("aria-invalid")).toBe("true");
    expect(box().getAttribute("aria-describedby")).toContain("d-error");
    expect(latest).toBe("");
  });
  it("announces required and links the hint", () => {
    render(<Harness required hint="Use T for today" />);
    expect(box().getAttribute("aria-required")).toBe("true");
    expect(box().getAttribute("aria-describedby")).toBe("d-hint");
    expect(screen.getByText("Use T for today")).toBeTruthy();
  });
  it("refuses a date before min", async () => {
    const user = userEvent.setup();
    render(<Harness min="2025-04-01" />);
    await user.type(box(), "1/3/25");
    await user.tab();
    expect(screen.getByText("Enter a date on or after 01/04/25.")).toBeTruthy();
  });
});
