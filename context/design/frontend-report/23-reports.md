# Group 23 — Reports (frontend report, groups 20–25)

Tags: SPEC · BUILT · PROTO · PROPOSAL · OPEN. Spec: app-flow §10.1–10.4, §13 reports 1–6 (architecture.md "§13 reports 1–6"), Q18, R13 / S17-6, S10-5, 7d/8c. "Current prototype" = `web/src/App.tsx` `refreshAccounting` / `refreshLedgerViews` and these cards: **Trial Balance, Profit & Loss, Balance Sheet (+ Retained earnings), General Ledger, Outstanding invoices (receivables), Sales by fair, Sales returns, Audit history/Journal entries**. They are plain tables on one long page: no reports home, no filters, no export, no cash/accrual switch. Reports run on load against all dates (`balanceSheetPath()` is the only parameterised call).

## Group intro — screens

| ID | Screen | One-line purpose | Backend status |
|---|---|---|---|
| S23.1 | Reports home | Pick a report | built (all listed reports have routes) |
| S23.2 | ReportViewer (shared shell) | Show any report on screen; refresh, customize, export | shell is new; each report built |
| S23.3 | Customize panel | Change filters and re-run | partial: filters only |
| S23.4 | Trial balance | Net balance of every account | built (NET, S10-5) |
| S23.5 | Profit & Loss (cash / accrual) | Income minus expenses | built (basis switch) |
| S23.6 | Balance sheet | What we own and owe on a date | built (no fair filter) |
| S23.7 | General ledger | Every posting line by account | built |
| S23.8 | Receivables + A/R ageing | Who owes us, how old | built |
| S23.9 | Payables + A/P ageing | Who we owe, how old | built (screen = S20.15) |
| S23.10 | Supplier statement | One supplier's ledger | built (screen = S20.4) |
| S23.11 | Fair reports | Sales per fair; any report filtered by fair | built |
| S23.12 | Cash flow statement (direct method, R13) | Cash in and out by section | built |
| S23.13 | §13 reports 1–6 | Customer statement, balance detail, collections, stock ageing, valuation detail, item profitability | built |
| S23.14 | Other built reports | Sales by item / customer / business / tax, credit notes, returns, transaction list, account detail, stock movements, valuation, low stock, upcoming recurring | built |
| S23.15 | Exports (Q18) | CSV / JSON of reports; .xlsx / PDF after Q16 | partial (19 datasets) |
| S23.16 | Simple report builder (v1) | Pick entity, columns, filter, group, export | not built |

## Shared rules

| Rule | What the screen does | Tag |
|---|---|---|
| R-1 | Reports are shown on screen, never export-only; "Running report…" while loading; "No data for this period"; Retry on error | SPEC §10.2 |
| R-2 | Report filters are strict: the backend answers 400 to a filter the report does not take (`.strict()` schemas), so the Customize panel offers only each report's own filters | BUILT (server.ts query schemas) |
| R-3 | Per business or combined (no businessId = all); fair-by-fair on every report except the Balance Sheet | SPEC §10.2; BUILT |
| R-4 | History items ("Before opening") are left out of document-table reports and ledger reports exclude them untouched | BUILT F (architecture.md) |
| R-5 | Dates `YYYY-MM-DD` on the wire, DD/MM/YY on screen; money as whole paise shown with MoneyText | BUILT / SPEC PRODUCT §9 |
| R-6 | Never show debits/credits to the normal user; trial balance and ledger are the exceptions where the user opens the ledger deliberately | SPEC PRODUCT §9 |
| G1/G2 | Behind login; 400 plain message; 500 ErrorState | BUILT |

---

## S23.1 — Reports home
> The page where the owner picks a report; grouped, searchable.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Sidebar → Reports · `/reports` | PROPOSAL |
| Entry | Sidebar; dashboard tiles; Payables / Receivables links | PROPOSAL |
| Exit | Card → S23.2 with that report | SPEC §10.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Every report in the §10.1 fixed set has a route | see S23.4–S23.14 | built | BUILT |
| Report list / saved reports | none (static list in the screen) | not built | PROPOSAL |
| Report builder | none | not built | SPEC §10.4 |
Current prototype: no home; reports are cards stacked on one page.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Reports", search | PageHeader, Input | PROPOSAL |
| Groups | Financial (P&L, Balance Sheet, Cash Flow, Trial Balance, General Ledger) · Sales and customers · Purchases and suppliers · Stock · Fairs · Banking (reconciliation) | Card grid | PROPOSAL (group names) |
| Footer link | "Build your own report" (v1 simple builder) | Button | SPEC §10.4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Static list of the §10.1 reports with one-line meaning in plain words | All 17 reachable | SPEC §10.1 |
| 2 | Search and groups | Typing filters cards | PROPOSAL |
| 3 | Mark reports not yet available ("Coming") | None in this list | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Report card | Card | title, one-line meaning, group | SPEC §10.1 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click card | Opens ReportViewer | Page change | SPEC §10.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | n/a | SPEC §10.1 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Click every card | Each opens (no 404) | action |
| 2 | Search "stock" | Stock reports only | action |
| 3 | Count cards vs §10.1 list | Same 17 | visual |
| 4 | Keyboard only | Reachable | visual |
| 5 | Plain wording, no "debit" | Yes | visual |
| 6 | Narrow window | Grid reflows | visual |
| 7 | Report that errors | Viewer shows retry | error |
| 8 | Back button | Returns here | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Group names and order | Not specified | Dhruv to approve |
| 2 | Favourite / pinned reports? | Convenience | later |

---

## S23.2 — ReportViewer (shared shell)
> One screen shape for every report: title, filters summary, the table, Customize, Refresh, Export, Print.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | `/reports/:name` with filters in the query string (so Back and bookmarks work) | PROPOSAL |
| Entry | Reports home; links from lists | SPEC §10.2 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Report data | each report's own `GET /reports/...` | built | BUILT |
| Companies/businesses/fairs for pickers | `GET /companies`, `/businesses`, `/fairs` | built | BUILT |
| Account and party names | `GET /accounts`, `/customers`, `/suppliers`, `/items` (reports return codes or ids) | built | BUILT |
| Refresh | re-call the same route | n/a | SPEC §10.2 |
| Server "as at" | The default "today" for as-at reports is the server clock; no route returns it | gap | OPEN |
Current prototype: none (each card renders its own table).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Top bar | Title, "as at / for period", business and fair chips, TodayBadge | PageHeader, TodayBadge | SPEC §10.2 |
| Actions | Customize · Refresh · Export · Print | Button, ExportMenu | SPEC §10.2 |
| Body | ReportViewer table (sticky header, totals row, right-aligned money, grouped sections) | ReportViewer | SPEC §10.2 |
| Footer | "Report run at …", filters used | Text | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Generic table shell with Loading / Empty / Error | Works for trial balance | SPEC §10.2 |
| 2 | Filter state in URL; Refresh button | Reload keeps filters | PROPOSAL |
| 3 | Names lookup (codes to names) | No raw codes shown | BUILT (data) |
| 4 | Customize panel hook (S23.3) | Opens | SPEC §10.3 |
| 5 | ExportMenu hook (S23.15) | CSV works where dataset exists | BUILT |
| 6 | Print stylesheet | Prints clean | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Money | MoneyText | Indian or international grouping per Settings (S24.11) | SPEC PRODUCT §9 |
| Dates | DateInput display | DD/MM/YY | SPEC PRODUCT §9 |
| Negative | MoneyText | minus sign or brackets (OPEN) | OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Refresh | Re-run against latest data | Skeleton then table | SPEC §10.2 |
| Customize | Opens side panel | Sheet | SPEC §10.3 |
| Click a row | Drill to the document or ledger | Navigates | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | "Running report…" | SPEC §10.2 |
| Empty | "No data for this period" | SPEC §10.2 |
| Error | Message + Retry | SPEC §10.2 |
| Filter refused (400) | The backend's message in an Alert | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Open any report | Title, filters, table | visual |
| 2 | Press Refresh after posting a bill | New figures | action |
| 3 | Reload page | Same filters | action |
| 4 | Empty company | "No data for this period" | edge |
| 5 | Stop server | Error + Retry | error |
| 6 | Money columns | Right aligned, same decimals | visual |
| 7 | Print preview | One page wide | visual |
| 8 | 5,000-row report | Scrolls, header sticky | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Negative number style | Accountants differ | -1,000 / (1,000) |
| 2 | Route to read the server's "today" | Default as-at shown to user | add / client clock |

---

## S23.3 — Customize panel
> A side panel on any report to change method, period, filters, grouping, header/footer, then Run; save the customization.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | "Customize" button in ReportViewer opens a Sheet | SPEC §10.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Run with filters | each report route's query (see matrix below) | built | BUILT |
| Save a customization | none | not built | SPEC §10.3 |
| Schedule by email | none (no email) | not built | SPEC §10.3 |
| Group with subtotals | none (rows come ungrouped) | not built | SPEC §10.3 |
| Number format, header/footer | none (screen-side only) | not built | SPEC §10.3 |
Current prototype: none.

Which filters each report accepts (all others are refused with 400):

| Report | businessId | fairId | customerId | itemId | fromDate / toDate | asAtDate | basis | Other |
|---|---|---|---|---|---|---|---|---|
| Trial balance | yes | yes | – | – | – | yes | – | |
| Profit & loss | yes | yes | – | – | yes | – | CASH/ACCRUAL | |
| Balance sheet | yes | **no** | – | – | – | yes | – | |
| General ledger | yes | yes | – | – | yes | – | – | |
| Receivables | yes | yes | yes | – | – | yes | – | |
| Receivables ageing / Payables ageing | yes | – | yes / – | – | – | yes | – | supplierId on payables |
| Payables | yes | – | – | – | – | yes | – | supplierId |
| Sales by customer / business / fair / tax, transactions, transaction detail | yes | yes | yes | – | yes | – | – | |
| Sales by item, credit notes, sales returns | yes | yes | yes | yes | yes | – | – | |
| Cash flow | yes | yes | – | – | `from`,`to` (aliases `fromDate`,`toDate`) | – | – | |
| Customer balance detail, collections | yes | yes | yes | – | – | yes | – | |
| Customer statement | optional | optional | **required** | – | – | – | – | |
| Item profitability | yes | yes | – | yes | yes | – | – | |
| Stock ageing, valuation detail | **no** | – | – | – | – | yes | – | |
| Stock movements | – | yes | yes | yes | yes | – | – | |
| Supplier statement | – | – | – | – | – | – | – | `supplierId` required |
(Source: query schemas in server.ts lines 419–540; cash-flow-routes.ts.)

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Panel tabs | General · Rows/Columns · Filter · Header/Footer | Sheet, Tabs | SPEC §10.3 |
| General | Method (cash/accrual, P&L only), period or as-at, number format | Select, DateInput | SPEC §10.3; BUILT (basis) |
| Filter | Business, Fair, Customer, Item (only those the report takes) | Combobox | BUILT |
| Footer | Run (primary), Save customization | Button | SPEC §10.3 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Panel with Filter tab driven by a per-report list of allowed filters | No 400 from unsupported filters | BUILT |
| 2 | Period presets (This month, Quarter, Financial year, Custom) using fast date entry | Dates fill | SPEC §10.3 |
| 3 | Run | Report re-renders | SPEC §10.3 |
| 4 | Save customization (needs a place to store) | Reload keeps it | OPEN |
| 5 | Group / subtotal, schedule email | Later | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Method | RadioGroup | Cash / Accrual; only on P&L | BUILT |
| Period / As at | DateInput | From not after to | BUILT |
| Business / Fair / Customer / Item | Combobox | optional; per matrix | BUILT |
| Tags filter | – | app-flow lists tags; no tag exists in backend | OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Run | Re-query | Skeleton | SPEC §10.3 |
| Save customization | Stored as a named view | Toast | SPEC §10.3; storage OPEN |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Report without fair filter | Fair control hidden (Balance sheet, stock ageing) | BUILT |
| Invalid dates | Message | SPEC §11 footer |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Set a fair on P&L | Only that fair's figures | action |
| 2 | Open Balance sheet customize | No fair control | visual |
| 3 | From later than To | Blocked | error |
| 4 | Basis Cash on P&L | Different from Accrual when invoices unpaid | action |
| 5 | Clear all filters | Whole-company result | action |
| 6 | Customer statement without customer | Run disabled | error |
| 7 | Date typing "T" | Today | action |
| 8 | Save and reopen | Settings remembered (once built) | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Where are saved customizations stored? (Backend has none; browser storage is per PC) | Persistence | Browser / new table |
| 2 | Tags filter and email scheduling: V1? | Not in backend | defer |
| 3 | Grouping with subtotals: V1 or v2? (app-flow §10.4 says full builder v2) | Scope | confirm |

---

## S23.4 — Trial balance
> Every account's net balance on a date, to prove debits equal credits; for the user who deliberately opens the ledger.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Financial → Trial balance · `/reports/trial-balance` | SPEC §10.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Data | `GET /reports/trial-balance?businessId=&fairId=&asAtDate=` (server.ts 1678) → rows `{account, debitPaise, creditPaise}` | built | BUILT |
| **NET balances** | Each account shows its NET balance on one side only (S10-5); the prototype used to print gross movements, now Rs 15,250 a side in the worked example | built | SPEC S10-5 |
| Account names | rows carry only the code; names from `GET /accounts` | built | BUILT |
| Export | dataset `trial-balance` (honours businessId only) | built | BUILT |
Current prototype: **"Reports → Trial Balance" card** (`trialBalance` state, `/reports/trial-balance`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Table | Account (name + code), Debit side, Credit side | ReportViewer, MoneyText | BUILT |
| Totals row | Total debit, total credit, "Balanced" tick | TotalsPanel | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Rows with account names | Names, not codes | BUILT |
| 2 | Totals row and balanced check | Both sides equal | BUILT (S10-5) |
| 3 | Row click → general ledger of that account | Opens S23.7 filtered | PROPOSAL |
| 4 | As-at, business, fair filters | Re-run | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Account | Text | name + code | BUILT |
| Debit / Credit | MoneyText | Net; one is 0 | SPEC S10-5 |
| Words | Column header | "Debit" and "Credit" appear here by design (ledger view) | SPEC PRODUCT §9 exception |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Row click | Drill to ledger | Navigates | PROPOSAL |
| Export | CSV | Download | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No postings yet" | PROPOSAL |
| Not balanced | Red alert (should never happen) | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | October worked example | Rs 15,250 a side (S10-5 figure) | action |
| 2 | Totals equal | Yes | action |
| 3 | An account with equal debit and credit | Shows 0 | edge |
| 4 | As-at before first entry | Empty | edge |
| 5 | Filter a fair | Only fair-tagged lines | action |
| 6 | Cancel a bill | Net of reversal | action |
| 7 | Export vs screen | Same | action |
| 8 | Alignment | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Show zero-balance accounts? | Length | hide by default |

---

## S23.5 — Profit & Loss (cash / accrual)
> Income minus expenses for a period, on the books as posted (accrual) or as cash moved (cash).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Financial → P&L · `/reports/profit-and-loss` | SPEC §10.1 |
| Spec | Cash/accrual per report (spec) vs per company (current); 7d / 8c accepted on trust (S11-13) | SPEC DD §4.5; S11-13 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Data | `GET /reports/profit-and-loss?businessId=&fairId=&fromDate=&toDate=&basis=` (server.ts 1680) → income, expenses, totals, net profit, basis, grossSales, gstOnSales | built | BUILT |
| Default basis | omitted = the company's stored `accounting_basis`, else ACCRUAL (companyInput accepts it at creation; no route changes it later) | built | BUILT |
| Cash view | derived from documents and payments, recognised on the cash date; supplier settlement discount recognised on payment date | built | BUILT (7d, 8c: accepted on trust) |
| Export | dataset `profit-and-loss` (Q18) | built | BUILT |
Current prototype: **"Financial statements → Profit & Loss" card** (`profitAndLoss` state).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Top | Period, business, fair, Basis toggle (Accrual / Cash) | ReportViewer header | BUILT |
| Body | Income lines, Expense lines, Total income, Total expenses, **Net profit** | ReportViewer | BUILT |
| Side note | Gross sales including GST and GST collected (memo lines) | Card | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Table with account names | Net profit equals income minus expenses | BUILT |
| 2 | Period and fair filters | Fair P&L matches S22.3 | BUILT |
| 3 | Basis toggle with plain help ("Cash = when money moved") | Figures change | BUILT |
| 4 | Memo lines for GST | Visible | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Account | Text | name | BUILT |
| Amount | MoneyText | natural direction | BUILT |
| Basis chip | Badge | shows which view | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Toggle basis | Re-run | Skeleton | BUILT |
| Row click | Drill to ledger of that account | Navigates | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No postings | "No data for this period" | SPEC §10.2 |
| History items | Excluded | BUILT F |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Invoice Rs 10,000 unpaid, accrual | Income 10,000 | action |
| 2 | Same, cash basis | Income 0 | action |
| 3 | Receive Rs 4,000 | Cash income 4,000 | action |
| 4 | Bill Rs 5,000 unpaid | Accrual expense; cash none | action |
| 5 | October approved figures | Match (ACCEPTANCE test) | action |
| 6 | Fair filter | Only fair lines | action |
| 7 | Credit note | Net of it | edge |
| 8 | GST sales | In memo, not income | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Basis is a company setting today; spec says per report. Keep toggle on the report? | Two rules | toggle / setting only |
| 2 | Show comparison period? | Not built | later |

---

## S23.6 — Balance sheet
> What the company owns, owes and is worth on one date; retained earnings split into brought-forward and this year.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Financial → Balance sheet · `/reports/balance-sheet` | SPEC §10.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Data | `GET /reports/balance-sheet?businessId=&asAtDate=` (server.ts 1682) → assets, liabilities, equity, totals, retainedEarnings (brought forward + profit for the year) | built | BUILT |
| Fair filter | refused (400): no per-fair Balance Sheet | by design | SPEC §8.3, §10.2 |
| Year split | uses financial years (S23 prototype card "Financial years") | built | BUILT (R5) |
| Overdraft / cash credit | shown under borrowing / liabilities | built | SPEC S15-4 |
| Export | dataset `balance-sheet` | built | BUILT |
Current prototype: **"Financial position → Balance Sheet" card** with "Retained earnings"; `balanceSheetPath()` builds the as-at query.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Top | As-at date, business | ReportViewer header | BUILT |
| Body | Assets · Liabilities · Equity (incl. retained earnings brought forward / this year) · totals | ReportViewer | BUILT |
| Check | "Assets = Liabilities + Equity" tick | Badge | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Three sections with totals | Totals tie | BUILT |
| 2 | Retained-earnings breakdown | Two lines | BUILT |
| 3 | As-at + business filter; no fair control | Works | BUILT |
| 4 | Account names, drill to ledger | Works | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Account | Text | name | BUILT |
| Balance | MoneyText | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Change as-at | Re-run | Skeleton | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No FY defined | Retained earnings shown as one line? | OPEN |
| Empty | message | SPEC §10.2 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Totals | Assets equal liabilities plus equity | action |
| 2 | Add a financial year | Retained earnings splits | action |
| 3 | As-at last month | Earlier position | action |
| 4 | Payables line vs S20.15 | Equal | action |
| 5 | Receivables line vs S23.8 | Equal | action |
| 6 | Overdraft | Under borrowing | edge |
| 7 | Fair control | Absent | visual |
| 8 | Alignment | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Behaviour with no financial year | Not read | check |

---

## S23.7 — General ledger
> Every posting line, account by account, with transaction date; for tracing a figure.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Financial → General ledger · `/reports/general-ledger` | SPEC §10.1 |
| Entry | Row drill from other reports | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Data | `GET /reports/general-ledger?businessId=&fairId=&fromDate=&toDate=` (server.ts 1684) → rows: entry id, source id/type, posted time, **entry date**, description, reversal flag, account, debit, credit | built | BUILT |
| Date meaning | Use `entryDate` (business date), never `postedAt` (when written) | built | SPEC (repository.ts GeneralLedgerRow note) |
| Journal list | `GET /journal-entries` | built | BUILT |
| Export | dataset `journal-entries` | built | BUILT |
| Per-account running balance | not in the route (rows only) | partial | PROPOSAL |
Current prototype: **"Report detail → General Ledger" card** (`generalLedger`), and "Journal entries" under Audit history.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Filters | Period, business, fair, account | FilterBar | BUILT |
| Table | Date, Account, Description, Source, Debit, Credit, Reversal tag | ReportViewer | BUILT |
| Grouping | Group by account with subtotal | Accordion | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Flat table | Rows load | BUILT |
| 2 | Account filter (screen side) and grouping | Subtotals tie to trial balance | PROPOSAL |
| 3 | Source link: opens invoice/bill/payment | Works | PROPOSAL |
| 4 | Reversal rows labelled "Reversal of…" | Visible | BUILT (flag) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Date | Text | entry date | BUILT |
| Debit / Credit | MoneyText | ledger view | SPEC PRODUCT §9 |
| Source type | Badge | friendly label | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click source | Opens document | Navigates | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Large | Paginate | PROPOSAL |
| Empty | message | SPEC §10.2 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Post one invoice | Two or more lines, equal debit and credit | action |
| 2 | Cancel it | Reversal lines appear | action |
| 3 | Back-dated bill | Appears under its transaction date | edge |
| 4 | Account subtotals vs trial balance | Equal | action |
| 5 | Period filter | Rows within | action |
| 6 | Fair filter | Tagged only | action |
| 7 | 10,000 rows | Paginates | edge |
| 8 | History items | Not present | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Account filter: add to route or filter on screen? | Route has none | add / screen |

---

## S23.8 — Receivables + A/R ageing
> Who owes us money, per document and per customer, and how overdue. Sales-side twin of S23.9.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Sales → Receivables / A/R ageing · `/reports/receivables`, `/reports/receivables-ageing` | SPEC §10.1 ("A/R aging", "Open invoices") |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Open items | `GET /reports/receivables?businessId=&customerId=&fairId=&asAtDate=` (server.ts 1707) | built | BUILT |
| Ageing | `GET /reports/receivables-ageing?businessId=&customerId=&asAtDate=` (server.ts 1638; **no fair filter**) → rows per customer + bucket totals | built | BUILT |
| Known limit | Ageing counts settlement as it stands today, not as at the date | built limit | BUILT |
| Export | none for these two (Customer balance detail, S23.13, is exported) | not built | OPEN |
Current prototype: **"Receivables → Outstanding invoices" card** (`receivables`, `/reports/receivables`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | As-at, business, fair (open items only), customer | ReportViewer header | BUILT |
| Tabs | Open invoices · Ageing | Tabs | BUILT |
| Table | Number, Customer, Date, Fair, Total, Paid, Outstanding, age; opening balances marked OPENING | ReportViewer | BUILT |
| Ageing | Customer × bands, totals row | ReportViewer | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Open items | Total = Balance Sheet receivables | BUILT |
| 2 | Ageing tab | Buckets add to total | BUILT |
| 3 | Row click → invoice or customer statement | Works | PROPOSAL |
| 4 | Footnote on the as-at limit | Visible | BUILT (limit) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Kind | Badge | INVOICE or OPENING | BUILT |
| Outstanding | MoneyText | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Change as-at | Re-run | Skeleton | BUILT |
| Click row | Open document | Navigates | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "Nothing outstanding" | PROPOSAL |
| History items | Excluded | BUILT F |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Invoice Rs 15,000 unpaid | Shown | action |
| 2 | Part payment | Outstanding falls | action |
| 3 | Total vs Customer Balance Detail | Equal | action |
| 4 | Ageing buckets sum | Equals total | action |
| 5 | Fair filter on open items | Only that fair | action |
| 6 | Fair filter on ageing | Not offered | visual |
| 7 | Cancelled invoice | Absent | edge |
| 8 | Opening balance | Row OPENING | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Add fair to ageing? | Inconsistent with R-3 | add / accept |

---

## S23.9 — Payables + A/P ageing
> The purchases-side twin. Screen is specified in full as **S20.15**; this entry is the Reports-home link.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Purchases → Payables / A/P ageing → opens S20.15 | SPEC §10.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Open items | `GET /reports/payables` (server.ts 1634) | built | BUILT |
| Ageing | `GET /reports/payables-ageing` (server.ts 1640) | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Whole page | Same as S20.15, inside ReportViewer | ReportViewer | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Route alias to the S20.15 page | Both entry points open it | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| as S20.15 | | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Open | S20.15 | Page | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| as S20.15 | | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Open from Reports | Same page as from Purchases | visual |
| 2 | Customize panel | Business, supplier, as-at only | visual |
| 3 | Totals vs S20.15 | Equal | action |
| 4 | Back button | Returns to Reports | action |
| 5 | Breadcrumb | Reports > Payables | visual |
| 6 | Print | Works | action |
| 7 | Export | Not offered (none) | edge |
| 8 | Same figures after refresh | Yes | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | See S20.15 | | |

---

## S23.10 — Supplier statement
> One supplier's ledger. Screen is specified in full as **S20.4**; this is the Reports-home entry.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Purchases → Supplier statement (pick supplier first) → S20.4 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Data | `GET /reports/supplier-statement?supplierId=` (server.ts 1642) | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Picker | Supplier Combobox, then S20.4 | PartyPicker | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Picker then S20.4 | Opens | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Supplier | PartyPicker | Required (route refuses without it) | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Pick | Loads statement | Skeleton | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No supplier chosen | "Choose a supplier" | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Open without supplier | Prompt | visual |
| 2 | Choose one | Statement | action |
| 3 | Closing vs payables | Equal | action |
| 4 | Customize | Only supplier (no dates) | visual |
| 5 | Inactive supplier | Still reportable | edge |
| 6 | Print | OK | action |
| 7 | Export | Not available | edge |
| 8 | Back | Returns | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | See S20.4 | | |

---

## S23.11 — Fair reports
> Sales per fair, plus every report filtered by one fair; the owner's fair-by-fair view.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Fairs → Sales by fair · `/reports/fair-sales`; fair detail P&L (S22.3) | SPEC §8.3, §10.2 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Sales per fair | `GET /reports/fair-sales?businessId=&fairId=&customerId=&fromDate=&toDate=` (server.ts 1710): count, invoiced, credit notes, net sales (GST excluded) | built | BUILT |
| Sales by fair (detailed) | `GET /reports/sales-by-fair` (server.ts 1693) same filters | built | BUILT |
| Any report by fair | `fairId` on P&L, trial balance, GL, receivables, sales reports, cash flow, balance detail, collections, item profitability, stock movements | built | BUILT |
| Difference between fair-sales and sales-by-fair | both exist; the second not read | unverified | OPEN |
Current prototype: **"Fair reporting → Sales by fair" card** and **"Returns reporting → Sales returns"**.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Table | Fair, Invoices, Invoiced, Credit notes, Net sales | ReportViewer | BUILT |
| Links | Row → fair detail S22.3 | | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Fair-sales table | Matches the prototype card | BUILT |
| 2 | Date and business filters | Works | BUILT |
| 3 | Row drill | Opens fair | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Net sales | MoneyText | invoiced minus credit notes, GST excluded (GST is not the fair's income) | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Row click | Fair detail | Navigates | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No fairs | "No fair sales" | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Invoice two fairs | Two rows | action |
| 2 | Credit note | Net falls | action |
| 3 | GST invoice | Net excludes GST | edge |
| 4 | Date filter | Only within | action |
| 5 | Sum of fairs vs total sales | Parts add up | action |
| 6 | Cancelled invoice | Absent | edge |
| 7 | Row click | Opens fair | action |
| 8 | Alignment | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Keep both `fair-sales` and `sales-by-fair`? | Duplicates | verify |

---

## S23.12 — Cash flow statement (direct method, R13)
> Cash received and paid in a period, in three sections, tying to opening and closing cash.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Financial → Cash flow · `/reports/cash-flow` | SPEC §10.1; S17-6 |
| Method | Direct method only | SPEC S17-6 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Data | `GET /reports/cash-flow?businessId=&fairId=&from=&to=` (cash-flow-routes.ts 43; `fromDate` / `toDate` accepted as aliases) → opening cash, sections {operating, investing, financing} lines `{label, inflow, outflow, net}`, totals, net change | built | BUILT |
| Section setting per account | `PUT /chart-accounts/:code/cash-flow-section {section}` (cash-flow-routes.ts 48) — shown in S24.6 | built | BUILT |
| Rules | Capital, Opening Balance Equity, Loans → Financing; everything else Operating unless set; internal transfers are not flows; OD/CC counts as cash only if "part of cash management" | built | SPEC S17-6, S15-4 |
| Tie | opening + net change = closing cash from the trial balance | built | SPEC architecture R13 |
| Export | none | not built | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Period, business, fair | ReportViewer header | BUILT |
| Body | Cash at start · Operating (received from customers, paid to suppliers, paid for expenses, other income) · Investing · Financing · Net change · Cash at end | ReportViewer | BUILT |
| Check | "Ties to cash and bank balances" tick | Badge | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Three sections and totals | Net change right | BUILT |
| 2 | Opening and closing cash and the tie | Equal to trial balance cash+bank | BUILT |
| 3 | Link to S24.6 to change an account's section | Opens | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Inflow / Outflow / Net | MoneyText | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Change period | Re-run | Skeleton | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No cash movement | "No cash flows in this period" | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Receive Rs 5,000 from customer | Operating inflow | action |
| 2 | Pay supplier Rs 2,000 | Operating outflow | action |
| 3 | Internal transfer cash to bank | Not shown as a flow | edge |
| 4 | Capital introduced | Financing | action |
| 5 | Opening + net = closing | Equal | action |
| 6 | Set an asset account to Investing | Moves | action |
| 7 | Overdraft account not part of cash management | Financing, not cash | edge |
| 8 | Receipt against an opening balance | Is a flow | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Export (PDF) for cash flow? | Not in Q18 list | add |

---

## S23.13 — §13 reports 1–6
> Customer statement, Customer balance detail, Collections, Stock ageing, Inventory valuation detail, Item profitability (built in session 13; each ties to an existing total).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports → Sales and customers / Stock · `/reports/<name>` | SPEC §10.1; architecture "§13 reports 1–6" |

### 2. Backend reality
| # | Report | Route (file) | Must tie to | Export dataset | Tag |
|---|---|---|---|---|---|
| 1 | Customer statement | `GET /reports/customer-statement?customerId=` required (+businessId, fairId) (server.ts 1664) | customer's outstanding | `customer-statement` | BUILT |
| 2 | Customer balance detail | `GET /reports/customer-balance-detail` (server.ts 1666) | = receivables total | `customer-balance-detail` | BUILT |
| 3 | Collections | `GET /reports/collections` (server.ts 1668) | subset of balance detail | `collections` | BUILT |
| 4 | Stock ageing | `GET /reports/stock-ageing?asAtDate=` (server.ts 1658); bands 0–30, 31–60, 61–90, over 90 | = Inventory valuation | `stock-ageing` | BUILT |
| 5 | Inventory valuation detail | `GET /reports/inventory-valuation-detail?asAtDate=` (server.ts 1660) | = valuation by item | `inventory-valuation-detail` | BUILT |
| 6 | Item profitability | `GET /reports/item-profitability` (server.ts 1670) | COGS = COGS account; revenue = Sales by item | `item-profitability` | BUILT |
Do NOT do: show cash invoices on the statement, net unapplied credit, roll back settlements for an as-at date, filter stock by business or fair, spread discount or GST across lines, store a margin % (architecture.md table).
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Each report | ReportViewer with its filters; Customer statement via StatementView | ReportViewer, StatementView | BUILT |
| Collections | Oldest first; "no due date → invoice date, row says so" | ReportViewer | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Customer statement with customer picker | Closing = outstanding | BUILT |
| 2 | Balance detail with customer subtotals | Total = receivables | BUILT |
| 3 | Collections with phone/email columns and days overdue | Sorted oldest first | BUILT |
| 4 | Stock ageing bands | Buckets = valuation | BUILT |
| 5 | Valuation detail lots | Sums = valuation by item | BUILT |
| 6 | Item profitability | Gross margin computed on screen | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Gross margin | MoneyText / % | computed on screen (not stored) | SPEC architecture #6 |
| Undated stock layers | Note | "counted and shown" | SPEC architecture #4 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Export | CSV (all six have datasets) | Download | BUILT (Q18) |
| Row drill | Document | Navigates | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Customer statement without customer | "Choose a customer" | BUILT (required) |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Customer owing Rs 15,000 | Statement closing 15,000 (hand example) | action |
| 2 | Balance detail total vs receivables | Equal | action |
| 3 | Collections vs balance detail | Subset | action |
| 4 | Stock ageing total vs valuation | Equal | action |
| 5 | Valuation detail by item | Equal valuation | action |
| 6 | Item profitability COGS vs COGS account | Equal | action |
| 7 | Export CSV | Opens in Excel | action |
| 8 | Fair filter on statement | Only that fair | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | One screen per report or a tabbed pack? | Layout | per report |

---

## S23.14 — Other built reports
> Every other report route the backend already has, so none is left without a screen.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Reports home groups · `/reports/<name>` | PROPOSAL |

### 2. Backend reality
| Report | Route (file) | In app-flow §10.1? | Tag |
|---|---|---|---|
| Sales by item | `GET /reports/sales-by-item` (server.ts 1675) | yes | BUILT |
| Sales by customer | `GET /reports/sales-by-customer` (1689) | yes | BUILT |
| Sales by business | `GET /reports/sales-by-business` (1691) | no | BUILT |
| Sales by tax | `GET /reports/sales-by-tax` (1695) | no | BUILT |
| Credit notes | `GET /reports/credit-notes` (1697) | no (sales returns §7.4) | BUILT |
| Sales returns | `GET /reports/sales-returns` (1699) | no | BUILT |
| Transaction list by date | `GET /reports/transactions` (1701) | yes | BUILT |
| Transaction detail by account | `GET /reports/transaction-detail` (1703) | yes | BUILT |
| Stock movements | `GET /reports/stock-movements` (1705) | no | BUILT |
| Inventory valuation summary | `GET /reports/inventory-valuation` (1655); `GET /inventory/stock` for quantity on hand | yes | BUILT |
| Low stock | `GET /reports/low-stock` (1672) | yes (alert) | BUILT |
| Upcoming recurring invoices | `GET /reports/upcoming-recurring-invoices` (1709) | no | BUILT |
| Bank reconciliation report | `GET /reconciliations/:id/report` | no | BUILT (S21.7) |
Current prototype: "Sales returns" card (`creditNotes` with status FINALIZED).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Each | ReportViewer with that report's filters (matrix in S23.3) | ReportViewer | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | One generic table renderer driven by column definitions | Each report shows | PROPOSAL |
| 2 | Per-report filter lists | No 400s | BUILT |
| 3 | Names lookup | No raw ids | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Columns | per report | Not read in detail in this pass | OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Open from home | Viewer | Page | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Standard | R-1 | SPEC §10.2 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Sales by item vs invoices | Equal (header discount and GST not spread) | action |
| 2 | Sales by tax | GST split matches invoices | action |
| 3 | Credit notes report vs sales returns | Consistent | action |
| 4 | Transaction detail by account | Same as GL for that account | action |
| 5 | Stock movements with fair | Only tagged | action |
| 6 | Inventory valuation vs stock ageing | Equal | action |
| 7 | Low stock | Items under threshold | action |
| 8 | Upcoming recurring | Next run dates | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Which of the non-§10.1 reports appear on the home page? | Spec lists a fixed set | show all / only §10.1 |

---

## S23.15 — Exports (Q18)
> Download a report or list as a file for Excel or the CA; CSV and JSON now, .xlsx and PDF after the Q16 install.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | ExportMenu on every report and list; also Admin → Export (S25.6) | SPEC §10.2, §12.5 |
| Rulings | Q18 "every report exports (P&L, BS, six §13 reports)"; Q16 installs approved in principle, not yet installed (SheetJS and pdfkit proposed) | SPEC Q16, Q18 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Export | `GET /exports/:dataset?format=csv|json&companyId=&businessId=` + the report's own filters (`fairId, customerId, itemId, fromDate, toDate, asAtDate, basis`) (export-routes.ts 33) | built | BUILT |
| Datasets (19) | customers, suppliers, items, invoices, credit-notes, payments, purchase-bills, supplier-payments, stock-movements, journal-entries, trial-balance, profit-and-loss, balance-sheet, customer-statement, customer-balance-detail, collections, stock-ageing, inventory-valuation-detail, item-profitability (exports.ts) | built | BUILT |
| No dataset | general ledger as such (journal-entries is close), receivables, payables, ageing, supplier statement, fair sales, cash flow, sales-by-*, expenses, bank data | not built | OPEN |
| File format | CSV: UTF-8 with BOM, CRLF, money as 1234.50, formula guard on text; JSON: same columns | built | BUILT |
| .xlsx / PDF | not built | pending Q16 install approval | SPEC Q16 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| ExportMenu | "Download CSV", "Download JSON", greyed "Excel (.xlsx) — coming", "PDF — coming" | ExportMenu, DropdownMenu | BUILT / SPEC Q16 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | ExportMenu calling the dataset with the report's current filters | File downloads named `<dataset>-<date>.csv` | BUILT |
| 2 | Hide the menu on reports without a dataset | Not shown | PROPOSAL |
| 3 | Add .xlsx / PDF items | After install | SPEC Q16 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Format | Menu item | csv or json | BUILT |
| Filters | passed through | same as the screen | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Download | GET with Content-Disposition | Browser download | BUILT |
| Unknown dataset | 400 "Choose one of…" | Alert | BUILT |
| Filter the dataset refuses | 400 naming it | Alert | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Large export | Spinner | PROPOSAL |
| Failure | Alert | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Export P&L CSV | Sections and amounts, Excel opens it | action |
| 2 | Export with fair filter | Same as screen | action |
| 3 | Text starting with "=" in a name | Quoted with a leading apostrophe | edge |
| 4 | Re-import an exported invoices file | Round trip works | edge |
| 5 | Amount Rs 1,234.50 | `1234.50` | visual |
| 6 | Report with no dataset | No menu | visual |
| 7 | Hindi characters | Display right (UTF-8 BOM) | edge |
| 8 | File name | dataset-date | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Datasets for the reports without one (receivables, payables, cash flow, fair sales…) | Q18 lists only some | add / CSV from screen |
| 2 | Q16 packages: approve install? | .xlsx / PDF | yes / no |

---

## S23.16 — Simple report builder (v1)
> Pick an entity, columns, filter, group with subtotals, export. **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Reports home → "Build your own report" | SPEC §10.4 |
| Scope | Full pivot, group-by-3, group-by-custom-field is v2 | SPEC §10.4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Entity data | lists only (`GET /invoices`, `/customers`, …); no generic query route | not built | SPEC §10.4 |
| Export | datasets above | partial | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Wizard | Entity → Columns → Filter → Group → Export | ImportWizard-style stepper | SPEC §10.4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | Decide whether built on the 19 export datasets or a new route | Decision | OPEN |
| 1 | Entity and column pickers | Table shows chosen columns | SPEC §10.4 |
| 2 | Filter, group with subtotals | Subtotals right | SPEC §10.4 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Entity | Select | from the dataset list | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Run / Export | Builds and downloads | Toast | SPEC §10.4 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Not available | Hidden until built | PROPOSAL |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Customers + city | Rows | action |
| 2 | Group by customer | Subtotals | action |
| 3 | Filter by date | Only within | action |
| 4 | Export | CSV | action |
| 5 | Empty result | Message | edge |
| 6 | Too many columns | Scroll | visual |
| 7 | Save report | OPEN | edge |
| 8 | Totals tie to standard report | Equal | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Is the builder part of the V1 backend aim? | Nothing exists | Yes / defer |

---

## Components used (Group 23)

| Component | Screens | Special variant |
|---|---|---|
| ReportViewer | S23.2, 4–14 | sticky header, totals row, drill links |
| ReportCustomizePanel | S23.3 | filter list driven per report |
| ExportMenu | all reports | CSV / JSON now; xlsx / PDF greyed |
| StatementView | S23.13 (customer statement), S20.4 | |
| TodayBadge | S23.2 | shows app "today" |
| FilterBar, DateInput, Combobox, Tabs, Card, Badge | various | |
| MoneyText | all | Indian / international grouping |
| EmptyState, ErrorState, LoadingState | all | texts from app-flow §10.2 |

### New components needed
| Component | Why | Tag |
|---|---|---|
| ReportDrillLink (row → document or ledger) | Tracing a figure | PROPOSAL |
| TieCheckBadge ("Ties to Balance Sheet") | Shows reports agree | PROPOSAL |
