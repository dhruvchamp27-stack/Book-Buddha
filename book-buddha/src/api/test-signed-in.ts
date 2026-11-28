import { auditActor } from "../database/audit-log.js";
import type { AccountingRepository } from "../database/repository.js";

/**
 * Test helper for FIX-4 #17 ("No sign-in = no entry, ever"). Once `buildApi` runs with auth on,
 * the database refuses any write with no signed-in user. A test that seeds data straight through
 * the repository (rather than through a route) uses this view, so each seed write is recorded
 * against the test's signed-in user exactly as a route would record it.
 */
export function signedInRepository(repository: AccountingRepository, userId: string): AccountingRepository {
  return new Proxy(repository, {
    get(target, property) {
      const value = Reflect.get(target, property) as unknown;
      if (typeof value !== "function") return value;
      return (...args: unknown[]) => auditActor.run(userId, () => (value as (...a: unknown[]) => unknown).apply(target, args));
    },
  });
}
