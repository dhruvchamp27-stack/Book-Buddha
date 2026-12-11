import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiGet, apiPatch, apiPost } from "../../../lib/api.js";
import type { ChartAccount } from "../../opening/api.js";

export type Direction = "ANY" | "IN" | "OUT";
export type MatchMode = "ALL" | "ANY";
export type RuleAction = "ADD" | "TRANSFER";
export type ConditionField = "DESCRIPTION" | "REFERENCE" | "AMOUNT";
export type ConditionOperator = "CONTAINS" | "NOT_CONTAINS" | "EQUALS" | "GREATER_THAN" | "LESS_THAN";

export interface RuleCondition {
  field: ConditionField;
  operator: ConditionOperator;
  valueText: string | null;
  valuePaise: number | null;
}

/** One rule as GET /bank-rules sends it (the server lists them lowest priority number first). */
export interface BankRule {
  id: string;
  companyId: string;
  name: string;
  priority: number;
  active: boolean;
  accountScope: string | null;
  direction: Direction;
  matchMode: MatchMode;
  action: RuleAction;
  targetAccount: string;
  businessId: string | null;
  projectId: string | null;
  partyName: string | null;
  memo: string | null;
  conditions: RuleCondition[];
}

/** What the drawer sends (POST body; also the PATCH body and the draft sent to /bank-rules/test). */
export interface RuleDraft {
  name: string;
  accountScope: string | null;
  direction: Direction;
  matchMode: MatchMode;
  action: RuleAction;
  targetAccount: string;
  partyName: string | null;
  memo: string | null;
  conditions: RuleCondition[];
}

const KEY = "bank-rules";

export function useBankRules(companyId: string | null) {
  return useQuery({
    queryKey: [KEY, companyId],
    queryFn: () => apiGet<{ rules: BankRule[] }>("/bank-rules", { companyId: companyId ?? undefined }),
    select: (d): BankRule[] => (Array.isArray(d?.rules) ? d.rules : []),
    enabled: companyId !== null,
  });
}

export function useSaveRule(companyId: string | null, ruleId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (draft: RuleDraft) =>
      ruleId === null
        ? apiPost<{ rule: BankRule }>("/bank-rules", { companyId, ...draft })
        : apiPatch<{ rule: BankRule }>(`/bank-rules/${ruleId}`, { companyId, ...draft }),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY, companyId] }),
  });
}

export function useDeleteRule(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiDelete<{ deleted: true }>(`/bank-rules/${id}?companyId=${encodeURIComponent(companyId ?? "")}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: [KEY, companyId] }),
  });
}

export function useReorderRules(companyId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (orderedIds: string[]) => apiPost<{ rules: BankRule[] }>("/bank-rules/reorder", { companyId, orderedIds }),
    // The reply is the new order: show it at once, then let the list refresh behind it.
    onSuccess: (reply) => {
      qc.setQueryData([KEY, companyId], reply);
      void qc.invalidateQueries({ queryKey: [KEY, companyId] });
    },
  });
}

/**
 * How many lines waiting for review a draft fits: the sum of POST /bank-rules/test over the given bank accounts
 * (the server tests one account at a time). Null `draft` = not ready, nothing is asked.
 */
export function useRuleMatchCount(companyId: string | null, draft: RuleDraft | null, accountCodes: string[]) {
  return useQuery({
    queryKey: ["bank-rules-test", companyId, draft, accountCodes],
    queryFn: async (): Promise<number> => {
      const replies = await Promise.all(
        accountCodes.map((accountCode) => apiPost<{ lines: unknown[] }>("/bank-rules/test", { companyId, accountCode, rule: draft })),
      );
      return replies.reduce((n, r) => n + (Array.isArray(r?.lines) ? r.lines.length : 0), 0);
    },
    enabled: companyId !== null && draft !== null && accountCodes.length > 0,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/** A rule may suggest income and expense accounts only, never a control account or a holding account. */
const REFUSED_ROLES: readonly string[] = ["CASH", "BANK", "RECEIVABLES", "PAYABLES", "CUSTOMER_CREDITS", "SUPPLIER_CREDITS", "INVENTORY"];
const HOLDING: readonly string[] = ["UNCATEGORIZED", "UNCATEGORIZED_INCOME"];
export function isCategory(a: ChartAccount): boolean {
  return a.active && (a.type === "INCOME" || a.type === "EXPENSE") && (a.role === null || !REFUSED_ROLES.includes(a.role)) && !HOLDING.includes(a.code);
}
