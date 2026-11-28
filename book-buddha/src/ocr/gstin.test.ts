import { describe, expect, it } from "vitest";
import { gstinCheckCharacter, isValidGstin, readGstin } from "./gstin.js";

describe("GSTIN check character", () => {
  it.each(["08NOAPM1509I1ZS", "33AJLPG5189R1ZF", "19PXMCW5302M1Z3", "24AAACS1234B1Z6"])("%s is valid", (gstin) => {
    expect(isValidGstin(gstin)).toBe(true);
    expect(gstinCheckCharacter(gstin.slice(0, 14))).toBe(gstin[14]);
  });

  it("refuses a wrong check character, a wrong shape and a wrong length", () => {
    expect(isValidGstin("08NOAPM1509I1ZT")).toBe(false);
    expect(isValidGstin("08NOAPM1509I1XS")).toBe(false);
    expect(isValidGstin("08NOAPM1509I1Z")).toBe(false);
    expect(isValidGstin("")).toBe(false);
  });

  it("accepts lower case and spaces when reading", () => {
    expect(readGstin(" 33ajlpg5189r1zf ")).toEqual({ value: "33AJLPG5189R1ZF", valid: true, repaired: false });
  });
});

describe("repairing OCR look-alike misreads", () => {
  it("repairs 1 -> I where the pattern demands a letter (the Hindi bill)", () => {
    expect(readGstin("08NOAPM150911ZS")).toEqual({ value: "08NOAPM1509I1ZS", valid: true, repaired: true });
  });

  it("repairs look-alike letters (O, B, I) where the pattern demands digits", () => {
    expect(readGstin("O8NOAPM1509I1ZS")).toMatchObject({ value: "08NOAPM1509I1ZS", valid: true, repaired: true });
    expect(readGstin("33AJLPG51B9R1ZF")).toMatchObject({ value: "33AJLPG5189R1ZF", valid: true, repaired: true });
    expect(readGstin("33AJLPG5I89R1ZF")).toMatchObject({ value: "33AJLPG5189R1ZF", valid: true, repaired: true });
    expect(readGstin("19PXMCW53O2M1Z3")).toMatchObject({ value: "19PXMCW5302M1Z3", valid: true, repaired: true });
  });

  it("repairs a letter that was read as a digit (5 -> S, 0 -> O) in the PAN letters", () => {
    expect(readGstin("19PXMCW5302M1Z3")).toMatchObject({ valid: true, repaired: false });
    expect(readGstin("08N0APM1509I1ZS")).toMatchObject({ value: "08NOAPM1509I1ZS", valid: true, repaired: true });
  });

  it("tries look-alike swaps on the check character too, and accepts one only if the check then passes", () => {
    expect(readGstin("08NOAPM1509I1Z5")).toMatchObject({ value: "08NOAPM1509I1ZS", valid: true, repaired: true });
    expect(readGstin("27PXMFW3368K3Z0")).toMatchObject({ value: "27PXMFW3368K3ZO", valid: true, repaired: true });
    // A swap that does NOT make the check character right is never accepted.
    const result = readGstin("08NOAPM1509I1ZX");
    expect(result.valid).toBe(false);
    expect(result.repaired).toBe(false);
    expect(result.value).toBe("08NOAPM1509I1ZX");
  });

  it("returns an unrepairable read as it was, with a plain note", () => {
    const result = readGstin("99XXXXX0000X9Z9");
    expect(result.valid).toBe(false);
    expect(result.repaired).toBe(false);
    expect(result.value).toBe("99XXXXX0000X9Z9");
    expect(result.note).toBeTruthy();
    expect(readGstin("12345").note).toContain("15 characters");
  });
});
