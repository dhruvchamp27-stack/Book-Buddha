# 91 — Coverage matrix, groups 20–25

Tags: SPEC · BUILT · PROTO · PROPOSAL · OPEN (see the shared component list). All route citations were seen in `book-buddha/src/api/server.ts` unless another file is named. "Current prototype" = `book-buddha/web/src/App.tsx` (one file, 769 lines): **it has no supplier, purchase, expense or payables screen at all** (its only calls are companies, businesses, customers, items, fairs, invoices, credit notes, stock, payments, financial years and a few reports). So every screen below is PROTO: none unless stated.

## Group intro — screens

| ID | Screen | One-line purpose | Backend status |
|---|---|---|---|
| S20.1 | Supplier list | Find and open suppliers; see who is Active | built (list, active flag) |
| S20.2 | Supplier create / edit | Add or change a supplier's details | built (create, patch; no delete) |
| S20.3 | Supplier detail | One supplier: bills, expenses, payments, files | partial (no get-by-id route) |
| S20.4 | Supplier statement | What we owe one supplier, line by line | built |
| S20.5 | Purchase orders | Order stock; Received adds stock | **not built** |
| S20.6 | Purchase bills list | All bills; filter by supplier / status | built |
| S20.7 | Purchase bill editor | Enter a supplier's bill (incl. bill discount) | built (create only; no draft edit) |
| S20.8 | Purchase bill detail | Finalise, cancel, pay, attach | built |
| S20.9 | Purchase returns list + new return | Send goods back against a bill (R8) | built |
| S20.10 | Purchase return detail + supplier refund | Finalise, cancel, record money coming back | built |
| S20.11 | Expenses list | All expenses; filter | built |
| S20.12 | Expense editor / detail (+ categories) | Record, finalise, cancel an expense | built (create only) |
| S20.13 | Expenses import (Q17) | Bring expenses in from a file | built (CSV/JSON; .xlsx pending Q16) |
| S20.14 | Opening supplier balances & settlements | What we owed suppliers on day one; paying it off | built |
| S20.15 | Payables view | Who we owe, how old (with ageing) | built |
| S20.16 | Pay supplier (money out) | Record a payment to a supplier; cancel one | built (one bill or one expense per payment) |

## Shared rules used by every screen in this file (referred to as G1–G7)

| Rule | What the screen does | Tag |
|---|---|---|
| G1 Login | Every route is behind the login check; a missing session sends the user to login and keeps typed work | BUILT (auth hook, server.ts; app-flow §12.7) |
| G2 Errors | A refused save comes back as HTTP 400 `{error}` in plain English: show it in an Alert at the top of the form, keep every typed value. HTTP 500 is the generic "Internal server error." — show ErrorState with Retry | BUILT (`setErrorHandler`, server.ts) |
| G3 Back-dating | A date in an **earlier calendar month than "today"** is refused unless the request carries `confirmBackdatedMonth: true`. Screen shows BackdateConfirm ("This is in a month already reported. Post anyway?") then re-sends. For bills, expenses and returns the flag travels on **finalise**, not on create. Where "today" comes from is OPEN (no route exposes it; see Q-G in §9 of S20.7) | SPEC G / Q12 / S17-13; BUILT on finalise and payments (server.ts `finalizeHistoryInput`, `supplierPaymentInput`) |
| G4 Locked year | Posting into a locked financial year is refused outright (no override). Show LockedPeriodBanner. app-flow §12.3 says "only Admin can correct" — no override exists in the backend | BUILT (FY lock first in `assertPostable`, architecture.md "Clock and back-dating"); override = OPEN |
| G5 Before opening | A document or payment dated on/before the latest opening-balance date needs `confirmBeforeOpening: true`; it is then kept as **history** (posts nothing, marked "Before opening", left out of totals). Ask in a ConfirmDialog | BUILT (F; architecture.md "F pre-opening history"; S17-12) |
| G6 Cancel | Posted documents are cancelled with reversal, never deleted; no restore-from-cancel route exists, by design | SPEC (CLAUDE.md fixed parts); BUILT |
| G7 Money | Amounts are whole paise in the API; show via MoneyText; never show debits/credits | SPEC PRODUCT §9 |

---

## S20.1 — Supplier list
> Every supplier of the company; where the user finds, filters and opens a supplier. Used daily by whoever enters bills.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Purchases → Suppliers (flat nav, 2 clicks) | PROPOSAL (PRODUCT §9) |
| URL | `/suppliers` | PROPOSAL |
| Entry | Sidebar; PartyPicker "see all"; Payables view row | PROPOSAL |
| Exit | Row → S20.3; "New supplier" → S20.2 | PROPOSAL |
| Spec | Suppliers appear in app-flow §6.5 (bills) but have no own section; screen is inferred from the built routes | OPEN (Q1) |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List suppliers | `GET /suppliers?companyId=&activeOnly=` (server.ts 1469) | built | BUILT |
| Turn Active on/off | `POST /suppliers/:id/active {active}` (server.ts 1481) | built, but "no document door checks it" until R14-2 | BUILT / SPEC S18-2 |
| Money owed per supplier | `GET /reports/payables?supplierId=` (server.ts 1634) | built; one row per open document, so the screen adds them up | BUILT |
| Delete a supplier | none | not built — by design only Active/Inactive | SPEC S18-2 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Title "Suppliers", primary "New supplier", menu: Export (supplier dataset), Import | PageHeader, ExportMenu | SPEC app-flow §12.4/12.5; BUILT (`GET /exports/suppliers`, export-routes.ts) |
| Filter bar | Search by name/phone/GSTIN; "Show inactive" switch | FilterBar, Input, Switch | PROPOSAL (search is client-side; route has no search) |
| Table | Name · Phone · GSTIN · Classification · Owed (MoneyText) · Status | DataTable, MoneyText, StatusChip | PROPOSAL |
| Empty | "No suppliers yet" + New supplier button | EmptyState | SPEC app-flow §6.5 pattern ("as per lists") |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | PageHeader + empty DataTable wired to `GET /suppliers` | Real suppliers appear | BUILT |
| 2 | Columns, sort, search, Inactive switch (`activeOnly`) | Switch hides/shows inactive rows | BUILT |
| 3 | "Owed" column from payables report | Total equals S20.15 total for that supplier | BUILT |
| 4 | Row actions: open, Make inactive/active | Status chip flips; refusal message shown if still open items (after R14-2) | SPEC S18-2; BUILT (flag) |
| 5 | Loading / empty / error states | Skeleton, empty text, Retry | SPEC app-flow Part D |

### 5. Fields / columns
| Field | Component | Rules & validation | Tag |
|---|---|---|---|
| Name | Table cell link | Sorted A–Z | BUILT |
| Phone / GSTIN / Classification | Table cells | Blank shows "—" | BUILT |
| Owed | MoneyText | Sum of `outstandingPaise` of that supplier's rows | BUILT |
| Status | StatusChip Active / Inactive | Two states only | SPEC S18-2 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click row | Opens S20.3 | Page changes | PROPOSAL |
| Toggle Inactive | `POST /suppliers/:id/active` | Toast "Supplier made inactive"; row hidden unless switch on | BUILT |
| Make inactive while owed | Refused (R14-2, not yet built): "anything open on it" | Alert with reason | SPEC S18-2(a) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No suppliers yet" + button | SPEC Part D |
| Loading | Skeleton rows | SPEC Part D |
| Error | ErrorState + Retry, no typed work lost | SPEC §12.7 |
| Inactive rows | Greyed, hidden by default | SPEC S18-2 |
| Locked FY / back-dated | Not applicable (no posting) | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Open with no suppliers | Empty text and New button | visual |
| 2 | Add 3 suppliers, reload | All 3 listed A–Z | action |
| 3 | Make one Inactive | Disappears; "Show inactive" brings it back greyed | action |
| 4 | Owed column vs Payables view | Same rupee figure per supplier | action |
| 5 | Search a GSTIN fragment | Only matching rows | action |
| 6 | Supplier with Rs 0 owed | Shows Rs 0.00, not blank | edge |
| 7 | Stop the server, reload | ErrorState with Retry; nothing crashes | error |
| 8 | Long name (60 characters) | Truncates with tooltip, columns stay aligned | visual |
| 9 | Make Inactive a supplier with an open bill (after R14-2) | Refused with plain message | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Suppliers have no section in app-flow. Confirm a Suppliers list is wanted as its own screen | Spec gap | Own list / only inside bill picker |
| 2 | Should "Owed" show on the list? | Needs a payables call per list load | Show / hide |

---

## S20.2 — Supplier create / edit
> Add a supplier or change one's details; opened from the list, from the bill editor's "create new", or from detail.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | From S20.1 "New supplier" or S20.3 "Edit"; also PartyPicker "Create new" | PROPOSAL |
| Form type | Sheet (side panel) so a half-typed bill is not lost | PROPOSAL |
| Exit | Save → back to caller with the new supplier selected | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /suppliers` (server.ts 1463) → 201 `{id}` | built | BUILT |
| Edit | `PATCH /suppliers/:id` (server.ts 1475); `null` clears a field | built | BUILT |
| Duplicate check (name/GSTIN) | `GET /customers/duplicates` is customers only; supplier import skips duplicate name or GSTIN | no supplier check route | OPEN (Q1) |
| Get one supplier | none (use list) | not built | BUILT (absent) |
Current prototype: none (it creates a customer only, in `submitSetup`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "New supplier" / supplier name | Sheet header | PROPOSAL |
| Body | Name · contacts · GSTIN · classification · addresses · notes | Form, Input, Textarea, Select | BUILT (supplierInput) |
| Footer | Save, Cancel | Button | SPEC app-flow §6.5 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form with name only | A supplier saves and appears in list | BUILT |
| 2 | Remaining fields + email format check | Bad email shows message | BUILT |
| 3 | Edit mode (PATCH with only changed fields; cleared field = null) | Clearing phone removes it | BUILT |
| 4 | Duplicate warn-and-allow (client-side against loaded list) | Same name shows "already exists — continue?" | PROPOSAL (PRODUCT §9 says duplicate = warn-and-allow for customers/items) |

### 5. Fields / columns
| Field | Component | Rules & validation | Tag |
|---|---|---|---|
| Name | Input | Required | BUILT |
| Email | Input | Must look like an email | BUILT |
| Phone, Phone 2 | Input | Optional text | BUILT |
| Classification | Select | Same list as customers (`CUSTOMER_CLASSIFICATIONS`) | BUILT |
| GSTIN | Input | Optional text; no format check in backend | BUILT |
| Website | Input | Optional | BUILT |
| Billing / Shipping address | Textarea | Optional | BUILT |
| Internal notes | Textarea | Optional | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save new | `POST /suppliers` | Toast; Sheet closes; supplier selected in caller | BUILT |
| Save edit | `PATCH /suppliers/:id` | Toast "Saved" | BUILT |
| Cancel with typed text | AlertDialog "Discard changes?" | Stays or closes | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Saving | Button spinner, "Saving…" | SPEC app-flow §11 footer |
| Validation error | Field message in plain words | SPEC §12.7 |
| Server error | Alert, values kept | BUILT G2 |
| Inactive supplier | Form read-only with "Make active to edit" | SPEC S18-2 (frozen); not built yet |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Save with name only | Saved | action |
| 2 | Save with empty name | Blocked, message | error |
| 3 | Email "abc" | Message about email | error |
| 4 | Edit phone, clear email | Phone changed, email empty on reopen | action |
| 5 | Create from bill editor | Returns to bill with supplier chosen | action |
| 6 | Same name twice | Warning, can continue | edge |
| 7 | Tab through all fields | Order is top to bottom, visible focus | visual |
| 8 | Paste a 500-character note | Saves, no layout break | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Should supplier duplicates (same GSTIN) warn? | Customers warn; no supplier rule decided | Warn / block / nothing |
| 2 | Any supplier-specific fields (payment terms, bank details, PAN)? | None built or specified | Add later / now |

---

## S20.3 — Supplier detail
> One supplier on one page: their bills, expenses, payments, returns, files and a link to the statement.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Suppliers → row | PROPOSAL |
| URL | `/suppliers/:id` | PROPOSAL |
| Exit | Bill row → S20.8; Statement tab → S20.4; "Pay supplier" → S20.16 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Supplier record | `GET /suppliers?companyId=` then pick by id | partial (no get-by-id) | BUILT |
| Bills of supplier | `GET /purchase-bills?supplierId=` (server.ts 1563) | built | BUILT |
| Expenses of supplier | `GET /expenses?supplierId=` (server.ts 1594) | built | BUILT |
| Payments of supplier | `GET /supplier-payments?supplierId=` (server.ts 1625) | built | BUILT |
| Returns | `GET /purchase-returns?billId=` only (server.ts 1535) — **no supplierId filter** | partial: fetch per bill | OPEN (Q1) |
| Files | `GET /attachments?entityType=SUPPLIER&entityId=` (attachment-routes.ts 117) | built | BUILT |
| Owed now | `GET /reports/payables?supplierId=` | built | BUILT |
Current prototype: none. (There is no "financial summary" panel designed for customers either: app-flow Part E #2.)

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Name, Active chip, Edit, "Pay supplier", "New bill" | PageHeader, StatusChip | PROPOSAL |
| Summary strip | Owed now · open bills · last payment date | Card, MoneyText | PROPOSAL (OPEN: not designed) |
| Tabs | Overview · Bills · Expenses · Payments · Returns · Statement · Files | Tabs, DataTable | PROPOSAL |
| Files tab | Upload/list for supplier | AttachmentDropzone | BUILT (SUPPLIER is an allowed entity type) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Header + Overview (details from list, Edit opens S20.2) | Details match what was saved | BUILT |
| 2 | Bills, Expenses, Payments tabs with the supplier filter | Counts match S20.6/S20.11 | BUILT |
| 3 | Statement tab embeds S20.4 | Closing figure equals Owed | BUILT |
| 4 | Files tab | Upload shows in list, download works | BUILT |
| 5 | Returns tab (loop over the supplier's bills) | Shows returns of all that supplier's bills | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Bills table | DataTable | No., Bill date, Total, Paid, Status | BUILT (PurchaseBillRecord) |
| Payments table | DataTable | Date, Amount, Mode, Against | BUILT |
| Owed | MoneyText | Sum of outstanding | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Edit | Opens S20.2 | Sheet | PROPOSAL |
| Pay supplier | Opens S20.16 with supplier preset | Dialog | PROPOSAL |
| Make inactive | As S20.1 | Toast / refusal | SPEC S18-2 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| New supplier | Each tab EmptyState | SPEC Part D |
| Loading | Skeleton per tab | SPEC Part D |
| Error | Retry per tab | SPEC §12.7 |
| Inactive | Read-only banner | SPEC S18-2 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Open a supplier with 2 bills | Bills tab has 2 rows | visual |
| 2 | Pay one bill (S20.16), come back | Payments tab +1, Owed lower | action |
| 3 | Statement closing vs Owed | Equal | action |
| 4 | Upload a PDF in Files | Listed, downloads | action |
| 5 | Upload a .exe | Refused with message | error |
| 6 | Supplier with no activity | All tabs empty-state | edge |
| 7 | Cancelled bill | Shows with Cancelled chip, not in Owed | edge |
| 8 | Narrow window | Tabs scroll, no clipped table | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Add a `supplierId` filter to returns, or loop per bill? | Backend has none | New filter / loop |
| 2 | What goes in the summary strip? | "Financial summary pending" for customers too | Owed + last payment / nothing |

---

## S20.4 — Supplier statement
> A printable ledger for one supplier: bills and expenses up, payments and returns down, running balance.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Supplier detail → Statement tab; Reports → Payables group | PROPOSAL |
| URL | `/suppliers/:id/statement` | PROPOSAL |
| Exit | Row → source document | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Statement | `GET /reports/supplier-statement?supplierId=` (server.ts 1642); `supplierId` required else 400 | built; **no date range, no business filter, no fair filter** | BUILT |
| Row types | BILL, EXPENSE, PAYMENT, RETURN, OPENING, SETTLEMENT (purchasing-types.ts) | built | BUILT |
| Export | no `supplier-statement` dataset in `EXPORT_DATASETS` (export-routes / exports.ts) | not built | OPEN (Q1) |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Supplier name, "Statement", closing balance | StatementView header | PROPOSAL |
| Table | Date · Type · Reference · Amount (+ we owe more / − paid) · Running balance | StatementView, MoneyText | BUILT |
| Footer | Closing balance | TotalsPanel | BUILT |
| Actions | Print; Export | ExportMenu | PROPOSAL; export OPEN |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | StatementView fed by the route | Rows and running balance show | BUILT |
| 2 | Friendly type labels ("Bill", "Payment", "Return", "Opening balance", "Opening settlement") | No raw codes visible | PROPOSAL |
| 3 | Row click → source document | Opens bill/expense/return | PROPOSAL |
| 4 | Print stylesheet | Prints on one A4 width | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Date | DateInput display | DD/MM/YY | SPEC PRODUCT §9 |
| Type | Text | mapped label | PROPOSAL |
| Reference | Text | bill/expense/return number | BUILT |
| Amount | MoneyText | positive = we owe more | BUILT |
| Balance | MoneyText | running | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click a row | Open document | Navigates | PROPOSAL |
| Print | Browser print | Print dialog | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No activity | "No transactions for this supplier" | PROPOSAL |
| Loading | "Running report…" | SPEC app-flow §10.2 |
| Error | Retry | SPEC §10.2 |
| History items | Left out (document reads filter "Before opening") | BUILT F |
| Cancelled payment | Not in statement — document status decides | OPEN (customer rule S13-1 says cancelled payment has no row; supplier side not checked) |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Bill Rs 10,000, pay Rs 4,000 | Balance 10,000 then 6,000 | action |
| 2 | Add a return Rs 1,000 | Balance 5,000 | action |
| 3 | Opening balance Rs 2,000 + settlement Rs 500 | Rows OPENING / SETTLEMENT shown | action |
| 4 | Closing vs Payables report | Equal | action |
| 5 | Cancel the bill | Bill leaves statement balance (check what row shows) | edge |
| 6 | Missing supplier | 400 "supplierId is required." never reached by UI | error |
| 7 | 200 rows | Scrolls, header sticky | visual |
| 8 | Amounts column alignment | Right-aligned, same decimals | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Q18 lists P&L, BS and six §13 reports for export; is supplier statement included? | No dataset exists | Add / skip |
| 2 | Need a date range on the statement? | Route has none | Add filter / full history only |

---

## S20.5 — Purchase orders
> Order stock from a supplier; "Mark received" adds stock. **Not built in the backend.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Purchases → Purchase orders | PROPOSAL |
| URL | `/purchase-orders` | PROPOSAL |
| Spec | app-flow §6.6: statuses Draft/Sent/Accepted/Received/Cancelled; Received increments stock (never auto-creates the product); PO links to a bill/expense; cannot convert to a sales invoice | SPEC app-flow §6.6 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Any PO route or table | none found (searched `purchase.?order` in src, no non-test hit) | not built | SPEC app-flow §6.6 |
| Stock increase on receipt | `POST /inventory/movements` takes OPENING/ADJUSTMENT only; PURCHASE is refused (S17 A) | cannot be reused | BUILT (limit) |
| Link to bill | none | not built | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Purchase orders", New PO | PageHeader | SPEC §6.6 |
| List | No., Date, Supplier, Total, Status | DataTable, StatusChip | SPEC §6.6 |
| Editor | Supplier, lines (items must exist), expected date, notes | PartyPicker, LineItemsGrid | PROPOSAL |
| Detail actions | Send, Accept, Mark received, Create bill, Cancel | Button, CancelWithReversalDialog | SPEC §6.6 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND FIRST: PO tables, routes, numbering, stock-in on receive | Routes answer | OPEN (needs ruling and a slice) |
| 1 | List + empty state | "No purchase orders yet" | SPEC |
| 2 | Editor, Draft save | Saves with app number | SPEC S17-4 |
| 3 | Status moves | Chip changes in order | SPEC §6.6 |
| 4 | Mark received → stock rises; unknown item prompts "add it first" | Stock on hand +qty | SPEC §6.6 |
| 5 | Create bill from PO | Bill pre-filled, link both ways | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Number | DocumentNumberTag | App-assigned (S17-4: app-originated documents) | SPEC S17-4 (PO prefix not ruled — OPEN) |
| Supplier | PartyPicker | Required | SPEC |
| Lines | LineItemsGrid | Item must be in catalogue | SPEC §6.6 |
| Status | StatusChip | Draft/Sent/Accepted/Received/Cancelled | SPEC §6.6 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Mark received | Stock increases (accounting effect not specified) | Toast, status Received | SPEC §6.6; accounting OPEN |
| Cancel | Status Cancelled | Chip | SPEC |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Not built | Screen not shown in nav until backend exists | PROPOSAL |
| Empty/loading/error | Standard | SPEC Part D |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | New PO two lines | Saved Draft with number | action |
| 2 | Mark received | Stock up by quantities | action |
| 3 | Receive an item not in catalogue | Prompt to add it first | error |
| 4 | Try converting to sales invoice | Not offered | edge |
| 5 | Receive twice | Second blocked | edge |
| 6 | Cancel after received | Refused or reversal (undecided) | edge |
| 7 | Numbers after cancel | Not reused | edge |
| 8 | Layout equals bill editor | Same grid | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Build POs in V1 backend? | Nothing exists; PRD lists it | Yes (new slice) / defer |
| 2 | Does receiving post accounts (Dr stock / Cr payable) or only quantity? | Stock rules Q15 say stock enters via bill/opening/adjustment | Qty only + bill later / post on receipt |
| 3 | PO number prefix | S17-9 listed INV, QUO, CN, PR only | PO- / other |

---

## S20.6 — Purchase bills list
> Every supplier bill of the selected business; find, filter, open.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Purchases → Bills | PROPOSAL |
| URL | `/purchase-bills` | PROPOSAL |
| Entry | Sidebar; supplier detail Bills tab (pre-filtered) | PROPOSAL |
| Exit | Row → S20.8; "New bill" → S20.7 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /purchase-bills?businessId=&supplierId=&status=` (server.ts 1563); status DRAFT/FINALIZED/CANCELLED else 400 | built | BUILT |
| Export | `GET /exports/purchase-bills?format=csv` or `json` (export-routes.ts) | built (CSV/JSON only) | BUILT |
| Import | kind `purchase-bills` (import-documents.ts) | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Bills", New bill, menu: Import, Export | PageHeader, ExportMenu | SPEC §6.5 |
| Filter bar | Supplier, Status, search number | FilterBar, PartyPicker, Select | BUILT (filters) |
| Table | Supplier's bill no. · Bill date · Due · Supplier · Total · Paid · Owed · Status · "Before opening" tag | DataTable, MoneyText, StatusChip | BUILT (PurchaseBillRecord) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Table on `GET /purchase-bills` | Rows load | BUILT |
| 2 | Status chips Draft / Posted / Cancelled (word "Finalised" vs "Issued" is open) | Chips right | OPEN (PRODUCT §11 #8) |
| 3 | Filters by supplier and status | Lists narrow | BUILT |
| 4 | History marker | "Before opening" shows on flagged rows | SPEC Q13 |
| 5 | Empty / loading / error | States visible | SPEC Part D |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Number | Cell | the supplier's own bill number (S17-4c) | SPEC S17-4(c) |
| Owed | MoneyText | total minus paid; Cancelled shows 0 | PROPOSAL |
| Status | StatusChip | DRAFT / FINALIZED / CANCELLED | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Row click | Opens detail | Page change | PROPOSAL |
| Filter change | Re-query | Skeleton | BUILT |
| Bulk select | none defined | — | OPEN |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No bills yet" | SPEC Part D |
| Loading / error | Skeleton / Retry | SPEC Part D |
| Cancelled | Grey, struck-through number | PROPOSAL |
| Before opening | Tag; excluded from totals | SPEC Q13 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Create 3 bills (draft, posted, cancelled) | Chips differ | visual |
| 2 | Filter by supplier | Only theirs | action |
| 3 | Status Cancelled | Only cancelled | action |
| 4 | Bill paid in full | Owed 0 | action |
| 5 | History bill | "Before opening" tag | edge |
| 6 | Export CSV, open in Excel | Readable, amounts like 1234.50 | action |
| 7 | Reload mid-filter | Filter kept (in URL) | edge |
| 8 | Money column alignment | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Chip words: Draft / Posted / Cancelled or Draft / Finalised? | Naming open | per PRODUCT §11 #8 |
| 2 | Bulk actions wanted? | None specified | none / export selected |

---

## S20.7 — Purchase bill editor
> Enter a supplier's bill from the paper: lines, optional bill discount, GST, paid-now or on-credit. Creates a Draft; posting is on S20.8.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | S20.6 "New bill"; supplier detail "New bill"; from a PO once POs exist | PROPOSAL |
| URL | `/purchase-bills/new` | PROPOSAL |
| Exit | Save → S20.8 (Draft) | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create bill (Draft) | `POST /purchase-bills` (server.ts 1497) → 201 bill; date omitted = app "today" (`withToday`) | built | BUILT |
| Edit a draft | none (no PUT/PATCH for bills) | not built | BUILT (absent) |
| Bill discount refusals | At create AND finalise: (1) discount above the stock-line value; (2) any discount on a bill with no stock lines (S17-10); (3) discount equals the whole bill so nothing is payable: "The bill discount equals the whole bill, so nothing is payable. Record free stock as a stock adjustment instead." (S18-1) | built (repository.ts `assertBillDiscountFitsStock`) | BUILT; SPEC S17-7, S17-10, S18-1 |
| Items, suppliers | `GET /items`, `GET /suppliers` | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "New bill", Save draft, Cancel | PageHeader | PROPOSAL |
| Top block | Supplier, business, supplier's bill number, bill date, due date, fair (optional) | PartyPicker, Select, DateInput | BUILT |
| Lines | Item (optional), description, qty, unit price, line amount | LineItemsGrid, ItemPicker, MoneyInput | BUILT |
| Money-out block | "Paid now" (cash/bank account, mode, reference) or "On credit" | RadioGroup, Select | BUILT (`paymentAccount`, moneyFields) |
| Extras | Bill discount (stock items only), extra charges, GST type + rate | MoneyInput, Select | BUILT |
| Totals | Subtotal, discount, extra, GST, total | TotalsPanel | BUILT |
| Files | Attach the paper bill (after first save) | AttachmentDropzone | BUILT (PURCHASE_BILL) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Top block and one line; Save → POST | Draft created, number shown | BUILT |
| 2 | LineItemsGrid with item picker; free-text lines allowed | Service/freight lines save | BUILT (itemId optional) |
| 3 | Paid-now / on-credit switch (CASH / PAYABLES) | Chosen value sent | BUILT |
| 4 | Discount, extra charge, GST; live totals | Totals match the server's | BUILT |
| 5 | Show the three discount refusals word for word in an Alert, plus a gentle hint when discount > stock lines total | User sees why save failed | SPEC S17-10, S18-1 |
| 6 | Unsaved-work guard | Leaving warns | SPEC PRODUCT §9 |

### 5. Fields / columns
| Field | Component | Rules & validation | Tag |
|---|---|---|---|
| Supplier | PartyPicker | Required | BUILT |
| Business | Select | Required | BUILT |
| Supplier's bill number (`number`) | Input | Required, typed from the paper; the app does not number supplier bills (S17-4c; S17-9 "PB-001 keeps its own number") | SPEC S17-4(c) |
| Supplier invoice number (`supplierInvoiceNumber`) | Input | Optional; how it differs from `number` is unclear | OPEN (Q2) |
| Bill date | DateInput | Optional (blank = today); earlier month → G3 on finalise | BUILT |
| Due date | DateInput | Optional | BUILT |
| Fair | Select | Optional; tags the bill to a fair | BUILT |
| Line quantity | Number | Whole number above 0 | BUILT |
| Line unit price | MoneyInput | Whole paise | BUILT |
| Bill discount | MoneyInput | 0 or more; stock items only, spread pro-rata over stock lines; not more than stock value | SPEC S17-7, S17-10, S18-1 |
| Extra charge | MoneyInput | 0 or more | BUILT |
| Tax type / rate | Select + Input | NONE / CGST+SGST / IGST; a rate with NONE is refused. GST per line (slice I) not built | BUILT; SPEC Q24 pending |
| Paid now / on credit | RadioGroup | CASH or PAYABLES | BUILT |
| Money account, mode, reference | Select, Input | cash/bank account and mode lists | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save draft | `POST /purchase-bills` | Toast, open S20.8 | BUILT |
| Discount refused | 400 message shown | Alert with the plain message | BUILT (G2) |
| Same bill number typed again | Backend behaviour not checked | — | OPEN (Q3) |
| Create supplier inline | Opens S20.2 sheet | New supplier selected | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Saving | Spinner | SPEC |
| Refused | Alert, values kept | BUILT |
| Locked year (at finalise) | LockedPeriodBanner | BUILT G4 |
| Back-dated (at finalise) | BackdateConfirm | G3 |
| Server down | ErrorState, typed work kept | SPEC §12.7 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | One stock line 10 × Rs 100, on credit | Draft, total Rs 1,000 | action |
| 2 | Discount Rs 200 | Total Rs 800 | action |
| 3 | Discount Rs 1,500 | Refused: "more than the value of the stock items" | error |
| 4 | Discount on a service-only bill | Refused: "no stock items" | error |
| 5 | Discount exactly Rs 1,000 on that stock-only bill | Refused: "nothing is payable… stock adjustment" | edge |
| 6 | Mixed bill: stock Rs 700 + freight Rs 300, discount Rs 70 | Freight stays Rs 300 | edge |
| 7 | GST 18% CGST+SGST | GST shown, total up | action |
| 8 | Rate set but tax type NONE | Refused | error |
| 9 | Leave page with typed lines | Warning | edge |
| 10 | Tab order and money alignment | Logical; right-aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Q-G: where does the screen read "today" from? No route returns it | BackdateConfirm and the TodayBadge need it | Add a "today" route / client clock / try and catch the 400 |
| 2 | Meaning of `number` vs `supplierInvoiceNumber` | Two boxes for one idea | Merge / keep both |
| 3 | Duplicate supplier bill number: warn or refuse? | Prevents double entry | Warn / refuse |
| 4 | Edit a Draft? No route | A typo needs cancel and re-enter | Add edit route / keep |
| 5 | GST per line (slice I) will change this grid | Mixed rates on one bill | Wait for I |

---

## S20.8 — Purchase bill detail
> Look at one bill; finalise (post) it, pay it, return goods, cancel it.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | From list, supplier detail, statement, payables | PROPOSAL |
| URL | `/purchase-bills/:id` | PROPOSAL |
| Exit | Pay → S20.16; Return → S20.9 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Get bill | `GET /purchase-bills/:id` (server.ts 1572) | built | BUILT |
| Finalise (post) | `POST /purchase-bills/:id/finalize {confirmBeforeOpening?, confirmBackdatedMonth?}` → `{journalEntry}` | built | BUILT |
| Cancel | `POST /purchase-bills/:id/cancel` (no body, so no reason is recorded) → `{reversalEntry}` | built | BUILT |
| Payments on it | `GET /supplier-payments?billId=` | built | BUILT |
| Files | `/attachments` (PURCHASE_BILL) | built | BUILT |
| History | `GET /audit-events?entityId=` returns action + time only | partial | BUILT |
| Cancel blocked while on a bank line | "undo the bank line first" (Q11) | built | SPEC S15 Q11 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Bill no., supplier, StatusChip; Finalise · Pay · Return goods · Cancel | PageHeader, DropdownMenu | BUILT |
| Body | Lines, discount, GST, totals, Paid / Owed | TotalsPanel, Table | BUILT |
| Side | Payments, returns, Files, History | AuditTrailPanel, AttachmentDropzone | BUILT |
| Banners | Locked year; "Before opening — history only" | LockedPeriodBanner, Alert | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Read-only view of a Draft | Matches what was entered | BUILT |
| 2 | Finalise button with G3 / G5 dialogs | Status Posted; stock and payable rise | BUILT |
| 3 | Payments list + Pay button | Paid / Owed update | BUILT |
| 4 | CancelWithReversalDialog (no reason box offered) | Status Cancelled | BUILT |
| 5 | Files and history panels | Show records | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Status | StatusChip | Draft / Posted / Cancelled | BUILT |
| Paid / Owed | MoneyText | total minus paid | BUILT |
| Before opening | Badge | flag `beforeOpening` | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Finalise | POST finalize; may ask G3 / G5 | Toast "Bill posted" | BUILT |
| Cancel | AlertDialog, then POST cancel | Chip Cancelled | BUILT |
| Cancel a bill that has payments | Backend rule not verified | — | OPEN (Q1) |
| Finalise a bill whose discount equals the bill | Refused (S18-1) message | Alert | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Draft | Finalise + Cancel | BUILT |
| Posted | Pay, Return, Cancel | BUILT |
| Cancelled | Read-only, no actions | BUILT |
| History | "Before opening — nothing posted"; returns and later payments refused (S17-12) | BUILT |
| Locked year | Banner; finalise / cancel refused | G4 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Finalise a draft | Posted; Owed = total | action |
| 2 | Finalise twice | Second refused with message | error |
| 3 | Pay Rs 400 of Rs 1,000 | Paid 400, Owed 600 | action |
| 4 | Cancel a posted bill | Cancelled; Payables report drops it | action |
| 5 | Back-dated bill finalise | BackdateConfirm appears | edge |
| 6 | Bill dated before opening date | History confirm; nothing posted | edge |
| 7 | Bill in a locked year | Refused | error |
| 8 | Attach a PDF | Listed | action |
| 9 | Look for any Delete button | None exists | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | What happens to payments when a bill with payments is cancelled? | Not verified in code | Check / document |
| 2 | Add a cancel reason for bills? Route takes none; payments, transfers, vouchers do | Audit quality | Add / not needed |

---

## S20.9 — Purchase returns list + new return
> Send goods back to a supplier against a posted bill (R8); the mirror of a credit note.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Purchases → Returns; or bill detail "Return goods" | PROPOSAL |
| URL | `/purchase-returns`, `/purchase-returns/new?billId=` | PROPOSAL |
| Spec | R8 slice; no app-flow section (nearest is §7.4, the sales side) | SPEC architecture.md R8 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /purchase-returns {billId, reason, returnDate?, lines[]}`; a typed `number` is refused (`refuseNumber`), the app gives PR-001/25-26 | built | BUILT; SPEC S17-9 |
| List | `GET /purchase-returns?billId=` | built (no supplier / business filter) | BUILT |
| Price rule | Line price must equal the price the bill charged | built | BUILT |
Current prototype: none (it has the sales mirror: `submitCreditNote` and the "Sales returns" card).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Purchase returns", New return | PageHeader | PROPOSAL |
| List | Return no., Date, Bill, Supplier, Total, Status | DataTable, StatusChip | BUILT |
| New form | Pick bill → lines pre-filled with returnable qty at the bill's prices → reason → date | Combobox, LineItemsGrid, Textarea, DateInput | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List (loop over bills when no billId) | Rows show | BUILT; filter OPEN |
| 2 | New form: bill picker, lines limited to the bill's lines | Cannot add an item not on the bill | BUILT |
| 3 | Reason (required) and date | Saves Draft with PR number | BUILT |
| 4 | Visually distinct from a bill (own accent, "Return" badge) | Not mistaken for a bill | SPEC DESIGN §8 (credit notes distinct) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Bill | Combobox | Posted bill only | BUILT |
| Reason | Textarea | Required | BUILT |
| Return date | DateInput | Optional (blank = today) | BUILT |
| Lines | LineItemsGrid | qty not above bought; price = bill price | BUILT |
| Return number | DocumentNumberTag | Read-only, app-assigned | SPEC S17-4 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | POST | Draft shown on S20.10 | BUILT |
| Return against a history bill | Refused: "record it against the opening balance" | Alert | SPEC S17-12(2) |
| Over-return | Refused (backend message) | Alert | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No purchase returns yet" | SPEC Part D |
| Loading / Error | Standard | SPEC Part D |
| Locked / back-dated | On finalise (S20.10) | G3, G4 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Return 2 of 10 units | Draft, total = 2 × bill price | action |
| 2 | Return 11 of 10 | Refused | error |
| 3 | Try a different price | Refused | error |
| 4 | Empty reason | Blocked | error |
| 5 | Return for a cancelled bill | Refused | edge |
| 6 | Number field | Not shown | visual |
| 7 | Discounted bill | Return takes the bill's discounted unit cost | edge |
| 8 | Look versus bill editor | Clearly different | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Add a supplier or business filter to the returns list? | Route only filters by bill | Add / loop |
| 2 | Returns against expenses? | Route is bill-only | No / later |

---

## S20.10 — Purchase return detail + supplier refund
> Finalise or cancel a return, then record the money the supplier hands back.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Returns list → row; bill detail → Returns | PROPOSAL |
| URL | `/purchase-returns/:id` | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Get | `GET /purchase-returns/:returnId` | built | BUILT |
| Finalise | `POST /purchase-returns/:returnId/finalize {confirmBeforeOpening?, confirmBackdatedMonth?}` | built | BUILT |
| Cancel | `POST /purchase-returns/:returnId/cancel` (no body) | built | BUILT |
| Balance | `GET /purchase-returns/:returnId/balance` (still owed back, already back) | built | BUILT |
| Refund | `POST /purchase-returns/:returnId/refunds {amountPaise, refundedOn, paymentAccount? or moneyAccount?, paymentMode?, paymentReference?, confirmBackdatedMonth?}` → 201 `{journalEntry, balance}`; neither account sent = CASH | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Return no., bill link, StatusChip, Finalise / Cancel | PageHeader | BUILT |
| Body | Lines, total | Table, TotalsPanel | BUILT |
| Refund panel | Owed back, received so far, "Record refund" | Card, MoneyText | BUILT |
| Refund history | Date, amount, account | Table | OPEN (no list route) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | View + status | Shows | BUILT |
| 2 | Finalise with G3 / G5 | Posted; stock leaves, payable drops | BUILT |
| 3 | Balance card from `/balance` | Figures match | BUILT |
| 4 | Refund Dialog | Balance falls | BUILT |
| 5 | Cancel dialog | Reversal | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Refund amount | MoneyInput | Above 0; not above what is owed back (backend message) | BUILT |
| Refunded on | DateInput | Required; earlier month → BackdateConfirm | BUILT |
| Money account | Select | Cash or any bank account | BUILT |
| Mode / reference | Select / Input | NEFT, UPI, cheque no. | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Finalise | POST finalize | Status Posted | BUILT |
| Record refund | POST refunds | Balance updates | BUILT |
| Cancel return | POST cancel | Chip Cancelled | BUILT |
| Cancel a return that has refunds | Not verified | — | OPEN (Q1) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Draft | Finalise, Cancel | BUILT |
| Posted, refund due | Refund panel active | BUILT |
| Fully refunded | Panel shows "Settled" | PROPOSAL |
| Cancelled | Read-only | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Finalise return Rs 500 | Supplier owed falls by 500 | action |
| 2 | Refund Rs 300 cash | Balance Rs 200 | action |
| 3 | Refund Rs 300 more | Refused (over) | error |
| 4 | Bank refund with UTR | Reference stored | action |
| 5 | Refund dated last month | BackdateConfirm | edge |
| 6 | Cancel return | Reversal; stock back | action |
| 7 | Statement S20.4 | Shows a RETURN row | action |
| 8 | Locked year | Refused | error |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Cancel a return that already has refunds? | Not verified | Document / block |
| 2 | Show a refund history list? | No list route | Derive / add route |

---

## S20.11 — Expenses list
> All expenses (rent, fuel, fair costs); filter by supplier and status.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Purchases → Expenses · `/expenses` | PROPOSAL |
| Entry | Sidebar; fair detail (fair costs); supplier detail | PROPOSAL |
| Exit | Row or "New expense" → S20.12 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /expenses?businessId=&supplierId=&status=` (server.ts 1594); no fair or category filter | built | BUILT |
| Import | kind `expenses` (import-documents.ts) | built | BUILT |
| Export | no `expenses` dataset among the 19 in `EXPORT_DATASETS` (exports.ts) | not built | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Expenses", New expense, menu Import | PageHeader | SPEC §6.5 |
| Filters | Supplier, Status, search | FilterBar | BUILT |
| Table | No., Date, Description, Supplier, Category, Fair, Total, Paid, Status | DataTable, MoneyText, StatusChip | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Table on the route | Rows load | BUILT |
| 2 | Filters; fair and category filtered on the loaded rows (route lacks them) | Works | PROPOSAL |
| 3 | History tag, status chips | Visible | SPEC Q13 |
| 4 | Empty / loading / error | Standard | SPEC Part D |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Number | Cell | typed receipt / voucher number (meaning open) | OPEN |
| Total | MoneyText | amount plus GST | BUILT |
| Paid | MoneyText | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Row | Opens S20.12 | Page change | PROPOSAL |
| New expense | Opens S20.12 empty | Page change | SPEC §6.5 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No expenses yet" | SPEC Part D |
| Loading / error | Skeleton / Retry | SPEC Part D |
| Cancelled / history | Marked | SPEC Q13 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add 2 expenses | Both listed | action |
| 2 | Status filter | Works | action |
| 3 | Fair-tagged expense | Fair column filled | visual |
| 4 | Cancelled expense | Chip, greyed | visual |
| 5 | Imported row | Appears with its own number | action |
| 6 | Amount Rs 12,34,567.89 | Grouping right, no overflow | visual |
| 7 | Server down | Retry | error |
| 8 | Money column alignment | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Expense number: typed (route requires `number`) or app-given? S17-4 only gave Claude's reading ("expenses follow the supplier-bill rule"), not a ruling | S17-4 says no manual numbers where the app creates a document | Typed receipt number / app EXP- number |
| 2 | Export for expenses (Q18 names reports, not this list) | None exists | Add dataset / skip |

---

## S20.12 — Expense editor / detail (+ categories)
> Record, post and cancel one expense; also where a fair's end-of-fair incentive is entered (app-flow §8.5).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | S20.11 "New expense"; fair detail "End of fair" (S22.5) · `/expenses/new`, `/expenses/:id` | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /expenses` (server.ts 1581) → 201; amount, description, category, supplier, fair, GST, paid now / credit, money fields | built | BUILT |
| Edit a draft | none | not built | BUILT (absent) |
| Get | `GET /expenses/:id` | built | BUILT |
| Finalise | `POST /expenses/:id/finalize` (+ confirm flags) | built | BUILT |
| Cancel | `POST /expenses/:id/cancel` (no body) | built | BUILT |
| Categories | `POST` and `GET /expense-categories` (server.ts 1487, 1492); create and list only | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Number, status chip; Finalise, Cancel | PageHeader | BUILT |
| Form | Date, description, amount, category, supplier, fair, GST, paid now / credit, account, mode, reference | Form, MoneyInput, Select, PartyPicker | BUILT |
| Side | Files (EXPENSE), history | AttachmentDropzone, AuditTrailPanel | BUILT |
| Category add | Dialog from the category Select | Dialog | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form + Save → Draft | Draft in list | BUILT |
| 2 | Category Select with "add new" | Category created and selected | BUILT |
| 3 | Finalise with G3 / G5 | Posted | BUILT |
| 4 | Cancel dialog | Reversal | BUILT |
| 5 | Fair preset when opened from a fair | Fair filled | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Number | Input | Required by the route; meaning open | OPEN |
| Date | DateInput | Optional (blank = today) | BUILT |
| Description | Input | Required | BUILT |
| Amount | MoneyInput | Above 0, whole paise | BUILT |
| Category | Select | Optional; separate list from the chart of accounts (spec §6.5 says categories = chart of accounts) | OPEN |
| Supplier | PartyPicker | Optional | BUILT |
| Fair | Select | Optional | BUILT |
| GST | Select + Input | as bills | BUILT |
| Paid now / credit | RadioGroup | CASH / PAYABLES | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | POST | Draft | BUILT |
| Finalise | POST finalize | Posted | BUILT |
| Cancel | POST cancel | Cancelled | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Draft / Posted / Cancelled | Different button sets | BUILT |
| History / Locked / Back-dated | G3 to G5 | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Cash expense Rs 500 | Draft, then posted | action |
| 2 | Credit expense with supplier | Appears in Payables | action |
| 3 | Credit expense with no supplier | Check what the backend says | edge |
| 4 | Fair incentive expense | Appears in fair P&L (S22.3) | action |
| 5 | Zero amount | Refused | error |
| 6 | Cancel it | Fair P&L restores | action |
| 7 | New category inline | Selectable | action |
| 8 | Attach receipt photo | Listed | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Typed number vs app number | See S20.11 | as there |
| 2 | Categories: own list or chart of accounts? | Spec and backend differ | Own list / chart |
| 3 | Edit a draft expense? No route | Typos | Add / keep |

---

## S20.13 — Expenses import (Q17)
> Bring a spreadsheet of expenses in: choose file, match columns, preview, confirm.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Expenses → Import (also Admin → Import, S25.4, kind "Expenses") · `/expenses/import` | PROPOSAL |
| Spec | Q17 "expenses import IS in V1"; defaults kept by S17-13(2) | SPEC Q17, S17-13 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Kinds | `GET /imports/kinds` (import-routes.ts 77) | built | BUILT |
| Inspect | `POST /imports/inspect {kind,fileName,contentBase64}` | built | BUILT |
| Preview | `POST /imports/preview` (rolls back) → counts, per-row outcomes, `backdated` | built | BUILT |
| Commit | `POST /imports/commit`; writes an audit event | built | BUILT |
| Last run | `GET /imports/last?companyId=` | built | BUILT |
| .xlsx | not accepted (CSV and JSON only) | pending Q16 install | SPEC Q16 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Steps bar | 1 Upload · 2 Match columns · 3 Preview · 4 Done | ImportWizard | SPEC §12.4 |
| Upload | Drop file, date format, business | AttachmentDropzone, Select | BUILT |
| Match | Our field ↔ your column (auto-suggested) | Table, Select | BUILT |
| Preview | Created / skipped / failed counts; failed rows with number and reason; "dated in a month already reported" note | Table, Alert | BUILT |
| Done | Totals; "Last import" line | Card | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Upload + inspect (headers, first 10 rows, suggested map) | Match screen pre-filled | BUILT |
| 2 | Column map; required fields marked (Number, Date, Description, Amount) | Missing field blocks Next | BUILT |
| 3 | Preview result | Counts shown, nothing saved | BUILT |
| 4 | Commit with "N will be created" text | Rows appear in S20.11 | BUILT |
| 5 | Download failed rows | CSV of failures | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Number, Date, Description, Amount | Select (mapping) | Required | BUILT |
| Supplier, Category, Status, GST type / rate, Payment account, Money account, Mode, Reference, Fair | Select | Optional | BUILT |
| Blank payment account | rule | Supplier named → on credit; else Cash | SPEC S17-13(2) |
| Number already there | rule | Skipped, not duplicated | BUILT (S14-3) |
| Date format | Select | YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, never guessed | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Preview | POST preview | Result table | BUILT |
| Commit | POST commit | Toast "N expenses imported" | BUILT |
| Re-import same file | All skipped | "0 new, N already there" | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Importing | Progress, "Importing…" | SPEC §12.4 |
| Failed rows | Listed; the rest still import | SPEC §12.4 |
| Row in a locked year | Row failed with reason | BUILT |
| File over 20 MB | Refused | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | 5-row CSV | Preview 5 created | action |
| 2 | Commit, open list | 5 expenses with their own numbers | action |
| 3 | Re-import | 0 created, 5 skipped | edge |
| 4 | One bad date | That row failed, rest fine | error |
| 5 | Unknown supplier name | Check message | edge |
| 6 | Row dated last month | Flagged "month already reported" | edge |
| 7 | Semicolon file, Windows-1252 text | Auto-detected | edge |
| 8 | Totals reconcile to the file | Equal | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Accept .xlsx once Q16 installs? | Users keep Excel files | Yes after install |
| 2 | Unknown category name: create or fail? | Not verified | Create / fail |

---

## S20.14 — Opening supplier balances & settlements
> What we owed suppliers on day one, and paying that off later. Used once at set-up, then for settlements.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Purchases → Opening balances (also from first-run set-up) · `/purchases/opening-balances` | PROPOSAL |
| Spec | app-flow Part A first run "Opening balances" (set-up group is groups 10–15's) | SPEC app-flow Part A |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /opening-supplier-balances {businessId, supplierId, asAt, amountPaise, confirmBackdatedMonth?}` (server.ts 1003) | built | BUILT |
| List | `GET /opening-supplier-balances?businessId=` (required) | built | BUILT |
| Settle | `POST /opening-supplier-balances/:id/settlements {amountPaise, paidOn, paymentAccount?, money fields, confirmBackdatedMonth?}` | built | BUILT |
| Reverse | `POST /opening-supplier-balances/:id/reverse {reversedOn, confirmBackdatedMonth?}` | built | BUILT |
| Settlement dated on or before opening date | Refused: "already included in the opening balance" | built | SPEC S17-12(4) |
| Import | kind `opening-supplier-balances` (supplier, as at, amount) | built | BUILT |
| Warn when an opening set is dated on or after posted documents | not built; not yet ruled | not built | OPEN (F2) |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Opening supplier balances", Add, Import | PageHeader | BUILT |
| Table | Supplier, As at, Amount, Settled, Left, Status | DataTable | BUILT |
| Row actions | Record settlement, Reverse | DropdownMenu | BUILT |
| Add form | Supplier, as-at date, amount | Dialog | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List by business | Rows | BUILT |
| 2 | Add dialog with G3 | Row appears; payables rise | BUILT |
| 3 | Settlement dialog | Left falls | BUILT |
| 4 | Reverse dialog (correction by reversal only) | Row marked reversed | BUILT |
| 5 | F2 count warning | Waits for ruling | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Supplier | PartyPicker | Required | BUILT |
| As at | DateInput | Required; earlier month → G3 | BUILT |
| Amount | MoneyInput | Above 0 | BUILT |
| Settlement amount / date / account | MoneyInput etc. | Date after the opening date | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add | POST | Toast | BUILT |
| Settle | POST settlements | Left updates | BUILT |
| Reverse | POST reverse | Marked reversed | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No opening balances" | SPEC Part D |
| Locked year | Refused | G4 |
| Reversed | Greyed | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Opening Rs 50,000 for supplier A | Payables shows Rs 50,000 | action |
| 2 | Settle Rs 20,000 | Left Rs 30,000; statement SETTLEMENT row | action |
| 3 | Settle dated on the opening date | Refused with message | error |
| 4 | Reverse | Balance gone | action |
| 5 | Two sets, same supplier | Both listed | edge |
| 6 | Settle more than left | Check refusal | error |
| 7 | Add after posted bills | No warning today (F2 open) | edge |
| 8 | Import a file | Same rows appear | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | F2: warn with a count before saving an opening set dated after documents (recommended, not ruled) | Silent double counting | Warn and confirm / nothing |
| 2 | Does this screen live under Set-up or Purchases? | Shared with groups 10–15 | Both links |

---

## S20.15 — Payables view
> Who we owe and how overdue, as at a date; the "what do I need to pay" screen.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Purchases → Payables; Reports home → Payables · `/purchases/payables` | PROPOSAL |
| Spec | app-flow §10.1 "A/P aging" | SPEC §10.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Open items | `GET /reports/payables?businessId=&supplierId=&asAtDate=` (server.ts 1634); rows BILL / EXPENSE / OPENING with total, paid, outstanding, ageDays | built | BUILT |
| Ageing | `GET /reports/payables-ageing` same filters → bands per supplier + totals | built | BUILT |
| Export | no payables dataset | not built | OPEN |
| Known limit | Ageing counts settlement as it stands today, not as at the date (repository.ts comment on `AgeingReport`) | built limit | BUILT |
Current prototype: none (it has "Outstanding invoices", the receivables side).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Payables", as-at date, business | PageHeader, DateInput, Select | BUILT |
| Summary | Total owed; ageing buckets | Card, MoneyText | BUILT |
| Tabs | By document · By supplier (ageing) | Tabs, DataTable | BUILT |
| Row action | "Pay" → S20.16 | Button | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Open items table | Rows and total | BUILT |
| 2 | Ageing tab with buckets | Buckets add to total | BUILT |
| 3 | Pay button per row | Opens payment dialog preset | PROPOSAL |
| 4 | Footnote about the as-at limit | Visible | BUILT (limit) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Document, date, supplier | Cells | rows carry only supplierId; names come from the suppliers list | BUILT |
| Total / Paid / Owed | MoneyText | | BUILT |
| Age (days) | Number | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Change as-at | Re-run | Skeleton | BUILT |
| Click supplier | Opens statement | Page change | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "Nothing owed" | PROPOSAL |
| Loading | "Running report…" | SPEC §10.2 |
| History items | Excluded | BUILT (F) |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Total vs Balance Sheet payables | Equal | action |
| 2 | Pay a bill | Row drops | action |
| 3 | Ageing buckets sum | Equals total | action |
| 4 | As-at last month | Later bills excluded | edge |
| 5 | Opening balance row | Type OPENING shown | visual |
| 6 | Cancelled bill | Absent | edge |
| 7 | Supplier filter | One supplier | action |
| 8 | Money alignment | Right aligned | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Export of payables (not in Q18's list) | None exists | Add / skip |
| 2 | Fix the as-at limit? | Documented limit | Accept / change query |

---

## S20.16 — Pay supplier (money out)
> Record a payment to a supplier against one bill or one expense, optionally with a settlement discount; also cancel a payment.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Dialog from bill detail, payables row, supplier detail; list at `/purchases/payments` | PROPOSAL |
| Other money-out doors | Opening settlement (S20.14), Payment voucher (S21.9), bank-line "Match" to a bill (S21.4) | BUILT |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Record | `POST /supplier-payments {billId or expenseId, amountPaise, settlementDiscountPaise?, paidOn?, moneyAccount?, paymentMode?, paymentReference?, confirmBeforeOpening?, confirmBackdatedMonth?}` → 201 | built; one bill or one expense per payment | BUILT |
| List | `GET /supplier-payments?billId=&expenseId=&supplierId=` | built | BUILT |
| Cancel | `POST /supplier-payments/:paymentId/cancel {reason?}` → `{reversalEntry}`; reverses to the same money account | built | BUILT |
| Split across bills | none (app-flow §7.2 is customer-side) | not built | OPEN |
| Payment after opening date on a history bill | Refused; use opening settlement | built | SPEC S17-12(1) |
Current prototype: none (its payment card is for customer invoices: `submitPayment`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dialog | Bill / expense summary (owed), amount, date, discount, paid from, mode, reference | Dialog, Form, MoneyInput, Select | BUILT |
| List page | Date, supplier, against, amount, mode, status | DataTable | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Dialog preset to the owed amount | Pay in full in two clicks | BUILT |
| 2 | Money account, mode, reference | Stored | BUILT |
| 3 | "Discount received" field | Owed falls by amount plus discount | BUILT |
| 4 | G3 / G5 prompts | Dialogs appear | BUILT |
| 5 | Payments list + Cancel dialog with reason | Reversal row | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Amount | MoneyInput | Above 0; not above owed (backend message) | BUILT |
| Settlement discount | MoneyInput | 0 or more | BUILT |
| Paid on | DateInput | Blank = today | BUILT |
| Paid from | Select | Cash or bank account | BUILT |
| Mode / reference | Select / Input | From payment modes | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Pay | POST | Toast, owed updates | BUILT |
| Cancel payment | POST cancel (reason) | Row Cancelled | BUILT |
| Cancel a payment matched to a bank line | Refused until the bank line is undone | Alert | SPEC S15 Q11 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Overpay | Refused message | BUILT |
| History bill, date after opening | Refused message | SPEC S17-12 |
| Locked / back-dated | G3, G4 | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Pay Rs 1,000 bill in full | Owed 0 | action |
| 2 | Pay Rs 990 + Rs 10 discount | Owed 0 | action |
| 3 | Pay Rs 2,000 on a Rs 1,000 bill | Refused | error |
| 4 | Bank account + UTR | Shown in register S21.2 | action |
| 5 | Cancel payment | Owed returns | action |
| 6 | Pay with last month's date | BackdateConfirm | edge |
| 7 | Pay two bills at once | Not possible: two payments | edge |
| 8 | Cash-basis P&L | Payment shows on its date | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Pay several bills in one payment (like customer allocation)? | Not built | Add / one at a time |
| 2 | Expense payments from the same dialog? | Route supports it | Yes |

---

## Components used (Group 20)

| Component | Screens | Special variant |
|---|---|---|
| PageHeader | all | secondary menu with Import / Export |
| DataTable | S20.1, 3, 6, 9, 11, 14, 15, 16 | right-aligned MoneyText columns |
| MoneyText / MoneyInput | S20.1, 4, 6–16 | whole paise; inline maths |
| StatusChip | S20.1, 6, 8–12 | Draft / Posted / Cancelled / Inactive |
| PartyPicker | S20.2, 7, 12, 14 | supplier variant with "create new" |
| ItemPicker, LineItemsGrid | S20.5, 7, 9 | stock vs free-text lines |
| TotalsPanel | S20.7, 8 | adds Bill discount and Extra charge rows |
| StatementView | S20.4 | supplier sign convention |
| BackdateConfirm, ConfirmDialog | S20.7–16 | on finalise and on payments |
| CancelWithReversalDialog | S20.8, 10, 12, 16 | reason optional (bills and expenses take none) |
| LockedPeriodBanner | S20.7–16 | |
| AttachmentDropzone, AuditTrailPanel | S20.3, 7, 8, 12 | entity PURCHASE_BILL / EXPENSE / SUPPLIER |
| ImportWizard | S20.13 | kind "expenses" |
| ExportMenu | S20.1, 4, 6, 11, 15 | CSV / JSON only until Q16 |
| EmptyState, ErrorState, LoadingState | all | |
| DocumentNumberTag | S20.5, 9 | read-only |

### New components needed
| Component | Why | Tag |
|---|---|---|
| ReturnBadge (visual "Return" marker) | Returns must not be mistaken for bills (DESIGN §8 does this for credit notes) | PROPOSAL |
| HistoryMarker ("Before opening" badge) | Shared marker for history rows across lists | PROPOSAL |
