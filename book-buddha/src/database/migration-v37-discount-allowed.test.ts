import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrations, runMigrations } from "./migrations.js";
import { applyDiscountAllowedSchema } from "./discount-allowed-schema.js";
import { V37_ADDED_ACCOUNTS } from "./chart-accounts-schema.js";

/** v37 (S20-1(4), S21-2..4): the "Discount Allowed" EXPENSE account for customer settlement discounts. */
const at = (version: number) => migrations.filter((m) => m.version <= version);

let db: Database.Database;
beforeEach(() => { db = new Database(":memory:"); });
afterEach(() => db.close());

const row = () =>
  db.prepare("SELECT code, company_id, name, type, role, parent_code, active FROM chart_accounts WHERE code = 'DISCOUNT_ALLOWED'").all();

describe("v37 discount allowed", () => {
  it("has a frozen list of exactly DISCOUNT_ALLOWED (EXPENSE)", () => {
    expect(V37_ADDED_ACCOUNTS).toEqual([{ code: "DISCOUNT_ALLOWED", name: "Discount Allowed", type: "EXPENSE" }]);
  });

  it("is absent at v36 and seeded once by v37", () => {
    runMigrations(db, at(36));
    expect(row()).toEqual([]);
    expect(runMigrations(db, at(37))).toEqual([37]);
    expect(row()).toEqual([
      { code: "DISCOUNT_ALLOWED", company_id: null, name: "Discount Allowed", type: "EXPENSE", role: null, parent_code: null, active: 1 },
    ]);
  });

  it("re-running is a no-op", () => {
    runMigrations(db, at(37));
    const before = db.prepare("SELECT * FROM chart_accounts ORDER BY code").all();
    applyDiscountAllowedSchema(db);
    expect(db.prepare("SELECT * FROM chart_accounts ORDER BY code").all()).toEqual(before);
    expect(runMigrations(db, at(37))).toEqual([]);
    expect(row()).toHaveLength(1);
  });
});
