import { describe, expect, it } from "vitest";
import { amountInWords } from "./amount-in-words.js";

describe("amountInWords", () => {
  const cases: Array<[number, string]> = [
    [2000000, "Rupees Twenty Thousand Only"],
    [123500, "Rupees One Thousand Two Hundred Thirty Five Only"],
    [10000000, "Rupees One Lakh Only"],
    [100000000, "Rupees Ten Lakh Only"],
    [1000000000, "Rupees One Crore Only"],
    [
      1234567850,
      "Rupees One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight and Paise Fifty Only",
    ],
    [100, "Rupees One Only"],
    [1, "Rupees Zero and Paise One Only"],
    [1999, "Rupees Nineteen and Paise Ninety Nine Only"],
    [10500, "Rupees One Hundred Five Only"],
    [1100000, "Rupees Eleven Thousand Only"],
    [
      9999999999,
      "Rupees Nine Crore Ninety Nine Lakh Ninety Nine Thousand Nine Hundred Ninety Nine and Paise Ninety Nine Only",
    ],
    [100000000000, "Rupees One Hundred Crore Only"],
    [1000000000000, "Rupees One Thousand Crore Only"],
    [0, "Rupees Zero Only"],
    [50, "Rupees Zero and Paise Fifty Only"],
    // alternating zeros
    [1010101000, "Rupees One Crore One Lakh One Thousand Ten Only"],
    [101010101 * 100, "Rupees Ten Crore Ten Lakh Ten Thousand One Hundred One Only"],
    [70000500 * 100, "Rupees Seven Crore Five Hundred Only"],
    // very large crore counts spelled in the same system
    [
      123456 * 10_000_000 * 100,
      "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six Crore Only",
    ],
  ];

  it.each(cases)("%i paise", (paise, words) => {
    expect(amountInWords(paise)).toBe(words);
  });

  it("spells the teens 11 to 19", () => {
    const teens = ["Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
    teens.forEach((word, i) => {
      expect(amountInWords((11 + i) * 100)).toBe(`Rupees ${word} Only`);
    });
  });

  it("spells the round tens 20 to 90", () => {
    const tens = ["Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
    tens.forEach((word, i) => {
      expect(amountInWords((20 + i * 10) * 100)).toBe(`Rupees ${word} Only`);
    });
  });

  it("handles the largest safe amount", () => {
    const text = amountInWords(Number.MAX_SAFE_INTEGER);
    expect(text.startsWith("Rupees ")).toBe(true);
    expect(text.endsWith("and Paise Ninety One Only")).toBe(true);
    expect(text).toContain("Crore");
  });

  it("refuses amounts it cannot write", () => {
    expect(() => amountInWords(-1)).toThrow(RangeError);
    expect(() => amountInWords(1.5)).toThrow(RangeError);
    expect(() => amountInWords(Number.NaN)).toThrow(RangeError);
    expect(() => amountInWords(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    expect(() => amountInWords(Number.MAX_SAFE_INTEGER + 1)).toThrow(RangeError);
  });
});
