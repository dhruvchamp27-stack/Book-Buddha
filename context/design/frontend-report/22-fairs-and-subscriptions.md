# Group 22 — Fairs (Projects) & subscriptions (frontend report, groups 20–25)

Tags: SPEC · BUILT · PROTO · PROPOSAL · OPEN. Spec sources: app-flow §8 (fairs), §9 (subscriptions); PRD §5.8; rulings S16-9(3), S17-2 (no sub-customer list for fair buyers), host-customer rule (invoice routes). "Current prototype" = `web/src/App.tsx`: the only fair features are **a fair dropdown on the invoice form** (`fairs` loaded in `selectCompany`), the **"Sales by fair" card** (`/reports/fair-sales`) and a buyer name/contact pair on the invoice form (`buyerName`, `buyerContact` state). There is no fair list, create form, detail or P&L screen, and nothing at all for subscriptions.

## Group intro — screens

| ID | Screen | One-line purpose | Backend status |
|---|---|---|---|
| S22.1 | Fair list | Browse fairs | built (list) |
| S22.2 | Create / edit fair | Name, host customer, dates | create built; **edit not built** |
| S22.3 | Fair detail + P&L | One fair's own profit and loss, invoices, costs, stock | partial (P&L via report filter; no fair detail route) |
| S22.4 | Fair invoicing | Fast at-fair billing, Save & New; invoice goes to the host customer | built (invoice routes) |
| S22.5 | End of fair — incentive | Record the school incentive as an expense (+ optional stock adjustment) | built (expense + stock routes) |
| S22.6 | Subscription flag (on customer) | Pre-fill "Deliver over time" for a customer | **not built** |
| S22.7 | Subscription advance invoice | Bill in advance; revenue deferred | **not built** (only the UNEARNED_REVENUE account exists) |
| S22.8 | Linked challan (delivery) | Each delivery recognises revenue | **not built** (no challan anywhere) |
| S22.9 | Variance / settlement | Period-end settlement: refund, carry forward or balance invoice | **not built** |

## Shared rules (as Group 20, plus fair rules)

| Rule | What the screen does | Tag |
|---|---|---|
| G1/G2 | Behind login; 400 plain message in an Alert; 500 → ErrorState | BUILT (server.ts) |
| G3 | Earlier calendar month than "today" → BackdateConfirm → `confirmBackdatedMonth` (on finalise / payment / stock movement). Source of "today" is open (see S20.7 Q-G) | SPEC G/Q12; BUILT |
| G4 | Locked year refuses posting | BUILT |
| F1 Host customer | A fair invoice's customer **must be the fair's host customer** or the save is refused ("Invoice customer must be the fair host customer.") and the fair must be in the same company. So the screen fills the customer itself and does not offer a customer picker | BUILT (repository.ts ~5415); SPEC app-flow §8.2 |
| F2 One stock pool | Fairs tag movements; stock is one shared pool; no per-fair Balance Sheet (the balance-sheet route refuses `fairId`) | SPEC app-flow §8.3; BUILT (asAtReportQuery is strict) |
| F3 No sub-customer list | Buyer name/contact stay on the invoice only; no list or report of fair buyers | SPEC S17-2 |

---

## S22.1 — Fair list
> Every fair of the company; where the user finds a fair and starts new ones.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Sidebar → Fairs · `/fairs` | PROPOSAL |
| Entry | Sidebar; dashboard; invoice form fair picker "see all" | PROPOSAL |
| Exit | Row → S22.3; "New fair" → S22.2 | SPEC app-flow §8.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /fairs?companyId=` (server.ts 846) → id, company, host customer, name, startsAt, endsAt | built | BUILT |
| Sales per fair | `GET /reports/fair-sales` (server.ts 1710): invoice count, invoiced, credit notes, net sales (GST excluded) | built | BUILT |
| Active / Inactive for fairs | R14 will add `active` to fairs | not built | SPEC S18-2 |
| Export | none (no fairs dataset) | not built | OPEN |
Current prototype: a dropdown only (`fairs` state); "Sales by fair" card shows `/reports/fair-sales`.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Fairs", primary "New fair" | PageHeader | SPEC §8.1 |
| Filter | Search, date range, Hide ended | FilterBar | SPEC §8.1 ("filter") |
| Table | Name · Host customer · Starts · Ends · Net sales · Status | DataTable, MoneyText, StatusChip | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Table on `GET /fairs`, host name from customers list | Fairs listed | BUILT |
| 2 | Net sales column from fair-sales | Matches S22.3 | BUILT |
| 3 | Ongoing / Ended status from dates (no stored status) | Chips right | PROPOSAL |
| 4 | Empty state "No fairs yet" | Shown | SPEC §8.1 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Name | link | | BUILT |
| Host customer | Cell | looked up by `hostCustomerId` | BUILT |
| Dates | Cell | optional both | BUILT |
| Net sales | MoneyText | net of credit notes, GST excluded | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Row click | Opens S22.3 | Page change | PROPOSAL |
| New fair | Opens S22.2 | Sheet | SPEC §8.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No fairs yet" | SPEC §8.1 |
| Loading / error | Skeleton / Retry | SPEC Part D |
| Inactive (after R14-2) | Hidden and frozen | SPEC S18-2 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | No fairs | Empty text | visual |
| 2 | Create one | Appears | action |
| 3 | Invoice a fair, reload | Net sales updates | action |
| 4 | Credit note against a fair invoice | Net sales falls | action |
| 5 | Fair without dates | Dates show "—" | edge |
| 6 | Two fairs same host | Both listed | edge |
| 7 | GST on invoices | Not in net sales | edge |
| 8 | Column alignment | Right aligned money | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | What defines "ended"? R14-Q5 default: end date passed; no end date cannot be made inactive | Hides fairs | confirm |
| 2 | Export list? | none | add / skip |

---

## S22.2 — Create / edit fair
> Create a fair tied to one host customer; the host school is an ordinary customer.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | S22.1 "New fair" (Sheet) | SPEC §8.2 |
| Exit | Save → S22.3 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /fairs {companyId, hostCustomerId, name, startsAt?, endsAt?}` → 201 `{id}` (server.ts 1086); host must exist in the company | built | BUILT |
| Edit | none (no PATCH /fairs) | **not built** | BUILT (absent) |
| Delete | none | not built | BUILT (absent) |
| Host picker | `GET /customers?companyId=` | built | BUILT |
Current prototype: none (fairs are not even creatable from the screen; `submitSetup` makes company, business, customer, item only).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Sheet | Name, host customer, start, end | Form, Input, PartyPicker, DateInput | BUILT |
| Footer | Save, Cancel | Button | SPEC §8.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form with name and host | Fair saves | BUILT |
| 2 | Host PartyPicker with "create new customer" | New host selectable | SPEC §8.2 |
| 3 | Dates | Saved | BUILT |
| 4 | Edit mode | Awaits an edit route | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Name | Input | Required | SPEC §8.2 |
| Host customer | PartyPicker | Required; ordinary customer, no special field | SPEC §8.2 |
| Starts / Ends | DateInput | Optional; end not before start (not checked in backend) | BUILT; OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | POST | Toast, opens detail | BUILT |
| Missing name or host | Blocked | Field message | SPEC §8.2 |
| Wrong-company host | 400 message | Alert | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Saving / error | Standard | SPEC §11 footer |
| Edit | Not available | OPEN |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Name + host | Created | action |
| 2 | No host | Blocked | error |
| 3 | No name | Blocked | error |
| 4 | End before start | Check behaviour | edge |
| 5 | Create host inline | Selected | action |
| 6 | Duplicate fair name | Allowed? check | edge |
| 7 | Tab order | Logical | visual |
| 8 | Try to change host later | Not possible (no edit) | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Edit fair (name, dates)? R14-Q5 needs an end date to be settable | No route | Add PATCH |
| 2 | May the host be changed after invoices exist? | Invoices point to the host | No / yes |

---

## S22.3 — Fair detail + P&L
> One fair on one page: its own profit and loss, its invoices, costs and stock; where the owner judges a fair.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Fairs → row · `/fairs/:id` | PROPOSAL |
| Exit | "New fair invoice" → S22.4; "End of fair" → S22.5; reports fair-by-fair → S23 | SPEC §8.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Fair record | from `GET /fairs` (no get-by-id) | partial | BUILT |
| P&L | `GET /reports/profit-and-loss?fairId=&fromDate=&toDate=&basis=` (server.ts 1680) | built | BUILT |
| Sales summary | `GET /reports/fair-sales` | built | BUILT |
| Invoices | `GET /invoices?businessId=` (no fair filter; each invoice carries `fairId`, so filter on screen) | partial | BUILT |
| Costs | `GET /expenses` and `/purchase-bills` carry a fair tag but have no fair filter | partial | BUILT |
| Stock moves of the fair | `GET /reports/stock-movements?fairId=` (server.ts 1705) | built | BUILT |
| Ledger of the fair | `GET /reports/general-ledger?fairId=`, `/reports/transactions?fairId=`, `/reports/trial-balance?fairId=` | built | BUILT |
| No per-fair Balance Sheet | balance-sheet refuses `fairId` | by design | SPEC §8.3 |
| Files | `/attachments` entity FAIR | built | BUILT |
Current prototype: only the "Sales by fair" card.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Fair name, host, dates, buttons New fair invoice · End of fair | PageHeader | SPEC §8.3 |
| P&L card | Sales, other income, costs, profit (cash/accrual toggle) | Card, MoneyText | BUILT |
| Tabs | Invoices · Costs · Stock · Ledger · Files | Tabs, DataTable | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Header + P&L card from report with `fairId` | Profit matches the report | BUILT |
| 2 | Invoices tab (filter by fairId) | List | BUILT |
| 3 | Costs tab (expenses and bills filtered on screen) | List | BUILT |
| 4 | Stock tab from stock-movements | Movements | BUILT |
| 5 | Files tab | Upload works | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Income / Expenses rows | ReportViewer rows | per account | BUILT |
| Net profit | MoneyText | | BUILT |
| Basis | Select | Cash / Accrual (default is the company's setting) | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| New fair invoice | Opens S22.4 | Page | SPEC §8.3 |
| Basis change | Re-run | Skeleton | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | "Loading fair…" | SPEC §8.3 |
| Empty | "No activity yet" | SPEC §8.3 |
| Error | Retry | SPEC §8.3 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | New fair, open | "No activity yet" | visual |
| 2 | Invoice Rs 10,000 cash | Sales 10,000 | action |
| 3 | Incentive expense Rs 1,500 | Profit 8,500 less cost of goods | action |
| 4 | Cancel invoice | Sales back to 0 | action |
| 5 | Fair P&L total vs all-fairs P&L | Parts add up | action |
| 6 | Switch to Cash basis | Figures change only for unpaid items | edge |
| 7 | Look for Balance Sheet | Not offered | edge |
| 8 | Costs tab versus ledger | Same totals | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Add `fairId` filters to invoice, expense and bill lists? | On-screen filtering is clumsy | Add / filter client |
| 2 | Stock/COGS per fair figures: where shown? | Needs stock-movement report | Stock tab |

---

## S22.4 — Fair invoicing
> Fast at-fair billing: each invoice belongs to one fair, goes to the host customer, paid at once by UPI or cash; Save & New.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Fair detail → New fair invoice · `/fairs/:id/invoice` | SPEC §8.3 |
| Exit | Save & New stays; Save → invoice view | SPEC §8.4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /invoices {businessId, customerId=host, fairId, buyerName?, buyerContact?, paymentAccount CASH|RECEIVABLES, moneyAccount?, paymentMode?, lines…}` (server.ts 1153); app gives the number (S17-4) | built | BUILT |
| Finalise | `POST /invoices/:invoiceId/finalize` (server.ts 1350) | built | BUILT |
| Paid at once | `paymentAccount: CASH` plus money account and mode (UPI, Cash…) | built | BUILT |
| Short stock | Refused (message) | built | SPEC §8.4 |
| Host rule | customer must be the fair's host | built | BUILT F1 |
| Buyer data | name + contact optional, stored on the invoice only | built | SPEC §8.4 |
Current prototype: `submitInvoice` / invoice form with fair dropdown and buyer name/contact (customer chosen by hand, no host lock).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Fair name, "Invoice for host: <school>" (locked) | PageHeader | BUILT |
| Lines | Item search (barcode-fast), qty, price | LineItemsGrid, ItemPicker | SPEC §8.4 |
| Payment strip | UPI / Cash buttons (mode), reference | RadioGroup | BUILT |
| Buyer | Name, one contact (optional) | Input | SPEC §8.4 |
| Totals + actions | Total, Save & New (primary), Save | TotalsPanel, Button | SPEC §8.4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Lines + total; customer fixed to host | Saves with fair tag | BUILT |
| 2 | Paid-at-once with mode | Payment recorded | BUILT |
| 3 | Save & New: create, finalise, clear form, focus first line | Next invoice ready in one action | SPEC §8.4; flow PROPOSAL |
| 4 | Buyer name / contact (optional) | Stored on invoice | SPEC §8.4 |
| 5 | Short-stock message with "Add stock" link | Link opens stock-in | SPEC §8.4 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Customer | locked text | host customer | BUILT F1 |
| Lines | LineItemsGrid | stock not exceeded | SPEC §8.4 |
| Payment mode | RadioGroup | Cash / UPI (list is editable) | SPEC §7.2 |
| Buyer name / contact | Input | optional; DPDP handling open | OPEN (app-flow §8.4 GAP, Part E #7) |
| Invoice number | DocumentNumberTag | read-only, app-assigned | SPEC S17-4 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save & New | POST + finalise + reset | Toast "INV-0xx saved" | SPEC §8.4 |
| Short stock | Blocked | "Add stock" | SPEC §8.4 |
| Double click | One invoice only (atomic save) | — | SPEC §12.7 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Offline / API error | Form kept | SPEC §12.7 |
| Locked year / past month | G3 / G4 | BUILT |
| Fair ended | Allowed? | OPEN |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Sell 2 books, UPI | Invoice for host, paid | action |
| 2 | Save & New five times | Five numbers in order | action |
| 3 | Sell more than stock | Blocked with Add stock | error |
| 4 | Try changing customer | Not possible | edge |
| 5 | Buyer name blank | Saves | edge |
| 6 | Cancel a fair invoice | Stock returns, fair P&L drops | action |
| 7 | Double-click Save | One invoice | edge |
| 8 | Speed: 10 items without mouse | Keyboard only works | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Buyer personal data (DPDP Rules 2025) | Legal open item | Keep optional / drop |
| 2 | Invoice a fair after its end date? | Spec silent | Allow / warn |
| 3 | Print / PDF at a fair: PDF needs Q16 install | Receipts | after install |

---

## S22.5 — End of fair: incentive
> Record the school incentive yourself as an ordinary expense, plus an optional stock adjustment if books are handed over. Not an automatic rule.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Fair detail → "End of fair" menu: New expense · Stock adjustment | SPEC §8.5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Incentive | `POST /expenses` with `fairId` (S20.12) | built | BUILT |
| Stock adjustment | `POST /inventory/movements {movementType ADJUSTMENT, fairId?, quantity, unitCostPaise, occurredOn?, confirmBackdatedMonth?}` (server.ts 1099) — posts Dr Inventory / Cr Stock adjustment; no negative adjustment type shown (quantity must be positive) | built | BUILT |
| Write-down | `POST /inventory/write-downs` (server.ts 1114) | built | BUILT |
Current prototype: "Add stock" card (`submitStockMovement`) handles stock movements.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Menu | "New expense" (fair preset), "Stock adjustment" | DropdownMenu | SPEC §8.5 |
| Expense form | S20.12 with fair filled and a suggested description "School incentive" | Form | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Menu on fair detail | Two options | SPEC §8.5 |
| 2 | Open S20.12 preset to fair | Fair filled | PROPOSAL |
| 3 | Open the stock adjustment form (groups 10–15's items/stock screen) preset to the fair | Fair filled | PROPOSAL |
| 4 | Fair P&L refresh | Incentive shows | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Amount, description, supplier (the school if a payee) | as S20.12 | | BUILT |
| Stock adjustment quantity / cost | as stock form | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save expense | POST /expenses | Fair P&L changes | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Incentive already entered | Warn on a second one? | OPEN |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Incentive Rs 2,000 | Fair costs +2,000 | action |
| 2 | Cancel it | Back | action |
| 3 | Stock adjustment 10 books | Inventory up | action |
| 4 | P&L of the fair | Shows both | visual |
| 5 | Locked year | Refused | error |
| 6 | Past month | BackdateConfirm | edge |
| 7 | No fair on the expense | Not in fair P&L | edge |
| 8 | Link back to fair | Works | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Suggest the incentive amount (e.g. % of sales)? | Spec says "not an automatic rule" | No suggestion |
| 2 | Stock handed over to school: which adjustment? | Stock adjustment has positive quantity only | Clarify with Dhruv |

---

## S22.6 — Subscription flag (on customer)
> A switch on the customer record that pre-fills "Deliver over time" on new invoices. **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Customer create/edit (groups 10–15's screen), one more field | SPEC app-flow §9.1 |
| Visibility | "Normal users/sales never see this" | SPEC §9 intro |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Subscription flag on customer | none (`customerInput` has no such field) | not built | SPEC §9.1 |
| "Deliver over time" on invoice | none (`invoiceInput` has no such field) | not built | SPEC §9.2 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Customer form | One Switch "Subscription customer" with help text | Switch | SPEC §9.1 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND: customer flag, invoice mode, migration | Routes accept it | OPEN (slice not planned) |
| 1 | Switch on customer form | Saves | SPEC §9.1 |
| 2 | New invoice reads the flag | Switch pre-set | SPEC §9.1 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Subscription customer | Switch | Default off | SPEC §9.1 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Toggle | Saved with customer | Toast | SPEC §9.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Hidden for users without the feature | Whether to hide it | OPEN |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Switch on, new invoice | "Deliver over time" pre-set | action |
| 2 | Switch off | Not pre-set | action |
| 3 | Override on an invoice | Allowed | edge |
| 4 | Existing invoices | Unchanged | edge |
| 5 | Customer list | Optional badge | visual |
| 6 | Reload | Persists | action |
| 7 | Audit log | Change recorded | action |
| 8 | Normal user view | Not shown | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Build subscriptions in V1? Backend has none | Whole §9 hangs on this | Yes (new slice) / defer to v2 |
| 2 | Who sees the switch? | "Normal users never see this" but only Admin exists in V1 | Admin only / setting |

---

## S22.7 — Subscription advance invoice
> Bill in advance with "Deliver over time": money is owed, but the sale is not recognised until delivery. **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Invoice editor with a "Deliver over time" switch | SPEC §9.2 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Deferred posting | Dr Receivables, Cr Unearned Revenue; no sale or COGS | not built | SPEC §9.2 |
| Account | `UNEARNED_REVENUE` exists in the seeded chart (chart-accounts-schema.ts) and cash flow treats it as customer money | account only | BUILT (account) |
| Item's linked Unearned Revenue account | none | not built | SPEC §9.2 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Invoice editor | Switch "Deliver over time"; delivery schedule note | Switch | SPEC §9.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND first | n/a | OPEN |
| 1 | Switch + save | Posts to Unearned Revenue | SPEC §9.2 |
| 2 | List chip "Deferred" | Visible | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Deliver over time | Switch | Pre-set from customer flag | SPEC §9.1–9.2 |
| Subscription period | DateInput x2 | per-customer periods configurable | SPEC §9.5 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | Invoice posts to deferred revenue | Toast | SPEC §9.2 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Partly delivered | Delivered vs pending | SPEC §9.3 |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Advance invoice Rs 12,000 | Receivable 12,000; sales 0 | action |
| 2 | P&L | No sale yet | action |
| 3 | Balance Sheet | Unearned revenue liability 12,000 | action |
| 4 | Cancel | Reversal | action |
| 5 | Payment | Normal | action |
| 6 | Cash-basis P&L | Check | edge |
| 7 | Credit note | Rules? | edge |
| 8 | Label wording "deferral" hidden from user | Plain words | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Same as S22.6 #1 | Not built | |
| 2 | How the GST on an advance is treated | CA item (app-flow Part E #8) | wait for CA |

---

## S22.8 — Linked challan (delivery)
> Each delivery against a subscription invoice recognises revenue and cost. **Not built; no challan of any kind exists in the backend.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Invoice detail → "New delivery"; Documents → Challans (app-flow §6.3 also has standalone challans) | SPEC §6.3, §9.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Challan routes / tables | none (searched src; only the word in the account table comment) | not built | SPEC §9.3 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Challan no., invoice link, delivered vs pending | PageHeader | SPEC §9.3 |
| Lines | Items, qty delivered, pending | LineItemsGrid | SPEC §9.3 |
| Action | "Finalise challan" posts | Button | SPEC §9.3 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND first | n/a | OPEN |
| 1 | Create challan against invoice | Pending shrinks | SPEC §9.3 |
| 2 | Finalise | Sales and COGS post (FIFO) | SPEC §9.3 |
| 3 | Over-delivery blocked | Message | SPEC §9.3 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Quantity delivered | Number | cannot exceed pending | SPEC §9.3 |
| Supply-date price | MoneyText | earlier supplies keep their rate | SPEC §9.4 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Finalise | Revenue recognised | Toast | SPEC §9.3 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Standalone challan | Posts nothing, distinct badge | SPEC §6.3 |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Deliver 1 of 12 | Sales +1/12, COGS posts | action |
| 2 | Over-deliver | Blocked | error |
| 3 | Two challans one invoice | Allowed | edge |
| 4 | Cancel challan | Reversal | action |
| 5 | Price change mid-year | Rate by supply date | edge |
| 6 | Stock | Falls on finalise | action |
| 7 | Print | No prices | visual |
| 8 | Double finalise | Never double counts | error |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Challans are in app-flow §6.3 but no slice: build? | Not in any plan I read | Yes / defer |

---

## S22.9 — Variance / settlement
> At period end or early closure: compare prepaid money with delivered value; produce the settlement statement; refund, carry forward or raise a balance invoice. **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Customer detail → Subscription → "Generate settlement" | SPEC §9.5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Engine, statement, export | none | not built | SPEC §9.5 |
| Refund / carry-forward / balance invoice | customer refunds exist for credit notes only | not built | SPEC §9.5 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Customer, period | PageHeader | SPEC §9.5 |
| Statement | Customer narrative + internal per-magazine/per-rate table | StatementView | SPEC §9.5 |
| Outcome | Choose refund / carry-forward / balance invoice | RadioGroup | SPEC §9.5 |
| Export | PDF / Excel | ExportMenu | SPEC §9.5; Q16 pending |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND first | n/a | OPEN |
| 1 | Settlement preview | Over/under shown | SPEC §9.5 |
| 2 | Choose outcome and confirm | Entry posted | SPEC §9.5 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Period | DateInput x2 | per customer, non-calendar | SPEC §9.5 |
| Outcome | RadioGroup | refund / carry forward / balance invoice; defaults open | OPEN (Part E #5) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Generate | Runs engine | Statement shows | SPEC §9.5 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Early closure | Behaviour unspecified | OPEN (Part E #5) |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Prepaid 12,000, delivered 9,000 | Over by 3,000 | action |
| 2 | Refund 3,000 | Money out entry | action |
| 3 | Carry forward | Credit on next period | action |
| 4 | Under-delivered balance | Balance invoice | action |
| 5 | Rate change mid-period | Per-rate rows | edge |
| 6 | Export | PDF/Excel opens | action |
| 7 | Narrative vs internal view | Both agree | visual |
| 8 | Early closure | Check | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Early-closure behaviour, statement layouts, refund-vs-carry-forward default | app-flow Part E #5 | needs Dhruv |
| 2 | Is §9 in V1 at all? | Large backend gap | Yes / v2 |

---

## Components used (Group 22)

| Component | Screens | Special variant |
|---|---|---|
| PageHeader, DataTable, MoneyText, StatusChip | S22.1, 22.3 | fair status from dates |
| Form, PartyPicker, DateInput | S22.2 | host customer picker with "create new" |
| ReportViewer | S22.3 | P&L with fair filter, no Balance Sheet |
| Tabs, Card | S22.3 | |
| LineItemsGrid, ItemPicker, TotalsPanel | S22.4 | keyboard-first, Save & New |
| RadioGroup (payment mode) | S22.4 | UPI / Cash big buttons |
| DocumentNumberTag | S22.4 | read-only |
| DropdownMenu | S22.5 | |
| Switch | S22.6, S22.7 | |
| StatementView, ExportMenu | S22.9 | two layouts |
| AttachmentDropzone | S22.3 | entity FAIR |
| EmptyState, ErrorState, LoadingState, BackdateConfirm, LockedPeriodBanner | all | |

### New components needed
| Component | Why | Tag |
|---|---|---|
| FastSaleBar (large UPI/Cash buttons + Save & New) | Speed at the fair | PROPOSAL |
| FairStatusChip (Upcoming / Ongoing / Ended from dates) | No stored status | PROPOSAL |
