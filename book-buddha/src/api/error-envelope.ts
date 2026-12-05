import type { z } from "zod";
import { AccountingError } from "../accounting/engine.js";
import { AuthenticationError } from "../database/repository.js";
import { RepositoryNotFoundError, RepositoryValidationError } from "../database/errors.js";

/**
 * DEF-1 / DEF-2: the ONE place that turns anything a route throws into an HTTP status and a body.
 * buildApi's error handler uses it, and so should any bare Fastify app a test builds, so tests and
 * production cannot drift.
 *
 * The body is always `{ error, code, issues?, details? }`. `error` is a plain-English string and is
 * all an older client needs; `code` lets the screen decide what to do without parsing text.
 */
export type ErrorCode = "VALIDATION" | "NOT_FOUND" | "AUTH" | "CONFIRMATION_REQUIRED" | "BAD_REQUEST" | "INTERNAL";

export interface ErrorEnvelope {
  readonly error: string;
  readonly code: ErrorCode;
  readonly issues?: ReadonlyArray<{ readonly path: ReadonlyArray<string | number>; readonly message: string }>;
  readonly details?: Readonly<Record<string, unknown>>;
}

export interface MappedError {
  readonly status: number;
  readonly body: ErrorEnvelope;
}

/** A request body that failed its schema. Carries the zod issues so the screen can mark each field. */
export class RequestValidationError extends Error {
  public readonly issues: readonly z.core.$ZodIssue[];

  public constructor(issues: readonly z.core.$ZodIssue[]) {
    super("Request validation failed.");
    this.name = "RequestValidationError";
    this.issues = issues;
  }
}

const KNOWN_CODES: ReadonlySet<string> = new Set<ErrorCode>(["VALIDATION", "NOT_FOUND", "AUTH", "CONFIRMATION_REQUIRED", "BAD_REQUEST", "INTERNAL"]);

/** Plain-English wording for Fastify's own failures, by its error code. Anything else passes through. */
const FASTIFY_MESSAGES: Readonly<Record<string, string>> = {
  FST_ERR_CTP_INVALID_JSON_BODY: "The request body is not valid JSON.",
  FST_ERR_CTP_EMPTY_JSON_BODY: "The request body is empty. Send JSON.",
  FST_ERR_CTP_INVALID_MEDIA_TYPE: "This kind of request body is not supported. Send JSON.",
};

export interface MapErrorContext {
  /** The matched route's path parameters (`request.params`). */
  readonly params?: unknown;
}

function paramValues(params: unknown): string[] {
  if (typeof params !== "object" || params === null) return [];
  return Object.values(params as Record<string, unknown>).filter((value): value is string => typeof value === "string");
}

/**
 * Rules, in order:
 *  1. RequestValidationError -> 400 VALIDATION with `issues`.
 *  2. AuthenticationError -> its own status, AUTH.
 *  3. AccountingError (the engine's refusals) -> 400 VALIDATION.
 *  4. RepositoryNotFoundError -> 404 when the missing id is the record named in the URL path, else
 *     400 (an id inside a request body is a mistake in the request, not a missing page). Code NOT_FOUND.
 *  5. RepositoryValidationError -> 400, with its own `code` (e.g. CONFIRMATION_REQUIRED) and `details`.
 *  6. A Fastify error with statusCode 400-499 (bad JSON, wrong media type, body too large) -> that status, BAD_REQUEST.
 *  7. Anything else -> 500 INTERNAL, generic message, never the stack or the original text.
 */
export function mapError(error: unknown, context: MapErrorContext = {}): MappedError {
  if (error instanceof RequestValidationError) {
    return {
      status: 400,
      body: {
        error: error.message,
        code: "VALIDATION",
        issues: error.issues.map((issue) => ({ path: issue.path.filter((p): p is string | number => typeof p !== "symbol"), message: issue.message })),
      },
    };
  }
  if (error instanceof AuthenticationError) {
    return { status: error.statusCode, body: { error: error.message, code: "AUTH" } };
  }
  if (error instanceof AccountingError) {
    return { status: 400, body: { error: error.message, code: "VALIDATION" } };
  }
  if (error instanceof RepositoryNotFoundError) {
    const inPath = error.entityId !== undefined && paramValues(context.params).includes(error.entityId);
    return { status: inPath ? 404 : 400, body: { error: error.message, code: "NOT_FOUND" } };
  }
  if (error instanceof RepositoryValidationError) {
    const code: ErrorCode = error.code !== undefined && KNOWN_CODES.has(error.code) ? (error.code as ErrorCode) : "VALIDATION";
    return {
      status: 400,
      body: { error: error.message, code, ...(error.details === undefined ? {} : { details: error.details }) },
    };
  }
  if (typeof error === "object" && error !== null) {
    const { statusCode, code, message } = error as { statusCode?: unknown; code?: unknown; message?: unknown };
    if (typeof statusCode === "number" && statusCode >= 400 && statusCode <= 499 && typeof message === "string") {
      return {
        status: statusCode,
        body: { error: (typeof code === "string" ? FASTIFY_MESSAGES[code] : undefined) ?? message, code: "BAD_REQUEST" },
      };
    }
  }
  return { status: 500, body: { error: "Internal server error.", code: "INTERNAL" } };
}
