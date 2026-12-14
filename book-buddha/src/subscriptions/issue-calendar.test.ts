import { describe, expect, it } from "vitest";
import { dueIssues, issueDates } from "./issue-calendar.js";

describe("issueDates", () => {
  it("monthly Apr 2026 to Mar 2027 gives 12 issues", () => {
    const dates = issueDates("2026-04-01", "2027-03-31", "MONTHLY");
    expect(dates).toHaveLength(12);
    expect(dates[0]).toBe("2026-04-01");
    expect(dates[11]).toBe("2027-03-01");
  });

  it("weekly 1-30 Apr 2026 gives 5 issues", () => {
    expect(issueDates("2026-04-01", "2026-04-30", "WEEKLY")).toEqual([
      "2026-04-01", "2026-04-08", "2026-04-15", "2026-04-22", "2026-04-29",
    ]);
  });

  it("fortnightly 1-30 Apr 2026 gives 3 issues", () => {
    expect(issueDates("2026-04-01", "2026-04-30", "FORTNIGHTLY")).toEqual([
      "2026-04-01", "2026-04-15", "2026-04-29",
    ]);
  });

  it("quarterly Apr 2026 to Mar 2027 gives 4 issues", () => {
    expect(issueDates("2026-04-01", "2027-03-31", "QUARTERLY")).toEqual([
      "2026-04-01", "2026-07-01", "2026-10-01", "2027-01-01",
    ]);
  });

  it("monthly from the 31st clamps to month end but keeps the start day", () => {
    expect(issueDates("2026-01-31", "2026-03-31", "MONTHLY")).toEqual([
      "2026-01-31", "2026-02-28", "2026-03-31",
    ]);
  });

  it("includes the end date when it falls on an issue date", () => {
    expect(issueDates("2026-04-01", "2026-04-08", "WEEKLY")).toEqual(["2026-04-01", "2026-04-08"]);
  });

  it("quarterly from the 31st keeps the start day", () => {
    expect(issueDates("2026-01-31", "2026-10-31", "QUARTERLY")).toEqual([
      "2026-01-31", "2026-04-30", "2026-07-31", "2026-10-31",
    ]);
  });

  it("leap year February clamps to 29", () => {
    expect(issueDates("2028-01-31", "2028-02-29", "MONTHLY")).toEqual(["2028-01-31", "2028-02-29"]);
  });

  it("start equal to end gives one issue", () => {
    expect(issueDates("2026-04-01", "2026-04-01", "MONTHLY")).toEqual(["2026-04-01"]);
  });

  it("refuses an invalid date", () => {
    expect(() => issueDates("2026-02-30", "2026-03-31", "MONTHLY")).toThrow(/valid date/i);
    expect(() => issueDates("2026-01-01", "nope", "MONTHLY")).toThrow(/valid date/i);
  });

  it("refuses an end before the start", () => {
    expect(() => issueDates("2026-04-02", "2026-04-01", "WEEKLY")).toThrow(/before/i);
  });
});

describe("dueIssues", () => {
  it("period crossing 31 March: Jul 2026-Jun 2027 monthly as of 15 Apr 2027 is 10", () => {
    expect(dueIssues("2027-04-15", "2026-07-01", "2027-06-30", "MONTHLY", 12, 0)).toBe(10);
  });

  it("is capped by the issues on the line (edited 10 of 12)", () => {
    expect(dueIssues("2027-03-31", "2026-04-01", "2027-03-31", "MONTHLY", 10, 0)).toBe(10);
  });

  it("is 0 before the first issue date", () => {
    expect(dueIssues("2026-03-31", "2026-04-01", "2027-03-31", "MONTHLY", 12, 0)).toBe(0);
  });

  it("without frequency: delivered until period end", () => {
    expect(dueIssues("2026-06-01", "2026-04-01", "2027-03-31", null, 12, 3)).toBe(3);
    expect(dueIssues("2027-03-31", "2026-04-01", "2027-03-31", null, 12, 3)).toBe(12);
  });

  it("without frequency: ordered once as-of is after the end", () => {
    expect(dueIssues("2027-04-01", "2026-04-01", "2027-03-31", null, 12, 3)).toBe(12);
  });

  it("refuses an invalid as-of date", () => {
    expect(() => dueIssues("bad", "2026-04-01", "2027-03-31", "MONTHLY", 12, 0)).toThrow(/valid date/i);
  });
});
