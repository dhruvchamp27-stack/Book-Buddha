import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { apiGet } from "../lib/api.js";
import { WarningIcon } from "../ui/icons.js";

type AuditVerify = { ok: true; checked: number } | { ok: false; checked: number; firstBrokenId: number | string; failure: string; message: string };

/** Checked once at start-up and kept; no polling. */
export const AUDIT_VERIFY_KEY = ["audit", "verify"] as const;

/**
 * A red bar at the top of every screen when the change history has been altered. It cannot be dismissed.
 * If the check itself cannot be made (for example the server is unreachable) nothing shows: no false alarm.
 */
export function TamperBanner(): ReactElement | null {
  const { data } = useQuery({
    queryKey: AUDIT_VERIFY_KEY,
    queryFn: () => apiGet<AuditVerify>("/audit/verify"),
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (data === undefined || data.ok) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-ds-3 border-b border-danger bg-danger-tint px-ds-4 py-ds-3 text-body text-danger md:px-ds-6">
      <WarningIcon size={16} className="shrink-0" />
      <p className="m-0 min-w-0 flex-1">
        The change history has been altered near entry #{data.firstBrokenId}. Restore a backup or ask for help before entering anything new.
      </p>
      <Link to="/settings/audit" className="text-body-medium underline">See the audit log</Link>
    </div>
  );
}
