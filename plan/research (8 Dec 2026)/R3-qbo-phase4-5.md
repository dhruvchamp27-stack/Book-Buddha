# R3 - QBO patterns for Phase 4 "Sell" and Phase 5 "Get paid" (research, 8 Dec 2026)

## 0. Coverage and labels (read first)
- **VERIFIED-LIVE: NONE.** The QBO test drive (https://qbo.intuit.com/redir/testdrive) showed a reCAPTCHA "I'm not a robot" security check at once (landed on `/api/samplecompany/validated?SKU=7&bc=QBP-T39`). Per rules I stopped using the browser, touched nothing, and closed my own tab (tab-3). No live measurement (fonts, row heights, widths) was taken by me.
- **VERIFIED-NOTES** = earlier live observations by the team, cited by file:
  - N4 = `context/design/qbo-review/04-money-in.md`
  - N3 = `context/design/qbo-review/qbo-ux-review-report-initial-draft.md` section 3 (Sales Documents)
- **DOC** = Intuit public help article (URL in section 11). Paraphrased; no QBO wording beyond a few words.
- **INFERRED** = my reasoning from patterns, not seen in QBO.
- **OUR PLAN** = `frontend-report/14-sales-documents.md` (R14), `15-money-in.md` (R15), pilot S14.1 plan, decisions.md rulings (S17-4, Q23, Q24, S21-3, S25-2, S26-1/2).
- Gaps are marked **GAP-LIVE**: things the next worker with a human-passed CAPTCHA should open (estimate editor, refund receipt, recurring template editor, credits table on Receive payment, `Find by invoice no.` dialog, overpayment behaviour).

### Book Buddha overrides applied everywhere below
Indian GST (CGST+SGST vs IGST by place of supply, HSN per item), Rs Indian grouping with 2 decimals, DD/MM/YYYY, negatives in brackets, numbers given by the app (INV/QUO/CN-001/25-26, S17-4; number taken at first save even as a draft, S17-8), cancelled = reversed not deleted (no Delete anywhere), no edit of an issued invoice (SPEC 5.5), fair invoices go to the host customer, a non-accountant user (no debit/credit words), a settlement discount is a credit note (S26-2), customer statement keeps ONE running balance that may go negative (S26-1), Round off line (Q23) and GST per line (Q24) are designed now, wired later.

---
## 1. Invoice list (pilot exists - S14.1)
QBO observations
- Collapsible money bar with clickable segments (Unpaid -> Overdue / Not due; Paid -> Not deposited / Deposited). VERIFIED-NOTES (N3).
- Toolbar: Batch actions (disabled until a tick), Status dropdown, Date dropdown, split primary "Create invoice". No search box, no customer filter on the invoices list. VERIFIED-NOTES (N3).
- Rows 50px, 13px text; Status column stacks "Overdue N days" over "Partially paid, X due". Column chooser + page size 50/100/200/300 + "Save as default". VERIFIED-NOTES (N3).
- Row action swaps by state: unpaid = View/Edit + Receive payment + menu; paid = View/Edit + Print + menu. Menu has Duplicate, Send, Send reminder, Print, Void, Delete, View activity. VERIFIED-NOTES (N3).
- Statuses named by Intuit: Open, Not sent, Sent, Viewed, Partially paid, Paid, Deposited/Not deposited, Delivery error, Voided; Overdue = open balance past due date. DOC (mobile status article).
- Unified `/app/sales` list: 5-segment money bar, Type column (Invoice, Payment, Refund, Sales receipt), sticky header, sticky Total row above sticky pagination. VERIFIED-NOTES (N4).

| Aspect | QBO pattern (label) | Recommendation for Book Buddha | Components |
|---|---|---|---|
| Money tiles | clickable segments (N3) | ADOPT: pilot already has 4 tiles; tile click sets the status tab | MoneyTile row |
| Overdue | a status text + days (N3, DOC) | ADOPT as a due note, not a separate chip (D1 in pilot) | StatusChip + DueNote |
| Filters | no search/customer (N3) | REJECT QBO gap: keep search, customer, fair filters (pilot) | FilterBar |
| Row density | 50px (N3) | REJECT: keep 40/32px toggle | DataTable density |
| Row action by state | swaps Receive payment/Print (N3) | ADOPT: draft = Continue, issued/partly paid = Receive payment, paid = View | RowAction |
| Delete / Void in menu | present (N3) | REJECT Delete; keep "Cancel invoice" with reversal and plain reason | CancelWithReversalDialog |
| Unified Sales list with Type column | N4 | ADAPT later: one "All sales documents" view is nice for the owner, but not for the pilot; keep separate lists | - |
| Sticky total row + pager | N4 | ADOPT sticky header and totals row | DataTable |

---
## 2. Invoice editor (new + edit draft) - S14.2
QBO observations
- Full-screen editor over the shell (not a drawer). Opens with the customer box focused; Bill-to shows grey skeleton lines until a customer is chosen. VERIFIED-NOTES (N3).
- Invoice no. hidden until first save; invoice date = today, due date = +30 days; Save, Review and send, Print/download disabled until valid/dirty. VERIFIED-NOTES (N3).
- Header can be folded with a chevron to give the line grid more room. VERIFIED-NOTES (N3, N4).
- WYSIWYG "paper" canvas; line grid rows 50px; columns drag handle, #, product/service, description, qty, rate, amount, tax tick, delete icon; buttons Add lines / Clear all lines; also Paste line items, Export to excel, insert row. VERIFIED-NOTES (N3, N4).
- Per-line Tax is a checkbox (taxable yes/no) plus ONE sales-tax rate selector in the totals; a "See the math" link explains the tax. VERIFIED-NOTES (N3). (US model; not GST.)
- Totals (right): Subtotal, Taxable subtotal, tax, Discount with %/amount toggle and before/after-tax swap, Invoice total, "Charge a deposit", "Edit totals". VERIFIED-NOTES (N3).
- Lower left: customer note, internal note (hidden by default), statement memo, attachments (20 MB max, "Show existing"). VERIFIED-NOTES (N3).
- Shipping fee and Discount are opt-in fields switched on in the Manage/Customization drawer. DOC (create-invoices).
- Manage drawer on the right (384px, 350ms slide): Status timeline, Customization, Payment options toggles, Design, Scheduling. VERIFIED-NOTES (N3).
- Sticky footer: left links Print or download, Make recurring, More actions (Make a copy, Create credit memo, Delete, Void, Transaction journal, Audit history); right split buttons Save | v and Review and send | v. VERIFIED-NOTES (N3).
- Drafts: "Save" keeps it unsent; sending later is a Scheduling option. DOC (create-invoices; search summary).
- Product/service column offers inline "Add new" (observed for payment method combobox pattern in N4; for products INFERRED same combobox pattern).
- Dirty-form guard: native beforeunload prompt; autosaved-draft banner "You have a draft saved" with Restore link on Receive payment. VERIFIED-NOTES (N4). Whether the invoice editor has the same: GAP-LIVE.
- Auto-apply credits banner exists on the credit memo form (see section 5). VERIFIED-NOTES (N4).
- Keyboard and a11y details (tab order, Enter on last row adds a line, row-delete key): GAP-LIVE; no source found.

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Layout | full-screen editor, own page (N3) | ADOPT full page route `/invoices/new`, `/invoices/:id/edit` (R14). Not a drawer: too many fields | DocumentPage shell |
| Paper canvas | WYSIWYG (N3) | ADAPT: structured form on the left, live totals panel right; skip pretend-paper (non-accountant is helped by order, not looks). Print view is a separate DocumentView | DocumentHeader, DocumentView |
| Number | hidden until save (N3) | ADOPT exactly: read-only DocumentNumberTag appears at first save (S17-8). Show "Number is given when you first save" hint | DocumentNumberTag |
| Dates | today, +30 days (N3) | ADOPT, DD/MM/YYYY, due date clearable, not before invoice date; past-month = back-date confirm (Q12) | DateInput, BackdateConfirm |
| Customer pick | combobox, focused, skeleton bill-to (N3) | ADOPT: autofocus, create-new in a right Sheet (already built for forms); on pick fill billing/shipping and place of supply -> GST type | PartyPicker |
| Billing/shipping | Bill-to block (N3) | ADAPT: Bill-to, Ship-to ("same as billing" tick), GSTIN and place of supply shown as one read-only line with Change link | AddressBlock |
| Terms | Terms select sets due date (DOC) | ADOPT: Terms select (Due on receipt, Net 15/30/45, custom) sets due date; editing date flips Terms to Custom | TermsSelect |
| Line grid | drag, insert, delete, tax tick (N3, N4) | ADAPT: see section 10 spec; tax = rate per line (GST %) not a tick; HSN shown under item | LineItemsGrid |
| Tax display | one rate + "See the math" (N3) | ADAPT: per-line GST %; panel groups by rate: CGST x, SGST x (or IGST) per rate; "See the math" idea kept as a hover/expand breakdown | TotalsPanel |
| Discount | % or amount toggle, before/after tax swap (N3) | ADAPT: line discount + one invoice-level discount, % or Rs toggle; GST computed AFTER discount by default (Indian rule); no swap button | DiscountInput |
| Round off | none (US) | ADD: "Amount before rounding / Round off / Total" rows (Q23); design now, mark "waiting" until built | TotalsPanel |
| Extra charges | opt-in shipping fee (DOC) | ADAPT: named charge rows (Freight, Packing) with own GST; opt-in via "+ Add charge" link | ChargeRows |
| Notes | customer note + hidden internal note + statement memo (N3) | ADAPT: "Notes on the invoice" (printed), "Internal note" (collapsed, not printed). Drop statement memo | Textarea |
| Attachments | dropzone 20 MB (N3) | ADAPT: 10 MiB (backend), types limited; list with remove | AttachmentDropzone |
| Footer | sticky; Save, Review and send (N3) | ADOPT sticky bar; left Cancel, Print/Preview; right split "Save and issue" (+ Save draft, Save and new). Primary = issue, label per O14.1 | StickyActionBar |
| Draft vs final | Save keeps unsent (DOC) | ADAPT: Draft (autosaved, number already taken) vs Issued (posted). Make the difference loud: chip + "Not posted yet" note | StatusChip, DraftIndicator |
| Autosave | draft banner on payments (N4) | ADOPT for invoices per R14: debounced PUT, "Saved 10:42", leave warning every time | DraftIndicator |
| Manage drawer | accordion toggles (N3) | ADAPT: not a drawer; a small "Options" popover (Deliver over time hidden until built per O14.7). Reject Payment options/Design/Progress invoicing clutter | OptionsPopover |
| Send by email | Review and send (DOC, N3) | ADAPT: "Coming soon" greyed (D3) until email exists; Print/PDF live first | - |
| Errors | disabled Save until valid (N3) | REJECT silent-disabled: keep Save enabled, on click scroll to and mark the first bad line/field with a plain message (R14 "never dropped silently") | FieldError summary |
| Duplicate | Make a copy (N3) | ADOPT as "Duplicate" -> new draft with new number at first save | menu item |

---
## 3. Estimates (our "Quotations") - S14.4
QBO observations
- Estimate shares the invoice editor layout. Own statuses: Pending, Accepted, Rejected, Closed, Converted; Update Status lives in the list Action dropdown. DOC (convert-estimate; community results).
- Convert to invoice is in the Action column or on the estimate; Intuit says estimate should be Accepted first (some community answers say Pending also works). After all of it is invoiced the estimate becomes Converted. DOC (convert-estimate).
- Progress invoicing (bill part of an estimate) exists. DOC (progress invoices). Not for us now.
- Estimates count appears as a segment in the unified sales money bar ("0 estimates"). VERIFIED-NOTES (N4).
- Editor layout and "expiration date" field: GAP-LIVE (INFERRED from invoice).

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Where | same list as other sales (N4) | ADAPT: own screen "Quotations" (D6/O14.2), route `/quotations` | DataTable |
| Editor | same as invoice (INFERRED) | ADOPT: reuse invoice editor in quotation mode; no payment, no stock check; posts nothing | LineItemsGrid, TotalsPanel |
| Valid until | expiration date (INFERRED) | ADOPT field; Expired is worked out, not stored | DateInput, StatusChip |
| Statuses | Pending/Accepted/Rejected/Closed (DOC) | ADAPT: Draft, Sent, Accepted, Rejected, Expired, Converted. Built today: Draft + Converted only (O14.11); show the rest later | StatusChip |
| Convert | Action menu, then editable invoice (DOC) | ADOPT with confirm: "Create invoice from QUO-003?" -> opens a NEW DRAFT invoice with copied lines (own date), both linked; second attempt shows "already converted" with link | ConfirmDialog |
| Convert allowed from | Accepted preferred (DOC) | ADAPT: allowed from any live status (nothing posted yet); simpler for a shop | - |
| Fair link | n/a | KEEP: quotation for a fair goes to host customer | PartyPicker |
| Print/PDF | yes (INFERRED) | ADOPT print; label "QUOTATION" in a distinct colour | DocumentView |

---
## 4. Credit memos (our "Credit notes") - S14.5
QBO observations (all VERIFIED-NOTES N4 unless stated)
- Full-screen dialog; top alert "credits apply automatically to the customer's oldest invoices" with a Turn off auto-apply button and dismiss.
- Header: Customer, Email (+Cc/Bcc, Send later tick), Billing address, Credit memo date, Location; KPI "Amount to credit" top right; collapsible header.
- Same line grid as invoice (product, description, qty, rate, amount, tax tick); same totals block incl. discount; messages shown on the memo and on the statement; attachments.
- Footer: Cancel | Print or Preview | Make recurring | Save + Save and send.
- Loading state is four rotating dots on a blank canvas.
- A credit memo can be created from an invoice's More actions. N3/N4. It cannot be applied to a sales receipt. DOC (create-apply-credit-memos).
- The credit is applied on the Receive payment screen by ticking the credit and typing in the invoice's Payment column; or auto-applied (setting). DOC.
- Applied credit can be removed by opening the invoice, selecting the linked credit and deleting. DOC. (We never delete: use "Un-apply" as a reversal.)

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Entry | invoice More actions, + Create (N3, N4) | ADOPT: invoice view "Return goods / Credit note"; also Sidebar -> Sales -> Credit notes -> New | - |
| Against | optional customer-level (N4) | ADAPT per S26-2: raised against the customer; invoice link optional, user's choice. Backend today needs an invoice (O14.13): design for optional, ship invoice-based first | PartyPicker, InvoiceLinkPicker |
| Line meaning | free product lines (N4) | ADAPT: each line "What is this?" = Returned goods / Discount / Other (S26-2 (3)); account follows | LineTypeSelect |
| Qty limit | none seen | ADD: returnable-quantity hint and refusal on over-return (R14) | LineItemsGrid variant |
| Look | same as invoice (N4) | ADD: distinct colour band + "CREDIT NOTE" title so it is never mistaken for an invoice (R14 test 6) | DocumentHeader |
| Auto-apply banner | N4 | ADAPT: do NOT auto-apply silently. After finalise show "Credit Rs X left. Apply to invoice / Refund / Keep as credit" card (S4-1/5). Auto-apply could be an opt-in setting later | CreditBalanceCard |
| Reason | none seen | KEEP required reason (R14) | Input |
| GST | tax tick | ADOPT: GST per line mirrors the original invoice rates; "Discount, no GST change" option for commercial discount notes (S26-2 D5) | TotalsPanel |
| Cancel | Delete (DOC) | REJECT: Cancel with reversal, newest first; refused if credit used | CancelWithReversalDialog |
| Loading | rotating dots (N4) | REJECT: use skeleton consistent with other screens | LoadingState |

---
## 5. Recurring transactions - S14.7
QBO observations (DOC: create-recurring-transactions)
- Lives under Settings/gear -> Recurring transactions (a list of templates), plus "Make recurring" in the editor footer (VERIFIED-NOTES N3, N4).
- Three template types: Scheduled (created automatically), Reminder (QBO reminds you and you edit then send; shown in Tasks on the home page), Unscheduled (manual reuse as a template). DOC.
- Template: name, type, interval (day/week/month/year), start, end (date, after N occurrences, or none), days in advance to create; for invoices a "send later/print later" choice. DOC (paraphrase).
- Reminder invoices come out as drafts needing finalising (UK page). DOC.
- Feature not in the cheapest plan. DOC.
- The recurring list columns, template editor visuals: GAP-LIVE.

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Where | settings list + footer link (N3, DOC) | ADAPT: Sidebar -> Sales -> Recurring list (R14) + "Make recurring" in invoice view | DataTable |
| Types | scheduled/reminder/unscheduled (DOC) | ADAPT: two only: "Create automatically" and "Remind me" (generated as DRAFT; resolves O14.16 safely). Drop unscheduled; Duplicate covers it | RadioGroup |
| Schedule input | interval + start/end (DOC) | ADOPT in plain words: "Every 1 month from 01/04/2026 until 31/03/2027" live sentence. Half-yearly = every 6 months (backend) | ScheduleField |
| Run | auto in background (DOC) | ADAPT: offline app: generate when the app opens ("3 invoices due - create now") and a "Run due now" button with result list | ResultList |
| Next dates | n/a | ADD: preview next 3 dates in the editor | ScheduleField |
| Unpaid previous child | n/a | ADD later (spec 6.4 interlock, O14.17) | Alert |
| Pause/stop | edit/delete (DOC) | ADOPT Pause / Stop; Stop not Delete | StatusChip |
| Auto-sent emails | yes (DOC) | REJECT for now (no email) | - |

---
## 6. Attachments on a transaction - S14.8
QBO observations
- Attachments block at the bottom of every sales form: dropzone, "Max file size 20 MB", "Show existing" link to reuse already-uploaded files. VERIFIED-NOTES (N3, N4).
- Attachment visible to customers only if toggled (QBO has "include in email"): INFERRED, GAP-LIVE.

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Placement | bottom-left under notes (N3) | ADOPT in editor; in the view as a tab (R14) | AttachmentDropzone |
| Limit text | max size shown (N3) | ADOPT with our 10 MiB and allowed types in the hint | - |
| Reuse existing | "Show existing" (N3) | REJECT for v1 (adds a file library) | - |
| Remove | paperclip list (INFERRED) | ADAPT: Remove asks confirm; on issued/cancelled documents allowed but audit-logged (O14.18) | ConfirmDialog |
| Upload feedback | INFERRED | per-file progress row, plain refusal "File is bigger than 10 MB" | Toast / row error |
| Draft documents | n/a | Attachment needs the document to exist: first upload triggers draft creation (takes number) - tell the user | DraftIndicator |

---
## 7. Receive payment - S15.1/S15.2
QBO observations (VERIFIED-NOTES N4 unless stated)
- Full-screen modal "Receive Payment" with 70px top bar; History icon; Help/Close at right.
- Identification band: Customer combobox (autofocus) + "Find by invoice no." button; at right big AMOUNT RECEIVED figure over Customer balance (shows the balance once a customer is chosen).
- Two cards: left "Record or charge" (Record payment vs Charge a card/bank - not relevant to us) + 2x2 grid Payment date, Payment method (list with Add new), Reference no., Deposit to (default Undeposited Funds); right card for Amount received.
- Outstanding transactions table appears only after a customer is chosen: filter row (Find invoice no., Filter popover with date range and Overdue only), columns checkbox, Description (invoice # + date, link), Due date, Original amount, Open balance, Payment (editable). Rows about 57px; header 42px.
- Ticking an invoice fills its Payment cell with the open balance and updates Amount received, top figure and Amount to apply. Footer shows items count, pager, Amount to apply, Amount to credit, Clear payment button.
- Memo, attachments (20 MB) below. Sticky bar: Cancel (+Clear), Print, Record + "Record and close" split.
- Draft recovery banner and beforeunload guard. N4.
- Credits section for customers with credit memos: not seen (GAP-LIVE, N4 section 5). DOC: credits are listed on the same screen; tick the credit and type in the invoice's Payment column, leaving method, reference, deposit-to and amount received blank when only applying credit. DOC (create-apply-credit-memos).
- Overpayment: enter the full amount received; the excess is kept as an unapplied credit and appears under Credits next time. DOC (handle-customer-credit-overpayment; some community sourced). Refund of an accidental overpayment is a separate article. DOC.
- Auto-apply credits is a setting (Account settings -> Advanced -> Automation), applies to oldest invoice first. DOC.
- QBO has no discount field on Receive payment; discount = a credit memo applied together. Source: decisions.md S26-2 (team's own comparison), consistent with DOC above.
- Hypothesis: Amount to credit activates when received > applied. N4; consistent with DOC overpayment text.

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Layout | full-screen modal (N4) | ADAPT: full page `/payments/new` (and a Sheet when launched from one invoice, pre-filled and locked to that invoice) | PageShell / Sheet |
| Customer first | combobox, autofocus (N4) | ADOPT; plus "Find by invoice no." = type invoice number in the same box (searches invoices too) | PartyPicker |
| Big total figure + customer balance | N4 | ADOPT: summary strip "Amount received / Applied / Left over / Customer owes" in Rs | SummaryStrip |
| Open invoices table | tick, Payment cell (N4) | ADOPT = ApplyPaymentsTable; columns: tick, Invoice no., Date, Due, Total, Outstanding, Paying now | ApplyPaymentsTable |
| Auto-apply | tick fills balance (N4) | ADOPT tick-fills-balance; ADD "Apply oldest first" button (R15 S15.2) and typing Amount received first spreads oldest-first | ApplyPaymentsTable |
| Amount vs allocations | received vs applied vs to credit (N4) | ADOPT: left-over shown as "Keep as credit Rs X" with plain note; blocked until advances ledger decided (O15.4) -> until built show "Amount is more than what is owed" refusal | MoneyText |
| Payment method / reference | list + text (N4) | ADOPT; Cash, Bank, UPI, Cheque, Other (editable list); Reference label by method (UTR / cheque no.) | Select |
| Deposit to | default Undeposited Funds (N4) | REJECT Undeposited Funds concept; use "Received into" Cash/Bank account, default Cash or last used | Select |
| Charge a card | N4 | REJECT | - |
| Discount at payment | none; credit memo (S26-2) | ADOPT QBO way: short receipt = part payment; "Give a discount" link creates a Discount credit note applied together (two documents) | Dialog |
| Apply existing credits | credits section (DOC) | ADOPT: second table "Credits available" (credit note no., date, left) with ticks; applying nets the invoices; total received can be 0 | ApplyPaymentsTable (credit rows) |
| Date | today default (N4) | ADOPT today; DD/MM/YYYY; past month confirm (Q12) | DateInput |
| Backend | single invoice per payment (R15) | ADAPT: UI shows multi-invoice; save loops all-or-nothing until a receipt model exists (O15.3); say so in the build note | - |
| Memo + attachments | N4 | ADOPT Notes (needs route, O15.2), attachments later | Textarea |
| Footer | Cancel, Print, Record, Record and close (N4) | ADOPT: Cancel | Save and new | Save payment (primary); Print receipt after | StickyActionBar |
| Draft recovery | banner (N4) | ADAPT: payments are quick; use leave-warning only when dirty; no stored draft | - |
| Success | INFERRED | Toast "Rs 5,000 received; INV-001 Partly paid" + chips update on invoice | Toast |
| Errors | N/A seen | amount 0 or negative blocked; applied > received refused with plain text; double-click safe | FieldError |
| Filter | popover with dates + Overdue (N4) | ADOPT a light version: Overdue only tick + search | FilterBar |

---
## 8. Refund receipt / refund of a payment - S15.4/S15.5
QBO observations
- Refund receipt is a separate form (`/app/refundreceipt`): GAP-LIVE (N4 section 5, not opened; I also could not open it).
- DOC: for a refund of individual items/services QBO recommends a Refund receipt; for refunding a paid invoice another route is credit memo -> refund (expense/cheque) -> link in Receive payment. DOC (record-customer-refund).
- Refund rows appear in sales list as negative amounts with a "Paid" style status. VERIFIED-NOTES (N4).
- Overpayment refund = separate help article. DOC.

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Entry | many routes (DOC) - confusing | REJECT multiplicity; use ONE guided dialog "What happened?" (R15 S15.5): goods returned / payment was a mistake / give money back for a credit | RadioGroup dialog |
| Refund form | own form (DOC) | ADAPT: small Sheet "Refund Rs X from credit note CN-003": amount (max credit left), date (required, no silent default), Paid from, method, reference | Sheet |
| Posting | refund row negative (N4) | ADOPT: refund is its own statement row; running balance returns to 0 (S26-1) | StatementRow |
| Link | linked to credit memo (DOC) | ADOPT mandatory link to the credit note (matched, never twice, S25-2) | - |
| Cancel refund | n/a | ADD later (S26 D4) with reversal | CancelWithReversalDialog |

---
## 9. Customer credits/balances, customer statement, cancel payment, Paid stamp
QBO observations
- Customer balance shown on Receive payment. VERIFIED-NOTES (N4). Customer detail has a ledger with tabs. VERIFIED-NOTES (`05-customers.md`, not reread by me).
- Statements: three types (Balance forward, Open item, Transaction) with statement date and start/end date; created in batch from the Customers list (tick customers -> Batch action -> Statement), preview, Save and send; customers with no activity in range get none; past statements are listed on the customer's Statements tab to resend. Layout cannot be customised. DOC (create-send-customer-statements).
- Voided invoice stays with amount 0; deleted vanishes; voiding an invoice does not void its payment: the payment turns into a credit for the customer. DOC (void-delete). Void vs delete is the QBO risk we avoid.
- "Paid" stamp: PDF view shows an Overdue badge with due date (VERIFIED-NOTES N3); status chips on list (N3). Paid stamp on the printed copy: INFERRED/GAP-LIVE.
- Status timeline (Opened -> Sent -> Viewed -> Paid -> Payout sent) in the Manage drawer. VERIFIED-NOTES (N3).

| Aspect | QBO pattern (label) | Recommendation | Components |
|---|---|---|---|
| Customer credit view | credits on Receive payment (DOC) | ADOPT: CreditBalanceCard on customer page: credit notes, advances, "left", with Apply / Refund buttons. One combined figure (S26-1) | CreditBalanceCard |
| Statement types | 3 types (DOC) | ADAPT: two: "Open items" (default; what is unpaid) and "All activity" (running balance). Dates DD/MM/YYYY; opening balance first | StatementView |
| Statement balance | per type (DOC) | ADOPT S26-1: one running balance, may go negative, shown in brackets "(300.00) credit" with plain word | MoneyText |
| Batch statements | list batch action (DOC) | ADOPT later for Print all; first version single customer | - |
| Statement history | Statements tab (DOC) | REJECT v1 (regenerate on demand; nothing stored) | - |
| Cancel payment | void/delete (DOC) | ADOPT cancel with reversal dialog (S15.7): plain summary "Rs 5,000 received on 10/11/2026 for INV-003 goes back to unpaid", optional reason, shows the reversal afterwards; row grey with struck amount; no Delete | CancelWithReversalDialog |
| Cancel an invoice that has payments | void leaves payment as credit (DOC) | REJECT: refuse with reason "Cancel the payment first" (BUILT) | Alert |
| Paid stamp | PDF badge (N3) | ADOPT: diagonal-free, flat "PAID" / "CANCELLED" mark on the printed/PDF view; chip on screen. Overdue stays a due note, not printed | DocumentView |
| Status flow | Draft -> Sent -> Viewed -> Paid (N3, DOC) | ADAPT: Draft -> Issued -> Partly paid -> Paid; Overdue derived; Cancelled terminal (no restore). "Sent/Viewed" skipped (no email tracking) | StatusChip set |
| Timeline | 5-step timeline (N3) | ADAPT: History tab from audit log (issue, payments, credits, cancel) not a drawer | AuditTrailPanel |

---
## 10. Cross-screen reusable components and behaviour
1. **LineItemsGrid** (invoice, quotation, credit note, recurring)
   - Columns: drag handle, #, Item (combobox with inline "Add new item" Sheet), Description, HSN (read-only from item), Qty (whole number >= 1), Rate (MoneyInput), Discount (line, % or Rs), GST % (select), Amount (read-only, computed server-side figure shown).
   - Keyboard: Tab/Shift-Tab across cells; Enter in last cell of last row adds a row and focuses its Item; Ctrl+Backspace or the trash icon deletes the row (no confirm for empty row, undo toast not used on posted data); Alt+Up/Down reorders; Esc closes the combobox.
   - Behaviours: pick item fills description, rate, GST %, HSN (editable); empty trailing row always present; incomplete line (qty or amount missing) is flagged on Save, never dropped; sticky header; 40px comfortable, 32px compact rows; drag-reorder with a visible grip; "Clear all lines" asks confirm; paste from Excel in a later phase.
   - Credit-note variant: item locked, qty capped at returnable. Recurring variant: no stock check.
   - Rejects QBO: tax tickbox, 50px rows.
2. **PartyPicker** - combobox with search by name/GSTIN/phone, recent first, Inactive hidden (S18-2), "+ New customer" opens right Sheet and returns with the new party selected; after pick shows balance and credit.
3. **TotalsPanel** - right column, sticky while scrolling: Subtotal, Discount, Extra charges (named), taxable value, CGST/SGST (or IGST) split per rate, Amount before rounding, Round off (+/-), Total (large, Rs Indian grouping, brackets for negatives). Figures come from API (browser never sums money in floats; pilot rule). "Show the math" expander.
4. **StatusChip set** - Draft, Issued, Partly paid, Paid, Cancelled (invoice); Draft, Sent, Accepted, Rejected, Expired, Converted (quotation); Draft, Issued, Used up, Cancelled (credit note); Received, Cancelled (payment); Active, Paused, Ended (recurring). Colour plus text (never colour only); Overdue is a due note in red text with days. Cancelled: grey, number struck.
5. **DocumentHeader** - number tag (read-only), status chip, customer, dates, autosave indicator ("Saving...", "Saved 10:42", "Could not save - retry"), colour band per type (invoice, quotation, credit note).
6. **StickyActionBar** - fixed at bottom, always visible; left: Cancel (confirm if dirty), secondary utilities (Print, Preview, Duplicate); right: secondary buttons then one primary; split menu for variants (Save and new, Save draft). Disabled while saving (double-click safety). Same bar on all documents. Responsive: under 1024px utilities fold into a menu.
7. **AttachmentDropzone** - drop or choose, shows allowed types and 10 MiB, list rows with name/size/date/Download/Remove, plain refusal messages, toast on success.
8. **ApplyPaymentsTable** - rows of open invoices (and a second block of available credits); tick fills the outstanding; editable "Paying now" cell not above outstanding; header tick = apply oldest first; footer "Applied / Left over"; keeps selection when filtering; right-aligned money in tabular figures; empty state "Nothing is owed by this customer"; amounts with paise kept exactly.
9. **DocumentView** (read-only printable) - same data as editor, with PAID/CANCELLED mark, bank details, terms; used for print and PDF; tabs on screen: Payments, Credit notes, Attachments, History.
10. **DraftIndicator + leave guard** - first valid change takes the number (O14.4 recommendation: create on first save/first valid change, tell the user "INV-004/25-26 reserved"); warns every time on leaving an unissued draft.
11. **CancelWithReversalDialog** - plain summary of what reverses, optional reason, refusal messages from backend in plain words, outcome toast "number not reused".
12. **CreditBalanceCard**, **ScheduleField** (plain sentence + next 3 dates), **BackdateConfirm**, **LockedPeriodBanner**, **MoneyInput** (paise, Indian grouping as you type), **DateInput** (DD/MM/YYYY).
13. **State set** - loading skeleton shaped like the screen (not spinners), first-time empty with one action, error with Retry and typed content kept, "no match" with Clear filters.
14. **Responsive/a11y** (INFERRED, desktop-first per master plan): editor min 1024px; totals panel drops below the grid under 1100px; dialogs trap focus, Esc closes, Enter submits, field errors linked with aria-describedby, line-grid is a real table with row/column headers, status never colour-only.

---
## 11. Five design decisions this research points to
1. Invoice editor = full page, structured form + sticky totals panel + sticky action bar; no WYSIWYG canvas, no Manage drawer; Draft vs Issued very visible; number read-only from first save.
2. Per-line GST % with CGST/SGST/IGST split by place of supply, and a Round off row, designed now (QBO's per-line tax tick is US-style and must not be copied).
3. One Receive-payment page with an ApplyPaymentsTable (tick fills balance, Apply oldest first, left-over shown) plus a Credits block; discount = credit note applied together (S26-2); backend per-invoice, so save is all-or-nothing loop until a receipt model exists.
4. Reversal not delete: Cancel invoice/payment/credit note/refund through one CancelWithReversalDialog; QBO's void-leaves-payment-as-credit behaviour is rejected (refuse and say "cancel the payment first").
5. Status vocabulary Draft -> Issued -> Partly paid -> Paid with Overdue as a due note and Cancelled terminal; quotations get their own statuses and screen; recurring generates DRAFTS ("Remind me") or issues automatically, run when the app opens.

## 12. QBO URLs
Opened live: `https://qbo.intuit.com/redir/testdrive` -> `https://qbo.intuit.com/api/samplecompany/validated?SKU=7&bc=QBP-T39` (CAPTCHA only; nothing else opened).
Previously observed by the team (from notes, not reopened by me): `/app/invoices`, `/app/invoice`, `/app/invoice?txnId=39`, `/app/recvpayment`, `/app/creditmemo`, `/app/sales`; `/app/refundreceipt` NOT opened by anyone.
DOC articles (search results; section-summarised by tool, I did not read every page in full):
- https://quickbooks.intuit.com/learn-support/en-us/help-article/invoicing/create-invoices-quickbooks-online/L7gSzvCld_US_en_US (fetched)
- https://quickbooks.intuit.com/learn-support/en-us/help-article/customer-refunds-credits/handle-customer-credit-overpayment-quickbooks/L1Z4OZkKB_US_en_US (fetched)
- https://quickbooks.intuit.com/learn-support/en-us/help-article/recurring-transactions/create-recurring-transactions-quickbooks-online/L3WoKX2R8_US_en_US (search summary)
- https://quickbooks.intuit.com/learn-support/en-us/help-article/invoicing/convert-estimate-invoice-quickbooks-online/L2dAsWOiq_US_en_US (search summary)
- https://quickbooks.intuit.com/learn-support/en-global/help-article/list-management/void-delete-transactions-quickbooks-online/L5sZV8GYh_ROW_en (search summary)
- https://quickbooks.intuit.com/learn-support/en-us/help-article/customer-statements/create-send-customer-statements-quickbooks-online/L8bvb69Gg_US_en_US (search summary)
- https://quickbooks.intuit.com/learn-support/en-us/help-article/customer-refunds-credits/create-apply-credit-memos-delayed-credits-online/L5kne9EiI_US_en_US (search summary)
- https://quickbooks.intuit.com/learn-support/en-us/help-article/customer-refunds-credits/record-customer-refund-quickbooks-online/L5PbCkJk8_US_en_US (search summary)
- https://quickbooks.intuit.com/learn-support/en-us/help-article/mobile-apps/track-status-invoices-quickbooks-online-mobile-app/L94Lx4kcz_US_en_US (search summary)

## 13. Follow-ups for a human-assisted browser pass (GAP-LIVE list)
Estimate editor and Expiration/Status controls; refund receipt form; recurring template editor and list columns; Receive payment with a customer who has credits; Find by invoice no. dialog; overpayment and over-apply error messages; invoice editor keyboard (Tab order, Enter on last row, delete), autosave/draft banner on invoices; product inline "Add new"; Paid stamp on PDF view; empty/error states of the invoice list.
