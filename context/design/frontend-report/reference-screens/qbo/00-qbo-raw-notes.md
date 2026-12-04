# QBO walk notes (raw, 2 Dec 2026) — Test Drive sample company, viewport 1366x768

## Foundations (measured via computed styles)
- Font: "Avenir Next forINTUIT" → avenir, helvetica, sans-serif. Body 14px, text #21262A / #393A3D, secondary #6B6C72.
- App bg #F4F5F8 (light grey), cards #FFF; left rail bg #F0F4F6; dividers #ECEEF1.
- Type scale seen: 10/11/12/14/16/20/24/34px. Most text 14px w500/600; labels 12px w600 caps; card titles 16 w600; page "Welcome!" 34px w500.
- Weights: 400/500/600 only (no 700).
- Link/action blue #0365AC / #0077C5 (focus, checkbox checked). Brand green #2CA01C family (#108000 success text; #53B700 bar).
- Status palette (badge tokens): critical #D52B1E · warning #FF6A00 · success #108000 · info #0077C5 · pending #8D9096 · draft #D4D7DC (text #6B6C72) · new #C9007A · beta #008481.
- Radii: pills 9999px (chips, buttons) most common; cards 8–12px; inputs 4px; 6px misc.
- Token naming: ~550 CSS vars, component-scoped (ids-badge-*, ids-checkbox-*, inline-validation-*), size scale size4=16px; fontSize2=14 / 3=16 / 4=20.
- Inline validation tokens: description grey, negative message red #D52B1E with red icon, attention icon orange, positive icon green; icon spacing 8, top 8 / bottom 4.
- Checkbox states incl. warning (orange border + 10% amber fill) and error (red border + 10% red fill).

## Shell
- Left rail: 74px wide, icon + tiny label stacked (Create (+), Bookmarks, Home, Reports, All apps, then PINNED section: Accounting, Expenses, Sales …). Rail bg #F0F4F6. Active item = dark filled rounded square icon.
- Top bar: 57px, white, left = company name ("Sample Company"), centre = big search "Navigate. Find transactions, contacts, help, reports, and more.", right = avatar, (feedback?), help ?, gear, notifications, assistant icon.
- Bottom promo banner (dismissible X) with one green primary button "Set it up".

## Home (dashboard)
- "Welcome!" centred big title; top-right "Customize" + "Privacy" (eye — hides amounts).
- Row of app pills (icon + label, horizontally scrolling with > arrow): Accounting, Expenses & Pay Bills, Sales & Get Paid, Customer Hub, Payroll, Team, Time, Inventory, Sales Tax, Business Tax, Marketing.
- "Create actions" chip row: Get paid online, Create invoice, Record expense, Add bank deposit, Create check, "Show all".
- "Business at a glance" 3-col card grid. Card = small CAPS label title + body + footer link/CTA:
  - NEEDS ATTENTION (empty state: line + illustration + "Create a task").
  - BANK ACCOUNTS: "As of today", "Just updated" + refresh icon, total balance (negative shown as –$3,422 with info icon), per account: Bank balance vs In QuickBooks, "Updated moments ago", "25 to review" link. Footer "Go to registers".
  - SALES & GET PAID FUNNEL: Not paid / Paid (9 paid) / Deposited (3 deposited) with "Request payment" CTA.
  - PROFIT & LOSS: period dropdown "Last month"; Net profit; % badge; "Up 436% from"; Income / Expenses horizontal bars, solid = reviewed, hatched = "to review"; link "Analyze my profit & loss".
  - EXPENSES: donut-ish, "Spending for last 30 days", "Down 56% from prior 30 days", top categories + Other; CTA "Categorize 14 transactions".
- Pattern: every widget ends with ONE next action (review / categorize / request payment). Counts as links ("25 to review").

## Create (+) mega-menu (rail top)
- Opens a 4-column flyout grouped BY PARTY: Customers (Invoice, Receive payment, Statement, Estimate, Credit memo, Sales receipt, Recurring payment, Refund receipt, Delayed credit, Delayed charge, Add customer) · Vendors (Expense, Check, Bill, Pay bills, Purchase order, Vendor credit, Credit card credit, Print checks, Add vendor) · Team (Payroll [premium gem icon], Single time activity, Weekly timesheet, Add contractor) · Other (Task, Bank deposit, Transfer, Journal entry, Inventory adjustment, Pay down credit card, Add product/service, New chat [pink dot = new]).
- Plain text links, no icons, column headings bold. Locked/premium features marked with a gem icon, not hidden.
- The Create rail button turns green-filled while open. Esc closes.

## Navigation model (two levels)
- Rail (74px) = global: Create · Bookmarks · Home · Reports · All apps · PINNED apps (user-pinned, e.g. Accounting/Expenses/Sales) · Customize (bottom).
- Clicking an app opens a 236px secondary panel "ALL APPS" (collapsible via ≡← icon, collapsed state leaves ≡→ toggle at page top-left). Panel = accordion of apps with chevrons; active page highlighted grey pill; bookmark icon on hover of a row.
- Breadcrumb above every page title: "Accounting / Bank transactions".
- Sitemap (route → label):
  - Accounting: Bank transactions /banking · Integration transactions · Receipts · Reconcile · Rules /olbrules · Chart of accounts · Recurring transactions · My accountant
  - Expenses & Bills: Overview · Expense transactions · Vendors · Bills · Bill payments · Mileage · Contractors · 1099s
  - Sales & Get Paid: Overview · Sales transactions · Invoices · Recurring payments · Sales orders · Sales channels · Payouts · Products & services
  - Customer Hub: Overview · Customers & leads · Estimates · Appointments · Reviews
  - Team: Employees · Contractors   - Time: Time entries · Schedule
  - Inventory: Overview · Inventory · Purchase orders · Item receipts · Sales orders · Shipping labels
  - Sales Tax: Overview   - Business Tax: Overview · Tax summary   - Marketing
- Each app has an "Overview" landing page first, then lists.

## Bank transactions (/app/banking) — key reference for our Banking
- Header: breadcrumb, H1 "Bank transactions" (~30px), right: "Give feedback", pop-out & fullscreen icons; actions: "Update" (refresh icon, text button), "Requests" (outline green), "Link account" (solid green split-button with ▾).
- Account picker "Checking ▾" with round icon. Then horizontal carousel of account CARDS: name, count badge (25), "Bank: -$3,621.93" bold, "Posted: $1,201.00", edit pencil, sync "0m". Selected card = green border.
- Segmented tabs: Pending (25) | Posted | Excluded. Right-side text links: "Switch to previous version", "Go to bank register".
- Toolbar: Search box w/ magnifier, date filter "All dates" w/ calendar icon, dropdown "All transactions (25)"; right: "1-25 of 25", pager "< Page [1] of 1 >", print, export, gear (column settings).
- Table: checkbox, Date ▾ (sortable), Bank description, Spent, Received (two money columns, not +/-), attachment (+), memo (+), From/To (inline select "Select vendor"/"Select customer"), Match/Categorize (shows suggested category with orange (!) icon when uncertain, or "MATCH" label + matched doc "Check 75 - 11/05/2026 · Hicks Hardware · -$228.75" or "2 matches found"), Action column sticky right: "Post ▾" / "Match ▾" link-buttons.
- Row click → expands INLINE (accordion) with segmented "Match | Categorize", full bank description, type select (Deposit), customer, category, product/service, Memo textarea, Files "Upload"; footer buttons Post (solid green) · Split (outline) · Create rule · Exclude (text links).
- Table header sticky; zebra-free rows, light row dividers; hover row grey.
- Loading state: plain centred "Loading…" in table body.

## Invoice form (/app/invoice) — key reference for every document screen
- Opens FULL-SCREEN (shell hidden): top bar = clock/history icon + title "Invoice" (becomes "Invoice 1038" after save) · right: help ?, assistant, X close.
- Loading = grey SKELETON blocks shaped like the form (not a spinner).
- First-visit "NEW" feature modal (pink NEW pill, screenshot, headline, 1-line explanation, single green "Sounds good").
- View tabs under title: Edit | Email view | Payor view | PDF view (preview what the customer will see). Right: Receive payment (appears after save), Manage (opens right drawer), Take tour, Feedback.
- Body styled as the PAPER document: white sheet, big blue "INVOICE", company block + "Edit company", logo placeholder w/ pencil, "Balance due (hidden): $0.00" top-right.
- Header fields sit in a light-blue band: customer combobox, email, Cc/Bcc link, Bill to (multi-line address), "Edit Customer"; Terms (Net 30) → auto Due date; Invoice date w/ calendar icon. Band collapsible (^ chevron).
- Customer combobox: "+ Add new" first row, then names with greyed type label "Customer" right-aligned.
- Choosing a customer opens a RIGHT DRAWER "Suggested transactions" (unbilled time/expenses to pull in) — "Add" per card, "Add all", Filter.
- Line grid: drag handle ⋮⋮, #, Product/service, Description, Qty, Rate, Amount, Tax rate, Tax checkbox, trash icon on hover; (+) add-line icon at left of active row; always one empty row at bottom. Under grid: "Add product or service ▾" + "Clear all lines". Grid tools: import / paste icons.
- Item picker: "+ Add new" first; two columns: Name (+ SKU under it in grey italic) | Description (+ category path "Design > Fountains" in grey italic).
- Picking an item auto-fills description, qty 1, rate, amount; tax checkbox ticks.
- Totals panel right: Subtotal · Discount [0%] with %/$ toggle · Taxable subtotal · Select sales tax rate · Sales tax + "See the math" · Invoice total · "+ Charge a deposit" · "Edit totals".
- Left under grid: Customer payment options (card logos), Note to customer, Internal customer notes (hidden), Memo on statement (hidden), Attachments "Add attachment · Max file size: 20 MB · Show existing". "(hidden)" suffix = not printed on the document.
- STICKY FOOTER bar: left text links "Print or download", "Make recurring", "More actions" (after save); right: "Save ▾" (outline split: Save and new / Save and close) + "Review and send ▾" (solid green split).
- Saving: button text becomes "Saving…" and everything greys out; then TOAST top-centre: green ✓ "Invoice 1038 saved" + "Close" link (auto-dismisses).
- More actions menu: Make a copy · Create a credit memo · Delete · Create shipping label (gem) · Void · Transaction journal · Audit history.
- History icon (top-left) → "Recent Transactions" popover: 10 rows, doc no · date · amount · customer, all links, "View More".
- Manage drawer: accordion sections Status · Suggestions · Customization · Payment options · Design; "Edit default settings" link.

### Errors & confirmations seen
- Save with no customer → page-top banner (grey box, red ▲ icon): "You have one or more errors. Fix the fields below to continue." + field turns red border + red ▲ "Required" under it; line grid shows red ▲ "Enter at least one line item." inside row 1. Banner disappears as soon as fields are fixed; line error clears on item pick.
- Void confirm modal: centred, orange (!) icon, title "Void invoice?", body states consequence (balance goes to zero, customer can't pay) + "You can't undo this.", buttons Cancel (outline) + "Void Invoice" (verb-labelled, green). X close top-right.

## Reports centre (/app/standardreports)
- Loading: green 4-dot spinner centred (page-level), distinct from form skeletons.
- Secondary panel "REPORTS & ANALYTICS": Standard reports · Custom reports · Management reports · KPIs · Financial planning ▸ Cash flow (• new dot) · Budgets.
- Top: "Type report name here" search combobox; right "Ask a question BETA" (AI). Dismissible info banner (sparkle icon + "View forecast" link + X).
- Body = collapsible CARDS per question-shaped group: Favorites · Business overview · Who owes you · What you owe · Expenses and vendors · Sales tax · Employees · For my accountant · Payroll · Time. Group names are PLAIN-ENGLISH QUESTIONS ("Who owes you", "What you owe"), not accounting jargon.
- Each report row: name link · star (favourite, filled green when on) · ⋮ menu. Two columns per card.
- For my accountant group holds Trial Balance, General Ledger, Journal, Account List, Invalid Journal Transactions, Reconciliation Reports, Transaction Detail by Account etc. — technical reports quarantined in one group.

## Report viewer (Profit and Loss)
- Top-left "< Back to reports" (green link). Right: New updates · Learn more · Give feedback.
- Filter bar ON the page (not hidden): Report period select ("This year to date") · From [date] · To [date] · Accounting method segmented Cash | Accrual · ⋮ more. Right: "Customize" (outline, pink dot) + "Save As" (solid green).
- Report sheet = centred white "paper" with toolbar: "Compact | 100% ▾" density/zoom, refresh, email, print, export, ⋮, "Insights" (count), "Ask a question BETA".
- Header centred: company name (bold ~20px) / report name / date range.
- Rows: collapsible tree (▾) Income > Landscaping Services > Job Materials > lines; "Total for Job Materials" bold with top rule; indentation per level; amounts right-aligned, 2 decimals, negatives "-89.50" (no brackets, no red by default); section totals with $ sign.
- Every amount is a LINK → drill-down "Transaction Report" for that account & period; breadcrumb back = "< Back to summary report". Drill-down columns sortable (↑ ⇅ icons), resizable, column ⋮ menu; grouped rows with counts "Plants and Soil (8)".
- Customize = right drawer (≈420px) with tabs Data | Visual; accordion sections: Filters (Filter by…, Clear all) · Show non-zero or active (rows/columns: Active/All/Non-zero radios) · Calculated fields · Number format (Divide by 1000, Don't show currency symbol, Negative numbers: show in red, Decimals) · Edit section titles (rename Income/COGS/Gross Profit/...). Footer: Cancel + "Apply changes" (disabled until something changes).

## Gear (settings) mega-menu
- 4 columns: YOUR COMPANY (Account and settings, Manage users, Custom form styles, Default report settings, Chart of accounts, Workers' comp, Get the desktop app, Get the mobile app, Additional info •) · LISTS (All lists, Products and services, Recurring transactions, Attachments, Custom fields, Rules) · TOOLS (Reclassify transactions, Order checks ↗, Import data, Import desktop data, Export data, Reconcile, Budgeting, Audit log, Share screen, Resolution center) · PROFILE (Subscriptions and billing, What's new, Discover more NEW, Feedback, Privacy, Your Privacy Choices).
- Footer: "Video tutorials" (play icon) left; right "Switch from Accountant view to Business view" (?) — TWO UI MODES: accountant terminology vs business-owner terminology. Directly relevant to our non-accountant user.
- External-link items marked ↗; new items marked pink NEW pill or pink dot.

## Settings (/app/accountsettings)
- Full-screen page "Settings" with own close X; LEFT vertical tabs: Company · Usage · Reports · Lending · Accounting · Sales · Inventory · Expenses · Time · Inbox · Wallet · Advanced. Active tab = dark-green left bar + grey fill.
- Footer links: Privacy | Security | Terms of Service.
- READ MODE by default: each section is a white card, heading + "Edit" link top-right; rows show label (left) and current value (right, bold) — e.g. "None listed" for blanks.
- Company info: row-per-field (Name, Address, Email, Phone, Website, Industry) each with its own Edit. Edit expands ONLY that row inline, green outline, with helper text explaining where the value is used ("Shown on sales forms…"), + Cancel / Save (dark green).
- Advanced: section cards — Accounting (First month of fiscal year, First month of tax year, Accounting method, Close the books) · Chart of accounts (Enable account numbers, Discount account, …) · Categories (Track classes / locations) · Automation (Pre-fill forms, Automatically apply credits, Automatically apply bill payments…) · Projects · Currency (Home currency, Multicurrency) · Other preferences (Date format, Currency format, duplicate-number WARNINGS for check / bill / journal numbers, "Notify me if inactive for 1 hour").
- Section Edit turns the whole card into a form (selects + toggles, (i) info icons per label), Cancel / Save at card bottom.
- Close the books: toggle → reveals Closing date + policy select: "Allow changes after viewing a warning" / "…after viewing a warning and entering password". (Our FY lock + back-dating confirm map onto this.)

## Customers list (/app/customers)
- Breadcrumb "Customer Hub / Customers & leads", H1 ~34px, sub-tabs Customers | Leads (underline tabs). Link "Check out the new view with filters" (opt-in to redesigned list).
- Actions right: "Customer types" (outline) + "New customer ▾" (solid green split).
- MONEY BAR: 5 coloured segments, each = big amount + count label: $0 "0 estimates" (light blue) · $750 "Unbilled income" (purple) · $1,526 "10 overdue invoices" (orange) · $5,579 "21 open invoices and credits" (grey) · $2,916 "10 recently paid" (green). Collapsible (^). Clicking a segment FILTERS the list → chip row "Filter: [OVERDUE INVOICES] Clear filter / View all"; the segment visually raises.
- Table: Search box; print + export icons; "Customize" columns. Columns NAME ↑ (sortable, bold), COMPANY NAME, PHONE, OPEN BALANCE (right-aligned), ACTION = context-aware primary link per row: "Receive payment" if balance > 0, "Create invoice" if zero; ▾ for more.
- Loading rows: grey skeleton bars per cell.

## Customer detail (/app/customerdetail?nameId=1) — reference for our Customer page / Balance Detail
- Three-zone layout: LEFT list panel (≈150px: "Search by name or details", sort Recent | Name, "Recently viewed customers" with balance under each name, + add, collapse) · CENTRE header card (name H2 + email/phone icons; Company, Billing address, Notes "Add notes", Custom Fields ✎) · RIGHT "SUMMARY" card: $536.00 Open Balance (yellow bar marker) · $239.00 Overdue payment (red bar marker).
- Top: "< Customers" back link; right "Give feedback", "Edit ▾", "New transaction ▾" (solid green).
- Tabs (horizontal, scrollable with ◂ ▸): Transaction List · Activity Feed · Statements · Recurring Transactions · Customer Details · Late Fees · Documents & Media BETA · Notes · Tasks NEW · Opportunities · Conversations NEW.
- Transaction List filters: Batch actions ▾ (disabled until rows ticked) · Type "All plus deposits" · Status · Date. Columns: Date, Type, No., Customer, Memo, Amount, Status, Action (+ print, export, ⋮ "quick links" e.g. deleted transactions).
- STATUS vocabulary (plain-English, computed): "Due in 30 days" · "Overdue 19 days" + 2nd line "Partially paid, $239.00 due" · "Paid" (green ✓ circle) · "Closed" (green ✓) · "Open" · "Applied" (credit memo). Negative amounts with true minus "−$220.00". System-made rows say so in Memo ("Created by QB Online to link credits to charges.").
- Row actions are context-aware: View/Edit + Receive payment (open invoice) · Print (paid) · Convert to invoice (time charge).
- Footer: Total row; pager "First Previous 1–12 of 12 Next Last".
- Guided tour coachmarks on first visit: white card w/ pointer, title + 1-sentence body, "1 of 4", Back / Next (green), X; background dimmed except target (spotlight).

## Global search (top bar) — reference for our command bar
- Click → expands into a big overlay (~560px) anchored under the bar, green-outlined input with clear X. Skeleton rows while searching.
- Result groups: first two rows = "Search | fountain" (full search) and "Ask Intuit Intelligence | fountain" (AI). Then "Transactions": each row = type icon ⇆ · Type | No. | Party | Date | Amount | Memo with the matched word BOLD · status pill on right (clock "Open", orange ! "Overdue"). Then "Jump to": actions & pages (Receive payment, Reports, Cash flow, Create transfer, Create recurring invoice, "Show 5 more"). Then "Ledger Accounts" (full account path).
- Footer: "Advanced transactions search for more results" link + "Were these results helpful? 👍 👎".
- So search = navigate + find records + run actions in ONE box (command palette).

## Assistant / help panel (? icon)
- Opens a DOCKED right panel (~300px) "Intuit Intelligence BETA" with expand / ⋮ / X; it PUSHES the page narrower (page reflows responsively: customer header stacks) instead of overlaying. Disclaimer at bottom ("can make mistakes … How we use AI" link).

## Chart of accounts (/app/chartofaccounts)
- Actions: "Clean up ▾" (outline) · "Run report" (outline) · "New account ▾" (solid green split). Filter box "Filter by name or number" + type select "All". Pager "< Previous 1 - 75 Next >". Icons: edit-in-bulk, print, gear.
- Columns: Name · Account type (sortable ↑) + small grey TAG chip "BAL" or "P&L" (tells non-accountants which statement the account lands on) · Detail type · QuickBooks balance · Bank balance · Action ("View register ▾" for balance-sheet accounts, "Run report ▾" for P&L accounts).
- Sub-accounts shown indented with "↳".
- New account = RIGHT DRAWER (≈ 330px of 800; full height) not a page: Account name* · Account type* (i) · Detail type* (disabled until type picked — dependent field) · "Make this a subaccount" checkbox · Description · "Lock account" toggle w/ padlock icons. Footer: "Video tutorials" link left; Cancel (outline) + Save ▾ (green split). Required fields marked with *.
- Account type dropdown = GROUPED by CAPS headers ASSET (Bank, Accounts receivable (A/R), Other Current Assets, Fixed Assets, Other Assets) · LIABILITY (Credit Card, Accounts payable (A/P), Other Current Liabilities, Long Term Liabilities) · EQUITY · INCOME · EXPENSE…

## Register (/app/register?accountId=…)
- Breadcrumb Accounting / Chart of accounts / Asset Register. H1 "Asset Register"; account switcher select ("Truck:Original Cost"); top-right "Reconcile" (green) and ENDING BALANCE label + big amount $13,495.00.
- Two-line rows (Date / Ref no.+Type / Payee+Account / Memo / Decrease / Increase / ✓ (R = reconciled) / Balance). "-Split-" link when multiple accounts. Inline "Add journal entry ▾" row at top. Filter funnel "▾ All". Pager with "Go to: 1 of 1 · < First Previous 1-1 of 1 Next Last >".

## Audit log (/app/auditlog) — reference for our tamper-evident log screen
- Grey header band "Audit Log" (light weight ~30px) + "Give feedback" + outline link "Intuit Intelligence Audit Log →" (AI actions logged SEPARATELY). Coachmark tooltip (dark) explains new link.
- Filters row: User (All Users) · Date ("Date Changed: This Month") · Events (All events) · Search · toggle "Show full event". Icons: gear, print, export.
- Columns: TIMESTAMP ↓ (?) · USER · ACTION · EVENT · HISTORY.
- ACTION = small uppercase pill with icon: ✎ EDITED (grey) · + CREATED (green) · SIGN IN · SIGN OUT · ADDED · CHANGED SETTINGS. Users incl. "System Administration" for system-made changes.
- EVENT = bold link to the record ("Invoice No. 1038") + sentence under it ("Created Invoice No. 1038 for Amy's Bird Sanctuary for $297.00"), expandable ^.
- HISTORY = "View Changes" (right drawer "Changes from previous version") and "View History".
- Pager "1 - 50 of 396 items < Page [1] of 8 >".
- Audit History page (/app/audithistory?txnId=…): "← Audit Log" back; "History of this transaction: Invoice No. 1038 ID: 145" + print; note "You can see up to seven years of history". Vertical TIMELINE (green dots) of versions, each = full snapshot of header fields + a LINE TABLE that exposes the ledger lines: line 0 Accounts Receivable 297.00 · line 1 Sales of Product Income 275.00 · line 2 Board of Equalization Payable (tax) 22.00 — i.e. the double-entry is visible here. Right drawer "Transaction History": View Mode "Show Timeline", list of versions ("Added by Craig Carlson", "Indirect edit by System") with the selected one green-highlighted. Times shown with timezone.

## Responsive behaviour (seen when the pane narrowed to ~800px)
- Rail + secondary panel collapse into a HAMBURGER; top bar becomes: ☰ · company name · bookmark · search ICON · ⋮ · avatar · assistant.
- Hamburger opens a left drawer: logo, company name, full-width "⊕ Create" (outline), then Home, Reports ▾, Accounting ▾, Expenses ▾, Sales ▾, Customers ▾, Payroll (gem), Team ▾, Time ▾… (single accordion list, icons + labels).
- Filters wrap to multiple lines; tables scroll horizontally with sticky header.
- At mid-width the PINNED rail section collapses to "••• More".

## Invoices list (/app/invoices)
- Promo card at top "FOR YOU · because you take payments" (explains WHY it is shown) + "Set it up free" / "Compare rates".
- AI drop-zone line: "Share a spreadsheet or files and I'll create the invoices for you. [Add files]".
- Summary strip, two groups: Unpaid (Last 365 days) $5.6K = Overdue $1.5K + Not due yet $4.1K (bar) · Paid (Last 30 days) $3.7K = Not deposited $2.1K + Deposited $1.6K. Compact "$5.6K" abbreviations in summaries, full cents in rows.
- Tab "All invoices"; filters Status, Date; "Create invoice" primary.
- Default sort = urgency: Overdue (oldest first) → Due tomorrow → Due today → Due in N days → Paid → Deposited.
- Status text vocabulary: "Overdue 46 days" · "Overdue 6 days" + "Partially paid, $4.00 due" · "Due tomorrow" · "Due today" · "Due in 2 days" · "Due in 30 days" · "Paid" · "Deposited". Action per row: View/Edit + Receive payment (unpaid) or Print (paid).

## Receive Payment form (/app/recvpayment) — reference for our receipts & allocation (G3 'payment allocation')
- Full-screen form, history clock + title, Feedback, ?, X. Top-right big "AMOUNT RECEIVED $0.00" + "Customer balance $536.00" under it (live).
- Customer combobox + "Find by invoice no." outline button (search from the invoice side).
- Card "Record or charge": radio Record payment (sub-line "Received via check, cash, other") vs Charge new payment ((?) tooltip, card logos); Payment Date, Payment method, Reference no., Deposit To (Undeposited Funds). Card "Amount": Amount received.
- Dark tooltip bubble with X for (?) explanations.
- "Outstanding Transactions" table appears after customer chosen: Find Invoice No. · Filter > · All; columns ☑ · DESCRIPTION ("Invoice # 1021 (10/14/2026)" link) · DUE DATE · ORIGINAL AMOUNT · OPEN BALANCE · PAYMENT (editable input). Gear for columns.
- Typing an amount AUTO-ALLOCATES oldest first and ticks rows: 300 → 239.00 + 61.00. Totals: "Amount to Apply $300.00 · Amount to Credit $0.00" + "Clear Payment" button.
- Overpayment 1000 → both invoices fully paid, "Amount to Credit $464.00" and a plain sentence: "This transaction will create an additional credit in the amount of $464.00." (relevant to the overpayment item in decisions.md).
- Footer: Cancel · Clear (left) · Print (centre) · Record (outline) · Record and close ▾ (green split).
- Cancel with changes → modal "Leave without saving?" / "You'll lose any changes you made." / [Cancel] [Leave without saving] — the destructive verb repeated on the button.

## Products & services (/app/items)
- Actions: Give feedback · "More ▾" (outline) · "New product/service ▾" (green split) → menu: Service · Inventory item · Non-inventory item · Bundle · Batch import · Import from sales channel (TYPE CHOSEN FIRST, then the form adapts).
- "Updated less than a minute ago" freshness stamp + icons (edit, expand, refresh, print, export) above table.
- Filters: Search "Search by name, SKU or category" · Type · Stock status · "Filters" funnel · Customize. Columns: image thumb · NAME ↑ (link) · SALES DESCRIPTION · QTY ON HAND · CATEGORY · SKU · TYPE · PRICE · COST · ACTIONS "Edit ▾". Long text truncated with "…".
- New inventory item = right drawer "Add a new product", sections as white cards with collapse ^: Basic info (Name*, Item type, SKU w/ helper "A unique code that's commonly used to track inventory, such as part number.", Category, "Add an image" dashed drop box, link "Switch on units of measure") · Inventory info (Initial quantity on hand*, As of date*, Reorder point; each with a "What's the as of date?" / "What's the reorder point?" question-link for inline help; Inventory asset account*) · Sales (Description, Price/rate, Income account*, Sales tax category + "What's a sales tax category?") · Purchasing (Purchase description, Purchase cost, Preferred supplier, Expense account*). Footer: Cancel (text) · Save and new (outline) · Save and close (green).

## New customer drawer
- Right drawer "Customer"; header has an ICON JUMP-BAR (one icon per section: Name and contact · Communication permissions · Addresses · Notes and attachments · Payments · Additional info · Custom fields) + X. Sections collapsible cards. Single green "Save" bottom-right.
- Empty save → section header gets a red (!) badge, field turns pink-filled red border, message "Enter a name" under it (verb-first, tells you what to do).
- Duplicate name → top banner in drawer: red ▲ "Something's not quite right" + "Another customer, vendor or employee is already using this name. Please use a different name." AND under the field a LINK "A customer with this name already exists" (jumps to the existing record).
- Close with changes → modal "Do you want to leave without saving?" [No] [Yes] — NOTE: inconsistent with Receive Payment's "Leave without saving?" [Cancel] [Leave without saving]. Lesson for us: one wording, verb buttons, everywhere.

## Reconcile (/app/reconcile)
- FIRST-USE EMPTY STATE: grey hero card, big 3-line headline "Match the books to the bank records", one helper line + "Connect now" link, "Video tutorials (7:48)", 3 green-bullet benefits ("Keep yourself on track · Find holes in your accounting · Get things tidy for tax time"), illustration right, single "Get started".
- Opt-in modal for AI beta: illustrated preview, "What's new" bullets, consent sentence, two choices "No, use the existing experience" (text) / "Great, try the new experience" (green). (We chose No.)
- Start form: "Which account do you want to reconcile?" (question as heading) · Account select · "Add the following information*" Beginning balance (read-only, from last reconcile) · Statement ending balance · Statement ending date · "Start reconciling". Top links: Chart of accounts · Register · Summary · History by account.
- Prerequisite WARNING banner (not blocking): orange (!) "Categorize transactions before you reconcile" / "You have some bank transactions that need to be sorted before you reconcile. Categorize now" + X. User can still proceed.
- Reconcile screen: breadcrumb Chart of accounts / Register / Reconcile; account name + "Statement ending date: November 30, 2026". THE EQUATION as a visual header: $4,000.00 STATEMENT ENDING BALANCE − $5,000.00 CLEARED BALANCE, with sub-equation $5,000.00 BEGINNING BALANCE − $0.00 0 PAYMENTS + $0.00 0 DEPOSITS; right: orange (!) −$1,000.00 DIFFERENCE. Updates LIVE as rows are ticked (tick one $300 payment → cleared 4,700, "1 PAYMENT", difference −$700). Collapsible ^.
- Actions: "Edit info" (outline) · "Save for later ▾" → Finish now / Save for later / Close without saving.
- Table filter chips: "Statement ending date  Clear filter / View all"; segmented Payments | Deposits | All; "Show me around" tour link; print, gear. Columns DATE ▲ · CLEARED DATE · TYPE · REF NO. · ACCOUNT · PAYEE · MEMO · PAYMENT (USD) · DEPOSIT (USD) · ◯ (tick circle → green ✓).
- Close without saving → modal: orange (!) "We'll remove all of your changes" + explanation (ticks reset, statement info removed). Buttons: "Close without saving" (OUTLINE, destructive) vs "Go back" (SOLID GREEN = safe default). Good pattern: safe choice is the primary.

## Bill form (/app/bill) — reference for our bills + R15 OCR
- Full-screen form like invoice. LEFT collapsible panel "Add bills": "Autofill multiple bills" — drag-drop up to 50 PDFs/PNGs/JPEGs, tiles "Select files" / "Snap photos", footer link "How we use AI." (Our R15 OCR-to-draft can live in exactly this slot.)
- Header (grey band): Vendor combobox "Choose a vendor" · Mailing address · Terms · Bill date · Due date · Bill no. Top-right "BALANCE DUE $0.00" (big).
- Two collapsible line sections: "Category details" (# · CATEGORY · DESCRIPTION · AMOUNT · BILLABLE ☐ · TAX ☐ · CUSTOMER · copy/delete icons) and "Item details" (products). Two empty rows by default; "Add lines" / "Clear all lines".
- Total, Memo, Attachments (Max file size: 20 MB, Show existing).
- Footer: Cancel (outline left) · Print · Make recurring (centre) · "Save bill" (outline) · "Save and schedule payment ▾" (green split).

## App Overview pages (e.g. Expenses & Pay Bills overview)
- Same template as Home: H1 "<App> overview" + fullscreen icon; "Create actions" chip row (Upload multiple bills · Create bill · Schedule online payment · Pay bills · Record expense · Show all); "Expenses at a glance" with customize (⇄) and privacy (eye) icons.
- BILLS FUNNEL card: stage tiles left→right — Auto-create bills (Upload) · For review $0.00 · Set up bill approval · Unpaid $1,275.00 with orange "2 overdue" pill · Set up payment approval · Paid $103.55 with green "✓ 1 bill"; each tile has a coloured top bar. (Pipeline-as-tiles — good model for our "money in / money out" status.)
- SPEND OVER TIME card: "Spending for Q4 2026 $6,853.65 (i)", "↑ Up 100% from this time last quarter", period dropdown, bar chart 2025 vs 2026, link "View expense transactions".

## Bookmarks & Customize (rail)
- Bookmarks: slide-in panel "BOOKMARKS" — "Add a bookmark to get started" (empty state) + "+ Bookmark current page"; every nav row also shows a bookmark icon on hover.
- Customize: modal "Customize preferences" with left tabs Navigation | Bookmarks: toggle "Left navigation labels" (turning off makes room); "Left navigation apps" checklist with drag handles to show/hide/reorder apps; "Save and close".

## Journal Entry (/app/journal) — accountant-only screen
- Full-screen form; header band: Journal date (empty until save attempt → auto-fills today) · Journal no. (auto-numbers to 1 on first save attempt; title becomes "Journal Entry #1").
- Grid: # · ACCOUNT · DEBITS · CREDITS · DESCRIPTION · NAME; live "Total $0.00 $0.00" row under the two money columns. Add lines / Clear all lines.
- Empty save → banner red ▲ "Something's not quite right" / "Fill out at least two detail lines to continue." and the grid expands to blank numbered rows. Same "Something's not quite right" heading as the duplicate-name error = one consistent error-banner title.
- Footer: Cancel · Make recurring · Save (outline) · Save and new ▾ (green).

## Top-bar icons (left→right after search)
- Contact experts (avatar photo) → right drawer "Contact experts" (empty in sample).
- Integrations → popover "My integrations (i)": installed apps with status dots (orange ! = needs attention, green ✓ = OK); links "Manage integrations" | "Explore integrations"; "Recommended (i)" list; footer "How are these recommendations? Give Feedback".
- Help (?) → opens the AI assistant panel "What can I do for you today?" with 3 suggested prompts, each a short reason + a ↳ chip ("How to categorize transactions", "Connect my bank account", "How do I enter a bill?"); input "Ask anything" with + and mic.
- Settings (gear) → mega-menu (see above). Account (O) → card: avatar, email, "Manage your Intuit Account", "Sign out" (grey full-width).
- Home NEEDS ATTENTION now filled by agents: rows with sparkle icon, "$1,525.50 in overdue invoices is ready to send" · source "Payments AI" · red "Due 09/27/2026" · "Review all"; "Overdue bills" (Intuit AI); "Bills due soon"; footer "View all" + ⋮.

## Accountant view ↔ Business view
- Gear footer "Switch from Accountant view to Business view (?)" → full reload, toast "You're viewing QuickBooks in Business view. Close". In this release the nav & menus looked the same (difference is in wording deeper in, older QBO renamed e.g. "Chart of accounts" etc.). The IDEA is the lesson: one switch to change jargon level. Switched back to Accountant view afterwards.

## Projects (/app/projects) — reference for our FAIRS (customer-linked project with its own P&L)
- Off by default ("Organize all job-related activity in one place" in Advanced settings). First visit = marketing empty state: "Run your projects with confidence", "See how it works (4:21s)", 3 benefits, mini-illustration of INCOME − COSTS = PROFIT, "Start a project".
- New project = right drawer: Project name* (placeholder as QUESTION "What's the project?"), Project ID (auto 1001), Customer* ("Who's the project for?"), Email, Start date, End date, Project status (In progress ▾), Notes ("Add details you want to remember"), "Address for this project" toggle, Save (disabled until required filled).
- Pickers offer "+ Add new <typed text>" on top (quick-create with what you typed), then matches with typed part BOLD and type label "Customer".
- Project page: "< Back to customers"; title + "| Project progress: 0% ✎"; sub-line: customer link · Project ID: 1001 · notes icon · ☆ favourite. Tabs: Overview · Transactions · Time Activity · Project Reports · Project Details · Attachments; "Take a tour" link (6-step coachmark tour, "1 of 6", Back/Next/Done).
- Overview: "See info based on [Hourly Costs ▾]"; card INCOME VS. COST (two bars Income/Costs) + link "Looking to budget or estimate profit?"; tiles "-- Profit margin", "$0.00 Open invoices" (View all), "$0.00 Overdue invoices" (View all); bottom EQUATION strip: $0.00 INCOME (green) − $0.00 COSTS (teal) = $0.00 PROFIT.
- Transactions tab: Batch actions · Type "All transactions" · Date · View Recurring Templates; empty state = 4 tiles in two groups "See where you're making money" (Estimates, Invoices) / "See where you're spending money" (Expenses, Bills), each icon + 1-line purpose. 
- Attachments tab: drop zone + Upload; empty state "Nothing to see here yet / Upload a document to get started".
- NOTE: the doubled title "Spring Book FairSpring Book Fair" was MY double typing, not a QBO bug. CORRECTED later: the back link IS context-aware ("Back to customers" from Customers; "All projects" from the Projects list). Not a bug.
- Project Reports tab: "Reports for <project>" — 3 report rows, each = illustrated icon + bold title + one-line purpose + "View": Project profitability ("Check how much you're earning on this project.") · Time cost by employee or vendor · Unbilled time and expenses ("Find expenses and time you haven't added to an invoice.").
- Project Details tab: read-only two-column key/value list (Project name, Project ID, Customer, Email, Start date "-", End date "-", Notes "-", Project progress "0 %") + Edit; right card "Address for this project" (Billing / Shipping with map-pin icons). Blank values shown as "-".
- Projects LIST (/app/projects): header links "Get started with Projects" · "▶ Video tutorials" · Give feedback · "Manage settings ▾" (outline) · "New project ▾" (green split). Filters: Status (In progress) · Customer (search) · End date · "See info based on". Columns: ☐ · ☆ · PROJECT ↑ · CUSTOMER · NOTES · INCOME VS. COST (mini twin bars Income/Costs with amounts) (i) · (!) · PROFIT MARGIN · TIME (0:00) · START DATE · END DATE · ACTION. Dark warning coachmark: "Some hourly cost rates are missing" + why it matters + link "Add hourly cost rates" (tells the user what's wrong WITH the fix link).

## ESTIMATE (QUOTE) — full lifecycle, done hands-on (2 Dec)
- First visit: "what's new" modal (3 illustrated steps: Create estimate / Accept deposits / Convert to invoice) with [See how it works] [Go to estimate] [Take a tour]. Two dismissible promo banners stack ABOVE the form (e-signatures, Affirm) — pushes the document down; noisy.
- Header tabs: Edit | Email view | Payor view | PDF view (same as invoice). Right: Manage (opens side panel) · Take tour · Feedback. Title bar: history icon + "Estimate" → becomes "Estimate 1001" after save.
- Manage side panel (accordion): status dropdown (Pending / Accepted / Converted / Declined / Closed) — before save; after save becomes "Status: Pending" section with a vertical TIMELINE: Created (date, filled green dot) → Sent → Accepted (hollow dots). Then Customization, Payment options, Design, Progress invoicing ("Send multiple, partial invoices against an estimate." Off · Manage in settings), Scheduling.
- Fields: Customer, Bill to (auto-filled from customer), Estimate date (today), Expiration date, Accepted by, Accepted date. Collapsible header block (^ chevron).
- Totals block: Subtotal, Discount (% | $ toggle), Taxable subtotal, sales tax rate + "See the math", Estimate total, **Deposit request (% | $)**, "Edit totals".
- Empty Save → same pattern as invoice: red banner "You have one or more errors. Fix the fields below to continue." + inline "Required" under customer + inline in line-table row 1: "Enter at least one line item."
- CUSTOMER PICKER shows type labels on the right: "Cool Cars — Customer", "Spring Book Fair — Project of Cool Cars". Picking the project fills Bill-to from the parent customer. ⇒ exactly our Fair-under-customer model.
- ITEM PICKER: name bold-matched, SKU under name (R154-88), category path right ("Design > Fountains"). "+ Add new Rock" at top. After pick: cell shows full path "Design:Fountains:Rock Fountain" (truncated "Design:Fountain…") — colon paths are ugly.
- Save → toast top-centre "Estimate 1001 saved" [Close]; footer turns to Print or download · More actions; Save/Review-and-send disabled until next edit.
- More actions: Make a copy · Delete · Audit history · Copy to purchase order.
- DELETE confirm: "Delete estimate?" / "The transaction will be permanently deleted." [Cancel] [Delete] — **Delete is the GREEN primary** (destructive action not styled as danger) ⇒ MISTAKE not to repeat.
- Review-and-send ▾: Convert to sales order · Convert to invoice · Create proposal · Share link.
- CONVERT TO INVOICE: opens new invoice (URL ?srcTxnId=..&srcTxnTypeId=35) with lines copied; each copied line has a 🔗 LINK icon; hover tooltip "Estimate #1001 · Date 12/02/2026 · Amount $275.00". Terms Net 30 → due date auto 01/01/2027. Coachmark "Understand your sales tax". ⇒ line-level source traceability = great pattern.
- ESTIMATES LIST (Customer Hub › Estimates): filters Status (All / Pending, expired / Declined / Accepted / Closed / Converted) + Date (Last 12 months); Batch actions; columns Date · No. · Customer · Amount · Status (green-tick pill "Converted"/"Closed") · Action (View/Edit | Print | ▾). Row ▾: View/Edit, Duplicate, Send, Share estimate link, Update status, Copy to purchase order, Delete, View activity.
- Customer column shows "Customer:Project" colon path.
- **MISTAKE: every estimate in the list is No. 1001** — QBO lets duplicate document numbers through (numbering not enforced unique). Book Buddha: numbers unique per type, enforced.
- Date shown as 12/2/26 in lists but 12/02/2026 in forms — inconsistent date formats ⇒ MISTAKE.

## RECEIVE PAYMENT (partial, hands-on) — $100 against Inv 1039 ($297, Spring Book Fair)
- Layout (newer version): Customer picker + outlined "Find by invoice no." button; top-right AMOUNT RECEIVED big ($0.00 → $100.00) with "Customer balance $297.00" under it.
- Card "Record or charge": radio Record payment ("Received via check, cash, other") vs Charge new payment ("Process a card or ACH bank transfer" + card logos). Payment Date, Payment method (Select method), Reference no., Deposit To (default Undeposited Funds). Card "Amount": Amount received.
- Outstanding Transactions table: Find Invoice No. search, Filter >, All; cols DESCRIPTION (link "Invoice # 1039 -<project>" + date) · DUE DATE · ORIGINAL AMOUNT · OPEN BALANCE · PAYMENT (input). Typing in PAYMENT auto-ticks the row and fills Amount received. Footer sums: Amount to Apply / Amount to Credit + [Clear Payment].
- Footer: Cancel · Clear · Print · [Record] [Record and close ▾]. After Record: toast "$100.00 payment recorded" (AMOUNT IN THE TOAST — good). Footer becomes Print · More.
- More: Void · Delete · **Transaction journal** · Audit history.
- After save, OPEN BALANCE column still shows $297.00 (balance before this payment) — ambiguous ⇒ MISTAKE: show "balance before / after".
- Raw i18n key leaks into DOM: "QUICKFILL_MULTIPLE_RESULTS" / "QUICKFILL_ONE_RESULT" (screen-reader text) ⇒ MISTAKE.
- Payment Name = "Cool Cars" (parent) — the project is only visible via the invoice it was applied to.

## TRANSACTION JOURNAL (per-transaction double entry) — great pattern for us
- Opens as a report: "Back to reports", Report period, [Customize] [Save As]; toolbar Compact | 100% ▾ (density: Compact/Normal/Cozy/Comfort; Expand all / Collapse all; Zoom 75–150%), refresh, email, print, export, ⋮.
- Header: company name (bold, centred), report title, period. Cols: Transaction date · Transaction type · Num · Name · Description · Account Name · Debit · Credit.
- Group row "148 (2)" — **uses internal txn ID 148, not a document number; Num blank** ⇒ MISTAKE. Lines: Undeposited Funds Dr 100.00 / Accounts Receivable (A/R) Cr 100.00; "Total for 148  $100.00 $100.00"; TOTAL $100.00 $100.00. Footer: "Add note" + timestamp with timezone.
- Book Buddha: every saved document → "See the accounting" view showing Dr/Cr lines (we already have double entry) — label groups by doc number.

## INVOICES LIST after payment
- Row 1039 Status: "Partially paid" with second line "$197.00 due" (small grey). Money bar Paid section counts it in "Not deposited" (Undeposited Funds).

## CREDIT MEMO (hands-on) — $50 + 8% tax = $54 to Spring Book Fair
- OLD-generation form (uppercase table headers, different footer wording "Print or Preview" vs invoice "Print or download") ⇒ MISTAKE: two form generations in one app.
- Info banner: "Credits automatically apply to your customer's oldest invoices — This is a setting… Turn off auto-apply" (explains a hidden setting where it bites — good).
- Under customer, a blue link "This customer is not tax exempt" (contextual status as link).
- Header right: AMOUNT TO CREDIT big $54.00. After save → title "Credit Memo # 1040" (shares the invoice number sequence 1039→1040), toast "Credit Memo 1040 saved", header right becomes "REFUND STATUS  PAID  · 1 payment made ($54.00)" in 48px grey — **misleading: nothing was refunded; it was auto-applied to Inv 1039** ⇒ MISTAKE (wrong vocabulary).
- More: Copy · Void · Delete · Transaction journal · Audit history.

## DHRUV LIKED (2 Dec): the form HEADER typography on Credit Memo
- Title "Credit Memo # 1040": H2, 24px, weight 700, line-height 50px, colour #393A3D, Avenir Next forINTUIT.
- Big right-side figure ("$54.00" / "PAID"): 48px weight 400 (status grey #6B6C72); label above in small caps-like 11–12px uppercase grey ("AMOUNT TO CREDIT").
- Field labels 14px/400 #6B6C72; inputs ~12.8px #21262A; "Feedback" 16px/500.
- Avenir Next forINTUIT is Intuit-licensed — we cannot ship it. Closest free look-alikes to test by eye: Nunito Sans, Figtree, Mulish, Albert Sans (all OFL).

## EXPENSE (hands-on) — $40 stall hire, Checking, billable to Spring Book Fair
- Layout: LEFT collapsible AI panel "Autofill this expense" (drag-drop PDF/PNG/JPEG/HEIC, Select files / Snap photos, "Review before you save…" genAI disclaimer). Main: Payee ("Who did you pay?"), Payment account (Checking) WITH LIVE "Balance $1,201.00" beside it → after save "Balance $1,161.00" (great: shows money-account balance at point of entry). Big AMOUNT top-right. Payment Date, Payment Method, Ref no.
- Two line tables: "Category details" (CATEGORY · DESCRIPTION · AMOUNT · BILLABLE ☐ · TAX ☐ · CUSTOMER / PROJECT) and collapsed "Item details". Per-line copy/delete icons.
- Category picker shows account TYPE on the right ("Rent or Lease — Expense"; "Equipment Rental — Sub-account of Job E… (?)").
- Customer/Project picker: full list, projects INDENTED under their customer with "Project" type label (typing did not filter — list just opened).
- "+ Add new Hall Rentals Co" from Payee opens full VENDOR DRAWER (not a quick-add): Contact type dropdown (Customer / Vendor / Employee) — one picker creates any party type; section jump-icons at top (name, address, notes, bank, additional); Company name copies into "Vendor display name *"; Bill Pay ACH fields with format hints ("Bank account number is 5–17 digits." "Routing number is 9 digits.") + warning "Check the payment info. Payments sent to the wrong recipient may not be recoverable."; Additional info: Business ID/SSN, Track payments for 1099, Billing rate, Terms, Account no., Default expense category, Opening balance + As of.
- **MISTAKE: pressing Escape closed the vendor drawer with typed data, no discard warning** (and the form-level "leave without saving" dialog exists elsewhere — inconsistent).
- No toast on vendor save; header gained a "Copy" action.
- Save → toast "Expense $40.00 saved" (amount in toast). BILLABLE cell becomes ✓ "View" link.

## PROJECT after real activity (Spring Book Fair)
- Projects LIST row: INCOME VS. COST mini twin-bar (green Income $225.00 / teal Costs $40.00) + PROFIT MARGIN 82.2%.
- Overview tab: "See info based on: Hourly Costs ▾"; 4 KPI cards: INCOME VS. COST (bars + "Looking to budget or estimate profit?" link) · 82.2% Profit margin · $143.00 Open invoices [View all] · $0.00 Overdue invoices [View all].
- EQUATION STRIP: [$225.00 INCOME (green)] − [$40.00 COSTS (teal)] = [$185.00 PROFIT (black)] with round − and = connectors; under each, collapsible grey-header breakdown tables: INCOME → Sales of Product Income $225.00; COST OF GOODS SOLD $0.00; EXPENSE (i) $40.00 → Rent or Lease $40.00; HOURLY TIME COST → empty state "Hours — Add time spent on this project."
- Income is NET of the credit memo and pre-tax (275 − 50 = 225). Margin = 185/225 = 82.2%. ✔ matches hand calc.
- Coachmark "Track your progress — What you update here will sync to the Cost to complete report" on the progress % pencil.
- Transactions tab: Batch actions, Type (All transactions), Date (All), "View Recurring Templates"; cols DATE ▾ · TYPE · NO. · FROM / TO · MEMO · AMOUNT · STATUS · ACTION. Rows (newest first):
  - Billable Expense Charge $40.00 Open [View/Edit] [Create invoice]  ← billable cost waiting to be re-billed
  - Expense (Hall Rentals Co) $40.00 "(Total expense : $40.00)" Paid
  - Payment $0.00 Closed — memo "Created by QB Online to link credits to charges."  ← **MISTAKE: system plumbing exposed to user**
  - Credit Memo 1040 −$54.00 Applied (true minus sign U+2212)
  - Invoice 1039 $297.00 Partially paid / $143.00 due [Receive payment]
  - Estimate 1001 $297.00 Converted
- **MISTAKE: the real $100 cash payment is NOT in the project's transaction list** (it was recorded against parent Cool Cars). Project view can't explain how $297 became $143 due. Book Buddha: a payment applied to a fair's invoice must appear in that fair's activity.
- Status vocabulary seen: Open · Paid · Closed · Applied · Partially paid ($x due) · Converted · Deposited · Due in N days · Overdue N days.

## BILLABLE EXPENSE → INVOICE (hands-on)
- Project Transactions row "Billable Expense Charge $40 Open" → [Create invoice] opens invoice (?srcTxnId=152&srcTxnTypeId=29) with line "Stall hire - Spring Book Fair $40.00" + 🔗 link icon.
- Above company block: blue link "Linked transactions (1)" → popover table Type · Date · Amount: "Billable expense 12/02/2026 $40.00 [Remove]". Top-right "Balance due (hidden): $40.00".
- Tax-rate cell says "Tax-exempt project" (link) while the credit memo for the same project said "This customer is not tax exempt" and charged 8% ⇒ **MISTAKE: contradictory tax-status messages for one party.**
- Saved as Invoice 1041 (title updates); header gains "Receive payment" shortcut.

## BILL (hands-on) — Hall Rentals Co, HR-778, Net 15, $120, Rent or Lease, tagged Spring Book Fair (not billable)
- Same shell as Expense: left AI "Add bills / Autofill multiple bills — upload up to 50 files" panel ("How we use AI." link). Big BALANCE DUE top-right.
- Picking vendor shows a grey info strip: "Hall Rentals Co | Bill Pay ACH info: Missing · Add payment info".
- Terms dropdown: + Add new · Due on receipt · Net 10 · Net 15 · Net 30 · Net 60 → Due date auto-computed (12/02 → 12/17). Bill date & Due date both default to today when no terms.
- Title updates LIVE as you type the Bill no.: "Bill #HR-778".
- Footer: Cancel · Clear · Print · Make recurring · [Save bill] [Save and schedule payment ▾]. After save: More; header shows [Schedule online payment] [Mark as paid].
- **MISTAKE: with AI panel open at 1366 px the header clips ("BAL…", "$120", "Mark…" cut off).** Panel collapses via × on its edge.

## BILL PAYMENT via "Mark as paid"
- Opens "Bill Payment #1": Payee, Bank/Credit account (**defaulted to Mastercard — a credit card**, Balance $157.72) ⇒ MISTAKE: surprising default payment source; Book Buddha should default to the last-used bank or ask.
- Account picker lists type on right: Checking — Bank, Savings — Bank, Mastercard — Credit Card, Visa — Credit Card, "+ Add new".
- Switching to Checking: number changes to #71 (per-account cheque sequence), Ref no. = 71 + "Print later" ☐, footer adds "Print check · Order checks"; Balance $1,161.00.
- Outstanding Transactions: "Bill # HR-778 (12/02/2026) · DUE DATE ▲ 12/17/2026 · $120.00 · $120.00 · PAYMENT $120.00" pre-ticked; Amount to Apply / Amount to Credit; AMOUNT PAID big.
- Save and close → **navigated back through browser history to a stale "create invoice from billable expense" URL, showing a blank new invoice** ⇒ MISTAKE: "close" must return to a defined parent screen, never replay a create-URL. Loading state = skeleton blocks (good).

## BANK DEPOSIT (hands-on) — $100 Undeposited Funds → Checking
- Header: Account (Checking) + live "Balance $1,041.00" · Date · big AMOUNT. Section "Select the payments included in this deposit": table RECEIVED FROM (blue link) · DATE · TYPE · PAYMENT METHOD · MEMO (input) · REF NO. (input) · AMOUNT; [Select all] [Clear all]; "Total 2162.52 / Selected Payments Total 100.00".
- **MISTAKE: those totals have no $ and no thousands separator ("2162.52") while everything else uses "$2,162.52".**
- Section "Add funds to this deposit" (RECEIVED FROM · ACCOUNT · DESCRIPTION · PAYMENT METHOD · REF NO. · AMOUNT), "Other funds total", Track returns for customers, Cash back goes to / memo / amount.
- Primary is "Save and new" (▾ Save and close). Toast "Bank Deposit $100.00 saved"; Checking balance → $1,141.00; the deposited row disappears from the list.

## BANK FEED — categorise / match (hands-on)
- Account cards (carousel ›): Checking [25 badge] "Bank: -$3,621.93 / Posted: $1,141.00" + pencil + "0m" (last sync); Savings, Mastercard. ⇒ TWO BALANCES per account (bank vs books).
- Tabs Pending (25) / Posted / Excluded; links "Switch to previous version", "Go to bank register"; Search, All dates, All transactions ▾, pager, print/export/gear.
- Cols: Date ▾ · Bank description · Spent · Received · attach · comment · From/To (inline picker) · Match/Categorize · Action (Post | Match ▾).
- Match/Categorize cell states: "Categorizing…" spinner (AI); orange "!" + suggested category; blue "MATCH" + "Check 75 · 11/05/2026 · Hicks Hardware · -$228.75"; "2 matches found". Text truncated in the narrow column at 1366px ⇒ MISTAKE.
- Expanded row: toggle [Match | Categorize]; "Full Bank Description: A1 RENTAL BACKHOE DEPOSIT REFUND"; Categorize form: Transaction type · From/To · Account · Product/Service · Memo · Files [Upload]. Match card: "Transaction matches to Deposit — We found one deposit that matches the amount of $868.15, dated between 08/07/2026 and 11/25/2026." + table + [Match] [Find other matches] + "Was this helpful?". No match: "There is no match suggestion for this transaction. Find match".
- "Find other matches" screen: payee + bank text + date + big "Received $200.00"; "Suggested matches" chips are COMBINATIONS summing to the amount ("3 Invoices" = 75 + 85 + 40, incl. my Inv 1041); Search, Date range, Record type, Filters, removable chip "Date: 09/01/2026-12/30/2026 ×"; table DATE · TYPE (link) · REF NO. · PAYEE · TRANSACTION AMOUNT · OPEN BALANCE · PAYMENT; "3 records selected"; [Cancel] [Match].
- Leaving: "Leave without matching? / Your changes won't be saved." [Cancel] [Leave] — 3rd wording variant of the leave dialog ⇒ MISTAKE.
- Matching Hicks Hardware: row silently vanished, Pending 25→24, **no toast, no undo prompt** ⇒ MISTAKE. Posted tab row: "Matched · Check 75 11/05/2026 (link) · Undo" ⇒ the reversal lives on the Posted tab (good).

## LINKS & EASY NAVIGATION (Dhruv asked 2 Dec)
Link styling: blue #0365AC / #0077C5 text links; green #00892E action-links (Edit, Give feedback, Add note, Back to reports); report amounts are grey #393A3D and only underline + pointer on HOVER.
- HOME: count-links "24 to review", "7 to review", "13 to review", "Categorize 13 transactions", "11 paid", "4 deposited", "Analyze my profit & loss"; expense-donut LEGEND items → Transaction Detail by Account pre-filtered to that account + Last 30 days. **MISTAKE: all JS-only links (no href) — cannot open in new tab, bookmark or share.**
- REPORT drill chain: P&L amount → "Transaction Report" (drill-down; "‹ Back to summary report" replaces "Back to reports"; filters carried) → in detail rows the blue Account-Name cell and the Transaction-type cell open the DOCUMENT. Closing the document (×) returns to the same report with filters intact (good). **MISTAKE: the amount cell does nothing; a text cell opens the document; the blue "Account Name" link opens the transaction, not the account.**
- Report column headers: cursor grab → drag to reorder columns.
- BANK FEED: matched doc "Check 75 11/05/2026" is a link; RECEIVED FROM names in deposit are links; account cards switch the feed.
- CUSTOMER page: "‹ Customers"; left master list "Recently viewed customers" with balances (switch customer in place); SUMMARY "$183.00 Open Balance" (yellow bar) / "$0.00 Overdue payment" (red bar) — **NOT clickable ⇒ MISTAKE** (should filter to open items, like the invoice money bar does).
- Customer tabs: Transaction List · Activity Feed · Statements · Recurring Transactions · Projects · Customer Details · Late Fees · Documents & Media (BETA) · Notes · Tasks (NEW) · Opportunities · Conversations ⇒ MISTAKE: 12 tabs behind a horizontal scroller.
- customerdetail of a PROJECT redirects to the project page; the project header's customer name links back to the parent.
- LIST ROW click → QUICK-VIEW DRAWER on the right: "Invoice 1041 · Due in 30 days (Not sent) · Total due $40 with superscript cents · Invoice date · Due date · customer · activity timeline (Opened → Sent → Viewed → Paid → Payout sent)" + [More actions ▾: Receive payment, Duplicate, Send, Send reminder, Create task, Share invoice link, Make recurring payment, Print, Print packing slip, Void, Delete] [Edit invoice]. ⇒ STRONG pattern: peek without losing the list.
- Document header shows a "‹ Invoice 1041" record pager when opened from a report.
- Toasts often carry the amount ("$100.00 payment recorded", "Expense $40.00 saved", "Bank Deposit $100.00 saved") but some don't ("Credit Memo 1040 saved") — inconsistent.

## P&L (this year) observations
- "Billable Expense Income 40.00" from my re-billed stall hire. Detail lines without $ ("2,250.00"), totals with $ ("$4,736.47"); negatives as hyphen "-89.50" vs "−$54.00" (U+2212) in lists ⇒ inconsistent negative format.
- A parent account row carries its own amount AND has children ("Landscaping Services $1,477.50" then Job Materials…) — confusing.
- Toolbar: "3 Insights" (AI), "Ask a question BETA", ⋮ next to Accounting method (Cash | Accrual).

## REPORTS deep-dive 2 (after the hands-on entries)
### A/R Aging Summary (Who owes you)
- Opened from Standard reports; URL carries previousRouteText → "‹ Back to standard reports".
- Filter bar: Report period (Today) + "as of 12/02/2026" (single date, not a range). [Customize] [Save As].
- Columns: CURRENT · 1 - 30 · 31 - 60 · 61 - 90 · 91 AND OVER · Total (sortable). Rows: customers; a customer with projects becomes a collapsible group: "Cool Cars ▸ Spring Book Fair 183.00 · Total for Cool Cars 183.00 / $183.00" (bold total row, $ only on the Total column). Grand TOTAL row: 4,236.02 · 1,128.50 · 241.00 · 156.00 · $5,761.52.
- $183.00 for the fair = $143 (Inv 1039 after $100 payment + $54 credit) + $40 (Inv 1041) ✔ hand check.
- Amounts underline on hover; one click did not navigate within 12 s (drill not confirmed here).
### Customize drawer (Data | Visual tabs) — full option list
- DATA › Filters: "Select your data filtering method" · Filter by [Customer ▾ with search] · Condition [is not empty ▾] · "+ Add condition" · "+ Add another filter" · Clear all. (A/R aging only offers Customer as a filter field.)
- DATA › Show non-zero or active: Show rows (Active / All / Non-zero) · Show columns (Active / All / Non-zero).
- DATA › Calculated fields: "+ Add calculated fields".
- DATA › Number format: Divide by 1000 · Don't show currency symbol · Negative numbers [-100 | 100- | (100)] + "Show in red" · Decimals: Round to whole number / Show decimals up to [2] places · Show entity names in the columns (toggle).
- DATA › Aging: Aging Method (Current / Report date) · Aging Period (Fixed periods / Custom) · Days/aging period [30] · Number of periods [4].
- VISUAL › Header: Company logo · Company name · Report title · Report period; Header layout (Company name first / Report title first); Alignment L/C/R. Footer: Date prepared · Time prepared; Alignment. Cell settings: Show empty cells as (Dash / Blank). Column settings: colour swatch per column. Row settings: Banded row color. Gridlines: Report borders (Default ▾). Footer buttons [Cancel] [Apply changes] (Apply disabled until a change).
### Profit and Loss by Customer (classification = columns)
- One column PER CUSTOMER; projects nested as sub-columns with "Total for <customer>" column (Cool Cars | Spring Book Fair | Total for Cool Cars). Header row sticky, first column frozen, horizontal scroll bar at the bottom. Report period "This year to date" + From/To + Cash | Accrual + ⋮.
- Spring Book Fair column: Billable Expense Income 40.00 · Sales of Product Income 225.00 · Total Income 265.00 · COGS 0.00 · Gross Profit 265.00 ✔.
- **MISTAKE for our use: with dozens of customers the matrix is unreadable (30+ columns side-scrolling, truncated headers "Spring Book FairSpring Book F…").** Book Buddha: per-fair P&L as its own page (like the project equation strip) + a compare-a-few-fairs view, not an every-customer matrix.
- Negative example in matrix: "Pest Control Services -65.00" (hyphen-minus, no red).

### Balance Sheet (after hands-on entries)
- Ties: Checking 1,141.00 (after deposit + bill payment) · A/R 5,761.52 (= aging total) · Undeposited Funds 2,062.52 (= what's left on the deposit screen) ✔.
- Hierarchy: Assets › Current Assets › Bank Accounts › Checking/Savings › "Total Bank Accounts $1,941.00"; Fixed Assets › Truck › Original Cost; Liabilities and Equity › Current Liabilities › Accounts Payable / Credit Cards…
- **MISTAKE: Balance Sheet shows a From–To date range ("This year to date 01/01–12/02") though it is an "As of" report; header correctly says "As of December 2, 2026".** Book Buddha: one "as of" date for position reports.
- AI INSIGHT marker (sparkle icon) next to a figure (Undeposited Funds) → right panel "View all insights": "Accounting Agent reviewed now · Other Current Assets ⓘ · ✓ Resolve · ↑ 200% · Undeposited Funds increased by 200% ($1,375) from Oct '26 to Nov '26" + 12-month line chart (Nov '25 → Nov '26), then "Reviewing your books…" skeleton. ⇒ idea for us: a plain-English flag such as "Fair cash received but not yet banked: $x".

## SALES RECEIPT (paid-at-once) — form only
- Same new-generation form as Receive Payment: Customer, Email (+Send later), card "Record or charge" (Record payment vs Charge new payment), Sales Receipt date, Payment method, Reference no., Deposit To (Undeposited Funds), big AMOUNT top-right; "Additional fields › Location of Sale" (pre-filled company address). 3-step coachmark "Choose how to process payments 1 of 3".
- Footer: Cancel · Print or Preview · Make recurring · Customize · [Record] [Record and close ▾].

## REFUND RECEIPT — form only
- OLD-generation layout (uppercase table headers, "Save / Save and new"): Customer, Billing address, Refund Receipt Date, Payment method, **Refund From** (account), link "Refund payments in QuickBooks", Location of Sale; line table; default message "Thank you for your business and have a great day!" on a REFUND ⇒ MISTAKE: wrong default wording for a refund.

## IN-APP 404 (/app/customerstatement)
- Shell (rail + top bar) stays, centre: illustration + "We're sorry, we can't find the page you requested. You may have incorrectly typed the address (URL) or clicked on an outdated link." — no button to go anywhere (only the rail) ⇒ minor MISTAKE: give one way forward.

## TRANSFER (hands-on) — $5,000 Checking → Savings
- Grey header band: Transfer Funds From / To pickers (placeholder repeats the label) each with a live BALANCE beside it in 20px ($1,141.00 / $800.00); Transfer Amount formats to "$5,000.00" on blur; Date.
- Saved with NO overdraft warning although Checking had only $1,141 ⇒ Checking now −$3,859 ⇒ **MISTAKE: no warning when a transfer/payment takes a bank account below zero.** Toast "Transfer saved" (no amount — inconsistent with "Expense $40.00 saved").
- Book Buddha: soft warning "This will take Cash at bank below zero (−$3,859.00). Save anyway?" — warning, not a block.

## TRIAL BALANCE
- Found via report search box (typing "Trial" → Trial Balance / Adjusted Trial Balance). URL carries previousRouteText → "‹ Back to standard reports".
- Filters: Report period (This month to date) + From/To + Cash|Accrual + "Display columns by" (Total) + Customize / Save As. Header "As of December 2, 2026" while the filter shows a From–To range (same MISTAKE as Balance Sheet).
- Columns Account · Debit · Credit. Overdrawn Checking shows as CREDIT 3,859.00 — correct for an accountant, baffling for a non-accountant ⇒ for us: in plain views say "Overdrawn" rather than putting a bank in the credit column.
- Zero rows shown ("Arizona Dept. of Revenue Payable 0.00"). Sub-accounts flattened into colon paths ("Job Expenses:Job Materials:Decks and Patios") — no indentation ⇒ hard to read.
- TOTAL $45,860.60 / $45,860.60 (balanced; $ only on totals). Footer "Add note" + "Accrual basis | Wednesday, December 2, 2026 10:33 PM GMT+05:30".
- Report toolbar: refresh · email · print · export ▾ (Export to Excel · Export to Excel (with grouping) · Export to PDF · Export as CSV) · ⋮.
- EMAIL dialog "Send Trial Balance": To / Cc ("Separate multiple emails with commas"), Subject pre-filled with report name, Format radios Excel | CSV | PDF, pre-written Message (greeting + "Attached is the 'Trial Balance' report for <company>." + "Regards, <user name>"), FileName input with the extension shown after it (.xlsx). [Cancel] [Send email].
- PRINT dialog "Print or save as PDF": one-line instruction on how to print (an apparent typo seen on a downscaled screenshot was NOT confirmed — ignore). Left "Report Print Settings": Orientation (Portrait), Scaling (Smart page break), ☑ Show report headers on all pages; right: live PDF preview with page thumbnails; [Save as PDF] [Print].

## VOID (hands-on) — Invoice 1041 ($40 re-billed stall hire) — compare with our cancel-with-reversal
- Row ▾ menu → Void → modal "Void invoice?" (orange !, consequence sentence, "You can't undo this.") [Cancel] [Void invoice (green)]. After confirm: NO TOAST; row moves (sorted by status) and reads "$0.00 · Voided".
- **QBO void = OVERWRITE IN PLACE**: amount 40.00 → 0.00, open balance 40.00 → 0.00, memo "Voided", line amount $0.00; same date; NO reversing entry. The list no longer shows what the invoice was worth.
- Voided invoice still opens in EDIT mode with banner "You marked this Invoice as void. Making changes that affect the Invoice total will reopen this Invoice." ⇒ a void can be re-opened by editing (QBO warns in the banner; reopening itself NOT tested), which sits oddly with the confirm's "You can't undo this." Delete is still offered on a voided invoice.
- Title shows grey pill "Voided" next to INVOICE.
- Audit History keeps it: version "Voided by Craig Carlson" shows changed values as struck-through old + green new ("~~40.00~~ 0.00"); right drawer timeline Added → Indirect edit by System → Voided. GOOD diff display.
- **Voiding did not automatically release its source**: the project still shows "Billable Expense Charge $40.00 Converted" and the voided invoice still shows "Linked transactions (1)". Whether the charge can be re-billed was NOT tested.
- Book Buddha: cancel-with-reversal is a FIXED rule (keep the original, post a dated reversal). PROPOSALS for Dhruv: cancelled document read-only; list keeps the original amount greyed with "Cancelled on <date>"; cancelling says in its confirm what it releases (quote, billable cost).

## CLOSE THE BOOKS (hands-on) — lock date 11/30/2026 — compare with our FY lock / back-dating confirm
- Settings › Advanced: Accounting card [Edit] → "Close the books (i)" toggle reveals Closing date + policy select ("Allow changes after viewing a warning" / "…warning and entering password"). Save → toast "Settings saved"; read mode shows "Close the books 11/30/2026".
- Also on Advanced: a "Customer label" setting (rename what customers are called) and Accounting method shown twice (own card + inside Accounting card) ⇒ duplicate setting display.
- Back-dated Expense (11/15/2026, $25 Rent) → modal "Double-check the transaction date" / "This transaction was on or before your company's closing date. Using this date will affect your books. Do you want to continue?" [No] [Yes (green primary)].
  ⇒ **MISTAKES: doesn't name the closing date or the period hit; buttons are Yes/No not verbs; the risky choice is the green primary.** Book Buddha: "This is dated 15 Nov 2026, inside a locked period (closed to 30 Nov 2026). Saving changes figures already reported. [Change date] [Save into locked period]" — safe choice primary.
- Expense saved WITHOUT a payee (payee optional) and again no overdraft warning: Checking Balance −$3,884.00 shown in plain grey beside the account picker (no red, no "overdrawn"). Toast "Expense $25.00 saved".

## SALES RECEIPT (paid-at-once, hands-on) — Rock Fountain $275 + 8% = $297 to Spring Book Fair
- **MISTAKE: the date pre-filled as 11/15/2026 — the last date I typed on a DIFFERENT form (the back-dated expense), i.e. inside the closed period.** Sticky dates silently carry a back-date into the next document. Book Buddha: default to today; if we ever carry a date, show it highlighted.
- Picker label "Project of Cool Cars"; Bill-to/email filled from parent; "This customer is not tax exempt" link; tax 8% applied (project invoice earlier said "Tax-exempt project" — the contradiction stands).
- Record → title "Sales Receipt # 1042" (SAME number sequence as invoices/credit memos), toast "$297.00 payment recorded" (calls a sale a "payment"). Money goes to Undeposited Funds by default.

## REFUND RECEIPT (hands-on) — refund of the same Rock Fountain $297
- **No field to say WHICH sale is being refunded** — the refund is a free-standing document, not linked to Sales Receipt 1042 ⇒ MISTAKE for traceability (our A2 refund links to its source document).
- Save without "Refund From" → banner "You have one or more errors. Fix the fields below to continue." + red "Required" under the field (good, consistent).
- Refund From list offers Checking, Savings AND Inventory Asset, Prepaid Expenses, Uncategorized Asset, Undeposited Funds ⇒ **MISTAKE: non-cash accounts offered as the source of a cash refund.**
- After choosing Checking: "Balance −$4,181.00" + auto "Check no. 72" + ☐ Print later; footer adds "Order checks". Saved "Refund Receipt # 1043" (same sequence again), toast "Refund Receipt #1043 saved." (no amount; punctuation differs from other toasts). No overdraft warning even though the account is already negative.
- Default message on the refund: "Thank you for your business and have a great day!" ⇒ wrong copy for a refund.
- Lists call it "Refund"; the form calls it "Refund Receipt" ⇒ two names for one thing.

## VENDOR CREDIT (≈ our purchase return / supplier credit) — Hall Rentals Co $20, Rent or Lease, tagged to the fair
- Header field labelled **"Payment date" on a credit** ⇒ MISTAKE (wrong label). Big "CREDIT AMOUNT" top-right. No document number assigned (Ref no. blank, optional).
- Save without a category → banner "Select an account for this transaction." while the column is headed CATEGORY and the empty cell is NOT highlighted ⇒ MISTAKE (vocabulary mismatch + no field pointer).
- Toast "Vendor Credit $20.00 saved". Project list shows "Vendor Credit −$20.00 (Total expense : −$20.00) · Unapplied".

## FAIR P&L after all of it — HAND CHECK ✔
- Overview: Income $225.00 − Costs $140.00 = Profit $85.00; margin 37.8%. Hand: income 275 − 50 (credit memo) = 225 (sale 275 and refund 275 cancel; voided 1041 = 0); costs 40 (expense) + 120 (bill) − 20 (vendor credit) = 140; 225 − 140 = 85; 85/225 = 37.8% ✔.
- Breakdown shows "Billable Expense Income $0.00" as a zero row; the $40 re-billable cost still sits in costs with no prompt that it is now unbilled (consequence of the void not releasing it).
- Project tabs remember the last tab (Transactions) on return; Overview tab gets its own URL (&tab=project_overview) — good, bookmarkable.

## UNDO A BANK MATCH (Posted tab)
- Posted row "Hicks Hardware $228.75 · Matched Check 75 11/05/2026 · Undo" → one click, NO confirm, toast "Transaction undone" (doesn't say which); row returns to Pending (25).
- The line is dated 11/05/2026 (inside the closed period); no closing-date prompt appeared — but undo only unlinks the bank line from Check 75, no ledger figure changed, so this is NOT a lock bypass. Finding = no confirm + toast doesn't name the item.
- Posted empty-state copy: "You haven't categorized any transactions. When you confirm or edit a transaction, you'll see it here."

## GENERAL LEDGER
- Report search "General" → General Ledger / General Ledger List. Filters as other reports (no "Display columns by").
- Grouped by account with a count "Checking (6)" (the count includes the Beginning Balance row), collapsible; columns Distribution account · Transaction date ↑ · Transaction type · Num · Name · Description · Split · Amount · Balance (running). At 1366 px the AMOUNT and BALANCE columns are off-screen right (horizontal scroll) ⇒ MISTAKE: the money columns are the ones pushed out of view.
- Checking: Beginning Balance 1,176.00 → −40 → −120 → +100 → −5,000 → −297 = −4,181.00 ✔ hand check (the back-dated $25 expense sits inside the beginning balance: 1,201 − 25 = 1,176 ✔).
- "Total for Checking −$5,357.00" = the period's movement, NOT the closing balance (−4,181.00) ⇒ confusing for a non-accountant; label it "Net change this period" and show closing balance separately.
- Refund split goes straight to "Sales of Product Income" (refund reduces income directly).

## CUSTOMER STATEMENTS (Create › Statement)
- Batch screen "Create statements": Statement date · Statement type (Balance Forward / Open Item (Last 365 days) / Transaction Statement) · Customer balance status (Open) · Start/End date; recipients table with tick-all, editable email per customer, Balance; header "Total balance from 18 customers $5,721.52" (= A/R 5,761.52 − 40 voided ✔). Footer Cancel · Print or Preview · Save · Save and send ▾.
- Preview "Preview statements": PDF viewer; instruction line (typo-free here) "…Clicking the print button will open the document in a new tab."; [Print and close ▾].
- Cool Cars statement (Balance Forward): header STATEMENT NO. 1001 · DATE · TOTAL DUE $143.00 · ENCLOSED (blank). Lines DATE · ACTIVITY · AMOUNT · BALANCE:
  10/31 Balance Forward 1,675.52 · 11/05 Payment −1,675.52 → 0.00 · Invoice #1039 297.00 → 297.00 · Payment −100.00 → 197.00 · Credit Memo #1040 −54.00 → 143.00 · "Invoice #1041: Voided" 0.00 → 143.00 · Sales Receipt #1042 297.00 → 143.00 · Refund #1043 −297.00 → 143.00.
- **MISTAKE: the paid-at-once Sales Receipt shows 297.00 in AMOUNT but the BALANCE doesn't move, and so does the refund — the column visibly doesn't add up** (reader sees 143 + 297 = 143). Book Buddha already chose ONE running balance (decisions S26-1); PROPOSAL: show a paid-at-once sale as sale + payment rows so each row's arithmetic is visible.
- Voided invoice is listed as "Invoice #1041: Voided 0.00" — shows it existed, but not what it was.
- Hand check: 0 + 297 − 100 − 54 = 143 ✔.
- ESCAPE closes the whole statements screen (nothing had been changed, so nothing was lost). Escape also closed a blank Sales Receipt. Only the vendor drawer actually lost typed data.

## JOURNAL ENTRY — unbalanced save
- Debits 10.00 / Credits 5.00 (live Total row shows $10.00 / $5.00) → banner "Something's not quite right / Please balance debits and credits." ⇒ **MISTAKE: doesn't state the difference ($5.00) or which side is short**, and reports one problem at a time (missing accounts not mentioned).
- Cancel → modal "Cancel Transaction? / Do you want to leave without saving?" [No] [Yes] ⇒ FOURTH wording of the leave-without-saving dialog (others: "Leave without saving?" [Cancel][Leave without saving] · "Do you want to leave without saving?" [No][Yes] · "Leave without matching?" [Cancel][Leave]).

## INVOICE NUMBER
- New invoice shows no editable "Invoice no." field (auto-assigned on save, read-only afterwards) — so invoice duplicates are prevented, while estimates got 1001 every time ⇒ numbering rules differ by document type.

## RECURRING TRANSACTIONS (/app/recurring) — old-generation list
- Breadcrumb Accounting / Recurring transactions; "Reminder List ▾" + "New"; Filter by Name + [Filter] "All"; link "Manage recurring payments".
- Columns TEMPLATE NAME ▲ · TYPE (Scheduled) · TXN TYPE (Bill) · INTERVAL (Every Month) · PREVIOUS DATE · NEXT DATE · CUSTOMER/VENDOR · AMOUNT · ACTION (Edit ▾). Template-name column has its own tiny horizontal scrollbar.
- **MISTAKE: NEXT DATE 11/20/2026 is already in the past (today 12/02) with no "missed/overdue" flag.**

## NOT DONE in QBO (honest gaps)
- Did not test inventory quantity changes, sales-tax filing, payroll, multi-currency, budgets, classes/locations, bank rules creation, attachments upload.

## LAST CORNERS (done after review)
- DUPLICATE BILL NUMBER: a second Hall Rentals Co bill numbered HR-778 saved with NO warning, toast "Bill HR-778 saved". Settings > Other preferences shows why: "Warn me if I enter a bill number that's already been used for that vendor — Off" and "Warn me if duplicate journal number is used — Off"; only "duplicate check number" is On. ⇒ MISTAKE: duplicate protection is opt-in and off by default. (Same settings page leaks QUICKFILL_MULTIPLE_RESULTS again.)
- Picking the vendor PRE-FILLED the new bill with the last bill's line ("Rent or Lease · Hall booking deposit – Spring Book Fair · $120.00") and terms Net 15 — useful, but the project tag was NOT carried, and the layout shifted down (ACH strip) under the cursor.
- RECONCILE FINISHED (Checking, statement 11/30/2026, ending = beginning 5,000.00, nothing ticked): equation header Difference $0.00 with green tick; "Finish now" → modal "You reconciled this account / To see a report of this reconciliation, click View reconciliation report. Otherwise, you're done!" [Done].
- RECONCILIATION REPORT: "Checking, Period Ending 11/30/2026 · Reconciled on 12/02/2026 · Reconciled by <user>" + "Any changes made to transactions after this date aren't included in this report." Summary: Statement beginning 5,000.00 · Checks and payments cleared (0) 0.00 · Deposits and other credits cleared (0) 0.00 · Statement ending 5,000.00 · Uncleared as of 11/30 −3,824.00 · Register balance as of 11/30 1,176.00 · Cleared after 0.00 · Uncleared after −5,357.00. Hand check: 5,000 − 3,824 = 1,176 = GL beginning balance ✔; −5,357 = GL period movement ✔. Toggle "Hide additional information"; print icon.
- JOURNAL ENTRY saved balanced (Savings Dr 10 / Checking Cr 10): line 2 does NOT auto-fill the balancing amount; the picker's first row is "+ Add new <typed>", so Enter on a typed name risks creating a new account. Toast "Journal Entry 1 saved"; footer gains **Reverse**.
- **REVERSE (journal entries only)**: creates a new draft "Journal Entry #1R" — Dr/Cr swapped, date defaults to 01/01/2027 (first day of next month), memo "Reverse of JE 1"; saved → "Journal Entry 1R saved". The reversal itself also offers Reverse. The link back to JE 1 is only the memo text. ⇒ QBO HAS true reversal, but only for journals; invoices use overwrite-void. Book Buddha's cancel-with-reversal is the JE behaviour applied to every document, ideally with a real link both ways.
