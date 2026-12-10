import { formatRupees } from "../../../lib/format.js";
import type { BankRule, ConditionField, ConditionOperator, RuleCondition } from "./api.js";

export const FIELD_WORDS: Record<ConditionField, string> = { DESCRIPTION: "Bank text", REFERENCE: "Reference", AMOUNT: "Amount" };
export const OPERATOR_WORDS: Record<ConditionOperator, string> = {
  CONTAINS: "contains",
  NOT_CONTAINS: "does not contain",
  EQUALS: "is exactly",
  GREATER_THAN: "is more than",
  LESS_THAN: "is less than",
};

/** The operators the server allows for a field (text fields vs amount). */
export function operatorsFor(field: ConditionField): ConditionOperator[] {
  return field === "AMOUNT" ? ["EQUALS", "GREATER_THAN", "LESS_THAN"] : ["CONTAINS", "NOT_CONTAINS", "EQUALS"];
}

export function conditionInWords(c: RuleCondition): string {
  const value = c.field === "AMOUNT" ? `₹${formatRupees(c.valuePaise)}` : `"${c.valueText ?? ""}"`;
  return `${FIELD_WORDS[c.field].toLowerCase()} ${OPERATOR_WORDS[c.operator]} ${value}`;
}

export function conditionsInWords(rule: Pick<BankRule, "conditions" | "matchMode">): string {
  const parts = rule.conditions.map(conditionInWords);
  if (parts.length === 0) return "No conditions";
  const first = parts[0] ?? "";
  const sentence = parts.length === 1 ? first : parts.join(rule.matchMode === "ALL" ? " and " : " or ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

export const DIRECTION_WORDS = { OUT: "Money out", IN: "Money in", ANY: "Money in or out" } as const;
