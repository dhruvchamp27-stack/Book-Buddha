# Group 24 — Settings (frontend report, groups 20–25)

Tags: SPEC · BUILT · PROTO · PROPOSAL · OPEN. Spec: app-flow §11.1–11.9; rulings S17-4, S17-8, S17-9 (numbering), S17-6 (cash-flow section), G / Q12 / S17-13 (clock and back-dating), S15-2 (payment modes), S18-2 (Active/Inactive). **Honest summary: most of Settings has no backend.** Only financial years, the chart of accounts (+ cash-flow section), payment modes and expense categories have routes. There is **no settings table and no settings route** (searched `server.ts` and all `*-routes.ts`: nothing for numbering, lists other than payment modes, custom fields, product defaults, email, logo, display formats). "Current prototype" = `web/src/App.tsx`: its only settings-like screen is the **"Year close → Financial years" card** (`loadFinancialYears`, `submitFinancialYear`, start/end date form, list). Company, business, accounting basis are set once in `submitSetup` ("Create new records").

## Group intro — screens

| ID | Screen | One-line purpose | Backend status |
|---|---|---|---|
| S24.1 | Settings home | Flat list of all settings pages, 2 clicks to any | no backend needed |
| S24.2 | Numbering | Show how the app numbers documents (not number boxes) | rules built; **no settings** |
| S24.3 | Financial years | Create years; lock or unlock | built (create, list, lock) |
| S24.4 | Today and back-dating | The settable "today" and the back-dating confirm | clock built in code; **no route, no stored setting** |
| S24.5 | Lists | Payment modes, expense categories, classifications, units, tax names | partial |
| S24.6 | Chart of accounts (+ cash-flow section) | Add, rename, hide accounts; choose cash-flow section | built |
| S24.7 | Custom fields | Define extra fields once; gear icon on records | **not built** |
| S24.8 | Product defaults | Track-stock default, stock on challan, low-stock alerts | **not built** |
| S24.9 | Email account | Reminders, scheduled reports | **not built** |
| S24.10 | Business identity | Name, address, logo | partial (names only at creation) |
| S24.11 | Other | Number grouping, date format, accounting basis, document-lock mode, bank rules link | mostly **not built** |

## Shared rules

| Rule | What the screen does | Tag |
|---|---|---|
| ST-1 | Settings are flat and plainly named, about 2 clicks to any page | SPEC app-flow §11.1 |
| ST-2 | While saving "Saving…"; before anything is saved the default is shown; an invalid value is blocked with a plain message | SPEC app-flow §11 footer |
| ST-3 | Every settings change is audit-logged (audit log covers settings, tax-rate and product changes) | SPEC app-flow §12.1 |
| ST-4 | A not-built page shows in the list as "Coming" with one line why, or is hidden: Dhruv chooses | PROPOSAL |
| G1/G2 | Behind login; 400 plain message; 500 → ErrorState | BUILT (server.ts) |

---

## S24.1 — Settings home
> One page listing every settings area; the only way in.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Sidebar → Settings · `/settings` | SPEC §11.1 (URL PROPOSAL) |
| Exit | Card → S24.2 to S24.11 | SPEC §11.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| None (static list) | – | n/a | PROPOSAL |
Current prototype: none (the Financial years card sits on the main page).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Settings" | PageHeader | SPEC §11.1 |
| Cards | Numbering · Financial years · Today and back-dating · Lists · Chart of accounts · Custom fields · Product defaults · Email · Business identity · Other; later Admin links (S25) | Card grid | SPEC §11.2–11.9 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Card grid | Every card opens a page | SPEC §11.1 |
| 2 | "Coming" marker on unbuilt pages | Visible | PROPOSAL (ST-4) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Card | Card | title, one-line meaning, status | SPEC §11.1 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click card | Opens page | Page | SPEC §11.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Normal | Grid | SPEC §11.1 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Click each card | Opens, no 404 | action |
| 2 | Count clicks from sidebar | 2 | visual |
| 3 | Plain names | No jargon | visual |
| 4 | Keyboard | Reachable | visual |
| 5 | Narrow window | Reflows | visual |
| 6 | Not-built cards | Clearly marked | visual |
| 7 | Back button | Returns | action |
| 8 | Admin links | Present | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Show unbuilt settings as "Coming" or hide? | Honesty vs clutter | show / hide |
| 2 | Where do Admin items (audit log, backup) live: here or a separate Admin menu? | app-flow separates §11 and §12 | one menu / two |

---

## S24.2 — Numbering
> How the app numbers each document. The user does **not** type numbers anywhere; this page explains and, if allowed, adjusts the pattern.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Numbering · `/settings/numbering` | SPEC §11.2 |
| Ruling | S17-4 no manual numbering; S17-8 number given at first save; S17-9 format `INV-001/25-26`, per business, restarting each financial year (not 1 Jan), prefixes INV, QUO, CN, PR (RV, PV, TRF already) | SPEC S17-4, S17-8, S17-9 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Numbering itself | `nextBusinessNumber` in repository.ts: highest ever + 1, prefix and FY of the document's own date; HTTP create routes refuse a `number` | built (rule) | BUILT |
| Read or change the pattern | none | not built | OPEN |
| Documents the app does NOT number | Supplier bills and expenses (own number typed, S17-4c, S17-9), imported documents (keep their own) | built | SPEC S17-4(c) |
| Credit notes and customer payments | Prefix list from S17-9 has CN; payments "PMT-" in app-flow §7.1 (not ruled in S17-9) | unverified | OPEN |
Current prototype: none (the old number boxes on invoice and credit note were removed by P1 / S17-13(3); no number input is left in App.tsx).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Explainer | "Numbers are given automatically when you first save" | Alert (info) | SPEC S17-8 |
| Table | Document · Pattern · Next number · Restarts | DataTable (read-only) | PROPOSAL |
| Edit (only if allowed) | Prefix, padding | Form | OPEN |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Read-only table with the ruled patterns (static) | Matches S17-9 | SPEC S17-9 |
| 2 | "Next number" per business from data | Needs a route to peek | OPEN |
| 3 | Editable prefix | Only after Dhruv decides | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Pattern | Text | `PREFIX-001/YY-YY` | SPEC S17-9 |
| Counter restart | Text | each financial year | SPEC S17-9; app-flow §11.2 |
| Shared counter, richer tokens | – | app-flow §11.2 mentions; not ruled | OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| None (read-only) | – | – | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Read-only | Info banner | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Create an invoice | Number INV-001/25-26 shown, no box to type | visual |
| 2 | Next invoice | 002 | action |
| 3 | New FY invoice | Restarts at 001/26-27 | edge |
| 4 | Two businesses | Own counters | edge |
| 5 | Convert a quotation | Next INV number, link to QUO | action |
| 6 | Cancel an invoice | Number not reused | edge |
| 7 | Try to send a number via the API | Refused | error |
| 8 | Page has no number input | True | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Is numbering configurable at all (prefix, padding) given S17-4 and S17-9? app-flow §11.2 predates the rulings | Whether this is a page or a help text | read-only / editable prefix |
| 2 | Prefix for POs, payments, bills of our own? | Not in S17-9 | decide |

---

## S24.3 — Financial years
> Define each business's financial years so retained earnings split correctly, and lock a year when it is finished.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Financial years · `/settings/financial-years` | SPEC §11.3 |
| Related | Locking is also S25.3 | SPEC §12.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /financial-years?businessId=` (required) (server.ts 928) | built | BUILT |
| Create | `POST /financial-years {businessId, startsOn, endsOn}` → 201 `{id}` | built | BUILT |
| Lock / unlock | `POST /financial-years/:id/lock {locked, reason?}` (server.ts 940) | built | BUILT |
| Status | OPEN or LOCKED | built | BUILT |
Current prototype: **"Year close → Financial years" card** (`loadFinancialYears`, `submitFinancialYear`): lists years, form for start and end, says nothing is posted.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Business picker, "Add year" | PageHeader, Select | SPEC §11.3 ("per business") |
| Table | Start, End, Status, Lock button | DataTable, StatusChip | BUILT |
| Add dialog | Start, end | Dialog, DateInput | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List per business | Years show | BUILT / PROTO |
| 2 | Add year dialog; plain note "adds no entries" | Saved | PROTO |
| 3 | Lock/unlock with reason (see S25.3) | Status flips | BUILT |
| 4 | Suggest next year dates (1 April to 31 March) | Pre-filled | PROPOSAL (India FY, not ruled) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Starts on / Ends on | DateInput | Required; overlap and order checks happen in backend (messages not read) | BUILT |
| Status | StatusChip | Open / Locked | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add | POST | Toast | BUILT |
| Lock | ConfirmDialog (reason) then POST | Chip Locked, banner elsewhere | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No years | "No financial years yet; retained earnings are not split" | PROTO (card text) |
| Locked | Lock icon | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add 01/04/25–31/03/26 | Listed Open | action |
| 2 | Overlapping year | Refused | error |
| 3 | End before start | Refused | error |
| 4 | Lock it, post an invoice in it | Refused | error |
| 5 | Unlock | Posting works | action |
| 6 | Balance sheet retained earnings | Splits at the boundary | action |
| 7 | Second business | Own list | edge |
| 8 | Date entry shortcuts | T / M work | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Is unlocking allowed in V1? Route allows `locked:false`; spec says only Admin corrects | Safety | allow with reason / refuse |
| 2 | Default year start (1 April)? | Convenience | confirm |

---

## S24.4 — Today and back-dating
> The one "today" the app uses everywhere, and the confirm shown when a date falls in an earlier month.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | TodayBadge in the TopBar; detail in Settings → Today and back-dating | PROPOSAL |
| Rulings | G (built S18): one settable "today" per database; every dated posting door asks for confirm when the date is in an earlier calendar month; Q12; S17-13(1) (the clock is for tests to pin) | SPEC G, Q12, S17-13 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Clock | `new AccountingRepository(path, {today})`, `buildApi(repo, {today})`, `registerToday`; default IST (`ist-date.ts`) | built in code | BUILT |
| Read today over HTTP | none | not built | OPEN |
| Change today from the screen | none; stored nowhere | not built | OPEN |
| Confirm flag | `confirmBackdatedMonth: true` on about 30 posting doors; FY lock first, then back-dating | built | BUILT (architecture "Clock and back-dating") |
| Doors that cannot take the flag over HTTP | internal transfers and vouchers (S21.8, S21.9) | gap | OPEN |
| Imports | preview flags each row, commit is the confirmation | built | BUILT |
Current prototype: none (its invoice date field defaults to the browser's `new Date()`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| TopBar | "Today: 23/11/26" chip | TodayBadge | SPEC components list |
| Page | Explanation, the current "today", the rule in plain words | Card, Alert | PROPOSAL |
| Control | "Change today" (only if Dhruv wants a user-facing control) | DateInput, Button | OPEN |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | Decide: is "today" user-settable at all or test-only? | Ruling | OPEN |
| 1 | If yes: a route to read and set today (audited) | Badge shows it | OPEN |
| 2 | BackdateConfirm dialog used by every dated screen | Text: "This date is in an earlier month than today. Post anyway?" | SPEC G |
| 3 | Fallback until a route exists: client clock, and show the backend's 400 | Works | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Today | DateInput | IST date | OPEN |
| Back-dated | rule | an earlier calendar month than today | SPEC Q12 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Post a back-dated entry | BackdateConfirm; re-send with flag | Posted with "Back-dated" mark | SPEC G |
| Change today | Updates the clock | Badge changes, toast | OPEN |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Today differs from the PC date | Badge highlights | PROPOSAL |
| Locked year | Takes priority over back-dating | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Date in this month | No prompt | action |
| 2 | Date last month | Prompt | action |
| 3 | Say no | Nothing posted | action |
| 4 | Say yes | Posts, audit event | action |
| 5 | Locked year and last month | Locked refusal first | edge |
| 6 | Import with last-month rows | Preview flags them | edge |
| 7 | Transfer last month | Currently 400 (gap) | error |
| 8 | Badge matches the PC date | Yes by default | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Is "today" settable by the user or only by tests? | Q12 / S17-13 are about tests | test-only / user setting |
| 2 | Route to read today | Screens need it for BackdateConfirm | add |

---

## S24.5 — Lists
> Small editable lists: payment methods and modes, expense categories, customer classifications, units, tax names and rates.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Lists · `/settings/lists` | SPEC §11.4 |
| Primary action | add / edit / reorder; in-use delete is warned | SPEC §11.4 |

### 2. Backend reality
| List | Route (file) | Status | Tag |
|---|---|---|---|
| Payment modes | `GET /payment-modes?companyId=&includeInactive=`, `POST /payment-modes {companyId, code, label}`, `PATCH /payment-modes/:code {companyId, label?, active?}` (bank-account-routes.ts 123–133); seeded CASH, NEFT, RTGS, IMPS, UPI, CHEQUE, OTHER | built; no reorder, no delete | BUILT |
| Expense categories | `POST` / `GET /expense-categories` (server.ts 1487, 1492) | create and list only | BUILT |
| Customer classifications | fixed list: Individual, Business, Company, Partnership, Trust, Charity, Government, Other (`CUSTOMER_CLASSIFICATIONS`) | fixed in code | BUILT |
| Customer numbering categories | SCH, LIB, CLG, RET, GEN (fixed) | fixed in code | BUILT |
| Units | item `unit` is free text | no list | OPEN |
| Tax names / rates | tax is a type (none, CGST+SGST, IGST) plus a rate per document; no named tax list; GST per line pending (slice I) | not built | OPEN |
| Payment methods (Cash/Bank/UPI/Cheque/Other, app-flow §7.2) | = payment modes + money accounts | built | SPEC S15-1(2) |
| Chart of accounts | see S24.6 | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Tabs | Payment modes · Expense categories · Classifications · Units · Taxes | Tabs | SPEC §11.4 |
| Each tab | Table with Add, Edit, Active switch | DataTable, Dialog | BUILT for first two |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Payment modes tab | Mode added, hidden when inactive | BUILT |
| 2 | Expense categories tab (add; no edit) | Appears in S20.12 | BUILT |
| 3 | Classifications shown read-only | Listed | BUILT |
| 4 | Units, taxes tabs | Awaits decisions | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Mode code | Input | short code, unique per company | BUILT |
| Mode label | Input | shown to the user | BUILT |
| Active | Switch | hidden from pickers when off | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add mode | POST | Toast | BUILT |
| Switch off a mode in use | Allowed (old payments keep it) | Note | BUILT (not verified) |
| Delete in-use item | Not possible; warned | Message | SPEC §11.4 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty list | Seeded defaults | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add mode "Wire" | In payment pickers | action |
| 2 | Deactivate it | Gone from pickers | action |
| 3 | Duplicate code | Refused | error |
| 4 | Add category | In expense form | action |
| 5 | Classification list | Matches customer form | visual |
| 6 | Reorder | Not available | edge |
| 7 | Old payment with deactivated mode | Still shows | edge |
| 8 | Alignment | Consistent tabs | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Units and tax lists: build in V1? | Not in backend | defer |
| 2 | Editable classifications? | Fixed enum in code | fixed / editable |

---

## S24.6 — Chart of accounts (+ cash-flow section)
> The account list behind the books; add, rename, hide accounts; choose which cash-flow section an account belongs to. Normal users rarely come here.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Chart of accounts · `/settings/accounts` | SPEC §11.4 |
| Rulings | S2-1: no role, no normal side, no cash-view flag on user accounts; S17-6: an asset account created asks for a cash-flow section (default Operating) | SPEC S2-1, S17-6 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /accounts?companyId=&includeInactive=` (server.ts 1025) | built | BUILT |
| Create | `POST /accounts {companyId, code, name, type ASSET/LIABILITY/EQUITY/INCOME/EXPENSE, parentCode?}` → 201 | built | BUILT |
| Rename | `PATCH /accounts/:code {name}` | built | BUILT |
| Hide / show | `POST /accounts/:code/active {active}` | built | BUILT |
| Cash-flow section | `PUT /chart-accounts/:code/cash-flow-section {section: OPERATING/INVESTING/FINANCING/null}` (cash-flow-routes.ts 48); null = derive | built | BUILT |
| Reading the current section | not in the list route | gap | OPEN |
| Control accounts | engine-owned (cash, bank, receivables, payables, inventory, GST…); cannot be changed | built | SPEC S2-1 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Chart of accounts", Add account, Show hidden | PageHeader, Switch | BUILT |
| Tree / table | Name, code, type (Asset…), parent, cash-flow section (assets), Active | DataTable | BUILT |
| Add dialog | Name, code, type, parent, section | Dialog | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List grouped by type | Accounts show | BUILT |
| 2 | Add account | Appears in pickers | BUILT |
| 3 | Rename and hide | Works; control accounts locked | BUILT |
| 4 | Section picker for asset accounts at create and on edit | Cash flow moves it | BUILT |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Code | Input | 2–40 characters, unique | BUILT |
| Name | Input | Required | BUILT |
| Type | Select | five types; plain names (Asset, Owes, Capital, Income, Expense) | PROPOSAL (labels) |
| Parent | Combobox | optional | BUILT |
| Cash-flow section | Select | Operating / Investing / Financing / Automatic | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add | POST | Toast | BUILT |
| Hide an account in use | Backend guards (message) | Alert | SPEC S18-2 ("chart accounts keep their own guards") |
| Set section | PUT | Toast | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Hidden accounts | Greyed, only with the switch | BUILT |
| System account | Lock icon, no edit | SPEC S2-1 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add "Vehicle" asset | Listed; asks for section | action |
| 2 | Set Investing, run Cash flow | Under Investing | action |
| 3 | Rename | Reports show new name | action |
| 4 | Hide an account with a balance | Refused or allowed per guard | edge |
| 5 | Edit Cash | Not allowed | error |
| 6 | Duplicate code | Refused | error |
| 7 | Parent from another type | Check | edge |
| 8 | Delete | No delete exists | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | How to read an account's current section? | List route lacks it | add field |
| 2 | Friendly account-type names | Non-accountant | Dhruv to choose |

---

## S24.7 — Custom fields
> Define extra fields once (text, multiline, dropdown, switch, date; any can be a duplicate-check key); the gear icon on each record page adds one inline. **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Custom fields · `/settings/custom-fields` | SPEC §11.5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Any custom-field table or route | none (searched src) | not built | SPEC §11.5 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Table | Field name, type, records it applies to, duplicate-check key | DataTable | SPEC §11.5 |
| Editor | Name, type, options (dropdown), records | Sheet | SPEC §11.5 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND first (definitions and values) | – | OPEN |
| 1 | Manage list | Add / edit | SPEC §11.5 |
| 2 | Gear icon on record pages | Adds inline | SPEC §11.5 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Type | Select | text, multiline, dropdown, switch, date | SPEC §11.5 |
| Duplicate-check key | Switch | warn-and-allow | SPEC §11.5 |
| Records covered | Checkbox group | confirmed: invoices, bills, items, customers, reports; others unconfirmed | OPEN (Part E #3) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add field | Appears on forms | Toast | SPEC §11.5 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Not built | "Coming" | PROPOSAL |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add text field on invoices | Appears on invoice form | action |
| 2 | Dropdown with 3 options | Choices shown | action |
| 3 | Duplicate key | Warns | edge |
| 4 | Existing records | Empty value | edge |
| 5 | Remove a field in use | Warned | edge |
| 6 | Report column | Appears | edge |
| 7 | Export | Included | edge |
| 8 | Gear icon vs Settings | Same field | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Which records get custom fields (quotes, credit notes, challans, POs)? | Part E #3 | Dhruv |
| 2 | V1 or later? No backend | Scope | decide |

---

## S24.8 — Product defaults
> Defaults for new items and stock behaviour. **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Product defaults · `/settings/products` | SPEC §11.6 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Default Track-stock, show stock on challan/PDF, low-stock alert on/off | none (item create has per-item `trackStock`, `reorderThreshold`) | not built | SPEC §11.6 |
| Low-stock list | `GET /reports/low-stock` | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Form | Three switches with help text | Switch, Form | SPEC §11.6 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND settings store | – | OPEN |
| 1 | Switches | Saved and applied to new items | SPEC §11.6 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Track stock by default | Switch | new items only | SPEC §11.6 |
| Show stock quantity on challan / PDF | Switch | challan not built | SPEC §11.6 |
| Low-stock alert | Switch | business-level fallback in §11.9 | SPEC §11.6, §11.9 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Toggle | Saves | "Saving…" | SPEC §11 footer |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Defaults shown when nothing saved | | SPEC §11 footer |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Turn Track stock off | New item defaults off | action |
| 2 | Existing items | Unchanged | edge |
| 3 | Low-stock alert off | No alerts | action |
| 4 | Reload | Persists | action |
| 5 | Audit log | Change recorded | action |
| 6 | Wording | Plain | visual |
| 7 | Keyboard | Works | visual |
| 8 | Invalid | n/a | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Build a settings store (one table) for S24.8–11? | Shared need | one slice |

---

## S24.9 — Email account
> Optional; enables reminders, scheduled reports and bulk email (needs internet). **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Email · `/settings/email` | SPEC §11.7 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Any email sending, settings, credentials storage | none | not built | SPEC §11.7 |
| Secrets rule | A mail password is a secret; storage design needed | – | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Form | Provider, address, password / app key, reply-to, BCC, signature, attach-PDF switch, Test | Form | SPEC §11.7 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND + secret storage + PDF (Q16) | – | OPEN |
| 1 | Form + test send | Test email arrives | SPEC §11.7 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Account password | Input (secret) | never shown back | SPEC CLAUDE.md rule 1 |
| Signature | Textarea | | SPEC §11.7 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Test | Sends | Toast | SPEC §11.7 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Offline | "Needs internet" | SPEC §11.7 |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Save and test | Arrives | action |
| 2 | Wrong password | Plain error | error |
| 3 | Offline | Message | error |
| 4 | Password not shown on reload | True | visual |
| 5 | Signature on a sent invoice | Present | action |
| 6 | BCC | Received | action |
| 7 | Attach PDF | Present | action |
| 8 | Disable | Reminders stop | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | V1 or later? Needs internet and a PDF library | Local-first app | later |

---

## S24.10 — Business identity
> Name, address and logo of the company and each business, used on documents.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Business identity · `/settings/identity` | SPEC §11.8 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create company | `POST /companies {name, accountingBasis}` (server.ts 880) | built | BUILT |
| Create business | `POST /businesses {companyId, name}` (server.ts 886) | built | BUILT |
| List | `GET /companies`, `GET /businesses?companyId=` | built | BUILT |
| Edit name, address, logo | none (no PATCH on companies or businesses; no address or logo field) | not built | SPEC §11.8 |
Current prototype: `submitSetup` creates company and business with names only.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Form | Company name, businesses list, address, logo upload | Form, AttachmentDropzone | SPEC §11.8 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Read-only names from the two list routes | Shown | BUILT |
| 2 | Add business | Works | BUILT |
| 3 | Edit name, address, logo | Needs routes (logo storage is a file) | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Name | Input | required | BUILT (create) |
| Address, GSTIN, logo | Textarea / Input / Dropzone | not stored | SPEC §11.8; OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add business | POST | Toast | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| One company only per install | No company switch | SPEC PRD §3 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Add a second business | Listed, own numbering | action |
| 2 | Rename company | Not possible today | edge |
| 3 | Logo upload | Not available today | edge |
| 4 | Business switcher | Shows both | visual |
| 5 | Document print shows address | After built | action |
| 6 | Empty name | Blocked | error |
| 7 | Duplicate name | Check | edge |
| 8 | Alignment | | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Add edit routes and address, GSTIN, logo fields? | Documents need them | yes |

---

## S24.11 — Other
> Amount grouping, date format, low-stock fallback, optional document-lock mode, accounting basis, link to bank rules.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Settings → Other · `/settings/other` | SPEC §11.9 |

### 2. Backend reality
| Item | Route (file) | Status | Tag |
|---|---|---|---|
| Amount grouping (Indian / international) | none (display only; screen could keep it in the browser) | not built | SPEC §11.9 |
| Date-format choice | none (wire format is fixed YYYY-MM-DD) | not built | SPEC §11.9 |
| Low-stock fallback | none | not built | SPEC §11.9 |
| Document-lock mode (optional) | none (only FY lock exists) | not built | SPEC §11.9 |
| Accounting basis | set only when the company is created (`companyInput.accountingBasis`); no route to change it | partial | BUILT |
| Bank-transaction rules | S21.5 | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Form | Grouping, date format, accounting basis, link to bank rules | Form, RadioGroup | SPEC §11.9 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Grouping and date format kept in browser storage (a per-PC convenience) | MoneyText and DateInput obey | PROPOSAL |
| 2 | Show accounting basis read-only | Matches company | BUILT |
| 3 | Link to bank rules | Opens S21.5 | BUILT |
| 4 | Backend-dependent items | After a settings store | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Grouping | RadioGroup | 12,34,567 or 1,234,567 | SPEC §11.9 |
| Date format | Select | display only | SPEC §11.9 |
| Basis | read-only | Cash or Accrual | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Change grouping | Whole app updates | Immediately | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Defaults | Indian grouping, DD/MM/YY | SPEC PRODUCT §9 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Switch to international | 1,234,567.00 everywhere | visual |
| 2 | Reload | Persists | action |
| 3 | Date format change | All dates | visual |
| 4 | Basis shown | Same as P&L default | action |
| 5 | Another browser | Own setting (per PC) | edge |
| 6 | Reports | Obey grouping | visual |
| 7 | Exports | Unaffected (plain numbers) | edge |
| 8 | Wording | Plain | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Store display settings on the server (per database) or in the browser? | One PC but data is portable | server / browser |
| 2 | Allow changing accounting basis after creation? | Changes every report default | no / with warning |
| 3 | Document-lock mode: what is it? | Spec names it without detail | clarify |

---

## Components used (Group 24)

| Component | Screens | Special variant |
|---|---|---|
| PageHeader, Card grid | S24.1 | |
| DataTable, Dialog, Sheet | S24.3, 24.5, 24.6, 24.7 | |
| Form, Input, Select, Switch, RadioGroup | S24.5–24.11 | |
| DateInput | S24.3, 24.4 | T / M shortcuts |
| StatusChip | S24.3, 24.6 | Open / Locked / Active |
| TodayBadge, BackdateConfirm | S24.4 | |
| LockedPeriodBanner | S24.3 | |
| AttachmentDropzone | S24.10 | logo |
| Tabs | S24.5 | |
| Alert | S24.2, 24.4 | info banners |
| EmptyState, ErrorState, LoadingState | all | |

### New components needed
| Component | Why | Tag |
|---|---|---|
| ComingSoonCard | Shows a not-built setting honestly | PROPOSAL |
| SettingRow (label, help, control, saving state) | Same shape on every settings page | PROPOSAL |
