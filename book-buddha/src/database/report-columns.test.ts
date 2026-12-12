import { describe, expect, it } from "vitest";
import { basisPoints, comparisonAsAt, comparisonRange, listParam, periodRanges } from "./report-columns.js";

describe("9.8b report columns: pure helpers", () => {
  it("basis points are integer, half-up on the size, null for a zero divisor", () => {
    expect(basisPoints(13_850, 35_600)).toBe(3_890); // 3890.45
    expect(basisPoints(1, 8)).toBe(1_250);
    expect(basisPoints(1, 16)).toBe(625);
    expect(basisPoints(5, 20_000)).toBe(3); // 2.5 -> 3
    expect(basisPoints(-5, 20_000)).toBe(-3); // away from zero
    expect(basisPoints(5, -20_000)).toBe(-3);
    expect(basisPoints(-5, -20_000)).toBe(3);
    expect(basisPoints(0, 100)).toBe(0);
    expect(Object.is(basisPoints(0, -100), 0)).toBe(true);
    expect(basisPoints(10, 0)).toBeNull();
    // A figure whose x10,000 is past 2^53 stays exact.
    expect(basisPoints(900_000_000_000_001, 900_000_000_000_001)).toBe(10_000);
  });

  it("quarters are Indian financial-year quarters, clipped to the dates asked for", () => {
    expect(periodRanges("2025-01-01", "2025-12-31", "quarter").map((p) => [p.label, p.fromDate, p.toDate])).toEqual([
      ["Q4 FY 2024-25", "2025-01-01", "2025-03-31"], ["Q1 FY 2025-26", "2025-04-01", "2025-06-30"],
      ["Q2 FY 2025-26", "2025-07-01", "2025-09-30"], ["Q3 FY 2025-26", "2025-10-01", "2025-12-31"],
    ]);
    expect(periodRanges("2025-05-15", "2025-08-10", "quarter").map((p) => [p.fromDate, p.toDate])).toEqual([["2025-05-15", "2025-06-30"], ["2025-07-01", "2025-08-10"]]);
    expect(periodRanges("2025-03-15", "2025-04-02", "year").map((p) => [p.label, p.fromDate, p.toDate])).toEqual([
      ["FY 2024-25", "2025-03-15", "2025-03-31"], ["FY 2025-26", "2025-04-01", "2025-04-02"],
    ]);
    expect(periodRanges("2024-01-31", "2024-03-01", "month").map((p) => p.key)).toEqual(["month:2024-01", "month:2024-02", "month:2024-03"]);
    expect(() => periodRanges("2000-01-01", "2025-12-31", "month")).toThrow(/more than 60 columns/);
  });

  it("previous period: whole months shift by months, other ranges by days; previous year clamps 29 Feb", () => {
    expect(comparisonRange("2025-10-01", "2025-10-31", "previous-period")).toMatchObject({ fromDate: "2025-09-01", toDate: "2025-09-30" });
    expect(comparisonRange("2025-04-01", "2025-06-30", "previous-period")).toMatchObject({ fromDate: "2025-01-01", toDate: "2025-03-31" });
    expect(comparisonRange("2025-01-01", "2025-01-31", "previous-period")).toMatchObject({ fromDate: "2024-12-01", toDate: "2024-12-31" });
    expect(comparisonRange("2025-10-08", "2025-10-14", "previous-period")).toMatchObject({ fromDate: "2025-10-01", toDate: "2025-10-07" });
    expect(comparisonRange("2024-02-01", "2024-02-29", "previous-year")).toMatchObject({ fromDate: "2023-02-01", toDate: "2023-02-28" });
    expect(comparisonRange("2026-02-10", "2026-02-20", "ytd")).toMatchObject({ fromDate: "2025-04-01", toDate: "2026-02-20" });
    expect(comparisonRange("2026-02-10", "2026-02-20", "previous-ytd")).toMatchObject({ fromDate: "2024-04-01", toDate: "2025-02-20" });
    expect(comparisonAsAt("2025-10-31", "previous-period").asAtDate).toBe("2025-09-30");
    expect(comparisonAsAt("2025-10-15", "previous-period").asAtDate).toBe("2025-09-15");
    expect(comparisonAsAt("2025-10-31", "previous-year").asAtDate).toBe("2024-10-31");
  });

  it("list parameters: repeated or comma separated, trimmed, de-duplicated", () => {
    expect(listParam(undefined)).toBeUndefined();
    expect(listParam("")).toBeUndefined();
    expect(listParam("A, B,A")).toEqual(["A", "B"]);
    expect(listParam(["A", "B,C"])).toEqual(["A", "B", "C"]);
  });
});
