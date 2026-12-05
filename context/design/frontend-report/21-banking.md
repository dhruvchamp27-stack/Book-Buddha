# Group 21 — Banking (R12, slices 12a–12g) (frontend report, groups 20–25)

Tags: SPEC · BUILT · PROTO · PROPOSAL · OPEN. Banking was ruled in S15 (S15-1..6, "QBO-style bank categorisation", all of 12a–12g built, commit 3562d71) and has **no section in app-flow** at all: every screen here is inferred from the built routes and `architecture.md` "R12 banking". "Current prototype" = `web/src/App.tsx`: **no banking screen of any kind** (payment method is a plain Cash/Receivables choice). The payment-mode list (NEFT, UPI…) lives under S24.5 Lists but its routes are `bank-account-routes.ts`.

## Group intro — screens

| ID | Screen | One-line purpose | Backend status |
|---|---|---|---|
| S21.1 | Bank accounts | List, add, edit, deactivate bank accounts (current, savings, overdraft, cash credit) | built (12a) |
| S21.2 | Account register | Every movement in one account with running balance and C/R marks | built (12a) |
| S21.3 | Bank statement import | Upload a bank's CSV/JSON; lines wait "For review"; nothing posts | built (12e) |
| S21.4 | Review queue | Turn each statement line into a voucher, split, transfer, match, or exclude | built (12f); one open REV item |
| S21.5 | Bank rules | Pre-fill suggestions for statement lines (never posts) | built (12g) |
| S21.6 | Reconciliation | Tick cleared lines until difference is 0, then finish | built (12d) |
| S21.7 | Reconciliation report | History and report of finished reconciliations | built (12d) |
| S21.8 | Internal transfers | Move money between own accounts (not income, not expense) | built (12c) |
| S21.9 | Receipt & payment vouchers | Record money in/out not tied to an invoice or bill | built (12c) |
| S21.10 | Attachments (files on records) | Attach, view, delete a file on a bill, expense, supplier, invoice, credit note, customer or fair | built (R9) |

## Shared rules (G1–G7 as in Group 20, restated)

| Rule | What the screen does | Tag |
|---|---|---|
| G1 | Every route is behind login | BUILT (auth hook, server.ts) |
| G2 | 400 `{error}` plain message in an Alert, typed values kept; 500 → ErrorState + Retry | BUILT (`setErrorHandler`, server.ts) |
| G3 Back-dating | A date in an earlier calendar month than "today" needs `confirmBackdatedMonth: true`; show BackdateConfirm then resend | SPEC G/Q12; BUILT in review-queue (add, uncategorise, transfer, match); **NOT reachable for transfers and vouchers over HTTP, see S21.8/S21.9** |
| G4 Locked year | Posting into a locked year is refused absolutely; LockedPeriodBanner | BUILT (`assertPostable`) |
| G8 Sign words | A bank's "Debit / Withdrawal" = money OUT = negative; "Credit / Deposit" = money IN = positive — opposite of the books' words. The screen says "Money in" / "Money out", never debit/credit | SPEC statement-import-routes.ts header; PRODUCT §9 |
| G9 Two-step posting | Every posting action first asks with `confirm:false` and shows "will post…", then `confirm:true` posts (S11-7) | SPEC S11-7; BUILT (review-queue-routes.ts) |
| G10 Cancel | Transfers and vouchers are cancelled by reversal with a **required reason**; no delete | BUILT (money-movement-routes.ts) |

---

## S21.1 — Bank accounts
> The list of the company's bank accounts, plus add / edit / deactivate; the owner's "my banks" page.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Sidebar → Banking → Accounts · `/banking/accounts` | PROPOSAL |
| Entry | Sidebar; "Paid from" pickers link "Add a bank account" | PROPOSAL |
| Exit | Row → S21.2 register; Reconcile → S21.6; Import statement → S21.3 | PROPOSAL |
| Spec | S15-1(2): payments may use ANY cash or bank account; S15-4 OD/CC | SPEC S15 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /bank-accounts?companyId=` (bank-account-routes.ts 82) | built | BUILT |
| Create | `POST /bank-accounts {companyId, name, kind, code?, bankName?, branch?, accountNumberLast4?, ifsc?, partOfCashManagement?, sanctionedLimitPaise?}` | built | BUILT |
| Edit | `PATCH /bank-accounts/:code {companyId, …}` | built | BUILT |
| Deactivate / reactivate | `POST /bank-accounts/:code/deactivate` and `/reactivate {companyId}` | built | BUILT |
| Kinds | CURRENT, SAVINGS, OVERDRAFT, CASH_CREDIT (bank-accounts-schema.ts) | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Bank accounts", Add account | PageHeader | PROPOSAL |
| Cards or table | Name, bank, last 4 digits, kind, balance, status | DataTable, MoneyText, StatusChip | BUILT |
| Add / edit | Sheet with the fields below | Sheet, Form | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List | Seeded Cash/Bank and new accounts show | BUILT |
| 2 | Add form | New account appears | BUILT |
| 3 | Edit, deactivate, reactivate | Chip flips | BUILT |
| 4 | OD / CC shown as "Borrowing" with limit | Balance shown as owed | SPEC S15-4 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Name | Input | Required | BUILT |
| Kind | Select | Current / Savings / Overdraft / Cash credit | BUILT |
| Bank name, branch, IFSC | Input | Optional | BUILT |
| Account number (last 4 only) | Input | Last 4 digits only, never the full number | SPEC architecture 12a |
| Counts as everyday cash | Switch | Default on for current/savings, off for OD/CC; drives cash flow | SPEC S15-4 |
| Sanctioned limit | MoneyInput | Optional (OD/CC) | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | POST / PATCH | Toast | BUILT |
| Deactivate | POST deactivate | Chip Inactive; hidden from pickers | BUILT (rules when it still has a balance not checked) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No bank accounts yet" | PROPOSAL |
| Loading / error | Standard | SPEC Part D |
| Inactive | Greyed | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add HDFC Current | Listed, balance Rs 0 | action |
| 2 | Add an overdraft | Shown as borrowing | visual |
| 3 | Enter a 12-digit account number | Field accepts 4 only | edge |
| 4 | Deactivate, then open a payment | Account not offered | action |
| 5 | Edit IFSC | Saved | action |
| 6 | Same name twice | Check message | edge |
| 7 | Reactivate | Back in pickers | action |
| 8 | Alignment of balances | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Can an account with a balance be deactivated? | Not verified (S18-2 says refuse while anything is open, but chart accounts keep their own guards) | Refuse / allow |
| 2 | Show balance on list? | Needs register call per account | Yes / no |

---

## S21.2 — Account register
> The statement of one account as the books hold it: money in, money out, running balance, reconciled marks.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Bank accounts → row · `/banking/accounts/:code` | PROPOSAL |
| Exit | Row → source document; "Reconcile" → S21.6 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Register | `GET /bank-accounts/:code/register?companyId=&fromDate=&toDate=&businessId=` (bank-account-routes.ts 112) → opening, rows, closing | built | BUILT |
| Row fields | date, source type, description, business, reversal flag, in, out, running balance, reconciliation mark: blank / "C" (ticked, in progress) / "R" (finished) (register.ts) | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Account name, balance, date range, business filter | PageHeader, FilterBar | BUILT |
| Table | Date, Description, Money in, Money out, Balance, C/R | DataTable, MoneyText | BUILT |
| Footer | Opening and closing balance | TotalsPanel | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Register table | Rows with running balance | BUILT |
| 2 | Date and business filters | Opening balance recalculates | BUILT |
| 3 | C / R column with legend | Marks match reconciliation state | BUILT |
| 4 | Reversal rows shown "Reversed" | Visible | BUILT (`isReversal`) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| In / Out | MoneyText | plain words, not debit/credit | SPEC PRODUCT §9 |
| Source | Text | friendly label of `sourceType` | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Row click | Opens the document | Navigates | PROPOSAL |
| Change dates | Re-query | Skeleton | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No movements in this period" | PROPOSAL |
| Overdraft account | Negative balance in red with "owed" wording | SPEC S15-4 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Receive Rs 1,000 to this bank | Row in, balance +1,000 | action |
| 2 | Pay Rs 400 | Row out, balance 600 | action |
| 3 | Cancel the payment | Reversal row and balance 1,000 | action |
| 4 | Tick in reconciliation | C appears; after finish R | action |
| 5 | Date filter mid-month | Opening balance correct | edge |
| 6 | Transfer between two banks | Appears in both registers | action |
| 7 | 500 rows | Smooth scroll | visual |
| 8 | Alignment | Money right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Export the register? | No dataset | Add / skip |

---

## S21.3 — Bank statement import
> Upload the bank's CSV/JSON for one account; lines wait in the review queue; nothing is posted.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Banking → Import statement · `/banking/import` | PROPOSAL |
| Exit | Done → Review queue S21.4 | PROPOSAL |
| Spec | 12e; S15-1(1) "R12 means QBO bank categorisation"; PDF/OCR and live feeds are out of R12 | SPEC architecture 12e |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Inspect | `POST /bank-statements/inspect {fileName, contentBase64}` → headers, row count, first 10 rows, suggested map (statement-import-routes.ts 63) | built | BUILT |
| Preview | `POST /bank-statements/preview {companyId, accountCode, businessId?, fileName, contentBase64, columnMap, dateFormat}` (rolled back) | built | BUILT |
| Commit | `POST /bank-statements/commit` (same body) | built | BUILT |
| Past imports | `GET /bank-statements/imports?companyId=&accountCode=` | built | BUILT |
| Limits | 20 MB body; CSV/JSON only | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Steps | Upload → Match columns → Preview → Done | ImportWizard | SPEC §12.4 pattern |
| Upload | Bank account, optional business, file, date format | Select, AttachmentDropzone | BUILT |
| Match columns | date, description, amount OR (direction) OR (withdrawal + deposit), reference, balance | Table, Select | BUILT |
| Preview | New lines, duplicates skipped, failed rows with reasons | Table, Alert | BUILT |
| History | Earlier imports for this account | Table | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Upload + inspect | Suggested map pre-filled | BUILT |
| 2 | Column map with the three amount layouts | Preview totals sensible | BUILT |
| 3 | Preview | Counts shown, nothing saved | BUILT |
| 4 | Commit | Lines visible in S21.4 as "For review" | BUILT |
| 5 | Imports history | Past files listed | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Bank account | Select | Required | BUILT |
| Business | Select | Optional; a line cannot post without a business (FD §D4) so it can be set later per line | BUILT |
| Date format | Select | YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY | BUILT |
| Amount layout | RadioGroup | One signed amount / amount + direction / withdrawal + deposit columns | BUILT |
| Duplicates | rule | The k-th identical line rule: two equal Rs 59 lines in one file are both kept; re-importing a file adds nothing | SPEC architecture 12e |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Preview | POST preview | Result table | BUILT |
| Commit | POST commit | Toast "N lines waiting for review" | BUILT |
| Bad rows | Marked FAILED, rest import | Listed | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Importing | Progress | SPEC §12.4 |
| Request fault (bad map, bad file) | 400 message | BUILT |
| Empty history | "No statements imported yet" | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | 10-line CSV | Preview 10 new | action |
| 2 | Commit then re-import | 0 new | edge |
| 3 | Withdrawal column | Lines negative ("money out") | visual |
| 4 | Two equal Rs 59 lines | Both kept | edge |
| 5 | Bad date row | That row failed | error |
| 6 | Wrong date format picked | Failed rows explain | error |
| 7 | PDF file | Refused: not supported | error |
| 8 | Money in/out words | Never "debit/credit" | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | .xlsx statements after Q16 install? | Banks export xlsx | Yes |
| 2 | Opening balance of the statement? | `balance` column is optional | Use for check / ignore |

---

## S21.4 — Review queue ("For review")
> The QBO-style queue: each bank line becomes a voucher, split, transfer, match to an invoice or bill, or is excluded. Nothing posts until the user confirms.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Banking → For review · `/banking/review?account=` | PROPOSAL |
| Entry | After S21.3 commit; sidebar badge with count | PROPOSAL |
| Exit | Reconcile S21.6 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /bank-feed/lines?companyId=&accountCode=&status=` (FOR_REVIEW default; ADDED, MATCHED, TRANSFERRED, EXCLUDED) → lines + links + rule suggestion (review-queue-routes.ts 76) | built | BUILT |
| Set business / fair | `PATCH /bank-feed/lines/:id {businessId?, fairId?}` | built | BUILT |
| Candidates | `GET /bank-feed/lines/:id/matches` | built | BUILT |
| Add (voucher / split) | `POST /bank-feed/lines/:id/add {splits[], partyName?, narration?, paymentMode?, confirm, confirmBackdatedMonth?}` | built | BUILT |
| Uncategorise | `POST …/uncategorise {confirm, confirmBackdatedMonth?}` | built | BUILT |
| Transfer | `POST …/transfer {otherAccountCode, paymentMode?, confirm, …}` | built | BUILT |
| Match | `POST …/match {documents?[{kind INVOICE|BILL,id,amountPaise}], journalLineIds?, paymentMode?, confirm?, …}` | built; over-payment refused (V1) | BUILT |
| Exclude | `POST …/exclude {reason?}` | built | BUILT |
| Undo | `POST …/undo {reason?, confirm?}`; refused while ticked in an in-progress or finished reconciliation | built | BUILT |
| **OPEN REV item** | A preview (`confirm:false`) of a line dated in an earlier month than today answers 400 unless `confirmBackdatedMonth:true` is also sent (G, noted in HOT.md "NEXT STEP" and Progress.md) | open | OPEN (REV) |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Account picker, status Tabs (For review · Done: Added / Matched / Transferred · Excluded), counts | PageHeader, Tabs | BUILT |
| Line list | Date, Description, Money out / in, rule suggestion chip, business, status | DataTable | BUILT |
| Line panel (Sheet) | Tabs: Add · Split · Match · Transfer; "This will post…" preview | Sheet, Tabs, Table | BUILT |
| Footer actions | Exclude, Undo | Button | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List with status tabs | Lines show | BUILT |
| 2 | Business / fair set per line | Chosen business stored | BUILT |
| 3 | Add tab: one account or splits that sum to the line; party, narration, mode | "Will post" preview then Confirm | BUILT |
| 4 | Match tab: open invoices and bills, tick, amounts, or a posted line (link only) | Document shows paid | BUILT |
| 5 | Transfer tab: other own account | Both accounts updated | BUILT |
| 6 | Exclude / Undo / Uncategorise | Status moves back | BUILT |
| 7 | Rule suggestion chip: one-click apply to the form | Fields pre-filled, nothing posted | SPEC 12g |
| 8 | Past-month preview: send the confirm flag with the preview or show a message | Preview works for old lines | OPEN (REV) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Splits | Table (account, amount, note) | Must add up to the line amount | BUILT |
| Account | Combobox | Not control accounts (receivables, payables, inventory, cash/bank) | SPEC architecture 12c |
| Match amounts | MoneyInput | Documents: partial allowed, over-payment refused; posted line: exact amount only (Q8) | SPEC Q8 |
| Payment mode | Select | NEFT, RTGS, IMPS, UPI, CHEQUE, OTHER | BUILT |
| Business | Select | A line cannot post without one | SPEC FD §D4 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add / Match / Transfer | First `confirm:false` → "willPost" list; Confirm → `confirm:true` | Toast; line leaves queue | SPEC S11-7; BUILT |
| Line in an earlier month | BackdateConfirm, resend with `confirmBackdatedMonth` | Dialog | G3 |
| Undo | Reverses the posting; refused if reconciled | Alert if refused | BUILT |
| Matched money later cancelled | Must undo the bank line first | Message | SPEC S15 Q11 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Queue empty | "Nothing to review" | PROPOSAL |
| Locked year | Refused | G4 |
| Line without business | Post disabled with hint | SPEC FD §D4 |
| Reconciled line | Undo disabled, reason shown | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add a Rs 590 line to "Office expenses" | Preview says what posts; confirm posts; register shows it | action |
| 2 | Split Rs 1,000 into 600 + 400 | Both post; sum must equal | action |
| 3 | Split not equal to the line | Refused | error |
| 4 | Match to an invoice of Rs 5,000 | Invoice paid, line Matched | action |
| 5 | Match more than owed | Refused | error |
| 6 | Undo a posted line | Back in queue | action |
| 7 | Line dated last month, press preview | Shows today's behaviour (400) — REV item | edge |
| 8 | Undo after reconciliation | Refused | error |
| 9 | Exclude then Undo | Returns | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | REV: past-month preview returns 400 without the confirm | Users cannot preview old lines | Send flag on preview / change backend |
| 2 | Show line count badge on the sidebar? | Habit | Yes |

---

## S21.5 — Bank rules
> Teach the app that a description like "ZOMATO" means "Meals": rules only suggest, never post.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Banking → Rules (also Settings → Other, app-flow §11.9 "bank-transaction rules") · `/banking/rules` | SPEC §11.9; PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /bank-rules?companyId=` | built | BUILT |
| Create | `POST /bank-rules {companyId, name, action ADD|TRANSFER, targetAccount, conditions[], accountScope?, direction ANY|IN|OUT, matchMode ALL|ANY, businessId?, fairId?, partyName?, memo?}` | built | BUILT |
| Edit | `PATCH /bank-rules/:id` (incl. `active`) | built | BUILT |
| Delete | `DELETE /bank-rules/:id?companyId=` (hard delete, audited, Q9) | built | BUILT |
| Reorder | `POST /bank-rules/reorder {companyId, orderedIds[]}` | built | BUILT |
| Test | `POST /bank-rules/test {companyId, accountCode, ruleId or draft rule}` | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Bank rules", New rule | PageHeader | BUILT |
| List | Priority order (drag), name, applies to, action, target, Active switch | DataTable, Switch | BUILT |
| Rule editor | Name, bank scope, direction, ALL/ANY, conditions, action, target, business, party | Sheet, Form | BUILT |
| Test panel | "Which waiting lines would this match?" | Table | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List + reorder | Order saved | BUILT |
| 2 | Editor with condition rows (description / reference / amount; contains, not contains, equals, greater, less) | Rule saves | BUILT |
| 3 | Test button | Shows matching lines | BUILT |
| 4 | Active switch, delete with AlertDialog | Works | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Target account | Combobox | Cannot be UNCATEGORIZED or a control account; a transfer rule cannot target its own bank (Q10) | SPEC Q10, 12g |
| Conditions | repeater | field + operator + text or amount | BUILT |
| Direction | Select | Any / Money in / Money out | BUILT |
| Action | Select | Add (categorise) or Transfer | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save rule | POST / PATCH | Toast | BUILT |
| Delete | AlertDialog then DELETE | Removed (no undo) | SPEC Q9 |
| Drag to reorder | POST reorder | Order kept | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No rules yet" | PROPOSAL |
| Inactive rule | Greyed | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Rule "description contains ZOMATO → Meals" | Test lists matching lines | action |
| 2 | Open review queue | Suggestion chip on those lines | action |
| 3 | Confirm nothing auto-posted | Lines still For review | edge |
| 4 | Two rules matching one line | Higher priority wins | edge |
| 5 | Target = control account | Refused | error |
| 6 | Transfer rule to own bank | Refused | error |
| 7 | Delete rule | Gone, suggestion disappears | action |
| 8 | Reorder | Persists after reload | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Where does the entry live: Banking menu or Settings → Other? | app-flow §11.9 files it under Settings | Both links |
| 2 | Auto-apply a rule without a click? | Out of R12 ("auto-post rules") | Later |

---

## S21.6 — Reconciliation
> Match the books to the bank's paper statement: enter the statement's end date and balance, tick what cleared, finish only when the difference is exactly zero.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Banking → Reconcile · `/banking/reconcile/:accountCode` | PROPOSAL |
| Entry | Bank accounts row; review queue footer | PROPOSAL |
| Exit | Finish → S21.7 report | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| History | `GET /reconciliations?companyId=&accountCode=` (reconciliation-routes.ts 60) | built | BUILT |
| Start | `POST /reconciliations {companyId, accountCode, statementEndDate, statementEndingBalancePaise}` → 201 header + candidates | built | BUILT |
| Open one | `GET /reconciliations/:id` → candidates, cleared figures, difference | built | BUILT |
| Tick / untick | `POST /reconciliations/:id/ticks {journalLineIds[], ticked}` | built | BUILT |
| Edit statement | `PATCH /reconciliations/:id {statementEndDate?, statementEndingBalancePaise?}` | built | BUILT |
| Finish | `POST /reconciliations/:id/finish` — only at difference 0, never plugs | built | BUILT |
| Undo | `POST /reconciliations/:id/undo {reason}` — only the latest finished one, reason required | built | BUILT |
| Discard | `POST /reconciliations/:id/discard` (in progress only) | built | BUILT |
| Sign rule | Balances are money held (debit less credit); an overdraft is negative, so Rs 1,50,000 owed is typed as −1,50,000 | built | SPEC reconciliation-routes.ts header |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Account, statement end date, statement ending balance (editable) | PageHeader, DateInput, MoneyInput | BUILT |
| Summary bar | Beginning balance · Cleared in · Cleared out · Cleared balance · Statement balance · **Difference** | Card, MoneyText | BUILT |
| Two lists | Money out (cheques and payments) · Money in (deposits) with checkboxes; "select all" | Table, Checkbox | BUILT |
| Footer | Finish now (disabled until difference 0), Save for later, Discard | Button | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Start dialog (end date, ending balance) | Candidates load | BUILT |
| 2 | Lists with ticking; lines linked to imported statement lines on or before the end date arrive pre-ticked | Difference updates live | SPEC architecture 12d / C |
| 3 | Difference display with plain hints ("Rs 250 more cleared than the statement") | Reaches 0.00 | PROPOSAL |
| 4 | Finish with confirm | Lines marked R in register | BUILT |
| 5 | Undo latest with reason | Marks removed | BUILT |
| 6 | A line dated on or before the last reconciled date: allowed with a confirm; listed later as "changed after reconciling" | Confirm shown | SPEC architecture "My calls (S15)" |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Statement end date | DateInput | Required | BUILT |
| Statement ending balance | MoneyInput | Signed; OD is negative | BUILT |
| Candidate row | Checkbox row | date, description, amount | BUILT |
| Difference | MoneyText | Must be 0.00 to finish | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Tick | POST ticks | Totals change | BUILT |
| Finish | POST finish | Toast "Reconciled"; report opens | BUILT |
| Finish with difference | Refused | Message | BUILT |
| Close tab mid-way | State stays on server (in progress) | "Resume reconciliation" | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| In progress | Resume banner | BUILT |
| Finished | Read-only | BUILT |
| No candidates | "Nothing to reconcile" | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Start with a statement balance equal to the books | Difference 0 after ticking all | action |
| 2 | Statement off by Rs 10 | Cannot finish | error |
| 3 | Finish, open register | R marks | action |
| 4 | Undo the latest | Marks gone | action |
| 5 | Undo an older one | Refused | error |
| 6 | Overdraft account with negative balance | Works with sign explained | edge |
| 7 | Cancel a ticked payment | Refused or flagged | edge |
| 8 | Reload mid-way | Ticks kept | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Show a "sign" helper for overdraft balances? | Easy to enter the wrong sign | Helper text / separate field |
| 2 | Reconciliation adjustments (bank charges) | "reconciliation charges carry ONE business" but no adjust route exists | Use voucher then tick |

---

## S21.7 — Reconciliation report
> The record of a finished reconciliation: what cleared, what is still uncleared, what changed afterwards.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reconcile → History → row · `/banking/reconcile/report/:id` | PROPOSAL |
| Exit | Back to history | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Report | `GET /reconciliations/:id/report` — beginning balance, cleared in/out, ending, uncleared, changed after finishing | built | BUILT |
| History | `GET /reconciliations?companyId=&accountCode=` | built | BUILT |
| Export / print | none | not built | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| History table | Statement date, ending balance, status, finished on | DataTable | BUILT |
| Report | Summary, cleared lists, uncleared lists, "changed after reconciling" list | ReportViewer | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | History list | Past runs listed | BUILT |
| 2 | Report view | Figures match S21.6 at finish | BUILT |
| 3 | Print layout | Prints one page | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Cleared in / out | MoneyText | | BUILT |
| Changed after finishing | Table | lines edited later | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Open | Loads | Skeleton | BUILT |
| Undo (latest only) | Opens undo dialog with reason | Toast | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No history | "No reconciliations yet" | PROPOSAL |
| Undone | Marked undone | BUILT (assumed; not read) |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Finish one | Report equals what was on screen | action |
| 2 | Add a back-dated entry after | Appears in "changed after" | edge |
| 3 | Uncleared list | Items after the end date | visual |
| 4 | Undo | Report disappears or marked | action |
| 5 | Print | Fits page | visual |
| 6 | Two accounts | Histories separate | action |
| 7 | Alignment | Right aligned | visual |
| 8 | Empty | Message | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | PDF of the report (Q16 pending) | Auditors like it | After install |

---

## S21.8 — Internal transfers
> Move money between the company's own accounts (cash ↔ bank, bank ↔ bank). It is not income or expense and not a cash-flow line.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Banking → Transfers · `/banking/transfers` | PROPOSAL |
| Spec | S15-1(3): named "Internal Transfers" | SPEC S15-1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /internal-transfers?companyId=&businessId=&fromDate=&toDate=` (money-movement-routes.ts 81) | built | BUILT |
| Create | `POST /internal-transfers {businessId, date, fromAccount, toAccount, amountPaise, paymentMode?, paymentReference?, memo?, fairId?}`; number TRF-001/25-26 per company per FY | built | BUILT |
| Cancel | `POST /internal-transfers/:id/cancel {reason}` (required) | built | BUILT |
| **Back-dating confirm** | The posting code requires `confirmBackdatedMonth` for an earlier month (internal-transfers.ts line 212) but the HTTP body schema `transferBody` does not list it, so the flag is dropped and a past-month transfer cannot be confirmed over HTTP | gap found while reading | OPEN (REV candidate) |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Transfers", New transfer | PageHeader | BUILT |
| Table | No., Date, From, To, Amount, Mode, Status | DataTable | BUILT |
| Form (Dialog) | Date, from, to, amount, mode, reference, memo, business | Dialog, Form | BUILT |
| Cancel | Reason Dialog | CancelWithReversalDialog | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List with date filter | Rows | BUILT |
| 2 | Create dialog; From ≠ To check | Transfer in both registers | BUILT |
| 3 | Cancel with reason | Reversal | BUILT |
| 4 | Back-dating prompt | Awaits the gap fix | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| From / To | Select | Cash or bank accounts, different | BUILT |
| Amount | MoneyInput | Above 0 | BUILT |
| Business | Select | One business per transfer | SPEC architecture "My calls (S15)" |
| Mode, reference, memo | Select, Input | Optional | BUILT |
| Number | DocumentNumberTag | App-assigned | SPEC S17-4 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | POST | Toast "Transfer recorded" | BUILT |
| Cancel | POST cancel (reason) | Chip Cancelled | BUILT |
| Cancel when a line is linked to a bank statement line | Refused | Message | SPEC architecture cancel guard |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No transfers yet" | PROPOSAL |
| Locked year | Refused | G4 |
| Past month | 400 today (see gap) | OPEN |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Cash Rs 10,000 to bank | Cash down, bank up | action |
| 2 | P&L unchanged | No income/expense | action |
| 3 | Cash flow report | Not a flow | action |
| 4 | Same account both sides | Refused | error |
| 5 | Cancel without reason | Blocked | error |
| 6 | Past month date | Shows the 400 message | edge |
| 7 | TRF numbering | TRF-001/25-26, then 002 | visual |
| 8 | Alignment | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Add `confirmBackdatedMonth` to the transfer and voucher HTTP bodies | Past-month entries impossible today | Fix in REV/FIX |

---

## S21.9 — Receipt & payment vouchers
> Record money received or paid that has no invoice or bill: interest, bank charges, owner's capital, loan; the choice of accounts is the only accounting the user sees.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Banking → Vouchers · `/banking/vouchers` | PROPOSAL |
| Also made by | Review queue "Add" (Q5: Add/Split/Uncategorise post RV/PV) | SPEC Q5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /vouchers?companyId=&kind=RECEIPT|PAYMENT&fromDate=&toDate=&businessId=` | built | BUILT |
| Create | `POST /vouchers {kind, businessId, date, moneyAccount, lines[{account, amountPaise, description?}], paymentMode?, paymentReference?, partyName?, narration?, fairId?}`; numbers RV- / PV- | built | BUILT |
| Cancel | `POST /vouchers/:id/cancel {reason}` | built | BUILT |
| Allowed accounts | any non-control account (GST accounts allowed); not CASH/BANK, RECEIVABLES, PAYABLES, INVENTORY | built | SPEC architecture 12c |
| Back-dating confirm | Same gap as S21.8: `voucherBody` has no `confirmBackdatedMonth` though vouchers.ts line 145 checks it | gap | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Vouchers", New receipt, New payment | PageHeader | BUILT |
| Table | No., Date, Kind, Party, Account, Amount, Status | DataTable | BUILT |
| Form | Kind, date, money account, lines (account + amount + note), party, narration | Dialog, LineItemsGrid | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List with kind tabs | Rows | BUILT |
| 2 | Form with plain wording: "Money in from…" / "Money out for…" | Saves | BUILT |
| 3 | Cancel with reason | Reversal | BUILT |
| 4 | Show running total of lines equals the money | Green tick | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Money account | Select | Cash or bank | BUILT |
| Lines | LineItemsGrid | account + amount; total is the money moved | BUILT |
| Party name | Input | Free text | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | POST | Toast | BUILT |
| Cancel | POST cancel (reason) | Chip Cancelled | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No vouchers yet" | PROPOSAL |
| Locked / past month | G4 / gap | BUILT / OPEN |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Receipt Rs 500 interest to bank | Bank +500; P&L income +500 | action |
| 2 | Payment Rs 150 bank charges | Bank −150; expense +150 | action |
| 3 | Pick Receivables as account | Refused | error |
| 4 | Cancel with reason | Reversal | action |
| 5 | Zero amount | Refused | error |
| 6 | Two lines | Total = money | edge |
| 7 | Past month | 400 gap | edge |
| 8 | RV / PV numbering | Sequential | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Plain names for chart accounts in the picker | Non-accountant | Friendly labels |

---

## S21.10 — Attachments (files on records)
> Attach a scanned bill, receipt or contract to a record and open it later; one panel reused on many screens.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Not a page: a "Files" panel on bill (S20.7/8), expense (S20.12), supplier (S20.3), fair (S22.3), invoice, credit note, customer (groups 10–15's screens) | PROPOSAL |
| Spec | app-flow §6.5 "attach file" | SPEC §6.5 |
| Banking use | Attach the paper statement or cheque copy: no BANK entity type exists | OPEN |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Upload | `POST /attachments` (base64 in JSON; 15 MiB body, 10 MiB file) | built | BUILT |
| List | `GET /attachments?entityType=&entityId=` | built | BUILT |
| Info | `GET /attachments/:id` | built | BUILT |
| Download | `GET /attachments/:id/content` | built | BUILT |
| Delete | `DELETE /attachments/:id` (audited, `attachment.deleted`) | built | BUILT |
| Entity types | INVOICE, CREDIT_NOTE, PURCHASE_BILL, EXPENSE, CUSTOMER, SUPPLIER, FAIR (attachments.ts) | built | BUILT |
| File types | PDF, PNG, JPEG, WebP, xlsx, docx … (MIME and signature checked) | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Panel | Drop area, file list (name, size, date), Download, Delete | AttachmentDropzone | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Dropzone → base64 → POST | File listed | BUILT |
| 2 | List + download link | File opens | BUILT |
| 3 | Delete with AlertDialog | Removed; audit event | BUILT |
| 4 | Size and type guidance text | Shown before upload | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| File | Dropzone | Up to 10 MiB; allowed types only | BUILT |
| Record | hidden | entityType + entityId | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Upload | POST | Progress, then row | BUILT |
| Wrong type / too big | 400 message from the engine | Alert | BUILT |
| Delete | DELETE | Toast | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No files | "No files attached" | PROPOSAL |
| Uploading | Progress | PROPOSAL |
| Error | Message | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Upload a 1 MB PDF | Listed | action |
| 2 | Open it | Same content | action |
| 3 | Upload 12 MB | Refused naming both figures | error |
| 4 | Rename .exe to .pdf | Refused (signature check) | error |
| 5 | Delete | Gone | action |
| 6 | Reload | Still there | action |
| 7 | Audit log | Shows uploaded and deleted | action |
| 8 | Drag several files | Each listed | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Allow attachments on banking records (statement import, reconciliation)? | No entity type | Add types / no |

---

## Components used (Group 21)

| Component | Screens | Special variant |
|---|---|---|
| PageHeader, DataTable, MoneyText, StatusChip | all | |
| ImportWizard | S21.3 | three amount layouts |
| Sheet, Tabs | S21.4, 21.5 | line panel with Add / Split / Match / Transfer |
| ConfirmDialog (two-step "will post") | S21.4 | lists the entries that will post |
| BackdateConfirm | S21.4 (built), S21.8–9 (needs fix) | |
| CancelWithReversalDialog | S21.8, 21.9, 21.7 (undo) | reason required |
| StatementView | S21.2, 21.7 | money in / money out wording |
| ReportViewer | S21.7 | |
| AttachmentDropzone | S21.10 | |
| LockedPeriodBanner, EmptyState, ErrorState, LoadingState | all | |

### New components needed
| Component | Why | Tag |
|---|---|---|
| ReconcileDifferenceBar | Live "difference" with plain hints, central to S21.6 | PROPOSAL |
| WillPostList | The "this will post…" preview used by every review-queue action | PROPOSAL (within ConfirmDialog) |
| RuleSuggestionChip | Shows a bank rule's suggestion on a line | PROPOSAL |
