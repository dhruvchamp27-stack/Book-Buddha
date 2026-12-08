# UI plan B: upcoming phases, QBO research and blueprints (8 Dec 2026)

Research-backed plan for every screen still to build (Phases 4 to 11; Phase 12 is proof only). Branch `Prototype`. This file is a plan: no code is changed, nothing is installed, nothing is committed. Sources: R3 (QBO for Phases 4 to 5), R4 (QBO for Phases 6 to 11), R5 (requirements and backend routes for Phases 4 to 5), the Master build plan Parts 1 and 2, `context/design/UI-BUILD-GUIDE.md` (the Guide) and the 8 Dec side-panel plan.

## 0. Summary and how to read

**Summary.** Phase 4 (Sell) and Phase 5 (Get paid) are planned screen by screen below, with a wireframe, the backend routes each screen needs, and the October figures that prove it. The biggest blocker is simple: **the API returns no document totals** (no subtotal, GST lines, total, paid or balance), so the invoice editor, invoice view and credit-note editor cannot show money without browser arithmetic, which is forbidden. That needs backend ask **N-1** first (section 6). Everything else in Phase 4 can start now; the parts of Phase 5 that depend on Batch A slice 3 are planned but marked BLOCKED. Phases 6 to 11 get shorter blueprints (section 4).

**Evidence labels (kept exactly from the research; never upgraded).**

| Label | Meaning |
|---|---|
| VERIFIED-NOTES | Seen live by the team earlier and written in `context/design/qbo-review/` (N3 = invoices and sales documents, N4 = money in, N06, N07, N-SH as in R4; R4 writes this as NOTES) |
| DOC | Intuit public help page (paraphrased; URLs in R3 section 12 and R4 section 0) |
| INFERRED | Our reasoning from patterns; not seen in QBO |
| V | Backend fact verified in code by R5 (file and line in R5) |
| OUR PLAN | Our own earlier reports and rulings (S17-4, S26-2 and so on) |
| GAP-LIVE | Not seen live yet; needs a human-passed CAPTCHA on the QBO test drive |

R3 opened QBO live for nothing (the test drive showed a CAPTCHA, so the browser was stopped). R4 opened nothing. So no row below is "verified live" by this research.

**QBO is a benchmark, not a template.** We study its density and behaviour; we do not copy branding, layout, icons or wording (Guide section 0).

**Our overrides, applied everywhere.**

| Rule | Book Buddha way |
|---|---|
| Money | Rupee sign with Indian grouping (12,34,567.50); negatives in brackets; the word "Credit" beside a customer-credit balance; tabular figures right-aligned; shown only through `lib/format.ts` `formatRupees`; typed in `AmountBox` and parsed with `parseRupees` to integer paise |
| Dates | Entry DD/MM/YY (T = today, M = start of month, Guide section 7); shown as 15 Apr 2026 (`formatDate`); "today" is the app's today from `/settings/today`, never the PC clock |
| Rows | 36px rows (Dhruv's call; Guide section 6 says 40 default and 32 compact, see Q20) |
| Screen size | Desktop only, light only; tested at 1280 and 1024 wide |
| Accessibility | WCAG 2.2 AA; never colour alone; Esc closes overlays and focus returns to the trigger |
| Accounting | Nothing posted is edited or deleted: cancel with reversal. No Delete anywhere. Every document gets an app number (INV-001/25-26, QUO-, CN-); no box to type a number (S17-4); the number is taken at first save (S17-8) |
| Wording | Plain English; no debit/credit words on everyday screens; sentence case; no strikethrough on cancelled rows (Guide section 6, Dhruv 5 Dec; this overrides R3's "number struck") |

**Corrections to the inputs.** (1) R4 says Excel and PDF report export "waits on Q16". That is wrong: Q16 (.xlsx and PDF for 9 reports) is built (`book-buddha/src/api/export-routes.ts`). Export is built for reports. Invoice and credit-note PDF is NOT built (R5 N-2). (2) Older frontend-report files 14 and 15 still say per-line tax, round-off and the payments list are "not built"; they are built (R5 headline 2, V).

**Design calls made by the orchestrator (Dhruv, S41-4: "You (Opus) decide the standards ... and other design details").** Each is the plan unless Dhruv changes it.

| # | Call | Status |
|---|---|---|
| 1 | One shared full-page `DocumentEditor` for invoice, quotation and credit note (the line grid needs width) | my call (S41-4), say if you want it changed |
| 2 | Invoice view = full page, document left, right rail (status, balance due, actions), tabs Payments / Credit notes / Attachments / History | my call (S41-4), say if you want it changed |
| 3 | Receive payment for ONE invoice opens as the right-hand side panel (Sheet about 720px); Refund and Apply credit now are side panels too; plain confirms are dialogs | my call (S41-4), say if you want it changed |
| 4 | One shared `PostingConfirm` dialog (back-dated month and before-opening, two checkboxes, S28-1 B1) on every posting screen | my call (S41-4), say if you want it changed |
| 5 | Status words Draft, Issued, Partly paid, Paid, Cancelled; Overdue is a due note beside the status | my call (S41-4), say if you want it changed |
| 6 | Explicit "Save draft" (no autosave before first save, S17-8), leave-warning, double-click-safe submit | my call (S41-4), say if you want it changed |
| 7 | Print in Phase 4 = a print stylesheet of the view page; real PDF later with B-7 and N-2 | my call (S41-4), say if you want it changed |
| 8 | Phase 5 parts that need slice 3 are planned but BLOCKED until slice 3 lands | my call (S41-4), say if you want it changed |

---

## 1. Upcoming phases and screens

Skills key. **Base** = Impeccable + UI UX Pro Max + Unslop + `design:ux-copy` (Master plan G6, every screen). **A11Y** = `design:accessibility-review`. **DV** = `dataviz` (before any chart). **CM** = Cube Motion (only at build time, after asking, Guide section 12). Backend status: V = verified route, MISSING = ask in section 6.

| Upcoming Phase | Module | Screen | QBO Reference | Recommended Presentation | Required Components | Applicable Skills | Implementation Considerations |
|---|---|---|---|---|---|---|---|
| 4 Sell | Invoices | P4-01 Invoice list completion (pilot built) | Money bar with clickable segments, status filter, row action swaps by state, 50px rows (VERIFIED-NOTES N3); no customer filter or search (VERIFIED-NOTES N3) | Keep pilot page. Wire the stubbed row actions (View, Continue editing, Receive payment, Cancel, Print, See payments). Row action by state: draft = Continue, issued or partly paid = Receive payment, paid = View. Overdue as a due note | StatusChip (extend), DueNote, RowMenu, MoneyTiles, DataTable | Base | Amount, Balance due, tiles need B-3 (list amounts) and `/invoices/summary` (404 today, V). Filters are done in the browser (V) |
| 4 Sell | Invoices | P4-02 Invoice editor, new and edit draft | Full-screen editor, number hidden until first save, date today and due +30 days, sticky footer, collapsible header (VERIFIED-NOTES N3, N4); per-line tax is a US-style tick (VERIFIED-NOTES N3) | Shared `DocumentEditor` page (call 1): sticky header, party and dates block, line grid, totals right, notes, sticky action bar. Per-line GST percent, not a tick | DocumentEditor, DocumentHeader, PartyPicker, DateInput, LineItemsGrid, TotalsPanel, PaymentBlock, NotesBlock, StickyActionBar, LeaveGuard | Base + A11Y | Needs N-1 for totals. Number from first save (V). Item default GST = B-19 (MISSING); manual per-line rate works (V) |
| 4 Sell | Invoices | P4-03 Fair invoice mode | Projects tag documents per line (DOC D4, from R4); nothing in R3 | Same editor with the Fair field set; customer locks to the fair's host customer; buyer name and contact captured on the invoice | DocumentEditor, FairPicker, PartyPicker (locked) | Base | Server refuses a non-host customer (V). `GET /fairs` returns `hostCustomerId` (V). Buyer fields `buyerName`, `buyerContact` (V) |
| 4 Sell | Invoices | P4-04 Invoice view (issued) | Status timeline in a right drawer, More actions in footer (VERIFIED-NOTES N3); PDF view with Overdue badge (VERIFIED-NOTES N3) | Full page (call 2): document left, right rail (status, balance due, Receive payment, New credit note, Cancel, Print), tabs Payments / Credit notes / Attachments / History | DocumentView, DocumentRail, Tabs, AuditTrailPanel, CancelWithReversalDialog | Base + A11Y | Balance, paid and totals need N-1. No edit after issue (V); guard text "Cancel and create again" (Q13). Cancel has no reason field today (N-4) |
| 4 Sell | Invoices | P4-05 Attachments (editor and view tab) | Dropzone with size limit and "Show existing" (VERIFIED-NOTES N3, N4) | Dropzone in the editor; Attachments tab on the view; list with Download and Remove (confirm). No "Show existing" library | AttachmentDropzone, AttachmentList, ConfirmDialog | Base | 5 routes built, base64 JSON, 10 MiB (V). Hard delete (V); allowed on issued with audit (Q12). First upload on an unsaved doc forces the first save |
| 4 Sell | Invoices | P4-06 Print (print stylesheet) | PDF view shows badge (VERIFIED-NOTES N3); PAID stamp on print INFERRED | `@media print` of the view page: flat PAID or CANCELLED mark, no shadows, no rail (call 7) | DocumentView, print.css | Base | No invoice PDF route (N-2); company address and logo missing (B-7). Row menu keeps "Download PDF" as Coming soon |
| 4 Sell | Quotations | P4-07 Quotations list | Estimates sit in the same sales list; own statuses Pending, Accepted, Rejected, Closed, Converted (DOC) | Own screen `/quotations`: Draft and Converted only for now. Link to the converted invoice | DataTable, StatusChip, FilterBar | Base | No list route; reuse `GET /invoices` and filter `status === QUOTATION` in the browser (V); ask N-5 (low). Sent, Accepted, Expired not built (Q10) |
| 4 Sell | Quotations | P4-08 Quotation editor | Same layout as invoice (INFERRED) | `DocumentEditor` in quotation mode: no payment block, no stock check, a distinct colour band and the title QUOTATION | DocumentEditor (mode) | Base | `POST /quotations`, `PUT /invoices/:id` (V). No valid-until field today (Q10) |
| 4 Sell | Quotations | P4-09 Convert to invoice | Action menu, estimate usually Accepted first, then editable invoice (DOC) | Confirm dialog "Create invoice from QUO-003/25-26?" then open the NEW draft invoice. A second try says "already converted" with a link | ConfirmDialog, ConvertedLink | Base | `POST /quotations/:id/convert`, no body (V). Date set to today; Corner: 10 Mar quote converted 2 Apr is `INV-001/26-27` (V, Testing.md S25) |
| 4 Sell | Credit notes | P4-10 Credit notes list | Credit memos are in the sales list (VERIFIED-NOTES N4) | List `/credit-notes` with status chips Draft, Issued, Used up, Cancelled (OUR PLAN); colour marker is the lotus tint | DataTable, StatusChip (credit variant) | Base | `GET /credit-notes?invoiceId&status` only (V). `customerId` filter = N-3. Amounts in rows unverified (INFERRED) |
| 4 Sell | Credit notes | P4-11 Credit note editor (against an invoice) | Full-screen dialog, same grid and totals, auto-apply banner (VERIFIED-NOTES N4) | `DocumentEditor` in credit-note mode: invoice link, required reason, return-quantity-capped lines, distinct band and title CREDIT NOTE. No silent auto-apply | DocumentEditor (mode), LineItemsGrid (return variant), CreditBalanceCard | Base + A11Y | `POST /credit-notes`, finalize with both confirms (V). Party-level note and "no GST change" lines = slice 3 (BLOCKED) |
| 4 Sell | Credit notes | P4-12 Credit note view and balance | Credit applied on Receive payment or auto (DOC) | View page like invoice view; `CreditBalanceCard` shows refundable, discharged, outstanding; actions Refund, Use on invoice, Cancel | DocumentView, CreditBalanceCard, Tabs | Base | `GET /credit-notes/:id/balance` (V). Note never moves cash (S25-2, fixed) |
| 4 Sell | Credit notes | P4-13 Return and refund now (paid-at-once sale) | Refund receipt is a separate form (GAP-LIVE; DOC says use it for items) | ONE action on a cash invoice: side panel with lines, reason, note date (required), refund account (always picked, never suggested), mode, reference | ReturnRefundPanel (Sheet), LineSelectTable, PostingConfirm | Base + A11Y | `POST /credit-notes/return-and-refund` all or nothing (V). Only offered on paid-at-once documents (S26-7, OUR PLAN) |
| 4 Sell | Recurring | P4-14 Recurring templates list | Settings list of templates, three types (DOC) | `/recurring`: status Active, Paused, Ended; next run; Pause, Stop (no Delete); "Run due now" | DataTable, StatusChip, RowMenu | Base | `GET /recurring-invoices`, PATCH `{active, nextRunDate}` (V); edit template body = N-6 (low) |
| 4 Sell | Recurring | P4-15 Recurring template editor | Name, interval, start, end, create-in-advance (DOC); editor visuals GAP-LIVE | Invoice header and lines (editor in template mode) plus `ScheduleField` with a live sentence and next 3 dates | DocumentEditor (mode), ScheduleField | Base | `POST /recurring-invoices` (V). Half-yearly = every 6 months (V). Generated invoices are DRAFTS (V) |
| 4 Sell | Recurring | P4-16 Run due now (result) | Runs in the background in QBO (DOC) | Button on list; result list "3 created, 1 failed" with links to the drafts | ResultList | Base | `POST /recurring-invoices/generate` returns `{invoices, failures}` (V). No unpaid-child skip (Q11) |
| 5 Get paid | Payments | P5-01 Receive payment (one invoice) | Full-screen modal, big Amount received, outstanding table, Deposit to, Reference (VERIFIED-NOTES N4); no discount field (OUR PLAN S26-2) | Side panel about 720px (call 3) opened from invoice view, list row menu and customer page; amount prefilled with balance due; date, method, received into, reference | ReceivePaymentPanel (Sheet), AmountBox, Select, PostingConfirm | Base + A11Y | `POST /invoices/:id/payments` (V). Settlement discount fields vanish in slice 3: do not build them (Q4) |
| 5 Get paid | Payments | P5-02 Allocation across invoices | Tick fills balance, Payment cell, Apply oldest first (VERIFIED-NOTES N4) | HIDDEN in v1 (Q5). Customer-page "Receive payment" first asks "Which invoice?" | InvoicePickerStep | Base | No route (B-9, V). A loop of single calls is not atomic |
| 5 Get paid | Payments | P5-03 Overpayment, guarded | Excess kept as unapplied credit (DOC) | Until BF-5: amount above balance is blocked with the server message; no "keep as credit" prompt (Q6) | FieldError | Base | Refused by server today (V). Built after slice 3: show excess, ask, tell service advance from ordinary credit |
| 5 Get paid | Payments | P5-04 Discount as a credit note (BLOCKED) | No discount field; discount = credit memo applied (OUR PLAN S26-2) | After slice 3: "Add a discount note" link creates a Discount credit note applied together | DiscountNoteDialog | Base | BLOCKED on slice 3 (Q4) |
| 5 Get paid | Payments | P5-05 Cancel a receipt | Void or delete, payment becomes credit (DOC); QBO risk we avoid | `CancelWithReversalDialog` with plain summary, optional reason; row greyed, "Cancelled" chip, no Delete | CancelWithReversalDialog, ReversalSummary | Base + A11Y | `POST /payments/:id/cancel` (V). Refused on a bank line or inactive customer (V). Reversal dated today |
| 5 Get paid | Payments | P5-06 Payments list | Unified sales list with Type column (VERIFIED-NOTES N4) | `/payments`: date, document, customer, amount, account, status (Received, Cancelled); opening-balance receipts marked and not cancellable here | DataTable, StatusChip | Base | `GET /payments?companyId&kind` (V); no mode or reference in the row (low ask) |
| 5 Get paid | Customer credits | P5-07 Customer credits panel | Credits listed on Receive payment (DOC) | `CreditBalanceCard` on the customer page: notes and opening credits, amount left, Use and Refund buttons | CreditBalanceCard, DataTable | Base | No "all credits of customer" route (N-3, MISSING). Interim: per-note balance routes (V) |
| 5 Get paid | Customer credits | P5-08 Use credit on an invoice | Tick credit, type in Payment column, or auto-apply (DOC) | Side panel "Use credit": pick invoice of same customer, amount, date | ApplyCreditPanel (Sheet) | Base | `POST /credit-notes/:id/applications` (V); opening credit twin (V) |
| 5 Get paid | Customer credits | P5-09 Undo a credit use and "Apply credit now" | Remove the linked credit by deleting (DOC); we use reversal | Undo (dialog, date required), then offer "Apply credit now" (B3-F2) opening the same panel | ConfirmDialog, ApplyCreditPanel | Base | `POST /credit-note-applications/:id/undo {reversedOn}` (V) |
| 5 Get paid | Customer credits | P5-10 Party-level credit note (BLOCKED) | Credit memo is customer-level, invoice optional (VERIFIED-NOTES N4) | Credit-note editor with the invoice optional | InvoiceLinkPicker | Base | BLOCKED on slice 3 (O14.13) |
| 5 Get paid | Refunds | P5-11 Refund from a credit note | Refund receipt form (GAP-LIVE; DOC for the credit-memo route) | Side panel "Refund Rs X from CN-003": amount (max left), date (required), paid from (always picked), mode, reference | RefundPanel (Sheet) | Base + A11Y | `POST /credit-notes/:id/refunds` (V); opening-credit twin (V). Bank-line refund = slice 4 (Phase 7) |
| 5 Get paid | Refunds | P5-12 Cancel a refund | None (INFERRED) | Dialog; credit becomes open again; refund row greys | CancelWithReversalDialog | Base | `POST /credit-note-refunds/:id/cancel` (V) |
| 5 Get paid | Statements | P5-13 Customer statement link | Statement types and batch (DOC) | "View statement" on invoice view, payments and customer page: opens the Phase 9 viewer for that customer. Phase 5 builds the link only | LinkButton | Base | `GET /reports/customer-statement` (V); no date range |
| 6 Buy and pay | Suppliers | P6-01 Supplier list | Mirror invoice list (INFERRED; VERIFIED-NOTES N-DR section 3) | Search, Active filter, 36px table, "New supplier" side panel (built pattern) | DataTable, SidePanel, MoneyBar | Base | Built (R4). No get-by-id route |
| 6 Buy and pay | Suppliers | P6-02 Supplier detail and statement | Report hub category (VERIFIED-NOTES N07 section 2) | Tabs Bills, Expenses, Payments, Statement, Files | Tabs, ReportViewer, AttachmentDropzone | Base | Partial; Supplier Balance Detail not buildable yet (R4) |
| 6 Buy and pay | Bills | P6-03 Bills list | Status filter, row action by status (VERIFIED-NOTES N-DR section 3) | Tabs All, Draft, Unpaid, Overdue, Paid, Cancelled; Pay or View row action | DataTable, CountTabs | Base | Built (R4); add supplier and search filters |
| 6 Buy and pay | Bills | P6-04 Bill editor | Collapsible header, number hidden until save (VERIFIED-NOTES N-DR section 3) | Shared `DocumentEditor` (bill mode) | DocumentEditor, LineItemsGrid | Base + A11Y | No draft-edit route: edit = cancel and recreate (R4) |
| 6 Buy and pay | Bills | P6-05 OCR draft from a scanned bill | No QBO source found (INFERRED) | Split view, proposed fields with "Check this" marks, nothing saved until Save as draft | SplitPane, FieldHint, ImageViewer | Base + A11Y | OCR routes exist; response shape unknown (R4 open item 1) |
| 6 Buy and pay | Bills | P6-06 Bill detail | Read-only plus status timeline drawer (VERIFIED-NOTES N-DR section 3) | Read-only document plus Activity panel; Pay, Cancel, Attach, Print | StatusTimeline, AuditTrailPanel | Base | Built (R4) |
| 6 Buy and pay | Expenses | P6-07 Expenses list and editor | Per-line project tag (DOC D4) | One-screen form: payee, date, category, amount, GST, paid from, fair, receipt | DataTable, CategorySelect | Base | Built, create only (R4) |
| 6 Buy and pay | Returns | P6-08 Purchase return (debit note) | Vendor credit is its own document (DOC D1) | "New return" from a bill: tick lines, preview "reduces what you owe by Rs X" | LineSelectTable, PreviewCallout | Base | Built (R4) |
| 6 Buy and pay | Pay | P6-09 Pay supplier | Credit applied inside pay screen (DOC D1) | Allocation table designed, single-row shipped | AllocationTable | Base + A11Y | One bill or expense per payment today (R4); overpayment to credit has no backend |
| 6 Buy and pay | Credits | P6-10 Supplier credits use, undo, opening credits | DOC D1 | Credit chip, Use on bill, Undo | CreditChip, UseCreditDialog | Base | Routes exist (R4) |
| 6 Buy and pay | Payables | P6-11 Payables and ageing | VERIFIED-NOTES N07 sections 2 to 3 | ReportViewer with buckets Current, 1 to 30, 31 to 60, 61 to 90, 90+ | ReportViewer, AgeingTable | Base | Built (R4) |
| 7 Bank | Accounts | P7-01 Bank accounts | Account cards, bank vs books, to-review badge (VERIFIED-NOTES N06 section 2) | Cards "In the statement" vs "In your books", "N to review" | AccountCard, CountBadge | Base | Built (R4) |
| 7 Bank | Accounts | P7-02 Account register | 2-line rows, tick column, running balance (VERIFIED-NOTES N06 section 5) | Single 36px row, type chip, running balance | RegisterGrid | Base + A11Y | Built; our 36px rule overrides QBO's 2 lines |
| 7 Bank | Import | P7-03 Statement import | Upload modal unverified (INFERRED) | Wizard: upload, map columns, preview, import | ImportWizard, ColumnMapper | Base | Built; 20 MB limit (R4) |
| 7 Bank | Review | P7-04 For review queue | Pending, Posted, Excluded tabs, Match or Categorise (VERIFIED-NOTES N06 section 2; DOC D2) | Table plus right panel with Add, Split, Match, Transfer and a "This will post" preview | ReviewRow, PostingPreview, CandidateTable | Base + A11Y | Built; one open item: past-month preview returns 400 without confirm (R4) |
| 7 Bank | Rules | P7-05 Bank rules | Rule builder, empty state with preview (VERIFIED-NOTES N06 section 3; DOC D3) | Ordered list, side panel builder with live match count; no auto-post | RuleBuilder, SortableList | Base | Built; verify backend precedence (R4) |
| 7 Bank | Reconcile | P7-06 Reconcile workspace | Setup is verified; workspace unverified (VERIFIED-NOTES N06 section 4; INFERRED) | Sticky ReconciliationHeader with live Difference; two tick lists | ReconciliationHeader, ClearTable | Base + A11Y | Built (R4) |
| 7 Bank | Reconcile | P7-07 Reconcile history and report | Columns and filters (VERIFIED-NOTES N06 section 4; DOC D6) | Table; Undo only on latest, reason required | DataTable, ReportViewer | Base | Built (R4) |
| 7 Bank | Transfers | P7-08 Internal transfer | One transaction on both accounts (DOC D7) | Small form with "Not income or expense" line | Form, AccountSelect | Base | Built; back-dating flag unreachable over HTTP (R4) |
| 7 Bank | Vouchers | P7-09 Receipt and payment vouchers | INFERRED | "Money received" and "Money paid" forms | Form, CategorySelect | Base | Same back-dating gap (R4) |
| 7 Bank | Files | P7-10 Attachments | INFERRED | `AttachmentPanel` (the Phase 4 component reused) | AttachmentDropzone | Base | Built; 15 MiB limit (R4) |
| 8 Fairs | Fairs | P8-01 Fair list | Project list (DOC D4) | Table: fair, host customer, dates, status, sales | DataTable, StatusChip | Base | Built list; profit per row is one P&L call each (R4) |
| 8 Fairs | Fairs | P8-02 Create and edit fair | DOC D4 | Side panel (name, host customer, dates) | SidePanel, PartyPicker | Base | Edit not built (R4) |
| 8 Fairs | Fairs | P8-03 Fair detail and P&L | Project overview (DOC D4); P&L card (VERIFIED-NOTES N-SH) | P&L card plus tabs Invoices, Costs, Stock, Ledger, Files; "N costs not tagged" | WidgetCard, Tabs | Base + DV | No by-id route; no fair filter on invoices or expenses (R4) |
| 8 Fairs | Fairs | P8-04 Fair invoicing | INFERRED | The Phase 4 fair mode with Save and new | DocumentEditor | Base | Built (F1) |
| 8 Fairs | Fairs | P8-05 End of fair incentive | INFERRED | 2-step dialog: amount, then expense tagged to fair | WizardDialog | Base | Built via expense and stock routes (R4) |
| 8 Fairs | Fairs | P8-06 Subscriptions | None | Defer | none | none | Not built (R4) |
| 9 Reports | Reports | P9-01 Reports home | Search, category cards, favourites (VERIFIED-NOTES N07 section 2) | Search, Favourites, plain-word categories | ReportCard, StarToggle | Base | Favourites need local storage (R4) |
| 9 Reports | Reports | P9-02 Report viewer | Param strip, sheet toolbar, collapsible groups (VERIFIED-NOTES N07 section 3, N-CUS) | Full-width page, print stylesheet is the paper; only each report's own filters | ReportViewer, ParamStrip, ExportMenu | Base + A11Y | Strict query schemas; no route returns server "today" (R4) |
| 9 Reports | Reports | P9-03 Customize panel | Right drawer, Data and Visual tabs (VERIFIED-NOTES N07 section 3, N-CUS) | Right sheet about 400px, v1 Data only; Esc must close | Sheet, FilterRow | Base | Filters only today (R4) |
| 9 Reports | Reports | P9-04 P&L, Balance Sheet, Cash Flow | $ on headers and totals, compare-to (VERIFIED-NOTES N07 section 3); BS and CF layouts INFERRED | Cash or Accrual toggle; plain headings; direct-method cash flow | ReportViewer, MiniChart | Base + DV | Built; BS has no fair filter by design (R4) |
| 9 Reports | Reports | P9-05 Statements and Balance Detail | VERIFIED-NOTES N07 section 2 | Statement with running balance, Print prominent | ReportViewer, PrintLayout | Base | Customer side built; supplier side not (R4) |
| 9 Reports | Reports | P9-06 Other reports (TB, GL, ageing, sales, stock) | VERIFIED-NOTES N07 | All on ReportViewer | ReportViewer | Base | Built (R4) |
| 9 Reports | Reports | P9-07 Export menu | Excel, PDF, CSV; bulk modal (VERIFIED-NOTES N07 sections 3 to 4) | CSV, Excel, PDF with a "?" tooltip on what is included | ExportMenu, Tooltip | Base | **Built for 9 reports (.xlsx and PDF, `export-routes.ts`); corrects R4's "pending Q16".** CSV and JSON for 19 datasets built |
| 9 Reports | Reports | P9-08 Simple report builder | None (INFERRED) | Defer past v1 | none | none | Not built |
| 10 Control | Settings | P10-01 Settings home and section layout | Gear opens a 4-column mega-menu (VERIFIED-NOTES N-SH) | A page of grouped cards; one Save per section; unsaved guard | SettingsNav, SettingsSection, SaveBar | Base | Most areas have no backend; unbuilt areas say "Coming" (R4) |
| 10 Control | Control | P10-02 Financial-year lock | Closing date plus password (DOC D5) | Per-year Lock and Reopen with reason required | ConfirmDialog, TypeToConfirm, LockedPeriodBanner | Base + A11Y | Admin override not built (R4) |
| 10 Control | Control | P10-03 Audit log and verify | Filters User, Date, Event (DOC D8, weaker) | Plain-sentence table plus "Chain verified" badge | DataTable, VerifyBadge, AuditTrailPanel | Base | API gives no actor, reason, before and after, filters or paging; `verifyAuditChain` has no route (R4) |
| 10 Control | Control | P10-04 Import and export | Bulk export modal (VERIFIED-NOTES N07 section 4); import INFERRED | Kind cards, upload, match columns, preview, result; export toggle list | ImportWizard, ToggleList | Base | Import built for 12 kinds; xlsx for these datasets not confirmed (R4 said pending Q16; recheck) |
| 10 Control | Control | P10-05 Backup and restore | None (QBO is cloud; INFERRED) | Scope radios, Back up now, Verified badge; restore with forced safety copy | RadioGroup, TypeToConfirm | Base | Restore has no route by design (R4) |
| 10 Control | Control | P10-06 Integrity check | None (INFERRED) | Cards: database, audit chain, books tie | CheckCard, Banner | Base | Partial routes (R4) |
| 10 Control | Control | P10-07 Archive masters | None (INFERRED) | Active or Inactive toggle with refusal list | Toggle, Alert | Base | Enforcement not built (R4) |
| 11 Home | Home | P11-01 Dashboard | Customize, create-action pills, "at a glance" cards (VERIFIED-NOTES N-SH) | Option D lean: four stat tiles, Needs attention list, Profit card, cash chart; open decision D6 | StatTile, WidgetCard, NeedsAttentionList, MiniChart | Base + DV | Tiles must equal the matching report to the paisa (R4) |
| 12 Proof | n/a | October 2025 entered only through the screens | n/a | One browser test plus every TST point | none | none | Proof only (Master plan Part 2) |

**Count:** 16 screens in Phase 4, 13 in Phase 5, 43 in Phases 6 to 11: **72 screens** in the table (plus the Phase 12 line).

---

## 2. Reusable component catalogue for Phases 4 to 11

**Already built (reuse, do not rebuild).** `components/ui`: Button, Dialog, Field, Input, Label, Select, Separator, Textarea, Sheet (side panel, built 8 Dec), Tooltip, AmountBox (rupee box). In `screens/invoices`: StatusChip, StatusTabs, MoneyTiles, RowMenu, ListStates, InvoiceTable. In `lib`: `format.ts` (formatRupees, parseRupees, formatDate), `api.ts` (ApiError carries `status`, `code`, `details`). Customer panel parts: `screens/customers/PanelParts.tsx`. Nothing here is new; the new ones follow.

**Primitives needed from `radix-ui`.** Tabs and DropdownMenu are in the same `radix-ui` umbrella package already installed for dialog, tooltip and popover (INFERRED: confirm before use). No install is planned (hard rule 2).

| Component | Purpose | Behaviour | States | Accessibility | First used | Builds on |
|---|---|---|---|---|---|---|
| PostingConfirm | One dialog for back-dated month and before-opening | Shows only the checkboxes the server asked for (`details.needs`); primary stays disabled until each shown box is ticked; Confirm retries the same call with the flags | closed, one box, two boxes, working | Focus goes to first checkbox; Esc cancels; text says the date and the consequence | P4-02 Issue | Dialog, Button |
| DocumentEditor | Shared full-page editor for invoice, quotation, credit note, recurring | Modes `invoice`, `quotation`, `creditNote`, `recurring`, `bill` later; header, party block, grid, totals, notes, action bar | pristine, dirty, saving, saved, error, read-only | One h1; landmark regions; first invalid field focused after a failed save, plus a focusable error summary | P4-02 | Field, Input, Select |
| DocumentHeader | Sticky title row | Type, app number (read-only, appears at first save, hint "Number is given when you first save"), status chip, "Not posted yet" note for drafts | draft, issued, cancelled | Number is text, not an input | P4-02 | StatusChip |
| PartyPicker | Customer (or supplier) combobox | Search by name, GSTIN, phone; recent first; Inactive hidden; "New customer" opens the existing right panel and returns the pick; shows balance and credit | closed, open, empty, error | Arrows, Enter, Esc, `aria-expanded` | P4-02 | Select, Sheet |
| DateInput | DD/MM/YY entry | T and M shortcuts; clearable for due date; due not before invoice date | valid, invalid, past-month note | Format example as placeholder, label above | P4-02 | Input |
| PlaceOfSupplyLine | One read-only line: GSTIN, state, tax type, with a Change link | Tax type NONE, CGST_SGST or IGST; rate per line | set, missing GSTIN | Change is a real button | P4-02 | Button |
| LineItemsGrid | Line grid | Columns item, description, qty, rate, GST percent, amount (read-only from server; no line discount: the backend has none, V `server.ts:42-48`). Arrows move; Enter commits and moves down; Tab moves right and adds a row at the end; Shift+Backspace deletes a row (Guide section 7). Incomplete lines flagged on Save, never dropped | empty trailing row, editing, error row, read-only; variants return (qty capped) and recurring (no stock check) | Real table with row and column headers; row errors linked by `aria-describedby`; delete has a button alternative | P4-02 | Input, AmountBox, Select |
| TotalsPanel | Right-aligned figures under the grid | Subtotal, discount, extra charge, CGST and SGST (or IGST) per rate, Amount before rounding, Round off, Total; **every figure from the server** (N-1); a "Show the math" expander | loading (previous figures kept, `aria-busy`), ready, unavailable (N-1 missing) | Group is a `dl`; total announced politely after change | P4-02 | MoneyText |
| MoneyText and DateText | One format everywhere | formatRupees, brackets for negatives, "Credit" word | normal, negative | Tabular figures, right aligned | P4-01 | format.ts |
| PaymentBlock | "On credit" or "Paid now" with account, mode, reference | Paid now needs received-into and mode | collapsed, open | Radio group | P4-02 | Select |
| NotesBlock | Notes on the invoice (printed) and Internal note (collapsed) | Statement memo dropped | empty, filled | Labels above | P4-02 | Textarea |
| StickyActionBar | Bottom bar: Save draft, Issue (primary), Cancel; More menu holds the rest | Disabled while saving; never hides the focused element | idle, saving, error | Z-index sticky page bar 200 (Guide section 4.6) | P4-02 | Button, DropdownMenu |
| LeaveGuard | Warn on leaving unsaved or unissued drafts | Router blocker plus `beforeunload`; "Leave and keep draft" or "Stay" | armed, idle | Dialog with focus trap | P4-02 | Dialog |
| DueNote | "Overdue 5 days" text beside the chip | Computed from app today, never colour only | none, due soon, overdue | Text plus icon | P4-01 | StatusChip |
| DocumentView | Read-only paper | Same data as editor; PAID or CANCELLED mark in print; used for print | issued, cancelled | One h1; print stylesheet | P4-04 | MoneyText |
| DocumentRail | Right rail of the view | Status, balance due, buttons; collapses under the document below 1024 | by status | Buttons are real buttons | P4-04 | Button |
| Tabs | Payments, Credit notes, Attachments, History | Counts in tab labels | loading per tab, empty per tab | Arrow keys, `aria-selected` | P4-04 | radix Tabs |
| AuditTrailPanel | History tab | Plain-sentence events from the audit log | loading, empty | List semantics | P4-04 | DataTable |
| CancelWithReversalDialog | Cancel anything posted | Says what reverses and that the number is not reused; optional reason; shows backend refusal in place | idle, working, refused | Danger button labelled "Cancel invoice", never "Yes" | P4-04 | Dialog |
| AttachmentDropzone and AttachmentList | Upload and list files | Allowed types and "10 MB" shown; per-file row; plain refusals; Remove asks confirm | idle, uploading, error | Drop zone has a Choose file button | P4-05 | Button |
| DataTable | Shared list table | 36px rows, sticky head, sortable, truncation with tooltip, totals row | loading, empty (first use and no match), error | `aria-sort`, hover and focus equal | P4-07 (extracted from InvoiceTable) | Tooltip |
| FilterBar and CountTabs | Search, customer, fair, date filters; tabs with live counts | Filters in the URL | none, active | Result count announced | P4-07 | Select, Input |
| ConfirmDialog | Plain confirm | Names the object and consequence | idle, working | Esc, focus returns | P4-09 | Dialog |
| ReceivePaymentPanel | Payment form in a Sheet | Prefill balance; Save is primary; errors above the footer buttons (8 Dec pattern); Esc closes at once if untouched, else "Discard changes?" | idle, saving, refused, saved | Sheet focus trap | P5-01 | Sheet, AmountBox |
| RefundPanel, ApplyCreditPanel, ReturnRefundPanel | Same Sheet shell, different fields | As above | as above | as above | P5-11 | Sheet |
| CreditBalanceCard | Credit left, with Use and Refund | One combined figure, "Credit" word | none, some | Figures as text | P4-12 | MoneyText |
| ReversalSummary | Shows the reversal after a cancel | Read-only entry link | none | Plain words | P5-05 | none |
| ScheduleField | "Every 1 month from 01/04/26 until 31/03/27" | Live sentence and next 3 dates | valid, invalid | Sentence is a live region | P4-15 | Select, DateInput |
| ResultList | Outcome of a batch run | Created and failed with links | none, partial | List | P4-16 | none |

**Added by Phases 6 to 11 (from R4 section 8).** RegisterGrid, ReviewRow, CandidateTable, PostingPreview, ReconciliationHeader (aria-live Difference), ClearTable, RuleBuilder, SortableList, ImportWizard, ColumnMapper, SplitPane, FieldHint, AllocationTable, StatusTimeline, ReportViewer, ParamStrip, CollapsibleRow, DrillLink, CustomizeSheet, FilterRow, ExportMenu, WidgetCard, StatTile, NeedsAttentionList, MiniChart, PrivacyToggle, SettingsSection, FieldRow, SaveBar, VerifyBadge, CheckCard, TypeToConfirm. Details are in section 4.

---

## 3. Screen blueprints for Phase 4 and Phase 5

### Shared frontend rules (referred to as SF-1 to SF-7 below)

| Id | Rule |
|---|---|
| SF-1 Confirm | Every posting call (finalize, payment, credit note finalize, return-and-refund, refund, use of credit, undo): catch `ApiError` with `code === "CONFIRMATION_REQUIRED"`; read `details.needs` (`BACKDATED_MONTH`, `BEFORE_OPENING`, plus `openingDate`); open PostingConfirm with the matching boxes; retry the same call with `confirmBackdatedMonth` and `confirmBeforeOpening` set (V, R5 headline 5). Bulk `count` variants are not on these screens |
| SF-2 Errors | Body is `{error, code, issues?, details?}`. VALIDATION: map `issues` to fields, focus the first, show a summary. BAD_REQUEST: show the server's plain message at the top of the form or in the sheet footer (R5 quotes plain ones, for example "An invoice with recorded payments or applied credits cannot be cancelled."). NOT_FOUND: "not found" state with a link back. INTERNAL (some bad input still answers 500, O-2): "Something went wrong. Your typing is kept. Try again." Typed values are never lost. 401 already ends the session in `lib/api.ts` |
| SF-3 Money | Integer paise only. Show with `formatRupees`; type in `AmountBox`; **no sums in the browser**, totals come from the server (N-1). Receipts keep paise; invoice totals round to the whole rupee with a Round off line (Q23, V) |
| SF-4 Double click | The editor creates a client `id` once per opened form and sends it on `POST /invoices` (the schema accepts `id` = any non-empty string, V `server.ts:34`; use `crypto.randomUUID()`). Buttons disable while a mutation runs; the label becomes "Saving" without changing width |
| SF-5 Leave guard | Dirty form or an unissued draft: `useBlocker` (the app uses react-router's data router, V in `router.tsx`) plus `beforeunload`; warns every time (Guide section 7, S17-8) |
| SF-6 Query keys (proposed; existing ones are `["invoices", businessId]`, `["customers", companyId]`, `["fairs", companyId]`, `["settings","today"]`) | `["invoice", id]`, `["invoice-payments", id]`, `["credit-notes", {invoiceId, status}]`, `["credit-note", id]`, `["credit-note-balance", id]`, `["credit-note-refunds", id]`, `["credit-note-applications", id]`, `["attachments", entityType, entityId]`, `["payments", companyId, kind]`, `["recurring-invoices", businessId]`, `["receivables", customerId, businessId]`, `["payment-modes"]`, `["bank-accounts", businessId]`, `["customer-credits", customerId]` (N-3), `["customer-statement", customerId]`. After any posting call invalidate: `["invoices"]`, `["invoice", id]`, `["receivables"]`, `["payments"]`, `["customer-statement"]` and the document's own keys |
| SF-7 Read-only | Cancelled documents are read-only with the reversal visible and no strikethrough; posted entries have no edit or Delete control (R6); inactive customer is hidden in pickers and refused with "Reactivate it first" |

October hand figures used in testing (R5 A2, V, e2e `october.e2e.test.ts`):

| Doc | Inputs | Hand figure |
|---|---|---|
| INV-001 (2 Oct, credit, Raman) | 118 x Rs 200, no GST | 23,600 |
| INV-002 (21 Oct, cash, fair walk-in, host Sunrise) | 30 x Rs 200, no GST | 6,000 |
| INV-003 (21 Oct, cash, fair walk-in) | 50 x Rs 40, CGST+SGST 18% | 2,000 + 360 = 2,360 |
| INV-004 (22 Oct, credit, fair) | 20 x Rs 250 | 5,000 |
| Round-off | pre-round 1,234.50 | Round off +0.50, total 1,235 |
| Cash after the four invoices and Raman's cheque | | 13,550 on 28 Oct |
| CN-001 on INV-002 | 5 x Rs 200 returned and refunded in cash on 22 Oct | refundable 1,000, outstanding 0 |
| Sunrise statement | | INV-004 5,000, CN-001 (1,000), refund 1,000, closing 5,000 |

Numbers are shown with app numbers `INV-00n/25-26`.

---

### BP-1 Invoice list completion (P4-01)

1. **Requirements and workflow.** Pilot exists with 11 files (V). Steps: open Invoices; read four tiles (overdue, not due yet, drafts, paid last 30 days); pick a tab; filter by customer, fair, date, search; open a row or its menu. Row actions to wire: View, Continue editing, Receive payment, Cancel, Print, See payments. Duplicate, Send by email, Download PDF and Excel stay "Coming soon" for now. No Edit on issued, no Delete draft (fixed).
2. **UI/UX spec.** Keep pilot look. QBO: clickable money segments and status filter (VERIFIED-NOTES N3): adopt, tile click sets the tab. QBO has no search or customer filter (VERIFIED-NOTES N3): we keep ours. QBO row 50px (VERIFIED-NOTES N3): we keep 36px. Row action swaps by state (VERIFIED-NOTES N3): adopt. Overdue as a due note (R3 section 1, OUR PLAN). Sticky header and totals row (VERIFIED-NOTES N4): adopt. Cancelled row: amount shown, balance blank, chip, excluded from totals (Guide section 6).
3. **Layout.**
```
Invoices                                   [New invoice]
[Overdue 2] [Not due 5] [Drafts 3] [Paid 30d]     (tiles = tabs)
All | Drafts | Unpaid | Overdue | Paid | Cancelled   [search][customer][fair][dates]
No.        Customer   Date   Due    Status   Amount  Balance  [Receive payment] [..]
INV-004/25-26 Sunrise 22/10  21/11  Issued   5,000.00 5,000.00
Total . 4 invoices shown                        36,960.00 ...
```
4. **Reusable components.** InvoiceTable to DataTable, StatusChip, DueNote, RowMenu, MoneyTiles, FilterBar, Tooltip (truncated names).
5. **Frontend notes.** Routes `/invoices`, `/invoices/new`, `/invoices/:id`, `/invoices/:id/edit`. Keys `["invoices", businessId]` and the existing summary key. Row action opens the view page; Receive payment opens the P5-01 panel in place. SF-1 does not apply (no posting here). Cancel from the row menu uses CancelWithReversalDialog and SF-2 for the refusal text.
6. **Skills and standards.** Base, A11Y; Guide sections 6, 11, 14; Master plan Part 1 steps 4 to 8; WCAG 2.2 AA (sortable headers, tab semantics).
7. **Dependencies.** `GET /invoices` V (rows have no amounts); `GET /invoices/summary` MISSING (404, B-3); amounts and `listStatus` MISSING (B-3); backend source of B-3 is "on `mvp`", not in this folder (B-2). Customers, fairs, today V.
8. **Testing.** Component tests for tabs and row action by status; integration against real API; browser test; keyboard only; axe; screenshots at 1280 and 1024. Figures: list shows INV-001 to INV-004 with their app numbers (V, e2e 514, 556); INV-004 balance 5,000 after the payment cancel (V).
9. **Expected outcome.** The list shows real amounts and balances, every row action leads somewhere real, and tiles match the tabs.

### BP-2 Invoice editor (P4-02) and BP-3 Fair invoice mode (P4-03)

1. **Requirements and workflow.** New from list, customer page, quotation Convert, fair invoicing. Save draft (`POST /invoices` first time, `PUT` after) or Issue (`POST /invoices/:id/finalize`). Fields: customer (inactive refused), invoice date (server fills today if omitted), due date optional and not before invoice date, optional Fair, lines (item optional, description required, whole quantity at least 1, unit price at least 0, per-line GST in basis points; blank = document rate), tax type NONE, CGST_SGST or IGST (a non-zero rate with NONE is refused), document discount (not above subtotal), one extra charge, "On credit" or "Paid now" (cash, account, mode, reference). Issue can answer CONFIRMATION_REQUIRED; it refuses short stock and a locked year. Fair mode: customer must be the fair's host customer; buyer name and contact on the invoice only (S17-2). Number format `INV-001/25-26`, per business per year, no manual number (all V, R5 A2 and A4).
2. **UI/UX spec.** Full page, not a drawer (call 1; QBO full-screen, VERIFIED-NOTES N3). Order: header, customer and dates, lines, totals, notes, action bar (Guide section 18 order). Structured form, no pretend-paper (R3 OUR PLAN). Number hidden until first save and read-only after (VERIFIED-NOTES N3; S17-8). Terms select sets due date (DOC): adopt as a screen-only helper (the backend stores no terms, V `server.ts:42-48,200`); editing the date flips to Custom. Per-line GST, grouped CGST and SGST per rate or IGST; QBO's single rate with "See the math" (VERIFIED-NOTES N3) becomes our "Show the math" expander. Discount: ONE document discount in rupees only, GST after discount (C3, V). The backend has NO line discount and NO percent discount (V `server.ts:42-48`, `:200`); a line discount would need a new ask, so it is left out. Round off rows (Q23). Notes: printed note, internal note collapsed (VERIFIED-NOTES N3). Footer: Save draft, Issue primary; More menu holds Duplicate, Preview (VERIFIED-NOTES N3 footer, adapted). Save stays enabled: on click, scroll to the first bad line with a plain message (rejects QBO's silent disabled Save, VERIFIED-NOTES N3). Explicit "Save draft", no autosave before first save (call 6; the Guide says autosave, see Q22). A visible "Draft, not posted yet" note makes draft vs issued loud. Fair mode: Fair field first; picking it locks the customer to the host and shows "Fair invoices go to the host customer".
3. **Layout.**
```
INV  Number: given when you first save    [Draft o]  Not posted yet
Customer [Sunrise Public School v]  Place of supply: 24 Gujarat, GST 18% CGST+SGST [Change]
Invoice date [22/10/25]  Terms [Net 30 v]  Due [21/11/25]   Fair [ Book fair Oct v]
# Item          Description      Qty  Rate     GST%  Amount
1 [Book v]      [..........]    [20] [250.00]  [0]   5,000.00
[+ Add line]                                       Subtotal   5,000.00
Notes [......]  Internal note [+]   Payment (o) On credit ( ) Paid now   Round off   0.00
[Attachments: Choose file]                          Total     5,000.00
-------------------------------------------------------------------------
Cancel                          [More v]  [Save draft]  [Issue invoice]
```
4. **Reusable components.** DocumentEditor, DocumentHeader, PartyPicker (opens the customer Sheet), DateInput, PlaceOfSupplyLine, FairPicker, LineItemsGrid, TotalsPanel, PaymentBlock, NotesBlock, AttachmentDropzone, StickyActionBar, LeaveGuard, PostingConfirm.
5. **Frontend notes.** Routes `/invoices/new`, `/invoices/:id/edit`, query `?fairId=` and `?customerId=` prefill. Keys `["invoice", id]`, `["items", companyId]`, `["customers", companyId]`, `["fairs", companyId]`, `["settings","today"]`. Totals: debounced call to the N-1 preview with the current form body; keep the last figures while loading. Issue on a never-saved form = save, then finalize (two calls); if finalize fails the draft keeps its number and the form moves to `/invoices/:id/edit`. SF-1 on finalize. Stale item price: picking an item fills description and price (V items route) and the default GST once B-19 exists.
6. **Skills and standards.** Base, A11Y; Guide sections 7 (line grid, money fields, dates), 8, 9, 11, 17; Master plan checklist items 1 to 9 (confirms, locked year, inactive master, double-click); WCAG 2.2 AA: grid is a real table, errors linked, focus after failed save.
7. **Dependencies.** V: `POST /invoices`, `PUT /invoices/:id`, `GET /invoices/:id`, `finalize`, `GET /settings/today`, `GET /fairs`, `GET /customers`, `GET /items`. MISSING: **N-1** totals and preview; **B-19** item default GST; **B-6** numbering read (display only); **N-7** place-of-supply rule (INFERRED need, see section 6). Next-number preview: skipped, show "given when you first save".
8. **Testing.** Component tests for the grid keys and the leave guard; integration test on a fresh database; browser flows: save draft then issue; issue with a past-month date (one dialog, two boxes when also before opening); short stock refusal; locked year refusal; double click saves once. Figures: INV-001 = 23,600; INV-002 = 6,000 cash; INV-003 = 2,000 + 360 = 2,360 (CGST+SGST 18%); INV-004 = 5,000; round-off 1,234.50 gives +0.50 and 1,235 (all V). Totals shown must equal the books (needs N-1). Fair: picking host Sunrise locks the customer; any other customer is refused (V).
9. **Expected outcome.** Dhruv can enter INV-001 to INV-004 by hand from the screen, the totals match his hand figures, and a draft left behind is never lost silently.

### BP-4 Invoice view (P4-04)

1. **Requirements and workflow.** Open an invoice; see lines, totals, status, payments, credit notes, attachments, history. Buttons: Receive payment, New credit note ("Return goods"), Cancel invoice, Print, Duplicate. Draft opens the editor. Issued: no Edit (`updateDraft` refuses finalised). Cancel: `POST /invoices/:id/cancel`, no body; refused while payments, applied credits or finalised credit notes stand; reversal dated today (works in a locked year); number kept, never reused (V, R5 A3).
2. **UI/UX spec.** Full page (call 2). QBO keeps a Manage drawer with timeline (VERIFIED-NOTES N3): we use a History tab instead (R3, OUR PLAN). Status chip plus due note; PAID or CANCELLED mark appears on print only. Cancel dialog: "Cancel INV-004/25-26? This posts a reversal. The number is not reused." Button "Cancel invoice". QBO void leaves the payment as a credit (DOC): we refuse and say "Cancel the payment first" instead. Edit-after-issue guard text: "An issued invoice can't be edited. Cancel it and create a new one." (Q13).
3. **Layout.**
```
INV-004/25-26  [Partly paid]  Overdue 3 days            [Print]
+--------------------------------------+  Balance due   Rs 5,000.00
| Document (paper)                     |  [Receive payment]
| Sunrise Public School   22/10/25     |  [New credit note]
| lines ... totals ... round off       |  [Cancel invoice...]
+--------------------------------------+
Payments (1) | Credit notes (0) | Attachments (1) | History
```
4. **Reusable components.** DocumentView, DocumentRail, Tabs, AuditTrailPanel, CancelWithReversalDialog, ReceivePaymentPanel, StatusChip, DueNote, AttachmentList.
5. **Frontend notes.** Routes `/invoices/:id`. Keys `["invoice", id]`, `["invoice-payments", id]`, `["credit-notes", {invoiceId}]`, `["attachments","INVOICE",id]`. Draft visited here redirects to edit. Cancel refusal text shown in the dialog (SF-2). After cancel invalidate list, invoice, receivables, statement.
6. **Skills and standards.** Base, A11Y; Guide sections 8, 9 (confirm vs undo: cancel posts money so it is a dialog), 10 (toast after cancel names the number), 16.
7. **Dependencies.** V: `GET /invoices/:id`, cancel, `GET /invoices/:id/payments`, credit-notes, attachments. MISSING: N-1 totals, paid and balance; N-4 optional cancel `reason` (low); history tab needs audit-log detail (actor, entity filter) beyond what the audit API gives today (R4 S25.1, INFERRED for this tab).
8. **Testing.** Cancel unpaid: Trial Balance as before; cancel after part payment: refused with the message above; cancel payment, then invoice: works (R5 A3, V). October: INV-004 25 Oct payment cancelled by reversal dated 31 Oct leaves Receivables 5,000 for Sunrise (V, e2e 367-369).
9. **Expected outcome.** One page shows everything about an issued invoice and every action leads to a confirmed, reversible result.

### BP-5 Attachments (P4-05) and BP-6 Print (P4-06)

1. **Requirements and workflow.** Upload, list, open, remove on INVOICE, CREDIT_NOTE (and quotation as INVOICE); 10 MiB default; wrong types refused; delete is hard (V, R5 A5). Print: browser print of the view page.
2. **UI/UX spec.** Dropzone shows allowed types and "10 MB" (QBO shows 20 MB, VERIFIED-NOTES N3); per-file row with progress and plain refusal ("File is bigger than 10 MB", INFERRED); Remove asks confirm, allowed on issued and cancelled with audit (Q12). No "Show existing" library (VERIFIED-NOTES N3, rejected). Print: PAID or CANCELLED flat mark, no shadow, no rail, page breaks between line groups (Guide section 4.5: no shadows in print).
3. **Layout.**
```
Attachments (2)                         [Choose file] or drop here
Allowed: PDF, JPG, PNG . up to 10 MB
po-sunrise.pdf   120 KB  22/10/25   [Download] [Remove]
```
4. **Reusable components.** AttachmentDropzone, AttachmentList, ConfirmDialog, print.css, DocumentView.
5. **Frontend notes.** Base64 JSON upload body `{entityType, entityId, fileName, mimeType, contentBase64}`; read the file in the browser, encode, post; keys `["attachments", entityType, entityId]`. On an unsaved editor the first upload triggers Save draft (takes the number); tell the user. Print uses `window.print()` and `@media print`.
6. **Skills and standards.** Base, A11Y; Guide sections 9, 10, 16.
7. **Dependencies.** V: five `/attachments` routes. MISSING: invoice and credit-note PDF (N-2), company address and logo (B-7); print has neither until then (Q23).
8. **Testing.** Upload, list, download, remove with confirm; 11 MB refused; wrong type refused; print preview at A4 has no rail and shows PAID. Figures: none (no hand figure).
9. **Expected outcome.** Documents carry their supporting files, and a clean paper copy can be printed today.

### BP-7 Quotations: list, editor, convert (P4-07, P4-08, P4-09)

1. **Requirements and workflow.** `POST /quotations` (number `QUO-001/25-26`, posts nothing, short stock allowed); edit with `PUT /invoices/:id`; list is `GET /invoices` filtered to QUOTATION in the browser; Convert `POST /quotations/:id/convert` makes a NEW draft invoice dated today with the app's next INV number, copies lines, links both ways; second convert refused. Separate number series (V, R5 A7).
2. **UI/UX spec.** Own screen (QBO mixes estimates into the sales list, VERIFIED-NOTES N4). Editor = shared editor in quotation mode with a colour band and title QUOTATION. Statuses built: Draft, Converted; Sent, Accepted, Rejected, Expired later (DOC statuses, Q10). Convert allowed from any live status (INFERRED; QBO prefers Accepted, DOC). Valid-until field adopted but not built (Q10).
3. **Layout.**
```
Quotations                              [New quotation]
No.            Customer   Date   Total     Status
QUO-003/25-26  Raman      10/03  4,720.00  Draft     [Convert to invoice]
QUO-002/25-26  Sunrise    02/03  9,000.00  Converted  -> INV-001/26-27
```
4. **Reusable components.** DataTable, StatusChip, DocumentEditor (mode), ConfirmDialog.
5. **Frontend notes.** Routes `/quotations`, `/quotations/new`, `/quotations/:id/edit`. Convert: confirm, then `navigate(/invoices/:newId/edit)` and invalidate `["invoices"]`. Show `convertedInvoiceIds` as links. "Already converted" is the refusal message with a link.
6. **Skills and standards.** Base, A11Y; Guide sections 7, 9.
7. **Dependencies.** V: create, update, convert. MISSING: N-5 (list route or status filter, low), statuses and valid-until (Q10).
8. **Testing.** Create gives a QUO number and Trial Balance unchanged; convert gives a new INV with equal lines; convert twice refused. Corner: 10 Mar quote due 25 Mar converted on 2 Apr is dated 2 Apr, due 17 Apr, `INV-001/26-27` (V, Testing.md S25).
9. **Expected outcome.** A quote becomes an invoice in one confirmed step and cannot be converted twice.

### BP-8 Credit notes: list, editor, view (P4-10, P4-11, P4-12)

1. **Requirements and workflow.** From invoice view "Return goods": pick lines up to the returnable quantity (a line may name `invoiceLineId`), required reason, optional note date (earlier month = confirm), Save draft (`POST /credit-notes`, number `CN-001/25-26`), Finalise (`POST /credit-notes/:id/finalize`, both confirms). Credit goes first against what is owed on that invoice, the rest becomes customer credit. The note never moves cash. Cancel newest first; refused while refunds or uses stand. A note dated on or before opening against a posted document is refused: "date it after the opening date" (V, R5 A8).
2. **UI/UX spec.** QBO full-screen dialog with an auto-apply banner (VERIFIED-NOTES N4): we do NOT auto-apply; after Finalise, `CreditBalanceCard` offers "Credit Rs X left: Use on an invoice, Refund, Keep as credit" (R3 OUR PLAN S4-1). Visually distinct: lotus-tint band and title CREDIT NOTE (Guide section 4.1 lotus is for credit-note marker only). Required reason (OUR PLAN). Return-quantity hint and refusal on over-return (OUR PLAN). Statement shows the note at full amount as a minus row (S26-1). QBO deletes; we cancel with reversal (DOC rejected). Skeleton instead of QBO's rotating dots (VERIFIED-NOTES N4, rejected).
3. **Layout.**
```
CREDIT NOTE  CN-001/25-26  [Draft o]      (lotus band)
Against INV-002/25-26 . Sunrise    Note date [22/10/25]   Reason [Customer returned books]
# Item   Sold  Already returned  Return qty  Rate   Amount
1 Book    30       0             [5]        200   1,000.00      Total  1,000.00
[Cancel]                          [Save draft]  [Finalise credit note]
After finalise:  Credit left Rs 1,000.00   [Use on invoice] [Refund] [Keep as credit]
```
4. **Reusable components.** DocumentEditor (creditNote mode), LineItemsGrid (return variant), CreditBalanceCard, DocumentView, DataTable, StatusChip (Draft, Issued, Used up, Cancelled; OUR PLAN), RefundPanel, ApplyCreditPanel, CancelWithReversalDialog, PostingConfirm.
5. **Frontend notes.** Routes `/credit-notes`, `/credit-notes/new?invoiceId=`, `/credit-notes/:id`. Keys `["credit-notes", {invoiceId, status}]`, `["credit-note", id]`, `["credit-note-balance", id]`. SF-1 on finalize. Line GST mirrors the invoice line's rate today (V); "no GST change" lines arrive with slice 3.
6. **Skills and standards.** Base, A11Y; Guide sections 4.1, 7, 9; S25-2 (note never moves cash) as a fixed rule.
7. **Dependencies.** V: create, list, one, finalize, balance, cancel. MISSING: N-1 for note totals (note detail totals unverified, INFERRED); N-3 `customerId` filter; party-level note and account lines = slice 3 BLOCKED.
8. **Testing.** Over-return refused; note dated before opening refused; cancel after use refused. Figures: CN-001 on INV-002, 5 x Rs 200 = 1,000; `balance` = refundable 1,000, outstanding 0 (V, e2e 336). Corners rows 1 to 5 (Testing.md "Frontend accounting corners").
9. **Expected outcome.** A return is recorded against the right invoice, never mistaken for an invoice, and the leftover credit is visible with clear next steps.

### BP-9 Return and refund now (P4-13, paid-at-once sales)

1. **Requirements and workflow.** ONE action on a CASH invoice: invoice, reason, **note date (required)**, lines, refund account (always picked, never suggested, S21-2), mode, reference, both confirms. `POST /credit-notes/return-and-refund` makes the note and its refund together on the same date, all or nothing; response `{...result, balance}`. Offered only on paid-at-once documents (V, R5 A8; S26-7).
2. **UI/UX spec.** QBO has a separate refund receipt (GAP-LIVE; DOC steers items to it). We use one side panel (call 3) titled "Return goods and refund now". Shows plain summary line "This returns 5 books worth Rs 1,000.00 and pays Rs 1,000.00 back from Cash." Account field has no default.
3. **Layout.**
```
Return goods and refund now                    [x]
Invoice INV-002/25-26 (paid in cash)
Reason [..]  Date [22/10/25]
Lines: Book  sold 30  return [5]   Rs 1,000.00
Refund from [Choose account v]  Mode [Cash v]  Ref [..]
-------------------------------------------------
Error or confirm text here          [Cancel] [Return and refund]
```
4. **Reusable components.** ReturnRefundPanel (Sheet), LineSelectTable, PostingConfirm, AmountBox.
5. **Frontend notes.** Opened from the invoice view rail when the invoice was paid at once. SF-1 retry sends the same body. On success toast "Returned and refunded Rs 1,000.00" with link to the note (money posted, so a toast is right, Guide section 10). Invalidate invoice, credit notes, payments, statement.
6. **Skills and standards.** Base, A11Y; Guide sections 8, 9, 10; S21-2.
7. **Dependencies.** V: the route and `GET /credit-notes/:id/balance`, `GET /bank-accounts`, `GET /payment-modes`. Bank-line refund (slice 4) is Phase 7 and not needed here.
8. **Testing.** Both-or-nothing: force a refusal and confirm no note exists. Figures: CN-001 1,000 refunded in cash 22 Oct; cash after the four invoices and Raman's cheque 13,550 on 28 Oct (V).
9. **Expected outcome.** A cash sale return is done in one safe step with the cash movement visible on the statement (INV 5,000, CN (1,000), refund 1,000, closing 5,000 for Sunrise).

### BP-10 Recurring templates: list, editor, run now (P4-14, P4-15, P4-16)

1. **Requirements and workflow.** Template = invoice header and lines plus schedule (`frequency` WEEKLY, MONTHLY, QUARTERLY, YEARLY; `intervalCount` at least 1; `startDate`; optional `nextRunDate`, `endDate`; half-yearly = MONTHLY x 6). List, pause, stop, change next run. "Run due now" returns `{asOfDate, invoices, failures[]}`; generated invoices are DRAFTS the user issues. No unpaid-child skip, no date tokens (V, R5 A9).
2. **UI/UX spec.** QBO lists templates under settings and offers scheduled, reminder and unscheduled types (DOC). We keep two in words: "Create drafts for me" (what the backend does today) and later "Create and issue" (not built; do not show). Say on screen: "Invoices made this way are drafts. You issue them." (Q11). `ScheduleField` shows the live sentence and the next 3 dates (R3 OUR PLAN). QBO auto-sends emails (DOC): rejected, no email. Stop, not Delete (DOC delete rejected).
3. **Layout.**
```
Recurring invoices                       [New template] [Run due now]
Customer   Every     Next run  Ends      Status
Sunrise    1 month   01/12/25  31/03/26  Active    [Pause] [Stop]
New template:  Every [1] [month v]  from [01/04/26]  until [31/03/27]
"Every 1 month from 01/04/26 until 31/03/27. Next: 01/04, 01/05, 01/06"
```
4. **Reusable components.** DataTable, StatusChip (Active, Paused, Ended), DocumentEditor (recurring mode), ScheduleField, ResultList, ConfirmDialog.
5. **Frontend notes.** Routes `/recurring`, `/recurring/new`. Keys `["recurring-invoices", businessId]`. PATCH only `{active?, nextRunDate?}`. "Run due now" result list, with failures named. A banner on app open "3 invoices are due" is optional later (INFERRED).
6. **Skills and standards.** Base; Guide sections 7, 11.
7. **Dependencies.** V: create, list, one, patch, stop, generate, upcoming report. MISSING: N-6 edit template body (low); skip-if-unpaid interlock and date tokens (Q11).
8. **Testing.** Monthly from today, run +1 month: one invoice; re-run same date: no duplicate; paused: nothing; ended: stops (R5 A9, V). No October hand figure.
9. **Expected outcome.** Repeat billing is set once; drafts appear when due and the user stays in control of issuing.

### BP-11 Receive payment, one invoice (P5-01) with P5-02 allocation hidden

1. **Requirements and workflow.** From invoice view, list row menu or customer page: amount (prefilled with balance due), date (app's today), method (`/payment-modes`), received into (cash or bank account), reference up to 100 characters. Save: `POST /invoices/:id/payments`. Past month and before-opening confirms. Amount above outstanding refused ("Payment cannot exceed the invoice outstanding balance of Rs ..."); outstanding already includes credit notes and applied credit. Receipts keep paise. From the customer page, first ask "Which invoice?" (allocation across invoices has no route, Q5) (V, R5 A10, A11).
2. **UI/UX spec.** QBO uses a full-screen modal with a customer-first flow, a big Amount received figure and an outstanding table (VERIFIED-NOTES N4). We narrow to one invoice in a side panel (call 3), which is smaller and keeps the invoice visible. Summary strip at top: "INV-004/25-26 . Sunrise . Balance due Rs 5,000.00". QBO's "Deposit to: Undeposited Funds" is rejected (VERIFIED-NOTES N4); we say "Received into" with Cash or a bank account. No discount field (QBO has none, OUR PLAN S26-2; slice 3 removes ours, Q4). No Notes field and no edit-after-save (Q15). Success toast "Rs 5,000.00 received, INV-004/25-26 is Paid" (INFERRED copy). Draft-recovery banner skipped; leave guard only if dirty (R3, OUR PLAN).
3. **Layout.**
```
Receive payment                               [x]
INV-004/25-26 . Sunrise   Balance due Rs 5,000.00
Amount [ 5,000.00 ]   Date [25/10/25]
Method [Cash v]   Received into [Cash in hand v]
Reference [..........]
-------------------------------------------------
(error or duplicate warning here)   [Cancel] [Save payment]
```
4. **Reusable components.** ReceivePaymentPanel (Sheet), AmountBox, Select, DateInput, PostingConfirm, MoneyText.
5. **Frontend notes.** Route `/invoices/:id/pay` over the view (so the address changes like the customer panel does, 8 Dec pattern). Keys `["payment-modes"]`, `["bank-accounts", businessId]`. Amount parsed with `parseRupees`; above-balance guard is inline using the server-supplied balance (N-1), plus the server refusal as backstop. SF-1 on save.
6. **Skills and standards.** Base, A11Y; Guide sections 7, 9, 10; 8 Dec Sheet rules (Esc, discard confirm, footer errors); WCAG focus return to the Receive button.
7. **Dependencies.** V: payments POST and GET, payment-modes, bank-accounts. MISSING: N-1 balance on the invoice; allocation (B-9, hidden).
8. **Testing.** Pay 100.50: kept exactly. Over-pay refused with message. Figures: INV-004 5,000 paid in cash 25 Oct (recorded in error) leaves cash at 13,550 on 28 Oct; cancelled 31 Oct (V). Raman's 28 Oct cheque 5,900 is an opening-balance receipt (`/opening-customer-balances/:id/receipts`), not an invoice payment; it must NOT appear as an invoice receipt here (V).
9. **Expected outcome.** A payment is recorded in under ten seconds, the invoice moves to Partly paid or Paid, and the user is told what happened.

### BP-12 Parts that wait for slice 3: overpayment, discount note, party-level note, credits list (P5-03, P5-04, P5-10, P5-07)

1. **Requirements and workflow.** Today an over-amount is refused. After slice 3 (BF-5): allow it, SHOW the excess and ask before keeping it as customer credit (typo guard); excess is a liability, never income; goods advance defers GST, taxable-service advance makes GST due on receipt, so the screen must tell a service advance from an ordinary credit (rate asked at the confirm). Settlement discount becomes a credit note applied together. Party-level credit notes need no invoice (V, R5 A12, C5).
2. **UI/UX spec.** Excess line in the panel: "Rs 300.00 is more than the balance. Keep it as credit?" with Keep or Change amount (DOC overpayment article keeps unapplied credit; INFERRED screen). "Add a discount note" link (OUR PLAN S26-2). Customer credits card (DOC credits on Receive payment). Until slice 3: only the refusal text (Q6).
3. **Layout.**
```
Amount [ 5,300.00 ]  Balance due Rs 5,000.00
Rs 300.00 extra.  (o) Keep Rs 300.00 as credit   ( ) Change the amount
[ ] This is an advance for a service (GST due now)      <- slice 3
```
4. **Reusable components.** ReceivePaymentPanel (extended), DiscountNoteDialog, InvoiceLinkPicker, CreditBalanceCard.
5. **Frontend notes.** Feature-flag by a capabilities check (INFERRED: probe the route behaviour or a version field); no code until slice 3 lands. Key `["customer-credits", customerId]` once N-3 exists.
6. **Skills and standards.** Base, A11Y; `design:ux-copy` extra care (GST advance wording).
7. **Dependencies.** **BLOCKED:** slice 3 (draft awaiting Dhruv's OK), N-3 customer credits route, B-19 not needed. Slice 3 removes `settlementDiscountPaise` and `remainder` (V).
8. **Testing.** When built: Corners rows 1, 3 to 8, 11. Credit 1,000, apply 600 leaves 400; apply 500 more than left refused; Balance Sheet shows Customer Credits 300 gross beside Receivables 1,000 and nets to 700 on applying (V, S26-3).
9. **Expected outcome.** Extra money is never lost or hidden: it becomes visible customer credit after an explicit yes.

### BP-13 Customer credits: panel, use, undo, "Apply credit now" (P5-07, P5-08, P5-09)

1. **Requirements and workflow.** Credit sources today: credit notes and opening customer credits. Use: `POST /credit-notes/:id/applications {invoiceId, amountPaise, appliedOn}` (same customer) or the opening-credit twin. Undo: `POST /credit-note-applications/:id/undo {reversedOn}` or opening twin. After an undo offer "Apply credit now" (B3-F2, frontend only). Lists: `GET /credit-notes/:id/applications`, `GET /opening-credit-applications` (V, R5 A13).
2. **UI/UX spec.** QBO applies credit by ticking on Receive payment, or auto (DOC). We use a side panel "Use credit" from the credit card or invoice view. Credit shown as a minus line in statements (B3-F1). Undo is a reversal with a date, not a delete (DOC delete rejected). Combined credit figure with the word "Credit" (S26-1).
3. **Layout.**
```
Credits for Sunrise Public School         Credit available Rs 1,000.00
CN-001/25-26  22/10/25  left 1,000.00  [Use on invoice] [Refund]
Use credit                                    [x]
Invoice [INV-004/25-26 v]  Amount [ 600.00 ]  Date [25/10/25]
                                       [Cancel] [Use credit]
```
4. **Reusable components.** CreditBalanceCard, ApplyCreditPanel (Sheet), DataTable, ConfirmDialog, PostingConfirm.
5. **Frontend notes.** Open invoices come from `GET /reports/receivables?customerId&businessId` (V). Keys `["credit-note-applications", id]`, `["customer-credits", customerId]` (N-3). Interim without N-3: show credit on the credit-note pages only, and the customer page shows the combined figure from `/reports/customer-statement` `unappliedCreditPaise` (V).
6. **Skills and standards.** Base, A11Y; Guide sections 8, 9, 10.
7. **Dependencies.** V: applications and undo routes. MISSING: **N-3** list of open credits per customer.
8. **Testing.** Corners (Testing.md): credit 1,000, apply 600 leaves 400, invoice down 600; apply more than left refused; another customer's invoice refused; refund 400 leaves 0; cancel note after use refused (V).
9. **Expected outcome.** Credit is visible in one place and usable, undoable and refundable without mystery.

### BP-14 Refunds and refund cancel (P5-11, P5-12)

1. **Requirements and workflow.** Refund from a credit note: `POST /credit-notes/:id/refunds` (`refundedOn` required, `amountPaise`, account always picked); list `GET .../refunds`; cancel `POST /credit-note-refunds/:id/cancel {reason?}` returns `{reversalEntry}` and the credit becomes open again. Opening-credit twins. An invoice payment itself cannot be refunded: choices are goods returned (credit note), payment was a mistake (cancel payment), give money back for a credit (refund) (V, R5 A14).
2. **UI/UX spec.** QBO has several routes (DOC) and a separate refund form (GAP-LIVE): we give ONE guided dialog "What happened?" with those three choices, then the right panel (R3 OUR PLAN). Refund panel: amount (max credit left), date (no silent default), Paid from, mode, reference. Refund is its own statement row; running balance returns to 0 (S26-1).
3. **Layout.**
```
Refund Rs 1,000.00 from CN-001/25-26                [x]
Amount [ 1,000.00 ]   Date [ dd/mm/yy ]  (required)
Paid from [Choose account v]  Mode [Cash v]  Reference [..]
                                      [Cancel] [Refund customer]
```
4. **Reusable components.** RefundPanel (Sheet), WhatHappenedDialog (RadioGroup), CancelWithReversalDialog, CreditBalanceCard.
5. **Frontend notes.** Invalidate credit-note balance, refunds, payments, statement. SF-1 on save.
6. **Skills and standards.** Base, A11Y; S21-2.
7. **Dependencies.** V: all routes. Bank-line refund = slice 4 (Phase 7), not here.
8. **Testing.** Refund 400 leaves 0; refund more than left refused; cancel refund reopens credit; each cancelled separately (S26-2 (5)). Figure: CN-001 refund 1,000 (V).
9. **Expected outcome.** Money going back to a customer is always linked to a credit note and always reversible.

### BP-15 Cancel a receipt (P5-05)

1. **Requirements and workflow.** `POST /payments/:paymentId/cancel {reason?}` returns `{reversalEntry}`; reversal dated today (works in a locked year); invoice goes back to outstanding. Refused if already cancelled, customer inactive, or payment sits on a bank line. Opening-balance receipts are not cancellable here. No edit of date or method after save (Q15) (V, R5 A15).
2. **UI/UX spec.** QBO voids or deletes (DOC). We use CancelWithReversalDialog: "Rs 5,000.00 received on 25/10/25 for INV-004/25-26 goes back to unpaid. A reversal is posted dated today." Optional reason. After: row shows "Cancelled", amount kept, no strike (Guide section 6), ReversalSummary link. No Delete control.
3. **Layout.**
```
Cancel this payment?                          [x]
Rs 5,000.00 received 25/10/25 for INV-004/25-26 goes back to unpaid.
A reversal is posted today (31/10/25). The payment stays in the history.
Reason (optional) [..........]
                          [Keep payment] [Cancel payment]
```
4. **Reusable components.** CancelWithReversalDialog, ReversalSummary, StatusChip.
5. **Frontend notes.** Entry from invoice Payments tab and the payments list. Refusal text shown inside the dialog (SF-2). Invalidate invoice, payments, statement, receivables.
6. **Skills and standards.** Base, A11Y; Guide section 9 (posts money so a dialog).
7. **Dependencies.** V: cancel and `GET /payments`. Optional reason is already accepted (V).
8. **Testing.** Cancel brings the invoice back to outstanding, Trial Balance as before, audit shows original and reversal, no delete control. October event 22: INV-004 payment cancelled 31 Oct, Receivables 5,000 for Sunrise (V).
9. **Expected outcome.** A mistaken receipt is undone cleanly and visibly, never deleted.

### BP-16 Payments list (P5-06) and BP-17 Customer statement link (P5-13)

1. **Requirements and workflow.** `GET /payments?companyId=&kind=customer|supplier` rows `{id, kind, source: DOCUMENT or OPENING_BALANCE, documentId, documentNumber, partyId, partyName, amountPaise, moneyAccount, paidAt, cancelled, cancelledAt, cancellationReason}`. Statement: `GET /reports/customer-statement?customerId` (strict, no date range) with `rows[]`, `closingBalancePaise`, `unappliedCreditPaise`; closing = Receivables minus Customer Credits and may be negative (V, R5 A16, A17).
2. **UI/UX spec.** QBO's unified sales list has a Type column (VERIFIED-NOTES N4); we keep a payments-only list in v1. Opening-balance receipts shown with a small "Opening balance" tag. Cancelled rows grey with a chip. Statement types in QBO are three (DOC); ours are two later (Open items, All activity; R3 OUR PLAN). Phase 5 builds only the link: "View statement" opens the Phase 9 viewer, or until then shows the figures from the route in a simple panel (INFERRED).
3. **Layout.**
```
Payments                     [customer v] [dates] [search]
Date   Document         Customer   Amount    Into          Status
25/10  INV-004/25-26    Sunrise    5,000.00  Cash in hand  Cancelled
28/10  Opening balance  Raman      5,900.00  HDFC          Received
```
4. **Reusable components.** DataTable, StatusChip, FilterBar, LinkButton.
5. **Frontend notes.** Routes `/payments`, statement link `/reports/customer-statement?customerId=`. Keys `["payments", companyId, "customer"]`, `["customer-statement", customerId]`. Money from the route, no sums; a footer total, if wanted, needs a server figure (not shown otherwise).
6. **Skills and standards.** Base, A11Y; Guide section 6.
7. **Dependencies.** V: both routes. MISSING: payment mode and reference in rows (low ask); statement date range (S12.4 note); S26-11 statement rows after slice 2 awaiting Dhruv's OK (R5 C10).
8. **Testing.** Cancelled receipt shows Cancelled and no statement row. Sunrise statement: INV-004 5,000, CN-001 (1,000), refund 1,000, closing 5,000 (V, e2e 553-558; the S26-11 ruling is pending his OK).
9. **Expected outcome.** Every receipt is findable, cancelled ones stay visible, and the statement is one click away.

---

## 4. Shorter blueprints for Phases 6 to 11

The nine headings are condensed into seven columns: heading 3 (layout) is inside 2; heading 6 (skills) is stated once per phase. Evidence labels carry over from section 1. Every phase repeats SF-1 to SF-7 where the screen posts. Backend status is from R4 (V where R4 says built).

**Phase 6 Buy and pay.** Skills: Base, A11Y on editors. Prior: Phase 5 done. Figures: October bills PB-001 and PB-002 and expenses; Corners rows 2 and 9 (Master plan).

| Screen | 1 Requirements | 2 + 3 UI and layout | 4 Components | 5 Frontend notes | 7 Dependencies | 8 Testing | 9 Outcome |
|---|---|---|---|---|---|---|---|
| Supplier list and detail (P6-01, 02) | Search, owed, credit; tabs Bills, Expenses, Payments, Statement, Files | Table with "New supplier" side panel; detail tabs | DataTable, SidePanel, Tabs, ReportViewer | `/suppliers`, detail reads list payload | No by-id route; Supplier Balance Detail not buildable (R4) | Created via panel appears in list | Supplier picture in one place |
| Bills list, detail (P6-03, 06) | Status tabs; Pay or View; cancel with reason | Count tabs; read-only plus Activity; overdue as text | DataTable, CountTabs, StatusTimeline | Cancel refuses if payment matched to bank line | Built | PB-001, PB-002 appear with right balances | Bills tracked to paid |
| Bill editor (P6-04) | Supplier, bill no., dates, lines, Paid now or On credit | `DocumentEditor` bill mode; BackdateConfirm on finalise | DocumentEditor, LineItemsGrid | Reuse Phase 4 editor | **No draft-edit route**: edit = cancel and recreate (R4) | Bill totals equal books | Same editor, fewer bugs |
| OCR draft (P6-05) | Scan to proposed draft | Split view, "Check this" marks | SplitPane, FieldHint | Never auto-finalise | OCR response shape unknown (R4 open item 1) | Bad scan keeps file, fill by hand | Faster data entry |
| Expenses (P6-07) | Create only | One compact form | CategorySelect | One fair per document | Built | Expense appears on fair P&L | Quick entry |
| Purchase returns (P6-08) | Return against a bill | Tick lines, preview "reduces what you owe" | LineSelectTable, PreviewCallout | Plain words, "debit note" once | Built | Over-return blocked | Returns reduce payables |
| Pay supplier and credits (P6-09, 10) | Pay one bill or expense; use and undo credit | Allocation table designed, single row shipped; credit chip | AllocationTable, CreditChip | Same panel pattern as receive payment | One item per payment; overpayment to credit has no backend | Overpay refused | Payables settle |
| Payables ageing (P6-11) | Buckets | ReportViewer rows expand | ReportViewer, AgeingTable | Via Phase 9 viewer | Built | Ties to bills list | Owed picture |

**Phase 7 Bank.** Skills: Base, A11Y on register and reconcile. Figures: HDFC October reconciliation difference -354 to 0, register balances (Master plan R12).

| Screen | 1 Requirements | 2 + 3 UI and layout | 4 Components | 5 Frontend notes | 7 Dependencies | 8 Testing | 9 Outcome |
|---|---|---|---|---|---|---|---|
| Accounts and register (P7-01, 02) | Bank vs books, running balance | Account cards; single 36px register row, type chip | AccountCard, RegisterGrid, ReconcileMark | Virtualise long lists | Built; statement balance from imports only | Balances equal reports | Know the bank position |
| Import (P7-03) | CSV or JSON, remembered mapping | Wizard with sign check | ImportWizard, ColumnMapper | 20 MB base64 limit | Built | "42 added, 3 already imported" | Fewer typing errors |
| Review queue (P7-04) | One decision per line: Add, Split, Match, Transfer | Table plus right panel with "This will post" preview; keys up, down, Enter, E | ReviewRow, PostingPreview, CandidateTable | Row leaves only after server OK, 8s Undo toast | Past-month preview returns 400 without confirm (R4) | Posting matches preview | Queue to zero |
| Rules (P7-05) | Pre-fill only, first match wins | Ordered list, builder with live match count | RuleBuilder, SortableList | Never auto-post | Verify precedence | Rule applies on import | Faster review |
| Reconcile and history (P7-06, 07) | Statement balance, tick lines, finish at 0; undo latest only | Sticky header with live Difference; lists Money out and Money in | ReconciliationHeader, ClearTable | `aria-live` on Difference | Built | HDFC -354 to 0 (Master plan) | Books agree with bank |
| Transfers and vouchers (P7-08, 09) | One transfer on both accounts; money received and paid | Small forms | Form, AccountSelect | Back-dating flag unreachable over HTTP (R4) | Built | Same-account blocked | Simple entries |
| Files (P7-10) | Attach to any document | Reuse AttachmentPanel | AttachmentDropzone | 15 MiB limit | Built | Upload and remove | Evidence kept |

**Phase 8 Fairs.** Skills: Base, DV on P&L. Figures: a fair's invoices go to the host customer; fair P&L ties (Master plan).

| Screen | 1 Requirements | 2 + 3 UI and layout | 4 Components | 5 Frontend notes | 7 Dependencies | 8 Testing | 9 Outcome |
|---|---|---|---|---|---|---|---|
| Fair list, create, edit (P8-01, 02) | Name, host, dates | Table, side panel | DataTable, SidePanel | Profit per row = one call; load lazily | Edit not built | Create then list | Fairs managed |
| Fair detail and P&L (P8-03) | Sales, costs, profit, "N costs not tagged" | P&L card plus tabs | WidgetCard, Tabs | No Balance Sheet per fair (by design) | No by-id route; no fair filter on invoices or expenses | Ties to P&L report | Fair profit visible |
| Fair invoicing, incentive (P8-04, 05) | Phase 4 mode; 2-step incentive | Reuse editor; wizard dialog | DocumentEditor, WizardDialog | Host mismatch refused | Built | INV-002..004 host Sunrise; outside-fair INV-001 = 23,600 (V e2e 531) | Fair costs captured |
| Subscriptions (P8-06) | Not built | Defer | none | Hide or "Coming" | Not built | none | none |

**Phase 9 Reports.** Skills: Base, A11Y, DV. **Export correction:** .xlsx and PDF for 9 reports are built (`export-routes.ts`); CSV and JSON for 19 datasets built.

| Screen | 1 Requirements | 2 + 3 UI and layout | 4 Components | 5 Frontend notes | 7 Dependencies | 8 Testing | 9 Outcome |
|---|---|---|---|---|---|---|---|
| Home and viewer (P9-01, 02) | Find a report; set period, basis | Search, favourites, param strip, toolbar; 36px rows | ReportCard, ReportViewer, ParamStrip | Filters in the URL; only each report's own filters (strict schemas) | No route returns server "today"; favourites need local storage | Totals equal source screens | One viewer for all |
| Customize (P9-03) | Filters, show rows, number format | Right sheet about 400px, Esc closes | Sheet, FilterRow | Number format is client-side | Filters only today | Reset link works | Light customising |
| P&L, Balance Sheet, Cash Flow (P9-04) | Accrual or cash; as-at date; direct method | Plain headings; compare column | ReportViewer, MiniChart | Compare = two calls | Built | October: accrual net 13,850; cash net 11,750; cash 70,000 to 80,516; Balance Sheet 1,02,110 = 360 + 1,01,750 (Master plan) | Trusted figures |
| Statements, Balance Detail, others (P9-05, 06) | One party running balance; open items | Print prominent | ReportViewer, PrintLayout | Customer statement route has no date range | Supplier side not built | Statement ties to Receivables | Print-ready |
| Export (P9-07) | CSV, Excel, PDF | ExportMenu with "?" | ExportMenu, Tooltip | Exports what is on screen; toast with file name | Built for 9 reports | File opens in Excel | Share reports |
| Report builder (P9-08) | Not built | Defer | none | none | none | none | none |

**Phase 10 Control.** Skills: Base, A11Y.

| Screen | 1 Requirements | 2 + 3 UI and layout | 4 Components | 5 Frontend notes | 7 Dependencies | 8 Testing | 9 Outcome |
|---|---|---|---|---|---|---|---|
| Settings (P10-01) | One Save per section | Grouped cards, bordered groups | SettingsSection, FieldRow, SaveBar | Unsaved guard | Only 4 areas have backend (R4) | Save persists | Calm admin |
| FY lock (P10-02) | Lock, reopen with reason | Dialog says what stops and that cancel still works | ConfirmDialog, TypeToConfirm | Reason required in the UI | Admin override not built | Lock then post refused, cancel allowed (Master plan) | Closed years safe |
| Audit log (P10-03) | Chain verified badge | Plain sentence table | DataTable, VerifyBadge | Same data feeds AuditTrailPanel | No actor, reason, before and after, filters, paging; no verify route | Tamper a test DB, banner names first broken event | Trust |
| Import, export, backup, restore, integrity, archive (P10-04 to 07) | See section 1 | Wizards and cards | ImportWizard, CheckCard | Restore needs the desktop-shell contract first | Restore no route by design; integrity partial | Backup verify; restore later | Safe data |

**Phase 11 Home.** Skills: Base, DV.

| Screen | 1 Requirements | 2 + 3 UI and layout | 4 Components | 5 Frontend notes | 7 Dependencies | 8 Testing | 9 Outcome |
|---|---|---|---|---|---|---|---|
| Dashboard (P11-01) | Owed to you, Overdue, We owe, Cash in banks; Needs attention | Option D lean (R4); skeleton and Retry per card; fresh company shows three first-step buttons | StatTile, WidgetCard, NeedsAttentionList, MiniChart | Each card loads and fails alone | Data routes built; D6 and KPI rounding open | Tiles equal reports to the paisa | Start the day with one look |

---

## 5. Development sequence

The eight stages apply to Phase 4, then Phase 5. Rule from Master plan Part 1: no code before a confirmed plan.

| Stage | Phase 4 Sell | Phase 5 Get paid | Can start now? |
|---|---|---|---|
| 1 Research | Done (R3, R5). Optional: a human-passed pass on QBO GAP-LIVE items (estimate editor, recurring editor, invoice keyboard behaviour) | Done (R3, R5). GAP-LIVE: credits table on Receive payment, overpayment | Yes |
| 2 Requirements | Dhruv answers Q1 to Q3, Q8 to Q14, Q17 to Q23 (section 6) and OKs design calls 1 to 8; rulings into `decisions.md` | Dhruv answers Q4 to Q6, Q15, Q16 | Yes (waits on his OK) |
| 3 UI/UX planning | Confirm wireframes in BP-1 to BP-10; no mockup step except the look chosen in Phase 0 | BP-11 to BP-17 | Yes |
| 4 Component planning | Build order: PostingConfirm, StickyActionBar, LeaveGuard, DataTable extraction, StatusChip set, MoneyText, DateInput, PartyPicker, LineItemsGrid, TotalsPanel (with an "unavailable" state), DocumentEditor shell, DocumentView, Tabs, AttachmentDropzone | ReceivePaymentPanel, RefundPanel, ApplyCreditPanel, CancelWithReversalDialog, CreditBalanceCard | Yes, none needs the backend asks |
| 5 Development | Per screen, Master plan Part 1 steps 3 to 6 (contract first, layout, states, words). Order: editor with Save draft and Issue (totals as placeholder), view, attachments, print, quotations, credit notes, return-and-refund, recurring, then list wiring | Receive payment, cancel receipt, payments list, refunds, credits use and undo | Yes, except totals figures |
| 6 Integration | Switch totals to N-1 when it lands; list amounts when B-3 lands; B-19 default GST; N-2 PDF later | N-3 customer credits list; slice 3 items | Waits (see below) |
| 7 Testing | Part 1 step 7: component, integration against the real API, browser, keyboard-only, axe, screenshots at 1280 and 1024; counts in `Testing.md`; then run INV-001 to INV-004 by hand | Corners rows 1, 3 to 8, 11; receive and cancel INV-004; CN-001 refund | Per screen |
| 8 Review | Self-check in the browser pane; Dhruv accepts against his hand figures (red acceptance stops the slice); update `Testing.md`, `Progress.md`; announce commit by explicit paths | Same; Phase 5 gate per Master plan needs slices 3 to 4 finished | Per screen |

**What can start now vs what waits.**

| Item | Starts now? | Waits on |
|---|---|---|
| Shared components (PostingConfirm, StickyActionBar, DataTable, StatusChip set) | Yes | Nothing |
| Invoice editor shell, Save draft, Issue, fair mode, quotations, credit-note editor, recurring, attachments, print stylesheet | Yes, with a "Totals appear here" placeholder | Totals figures need **N-1** |
| Invoice list money columns and tiles | No | **B-3** and **B-2** (which backend this folder runs) |
| Item default GST | No (manual per-line rate works) | **B-19** |
| Invoice and credit-note PDF, company address on print | No | **N-2**, **B-7** |
| Cancel invoice reason | Works without | **N-4** (optional) |
| Customer credits panel (list across notes and opening credits) | Partly (per-note balance) | **N-3** |
| Settlement discount as a note, party-level note, overpayment as credit | No | **Batch A slice 3** (BLOCKED); slice 4 for bank-line refund (Phase 7) |
| Edit template body | No | **N-6** |
| Phase 4 start itself | Yes: Dhruv said on 8 Dec "After the research start with Phase 4&5 immediately" (S41-4) | Nothing; the build plan still gets one OK |

---

## 6. Backend asks and open questions

### 6a. Backend asks

| Id | What | Screens that wait | Priority |
|---|---|---|---|
| **N-1** | Document totals: `POST /invoices/preview` (same body, no save) returning each line's amount (the browser must not multiply qty x rate either), subtotal, discount, extra charge, per-rate tax lines, amount before rounding, round off, total; and the same fields, plus paid and balance, on `GET /invoices/:id` and credit notes (engine already has `invoiceTotalsFor`, V) | P4-02, 04, 11; P5-01 balance | Highest |
| B-3 | Invoice list amounts (`totalPaise`, `paidPaise`, `creditedPaise`, `balanceDuePaise`, `listStatus`, `daysOverdue`) and `/invoices/summary` | P4-01 | High |
| B-2 | Decide which backend this folder runs (B-3 work is "on `mvp`") | P4-01 | High (Dhruv) |
| B-19 | Default GST rate on an item | P4-02 line fill | Medium |
| N-2 | `GET /invoices/:id/pdf` and `/credit-notes/:id/pdf` | P4-06, row menu Download PDF | Later |
| B-7 | Company address and logo | P4-06, N-2 | Later |
| B-6 | Numbering read route (display only) | P4-02 hint | Low |
| N-3 | `GET /customers/:id/credits` or `GET /credits?customerId=` listing notes, opening credits and later excess with kind, left, source document; and `customerId` filter on `GET /credit-notes` | P5-07, 08, 09 | High for Phase 5 |
| N-4 | Optional `reason` on invoice cancel and credit-note cancel | P4-04, P4-12 | Low |
| N-5 | `?status=` filter or `GET /quotations` | P4-07 | Low |
| N-6 | Edit a recurring template's body | P4-15 | Low |
| N-7 (new in this plan) | Confirm whether place of supply is stored or only the document `taxType`, and the rule that derives CGST_SGST or IGST from customer state vs business state (INFERRED need; R5 does not describe it) | P4-02 | Medium |
| B-8 | `GET /customers/:id` | customer page, pickers | Medium |
| B-9 / G3 | One receipt across invoices; write-off | P5-02 | Hidden in v1 |
| B-10 | Per-customer owed on the customers list | customer list | Later |
| BF-5 / slice 3 | Overpayment as credit, party-level notes, discount as note (removes `settlementDiscountPaise`) | P5-03, 04, 10 | BLOCKED, Dhruv's OK |
| Slice 4 | Bank line to refund | Phase 7 | DRAFT |
| (low) | `paymentMode` and `paymentReference` in `GET /payments` rows | P5-06 | Low |
| New ids in this plan for R4 gaps | X-1 bill draft-edit route; X-2 OCR response shape; X-3 supplier get-by-id; X-4 fair edit and by-id and fair filters on invoices and expenses; X-5 audit log actor, reason, before and after, filters, paging; X-6 routes for audit-chain verify and integrity checks; X-7 restore (desktop-shell contract); X-8 server "today" for reports; X-9 back-dating flag for transfers and vouchers over HTTP; X-10 automatic daily backup | P6 to P10 as named in section 1 | Per phase |

### 6b. Open questions for Dhruv (recommended answer first)

Q1 to Q16 carry R5's list in short form. Q17 to Q25 are new from the design calls.

| # | Question | Recommended answer |
|---|---|---|
| Q1 | Add N-1 (`POST /invoices/preview` plus totals on `GET /invoices/:id`)? | Yes. It is the only way to keep "money only from the backend"; small |
| Q2 | Merge the `mvp` list-amount work (B-2, B-3) into this folder before Phase 4? | Yes, first; the pilot shows "-" everywhere |
| Q3 | ~~Start Phase 4 before slice 3 is approved?~~ ANSWERED by S41-4 (start Phase 4 and 5 now) | Phase 4 in full (invoice, quotation, credit note on an invoice, recurring, attachments do not need slice 3); hold the Phase 5 slice-3 parts |
| Q4 | Settlement discount on Receive payment? | Do not build it; after slice 3 add "Add a discount note". A short payment is an ordinary part payment |
| Q5 | Allocation across invoices? | Hide in v1; customer-page Receive payment asks "Which invoice?" |
| Q6 | Overpayment typed before BF-5? | Block with the server message; no keep-as-credit prompt yet |
| Q7 | Optional `reason` on invoice and note cancel (N-4)? | Yes, tiny |
| Q8 | Autosave (O14.4)? | Explicit "Save draft" and a leave warning (each save before the first takes a number, S17-8) |
| Q9 | Extra charge as named rows (O14.6)? | Keep one amount; optional label later |
| Q10 | Quotation statuses and valid-until (O14.11)? | Defer; show Draft and Converted |
| Q11 | Recurring runs make drafts, no unpaid-child skip (O14.16, 17)? | Accept for v1 and say so on screen |
| Q12 | Delete attachments on issued or cancelled documents (O14.18)? | Allow, with confirm and audit |
| Q13 | Edit an issued invoice (O14.9)? | No; guard message "cancel and create again" |
| Q14 | Print or PDF in Phase 4? | Print stylesheet now; PDF with N-2 and B-7 |
| Q15 | Payment Notes field (O15.2) and edit-after-save (O15.10)? | Omit; reverse and re-enter |
| Q16 | Customer credits panel fed by one new route (N-3)? | Yes |
| Q17 | Adopt design calls 1 to 8 as a set? | Yes (each is marked "recommendation, needs your OK" above) |
| Q18 | Keep the "On credit or Paid now" block in the editor (October INV-002 and INV-003 are cash sales)? | Yes; it is in the backend body and needed for his figures |
| Q19 | Default tax type from customer GSTIN state vs business state (needs N-7)? | Yes, with a visible Change link; "no GST" stays selectable |
| Q20 | Row height: Dhruv's 36px vs Guide section 6 (40 default, 32 compact)? | 36px; update the Guide in the same session |
| Q21 | Status word "Partly paid" (call 5) vs the Guide's "Partial"? | "Partly paid"; update the Guide vocabulary |
| Q22 | Autosave after the first save (Guide section 7 says "autosave documents")? | Explicit save only in v1, because call 6 and S17-8 are simpler to test; revisit after the pilot; update the Guide |
| Q23 | Print before address and logo exist (B-7)? | Accept for now; the print says nothing about the company address |
| Q24 | Tabs and DropdownMenu come from the already installed `radix-ui` (no install)? | Yes: checked 8 Dec, `book-buddha/node_modules/@radix-ui` has react-tabs and react-dropdown-menu (V); no install |
| Q26 | "Round off" or "Rounding" as the line's name (still open in HOT) | "Round off" (Indian invoice usage; Q23 wording) |
| Q25 | Receive payment from the customer page: go to an invoice picker step first, or hide the button until allocation exists? | Picker step ("Which invoice?") |

**Already settled by authority order (no question).** Number format and no manual numbers (S17-4, S17-9); number at first save (S17-8); refund account always picked (S21-2); everything posts (S21-3); two-checkbox confirm (S28-1 B1); no strikethrough on cancelled rows (Guide section 6, overrides R3); line-grid keys follow Guide section 7 (R3's Ctrl+Backspace and Alt+Up were suggestions).

**Not resolved in this research.** Real QBO behaviour for the estimate editor, refund receipt, recurring editor, credits on Receive payment, overpayment and invoice keyboard handling is GAP-LIVE (R3). (Client `id` format and the Radix Tabs/DropdownMenu question were checked by the orchestrator on 8 Dec: both resolved, see SF-4 and Q24.) Place of supply: the invoice body has NO place-of-supply field, only the document tax type (V `server.ts:42-48`), so N-7 stands.

---

## 7. Research files and visual references (added by the orchestrator)

- **Research behind this plan:** `plan/research (8 Dec 2026)/R3-qbo-phase4-5.md`, `R4-qbo-phases-6-11.md`, `R5-phase4-5-requirements.md`.
- **QBO screenshots (live test drive, 28 Nov):** `context/design/qbo-review/screenshots/04-money-in/` (invoices, invoice editor, receive payment) and `06-banking-and-reconciliation/`, `07-reports-and-exports/`.
- **Our planned screens:** `context/design/frontend-report/14-sales-documents.md`, `15-money-in.md` and `reference-screens/` (note R5: files 14 and 15 are out of date on per-line GST, round-off and the payments list — the backend has them).
- **Live QBO gaps:** a reCAPTCHA blocked the test drive on 8 Dec. Before slices 4.4 (quotations), 4.6 (recurring) and 5.4 (refunds) a worker fetches the full Intuit help articles for estimates, recurring transactions and refund receipts; if Dhruv clears the check in the browser pane, a live pass replaces the GAP-LIVE items.
