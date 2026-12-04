/** Optional machine-readable extras for the API error envelope (DEF-2). The message stays plain English. */
export interface RepositoryErrorExtra {
  readonly code?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

export class RepositoryValidationError extends Error {
  public readonly code: string | undefined;
  public readonly details: Readonly<Record<string, unknown>> | undefined;

  public constructor(message: string, extra?: RepositoryErrorExtra) {
    super(message);
    this.name = "RepositoryValidationError";
    this.code = extra?.code;
    this.details = extra?.details;
  }
}

/**
 * DEF-1: a record that was looked up by id and is not there. A subclass, so every existing
 * `instanceof RepositoryValidationError` check keeps working. The API answers 404 when `entityId`
 * is the record named in the URL path, and 400 when the id came from the request body.
 */
export class RepositoryNotFoundError extends RepositoryValidationError {
  public readonly entityId: string | undefined;

  public constructor(message: string, entityId?: string) {
    super(message, { code: "NOT_FOUND" });
    this.name = "RepositoryNotFoundError";
    this.entityId = entityId;
  }
}
