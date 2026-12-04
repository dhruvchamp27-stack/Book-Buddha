# Group 11 — App shell, navigation, switcher, TodayBadge, global states, Dashboard

Source: app-flow §2.2, §2.3, Part D; rulings Q12, S16-2(d), S17-13(1); PRODUCT §9; DESIGN/PRD as cited. "server.ts" = `book-buddha/src/api/server.ts`. Current prototype = `book-buddha/web/src/App.tsx` (one long page, no menu).

## Group intro

| Id | Screen / piece | Purpose | Backend status |
|---|---|---|---|
| S11.1 | App shell and sidebar navigation | Frame around every screen; flat menu, 2 clicks | n/a (client) |
| S11.2 | Company / business switcher | Pick one business or "All businesses" | built (lists); scoping per route varies |
| S11.3 | TodayBadge (settable "today") | Shows and sets the date the app treats as today | partial (clock exists in code, no route to set it) |
| S11.4 | Back-dating confirm (global dialog) | Asks before saving an entry dated in an earlier month | built (server side flag) |
| S11.5 | Global states kit (Part D) | One consistent look for loading, empty, error, locked, cancelled | partial (server messages built) |
| S11.6 | Dashboard / Home | Starting page | content OPEN; data routes mostly built |

---

## S11.1 — App shell and sidebar navigation
> The permanent frame: sidebar, top bar, page area. Every other screen sits inside it.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | wraps every route after login | SPEC app-flow §2.3 |
| Entry | After S10.10 login | SPEC §2.1 |
| Exit | Sign out in TopBar menu | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Session / user | `GET /auth/session`, `POST /auth/logout` (server.ts) | built | BUILT |
| Company name for header | `GET /companies` | built | BUILT |
Current prototype: `App()` shows one page titled "Book Buddha" with a hero "Phase 1A Accounting proof of concept" and cards stacked; there is no menu (App.tsx).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Left | Sidebar: Home · Sales (Invoices, Quotations, Credit notes, Challans, Recurring) · Money in · Customers · Purchases (Bills, Expenses, Returns, Purchase orders, Pay suppliers) · Suppliers · Items & stock · Banking (Accounts, Review queue, Reconciliation, Transfers & vouchers) · Fairs · Reports · Settings · Admin. Unbuilt features greyed out "Coming soon" | Sidebar, SidebarNav | SPEC §2.3 (flat, ~2 clicks); order and grouping PROPOSAL (G1-1, G1-2) |
| Top | CompanySwitcher, search (Command), TodayBadge, user menu | TopBar | PROPOSAL |
| Centre | Page area with Breadcrumb for deep pages | Breadcrumb | PROPOSAL |
| Overlay | Toast area, LockedPeriodBanner under TopBar | Toast, LockedPeriodBanner | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | AppShell with fixed sidebar and empty page area | Menu shows on every page | SPEC §2.3 |
| 2 | Nav items with active highlight and tooltips when collapsed | Click moves page, no reload | PROPOSAL |
| 3 | Command palette (Ctrl+K) to jump to any customer, item, invoice | Typing finds results | OPEN (O11.2) |
| 4 | Login gate wrapper | Shell only when signed in | BUILT |
| 5 | Sign out | Returns to login | BUILT |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Global search | Command | Search names, numbers, phones | OPEN (no search route; would use list routes client-side) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click nav item | Opens list screen | Highlight | SPEC |
| Collapse sidebar | Icons only | Remembered | PROPOSAL |
| Sign out | POST logout | Login page | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No business exists | Banner "Add your first business" | SPEC §1.3 |
| Session expiring | S10.11 dialog | SPEC §2.4 |
| API unreachable | Top Alert "Can't reach the app server" | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Click every menu item | Each opens, none 404 | action |
| 2 | Count clicks to reach Quotations | At most 2 | edge |
| 3 | Refresh on a deep page | Same page, still signed in | edge |
| 4 | Narrow window to laptop width | Sidebar collapses, no horizontal scroll | visual |
| 5 | Keyboard: Tab through menu | Visible focus ring | edge |
| 6 | Active item highlighted on nested pages | Parent item lit | visual |
| 7 | Sign out | Cannot go Back into data | error |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O11.1 | Final menu grouping and names ("Money in" vs "Payments", "Sales" vs "Invoices") | Plain naming is a rule | review in the prototype |
| O11.2 | Global search in v1? | Not in the spec | skip / include |

---

## S11.2 — Company / business switcher
> Chooses which business the screens show, or all businesses together.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Location | TopBar left | PROPOSAL |
| Spec | "switch active business or view combined" | SPEC §2.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Companies | `GET /companies` | built | BUILT |
| Businesses | `GET /businesses?companyId=` | built | BUILT |
| Filter by business | most list/report routes take `businessId` (e.g. `GET /invoices?businessId=`, reports); `GET /customers` and `GET /items` are company-wide | built | BUILT |
| "All businesses" | omit `businessId` on reports/`GET /invoices` | built | BUILT |
| Remember choice | client storage | n/a | PROPOSAL |
Current prototype: three dropdowns "Company", "Business", plus Customer/Item/Fair inside "Use saved records" card (App.tsx, `selectCompany`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Control | Company name, dropdown of businesses + "All businesses" | CompanySwitcher (Popover + Command) | SPEC §2.3 |
| Indicator | Colour dot per business | Badge | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Load companies/businesses once at shell start | Names show | BUILT |
| 2 | Context provider holds current business | Lists refetch on change | PROPOSAL |
| 3 | "All businesses" mode | Lists show combined rows with a Business column | SPEC §2.3 |
| 4 | Creating documents in "All" mode forces picking a business | Editor asks | OPEN (O11.3) |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Active business | Popover list | One at a time or All | SPEC §2.3 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Pick a business | Lists reload | Skeleton then data | SPEC |
| Pick All | Combined view | Banner "Showing all businesses" | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| One business only | Switcher shows name, no menu | PROPOSAL |
| None | Prompt to add | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Switch Books to Magazines | Invoice list changes | action |
| 2 | Choose All | Counts equal the sum | action |
| 3 | Reload page | Choice remembered | edge |
| 4 | Create invoice while on All | Asked which business | edge |
| 5 | Customers list when switching | Same customers (company-wide) | edge |
| 6 | Long business name | Truncates with tooltip | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O11.3 | New document while "All businesses" is selected | Every document needs one business | force pick; disable New |

---

## S11.3 — TodayBadge (settable "today")
> Shows which date the app treats as today and lets the owner change it, so back-dating rules and default dates follow it.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Location | TopBar right | PROPOSAL |
| Ruling | The app has one settable "today"; every default date and the back-date rule read it | SPEC S17-13(1), Q12 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| One clock | `BuildApiOptions.today` -> `registerToday` (server.ts; `database/ist-date.ts`) | built in code | BUILT |
| Read today | none (routes use `repository.today()` internally) | not built | OPEN |
| Set today from the screen | none; the option is passed in code only (never from a route) | not built | OPEN |
Current prototype: `new Date().toISOString().slice(0,10)` for invoice date (App.tsx); no badge.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Badge | "Today: 23/11/26" (amber when not the real date) | TodayBadge | SPEC S17-13 |
| Popover | Calendar, "Use real date", note | Popover, Calendar | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Read-only badge showing the real IST date | Shows today | SPEC |
| 2 | Backend route to read and set "today" with audit event | route exists | OPEN (needs ruling and slice) |
| 3 | Popover to change; amber state when different from real date | Badge turns amber | PROPOSAL |
| 4 | Default dates in all editors read the badge | New invoice opens on that date | SPEC S17-13 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Today | Calendar | Date only; IST | SPEC (`ist-date.ts`) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Change date | New default for all screens | Toast "Today is now 5/10/26"; badge amber | OPEN |
| Use real date | Resets | Badge normal | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Real date | plain badge | PROPOSAL |
| Overridden | amber with "not the real date" | PROPOSAL |
| Locked year at that date | LockedPeriodBanner | BUILT |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open app | Badge equals real IST date | visual |
| 2 | Set to an earlier month, new invoice | Date prefilled with badge date | action |
| 3 | Set to earlier month then date an entry in this real month | No back-date prompt (today = badge) | edge |
| 4 | Reload | Setting kept or reset as decided | edge |
| 5 | Two users / tabs | Same today | edge |
| 6 | Audit log | Change recorded | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O11.4 | Is "today" a screen setting at all, or test-only? S17-13(1) says the app "gets" it for tests | Decides whether this exists for the user | test-only (no badge) / user-visible badge |
| O11.5 | Stored where and does it survive restart? Who may change? | Safety | per session / saved / admin only |

---

## S11.4 — Back-dating confirm (global dialog)
> When an entry is dated in an earlier calendar month than "today", the app stops and asks first.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Used by | every dated save: invoice, payment, credit note, stock, opening balances, bills, refunds | SPEC Q12, S16-2(d) |
| Trigger | date in an earlier calendar month than today | SPEC Q12 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Server refuses unless `confirmBackdatedMonth: true` | on `POST /invoices/:id/payments`, `/invoices/:id/finalize`, `/credit-notes/:id/finalize`, `/credit-notes/:id/refunds`, `/credit-notes/:id/applications`, `/inventory/movements`, `/inventory/write-downs`, `/opening-balances` and others (server.ts); `assertBackdatedConfirmed` in `ist-date.ts` | built | BUILT |
| Locked financial year | refused outright (not confirmable) | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dialog | "This is dated {readable date}, an earlier month than today ({today}). Save it anyway?" | BackdateConfirm (AlertDialog) | SPEC Q12 |
| Buttons | "Confirm and save", "Change the date" | Button | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Client check of the date against TodayBadge before sending | Dialog opens before the call | PROPOSAL |
| 2 | Resend with `confirmBackdatedMonth: true` | Saved | BUILT |
| 3 | Fallback: if server answers with the back-date message, show the same dialog | Works even if client check missed | BUILT (message text unverified) |

### 5. Fields
none (a dialog).

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Confirm | Save with flag | Toast "Saved, dated 5 Oct 2026" | BUILT |
| Change the date | Back to field | focus on date | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Locked year | LockedPeriodBanner, no confirm available | BUILT |
| History item (before opening date) | Different dialog: "kept as history, posts nothing" (`confirmBeforeOpening`) | BUILT (F); wording OPEN |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Date an entry this month | No dialog | action |
| 2 | Date last month | Dialog | action |
| 3 | Confirm | Saves | action |
| 4 | Change date | No save | action |
| 5 | Date in locked year | Refusal, no confirm option | error |
| 6 | Same dialog wording on every screen | Identical | visual |
| 7 | Before-opening date | History dialog, not this one | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O11.6 | Should confirmation be needed once per document or per save? | Autosave drafts re-save often | on finalize only / every dated save |

---

## S11.5 — Global states kit
> One look and wording for every state in app-flow Part D, so the 30-plus screens behave the same.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Used by | all screens | SPEC Part D |
| Spec list | Loading · Empty (fresh and per-list) · Validation error · Short-stock blocked · Duplicate warn-but-allow · Network/API error (form state kept) · Saved/Posted · Cancelled · Locked (FY/document) · Session-expiry | SPEC Part D |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Plain error messages from the server | error handler in server.ts returns `{error, issues}` with HTTP 400 for validation | built | BUILT |
| Locked period | server refusal on posting into a locked year | built | BUILT |
| Duplicate warning | `GET /customers/duplicates?companyId=&name=&phone=&email=&gstin=` | built for customers only | BUILT |
| Short stock | refusal from invoice finalise | built | BUILT |
Current prototype: a single `notice` banner and `muted` empty texts (App.tsx `message`).

### 3. Layout (the kit, not a page)
| Region | Contents | Components | Tag |
|---|---|---|---|
| Loading | Skeleton rows, never a blank page | Skeleton, LoadingState | SPEC Part D |
| Empty | Short sentence + one action button | EmptyState | SPEC Part D |
| Error | Plain sentence + "Try again", form kept | ErrorState, Alert | SPEC Part D |
| Locked | Banner on top of page, fields read-only | LockedPeriodBanner | SPEC Part D |
| Cancelled | Grey StatusChip, red strike on number, read-only | StatusChip | SPEC §5.5 |
| Saved | Toast | Toast | SPEC Part D |
| Duplicate | inline Alert with "Use existing" / "Continue" | Alert | SPEC §3.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | LoadingState, EmptyState, ErrorState components | Shown in a demo page | SPEC |
| 2 | One API wrapper that turns server `error` into plain text and keeps form values | Forced 400 shows message | BUILT |
| 3 | StatusChip colours for Draft, Issued, Partial, Paid, Cancelled, Overdue | Chips consistent | SPEC §5.1; OPEN naming (O11.7) |
| 4 | LockedPeriodBanner trigger | Posting into locked year shows it | BUILT |

### 5. Fields
none.

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Try again | Repeat request | Skeleton | SPEC |
| Save failure | Form stays | Alert | SPEC Part D |

### 7. States
All the above are the content of this screen.

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open each list on an empty company | Same empty wording style, one button | visual |
| 2 | Kill server, load a list | ErrorState with Try again | error |
| 3 | Kill server while saving | Typed values kept | error |
| 4 | Post into locked year | Banner and plain refusal | error |
| 5 | Duplicate customer | Existing record suggested, can continue | edge |
| 6 | Compare skeleton vs table height | No big layout jump | visual |
| 7 | Cancelled document | Clearly marked everywhere | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O11.7 | Status label "Issued" or "Finalised"? (PRODUCT §11 item 8; API says FINALIZED) | One word everywhere | Issued / Finalised |
| O11.8 | Offline state: the app is local; what does "offline" show for Google/email features only? | Avoids false alarms | message only on those features |

---

## S11.6 — Dashboard / Home
> The landing page after login. Its content is not decided; this section only offers options.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/` | PROPOSAL |
| Entry | After login, logo click | SPEC §2.2 |
| Exit | Any area via tiles or menu | SPEC §2.2 |

### 2. Backend reality (data available for options)
| Possible content | Route (file) | Status | Tag |
|---|---|---|---|
| Money customers owe | `GET /reports/receivables` | built | BUILT |
| Overdue / ageing | `GET /reports/receivables-ageing` | built | BUILT |
| Collections | `GET /reports/collections` | built | BUILT |
| Sales by period or fair | `GET /reports/sales-by-business`, `/sales-by-fair`, `/sales-by-customer` | built | BUILT |
| Profit this year | `GET /reports/profit-and-loss` | built | BUILT |
| Bills to pay | `GET /reports/payables` | built (purchase side, groups 20–25) | BUILT |
| Low stock | `GET /reports/low-stock` | built | BUILT |
| Recurring invoices due | `GET /reports/upcoming-recurring-invoices` | built | BUILT |
| Recent activity | `GET /audit-events` | built | BUILT |
| Drafts waiting | `GET /invoices` filtered by status | built | BUILT |
| Bank cash balance / review queue | `bank-feed`, `cash-flow-routes.ts` | built (groups 20–25) | BUILT |
Current prototype: none; "Phase 1A hero" plus report cards (Trial Balance, Profit and Loss, Balance Sheet, Receivables, Fair sales) at the bottom of App.tsx.

### 3. Layout (OPTIONS, not decided)
| Option | What it shows | Pros / cons | Tag |
|---|---|---|---|
| A. Shortcut-first | Big buttons: New invoice, Receive payment, New customer, Add stock; recent items | Fast for non-accountant; shows no numbers | OPEN |
| B. Figures-first | Tiles: Owed to you, Overdue, Sales this month, Cash in bank | Quick health check; needs chosen definitions | OPEN |
| C. To-do-first | Lists: Overdue invoices, Low stock, Drafts, Recurring due, Bank lines to review | Action driven; fewer figures | OPEN |
| D. Mixed (A top, C below, B small) | Combination | More to build | OPEN |
Every option reuses: Card, MoneyText, EmptyState, FilterBar (period), Skeleton.

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Page frame with business and period controls | Page shows inside the shell | PROPOSAL |
| 2 | Empty fresh-company state "Nothing yet — create your first customer/item/invoice" with three buttons | Shows on empty company | SPEC §2.2 |
| 3 | Chosen tiles/lists from data above | Figures equal the matching report | BUILT |
| 4 | Click-through: each tile opens the matching list/report | Link works | PROPOSAL |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Period | Select (This month, This FY) | Default OPEN | OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click tile | Opens filtered list | none | PROPOSAL |
| Change business | Tiles reload | Skeleton | SPEC §2.2 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | "Loading…" skeleton | SPEC §2.2 |
| Fresh company | Three first-step buttons | SPEC §2.2 |
| Error | Retry | SPEC §2.2 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Fresh company | First-step prompt, no zeros everywhere | visual |
| 2 | Tile "Owed to you" vs Receivables report | Same figure to the paise | action |
| 3 | Switch business | Figures change | action |
| 4 | Click each tile | Right destination | action |
| 5 | Server down | Retry state | error |
| 6 | Many overdue invoices | List caps with "View all" | edge |
| 7 | Alignment of tiles, numbers right-aligned | Neat grid | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O11.9 | Which dashboard content (A, B, C or D)? | Spec leaves it open (app-flow Part E 1) | see table |
| O11.10 | Which figures and definitions (owed = all unpaid invoices? Sales = invoiced or received?) | Must tie to reports | decide with options B/C |
| O11.11 | Should Dashboard show the Trial Balance-type checks? | Prototype did | no (PRODUCT §9: no debits/credits) |

---

## Components used
| Component | Screens | Variant |
|---|---|---|
| AppShell, Sidebar, SidebarNav, TopBar, Breadcrumb | S11.1 | collapsible |
| CompanySwitcher | S11.2 | with "All businesses" |
| TodayBadge | S11.3 | amber when overridden |
| BackdateConfirm | S11.4 | |
| LoadingState, EmptyState, ErrorState, LockedPeriodBanner, StatusChip, Toast, Alert, Skeleton | S11.5 | |
| Card, MoneyText, FilterBar, Command | S11.6, S11.1 | |

## New components needed
| Component | Why | Tag |
|---|---|---|
| StatTile (figure + label + link) | Dashboard options B/D | PROPOSAL |
| ApiProvider (error to plain text, session handling) | S11.5 | PROPOSAL |
