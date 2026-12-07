import { vi } from "vitest";

/** A tiny in-memory stand-in for the API, for the setup tests. Posts change its state, like the real thing. */
export interface FakeApi {
  companies: Array<{ id: string; name: string; accountingBasis: string }>;
  businesses: Array<{ id: string; companyId: string; name: string }>;
  years: Record<string, Array<{ id: string; businessId: string; startsOn: string; endsOn: string }>>;
  accounts: Array<{ code: string; name: string; type: string }>;
  banks: Array<{ code: string; name: string; kind: string | null }>;
  today: string;
  /** url path (no query) -> a status/message to answer a POST with instead of succeeding */
  failPost: Record<string, { status: number; message: string }>;
  /** when true, GET /companies answers 500 */
  failCompanies: boolean;
  posts: Array<{ path: string; body: Record<string, unknown> }>;
}

export function newFakeApi(): FakeApi {
  return {
    companies: [],
    businesses: [],
    years: {},
    accounts: [],
    banks: [],
    today: "2026-12-07",
    failPost: {},
    failCompanies: false,
    posts: [],
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

export function installFakeApi(api: FakeApi): void {
  let counter = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = new URL(input, "http://x");
      const path = url.pathname.replace(/^\/api/, "");
      if (init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        api.posts.push({ path, body });
        const fail = api.failPost[path];
        if (fail !== undefined) return json({ message: fail.message }, fail.status);
        const id = `id${++counter}`;
        if (path === "/companies") {
          api.companies.push({ id, name: String(body.name), accountingBasis: String(body.accountingBasis) });
        } else if (path === "/businesses") {
          api.businesses.push({ id, companyId: String(body.companyId), name: String(body.name) });
        } else if (path === "/financial-years") {
          const businessId = String(body.businessId);
          (api.years[businessId] ??= []).push({
            id,
            businessId,
            startsOn: String(body.startsOn),
            endsOn: String(body.endsOn),
          });
        } else if (path === "/bank-accounts") {
          api.banks.push({ code: `B${counter}`, name: String(body.name), kind: String(body.kind) });
          return json({ bankAccount: api.banks[api.banks.length - 1] }, 201);
        }
        return json({ id }, 201);
      }
      if (path === "/companies") {
        return api.failCompanies ? json({ message: "The books are locked up." }, 500) : json(api.companies);
      }
      if (path === "/businesses") return json(api.businesses);
      if (path === "/financial-years") return json(api.years[url.searchParams.get("businessId") ?? ""] ?? []);
      if (path === "/accounts") return json(api.accounts);
      if (path === "/bank-accounts") return json({ bankAccounts: api.banks });
      if (path === "/settings/today") return json({ today: api.today, source: "system" });
      return json({}, 404);
    }),
  );
}
