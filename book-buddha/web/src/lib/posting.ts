import { ApiError } from "./api.js";

export type PostingNeed = "BACKDATED_MONTH" | "BEFORE_OPENING";

/** The flags a posting call is retried with after the person has confirmed. */
export type PostingFlags = { confirmBackdatedMonth?: true; confirmBeforeOpening?: true };

/**
 * If `error` is the server's CONFIRMATION_REQUIRED answer, what it needs confirmed (and the opening date,
 * when it sent one). Anything else (including a CONFIRMATION_REQUIRED naming nothing we know) -> null.
 */
export function confirmNeedsOf(error: unknown): { needs: PostingNeed[]; openingDate?: string } | null {
  if (!(error instanceof ApiError) || error.code !== "CONFIRMATION_REQUIRED") return null;
  const raw = error.details?.["needs"];
  if (!Array.isArray(raw)) return null;
  const needs: PostingNeed[] = [];
  for (const n of raw) {
    if ((n === "BACKDATED_MONTH" || n === "BEFORE_OPENING") && !needs.includes(n)) needs.push(n);
  }
  if (needs.length === 0) return null;
  const od = error.details?.["openingDate"];
  return typeof od === "string" ? { needs, openingDate: od } : { needs };
}
