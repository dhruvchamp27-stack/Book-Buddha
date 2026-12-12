/**
 * Slice 9.8b. `GET /reports/profit-and-loss/columns`, `/reports/balance-sheet/columns` and
 * `/reports/trial-balance/columns`: the statements with "Display columns by", "Compare to", % columns and
 * "Filter by". Read-only; every figure comes from the plain report's own method (see database/report-columns.ts).
 * The plain routes in server.ts are untouched.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  AS_AT_COLUMNS_BY, AS_AT_COMPARE, PERCENT_MODES, PNL_COLUMNS_BY, PNL_COMPARE,
  getBalanceSheetColumns, getProfitAndLossColumns, getTrialBalanceColumns, listParam,
} from "../database/report-columns.js";
import { RepositoryValidationError, type AccountingRepository } from "../database/repository.js";

const id = z.string().trim().min(1);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date written as YYYY-MM-DD.");
/** `?account=A&account=B` arrives as an array, `?account=A,B` as one string. */
const list = z.union([z.string(), z.array(z.string())]);
const oneOf = <T extends readonly [string, ...string[]]>(values: T) => z.enum(values, { message: `Choose one of: ${values.join(", ")}.` });

const pnlQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  fromDate: date.optional(),
  toDate: date.optional(),
  basis: z.enum(["CASH", "ACCRUAL"]).optional(),
  columnsBy: oneOf(PNL_COLUMNS_BY).optional(),
  compare: oneOf(PNL_COMPARE).optional(),
  percent: oneOf(PERCENT_MODES).optional(),
  account: list.optional(),
  accountType: list.optional(),
  customerId: id.optional(),
  supplierId: id.optional(),
  itemId: id.optional(),
}).strict();

const balanceSheetQuery = z.object({
  businessId: id.optional(),
  projectId: id.optional(),
  asAtDate: date.optional(),
  columnsBy: oneOf(AS_AT_COLUMNS_BY).optional(),
  compare: oneOf(AS_AT_COMPARE).optional(),
}).strict();

function parse<S extends z.ZodTypeAny>(schema: S, raw: unknown): z.infer<S> {
  const parsed = schema.safeParse(raw ?? {});
  if (!parsed.success) {
    throw new RepositoryValidationError(parsed.error.issues.map((i) => `${i.path.join(".") || "query"}: ${i.message}`).join("; "));
  }
  return parsed.data;
}

/** Drops undefined keys (the strict optional-property setting forbids passing them on). */
const defined = <T extends object>(value: T): { [K in keyof T]?: Exclude<T[K], undefined> } =>
  Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as { [K in keyof T]?: Exclude<T[K], undefined> };

export function registerReportColumnsRoutes(app: FastifyInstance, context: { readonly repository: AccountingRepository }): void {
  const { repository } = context;
  app.get("/reports/profit-and-loss/columns", async (request) => {
    const q = parse(pnlQuery, request.query);
    const account = listParam(q.account);
    const accountType = listParam(q.accountType);
    return getProfitAndLossColumns(repository, defined({ ...q, account, accountType }));
  });
  app.get("/reports/balance-sheet/columns", async (request) =>
    getBalanceSheetColumns(repository, defined(parse(balanceSheetQuery, request.query))));
  app.get("/reports/trial-balance/columns", async (request) =>
    getTrialBalanceColumns(repository, defined(parse(balanceSheetQuery, request.query))));
}
