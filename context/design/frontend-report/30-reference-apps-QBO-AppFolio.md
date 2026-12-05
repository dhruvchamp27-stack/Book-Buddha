# Reference apps: QuickBooks Online (hands-on) and AppFolio (public pages)

> **What this is:** what we learned by *using* QuickBooks Online (QBO) as an accountant would, written for building
> Book Buddha's frontend. It covers what to copy, what not to repeat, and the evidence for each point.
> **Date:** 2 Dec 2026 (session 29, a side task). **Status:** reference material, not a decision. Every "Book Buddha"
> line below is a **proposal for Dhruv** unless it cites a decision that already exists.
> **Raw material:** `reference-screens/qbo/00-qbo-raw-notes.md` (about 520 lines, every observation),
> `reference-screens/qbo/` (239 screenshots), `reference-screens/appfolio/` (17 screenshots and notes).

## 0. How to read this

| Tag | Meaning |
|---|---|
| **[T]** | Tested hands-on: I entered the data and watched what happened |
| **[S]** | Seen only: the screen or behaviour was looked at, not driven |
| **[N]** | Not tested: listed so nobody assumes it was |
| `NNx-name` | A screenshot in `reference-screens/qbo/` (extension left off; all are `.jpg` except a few `.png`) |

**Set-up.** QBO public Test Drive (sample company "Craig's Design and Landscaping"), viewport 1366×768, desktop app's
built-in browser. Everything entered was throw-away sample data. AppFolio: public marketing pages only, no login.

**Balances moved during the session.** Hand checks are stamped with the stage they were taken at:

| Stage | What had been entered | Key balances at that point |
|---|---|---|
| A | Quote 1001 → Invoice 1039 ($297), $100 payment, Credit Memo 1040 ($54), Expense $40 billable, re-billed as Invoice 1041 ($40), Bill HR-778 $120 paid, deposit $100, bank match | Checking $1,141.00 · A/R $5,761.52 · fair income $225 / costs $40 / profit $185 |
| B | + Transfer $5,000 Checking→Savings, void of Invoice 1041, lock date 30 Nov, back-dated $25 expense, Sales Receipt 1042 + Refund 1043 ($297 each), Vendor Credit $20 | Checking −$4,181.00 · A/R $5,721.52 · fair income $225 / costs $140 / profit $85 |
| C | + reconcile Checking to 30 Nov, duplicate bill HR-778, journal entry 1 and its reversal 1R | Reconciliation report ties to the General Ledger (see §10) |

---

## 1. The short version

**Ten things worth copying**

1. **A document form that looks like the paper document.** Big type-coloured title, header band, line grid,
   totals panel on the right, sticky footer with Save and a split "Save and …" button (`04c-invoice-blank-form`).
2. **The header typography Dhruv called "perfect"**: 24px/700 title, 48px figure top-right with a small caps label
   above it (`23c-credit-memo-amount-54-HEADER-LIKED`). See §2.
3. **Live money context beside the field**: the account picker shows that account's balance as you choose it, and the
   customer box shows the customer's balance (`24a-expense-form-ai-autofill-balance`, `35d-transfer-live-balances`).
4. **Trace back to the source on every line.** Lines converted from a quote carry a 🔗 icon; hovering shows "Estimate
   #1001 · date · amount" (`21o-converted-line-link-tooltip`). Also "Linked transactions (1)" (`26b-linked-transactions-popover`).
5. **Status words a non-accountant understands**: "Overdue 19 days", "Partially paid, $143.00 due", "Due in 30 days",
   "Converted", "Applied" (`22i-invoices-partially-paid-row`).
6. **A money bar that is also a filter.** Five coloured segments (unbilled, overdue, open, paid…); clicking one filters
   the list (`07a-customers-list-money-bar`, `07b-customers-filtered-overdue`).
7. **Fair (project) page with an equation strip**: INCOME − COSTS = PROFIT, with breakdown tables under each
   (`25c-project-overview-equation-strip`, `38j-project-pnl-85-hand-check`).
8. **Report drill-down that keeps your place**: amount → transaction list → document; closing the document returns
   to the same report with the filters intact, and the link reads "Back to summary report" (`31d-pnl-drill-back-to-summary`).
9. **See the double entry of any document** ("Transaction journal", `22g-transaction-journal-dr-cr`) and **a
   before→after audit diff** with the old value struck through (`36g-audit-history-void-diff`).
10. **Reconcile shown as a live equation** with the difference going to $0.00 and a green tick (`15e-reconcile-equation-screen`,
    `40c-reconcile-difference-zero`), then a reconciliation report that ties to the ledger (`40e-reconciliation-report`).

**Ten mistakes not to repeat** (full table in §9)

1. **Void overwrites the invoice to $0.00 instead of posting a reversal**, and the voided invoice stays editable
   (`36d-voided-invoice-still-editable-banner`). Our fixed rule, cancel-with-reversal, is the right one.
2. **No warning when money goes below zero.** A $5,000 transfer from an account holding $1,141 saved silently
   (`35e-transfer-saved-no-overdraft-warning`).
3. **The locked-period prompt is Yes/No with the risky choice green**, and doesn't name the lock date (`37e-closing-date-warning-yes-no`).
4. **A date typed on one form carried into the next one**, landing a new sale inside the locked period (`38a-sales-receipt-sticky-backdate`).
5. **Duplicate document numbers are let through**: every quote was No. 1001, and a second bill HR-778 for the same
   supplier saved (warning is off by default) (`21q-estimates-list`, `40b-duplicate-bill-number-saved`).
6. **Statement rows that don't add up**: a paid-at-once sale shows 297.00 but the balance doesn't move (`39f-statement-balance-not-adding-up`).
7. **Four different wordings of "leave without saving?"**, two of them with Yes/No buttons (`12e-…`, `14d-…`, `30e-…`, `39h-…`).
8. **Delete confirmed with a green primary button** (`21l-delete-estimate-confirm-green`).
9. **Mixed formats**: dates 12/2/26 vs 12/02/2026; negatives −$54.00 vs -89.50; totals "2162.52" without separators
   (`29b-bank-deposit-selected-totals-unformatted`).
10. **System plumbing shown to the user**: a $0.00 "Payment … Created by QB Online to link credits to charges", internal
    id "148" as a journal heading, raw keys like `QUICKFILL_MULTIPLE_RESULTS` (`25e-project-transactions-real`, `22g-…`).

---

## 2. Foundations (measured from QBO's computed styles) [S]

| Token | QBO value | Note for Book Buddha |
|---|---|---|
| Font | "Avenir Next forINTUIT" (Intuit-licensed, cannot ship) | Pick a free look-alike by eye: Nunito Sans, Figtree, Mulish, Albert Sans |
| Text | #21262A main · #393A3D headings · #6B6C72 secondary | Three greys are enough |
| Background | app #F4F5F8 · cards #FFF · rail #F0F4F6 · dividers #ECEEF1 | |
| Action blue | #0077C5 / #0365AC (links, focus, checked) | Links blue; green kept for "primary/success" |
| Brand / success green | #2CA01C family; success text #108000; green action links #00892E | QBO uses green for BOTH primary buttons and links: confusing (see §9) |
| Status colours | critical #D52B1E · warning #FF6A00 · success #108000 · info #0077C5 · pending #8D9096 · draft #D4D7DC · new #C9007A · beta #008481 | A full status palette, worth copying as a set |
| Type scale | 10/11/12/14/16/20/24/34 px; body 14px; weights 400/500/600 (700 only in some form titles) | |
| Radii | pills 9999px (buttons, chips) · cards 8–12px · inputs 4px | |
| Loading | skeleton blocks shaped like the form (forms, lists); a 4-dot spinner (reports, settings) | Skeletons feel faster; use them for forms and lists |

Font and palette values are still open in `01-foundations.md` (O-F8: picked by eye from sample looks). The values above
are inputs to that choice, not decisions. Any font chosen must be self-hosted (offline-first).

**Header typography Dhruv liked** (`23c-credit-memo-amount-54-HEADER-LIKED`): title 24px / 700 / line-height 50px /
#393A3D · big right-side figure 48px / 400 · small upper-case grey label above the figure ("AMOUNT TO CREDIT",
"BALANCE DUE") · field labels 14px / 400 / #6B6C72. Also saved as a memory for future sessions.

---

## 3. Shell and navigation [S]

| Piece | What QBO does | Evidence |
|---|---|---|
| Left rail (74px) | Icon + tiny label: Create · Bookmarks · Home · Reports · All apps · PINNED apps · Customize | `01-home-dashboard` |
| Secondary panel (236px) | Opens per app; accordion of pages; active page grey pill; collapsible | `09a-chart-of-accounts` |
| Breadcrumb | Above every page title ("Accounting / Bank transactions") | `03-bank-transactions` |
| Create (+) menu | Four columns **grouped by party**: Customers · Vendors · Team · Other. Plain text links | `02-create-mega-menu` |
| Global search | One box that finds records (with status pills), jumps to pages, runs actions ("Receive payment") and lists accounts: a command palette | `08b-search-results` |
| Full-screen forms | Documents open full-screen with their own ✕; the shell is hidden | `04c-invoice-blank-form` |
| Quick view | Clicking a list row opens a right drawer (summary, activity timeline, actions) without leaving the list | `31g-row-quick-view-drawer`, `31h-quick-view-activity-timeline` |
| Record pager | "‹ Invoice 1041" in a document opened from a report steps to the next record | `31e-account-link-opens-invoice-pager` |
| Bookmarks / customise | Pin any page; show, hide or reorder rail apps | `17b-bookmarks-panel-bills-funnel`, `17c-customize-navigation-modal` |
| Narrow screens | Rail and panel collapse into a hamburger drawer; tables scroll sideways with a sticky header | `10b-narrow-hamburger-drawer` |
| Accountant vs Business view | One switch meant to change the jargon level (little difference visible in this release) | `19d-business-view-toast` |

**Proposals for Book Buddha:** party-grouped Create menu · one search box that finds and does · quick-view drawer on
list rows · documents full-screen with a predictable "close" that returns to a fixed parent screen (QBO's "Save and
close" once replayed a stale create-URL: `28e-stale-create-url-after-close`).

---

## 4. Links and easy navigation (Dhruv's question) [T]

| Where | What is a link | Where it goes | Verdict |
|---|---|---|---|
| Home widgets | Counts ("24 to review", "11 paid"), chart legend items | Filtered list or report (legend → Transaction Detail by Account, last 30 days) | Good, but they are script-only links with no address: they can't be opened in a new tab or bookmarked (`31a-donut-legend-drill-txn-detail`) |
| Report amounts | Every amount (grey, underlined on hover) | Transaction report for that account and period → document | Good chain (`31c-pnl-this-year`, `31d-pnl-drill-back-to-summary`); in some detail rows the **amount does nothing** and a text cell opens the document instead (`31b-report-row-opens-bill`) |
| Detail-report "Account name" | Blue link | Opens the **transaction**, not the account | Confusing (`31e-account-link-opens-invoice-pager`) |
| Lists | Document number, customer/supplier name | Document / party page; row click = quick view | Good |
| Documents | Customer name, "Linked transactions (1)", 🔗 on lines | Party, source documents | Good (`26b-linked-transactions-popover`) |
| Customer page summary | "$183.00 Open balance", "$0.00 Overdue" | **Not clickable** | Missed chance (`31f-customer-page-summary-not-clickable`) |
| Fair page | Customer name in the header; "View all" under open/overdue | Parent customer; filtered invoices | Good; back link is context-aware ("All projects" vs "Back to customers") (`25b-project-details-all-projects-backlink`) |
| Bank feed | Matched document "Check 75 11/05/2026"; payer names in deposits | The document; the party | Good (`30h-posted-tab-matched-undo`) |
| Statement/aging rows | Customer rows group their projects | Drill not confirmed in 12 s [N] | (`32h-aging-amount-hover-underline`) |

**Proposals:** every figure that is a total of something is a link to the rows behind it · every link is a real
address (open in new tab, bookmark, share) · link colour = blue only; green stays for buttons · back links name the
place you came from.

---

## 5. Number and date presentation [S] / [T]

| Topic | What QBO does | Problem | Proposal for Book Buddha |
|---|---|---|---|
| Decimals | Always 2 in documents and reports | — | Keep |
| Currency sign | Detail rows without "$" ("2,250.00"); totals with "$" ("$4,736.47") | Readable, but inconsistent elsewhere | Differs from the prototype, which shows ₹ on every amount (`01-foundations.md`). Proposal for Dhruv: ₹ on totals only |
| Thousands separator | Usually; **missing** on deposit totals ("2162.52") | Inconsistent | Already decided (S19-1, `01-foundations.md`): always grouped; Indian 10,00,000.00 by default, international per Settings |
| Negatives | "-89.50" (hyphen) in reports, "−$54.00" (true minus) in lists; Customize offers -100 / 100- / (100) + "show in red" (`32g-negative-number-format-options`) | Three styles in one app | Already decided (S19-1, O-F5): brackets (1,250.00) everywhere, the word "Credit" on statements, never colour alone. A report-level style choice would be new; not proposed |
| Overdrawn bank | Trial Balance shows Checking as a **credit** 3,859.00; forms show "Balance −$3,884.00" in plain grey | Accurate for accountants, baffling for others | New proposal: in plain views say "Overdrawn ₹x" (the word, not colour alone, per S19-1) |
| Abbreviations | "$5.6K" in summary strips; full cents in rows | Good split | Abbreviate only on dashboards and charts, never in ledgers |
| Zero rows | Shown ("Arizona Dept. of Revenue Payable 0.00"; "Billable Expense Income $0.00") | Noise | Hide zero rows by default; "show zero rows" toggle |
| Sub-accounts in reports | Colon paths "Job Expenses:Job Materials:Decks and Patios", no indent (Trial Balance) | Hard to read | Indented tree, as P&L already does |
| Dates | 12/2/26 in lists, 12/02/2026 in forms; timestamps with time zone | Mixed | Already decided (S19-1): one format per Settings, default DD/MM/YY; long form in messages ("5 October 2026") |
| Totals label | General Ledger "Total for Checking −$5,357.00" is the period's **movement**, not the closing balance (−4,181.00) | Misleading | Label "Net change this period"; show closing balance on its own line |

---

## 6. Screens by area

### 6.1 Bank [T]
- **Bank feed** (`30a-bank-feed-two-balances`): account cards with **two balances**, "Bank" vs "Posted" (books); tabs
  Pending / Posted / Excluded; Spent and Received as two columns; inline From/To picker; suggested category with an
  orange "!" when unsure; match suggestions written as sentences ("We found one deposit that matches the amount of
  $868.15…", `30g-match-suggestion-sentence`); **combination matches** (three invoices summing to one deposit,
  `30d-suggested-match-combination`). Matching gave **no toast**; the reversal lives on the Posted tab as "Undo"
  (`30h-posted-tab-matched-undo`). Undo is one click, no confirm, toast "Transaction undone" without saying which (`39a-undo-match-no-confirm`).
- **Deposit** (`29a-bank-deposit-form`): tick the received payments to bank; live account balance beside the account.
- **Transfer** (`35d-transfer-live-balances`): balance shown next to both accounts. **No overdraft warning** (`35e-…`).
- **Reconcile** [T]: first-use page with three plain benefits (`15a-reconcile-first-use-empty-state`); a **non-blocking**
  warning "Categorize transactions before you reconcile" (`15d-reconcile-prerequisite-warning`); the equation header
  updates live (`15f-reconcile-live-difference`); "Close without saving" makes the **safe choice the green primary**
  (`15h-reconcile-close-without-saving`, a good pattern); finish modal and report (`40d-reconciled-modal`, `40e-reconciliation-report`).
- **Register** (`09d-account-register`): two-line rows, running balance, "-Split-" link for multi-account entries.

### 6.2 Customers [T]
- **List** (`07a-customers-list-money-bar`): money bar that filters; the row action depends on state ("Receive
  payment" if a balance is owed, else "Create invoice").
- **Customer page** (`07e-customer-detail-header-summary`): left list of recently viewed customers with balances
  (switch in place); centre details; right summary (open balance, overdue). **Twelve tabs** behind a side-scroller,
  too many (`07d-customer-detail-quick-links-tour`).
- **New customer drawer** (`14a-new-customer-drawer`): icon jump-bar to sections; duplicate-name error both as a banner
  and as a link to the existing record (`14c-new-customer-duplicate-name`, a good pattern).
- **Statements** (`39c-create-statements-batch`): batch screen with every customer ticked, editable e-mail and balance;
  types Balance Forward / Open Item / Transaction (`39d-statement-types`); PDF preview (`39e-statement-preview`).

### 6.3 Pending invoices and getting paid [T]
- **Invoice list** (`11a-invoices-list-narrow`, `22i-invoices-partially-paid-row`): sorted by urgency (overdue oldest
  first → due soon → paid); status text with a second line ("Partially paid / $143.00 due"); summary strip
  Unpaid (overdue / not due) and Paid (not deposited / deposited).
- **Quick view** (`31g-row-quick-view-drawer`): total due, dates, activity timeline Opened → Sent → Viewed → Paid → Payout.
- **Receive payment** (`12c-receive-payment-auto-allocation`, `22d-receive-payment-partial-100`): typing an amount
  allocates oldest-first and ticks the rows; overpayment produces a plain sentence about the extra credit
  (`12d-receive-payment-overpayment-credit`, relevant to the overpayment item in decisions.md). After saving, the
  OPEN BALANCE column still shows the pre-payment figure, which is ambiguous. Toast carries the amount ("$100.00 payment recorded").
- **A/R aging** (`32a-ar-aging-summary-project-nesting`): a customer with fairs becomes a collapsible group with a
  "Total for <customer>" row; a single "as of" date.

### 6.4 Invoice, quote and other sales documents [T]
- **Form anatomy** (`04c-invoice-blank-form`): view tabs Edit / Email view / Payor view / PDF view; header band
  (customer, terms → due date auto, dates); line grid (drag handle, item picker with SKU and category,
  `21h-item-picker-sku-category`); totals panel; "(hidden)" suffix on fields that don't print; sticky footer.
- **Errors** (`04d-invoice-error-banner-required`, `04g-invoice-line-error`): page banner "You have one or more errors.
  Fix the fields below to continue." + red "Required" under the field + an inline line error inside row 1. Same
  pattern on refunds (`38d-refund-required-error`), a good, consistent pattern.
- **Quote (estimate) lifecycle** [T]: statuses Pending / Accepted / Converted / Declined / Closed with a vertical timeline
  Created → Sent → Accepted (`21m-estimate-status-timeline-convert-menu`); "Convert to invoice" copies lines with
  source links (`21o-converted-line-link-tooltip`); deposit request on the quote.
- **Customer picker** labels each entry "Customer" or "Project of Cool Cars" and fills bill-to from the parent
  (`21f-customer-picker-project-label`), matching our fair-under-customer model.
- **Credit memo** (`23a-credit-memo-form-autoapply-banner`): banner explains the hidden "auto-apply credits" setting
  where it matters (good). After saving, the header read **"REFUND STATUS PAID"** although nothing was refunded
  (`23d-credit-memo-saved-refund-status-paid`), which is wrong.
- **Sales receipt** (paid at once, `38c-sales-receipt-1042-saved-payment-toast`): same numbering as invoices; toast calls it a "payment".
- **Refund receipt** (`38f-refund-1043-saved-check-no`): **no link to the sale being refunded**; "Refund from" offers
  non-cash accounts such as Inventory Asset (`38e-refund-from-noncash-accounts`); default message "Thank you for your
  business and have a great day!" on a refund.

### 6.5 Suppliers and costs [T]
- **Expense** (`24a-expense-form-ai-autofill-balance`): left panel to upload a receipt for auto-fill; live balance beside
  the paying account; category picker shows the account type ("Rent or Lease — Expense", `24d-category-picker-account-type`);
  fair picker indents fairs under customers (`24e-customer-project-picker-indented`); "Billable" tick per line.
- **Bill** (`27a-bill-form-ai-panel`): terms → due date; the title updates live with the bill number; picking a supplier
  pre-fills the last bill's line (`40a-bill-prefilled-from-last-bill`), useful but the fair tag was not carried.
- **Bill payment** (`28a-bill-payment-defaulted-credit-card`): **defaulted to a credit card**, a surprising default.
- **Vendor credit** (`38g-vendor-credit-payment-date-label`): field wrongly labelled "Payment date"; missing-category error
  says "Select an account" while the column says "Category" and the cell isn't highlighted (`38h-vendor-credit-account-error`).

### 6.6 Fairs (QBO "Projects") [T]
- **List** (`25a-projects-list-income-vs-cost`): twin bars income vs cost, profit margin per project.
- **Overview** (`25c-project-overview-equation-strip`, `38j-project-pnl-85-hand-check`): 4 KPI cards + the equation strip
  + breakdown tables (income by account, cost of goods, expenses, time).
- **Transactions tab** (`25e-project-transactions-real`): every document tagged to the fair, newest first. **The $100
  payment against the fair's invoice is missing** (it was recorded against the parent customer), so the page cannot
  explain how $297 became $143 due.
- **Project reports** (`20g-project-reports-tab`): three reports, each with a one-line purpose ("Find expenses and time
  you haven't added to an invoice.").
- **Empty state** (`20a-projects-empty-state`) teaches the equation INCOME − COSTS = PROFIT before any data exists.

### 6.7 Reports [T]
- **Report centre** (`05b-reports-centre`): groups named as questions ("Who owes you", "What you owe", "For my
  accountant" holds the technical ones); star = favourite; search box finds reports by name.
- **Viewer** (`05c-report-profit-and-loss`): filters on the page (period, from/to, Cash | Accrual); paper-like sheet;
  density and zoom menu (`22h-report-density-zoom-menu`); collapsible account tree with "Total for…" rows.
- **Customize drawer** (`32b-customize-data-filters` … `32f-customize-number-format-aging`): filters with conditions,
  show rows/columns Active / All / Non-zero, number format (÷1000, no currency sign, negative style, red, decimals),
  ageing periods, header/footer choices, banded rows, column colours. "Apply changes" stays disabled until something changes.
- **Classification as columns**: P&L by Customer puts each customer (and its fairs) in columns (`33a-pnl-by-customer-columns`);
  unreadable with many customers. Proposal: per-fair P&L page plus "compare a few fairs".
- **Balance Sheet** (`34a-balance-sheet-ties`): an "as of" report but the filter shows a From–To range (inconsistent);
  an AI insight marker beside Undeposited Funds explains a 200% rise (`34b-insight-panel-undeposited`).
- **Trial Balance / General Ledger** (`35f-trial-balance-overdrawn-as-credit`, `39b-general-ledger`): balanced totals;
  GL groups by account with running balance; at 1366px the Amount and Balance columns are **off-screen right**.
- **Export / email / print** (`35h-report-export-menu`, `35i-report-email-dialog`, `35j-report-print-dialog`): export
  to Excel, Excel with grouping, PDF, CSV; e-mail dialog pre-fills subject, message and file name; print dialog has
  orientation, smart page breaks, headers on every page and a live preview.
- **Transaction journal per document** (`22g-transaction-journal-dr-cr`): Dr/Cr lines of one document, but the group is
  headed by the internal id "148" instead of the document number.

### 6.8 Settings, audit log, locking [T]
- **Settings** (`06b-settings-company-read`, `06c-settings-inline-edit-row`): read mode first; "Edit" opens only that
  row or card, with helper text saying where the value is used.
- **Audit log** (`10c-audit-log`): action pills (CREATED, EDITED…), event sentence ("Created Invoice No. 1038 for … for
  $297.00"), "View changes" drawer; per-document history timeline that exposes the ledger lines (`10e-audit-history-timeline`).
- **Close the books** [T] (`37b-close-books-date-policy`): a lock date + policy (warning only, or warning + password).
  Saving into the locked period gives the Yes/No prompt in `37e-closing-date-warning-yes-no` (see §9). Book Buddha
  already differs by ruling (S11-21): the year lock refuses outright; only an earlier month of an open year warns + confirms.

---

## 7. Cancel, void and reversal: QBO compared with our fixed rule [T]

| Step | QBO did | Book Buddha (fixed rule: cancel-with-reversal) |
|---|---|---|
| Confirm | "Void invoice?" + consequence sentence + "You can't undo this." (`36b-void-invoice-confirm`) | Same clarity; proposal: also say what the cancel releases |
| Accounting | **Overwrites** the invoice: amount 40.00 → 0.00, memo "Voided", same date, no reversing entry (`36e-voided-line-zeroed`, `36g-audit-history-void-diff`) | Keep the original; post a dated reversal |
| Feedback | No toast; the row moved and read "$0.00 · Voided" (`36c-void-no-toast-row-moved`) | Proposal: toast naming the document and amount; document lists keep the original amount, greyed, "Cancelled on <date>" (statements are already ruled: a cancelled payment shows no statement row) |
| Afterwards | Still opens in edit mode; banner says editing the total will reopen it; Delete still offered (`36d-…`, `36f-voided-more-actions-delete-offered`). Reopening was **not tested** [N] | Proposal: cancelled documents are read-only; "copy to new" instead |
| Links | The billable cost it consumed stayed "Converted" (`36h-project-billable-still-converted`); re-billing **not tested** [N] | Proposal: cancelling says in its confirm what it frees (quote, billable cost) |
| Journals | **Reverse** creates "Journal Entry #1R": Dr/Cr swapped, dated the 1st of next month, memo "Reverse of JE 1" (`40h-je-reverse-draft-1R`, `40i-je-1R-saved`) | This is our model, applied to every document type, with a real two-way link |

---

## 8. Message and copy catalogue (short UI strings, for tone) [T]

| Kind | QBO wording (short) | Verdict |
|---|---|---|
| Form error banner | "You have one or more errors. Fix the fields below to continue." + "Required" | Good: one pattern used on invoices, quotes, refunds |
| Second error banner | "Something's not quite right" + one line | Good title; but "Please balance debits and credits." **doesn't give the difference** (`39g-journal-unbalanced-error`) |
| Field error | "Enter a name" (verb first) | Good |
| Duplicate party | Banner + link "A customer with this name already exists" | Good: the error leads to the fix |
| Confirm (good) | "Void invoice?" / consequence / "You can't undo this." | Good |
| Confirm (bad) | "Delete estimate?" with a **green** Delete; closing-date prompt with **Yes/No** | Bad |
| Leave dialogs | 4 versions: "Leave without saving?" [Cancel][Leave without saving] · "Do you want to leave without saving?" [No][Yes] · "Leave without matching?" [Cancel][Leave] · "Cancel Transaction?" [No][Yes] | Pick one: verb buttons, safe choice primary |
| Toasts | "$100.00 payment recorded", "Expense $25.00 saved", "Bill HR-778 saved" vs "Transfer saved", "Transaction undone", none at all on match/void | Proposal: always name the document and the amount |
| Warnings | "Categorize transactions before you reconcile" (non-blocking, with a link to fix) | Good |
| Explaining a hidden setting | "Credits automatically apply to your customer's oldest invoices… Turn off auto-apply" | Good: explain the rule where it bites |
| Empty states | "Match the books to the bank records" + 3 benefits + one button; "Nothing to see here yet / Upload a document to get started" | Good |
| In-app 404 | Apology + cause, but no button to go anywhere (`35c-in-app-404-no-way-forward`) | Add one way forward |
| Coachmarks | Card with "1 of 4", Back/Next, spotlight (`07c-customer-detail-tour-coachmark`) | Fine for first use; QBO overuses them |

---

## 9. Mistakes not to repeat (deduplicated)

| # | Mistake | Evidence | Proposal for Book Buddha |
|---|---|---|---|
| 1 | Void = overwrite to zero, no reversal; voided document still editable | `36d-…`, `36e-…`, `36g-…` | Fixed rule already: cancel-with-reversal; cancelled = read-only (proposal) |
| 2 | No warning when a bank account goes below zero (transfer, expense, refund) | `35e-…`, `37d-…`, `38f-…`, `37g-home-bank-card-overdrawn-no-alert` | Soft warning naming the new balance; save allowed |
| 3 | Locked-period prompt: Yes/No, risky choice green, lock date not named | `37e-closing-date-warning-yes-no` | Already ruled (S11-21): the financial-YEAR lock is absolute (refuse, naming the lock); a date in an earlier month of an open year warns, names the date and month, and needs a confirm. Proposal: verb buttons "Change date" (primary) / "Save in <month>" |
| 4 | Date from the previous form carried into a new one, landing in the locked period | `38a-sales-receipt-sticky-backdate` | New documents default to today |
| 5 | Duplicate document numbers allowed; bill-number warning off by default | `21q-estimates-list`, `40b-…` | Book Buddha already numbers every document (S17-4); for supplier bill numbers warn on duplicates by default |
| 6 | Statement amount column doesn't add up for paid-at-once sales and refunds | `39f-statement-balance-not-adding-up` | Already built (A3 slice 2, `a2-statement-paid-at-once.test.ts`, under S26-1): a paid-at-once sale gets NO statement row, and notes on it show as paired rows that net to nil, so this QBO problem is already avoided |
| 7 | Refund not linked to the sale; non-cash accounts offered as refund source | `38e-…`, `38f-…` | Refund names its source document; only money accounts offered |
| 8 | A payment to a fair's invoice missing from the fair's activity | `25e-project-transactions-real` | Fair page lists every document touching the fair, payments included |
| 9 | Plumbing shown to users: $0 link payment, internal id "148", raw `QUICKFILL_…` keys | `25e-…`, `22g-…` | Never show system rows or ids; label by document number |
| 10 | Wrong words: "REFUND STATUS PAID" on an applied credit; "Payment date" on a credit; "account" vs "Category"; "payment recorded" for a sale; "Thank you for your business" on a refund | `23d-…`, `38g-…`, `38h-…`, `38c-…` | One glossary; every label reviewed against it |
| 11 | Four wordings of the leave dialog; Yes/No buttons | §8 | One dialog component, verb buttons |
| 12 | Delete styled as a green primary | `21l-delete-estimate-confirm-green` | Destructive = danger style, never primary |
| 13 | Escape closes a filled drawer with no warning (data lost) | `24b-vendor-drawer-from-payee` | Escape on a changed form asks first |
| 14 | Mixed number and date formats; unformatted totals | §5, `29b-…` | One formatter for money, one for dates |
| 15 | Silent actions: match, void, undo with no or vague toast | `30h-…`, `36c-…`, `39a-…` | Every state change confirms what changed |
| 16 | Contradictory tax messages for one party ("Tax-exempt project" vs "not tax exempt") | `26c-tax-exempt-project-contradiction` | One source of truth for tax status |
| 17 | Report links: amount does nothing, text opens the document; "Account name" opens the transaction | `31b-…`, `31e-…` | Amount = drill; names open what they name |
| 18 | Script-only links (no address) | `31a-…` | Real links everywhere |
| 19 | Money columns pushed off-screen; truncated match column; header clipped when the side panel is open | `39b-…`, `30f-bank-feed-match-column-truncated`, `27e-bill-saved-header-clipped` | Money columns pinned; test at 1366px |
| 20 | Two generations of forms and list styles in one app | `23a-…`, `35b-refund-receipt-form-old-gen`, `39i-recurring-next-date-past` | One component set |
| 21 | "As of" reports shown with a From–To filter | `34a-…`, `35f-…` | Position reports take one date |
| 22 | Recurring template's next date already past, no flag | `39i-recurring-next-date-past` | Flag "missed" schedules. [S] only; may be an artefact of the sample company's old data |
| 23 | Ambiguous open balance after a payment | `22d-…` | Show "before / after" |
| 24 | Bill payment defaulted to a credit card | `28a-…` | [S] only; may be a sample-company setting. Proposal: no suggested account, the user picks (matches S21-2, which rules this for refunds) |
| 25 | Twelve tabs on the customer page | `07d-…` | At most five; the rest in a menu |
| 26 | In-app 404 with no way forward | `35c-…` | One button back to Home |

---

## 10. Hand checks (all matched) [T]

| Stage | Figure in QBO | Hand working | Evidence |
|---|---|---|---|
| A | Fair income $225 · costs $40 · profit $185 · margin 82.2% | 275 − 50 credit = 225; 225 − 40 = 185; 185 / 225 | `25c-project-overview-equation-strip` |
| A | Cool Cars A/R $183.00 | 143 (Inv 1039 after $100 and $54) + 40 (Inv 1041) | `32a-ar-aging-summary-project-nesting` |
| A | Balance Sheet: Checking 1,141.00 · A/R 5,761.52 · Undeposited 2,062.52 | Matches the deposit screen and aging total | `34a-balance-sheet-ties` |
| B | Fair income $225 · costs $140 · profit $85 · margin 37.8% | Sale 275 and refund 275 cancel; void 1041 = 0; costs 40 + 120 − 20 | `38j-project-pnl-85-hand-check` |
| B | Customer statement total due $143.00 | 0 + 297 − 100 − 54 = 143 | `39f-statement-balance-not-adding-up` |
| B | Statements header total $5,721.52 | 5,761.52 − 40 voided | `39c-create-statements-batch` |
| B | GL Checking: 1,176.00 → −4,181.00 | −40 −120 +100 −5,000 −297; opening 1,201 − 25 back-dated | `39b-general-ledger` |
| C | Reconciliation report: register balance at 30 Nov 1,176.00 | 5,000 − 3,824 uncleared = 1,176 = GL opening | `40e-reconciliation-report` |

---

## 11. Not tested [N]

Re-opening a voided invoice by editing it · re-billing the cost released by a void · inventory quantity changes · sales-tax
filing · payroll · multi-currency · budgets · classes and locations · creating bank rules · uploading attachments ·
A/R aging amount drill (clicked, did not navigate within 12 seconds).

---

## 12. AppFolio (public marketing pages only; Dhruv asked to keep this light) [S]

The product screens are marketing mock-ups, so they show intent, not tested behaviour. Notes and 17 screenshots:
`reference-screens/appfolio/00-appfolio-raw-notes.md`. Worth keeping:
- a bill card with its **own short audit trail** on the page ("Created by … on 06/01/26 · Pending Approval")
  (`appfolio/05-payables-bill-details-audit-log`, `appfolio/06-bill-audit-log-zoom`), a natural fit for our audit log;
- status pills (Pending Approval, Active/Inactive) and account number + name shown together ("1150-1 Operating Cash");
- automation that **prepares and the human submits** ("Review and submit" → "Submitted", `appfolio/12-ai-chat-review-and-submit`);
- action counts as entry points ("7 bills to create", `appfolio/07-reimbursables-dashboard`).
