import { authHeaders, endSession } from "../session.js";

export class ApiError extends Error {
  readonly status: number;
  /** The server's error code (for example "CONFIRMATION_REQUIRED"), when its answer had one. */
  readonly code?: string | undefined;
  /** The server's extra detail (for example `{ needs: ["BACKDATED_MONTH"] }`), when its answer had any. */
  readonly details?: Record<string, unknown> | undefined;
  constructor(status: number, message: string, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    if (code !== undefined) this.code = code;
    if (details !== undefined) this.details = details;
  }
}

const GENERIC = "Something went wrong. Try again.";
const UNREACHABLE = "Can't reach Book Buddha. Is it running?";

async function request<T>(
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  /** PATCH and DELETE may answer with an empty body; that is still a success. */
  emptyOk = false,
): Promise<T> {
  const headers: Record<string, string> = { ...authHeaders() };
  const init: RequestInit = { method, headers };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch {
    throw new ApiError(0, UNREACHABLE);
  }
  if (response.status === 401) {
    endSession();
    throw new ApiError(401, "Your session has ended. Please sign in again.");
  }
  if (!response.ok) {
    let message = GENERIC;
    let code: string | undefined;
    let details: Record<string, unknown> | undefined;
    try {
      const data = (await response.json()) as { message?: unknown; error?: unknown; code?: unknown; details?: unknown };
      if (typeof data.message === "string" && data.message !== "") message = data.message;
      else if (typeof data.error === "string" && data.error !== "") message = data.error;
      if (typeof data.code === "string" && data.code !== "") code = data.code;
      if (typeof data.details === "object" && data.details !== null && !Array.isArray(data.details)) {
        details = data.details as Record<string, unknown>;
      }
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(response.status, message, code, details);
  }
  if (response.status === 204) return undefined as T;
  try {
    return (await response.json()) as T;
  } catch {
    if (emptyOk) return undefined as T;
    throw new ApiError(response.status, GENERIC);
  }
}

export function apiGet<T>(path: string, query?: Record<string, string | undefined>): Promise<T> {
  let url = path;
  if (query) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) if (v !== undefined) params.set(k, v);
    const qs = params.toString();
    if (qs) url += (path.includes("?") ? "&" : "?") + qs;
  }
  return request<T>("GET", url);
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
  return request<T>("POST", path, body);
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return request<T>("PUT", path, body, true);
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>("PATCH", path, body, true);
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>("DELETE", path, undefined, true);
}
