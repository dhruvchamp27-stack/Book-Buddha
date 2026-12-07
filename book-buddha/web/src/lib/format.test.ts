import { describe, expect, it } from "vitest";
import { formatDate, formatRupees, parseRupees } from "./format.js";

describe("formatRupees", () => {
  it("formats paise in Indian grouping", () => {
    expect(formatRupees(100000)).toBe("1,000.00");
    expect(formatRupees(10228000)).toBe("1,02,280.00");
    expect(formatRupees(5)).toBe("0.05");
    expect(formatRupees(0)).toBe("0.00");
    expect(formatRupees(-500000)).toBe("-5,000.00");
  });
  it("uses integer arithmetic and guards non-integers", () => {
    expect(formatRupees(900719925474099)).toBe("90,07,19,92,54,740.99");
    expect(formatRupees(-123456789)).toBe("-12,34,567.89");
    expect(formatRupees(1)).toBe("0.01");
    expect(formatRupees(-5)).toBe("-0.05");
    expect(formatRupees(12.5)).toBe("—");
    expect(formatRupees(Number.MAX_SAFE_INTEGER + 2)).toBe("—");
    expect(formatRupees(Number.NaN)).toBe("—");
  });
  it("shows a dash for missing", () => {
    expect(formatRupees(null)).toBe("—");
    expect(formatRupees(undefined)).toBe("—");
  });
});

describe("parseRupees", () => {
  it("turns typed rupees into exact paise", () => {
    expect(parseRupees("10.5")).toBe(1050);
    expect(parseRupees("0.07")).toBe(7);
    expect(parseRupees("10")).toBe(1000);
    expect(parseRupees("0")).toBe(0);
    expect(parseRupees("1.15")).toBe(115);
    expect(parseRupees("19.99")).toBe(1999);
    expect(parseRupees("1,234.50")).toBe(123450);
    expect(parseRupees("12,34,567.89")).toBe(123456789);
    expect(parseRupees("1,234,567")).toBe(123456700);
    expect(parseRupees("  12.3  ")).toBe(1230);
  });
  it("refuses what is not a valid amount", () => {
    for (const bad of ["", "   ", "-5", "-0.50", "1.234", "abc", "12abc", "1.2.3", "1,2", ",100", "10.", ".5", "₹10", "1e3"]) {
      expect(parseRupees(bad), bad).toBeNull();
    }
  });
  it("refuses an amount too large to hold exactly", () => {
    expect(parseRupees("99999999999999999999")).toBeNull();
  });
});

describe("formatDate", () => {
  it("formats ISO as DD/MM/YYYY", () => {
    expect(formatDate("2025-10-31")).toBe("31/10/2025");
    expect(formatDate("2025-10-31T08:00:00.000Z")).toBe("31/10/2025");
  });
  it("shows a dash for empty", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
    expect(formatDate("")).toBe("—");
  });
});
