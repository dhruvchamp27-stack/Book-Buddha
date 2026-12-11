import { useQuery } from "@tanstack/react-query";
import { apiGet, apiPost } from "../../../lib/api.js";

/** Settings > Backups: the contract with /backups (src/api/backup-routes.ts, src/backup/backup.ts). There is no restore route by design. */

export type BackupScope = "DATABASE_ONLY" | "EVERYTHING";

export const SCOPE_WORDS: Record<BackupScope, string> = {
  DATABASE_ONLY: "Books only",
  EVERYTHING: "Books and attached files",
};
export const SCOPE_HINTS: Record<BackupScope, string> = {
  DATABASE_ONLY: "Your accounts, invoices, bills and settings. Smallest and quickest.",
  EVERYTHING: "Everything above, plus the files you attached to invoices, bills and so on.",
};
export const KIND_WORDS: Record<string, string> = { MANUAL: "Made by you", AUTOMATIC: "Made automatically", PRE_RESTORE: "Saved before a restore" };

export interface BackupCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface BackupManifest {
  id: string;
  createdAt: string;
  istDate: string;
  kind: "MANUAL" | "AUTOMATIC" | "PRE_RESTORE";
  scope: BackupScope;
  label: string | null;
  status: "OK" | "FAILED";
  files: Array<{ path: string; sizeBytes: number; sha256: string }>;
  included: string[];
  notIncluded: string[];
  verification: { verifiedAt: string; ok: boolean; checks: BackupCheck[] } | null;
}

/** One row of GET /backups. `manifest` is null when the folder is not a usable backup; `problem` then says why. */
export interface BackupEntry {
  id: string;
  manifest: BackupManifest | null;
  problem: string | null;
}

export interface BackupVerification {
  ok: boolean;
  checks: BackupCheck[];
}

export const backupKeys = { all: ["backups"] as const };

export function useBackups() {
  return useQuery({
    queryKey: backupKeys.all,
    queryFn: async () => (await apiGet<{ backups: BackupEntry[] }>("/backups")).backups,
  });
}

export function createBackup(body: { scope: BackupScope; label?: string }): Promise<BackupManifest> {
  return apiPost<BackupManifest>("/backups", body);
}

export function verifyBackup(id: string): Promise<BackupVerification> {
  return apiPost<BackupVerification>(`/backups/${encodeURIComponent(id)}/verify`, {});
}

/** The size of the whole backup: the sum of its files, as the server wrote it. */
export function backupBytes(manifest: BackupManifest): number {
  return manifest.files.reduce((total, f) => total + f.sizeBytes, 0);
}
