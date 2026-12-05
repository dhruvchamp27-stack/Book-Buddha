# Group 12 — Customers

Source: app-flow §3.1–3.6; PRD §5.3; rulings S18-2 (Inactive), S17-2 (no sub-customer list for fair buyers), S17-4 (numbering). "server.ts" = `book-buddha/src/api/server.ts`. Current prototype = `App.tsx`: customers exist only as a "Customer" dropdown in "Use saved records" and as a name typed inside `submitSetup`. There is no customer screen at all.

## Group intro

| Id | Screen | Purpose | Backend status |
|---|---|---|---|
| S12.1 | Customer directory | Find and manage customers | partial (list built; search, status filter client-side) |
| S12.2 | Create / edit customer | One form for new and existing | built for core fields; contacts, custom fields, addresses-as-structure not built |
| S12.3 | Customer detail (5 tabs) | Everything about one customer | partial (data from several routes; no per-customer endpoints) |
| S12.4 | Account statement | Transactions, balance, ageing | built (`GET /reports/customer-statement`) |
| S12.5 | Merge tool | Fold a duplicate into a primary customer | not built |
| S12.6 | Deactivate / delete customer | Hide or remove | partial (delete built; Inactive = old flag only, R14/S18-2 not built) |

Cross-cutting notes for this group:
- Customer number (SCH0001 style) is app-given from the numbering category and cannot be edited (server.ts `numberingCategory`, repository comment "customer_number is never editable"). SPEC §3.2, S17-4; BUILT.
- Fair buyers are NOT customers; fair invoices go to the fair's host customer and buyer name/contact sit on the invoice (S17-2). So no sub-customer list here.
- Inactive (S18-2): two states only, Active/Inactive. Inactive = hidden from the screens and frozen for all work until reactivated; refused while anything is open on it. Not built: today `POST /customers/:id/active` only flips a flag and no document door checks it (decisions S18). The screens below are built for the S18-2 behaviour and marked accordingly.

---

## S12.1 — Customer directory
> The list of all customers; where you find one, open it, or add a new one.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Customers | SPEC §2.3; PROPOSAL (label) |
| Route | `/customers` | PROPOSAL |
| Entry | Sidebar; Dashboard; Command search | SPEC §3.1 |
| Exit | Row opens S12.3; "New customer" opens S12.2 | SPEC §3.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /customers?companyId=&activeOnly=` (server.ts) | built | BUILT |
| Search by name/number/phone/email/GSTIN | none; filter in browser on the loaded list | partial | PROPOSAL (hundreds of rows is fine, PRODUCT §10) |
| Active/Inactive filter | `activeOnly` flag | built | BUILT |
| Bulk Inactive | per-customer `POST /customers/:id/active` repeated | partial | BUILT |
| Export PDF/Excel | export-routes.ts | groups 20–25 | covered in groups 20–25 |
| Saved column prefs | none | not built | OPEN |
Current prototype: none (only a dropdown of names).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Customers", primary "New customer", menu: Export, Merge | PageHeader, DropdownMenu | SPEC §3.1 |
| Filter row | Search box, Active/Inactive/All Select, page size | FilterBar, Input, Select | SPEC §3.1 |
| Table | Customer No., Name, Classification, Phone, Email, Status | DataTable | SPEC §3.1 |
| Footer | Page size 25/50/100, pager | Pagination | SPEC §3.1 |
| Table tools | Column show/hide, reorder, resize, "Reset columns" | DropdownMenu | SPEC §3.1 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | PageHeader and empty state "No customers yet — add your first" | Fresh company shows it | SPEC §3.1 |
| 2 | DataTable bound to `GET /customers` | Real names appear | BUILT |
| 3 | Search across name, number, phone, email, GSTIN | Typing narrows list | SPEC §3.1 |
| 4 | Status filter (default Active) | Inactive rows hidden by default | SPEC S18-2 |
| 5 | Column preferences saved on this PC | Reload keeps layout | SPEC §3.1 |
| 6 | Bulk select → "Mark Inactive" (no bulk delete) | Several rows flip; refused ones listed | SPEC §3.1; S18-2(a) |
| 7 | Export menu | file downloads | covered in groups 20–25 |

### 5. Fields / columns
| Column | Component | Rules | Tag |
|---|---|---|---|
| Customer No. | text | read-only, app-given | BUILT |
| Name | link to detail | sortable | SPEC §3.1 |
| Classification | text | Individual, Business, Company, Partnership, Trust, Charity, Government, Other | SPEC §3.2; BUILT (`CUSTOMER_CLASSIFICATIONS`) |
| Phone, Email | text | | BUILT |
| Status | StatusChip | Active / Inactive only | SPEC S18-2 |
| Balance owed (optional column) | MoneyText | from receivables | PROPOSAL; BUILT data (`GET /reports/receivables`) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click row | Opens S12.3 | none | SPEC |
| New customer | Opens S12.2 | none | SPEC |
| Bulk Mark Inactive | Each customer checked; open items block that one | Toast "3 done, 1 refused: has an unpaid invoice" | SPEC S18-2(a) |
| Reset columns | Defaults restored | Toast | SPEC §3.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | Table skeleton | SPEC §3.1 |
| Empty | "No customers yet — add your first" | SPEC §3.1 |
| Empty search | "No match. Clear search" | PROPOSAL |
| Error | Retry | SPEC §3.1 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open with no customers | Empty message with button | visual |
| 2 | Search by half a phone number | Matches | action |
| 3 | Search by GSTIN | Matches | action |
| 4 | Default status filter | Inactive hidden | edge |
| 5 | Hide a column, reload | Still hidden | action |
| 6 | Select 2, Mark Inactive, one has unpaid invoice | One refused with reason | edge |
| 7 | Sort by Name both ways | Correct, A to Z incl. mixed case | action |
| 8 | 300 customers | Paging fast | edge |
| 9 | Numbers and names alignment, long name | Truncation with tooltip | visual |
| 10 | Server down | Error with retry | error |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O12.1 | Show a "Balance owed" column by default? | Spec column list omits it | yes / hidden by default |
| O12.2 | Should the bulk action exist while R14 (real Inactive) is not built? | Today it would only flip a flag | wait for R14 / allow |

---

## S12.2 — Create / edit customer
> One form to add a new customer or change an existing one. Saving does nothing else (no balance, no invoice).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/customers/new`, `/customers/:id/edit` | PROPOSAL |
| Entry | "New customer" (S12.1); "Edit" (S12.3); "New customer" inside PartyPicker (Sheet) | SPEC §3.2 |
| Exit | Save returns to the previous page | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /customers` (server.ts `customerInput`) | built | BUILT |
| Edit | `PATCH /customers/:id` (`customerPatchInput`; null clears) | built | BUILT |
| Duplicate check | `GET /customers/duplicates?companyId=&name=&phone=&email=&gstin=` | built | BUILT |
| Numbering category SCH/LIB/CLG/RET/GEN | `numberingCategory` on create only | built (not editable later) | BUILT |
| Two contacts, each with phone | only `phone`, `phone2`, one `email` | partial | OPEN (O12.3) |
| Custom fields (gear icon) | none | not built | OPEN |
| Default India / +91 / INR / English | no fields | not built | OPEN |
Current prototype: none (customer created by name only in `submitSetup`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "New customer" / name, Save, Cancel, gear icon for custom fields | PageHeader | SPEC §3.2 |
| Section Basics | Name, Classification, Numbering category, Customer No. (read-only after save) | Form | SPEC §3.2 |
| Section Contact | Email, Phone, second phone, Website | Form | BUILT |
| Section Tax | GSTIN | Input | BUILT |
| Section Addresses | Bill to, Ship to, "Copy to shipping" | Textarea, Button | SPEC §3.2; BUILT (billingAddress, shippingAddress) |
| Section Notes | Internal notes | Textarea | BUILT |
| Duplicate banner | Existing matches, "Use existing" / "Continue anyway" | Alert | SPEC §3.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form with required name and classification (starts unselected) | Blank save blocked | SPEC §3.2 |
| 2 | Wire `POST /customers`; show app-given number after save | "SCH0001" shown | BUILT |
| 3 | Duplicate check on blur of name, phone, email, GSTIN | Matches banner | BUILT |
| 4 | Copy-to-shipping | Fields copy then independent | SPEC §3.2 |
| 5 | Edit mode with `PATCH` (only changed fields) | Change persists | BUILT |
| 6 | "Save and add another" | Form clears after save | OPEN (O12.4) |
| 7 | Custom fields gear | needs backend | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Name | Input | Required | SPEC §3.2; BUILT |
| Classification | Select | Required in spec; server treats as optional; starts unselected | SPEC §3.2; BUILT (optional on server) |
| Numbering category | Select | SCH, LIB, CLG, RET, GEN; chosen at create; number auto 0001 upward | SPEC §3.2; BUILT |
| Email | Input | Valid email, one only | SPEC; BUILT |
| Phone, Phone 2 | Input | Free text | BUILT |
| GSTIN | Input | Format check is not in the server | OPEN (O12.5) |
| Website | Input | | BUILT |
| Bill to / Ship to | Textarea | Single text block each | BUILT |
| Internal notes | Textarea | Never printed | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | Creates/updates | Toast "Customer saved" | SPEC; BUILT |
| Duplicate found | Banner lists matches | "Continue anyway" allowed | SPEC §3.2 |
| Cancel | Leaves, confirm if dirty | ConfirmDialog | PROPOSAL |
| Edit an Inactive customer | Blocked: "Activate first" | Alert | SPEC S18-2 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Saving | "Saving…" | SPEC |
| Missing name/class | Field errors | SPEC |
| Server error | Retry, values kept | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Save blank | Name and classification errors | error |
| 2 | Create with category SCH | Number SCH0001; next one SCH0002 | action |
| 3 | Same name as existing | Duplicate banner naming it; can continue | edge |
| 4 | Same phone only | Banner | edge |
| 5 | Copy to shipping then edit shipping | Bill-to unchanged | edge |
| 6 | Edit name | Old invoices show new name? (check) | edge |
| 7 | Try changing the number | Not editable | error |
| 8 | Invalid email | Plain message | error |
| 9 | Field tab order, labels aligned | Natural order | visual |
| 10 | Double-click Save | One customer | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O12.3 | Spec: up to two contacts each with one phone; backend has one email, two phones | Form layout | extend backend / use the simpler fields |
| O12.4 | "Save and add another" for customers? (Part E 4) | Open in spec | include / skip |
| O12.5 | GSTIN format validation and state-code check? | Wrong GSTINs cause trouble later | format check / none |
| O12.6 | Can numbering category change after create? | Backend: no | keep fixed |

---

## S12.3 — Customer detail
> One page per customer with five tabs and the combined credit balance.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/customers/:id` (+ `?tab=`) | PROPOSAL |
| Entry | S12.1 row; invoice editor customer link; fair detail host link | SPEC §3.3 |
| Exit | New invoice, Statement (S12.4), Merge (S12.5), Edit (S12.2), Mark Inactive (S12.6) | SPEC §3.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Customer record | from `GET /customers` row (no `GET /customers/:id`) | partial | BUILT |
| Invoices tab | `GET /invoices?businessId=` then filter `customerId` in browser | partial | BUILT |
| Quotations tab | same list, status QUOTATION | partial | BUILT |
| Payments tab | `GET /invoices/:invoiceId/payments` per invoice; or `GET /reports/collections?customerId=` | partial | BUILT |
| Documents tab | `GET /attachments?entityType=CUSTOMER&entityId=` (attachment-routes.ts); upload `POST /attachments` | built | BUILT |
| History/Activity tab | `GET /audit-events?entityId=` | built | BUILT |
| Credit balance (two ledgers, one figure) | credit notes only: `GET /credit-notes`, `/credit-notes/:id/balance`; advances/excess ledger absent | partial | BUILT; OPEN (O12.7) |
| Financial-summary panel | `GET /reports/customer-balance-detail?customerId=`, `/reports/receivables?customerId=` give figures | design pending | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Name, number, StatusChip, buttons: New invoice for this customer (primary), menu: Statement, Merge, Edit, Mark Inactive | PageHeader, DropdownMenu | SPEC §3.3 |
| Summary strip | Total owed, credit balance (one combined figure), overdue | StatTile (Card) | SPEC §3.3 (panel design OPEN) |
| Tabs | Invoices · Quotations · Payments · Documents · History | Tabs | SPEC §3.3 |
| Tab body | DataTable per tab / AttachmentDropzone / AuditTrailPanel | DataTable | SPEC §3.3 |
| Side | Contact and address card | Card | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Header and contact card from customer row | Name and number show | BUILT |
| 2 | Invoices and Quotations tabs (client-filtered lists) | Only this customer's rows | BUILT |
| 3 | Payments tab | Payments across their invoices | BUILT (assembled in browser) |
| 4 | Documents tab with AttachmentDropzone | Upload and list work | BUILT |
| 5 | History tab with AuditTrailPanel | Audit events show | BUILT |
| 6 | Credit balance figure | Matches credit-note balances | BUILT; OPEN design |
| 7 | Financial summary panel | after design | OPEN |
| 8 | Per-customer endpoints if lists get slow | optional later | PROPOSAL |

### 5. Columns by tab
| Tab | Columns | Tag |
|---|---|---|
| Invoices | No., Date, Total, Paid/Outstanding, Status | BUILT (`InvoiceSummary`); outstanding from receivables |
| Quotations | No., Date, Total, Status (Draft/Converted) | BUILT; spec statuses Sent/Approved/Rejected/Expired not in code (see S14.4) |
| Payments | Date, Invoice, Amount, Method | BUILT |
| Documents | File, Size, Added | BUILT (`Attachment`) |
| History | When, What happened | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| New invoice | Opens editor with customer preset | none | SPEC §3.3 |
| Upload document | Stored, listed | Toast | BUILT |
| Tab change | Loads that tab | tab skeleton | SPEC §3.3 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Per-tab loading | skeleton | SPEC |
| Per-tab empty | "No invoices/quotations/payments/documents yet" | SPEC §3.3 |
| Tab error | Retry | SPEC |
| Inactive | Banner "Inactive: no work can be done until activated", action buttons disabled | SPEC S18-2 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Customer with no activity | Every tab shows its empty text | visual |
| 2 | Customer with 2 invoices, 1 partly paid | Tabs and figures agree with Receivables report | action |
| 3 | Credit note applied | Credit balance reduces | action |
| 4 | Upload a PDF over 10 MB | Plain refusal (10 MiB default cap) | error |
| 5 | Upload wrong file type | Refused with reason | error |
| 6 | History after edit | Edit event appears | action |
| 7 | Inactive customer | Banner; New invoice disabled | edge |
| 8 | Tab switching speed with 500 invoices | Under a second | edge |
| 9 | Tab order, summary strip alignment | Consistent with other detail pages | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O12.7 | Customer credit: spec has two ledgers (advances/excess + credit notes) but only credit notes exist | Shown figure may be incomplete | show credit-note credit only / build advances first |
| O12.8 | Financial-summary panel content (app-flow Part E 2) | "Not yet designed" | e.g. owed, overdue, last payment, sales this FY |
| O12.9 | Should this page's lists respect the business switcher or show all businesses? | Customer is company-wide | all / switcher |

---

## S12.4 — Account statement
> Transactions, running balance and ageing for one customer, with export.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/customers/:id/statement` | PROPOSAL |
| Entry | S12.3 menu; Reports | SPEC §3.4 |
| Exit | Back to S12.3 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Statement | `GET /reports/customer-statement?customerId=&businessId=&fairId=` (server.ts) | built (no date range parameter) | BUILT |
| Ageing | `GET /reports/receivables-ageing?customerId=` | built | BUILT |
| Export PDF/Excel | export-routes.ts | groups 20–25 | covered in groups 20–25 |
| Date range | not accepted ("there is no date") | not built | OPEN (O12.10) |
Current prototype: none (a general Receivables list only).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Customer name, as-at, Export menu, date range | PageHeader, ExportMenu, DateInput | SPEC §3.4 |
| Body | StatementView: date, document, debit-free wording "Billed / Received / Balance" | StatementView | SPEC §3.4; PRODUCT §9 |
| Foot | Ageing buckets | Table | SPEC §3.4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | StatementView bound to report | Rows and closing balance show | BUILT |
| 2 | Ageing block | Buckets add to balance | BUILT |
| 3 | Date range | needs backend change | OPEN |
| 4 | Export | file matches screen | covered in groups 20–25 |

### 5. Columns
| Column | Component | Rules | Tag |
|---|---|---|---|
| Date | text | | BUILT |
| Document no. | link | opens document | PROPOSAL |
| Billed / Received | MoneyText | right-aligned | PROPOSAL |
| Balance | MoneyText | running | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Export | Downloads | Toast | SPEC §3.4 |
| Click document no. | Opens it | none | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | "Building statement…" | SPEC |
| Empty | "No transactions in range" | SPEC |
| Export fail | Retry | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Customer with invoice and payment | Closing balance = Receivables | action |
| 2 | Cancelled invoice | Shown with its reversal, net nil | edge |
| 3 | Credit note | Reduces balance | action |
| 4 | Opening balance customer | Appears as first line | edge |
| 5 | History item before opening date | Marked "Before opening", excluded from totals (Q13) | edge |
| 6 | Print/Export vs screen | Same figures | action |
| 7 | Long statement | Page breaks sensible | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O12.10 | Date range: spec has it, report has none | Needed for FY statements | add to report / filter in browser |

---

## S12.5 — Merge tool
> Folds a duplicate customer into a primary one without altering any accounting entry.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/customers/merge` | PROPOSAL |
| Entry | S12.3 menu "Merge"; duplicate banner in S12.2 | SPEC §3.5 |
| Exit | Merged customer detail | SPEC §3.5 |

### 2. Backend reality
| Need | Route | Status | Tag |
|---|---|---|---|
| Merge, alias, undo-while-safe | none found in server.ts or other route files | not built | OPEN |
| Duplicate suggestions | `GET /customers/duplicates` | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Step 1 | Pick primary and duplicate | PartyPicker x2 | SPEC §3.5 |
| Step 2 | Side-by-side preview with counts: invoices, payments, credit notes, quotations, attachments | Card, Table | SPEC §3.5 |
| Step 3 | Resolve conflicts (contact, custom fields) | RadioGroup | SPEC §3.5 |
| Footer | Preview, Merge, Cancel | Button | SPEC §3.5 |
| After | Undo offer while safe | Toast with action | SPEC §3.5 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Backend slice (mini-spec first): move links, alias, audit, undo | tests | OPEN |
| 2 | Picker and preview | counts shown | SPEC §3.5 |
| 3 | Conflict resolver | choices saved | SPEC §3.5 |
| 4 | Confirm dialog with plain summary | Merge runs | SPEC §3.5 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Primary / Duplicate | PartyPicker | Different customers, same company | SPEC §3.5 |
| Per-conflict choice | RadioGroup | Keep primary / keep duplicate | SPEC §3.5 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Merge | Transfers everything, recalculates combined balance, old id kept as alias | "Merging…" then Toast with Undo | SPEC §3.5 |
| Undo | Reverses while safe | Toast | SPEC §3.5 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Concurrency/permission conflict | Blocked with reason | SPEC §3.5 |
| Fair host customer involved | Needs ruling | OPEN |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Merge two customers with invoices | All move; balance equals sum | action |
| 2 | Compare Trial Balance before/after | Unchanged | action |
| 3 | Merge customer into itself | Blocked | error |
| 4 | Old customer name searched later | Finds the primary via alias | edge |
| 5 | Undo | Restored | action |
| 6 | Hosted fair customer | Fair still points to a valid customer | edge |
| 7 | Audit log | One event | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O12.11 | Build merge in v1 at all? | Not built; risk to books | build / defer |
| O12.12 | Rules for merging customers who host fairs, have opening balances or recurring templates | Edge cases | block / transfer |

---

## S12.6 — Deactivate / delete customer
> Hide a customer that is no longer used, or delete one that never had any activity.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Entry | S12.3 menu "Mark Inactive" / "Delete"; S12.1 bulk | SPEC §3.6 |
| Form | ConfirmDialog / AlertDialog | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Activate/deactivate | `POST /customers/:id/active` {active} (audit event customer.activated/deactivated) | built as a plain flag | BUILT |
| Delete when no links | `DELETE /customers/:id` refuses if invoices, credit notes, payments, recurring templates or hosted fairs exist | built | BUILT |
| Refuse Inactive while anything open; real freeze; hide from pickers | R14 slice | not built | SPEC S18-2 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dialog (Inactive) | "This hides {name} and freezes all work on them until reactivated. History stays in reports." Mark Inactive / Cancel | AlertDialog | SPEC S18-2 |
| Dialog (refused) | Reason list: unpaid balance, open credit, draft/quotation, recurring template, hosted fair | Alert | SPEC S18-2(a) |
| Dialog (Delete) | Only offered when eligible; admin only | AlertDialog | SPEC §3.6 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Dialogs and wiring to the two routes | Flag flips, delete works when unlinked | BUILT |
| 2 | Show blocking reasons | after R14 | OPEN (R14 not built) |
| 3 | Activate action on Inactive customers (Inactive filter in list) | Reactivated customer appears in pickers | SPEC S18-2 |
| 4 | Hide Inactive from every picker | after R14 | SPEC S18-2 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Reason (optional) | Textarea | not stored today | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Mark Inactive | Sets inactive | Toast; row greyed in list | SPEC |
| Delete (eligible) | Removed | Toast | BUILT |
| Delete (linked) | Refused with reason | Alert | BUILT (message text unverified) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Blocked | Reason list | SPEC S18-2(a) |
| Inactive | Banner everywhere the customer shows | SPEC S18-2 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Delete a brand-new customer | Removed | action |
| 2 | Delete a customer with an invoice | Refused | error |
| 3 | Mark Inactive with unpaid invoice | Refused after R14 | error |
| 4 | Mark Inactive a clean customer | Disappears from pickers, stays in old reports | action |
| 5 | Reactivate | Back in pickers | action |
| 6 | Try to raise an invoice for Inactive (via URL) | Refused | edge |
| 7 | Non-admin sees Delete? | Hidden (roles are Phase 2) | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O12.13 | Roles: spec says delete is Admin only; backend has one admin | Whether to show Delete at all | always show / hide until roles |

---

## Components used
| Component | Screens | Variant |
|---|---|---|
| PageHeader, DataTable, FilterBar, Pagination | S12.1 | saved column prefs |
| Form, Input, Textarea, Select, Alert | S12.2 | duplicate banner |
| Tabs, Card, StatusChip, AttachmentDropzone, AuditTrailPanel, DropdownMenu | S12.3 | |
| StatementView, ExportMenu, DateInput, MoneyText | S12.4 | statement without debit/credit words |
| PartyPicker, RadioGroup | S12.5, S12.2 | |
| AlertDialog, ConfirmDialog, Toast | S12.5, S12.6 | |
| EmptyState, ErrorState, Skeleton | all | |

## New components needed
| Component | Why | Tag |
|---|---|---|
| StatTile | Summary strip on detail | PROPOSAL |
| ColumnPrefsMenu (show/hide, reorder, resize, reset) | Spec §3.1 asks for it | PROPOSAL |
| DuplicateWarning (matches list + two buttons) | Reused by customers, items, suppliers | PROPOSAL |
