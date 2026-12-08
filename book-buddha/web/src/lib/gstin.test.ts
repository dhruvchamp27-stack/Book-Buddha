import { describe, expect, it } from "vitest";
import { gstStateName } from "./gstin.js";

describe("gstStateName", () => {
  it("names the state from the first two digits", () => {
    expect(gstStateName("24ABCDE1234F1Z5")).toBe("Gujarat");
    expect(gstStateName("27ABCDE1234F1Z5")).toBe("Maharashtra");
    expect(gstStateName("26")).toBe("Dadra and Nagar Haveli and Daman and Diu");
    expect(gstStateName("97")).toBe("Other Territory");
  });
  it("returns null for unknown codes, short or empty input", () => {
    expect(gstStateName("")).toBeNull();
    expect(gstStateName("2")).toBeNull();
    expect(gstStateName("25ABCDE1234F1Z5")).toBeNull();
    expect(gstStateName("00")).toBeNull();
    expect(gstStateName("AB")).toBeNull();
    expect(gstStateName("toString")).toBeNull();
  });
});
