import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { apiGet } from "../../../lib/api.js";

export interface AuditEvent {
  id: number;
  occurredAt: string;
  action: string;
  entityType: string | null;
  entityId: string;
  actorId: string | null;
  actorName?: string;
  reason: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  summary: string;
}

export interface AuditPage {
  events: AuditEvent[];
  nextBefore: number | null;
}

export type AuditVerify =
  | { ok: true; checked: number }
  | { ok: false; checked: number; firstBrokenId: number; failure?: string; message?: string };

export interface AuditFilters {
  companyId: string | null;
  fromDate: string;
  toDate: string;
  entityType: string;
  action: string;
}

export interface AuditTypeOption {
  value: string;
  label: string;
}

export interface AuditTypes {
  entityTypes: AuditTypeOption[];
  actions: AuditTypeOption[];
}

/** The "What" and "Action" choices: only kinds and actions this database has recorded, with plain labels. */
export function useAuditTypes() {
  return useQuery({ queryKey: ["audit", "types"], queryFn: () => apiGet<AuditTypes>("/audit-events/types") });
}

export function useAuditVerify() {
  return useQuery({ queryKey: ["audit", "verify"], queryFn: () => apiGet<AuditVerify>("/audit/verify") });
}

/** Newest first, 50 at a time. A new filter is a new key, so paging starts again from the top. */
export function useAuditTimeline(f: AuditFilters) {
  return useInfiniteQuery({
    queryKey: ["audit", "timeline", f],
    enabled: f.companyId !== null,
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) =>
      apiGet<AuditPage>("/audit-events", {
        companyId: f.companyId ?? undefined,
        fromDate: f.fromDate || undefined,
        toDate: f.toDate || undefined,
        entityType: f.entityType || undefined,
        action: f.action || undefined,
        order: "desc",
        limit: "50",
        before: pageParam === undefined ? undefined : String(pageParam),
      }),
    getNextPageParam: (last) => last.nextBefore ?? undefined,
  });
}
