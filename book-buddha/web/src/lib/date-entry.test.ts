import { describe, expect, it } from "vitest";
import { formatDateShort, parseDateEntry } from "./date-entry.js";

const TODAY = "2025-10-22";

describe("parseDateEntry", () => {
  const ok: Array<[string, string]> = [
    ["22/10/25", "2025-10-22"],
    ["22/10/2025", "2025-10-22"],
    ["1/2/25", "2025-02-01"],
    ["5/3", "2025-03-05"],
    ["221025", "2025-10-22"],
    ["22102025", "2025-10-22"],
    ["2210", "2025-10-22"],
    ["22-10-25", "2025-10-22"],
    ["22.10.25", "2025-10-22"],
    [" 22 / 10 / 25 ", "2025-10-22"],
    ["t", "2025-10-22"],
    ["T", "2025-10-22"],
    ["m", "2025-10-01"],
    ["M", "2025-10-01"],
    ["01/01/00", "2000-01-01"],
    ["29/02/24", "2024-02-29"],
    ["29/02/2000", "2000-02-29"],
  ];
  it.each(ok)("reads %s as %s", (text, iso) => {
    expect(parseDateEntry(text, TODAY, 2025)).toBe(iso);
  });

  const bad = ["", "abc", "29/02/25", "31/04/25", "32/01/25", "0/1/25", "1/13/25", "22/10/2", "22/10/20255", "123", "1/2/3/4", "tt", "29/02/1900"];
  it.each(bad)("rejects %j", (text) => {
    expect(parseDateEntry(text, TODAY)).toBeNull();
  });

  it("a date typed without a year takes the given calendar year, not the app's today (S50-4)", () => {
    expect(parseDateEntry("3112", "2025-10-31", 2026)).toBe("2026-12-31");
    expect(parseDateEntry("31/12", "2025-10-31", 2026)).toBe("2026-12-31");
    expect(parseDateEntry("311226", "2025-10-31", 2026)).toBe("2026-12-31");
    expect(parseDateEntry("t", "2025-10-31", 2026)).toBe("2025-10-31");
  });

  it("by default the missing year is this calendar year on the computer", () => {
    expect(parseDateEntry("0101", "2025-10-31")).toBe(`${new Date().getFullYear()}-01-01`);
  });
});

describe("formatDateShort", () => {
  it("formats DD/MM/YY and gives empty for blanks", () => {
    expect(formatDateShort("2025-10-02")).toBe("02/10/25");
    expect(formatDateShort("")).toBe("");
    expect(formatDateShort(null)).toBe("");
  });
});
