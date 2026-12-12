/**
 * HTTP for the Home screen (slice 11.0). Read-only: writes nothing, not even an audit event.
 *
 *   GET /dashboard?businessId=&profitPeriod=this-month|last-month|this-fy
 *
 * Kept out of `server.ts`; the orchestrator wires `registerDashboardRoutes(app, { repository })`.
 * Bad input is a `RepositoryValidationError`, which the server's error handler maps to 400.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { RepositoryValidationError, type AccountingRepository } from "../database/repository.js";
import { PROFIT_PERIODS, buildDashboard } from "../database/dashboard.js";

export interface DashboardRoutesContext {
  readonly repository: AccountingRepository;
}

const query = z.object({
  businessId: z.string().trim().min(1).optional(),
  profitPeriod: z.enum(PROFIT_PERIODS).optional(),
}).strict();

export function registerDashboardRoutes(app: FastifyInstance, context: DashboardRoutesContext): void {
  app.get("/dashboard", async (request) => {
    // Parsed here, outside the per-section try/catch, so a bad query is a 400 and not a failed card.
    const parsed = query.safeParse(request.query ?? {});
    if (!parsed.success) {
      throw new RepositoryValidationError(parsed.error.issues.map((i) => `${i.path.join(".") || "query"}: ${i.message}`).join("; "));
    }
    return buildDashboard(context.repository, parsed.data);
  });
}
