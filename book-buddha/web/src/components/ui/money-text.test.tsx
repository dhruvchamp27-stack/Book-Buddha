// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MoneyText } from "./money-text.js";

afterEach(cleanup);

describe("MoneyText", () => {
  it("shows positives with Indian grouping and no rupee sign", () => {
    const { container } = render(<MoneyText paise={10228000} />);
    expect(container.textContent).toBe("1,02,280.00");
  });
  it("shows zero as 0.00", () => {
    expect(render(<MoneyText paise={0} />).container.textContent).toBe("0.00");
  });
  it("brackets a negative and gives screen readers 'minus'", () => {
    const { container } = render(<MoneyText paise={-125000} />);
    expect(container.querySelector("[aria-hidden]")?.textContent).toBe("(1,250.00)");
    expect(container.querySelector(".sr-only")?.textContent).toBe("minus 1,250.00");
  });
  it("adds the visible word Credit and an sr 'credit'", () => {
    const { container } = render(<MoneyText paise={-125000} credit />);
    expect(container.querySelector("[aria-hidden]")?.textContent).toBe("(1,250.00) Credit");
    expect(container.querySelector(".sr-only")?.textContent).toBe("1,250.00 credit");
  });
  it("does not add Credit to a positive", () => {
    expect(render(<MoneyText paise={5000} credit />).container.textContent).toBe("50.00");
  });
  it("withSign adds the rupee sign", () => {
    expect(render(<MoneyText paise={5000} withSign />).container.textContent).toBe("₹ 50.00");
  });
  it("null shows a dash with sr 'none'", () => {
    const { container } = render(<MoneyText paise={null} />);
    expect(container.querySelector("[aria-hidden]")?.textContent).toBe("—");
    expect(container.querySelector(".sr-only")?.textContent).toBe("none");
  });
});
