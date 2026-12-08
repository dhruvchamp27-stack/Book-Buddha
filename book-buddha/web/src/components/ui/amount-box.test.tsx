// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ABOVE_ZERO, AMOUNT_ERROR, AmountBox, checkAmount } from "./amount-box.js";

afterEach(cleanup);

function Harness({ error }: { error?: string }): ReactElement {
  const [value, setValue] = useState("");
  return <AmountBox id="amt" label="Amount" value={value} onChange={setValue} error={error} />;
}

describe("AmountBox", () => {
  it("shows the rupee sign and tidies 10.5 to 10.50 when you leave the box", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const box = screen.getByLabelText("Amount") as HTMLInputElement;
    expect(box.parentElement?.textContent).toContain("₹");
    await user.type(box, "10.5");
    await user.tab();
    expect(box.value).toBe("10.50");
  });

  it("shows the error and links it to the box", () => {
    render(<Harness error={AMOUNT_ERROR} />);
    const box = screen.getByLabelText("Amount");
    const message = screen.getByText(AMOUNT_ERROR);
    expect(box.getAttribute("aria-invalid")).toBe("true");
    expect(box.getAttribute("aria-describedby")).toBe(message.id);
  });

  it("refuses blank, negative, three decimals and zero; accepts paise", () => {
    expect(checkAmount("")).toEqual({ error: AMOUNT_ERROR });
    expect(checkAmount("-5")).toEqual({ error: AMOUNT_ERROR });
    expect(checkAmount("1.234")).toEqual({ error: AMOUNT_ERROR });
    expect(checkAmount("0")).toEqual({ error: ABOVE_ZERO });
    expect(checkAmount("10.5")).toEqual({ paise: 1050 });
  });
});
