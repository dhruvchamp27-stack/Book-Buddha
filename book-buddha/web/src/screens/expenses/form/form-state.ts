import { parseRupees } from "../../../lib/format.js";
import { percentToBp } from "../../invoices/editor/form-state.js";
import type { ExpenseBody, ExpenseTaxType } from "../api.js";

/** Everything typed on the expense form, as text. Money is converted to paise only by `toBody`. */
export interface ExpenseForm {
  businessId: string;
  number: string;
  expenseDate: string;
  description: string;
  supplierId: string;
  categoryId: string;
  projectId: string;
  amount: string;
  taxType: ExpenseTaxType;
  rate: string;
  payNow: boolean;
  moneyAccount: string;
  paymentMode: string;
  paymentReference: string;
}

export type Errors = Record<string, string>;

export function newExpenseForm(init: { businessId: string; today: string }): ExpenseForm {
  return {
    businessId: init.businessId, number: "", expenseDate: init.today, description: "", supplierId: "", categoryId: "", projectId: "",
    amount: "", taxType: "NONE", rate: "", payNow: true, moneyAccount: "CASH", paymentMode: "", paymentReference: "",
  };
}

/** The request body for what is typed, with no checking: null when the amount or date is not usable yet. */
function bodyOf(f: ExpenseForm, rate: number): ExpenseBody | null {
  const amountPaise = parseRupees(f.amount);
  if (amountPaise === null || amountPaise <= 0 || f.expenseDate === "" || f.businessId === "") return null;
  const body: ExpenseBody = {
    businessId: f.businessId,
    expenseDate: f.expenseDate,
    description: f.description.trim(),
    amountPaise,
    paymentAccount: f.payNow ? "CASH" : "PAYABLES",
    taxType: f.taxType,
    taxRateBasisPoints: f.taxType === "NONE" ? 0 : rate,
  };
  if (f.number.trim() !== "") body.number = f.number.trim();
  if (f.supplierId !== "") body.supplierId = f.supplierId;
  if (f.categoryId !== "") body.categoryId = f.categoryId;
  if (f.projectId !== "") body.projectId = f.projectId;
  if (f.payNow) {
    if (f.moneyAccount !== "") body.moneyAccount = f.moneyAccount;
    if (f.paymentMode !== "") body.paymentMode = f.paymentMode;
    if (f.paymentReference.trim() !== "") body.paymentReference = f.paymentReference.trim();
  }
  return body;
}

/** For the totals preview: needs only a usable amount and date (a blank description is sent as a stand-in; nothing is saved). */
export function previewBody(f: ExpenseForm): ExpenseBody | null {
  const rate = f.taxType === "NONE" || f.rate.trim() === "" ? 0 : percentToBp(f.rate);
  if (rate === null || (f.taxType !== "NONE" && rate === 0)) return null;
  const body = bodyOf(f, rate);
  if (body === null) return null;
  if (body.description === "") body.description = "Expense";
  return body;
}

/** The checks before Save and post, with the id of the box each message belongs to (the first one gets focus). */
export function validate(f: ExpenseForm): { body: ExpenseBody } | { errors: Errors } {
  const errors: Errors = {};
  if (f.businessId === "") errors["exp-business"] = "Choose a business.";
  if (f.number.trim() === "") errors["exp-number"] = "Enter the expense number.";
  if (f.expenseDate === "") errors["exp-date"] = "Enter a date like 22/10/25.";
  if (f.description.trim() === "") errors["exp-description"] = "Say what this expense was for.";
  const paise = parseRupees(f.amount);
  if (f.amount.trim() === "" || paise === null) errors["exp-amount"] = "Enter rupees, like 150 or 150.50.";
  else if (paise <= 0) errors["exp-amount"] = "Enter an amount above zero.";
  let rate: number | null = 0;
  if (f.taxType !== "NONE") {
    rate = percentToBp(f.rate);
    if (f.rate.trim() === "" || rate === null || rate === 0) errors["exp-rate"] = "Enter the GST rate, like 18.";
  }
  if (!f.payNow && f.supplierId === "") errors["exp-supplier"] = "Choose the supplier you still have to pay.";
  if (f.payNow && f.paymentReference.trim().length > 100) errors["exp-reference"] = "Keep the reference under 100 characters.";
  if (Object.keys(errors).length > 0) return { errors };
  const body = bodyOf(f, rate ?? 0);
  if (body === null) return { errors: { "exp-amount": "Enter rupees, like 150 or 150.50." } };
  return { body };
}
