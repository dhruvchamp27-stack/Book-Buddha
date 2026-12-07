import { authHeaders, endSession } from "../session.js";

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const GENERIC = "Something went wrong. Try again.";
const UNREACHABLE = "Can't reach Book Buddha. Is it running?";

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "DELETE",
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
    try {
      const data = (await response.json()) as { message?: unknown; error?: unknown };
      if (typeof data.message === "string" && data.message !== "") message = data.message;
      else if (typeof data.error === "string" && data.error !== "") message = data.error;
    } catch {
      // not JSON: keep the generic message
    }
    throw new ApiError(response.status, message);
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

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return request<T>("PATCH", path, body, true);
}

export function apiDelete<T>(path: string): Promise<T> {
  return request<T>("DELETE", path, undefined, true);
}
