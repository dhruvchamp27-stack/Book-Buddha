/**
 * Slice 9.8c. Saved (custom) reports: `GET/POST /saved-reports`, `PATCH/DELETE /saved-reports/:id`.
 * The server stores the person's choices as opaque JSON (see database/saved-reports.ts). Wired in `buildApi`.
 */
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { createSavedReport, deleteSavedReport, listSavedReports, updateSavedReport } from "../database/saved-reports.js";
import type { AccountingRepository } from "../database/repository.js";
import { RequestValidationError } from "./error-envelope.js";

const id = z.string().trim().min(1);
const name = z.string().trim().min(1).max(80);
const choices = z.record(z.string(), z.unknown());

const listQuery = z.object({ companyId: id }).strict();
const createBody = z.object({ companyId: id, name, reportKey: z.string().regex(/^[a-z0-9-]{1,64}$/, "Use 1 to 64 lower-case letters, digits or hyphens."), choices }).strict();
const patchBody = z.object({ name: name.optional(), choices: choices.optional() }).strict();

function parse<T>(schema: z.ZodType<T>, raw: unknown): T {
  const result = schema.safeParse(raw ?? {});
  if (!result.success) throw new RequestValidationError(result.error.issues);
  return result.data;
}

export function registerSavedReportRoutes(app: FastifyInstance, context: { readonly repository: AccountingRepository }): void {
  const { repository } = context;
  app.get("/saved-reports", async (request) => {
    const { companyId } = parse(listQuery, request.query);
    return {
      reports: listSavedReports(repository, companyId).map((r) => ({
        id: r.id, name: r.name, reportKey: r.reportKey, choices: r.choices, createdAt: r.createdAt, updatedAt: r.updatedAt,
      })),
    };
  });
  app.post("/saved-reports", async (request, reply) => {
    const body = parse(createBody, request.body);
    return reply.code(201).send(createSavedReport(repository, body));
  });
  app.patch<{ Params: { id: string } }>("/saved-reports/:id", async (request) => {
    const body = parse(patchBody, request.body);
    return updateSavedReport(repository, request.params.id, {
      ...(body.name === undefined ? {} : { name: body.name }),
      ...(body.choices === undefined ? {} : { choices: body.choices }),
    });
  });
  app.delete<{ Params: { id: string } }>("/saved-reports/:id", async (request, reply) => {
    deleteSavedReport(repository, request.params.id);
    return reply.code(204).send();
  });
}
