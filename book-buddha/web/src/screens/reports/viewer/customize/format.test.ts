// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { DEFAULT_FORMAT, clearSection, emptyCellText, formatReportMoney, isDefaultFormat, loadFormat, parseFormat, saveFormat, type ReportFormat } from "./format.js";

const f = (patch: Partial<ReportFormat> = {}): ReportFormat => ({ ...DEFAULT_FORMAT, ...patch });

describe("formatReportMoney", () => {
  it("keeps the standard look by default: grouping, two places, brackets, sign only when asked", () => {
    expect(formatReportMoney(10228000, f())).toBe("1,02,280.00");
    expect(formatReportMoney(10228000, f(), { withSign: true })).toBe("₹ 1,02,280.00");
    expect(formatReportMoney(-125000, f(), { withSign: true })).toBe("₹ (1,250.00)");
  });

  it("divides by 1000 only for display, keeping two places", () => {
    expect(formatReportMoney(10228000, f({ divideBy1000: true }))).toBe("102.28");
    expect(formatReportMoney(123456789, f({ divideBy1000: true }))).toBe("1,234.57");
  });

  it("rounds to whole rupees (half up), with or without the divide", () => {
    expect(formatReportMoney(12350, f({ decimals: "whole" }))).toBe("124");
    expect(formatReportMoney(12349, f({ decimals: "whole" }))).toBe("123");
    expect(formatReportMoney(123456700, f({ decimals: "whole", divideBy1000: true }))).toBe("1,235");
  });

  it("drops the rupee sign when told to", () => {
    expect(formatReportMoney(500000, f({ showRupeeSign: false }), { withSign: true })).toBe("5,000.00");
  });

  it("writes negatives three ways", () => {
    expect(formatReportMoney(-10000, f({ negativeStyle: "minus" }))).toBe("-100.00");
    expect(formatReportMoney(-10000, f({ negativeStyle: "brackets" }))).toBe("(100.00)");
    expect(formatReportMoney(-10000, f({ negativeStyle: "trailing" }))).toBe("100.00-");
  });

  it("never shows a negative zero after rounding", () => {
    expect(formatReportMoney(-40, f({ decimals: "whole" }))).toBe("0");
    expect(formatReportMoney(0, f())).toBe("0.00");
  });

  it("empty cells are a dash or blank", () => {
    expect(emptyCellText(f())).toBe("—");
    expect(emptyCellText(f({ emptyCells: "blank" }))).toBe("");
    expect(formatReportMoney(Number.NaN, f({ emptyCells: "blank" }))).toBe("");
  });
});

describe("kept settings", () => {
  it("round-trips, ignores junk, and removes the entry when back at the defaults", () => {
    localStorage.clear();
    saveFormat("profit-and-loss", f({ divideBy1000: true, sectionTitles: { income: "Sales and other" } }));
    expect(localStorage.getItem("bb.reports.customize.profit-and-loss")).not.toBeNull();
    expect(loadFormat("profit-and-loss").sectionTitles).toEqual({ income: "Sales and other" });
    expect(loadFormat("balance-sheet")).toEqual(DEFAULT_FORMAT);
    localStorage.setItem("bb.reports.customize.x", "{not json");
    expect(loadFormat("x")).toEqual(DEFAULT_FORMAT);
    expect(parseFormat({ gridlines: "wild", bandedRows: true }).gridlines).toBe("light");
    saveFormat("profit-and-loss", DEFAULT_FORMAT);
    expect(localStorage.getItem("bb.reports.customize.profit-and-loss")).toBeNull();
  });

  it("clearSection resets only that section; blank titles do not count as a change", () => {
    const changed = f({ divideBy1000: true, negativeRed: true, bandedRows: true });
    const cleared = clearSection(changed, "numberFormat");
    expect(cleared.divideBy1000).toBe(false);
    expect(cleared.bandedRows).toBe(true);
    expect(isDefaultFormat(f({ sectionTitles: { income: "  " } }))).toBe(true);
    expect(isDefaultFormat(f({ gridlines: "full" }))).toBe(false);
  });
});
