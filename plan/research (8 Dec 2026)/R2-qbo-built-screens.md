# R2 - QBO benchmark for the screens Book Buddha has already built (8 Dec 2026)

## 0. Evidence status (read first)

- **No VERIFIED-LIVE evidence this session.** The public test drive (`https://qbo.intuit.com/redir/testdrive`) redirected to a "Security Verification" page with a reCAPTCHA ("I'm not a robot"). I stopped using the browser and did not try to pass it. Nothing was opened, measured or screenshotted live. My own tab (tab-2) was left on that page; it was not closed.
- **VERIFIED-NOTES** = the 28 Nov live inspection in `context/design/qbo-review/` (files cited per line). These carry measured values (row heights, widths, fonts). Only customers, sales/invoices list, shell and foundations were inspected then. **Vendors, Products & services, onboarding and opening balances were never opened live** (the notes list them as gaps or do not mention them).
- **DOC** = Intuit help pages found by web search (standard mode). I read one page in full (reorder points); the others are search-result summaries, so treat them as "as reported by search", not page-verified. URLs are in section C.
- **INFERRED** = my reasoning from general QBO knowledge. Never presented as observed.
- **WE HAVE** = what Book Buddha has, from the built code (`book-buddha/web/src/**`, light grep only), the plan `plan/Frontend - Sidebar, tooltips and customer-supplier panel (8 Dec 2026).md`, and `context/design/frontend-report/*.md`. The frontend-report files are *specs* (tagged SPEC/PROPOSAL/BUILT); where I only know a spec, I say "per spec".
- No QBO wording is copied beyond short labels. No branding.

Book Buddha rules that override QBO (UI-BUILD-GUIDE section 0 and 4, per the brief): rupee sign with Indian grouping, negatives in brackets plus "Credit", DD/MM/YYYY, 36px compact rows, no pill action buttons, own green/cream palette and fonts, WCAG 2.2 AA.

---

## A. Per-screen benchmark

### A1. App shell (left nav, top bar, search, company switcher, help, user menu)

**QBO description**
- Two-layer left navigation: a fixed 74px icon-plus-label rail (Create, Bookmarks, Home, Reports, All apps, pinned areas, Customize) and, on list pages, a second collapsible "All apps" tree. [VERIFIED-NOTES workings-02-shell-and-dashboard.md; 04-money-in.md section 1]
- Hovering a rail item opens an un-scrimmed flyout listing that area's screens, each with a bookmark toggle; clicking goes to the area overview. [VERIFIED-NOTES workings-02]
- Global "+ Create" popover: 4 columns grouped by who the task is about (Customers, Vendors, Team, Other), arrow-key navigable, dialog role with an aria-label describing the keys. [VERIFIED-NOTES workings-02]
- Top banner 56.9px high: company name left (static, one company per window), centred global search, right-hand utility icons (experts, integrations, help, settings gear, account avatar, AI assistant). [VERIFIED-NOTES workings-02]
- Search focus shows suggested natural-language filters, help links and a "Recent transactions" strip (type, party, date, amount, status). [VERIFIED-NOTES workings-02]
- Settings gear opens a scrimmed, centred 4-column modal (Your company, Lists, Tools, Profile) so setup and admin stay out of the daily rail. [VERIFIED-NOTES workings-02]
- Motion: rail buttons 150ms colour/background; content buttons 200ms; popovers and dialogs open instantly (no animation), radius 8px, shadow `0 4px 16px rgba(0,0,0,0.2)`. [VERIFIED-NOTES workings-02]
- Missing `<h1>` on the home page; faint grey focus ring (about 1.3:1) on the quick-create pill. [VERIFIED-NOTES workings-01-foundations.md]
- Upsell clutter: expert contact, financing ad, AI badges, payroll diamonds. [VERIFIED-NOTES workings-02]
- Search is also described in QBO help as finding transactions, contacts and reports. [INFERRED - not read in a DOC page]

**WE HAVE** (code grep of `app/Sidebar.tsx`, `app/TopBar.tsx`): grouped sidebar (Home; Sales group with Customers, Invoices; Items & stock; Suppliers; Reports; footer Opening balances and Settings), "not built yet" entries greyed with a ComingSoon treatment, collapse to icon rail, tooltips on rail icons; top bar with search ("Search customers, items, invoices, reports"), a date-and-financial-year chip, Help button, lock-the-app button, signed-in-as-owner button; business switcher with an "All businesses" mode; under 1024px a menu button opens the menu as an overlay (per plan section 1; commit ff7b0d5).

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| Navigation depth | Two nav layers plus hover flyouts [NOTES] | Fast access to many areas, user-pinnable | **Reject** two layers; our single grouped sidebar is simpler for a non-accountant. **Adapt** pinning only if the item count grows. |
| Create launcher | Global "+ Create", grouped by who it is about [NOTES] | One place to start any document from anywhere; arrow-key columns | **Adapt**: a short "+ New" menu in the top bar (Invoice, Customer, Supplier, Item) is the single biggest shell gap. Keep it one column, verbs first. |
| Search | Focus shows recents and suggested queries [NOTES] | Search is useful before typing anything | **Adapt**: show recent items and "jump to" on focus (client-side, per decision O11.2). Reject natural-language query chips. |
| Company switcher | One company per window, static name [NOTES] | Nothing to learn from; ours is richer (All businesses) | **Keep ours.** |
| Settings placement | Gear opens a scrimmed 4-column modal [NOTES] | Setup kept out of the daily rail | **Reject** the modal; ours already sits in the rail footer. Revisit when Settings is built. |
| Help | Icon in the top bar [NOTES]; contextual help articles exist [DOC] | Help is contextual and searchable | **Adapt** later: our Help button should open short plain-language help for the current screen. |
| User menu | Avatar menu holds profile, sign-out [INFERRED] | Standard place for sign-out and account | **Adapt**: our "signed in as owner" and lock buttons are two separate icons; one user menu would be tidier. |
| Motion | Dialogs instant, buttons 150-200ms [NOTES] | Restraint | **Adopt**: no entry animation on popovers; respect reduced-motion. |
| Accessibility | Missing h1, weak focus ring [NOTES] | QBO fails here | **Do better**: keep one h1 per page and a 2px high-contrast focus ring. |
| Clutter | Ads, AI badges [NOTES] | None to copy | **Reject.** |

### A2. First-run company setup

**QBO description**
- No live inspection of onboarding (needs a new trial; out of scope). [UNVERIFIED]
- Help describes a guided start: sign up, add business details and sales-tax registration, then add customers, suppliers and products; bulk import via spreadsheet is offered for customers; the person who sets up becomes the primary admin; a free 1:1 onboarding session is offered. [DOC get-started pages]
- The only required field on a new customer is the display name. [DOC add-new-customers page]
- QBO has no offline password or local-install step. [INFERRED]

**WE HAVE** (per `10-setup-and-login.md`, SetupWizard/SetupFrame files exist): a first-run wizard on an offline install: set app password and recovery code, create company, import or type opening data, then land on the dashboard; daily app-password login, idle-session expiry, recovery-code reset.

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| Time to first value | Guided checklist, import offered [DOC] | A visible "what's left" list after setup | **Adapt**: a short setup checklist on Home (add a customer, an item, opening balances) that disappears when done. |
| Required fields | Display name only for a customer [DOC] | Low-friction start | **Adopt**: name only to begin; the rest later. |
| Bulk import | Spreadsheet import for customers [DOC] | Quick migration | **Adapt**: we already have typed + import in setup; offer import again from each list's menu. |
| Sign-in | Online account, passwords reset by email [INFERRED] | Familiar | **Reject**: ours is offline with recovery code; keep. |
| Assisted onboarding | Human session offered [DOC] | Reassurance for a non-accountant | **Reject** (offline, single owner); use inline plain-English help instead. |

### A3. Customers list

**QBO description**
- Page "Customers & leads": breadcrumb, tabs Customers/Leads, a promo link, outline "Customer types" button, solid green split button "New customer". [VERIFIED-NOTES 05-customers.md section 2]
- A collapsible five-segment money bar above the table (estimates, unbilled income, overdue invoices, open invoices and credits, recently paid), each a clickable amount with a count. [VERIFIED-NOTES 05-customers.md; 04-money-in.md]
- Toolbar: Search input on the left; Print, Export, and a table-settings button on the right. [VERIFIED-NOTES 05-customers.md]
- Columns: checkbox, Name (sorted ascending), Company name, Phone, Open balance, Action. Row height 46.89px, 8px cell padding, 13px font. [VERIFIED-NOTES 05-customers.md]
- Column headers have keyboard-operable resize buttons (arrow keys, Shift for larger steps). [VERIFIED-NOTES 05-customers.md]
- Sub-customers shown indented under a parent. [VERIFIED-NOTES 05-customers.md]
- Hover shows a copy-phone button; the Action cell is a split button: "Receive payment" when a balance is open, "Create invoice" when zero. [VERIFIED-NOTES 05-customers.md]
- Row click opens a detail page with a 3-pane layout (narrow customer switcher, summary card with open balance and overdue, 11 tabs). [VERIFIED-NOTES 05-customers.md section 3]
- A first-visit spotlight coach-mark blocks clicks until closed. [VERIFIED-NOTES 05-customers.md]
- Not observed: Leads tab, "New customer" menu items (import), batch actions on the customer list, empty/loading/error states, mobile behaviour. [UNVERIFIED per notes section 5]

**WE HAVE** (code grep + frontend-report 12): page header with "New customer", status filter group (Active/Inactive/All), search over name, number, phone, email, GSTIN, a table with a per-row "More actions" menu, delete with a confirm dialog, empty/loading/error states (`CustomerStates.tsx`), tooltips on truncated names. Spec columns: Customer No., Name, Classification, Phone, Email, Status; optional Balance owed is an open question (O12.1). Column show/hide, bulk select + Mark inactive and export are per spec; I did not confirm they are built.

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| Page structure | Breadcrumb, title, tabs, money bar, toolbar, table [NOTES] | Money bar gives "who owes me" before scrolling | **Adapt**: a one-line totals strip (Total owed, Overdue) above the list; collapse remembered. |
| Information hierarchy | Name then Company then Phone then Open balance [NOTES] | Balance sits next to the name | **Adopt**: show "Balance owed" by default (answers O12.1); right-aligned, Indian grouping, brackets with "Credit" for credit balances. |
| Row action | Context-sensitive: Receive payment vs Create invoice [NOTES] | Next best step is one click away | **Adopt**: row button "Receive payment" if owed, else "New invoice". |
| Columns | Resizable, keyboard accessible, saved via table settings [NOTES] | Per-user layout | **Adapt**: column show/hide and saved widths; keep keyboard resize (good a11y pattern). |
| Search | Single search box [NOTES] | Ours searches more fields (GSTIN) | **Keep ours.** |
| Filters | None beyond search on the list; customer types separate [NOTES] | Ours has Active/Inactive | **Keep ours.** |
| Sort | Name asc by default, header sort [NOTES] | Standard | **Adopt**: visible sort arrow and aria-sort. |
| Pagination | First/Previous/n of N/Next/Last [NOTES, on transaction lists] | Count shown as "1-11 of 11" | **Adapt**: page size 25/50/100 plus "n of N". |
| Batch actions | Batch actions menu exists on transaction lists, disabled until a selection; customer-list menu items unverified [NOTES] | Clear disabled state | **Adapt**: bulk Mark inactive only (no bulk delete). |
| Hierarchy | Sub-customers indented [NOTES] | Models branches/jobs | **Reject** for now: fair buyers are not customers (S17-2); revisit with Projects. |
| Density | 46.89px rows, 13px text [NOTES] | Comfortable but low density | **Reject**: keep 36px rows. |
| Empty / loading / error | Not observed; loading on other pages is rotating green dots on blank canvas [NOTES 04-money-in] | QBO's blank loader is weak | **Keep ours** (skeleton, empty message with button, retry). |
| Coach-marks | Blocking spotlight tour [NOTES] | Teaches the screen | **Reject** blocking; **adapt** as dismissible inline hints once. |
| Responsive | Not measured on this screen [NOTES gap] | n/a | n/a |

### A4. Customer create / edit (right-hand drawer)

**QBO description**
- Edit opens from the customer detail page as a 752px right slide-over (dialog role) with the page still visible on the left. [VERIFIED-NOTES 05-customers.md section 4]
- Header: title plus 7 icon jump-buttons (one per section) and a close button. [VERIFIED-NOTES]
- Seven collapsible sections: Name and contact; Communication permissions; Addresses; Notes and attachments; Payments; Additional info; Custom fields. [VERIFIED-NOTES]
- "Name and contact" is long: title, first/middle/last, suffix, company, required display name (auto-focused, green outline), email, phone, Cc, Bcc, mobile, fax, other, website, "name to print on cheques", sub-customer checkbox. [VERIFIED-NOTES]
- Sticky footer with one right-aligned green Save button. [VERIFIED-NOTES]
- Opening balance field exists on the *new* customer form (Payments/Additional info area) with an as-of date, but Intuit advises leaving it blank and entering open invoices instead. [DOC ZA/UK/US opening-balance pages; the field itself not seen live]
- Validation states (duplicate name, missing name) not observed. [UNVERIFIED per notes]

**WE HAVE** (plan section 3; commit 4656e1a): a ~720px right panel (full width under 768px) from `/customers/new` and `/customers/:id/edit`; fixed header and footer; Save and Cancel; duplicate warning and save errors in the footer above the buttons; "Discard changes?" confirm on close when edited; fields sized to content: Name; Classification with Numbering category; Email with Phone; "+ Add second phone" and "+ Add website" links; GSTIN (15 chars, state shown from first two digits); Bill to; "Ship to same as Bill to" tick (default on); "+ Add internal note".

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| Drawer width | 752px [NOTES] | Matches our ~720px | **Keep ours.** |
| Field count | ~30 fields across 7 sections [NOTES] | QBO is heavy; ours is far lighter | **Keep ours**; resist adding Cc/Bcc/fax/title/suffix. |
| Section navigation | Icon jump-bar plus collapsible sections [NOTES] | Helps on a long form | **Reject**: our form is short enough for one scroll. |
| Required marking | Display name only, auto-focus with outline [NOTES] | Single clear required field | **Adopt** (ours: Name; confirm auto-focus on open). |
| Footer | Sticky, one Save button [NOTES] | Simple | **Adapt**: ours has Save + Cancel; add "Save and new" only if bulk entry is common. |
| Duplicate handling | Not observed [UNVERIFIED]; QBO blocks duplicate display names [INFERRED] | n/a | **Keep ours** (warn, allow "use existing"). |
| Close behaviour | Not observed | n/a | **Keep ours** (discard confirm; no close on backdrop click). |
| Opening balance | Optional field on new customer [DOC] | Convenient but discouraged by Intuit | **Reject** on the form; keep the dedicated Opening balances screen (see A7). |
| Extras | Custom fields, attachments, payment terms, sub-customer [NOTES] | Terms and credit limit matter in B2B | **Adapt**: add "Payment terms" and "Credit limit" later, in a collapsed "More" row. |

### A5. Suppliers list and form (QBO: Expenses > Vendors, New vendor drawer)

**QBO description**
- **Not inspected live** (no notes, no live access). The vendor list and drawer are believed to mirror the customer pattern: list with money bar, search, Export/Print, action button, and a right drawer. [INFERRED]
- Intuit help covers adding suppliers in a separate guide; the vendor "opening balance" is discouraged in favour of entering each unpaid bill. [DOC en-za enter-outstanding-balances page]
- A name cannot be shared between customer and vendor lists (desktop-edition book; treat as background). [DOC oreilly ch04, weak]

**WE HAVE** (code files `screens/suppliers/*`, plan section 3): same list/panel pattern as customers, with its own fields.

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| Everything | INFERRED only: same shape as customers | Likely a "Bill / Pay" row action and a "to pay" bar | **Adapt**: mirror the customer row action as "Record bill" or "Pay" once bills exist. |
| Opening balance | Intuit prefers open bills over a profile balance [DOC] | Clearer audit trail | **Adopt** the principle via our Opening balances (A7). |
| Customer vs supplier same party | Separate lists, distinct names [DOC, weak] | Forces two records | **Reject**: consider a "also a customer" link later (INFERRED need for a book business). |

**Gap to close:** a live pass on Vendors needs a browser session that clears the CAPTCHA (owner action) - not possible by me.

### A6. Items list and item record (QBO: Products and services)

**QBO description**
- Item types: Inventory (tracks quantity), Non-inventory, Service, Bundle. Quantity tracking requires Plus/Advanced plan and a setting turned on. [DOC add-inventory and reorder-point pages; Bundle is INFERRED]
- Create via New > choose type > a right-hand drawer. [DOC: "Products and services, select New, then Inventory"]
- Inventory item fields: name, SKU, category, initial quantity on hand, **as-of date**, reorder point, inventory asset account, sales price, income account, cost, expense account. [DOC add-inventory page: initial quantity, as-of date, asset account, reorder point; the full list INFERRED]
- Low stock and Out of stock counts appear at the top of the Products and services page with a "See all" filter. [DOC reorder-point page, read in full]
- Batch actions > Reorder on the filtered view makes one purchase order for one supplier. [DOC reorder-point page]
- Alerts are in-app only; no email alert. [DOC community reply via search]
- Out of stock = quantity zero or below; QBO allows negative stock so an invoice can go out first. [DOC search summary]
- List columns, row height, sort and drawer width were **never inspected**. [UNVERIFIED]

**WE HAVE** (code grep; frontend-report 13; plan section 4): item list with status filter, a stock-tracking filter, search by name or barcode, table with row menu (edit, add stock, write down, make inactive per spec), a stock summary strip (`StockSummary.tsx`), tooltips on truncated names; item form with Name, Unit, Barcode/ISBN, Description, selling/cost/MRP in a shared rupee box (140px), Track stock switch, Reorder level; duplicate warning; "Saved" message after edit; negative stock is blocked; stock enters by bill, opening stock or adjustment.

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| Item types | Inventory / Non-inventory / Service / Bundle [DOC] | Clear type choice up front | **Adapt**: our "Track stock" switch is simpler; keep, add "Service" only if needed. Bundles: defer (box sets?). |
| Low-stock surfacing | Counts on top of list with "See all" filter [DOC] | Visible without searching | **Adopt**: a "Low stock (n)" chip/filter at the top of our list (data is built: `GET /reports/low-stock`). |
| Reorder action | Batch Reorder makes a purchase order [DOC] | Closes the loop from alert to action | **Adapt** later: "Create purchase order" once POs exist. |
| Negative stock | Allowed [DOC] | Lets billing continue | **Reject**: our rule blocks it. |
| Reorder point | Per item, set on create or edit [DOC] | Same as ours | **Keep ours.** |
| Starting quantity | Initial quantity plus as-of date on the item [DOC] | Quick, but changing it later warns about opening value [DOC] | **Reject** on the item form; our Opening stock tab posts to Inventory and OBE with a reversal path. |
| Price/cost fields | Sales price, cost, accounts [DOC/INFERRED] | Links items to accounts | **Reject** account pickers for a non-accountant; keep rupee boxes and MRP (India-specific). |
| ISBN/barcode | SKU field [INFERRED] | n/a | **Keep ours** (Barcode / ISBN). |
| Columns | Not inspected [UNVERIFIED] | n/a | n/a |
| Density/drawer | Not inspected | n/a | n/a |

### A7. Opening balances

**QBO description**
- Bank and other balance-sheet accounts: opening balance entered when creating the account, with a start date; the other side posts to **Opening Balance Equity**, which should end near zero and any remainder is cleared with an accountant. [DOC en-us customer-statements/edit-incorrect-opening-balance; en-us desktop opening balances; UK pages]
- Customers and vendors: a profile "opening balance" field with as-of date exists, but guidance is to leave it blank and enter each open invoice or bill so detail stays visible. [DOC en-za enter-outstanding-balances page]
- Inventory: initial quantity plus as-of date on the item; transactions dated before that date are blocked; editing later warns about changing opening value. [DOC add-inventory and conversion pages]
- No single "opening balances" screen is described. Entry is spread across account, contact and item forms. [DOC + INFERRED]
- Not seen live. [UNVERIFIED]

**WE HAVE** (code grep `screens/opening/*`): one page with a business picker and an "as of" date, four tabs (Accounts, Customers, Suppliers, Opening stock); Accounts tab with rows and a live preview of the balancing amount "Parked in Opening Balance Equity"; Customers and Suppliers tabs each with two directions (owed to you / you owed; credit sides), an "Add" row and a recorded list; Opening stock tab with unit cost and row value, with a reverse action that cancels Inventory and OBE; shared rupee box.

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| One place | Spread across forms [DOC/INFERRED] | Nothing | **Keep ours** (a clear advantage). |
| OBE visibility | Auto-posted, reviewed later via reports [DOC] | Standard accounting name | **Keep ours** (we show the plug live). Add a plain-English "what this means" line. |
| Party balances | Field exists but discouraged; use open invoices/bills [DOC] | Keeps invoice-level detail | **Adapt**: our opening party amounts should optionally allow "enter as opening invoice/bill" so ageing works. Check this against the ageing report. |
| As-of date | Per item / per account [DOC] | Locks earlier dates | **Adopt**: lock postings before the opening date, with a clear message. |
| Corrections | Edit with warning [DOC] | Easy but silent | **Keep ours** (reversal, original stays). |
| Dates/amounts format | US format [NOTES] | n/a | **Keep ours** (DD/MM/YYYY, Indian grouping). |

### A8. Invoice list (QBO: Sales > Invoices / All sales)

**QBO description**
- Invoices page: collapsible money bar with two clickable bands (Unpaid split into Overdue / Not due yet; Paid split into Not deposited / Deposited). [VERIFIED-NOTES qbo-ux-review-report-initial-draft.md section 3]
- Toolbar: Batch actions (Send, Send reminder, Print, Print packing slip, Delete; disabled until a selection), Status filter (All, Needs attention, Unpaid, Overdue, Not due, Paid, Not deposited, Deposited), Date filter (default last 3 months), solid green split "Create invoice". No search box or customer filter on this page. [VERIFIED-NOTES initial-draft]
- Table: 50px rows, 6px 12px padding, 13px text. Columns: checkbox, Date, No., Customer (link), Amount (right-aligned), Status (sortable; stacked "Overdue 5 days" + "Partially paid, amount due"), Action. A table-settings gear toggles optional columns and page size (50/100/200/300) with "save as default". [VERIFIED-NOTES initial-draft]
- Row action: unpaid rows "View/Edit | Receive payment | v"; paid rows "View/Edit | Print | v". Overflow: duplicate, send, send reminder, create task, share link, print, void, delete, view activity. [VERIFIED-NOTES initial-draft]
- The "All sales" page (`/app/sales`) adds Type, Date, Customer and a second row of Status, Delivery method, Errors; negative amounts with a leading minus; **sticky** header, a sticky Total row (`bottom: 35px`) and sticky pagination (`bottom: 0`); footer "First / Previous / 1-58 of 58 / Next / Last". [VERIFIED-NOTES 04-money-in.md section 4]
- Status wording is relative to today ("Due in 4 days", "Overdue 18 days"). [VERIFIED-NOTES 04-money-in.md, 05-customers.md]
- Coach-mark spotlight on first visit. [VERIFIED-NOTES 04-money-in.md]
- Editing an issued invoice is allowed in QBO; delete is offered. [VERIFIED-NOTES initial-draft; conflicts with our rules]

**WE HAVE** (code grep): status tabs with counts (`StatusTabs.tsx`), a search box (number, customer, fair, business), money tiles (`MoneyTiles.tsx`), table with row selection and "select all shown", columns Date, Number, Customer, optional Business and Fair, Amount (rupee), Balance due (rupee), Status chip, Action (status-driven ghost button), a Total row ("Total - n invoices shown"), tooltips on truncation, row menu (`RowMenu.tsx`), "what comes next" dialog; loading/empty states (`ListStates.tsx`).

| Evaluation area | QBO benchmark | What QBO does better / differently | Adopt / adapt / reject |
|---|---|---|---|
| Money bar | Two clickable bands, collapsible [NOTES] | Bands double as filters | **Adapt**: make our tiles clickable filters if not already; add collapse. |
| Status filters | Dropdown of 8 statuses [NOTES] | Ours uses tabs with counts, which is faster | **Keep ours.** |
| Search | None on invoice page [NOTES] | Ours is better | **Keep ours.** |
| Date filter | Default last 3 months [NOTES] | Bounded list is fast and tidy | **Adopt**: date-range filter with a sensible default (current financial year). |
| Customer filter | Only on All sales [NOTES] | Needed for "show me X's invoices" | **Adopt** a customer filter (search already partly covers it). |
| Row action | Context-sensitive primary + overflow [NOTES] | Same pattern as ours | **Keep ours**; add overflow items: Duplicate, Send reminder, View activity (audit). **Reject** Delete/Void-as-delete: cancel with reversal only. |
| Batch actions | Send, reminder, print, delete [NOTES] | Disabled until selection | **Adapt**: Print, Send reminder; **add** "Mark paid" (our O14.3), **reject** Delete. |
| Table settings | Optional columns, page size, saved default [NOTES] | Per-user layout | **Adapt** (shared with customers). |
| Sticky regions | Header, total row, pagination sticky [NOTES] | Totals stay visible while scrolling | **Adopt**: sticky header, total and pager. |
| Status text | Relative ("Overdue 5 days") with partial-paid detail [NOTES] | Immediate meaning | **Adopt**: chip + short text (the "5 days overdue" detail) per our "Today" date. |
| Negatives | Leading minus [NOTES] | n/a | **Reject**: brackets + "Credit". |
| Density | 50px rows [NOTES] | n/a | **Reject**: 36px. |
| Coach-marks | Blocking tour [NOTES] | n/a | **Reject** blocking. |

---

## B. Cross-cutting QBO design language

Measured values are VERIFIED-NOTES (28 Nov; none re-measured this session).

| Topic | QBO value | Evidence | Book Buddha stance |
|---|---|---|---|
| Typeface | Avenir Next (Intuit variant), Avenir, Helvetica, Arial | NOTES workings-01 | Own fonts. |
| Scale | Greeting 34px/500; KPI 24px/400 (line 32px); body 14px; table 13px (line 19.5px); header 12px | NOTES workings-01, 04-money-in | Keep 24px page title; table text 13-14px. |
| Numerals | No `tabular-nums` enforced | NOTES | **Do better**: enforce tabular numerals on money columns. |
| Page canvas / surface | `#F4F5F8` canvas, `#FFFFFF` cards, 1px borders (`#D4D7DC` table lines, `#8D9096` pill border) | NOTES | Own cream/green tokens; same layering idea. |
| Ink | `#21262A` text, `#393A3D` secondary | NOTES | Own palette; verify AA contrast. |
| Colour roles | Green = primary CTA, brand, positive trend; blue = links; amber and red accent bars for open and overdue | NOTES 05-customers | Green primary is fine; do not rely on colour alone for status. |
| Spacing / density | Table rows 46.9px (customers), 50px (invoices), 56.9px (allocation); cell padding 6-8px; top bar 56.9px; rail 74px | NOTES | 36px rows (rule). |
| Buttons | Primary = solid green split button with menu; secondary = outline green; pills (9999px) on dashboard quick-create; table-row actions are small split buttons; 4px rectangles for empty-state CTAs | NOTES workings-01, 04-money-in | No pills for actions; reserve pill for chips. Split buttons only where there is a clear default. |
| Icons | Icon+micro-label rail; utility icons in top bar; hover bookmark star | NOTES | Icons always with accessible names. |
| Tables | Sticky header and sticky total/pager; resizable columns by keyboard; right-aligned amounts; header 12px uppercase-style small caps in places; settings gear for columns and page size | NOTES 04-money-in, 05-customers | Adopt sticky + keyboard resize. |
| Drawers | 752px customer drawer; 384px "Manage" drawer with 350ms slide; shadow `-12px 0 10px -10px #D4D7DC` | NOTES 05-customers, initial-draft | Panel ~720px; no close on backdrop click. |
| Modals / popovers | Radius 8px; shadow `0 4px 16px rgba(0,0,0,.2)`; instant open | NOTES workings-02 | Same radius; keep instant. |
| Toasts | **Not observed** | - | Our "Saved" message stays; announce via live region. |
| Empty states | Blank canvas with 4 rotating green dots while loading; empty-state CTA in 4px rectangle | NOTES 04-money-in, workings-01 | Skeleton + plain-language empty text with one action. |
| Focus | Green outline on auto-focused first field; high-contrast blue outline in the invoice editor; faint grey ring (about 1.3:1) on dashboard pills | NOTES | 2px AA-contrast ring everywhere. |
| Keyboard | Arrow-key navigation in Create menu; resize with arrow keys; dirty-form `beforeunload` guard; draft-restore banner | NOTES workings-02, 04-money-in | Adopt draft recovery for the invoice editor later. |
| Responsive | Dashboard 4 to 3 columns at 1024px; carousel clips and legends truncate | NOTES workings-02 | Test ours at 640/768/1024/1280. |
| Dates / money | `MM/DD/YYYY`; `$4,912.83`; leading minus | NOTES | DD/MM/YYYY, rupee, Indian grouping, brackets. |

---

## C. Sources and access log

**Opened this session**
- `https://qbo.intuit.com/redir/testdrive` redirected to `https://qbo.intuit.com/api/samplecompany/validated?...` = **reCAPTCHA security check. Stopped. No QBO screen was opened live.** Nothing inspected, nothing created.

**Could not access**
- All live QBO screens (customers, vendors, products and services, invoices, shell, onboarding, opening balances). Zero VERIFIED-LIVE items.
- Vendor list/drawer, Products and services list/drawer, onboarding and opening-balance entry were also never covered by the 28 Nov notes.

**Notes read (VERIFIED-NOTES)**: `context/design/qbo-review/05-customers.md`, `04-money-in.md`, `workings-01-foundations.md`, `workings-02-shell-and-dashboard.md`, `qbo-ux-review-report-initial-draft.md`.

**Book Buddha read**: `context/design/frontend-report/12-customers.md`, `13-items-and-stock.md`, `10-setup-and-login.md` (opening only), `plan/Frontend - Sidebar, tooltips and customer-supplier panel (8 Dec 2026).md`, and a light grep of `book-buddha/web/src/app`, `screens/customers`, `items`, `suppliers`, `opening`, `invoices`. I did not read `11-shell-and-dashboard.md` in full, nor UI-BUILD-GUIDE (rules taken from the brief and the QBO-notes cross-references).

**DOC (Intuit help, via search; one page fetched in full)**
- Reorder points / low-stock alerts (fetched): https://quickbooks.intuit.com/learn-support/en-us/getting-started/set-up-and-use-reorder-points/00/263114
- Add inventory products (initial quantity, as-of date): https://quickbooks.intuit.com/learn-support/en-us/help-article/accounting-bookkeeping/add-inventory-products-quickbooks-online/L6eIyKNFi_US_en_US
- Opening balance for accounts / OBE: https://quickbooks.intuit.com/learn-support/en-us/help-article/customer-statements/edit-incorrect-opening-balance/L8Fmpo90c_US_en_US
- Customer / vendor outstanding balances: https://quickbooks.intuit.com/learn-support/en-za/help-article/customer-statements/enter-outstanding-balances-customers-vendors/L90uWlIBd_ZA_en_ZA
- Opening balances (Desktop-based guidance): https://quickbooks.intuit.com/learn-support/en-us/help-article/product-setup/enter-opening-balances-accounts-quickbooks-desktop/L4PfiNhRx_US_en_US
- Add new customers: https://quickbooks.intuit.com/learn-support/en-us/help-articles/edit-customer-information/00/261974
- Get started: https://quickbooks.intuit.com/learn-support/en-ca/help-article/account-management/started-quickbooks-online/L9viDdPJB_CA_en_CA

---

## D. Top differences (summary for the owner)

1. **Create launcher.** QBO has a global "+ Create" with intent-grouped columns; we have per-screen "New" buttons only. Adapt a small "+ New" in the top bar.
2. **Money at the top of lists.** QBO puts clickable owed / overdue / paid bands above the Customers and Invoices tables. Ours has tiles on invoices only; add a totals strip on customers and a "Balance owed" column (default on) with a context-sensitive row action.
3. **Low-stock surfacing.** QBO shows Low stock / Out of stock counts at the top of Products and services with one-click filter and batch Reorder. Ours has the data but no top-of-list alert chip or reorder step.
4. **Sticky table regions.** QBO pins header, total row and pager; add that, plus saved column choices and a date-range filter with a sensible default.
5. **Where we are ahead:** a single Opening balances screen with a live Opening Balance Equity preview and reversals (QBO scatters it across forms and warns on edits), lighter customer form, search across GSTIN, All-businesses switcher, no ads, no blocking coach-marks. Keep these; do not copy QBO's 50px rows, minus-sign negatives, pill buttons or delete.
