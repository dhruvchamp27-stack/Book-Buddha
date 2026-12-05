import { describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { barcodeWarnings } from "./barcode.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/** BF-8 (E2-F1): an ISBN-10 with a wrong check digit is saved as typed, with a warning. */

const MESSAGE = "This looks like an ISBN-10 but its check digit does not match. Check it against the book. You can still save it.";

function world() {
  const repository = new AccountingRepository(":memory:", todayAt("2026-05-20"));
  const companyId = repository.createCompany({ name: "Co" });
  return { repository, companyId, app: buildApi(repository, { __unsafeDisableAuthForTests: true }) };
}

describe("barcodeWarnings", () => {
  it("is silent for a valid ISBN-10, with or without hyphens and with a lower-case x", () => {
    expect(barcodeWarnings("0-306-40615-2")).toEqual([]);
    expect(barcodeWarnings("080442957x")).toEqual([]);
    expect(barcodeWarnings("0 8044 2957 X")).toEqual([]);
  });
  it("warns once for an ISBN-10-shaped code with a bad check digit", () => {
    expect(barcodeWarnings("0-306-40615-3")).toEqual([{ code: "ISBN10_BAD_CHECK_DIGIT", message: MESSAGE }]);
  });
  it("is silent for a 9-digit code, an EAN-13, an in-house code and a blank", () => {
    expect(barcodeWarnings("030640615")).toEqual([]);
    expect(barcodeWarnings("9780306406157")).toEqual([]);
    expect(barcodeWarnings("ABC1234567")).toEqual([]);
    expect(barcodeWarnings("  ")).toEqual([]);
  });
  it("warns for a plain 10-digit in-house code (documented false positive)", () => {
    expect(barcodeWarnings("1234567890")).toHaveLength(1);
  });
});

describe("POST /items and PATCH /items/:id", () => {
  it("valid ISBN-10: 201 {id} with no warnings key, stored as the ISBN-13", async () => {
    const w = world();
    const res = await w.app.inject({ method: "POST", url: "/items", payload: { companyId: w.companyId, name: "Atlas", unit: "each", barcode: "0-306-40615-2" } });
    expect(res.statusCode).toBe(201);
    const body = res.json<{ id: string; warnings?: unknown }>();
    expect(Object.keys(body)).toEqual(["id"]);
    expect(w.repository.getItem(body.id).barcode).toBe("9780306406157");
  });
  it("bad check digit: 201 {id, warnings}, item saved as typed", async () => {
    const w = world();
    const res = await w.app.inject({ method: "POST", url: "/items", payload: { companyId: w.companyId, name: "Atlas", unit: "each", barcode: "0-306-40615-3" } });
    expect(res.statusCode).toBe(201);
    const body = res.json<{ id: string; warnings: unknown }>();
    expect(body.warnings).toEqual([{ code: "ISBN10_BAD_CHECK_DIGIT", message: MESSAGE }]);
    expect(w.repository.getItem(body.id).barcode).toBe("0306406153");
  });
  it("no barcode in the body: no warnings key", async () => {
    const w = world();
    const res = await w.app.inject({ method: "POST", url: "/items", payload: { companyId: w.companyId, name: "Plain", unit: "each" } });
    expect(Object.keys(res.json())).toEqual(["id"]);
  });
  it("PATCH with a bad digit: 200 {ok:true, warnings}; a valid one or null: exactly {ok:true}", async () => {
    const w = world();
    const id = w.repository.createItem({ companyId: w.companyId, name: "Atlas", unit: "each" });
    const bad = await w.app.inject({ method: "PATCH", url: `/items/${id}`, payload: { barcode: "0306406153" } });
    expect(bad.statusCode).toBe(200);
    expect(bad.json()).toEqual({ ok: true, warnings: [{ code: "ISBN10_BAD_CHECK_DIGIT", message: MESSAGE }] });
    expect(w.repository.getItem(id).barcode).toBe("0306406153");
    const good = await w.app.inject({ method: "PATCH", url: `/items/${id}`, payload: { barcode: "0306406152" } });
    expect(good.json()).toEqual({ ok: true });
    const cleared = await w.app.inject({ method: "PATCH", url: `/items/${id}`, payload: { barcode: null } });
    expect(cleared.json()).toEqual({ ok: true });
    const other = await w.app.inject({ method: "PATCH", url: `/items/${id}`, payload: { name: "Renamed" } });
    expect(other.json()).toEqual({ ok: true });
  });
});
