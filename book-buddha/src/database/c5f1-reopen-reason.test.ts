import { describe, expect, it } from "vitest";
import { AccountingRepository } from "./repository.js";
import { buildApi } from "../api/server.js";
import { todayAt } from "./test-clock.js";

/** BF-6 (C5-F1): a reason is REQUIRED to reopen a locked financial year. */
function world(): { repository: AccountingRepository; businessId: string; yearId: string } {
  const repository = new AccountingRepository(":memory:", todayAt("2024-01-01"));
  const companyId = repository.createCompany({ name: "Co", accountingBasis: "ACCRUAL" });
  const businessId = repository.createBusiness({ companyId, name: "Business" });
  const yearId = repository.createFinancialYear({ businessId, startsOn: "2025-04-01", endsOn: "2026-03-31" });
  return { repository, businessId, yearId };
}

const statusOf = (w: ReturnType<typeof world>): string =>
  (w.repository.listFinancialYears(w.businessId)[0] as { status: string }).status;
const reopenEvents = (w: ReturnType<typeof world>): Array<{ reason: string | null }> =>
  w.repository.db
    .prepare("SELECT reason FROM audit_events WHERE action = 'FINANCIAL_YEAR_REOPENED'")
    .all() as Array<{ reason: string | null }>;

describe("C5-F1 reopening a locked year needs a reason", () => {
  it("refuses a reopen with no reason; the year stays locked and nothing is audited", () => {
    const w = world();
    try {
      w.repository.setFinancialYearLocked(w.yearId, true);
      expect(() => w.repository.setFinancialYearLocked(w.yearId, false)).toThrow("Say why you are reopening this financial year.");
      expect(statusOf(w)).toBe("LOCKED");
      expect(reopenEvents(w)).toHaveLength(0);
    } finally {
      w.repository.close();
    }
  });

  it("refuses a blank reason", () => {
    const w = world();
    try {
      w.repository.setFinancialYearLocked(w.yearId, true);
      expect(() => w.repository.setFinancialYearLocked(w.yearId, false, "   ")).toThrow(/Say why/);
      expect(statusOf(w)).toBe("LOCKED");
    } finally {
      w.repository.close();
    }
  });

  it("reopens with a reason and records it on the audit event", () => {
    const w = world();
    try {
      w.repository.setFinancialYearLocked(w.yearId, true);
      w.repository.setFinancialYearLocked(w.yearId, false, "Auditor asked for a correction");
      expect(statusOf(w)).toBe("OPEN");
      expect(reopenEvents(w)).toEqual([{ reason: "Auditor asked for a correction" }]);
    } finally {
      w.repository.close();
    }
  });

  it("locking needs no reason, and an already-open year reopens as a no-op", () => {
    const w = world();
    try {
      expect(() => w.repository.setFinancialYearLocked(w.yearId, false)).not.toThrow();
      expect(statusOf(w)).toBe("OPEN");
      expect(reopenEvents(w)).toHaveLength(0);
      expect(() => w.repository.setFinancialYearLocked(w.yearId, true)).not.toThrow();
      expect(statusOf(w)).toBe("LOCKED");
    } finally {
      w.repository.close();
    }
  });

  it("route: reopen without a reason is 400 with issues path [reason]; with a reason works", async () => {
    const w = world();
    const app = buildApi(w.repository, { __unsafeDisableAuthForTests: true });
    try {
      const url = `/financial-years/${w.yearId}/lock`;
      expect((await app.inject({ method: "POST", url, payload: { locked: true } })).statusCode).toBe(200);
      const refused = await app.inject({ method: "POST", url, payload: { locked: false } });
      expect(refused.statusCode).toBe(400);
      const body = refused.json<{ error: string; issues: Array<{ path: Array<string | number>; message: string }> }>();
      expect(body.issues[0]?.path).toEqual(["reason"]);
      expect(statusOf(w)).toBe("LOCKED");
      const ok = await app.inject({ method: "POST", url, payload: { locked: false, reason: "Auditor asked for a correction" } });
      expect(ok.statusCode).toBe(200);
      expect(statusOf(w)).toBe("OPEN");
    } finally {
      await app.close();
      w.repository.close();
    }
  });
});
