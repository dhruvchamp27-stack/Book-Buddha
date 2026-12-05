# Group 14 — Sales documents

Source: app-flow §5.1–5.5, §6.1–6.4, Part D; rulings S17-4 (app numbers every document), S17-8 (number taken at first save), S17-9 (format INV-001/25-26), S17-13(3), Q12, Q23 (round-off, not built), Q24 (GST per line, not built), R9 (attachments), F (history items). "server.ts" = `book-buddha/src/api/server.ts`. Current prototype = `App.tsx` "Invoice lifecycle" card (`submitInvoice`, `updateInvoice`, `convertQuotation`), "Saved work: Invoices" list, "Sales returns" credit note card, "Reports: Sales returns".

## Group intro

| Id | Screen | Purpose | Backend status |
|---|---|---|---|
| S14.1 | Invoice list | Find, filter and open invoices | partial (list built; no filters, no paid/overdue figures on the row) |
| S14.2 | Invoice editor (new / draft) | Raise an invoice; autosaved draft | partial (header, lines, one tax rate, discount, extra charge; no line discount, round-off, GST per line, deliver-over-time, project tags, custom fields) |
| S14.3 | Invoice view: finalise, pay, cancel, edit guard | Post the invoice, see status, cancel with reversal | partial (finalise, cancel built; edit-after-finalise with version history not built) |
| S14.4 | Quotations (list, editor, convert) | Quote, then convert to an invoice | partial (draft quotation and convert built; Sent/Approved/Rejected/Expired not built) |
| S14.5 | Credit notes (list, editor, finalise, cancel) | Issue credit against an invoice | built |
| S14.6 | Challans (delivery notes) | Delivery documents | not built |
| S14.7 | Recurring invoices | Schedule invoices | built (template CRUD, generate); unpaid-child interlock unverified |
| S14.8 | Document attachments panel (R9) | Attach files to a document | built for INVOICE and CREDIT_NOTE |

Facts that apply to every screen in this group:
- The app numbers every document it creates (S17-4). Screens show a read-only DocumentNumberTag, never a number box. The server refuses a body that contains `number` (server.ts `refuseNumber`). BUILT.
- The number is taken at first save, even as a draft, and an abandoned draft keeps its number (S17-8). BUILT. Format INV-001/25-26 per business, restarts each FY; QUO, CN, PR likewise (S17-9). BUILT.
- Totals: today the server stores the exact figure; the whole-rupee round-off line (Q23) is not built. Screens must be designed for it (amount before rounding, Round off, Total) and marked as waiting. SPEC PRD §5.5, Q23.
- Status words in the code: DRAFT, QUOTATION, FINALIZED, CANCELLED. Paid, Partial and Overdue are worked out (receivables). Label "Issued" vs "Finalised" is OPEN (PRODUCT §11 item 8).
- Customers and items marked Inactive must not be selectable (S18-2, not built).
- Back-dated entries: S11.4 dialog.

---

## S14.1 — Invoice list
> Every invoice of the selected business; where the user finds, filters and opens invoices.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Sales → Invoices | PROPOSAL |
| Route | `/invoices` | PROPOSAL |
| Entry | Sidebar; Dashboard; customer detail Invoices tab (S12.3) | SPEC §5.1 |
| Exit | Row to S14.3; "New invoice" to S14.2 | SPEC §5.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /invoices?businessId=` (server.ts) | built (returns every status, quotations included) | BUILT |
| Paid / outstanding / age | `GET /reports/receivables` | built | BUILT |
| Customer name on row | `GET /customers` join in browser | partial | PROPOSAL |
| Filters, search | in browser | partial | PROPOSAL |
| Bulk Mark paid | repeat `POST /invoices/:id/payments` per invoice | partial | BUILT |
| Excel export | export-routes.ts | groups 20–25 | covered in groups 20–25 |
| Delete (admin only) | none; cancel instead | by design | SPEC §5.5 |
Current prototype: "Saved work — Invoices" is a list of buttons showing number, Cash/Accounts receivable and a status badge (App.tsx). No filters.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Invoices", New invoice (primary), menu: Export, Bulk actions | PageHeader | SPEC §5.1 |
| Filters | Status chips (All, Draft, Issued, Partly paid, Paid, Cancelled, Overdue), date range, customer, search | FilterBar | SPEC §5.1 |
| Table | No., Date, Customer, Total, Outstanding, Due date, Status | DataTable, DocumentNumberTag, MoneyText, StatusChip | SPEC §5.1 |
| Bulk bar | Mark paid (asks date and method once) | Dialog | SPEC §5.1 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Header, empty state "No invoices yet" | shows on empty | SPEC §5.1 |
| 2 | Table from `GET /invoices` with customer names | rows real | BUILT |
| 3 | Status derivation: Paid, Partly paid, Overdue from receivables | chips right | BUILT data |
| 4 | Filters and search | narrow | SPEC §5.1 |
| 5 | Bulk Mark paid | several invoices get a real payment each | SPEC §5.1; BUILT per invoice |
| 6 | Quotations hidden from this list (they live in S14.4) | none in list | PROPOSAL |

### 5. Columns
| Column | Component | Rules | Tag |
|---|---|---|---|
| Number | DocumentNumberTag | read-only | BUILT |
| Date | text | DD/MM/YY | PRD §5.11 |
| Customer | link | | BUILT |
| Total | MoneyText | right-aligned | BUILT |
| Outstanding | MoneyText | from receivables | BUILT |
| Due date | text | red when overdue | SPEC §5.1 |
| Status | StatusChip | Draft, Issued, Partly paid, Paid, Cancelled; Overdue worked out | SPEC §5.1 |
| Before opening | chip | history items marked and excluded from totals | SPEC Q13 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Row click | Opens S14.3 (draft opens S14.2) | none | SPEC |
| Bulk Mark paid | One dialog for date and method; each gets a payment | Toast summary, refusals listed | SPEC §5.1 |
| Export | Excel of the list | file | covered in groups 20–25 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | skeleton | SPEC |
| Empty | "No invoices yet" | SPEC |
| Error | retry | SPEC |
| Cancelled row | grey, number struck | SPEC §5.5 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Empty company | Empty message | visual |
| 2 | Create, finalise, part pay | Chip Partly paid, outstanding right | action |
| 3 | Due date passed, unpaid | Overdue | edge |
| 4 | Cancel an invoice | Row shows Cancelled, number kept | action |
| 5 | Filter by customer and status | Counts right | action |
| 6 | Switch business | List changes | action |
| 7 | Draft row opens editor | yes | action |
| 8 | Totals and outstanding alignment | Right-aligned, same decimals | visual |
| 9 | Sort by date and by number | numbers sort by sequence, not text | edge |
| 10 | 1,000 invoices | Fast paging | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.1 | "Issued" or "Finalised"? | One word everywhere | Issued / Finalised |
| O14.2 | Do quotations show in this list or only S14.4? | Server returns both | separate |
| O14.3 | Bulk "Mark paid" in v1? | Per-invoice calls | include / later |

---

## S14.2 — Invoice editor
> Raise an invoice: pick customer, add lines, review totals, save as draft or issue.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/invoices/new`, `/invoices/:id/edit` (drafts only) | PROPOSAL |
| Entry | New invoice; customer detail; quotation Convert; fair invoicing (groups 20–25); Save and New | SPEC §5.2 |
| Exit | Save (issue) to S14.3; Save as draft to list; Cancel | SPEC §5.2 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create draft (first save takes the number) | `POST /invoices` (server.ts; client may send `id`) | built | BUILT |
| Autosave / update draft | `PUT /invoices/:invoiceId` (drafts and quotations only; `updateDraft`) | built | BUILT |
| Load | `GET /invoices/:invoiceId` | built | BUILT |
| Issue (post) | `POST /invoices/:invoiceId/finalize` | built | BUILT |
| Fields supported | businessId, customerId, paymentAccount CASH or RECEIVABLES, moneyAccount, paymentMode, paymentReference, fairId, buyerName, buyerContact, invoiceDate (defaults to server "today"), dueDate (not before invoice date), discountPaise (not above subtotal), extraChargePaise, notes, paymentTerms, taxType NONE/CGST_SGST/IGST + one rate, lines (itemId?, description, whole quantity, unit price) | built | BUILT |
| Customer-duplicate / item lookups | `GET /customers`, `GET /items` | built | BUILT |
| Short stock refused | on finalise | built | BUILT |
| Line discount, per-line tax (I), round-off (Q23), PO number, project/tags, custom fields, date tokens, MRP on line, internal notes, Deliver over time, per-line stock "Add stock" step | none | not built | OPEN / SPEC |
Current prototype: "Invoice lifecycle" card: read-only invoice number once saved (box to type number removed per S17-13(3) — done in S18 P1), date, due date, discount, extra charge, tax type and rate, notes, buyer name/contact, line editor (saved item, description, qty, price, Remove, Add line), totals strip (Subtotal, Discount, Extra charge, GST, Total), payment account, "Save as quotation" tick.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Title "New invoice" or number tag, status chip, autosave indicator "Saved 10:42", Save (primary), menu: Save and New, Save as draft, Cancel | PageHeader, DocumentNumberTag, StatusChip | SPEC §5.2, §5.3 |
| Top block | Customer (PartyPicker), invoice date, due date (default 30 days, clearable), PO number, project (fair), Deliver now / over time switch | Form | SPEC §5.2 |
| Lines | LineItemsGrid: item, description, qty, price, MRP hint, line discount, tax (after I), amount; Add line; keyboard entry | LineItemsGrid, ItemPicker, MoneyInput | SPEC §5.2 |
| Right | TotalsPanel: Subtotal, discount, extra charges (name + amount), tax, Amount before rounding, Round off, Total | TotalsPanel, MoneyText | SPEC §5.2, PRD §5.5; Q23 waiting |
| Below | Terms/notes (printed), internal notes, custom fields (gear), attachments | Textarea, AttachmentDropzone | SPEC §5.2 |
| Payment | "Paid now" choice: Cash/Bank account and mode, reference | Select | BUILT (`paymentAccount`, money fields) |
| Banners | LockedPeriodBanner, short-stock Alert with "Add stock" | | SPEC §5.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Page frame, customer picker with create-new Sheet | Customer chosen | SPEC §5.2 |
| 2 | LineItemsGrid with item picker (price fills, editable), quantity, amount; keyboard friendly | Lines total correctly | SPEC §5.2; PROTO |
| 3 | TotalsPanel with subtotal, discount, extra charge, tax | Equals server totals | BUILT |
| 4 | DateInput defaults from TodayBadge, due date 30 days | Dates right | SPEC §5.2; S17-13 |
| 5 | Draft saving: first change creates draft via POST (number appears), later changes PUT (debounced) | "Saved" indicator, number tag shows | BUILT; SPEC §5.3 |
| 6 | Leave-warning every time an autosaved draft is unfinalised | Dialog on leaving | SPEC §5.3 |
| 7 | Save (issue): finalise call, handle short stock and back-date confirm | Status Issued | BUILT |
| 8 | Save and New | Fresh editor | SPEC §5.2 |
| 9 | Round-off rows in TotalsPanel | after Q23 | OPEN (not built) |
| 10 | Line discount, tax per line, project tags, custom fields, deliver-over-time | after backend slices | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Invoice number | DocumentNumberTag | read-only, appears at first save | SPEC S17-4/S17-8; BUILT |
| Customer | PartyPicker | required; Inactive hidden | SPEC §5.2; S18-2 |
| Invoice date | DateInput | defaults to the badge date; earlier month = confirm | BUILT; Q12 |
| Due date | DateInput | not before invoice date; 30 days default; may be cleared | SPEC §5.2; BUILT validation |
| Project (fair) | Select | optional; fair host must match customer | BUILT (`fairId`); PROTO filters fairs by customer |
| Buyer name, contact | Input | for fair buyers, on the invoice only | BUILT (S17-2) |
| Item | ItemPicker | optional (custom line allowed) | BUILT |
| Description | Input | required | BUILT |
| Quantity | Input | whole number, at least 1 | BUILT |
| Unit price | MoneyInput | 0 or more | BUILT |
| Discount | MoneyInput | not above subtotal | BUILT |
| Extra charge | MoneyInput | one amount today; spec wants name + amount rows | BUILT; SPEC §5.2 |
| Tax type, rate | Select, Input | None, CGST+SGST, IGST; rate required when taxed | BUILT; per-line tax OPEN (I) |
| Terms/notes | Textarea | printed | BUILT (`paymentTerms`, `notes`) |
| Paid now / on credit | RadioGroup | CASH or RECEIVABLES | BUILT |
| PO number | Input | warns on reuse | SPEC §5.2; not built |
| Deliver now / over time | Switch | defaults from customer Subscription flag | SPEC §5.2; not built (Slice 7) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Type in a field | After a pause the draft is saved | "Saved 10:42" | SPEC §5.3 |
| Save (issue) | Posts; stock and cost move | Toast "INV-004/25-26 issued" | BUILT |
| Short stock | Blocked | Alert with "Add stock" link | SPEC §5.2; BUILT refusal |
| Incomplete line | Save blocked, line highlighted (never dropped silently) | field error | SPEC §5.2 |
| Leave with unfinalised draft | Warning dialog every time | "Number INV-… already used. Continue later from Drafts" | SPEC §5.3 |
| Double-click Save | One invoice | button disabled while saving | PRD §6 |
| Save as quotation toggle | Not in editor; quotations have own screen | | PROPOSAL (PROTO tick removed) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Saving | "Saving…" | SPEC |
| Locked year | banner, read-only | BUILT |
| Back-dated | S11.4 dialog | Q12 |
| Offline server | error, typed content kept | SPEC Part D |
| Opened a finalised invoice by URL | redirect to S14.3 | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Add 2 lines, qty 3 at ₹250 and 1 at ₹100 | Subtotal ₹850 | action |
| 2 | Discount above subtotal | Refused with plain message | error |
| 3 | Tax CGST+SGST at 6% | Tax shown, total right (check by hand) | action |
| 4 | Due date before invoice date | Refused | error |
| 5 | Qty 0 or decimal | Blocked | error |
| 6 | Sell more than stock | Blocked with Add stock | error |
| 7 | Start, close tab, reopen Drafts | Draft kept with its number | edge |
| 8 | Leave the page mid-draft | Warning every time | edge |
| 9 | Date last month | Back-date confirm | edge |
| 10 | Typing a document number anywhere | Not possible | edge |
| 11 | Round-off (after Q23) | ₹1,234.50 shows Round off +0.50, total ₹1,235 | visual |
| 12 | Fair invoice: pick fair of another customer | Not offered | edge |
| 13 | Tab and Enter flow through lines | Fast without mouse | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.4 | Autosave interval and what counts as "first save" (taking the number) | Each draft burns a number (S17-8) | first valid change / explicit Save draft only |
| O14.5 | When are GST per line (I) and round-off (Q23) built before this editor? | Layout depends | build editor after / design now, wire later |
| O14.6 | Extra charges as named rows (spec) vs one amount (server) | Form | extend backend |
| O14.7 | Deliver over time lives in Group 9 (subscriptions, groups 20–25) — hide the switch until then? | Avoid dead control | hide |
| O14.8 | Keyboard shortcut keys (Part E 6) | Accelerators | decide at build |

---

## S14.3 — Invoice view: issue, pay, cancel, edit guard
> A saved invoice: read-only document with status, payments, credit notes and the cancel action.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/invoices/:id` | PROPOSAL |
| Entry | S14.1 row; customer detail; search | SPEC §5.5 |
| Exit | Receive payment (S15.1), New credit note (S14.5), Cancel, Edit guard | SPEC §5.4–5.5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Load | `GET /invoices/:invoiceId` | built | BUILT |
| Issue | `POST /invoices/:invoiceId/finalize` (body: confirmBeforeOpening, confirmBackdatedMonth) | built | BUILT |
| Payments on it | `GET`/`POST /invoices/:invoiceId/payments` | built | BUILT |
| Cancel payment | `POST /payments/:paymentId/cancel` | built | BUILT |
| Cancel invoice | `POST /invoices/:invoiceId/cancel` (refused if payments or applied credits stand; only finalised) | built | BUILT |
| Credit notes on it | `GET /credit-notes?invoiceId=` | built | BUILT |
| Edit after issue, prior version kept | none (`updateDraft` refuses finalised) | not built | SPEC §5.5; OPEN |
| Print / PDF / email | export-routes.ts, email Settings | groups 20–25 | covered in groups 20–25 |
| Journal view (for accountant) | `GET /journal-entries`, `/audit-events?entityId=` | built | BUILT |
Current prototype: after saving, the "Invoice lifecycle" card shows number, status badge, line count; buttons to finalise and cancel; "Record customer payment" card (amount only) for finalised receivable invoices; "Credit note for …" card (App.tsx).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Number tag, StatusChip, customer, buttons: Receive payment, New credit note, menu: Cancel invoice, Print, Duplicate | PageHeader | SPEC §5.4–5.5 |
| Body | Document view (lines, TotalsPanel) | Card, TotalsPanel | PROPOSAL |
| Side/tabs | Payments, Credit notes, Attachments (S14.8), History (AuditTrailPanel) | Tabs | PROPOSAL |
| Banners | Cancelled, Before opening, Locked | Alert, LockedPeriodBanner | SPEC §5.5; Q13 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Read-only document view | Matches editor figures | BUILT |
| 2 | Issue button for drafts (opens S14.2 actions) | Status moves to Issued | BUILT |
| 3 | Payments tab, Receive payment link | Payment shows; outstanding falls | BUILT |
| 4 | CancelWithReversalDialog: plain summary of what reverses (sale, stock back); refused message if payments stand | Cancelled chip, number kept | BUILT; SPEC §5.5 |
| 5 | Edit guard: "Edit" on an issued invoice explains and offers cancel-and-recreate until versioned edit exists | Clear message | SPEC §5.5; OPEN |
| 6 | History tab | events listed | BUILT |

### 5. Fields / columns
| Item | Component | Rules | Tag |
|---|---|---|---|
| Cancel reason | Textarea in dialog | optional; the invoice cancel route takes no reason | PROPOSAL (route has none) |
| Payments table | Date, Amount, Mode, Reference, Cancel | per payment | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Cancel invoice | Reverse entry, stock returns, status Cancelled | Toast "INV-… cancelled; number not reused" | BUILT; SPEC §5.5 |
| Cancel with payments | Refused: cancel the payments first | Alert | BUILT |
| Edit issued invoice | Guard message | Alert | SPEC §5.5; OPEN |
| No "restore" of cancelled | by design | none | fixed rule |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Draft | opens editor | BUILT |
| Issued, Partly paid, Paid | chips | BUILT data |
| Cancelled | read-only, grey, reversal link | SPEC |
| History item (before opening) | banner, no payments after opening date | S17-12 |
| Locked year | cancel refused | BUILT |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Issue an invoice | Sales and receivable up, stock down | action |
| 2 | Cancel an unpaid invoice | Everything reverses; Trial Balance as before | action |
| 3 | Cancel after part payment | Refused with reason | error |
| 4 | Cancel the payment, then invoice | Works | action |
| 5 | Cancel twice | Second refused | error |
| 6 | Try to restore | No button | edge |
| 7 | Cancel in locked year | Refused | error |
| 8 | Cancelled number reused? | Never | edge |
| 9 | Audit entries for issue and cancel | Both present | action |
| 10 | Wording: no debit/credit | Plain | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.9 | Edit of issued invoices with prior version kept (spec §5.5) is not built | Common request | build / cancel-and-recreate only |
| O14.10 | Cancel reason for invoices (payments have one) | Audit clarity | add field to route |

---

## S14.4 — Quotations (list, editor, convert)
> Quotes that can be turned into invoices; numbered QUO-… by the app.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Sales → Quotations | PROPOSAL |
| Route | `/quotations`, `/quotations/new`, `/quotations/:id` | PROPOSAL |
| Entry | Sidebar; customer detail Quotations tab | SPEC §6.1 |
| Exit | Convert to invoice opens S14.3 on the new invoice | SPEC §6.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /quotations` (status QUOTATION, number QUO-… app-given) | built | BUILT |
| List | `GET /invoices?businessId=` filtered to status QUOTATION | partial | BUILT |
| Edit | `PUT /invoices/:id` (a quotation stays a quotation) | built | BUILT |
| Convert | `POST /quotations/:quotationId/convert` (once only; links both ways; new INV number) | built | BUILT (S17-4, S17-8) |
| Statuses Sent, Approved, Rejected, Expired; Send; export | none | not built | SPEC §6.1; OPEN |
| Carry terms option, custom fields | none | not built | OPEN |
Current prototype: "Save as quotation" tick in the invoice form and a Convert button (`convertQuotation`); quotations appear in the same list as invoices.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| List | No., Date, Customer, Total, Valid until, Status | DataTable | SPEC §6.1 |
| Editor | Same as S14.2 without payment and finalise | LineItemsGrid, TotalsPanel | SPEC §6.1 |
| View | Convert to invoice (primary), Send, Export; link "Open invoice INV-…" after conversion | PageHeader | SPEC §6.1; S17-4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List with Draft and Converted | real rows | BUILT |
| 2 | Editor reusing S14.2 in quotation mode | QUO number at first save | BUILT |
| 3 | Convert with confirm dialog; handle "already converted" | Invoice created, link shown both ways | BUILT |
| 4 | Sent / Approved / Rejected / Expired, valid-until | after backend | OPEN |

### 5. Fields
As S14.2, plus Valid until (DateInput, not built) and status. QUOTATION documents post nothing. SPEC §6.1.

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Convert | New draft invoice with copied lines, own date; both linked | Toast, opens invoice | BUILT |
| Convert again | Refused "already converted" | Alert | BUILT |
| Convert failure | Nothing double-posted | Retry | SPEC §6.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Converted | chip with invoice link | BUILT (`convertedInvoiceId`) |
| Expired | worked out from valid-until | SPEC; not built |
| Empty | "No quotations yet" | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Create quotation | QUO number, posts nothing (Trial Balance unchanged) | action |
| 2 | Convert | New invoice, lines equal, new INV number | action |
| 3 | Convert twice | Refused | error |
| 4 | Edit a converted quotation | check what is allowed | edge |
| 5 | Open link both ways | Works | action |
| 6 | Quotation with stock short | Allowed (no posting) | edge |
| 7 | Quote for Inactive customer | Not selectable | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.11 | Build Sent/Approved/Rejected/Expired now? | Spec lists them; code has two | later slice |
| O14.12 | Custom-fields gear on quotations (Part E 3) | not confirmed | decide |

---

## S14.5 — Credit notes
> Credit for returned goods against an invoice; visually unlike an invoice. Applying or refunding the credit is in S15.4.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Sales → Credit notes | PROPOSAL |
| Route | `/credit-notes`, `/credit-notes/new?invoice=`, `/credit-notes/:id` | PROPOSAL |
| Entry | Invoice view "New credit note"; list | SPEC §6.2 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create draft (against one invoice, lines up to returnable quantity) | `POST /credit-notes` {invoiceId, reason, noteDate?, lines} | built | BUILT |
| List, filter by invoice/status | `GET /credit-notes?invoiceId=&status=` | built | BUILT |
| Detail | `GET /credit-notes/:creditNoteId` | built | BUILT |
| Finalise | `POST /credit-notes/:creditNoteId/finalize` (confirmBackdatedMonth) | built | BUILT |
| Balance | `GET /credit-notes/:creditNoteId/balance` | built | BUILT |
| Cancel | `POST /credit-notes/:creditNoteId/cancel` (newest first) | built | BUILT |
| Refund, apply | see S15.4 | built | BUILT |
| Report | `GET /reports/credit-notes`, `/reports/sales-returns` | built | BUILT |
Current prototype: "Sales returns" card under a finalised invoice: reason, line table (description, price, returnable, return qty), return value, "Save draft credit note", table with finalise buttons (`submitCreditNote`, `finalizeCreditNote`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | CN number tag, "CREDIT NOTE" banner in a distinct colour | PageHeader, StatusChip | SPEC §6.2; DESIGN §8 |
| Body | Invoice reference, reason, lines with returnable quantity, totals | LineItemsGrid, TotalsPanel | PROTO |
| Side | Credit balance, "Apply to invoice", "Refund" | Card | SPEC §6.2; BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List | rows real | BUILT |
| 2 | Editor from an invoice, return qty not above returnable | over-return refused | PROTO; BUILT |
| 3 | Finalise with back-date confirm | Status Issued | BUILT |
| 4 | Cancel with CancelWithReversalDialog | Reversed | BUILT |
| 5 | Credit balance box | matches `/balance` | BUILT |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Credit note no. | DocumentNumberTag | CN-…, app-given | S17-9 |
| Invoice | read-only link | required | BUILT |
| Reason | Input | required | BUILT |
| Date | DateInput | optional; defaults to today; earlier month = confirm | BUILT |
| Lines | LineItemsGrid | qty up to returnable; price from invoice | PROTO |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save draft | numbered at first save | Toast | BUILT |
| Finalise | Posts return, stock back | Toast | BUILT |
| Cancel | Reverses | Toast | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Draft / Issued / Cancelled | chips | BUILT |
| Invoice before opening date | refused ("use the opening balance") | S17-12(2) |
| Empty | "No credit notes yet" | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Return 1 of 3 copies | CN total = 1 x price (+ tax) | action |
| 2 | Return more than sold | Refused | error |
| 3 | Finalise | Stock up, sales down | action |
| 4 | Cancel | Undone | action |
| 5 | Credit note on a cancelled invoice | check refusal | edge |
| 6 | Look and colour differ from an invoice | Clearly different | visual |
| 7 | Apply and refund combined cannot exceed balance | see S15.4 | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.13 | Standalone credit note not tied to one invoice? Backend always needs an invoice | Spec text is general | keep invoice-based |
| O14.14 | Credit-note date field: "real document date" missing in the older design (S8-4) | check | confirm |

---

## S14.6 — Challans (delivery notes)
> Delivery documents; linked ones post a delivery against a subscription invoice, standalone ones post nothing.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Sales → Challans | PROPOSAL |
| Route | `/challans` | PROPOSAL |
| Entry | Sidebar; subscription invoice | SPEC §6.3 |

### 2. Backend reality
| Need | Route | Status | Tag |
|---|---|---|---|
| Any challan route or table | none in `src/api` or `src` (no match for "challan") | not built | OPEN |
Current prototype: none.

### 3. Layout (design only)
| Region | Contents | Components | Tag |
|---|---|---|---|
| List | No., Date, Customer, Type badge (Linked / Standalone), Delivered vs pending | DataTable, StatusChip | SPEC §6.3 |
| Editor | Choose Linked or Standalone; lines; cannot exceed invoice quantities | LineItemsGrid | SPEC §6.3 |
| Print | Shipping address, no prices or totals | PROPOSAL (print template) | SPEC §6.3 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Backend slice for challans (depends on subscriptions, Slice 7) | tests | OPEN |
| 2 | List and editor | after backend | OPEN |
| 3 | Print without prices | check | SPEC §6.3 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Type | RadioGroup | Linked or Standalone | SPEC §6.3 |
| Linked invoice | Combobox | subscription invoices only | SPEC §6.3 |
| Lines, quantity | LineItemsGrid | cannot over-deliver | SPEC §6.3 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Finalise linked challan | Recognises revenue and cost | Toast | SPEC §6.3, §9 |
| Standalone | posts nothing | badge | SPEC §6.3 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Not built | Screen hidden from menu until backend exists | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Standalone challan | Books unchanged | action |
| 2 | Linked, deliver 2 of 5 | 3 pending | action |
| 3 | Deliver 6 of 5 | Refused | error |
| 4 | Print | No prices | visual |
| 5 | Cancel a linked challan | reverses (rule to decide) | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.15 | Build challans in v1? Tied to subscription settlement (§9, Part E 5) | Large unbuilt area | later slice |

---

## S14.7 — Recurring invoices
> A schedule that creates invoices automatically.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Sales → Recurring | PROPOSAL |
| Route | `/recurring` | PROPOSAL |
| Entry | Sidebar; "Make recurring" on an invoice; Dashboard "due soon" | SPEC §6.4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create template | `POST /recurring-invoices` {businessId, customerId, paymentAccount, lines, frequency WEEKLY/MONTHLY/QUARTERLY/YEARLY, intervalCount, startDate, nextRunDate?, endDate?, tax, discount, notes...} | built | BUILT |
| List, detail | `GET /recurring-invoices?businessId=&active=`, `GET /recurring-invoices/:templateId` | built | BUILT |
| Pause / change next run | `PATCH /recurring-invoices/:templateId` {active?, nextRunDate?} | built | BUILT |
| Stop | `POST /recurring-invoices/:templateId/deactivate` | built | BUILT |
| Run due ones | `POST /recurring-invoices/generate` {asOfDate?} | built | BUILT |
| Upcoming | `GET /reports/upcoming-recurring-invoices` | built | BUILT |
| Skip when earlier child still unpaid; date tokens in line text | not found | unverified / not built | OPEN |
| Half-yearly | via MONTHLY with intervalCount 6 | built (indirect) | BUILT; PROPOSAL (UI wording) |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| List | Customer, Every, Next run, End, Status | DataTable | SPEC §6.4 |
| Editor | Same lines/header as S14.2 plus schedule block | LineItemsGrid, Select, DateInput | BUILT |
| Detail | Generated invoices, Pause, Stop, "Run now" | Tabs | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List | rows real | BUILT |
| 2 | Template editor with plain schedule words ("Every 3 months, from 1/4/26, until…") | Saved | BUILT |
| 3 | Pause, stop, change next run | persists | BUILT |
| 4 | "Run due now" with result list | invoices created | BUILT |
| 5 | Unpaid-child interlock message | after backend check | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Frequency + interval | Select + Input | Weekly, Monthly, Quarterly, Yearly; interval at least 1 | BUILT |
| Start, next run, end | DateInput | next run defaults to start | BUILT |
| Customer, lines, tax | as invoice | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Run now | Creates due invoices, moves next date | "3 invoices created" | BUILT |
| Pause | inactive | chip | BUILT |
| Skipped by interlock | message | Alert | SPEC §6.4; OPEN |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No recurring invoices" | SPEC |
| Ended | chip | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Monthly from today, run with date +1 month | One invoice | action |
| 2 | Run again same date | No duplicate | edge |
| 3 | Pause then run | Nothing | action |
| 4 | End date passed | Stops | edge |
| 5 | Previous invoice unpaid | Skipped with message (spec) | edge |
| 6 | Generated invoice status/number | App number, draft or issued (check) | edge |
| 7 | Date tokens in text | Resolve on save (spec) | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.16 | Do generated invoices come out as drafts or issued? | Affects workflow | verify code, then decide |
| O14.17 | Unpaid-child interlock and date tokens: build in this slice? | Spec rule | yes |

---

## S14.8 — Document attachments panel (R9)
> Add, view and remove files on a document (invoice, credit note; also customers, bills, expenses, suppliers, fairs).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Location | Tab or side panel inside S14.3, S14.5, S12.3 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /attachments?entityType=&entityId=` (attachment-routes.ts) | built | BUILT |
| Upload | `POST /attachments` | built | BUILT |
| Metadata | `GET /attachments/:id` | built | BUILT |
| Download | `GET /attachments/:id/content` | built | BUILT |
| Remove | `DELETE /attachments/:id` | built | BUILT |
| Entity types | INVOICE, CREDIT_NOTE, PURCHASE_BILL, EXPENSE, CUSTOMER, SUPPLIER, FAIR (`ATTACHMENT_ENTITY_TYPES`) | built | BUILT |
| Size limit | 10 MiB default | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dropzone | "Drop a file or choose" | AttachmentDropzone | BUILT |
| List | File name, size, added, Download, Remove | Table | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List + download | files open | BUILT |
| 2 | Upload with type/size message | file listed | BUILT |
| 3 | Remove with confirm; allowed on cancelled documents? | decide | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| File | AttachmentDropzone | allowed types only, size under 10 MiB | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Upload | Stores file beside database | Toast | BUILT |
| Remove | Deleted file and row (audit event assumed) | ConfirmDialog | BUILT; OPEN (hard delete vs keep for audit) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No files yet" | PROPOSAL |
| Too big / wrong type | plain refusal | BUILT |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Upload PDF | Listed, opens | action |
| 2 | Upload 11 MB | Refused | error |
| 3 | Upload .exe | Refused | error |
| 4 | Remove | Gone | action |
| 5 | Quotation attachments | Same entity type INVOICE | edge |
| 6 | Back up and restore keeps files | Yes (folder beside DB) | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O14.18 | May attachments on issued or cancelled documents be removed? | Audit trail | allow with audit / lock after issue |

---

## Components used
| Component | Screens | Variant |
|---|---|---|
| PageHeader, DataTable, FilterBar, StatusChip, DocumentNumberTag | S14.1, S14.4, S14.5, S14.6, S14.7 | |
| LineItemsGrid, ItemPicker, PartyPicker, TotalsPanel | S14.2, S14.4, S14.5, S14.7 | credit-note variant limits quantity to returnable |
| MoneyInput, MoneyText, DateInput | all | |
| BackdateConfirm, LockedPeriodBanner | S14.2, S14.3, S14.5 | |
| CancelWithReversalDialog | S14.3, S14.5 | |
| AuditTrailPanel, Tabs | S14.3 | |
| AttachmentDropzone | S14.8, S14.2 | |
| ConfirmDialog, AlertDialog | S14.4 convert, S14.8 | |
| EmptyState, ErrorState, LoadingState | all | |

## New components needed
| Component | Why | Tag |
|---|---|---|
| DraftIndicator (autosave status + leave warning) | S14.2 needs "Saved 10:42" and the every-time warning | PROPOSAL |
| DocumentView (read-only printable layout) | S14.3, S14.4, S14.5 | PROPOSAL |
| ScheduleField (plain-words recurrence) | S14.7 | PROPOSAL |
