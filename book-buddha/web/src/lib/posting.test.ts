import { describe, expect, it } from "vitest";
import { ApiError } from "./api.js";
import { confirmNeedsOf } from "./posting.js";

const confirm = (details: Record<string, unknown>) => new ApiError(400, "Confirm", "CONFIRMATION_REQUIRED", details);

describe("confirmNeedsOf", () => {
  it("reads one need", () => {
    expect(confirmNeedsOf(confirm({ needs: ["BACKDATED_MONTH"] }))).toEqual({ needs: ["BACKDATED_MONTH"] });
  });
  it("reads both needs and the opening date", () => {
    expect(confirmNeedsOf(confirm({ needs: ["BACKDATED_MONTH", "BEFORE_OPENING"], openingDate: "2025-04-01" }))).toEqual({
      needs: ["BACKDATED_MONTH", "BEFORE_OPENING"],
      openingDate: "2025-04-01",
    });
  });
  it("ignores unknown needs and returns null when none are known", () => {
    expect(confirmNeedsOf(confirm({ needs: ["BEFORE_OPENING", "SOMETHING"] }))).toEqual({ needs: ["BEFORE_OPENING"] });
    expect(confirmNeedsOf(confirm({ needs: ["SOMETHING"] }))).toBeNull();
    expect(confirmNeedsOf(confirm({}))).toBeNull();
  });
  it("returns null for other errors and non-errors", () => {
    expect(confirmNeedsOf(new ApiError(400, "bad", "VALIDATION", { needs: ["BACKDATED_MONTH"] }))).toBeNull();
    expect(confirmNeedsOf(new Error("x"))).toBeNull();
    expect(confirmNeedsOf(null)).toBeNull();
  });
});
