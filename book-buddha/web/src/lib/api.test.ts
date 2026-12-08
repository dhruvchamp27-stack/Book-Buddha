import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, apiGet, apiPost } from "./api.js";
import { authHeaders, onSessionEnded, setAuthToken } from "../session.js";

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

afterEach(() => {
  vi.unstubAllGlobals();
  setAuthToken(null);
});

describe("api client", () => {
  it("GETs under /api with the query and bearer header", async () => {
    setAuthToken("tok");
    const f = vi.fn().mockResolvedValue(json(200, { ok: 1 }));
    vi.stubGlobal("fetch", f);
    await expect(apiGet("/invoices", { status: "paid", skip: undefined })).resolves.toEqual({ ok: 1 });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("/api/invoices?status=paid");
    expect((init as RequestInit).headers).toMatchObject({ authorization: "Bearer tok" });
  });

  it("POSTs JSON", async () => {
    const f = vi.fn().mockResolvedValue(json(200, { id: 7 }));
    vi.stubGlobal("fetch", f);
    await expect(apiPost("/x", { a: 1 })).resolves.toEqual({ id: 7 });
    const init = f.mock.calls[0]![1] as RequestInit;
    expect(init.method).toBe("POST");
    expect(init.body).toBe('{"a":1}');
  });

  it("throws ApiError with the server message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(400, { message: "Payment date is in a locked year." })));
    const err = await apiPost("/x", {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, message: "Payment date is in a locked year." });
  });

  it("falls back to the error field, then a generic message", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(403, { error: "Session expired." })));
    await expect(apiGet("/x")).rejects.toMatchObject({ status: 403, message: "Session expired." });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("boom", { status: 500 })));
    await expect(apiGet("/x")).rejects.toMatchObject({ status: 500, message: "Something went wrong. Try again." });
  });

  it("carries the server's code and details on the error, when it sent them", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        json(400, { error: "Confirm to save.", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } }),
      ),
    );
    const err = (await apiPost("/x", {}).catch((e: unknown) => e)) as ApiError;
    expect(err).toBeInstanceOf(ApiError);
    expect(err.message).toBe("Confirm to save.");
    expect(err.code).toBe("CONFIRMATION_REQUIRED");
    expect(err.details).toEqual({ needs: ["BACKDATED_MONTH"] });
  });

  it("leaves code and details unset when the answer had none", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(400, { message: "Nope." })));
    const err = (await apiPost("/x", {}).catch((e: unknown) => e)) as ApiError;
    expect(err.code).toBeUndefined();
    expect(err.details).toBeUndefined();
  });

  it("a 401 clears the token and notifies the sign-in gate", async () => {
    setAuthToken("tok");
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(401, { error: "raw" })));
    await expect(apiGet("/x")).rejects.toMatchObject({
      status: 401,
      message: "Your session has ended. Please sign in again.",
    });
    off();
    expect(ended).toHaveBeenCalledTimes(1);
    expect(authHeaders()).toEqual({});
  });

  it("reports an unreachable server as status 0", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("fetch failed")));
    await expect(apiGet("/x")).rejects.toMatchObject({
      status: 0,
      message: "Can't reach Book Buddha. Is it running?",
    });
  });
});

describe("apiPut", () => {
  it("PUTs JSON and accepts an empty answer", async () => {
    const { apiPut } = await import("./api.js");
    const f = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    vi.stubGlobal("fetch", f);
    await expect(apiPut("/invoices/i1", { a: 1 })).resolves.toBeUndefined();
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe("/api/invoices/i1");
    expect((init as RequestInit).method).toBe("PUT");
    expect((init as RequestInit).body).toBe('{"a":1}');
  });
});
