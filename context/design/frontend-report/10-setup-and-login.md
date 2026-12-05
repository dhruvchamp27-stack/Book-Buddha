# Group 10 — First-run setup and login

Source: app-flow §1.1–1.9, §2.1, §2.4, §2.5. Routes: `server.ts` (auth, companies, businesses, accounts, financial-years, opening-balances), `import-routes.ts`.
Shorthand: "server.ts" = `book-buddha/src/api/server.ts`. Current prototype = `book-buddha/web/src/AuthGate.tsx` (login/setup only) and `App.tsx` function `submitSetup` (creates company/business/customer/item in one card).

## Group intro

| Id | Screen | Purpose | Backend status |
|---|---|---|---|
| S10.1 | Welcome / sign-in method | Verify the owner at first run (Google in the spec) | not built (no Google route) |
| S10.2 | Create company | Top container, one per install | built |
| S10.3 | Create businesses | One or more businesses (Books, Magazines) | built (create only; no list-edit/rename route) |
| S10.4 | Chart of accounts — preview and choose | Pick a ready chart or build your own | partial (accounts CRUD; no template/preview route) |
| S10.5 | Financial year | FY per business | built |
| S10.6 | Numbering patterns | Show/set document numbering | partial (format fixed in code; no settings route) |
| S10.7 | Opening balances | Starting figures: type or import | built (typed + import) |
| S10.8 | Set app password and recovery code | Daily offline login, one-time recovery code | built |
| S10.9 | Setup complete | Confirm and land on Dashboard | n/a (client only) |
| S10.10 | App-password login | Daily sign-in, offline | built |
| S10.11 | Session expiry | Idle sign-out with warning | partial (server expiry built; 1-minute warning is client work) |
| S10.12 | Forgot password | Reset password | built, but by recovery code, not Google (conflict, see S10.12) |

Important sequencing finding (applies to the whole group): every route except `/health`, `/auth/status`, `/auth/setup`, `/auth/login`, `/auth/recover` needs a signed-in session (server.ts `config: { public: true }` only on those). So the password must exist BEFORE a company can be created. The spec order (app-flow Part A) puts the password last. See Open question O10.1.

---

## S10.1 — Welcome / sign-in method
> First screen on a brand-new install: tells the owner this is first run and (per spec) verifies them with Google.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/auth/welcome` (shown only when `GET /auth/status` says no admin yet) | PROPOSAL (URL names are mine) |
| Entry | App opens on a fresh database | SPEC app-flow §1.1 |
| Exit | "Continue" to S10.8 (password) or S10.2 (company), order OPEN | OPEN (O10.1) |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Is this install set up? | `GET /auth/status` (server.ts) | built | BUILT |
| Store Google identity | `POST /auth/setup` accepts optional `email`, `googleSub` (server.ts `authSetupInput`) | built (fields only) | BUILT |
| Google OAuth sign-in itself | none | not built | OPEN |
Current prototype: `AuthGate` shows "First run — Choose a password for this workspace". No Google button, no welcome page (`AuthGate.tsx`, phase `setup`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Centre card | Logo, "Welcome to Book Buddha", one line on offline-first | Card | SPEC app-flow §1.1 |
| Primary | "Continue with Google" | Button | SPEC app-flow §1.1 |
| Secondary | "Exit" | Button | SPEC app-flow §1.1 |
| Fallback (if skipped) | "Set up without Google" link | Button (link) | OPEN (O10.2) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Page shell: centred Card, no sidebar | Page renders on fresh DB only | PROPOSAL |
| 2 | Read `GET /auth/status`; redirect to login if already set up | Second launch skips welcome | BUILT |
| 3 | Google button wired (needs OAuth client decision) | Button returns an email + id | OPEN |
| 4 | Offline state: "Google sign-in needs internet" Alert | Unplug network, message shows | SPEC app-flow §1.1 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Google account | Button | Needs internet. Result stored as `email` and `googleSub` on setup | SPEC app-flow §1.1; BUILT (server.ts `authSetupInput`) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Continue with Google | Opens Google sign-in | "Signing in…" | SPEC app-flow §1.1 |
| Sign-in fails | Stay on page | Alert + Retry | SPEC app-flow §1.1 |
| Exit | Closes app/tab | none | SPEC app-flow §1.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | "Signing in…" | SPEC |
| No internet | "Google sign-in needs internet" | SPEC |
| Failed | Retry Alert | SPEC |
| Already set up | Never shown; goes to login | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open app on a brand-new database | Welcome shows, no menu | visual |
| 2 | Open app on an existing database | Goes straight to login | action |
| 3 | Turn internet off, press Continue with Google | Plain "needs internet" message | error |
| 4 | Cancel Google window | Back on welcome, no half-created data | edge |
| 5 | Press Exit | App/tab closes without saving anything | action |
| 6 | Check centring and text size at laptop width | Card centred, readable | visual |
| 7 | Tab key through the page | Focus order Google, then Exit | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.2 | Is Google sign-in still wanted at first run? HOT notes say live OAuth is deferred, and the backend only stores the identity fields | Decides whether this screen exists in v1 | (a) build it; (b) skip, start at password; (c) keep a button that stores a typed email only |

---

## S10.2 — Create company
> Names the one company this install holds (one company = one database file).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/setup/company` | PROPOSAL |
| Entry | After S10.1 / S10.8 on first run | SPEC app-flow §1.2 |
| Exit | "Create company" goes to S10.3 | SPEC app-flow Part A |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create company | `POST /companies` {name, accountingBasis CASH/ACCRUAL default ACCRUAL} (server.ts) | built | BUILT |
| List companies | `GET /companies` (server.ts) | built | BUILT |
| Address, logo | none (settings route absent) | not built | OPEN |
Current prototype: `submitSetup` in App.tsx: "Company name" + "Accounting basis" fields in a "Create new records" card; no address/logo.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Step indicator "Step 2 of 7" | Progress | PROPOSAL |
| Form | Company name; Accounting basis | Form, Input, RadioGroup | SPEC §1.2; BUILT |
| Footer | Back, Create company | Button | SPEC §1.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form with name (required) | Blank name shows error | SPEC §1.2 |
| 2 | Wire `POST /companies` | Company appears in `GET /companies` | BUILT |
| 3 | Basis choice in plain words ("Count income when invoiced / when money arrives") | Choice saved | BUILT; wording PROPOSAL |
| 4 | Failure message + retry | Force error, form keeps values | SPEC §1.2 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Company name | Input | Required, trimmed, non-blank | SPEC §1.2; BUILT (`name` schema) |
| Accounting basis | RadioGroup | Accrual default; Cash option. Can the owner change later? unknown | BUILT; OPEN (O10.3) |
| Address, logo | Input, AttachmentDropzone | Optional, "can be added later in Settings" | SPEC §1.2 (Settings = groups 20–25) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Create company | POST, then go to S10.3 | Button "Creating…" | SPEC §1.2 |
| Back | Previous step | none | SPEC §1.2 |
| Blank name | Blocked | Field error | SPEC §1.2 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | "Creating…" | SPEC |
| Error | Plain message + Retry, typed values kept | SPEC |
| Company already exists | Skip this step (one per install) | SPEC §1.2 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Press Create with empty name | Blocked, message under the field | error |
| 2 | Enter name with leading spaces | Saved trimmed | edge |
| 3 | Create, then refresh page | Resumes at S10.3, not S10.2 | action |
| 4 | Double-click Create | Only one company exists | edge |
| 5 | Choose Cash basis, finish setup, open a report later | Report follows chosen basis | action |
| 6 | Stop the server, press Create | Plain error, values kept | error |
| 7 | Check field alignment and label wording | Plain English, no accounting jargon | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.3 | Is the Cash/Accrual choice asked at setup or only in Settings? | Backend takes it at creation; spec §1.2 does not list it | ask here / default Accrual and show in Settings |

---

## S10.3 — Create businesses
> Adds the businesses (e.g. Books, Magazines) that every later record is tagged to.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/setup/businesses` | PROPOSAL |
| Entry | After S10.2 | SPEC §1.3 |
| Exit | "Next" to S10.4; "Skip — add later" | SPEC §1.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /businesses` {companyId, name} (server.ts) | built | BUILT |
| List | `GET /businesses?companyId=` (server.ts) | built | BUILT |
| Rename / deactivate | none | not built | OPEN |
Current prototype: `submitSetup` creates one business inside the same card (App.tsx).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Form | Business name + "Add business" | Form, Input, Button | SPEC §1.3 |
| List | Businesses added so far | Table | PROPOSAL |
| Footer | Skip, Next | Button | SPEC §1.3 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Add-business form and running list | Two businesses show | SPEC §1.3 |
| 2 | Wire `POST /businesses` | Rows come from `GET /businesses` | BUILT |
| 3 | Duplicate-name warning | Same name warns | SPEC §1.3 |
| 4 | Empty prompt "Add your first business" | Shows on empty | SPEC §1.3 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Business name | Input | Required; duplicate name warned (warn-and-allow style) | SPEC §1.3 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Add business | Row added to list | Toast "Books added" | SPEC; BUILT |
| Skip | Go to S10.4 with none | Dashboard later shows empty prompt | SPEC §1.3 |
| Next with zero | Allowed only if Skip chosen | message | OPEN (O10.4) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "Add your first business" | SPEC |
| Duplicate | Warning with continue | SPEC |
| Error | Retry Alert | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Add "Books" then "Magazines" | Both listed, order kept | action |
| 2 | Add "books" (different case) | Duplicate warning | edge |
| 3 | Skip with none, reach Dashboard | Dashboard prompts to add one | action |
| 4 | Blank name | Blocked | error |
| 5 | Refresh mid-way | List still there | action |
| 6 | Long name (80 chars) | Wraps or truncates cleanly | visual |
| 7 | Check button order matches other setup steps | Same Back/Next position | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.4 | Can the app run with zero businesses? Every document needs a business (server.ts `businessId` required) | Skip leads to a state where nothing can be saved | force one; allow skip with banner |
| O10.5 | Where are businesses renamed or retired later? No route today | Affects Settings (groups 20–25) | add route in a later slice |

---

## S10.4 — Chart of accounts: preview and choose
> Shows the ready-made list of accounts so the owner can accept it or build their own. One shared chart for all businesses.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/setup/accounts` | PROPOSAL |
| Entry | After S10.3 | SPEC §1.4 |
| Exit | "Use this chart" to S10.5 | SPEC §1.4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List accounts | `GET /accounts?companyId=&includeInactive=` (server.ts) | built | BUILT |
| Add account | `POST /accounts` {companyId, code, name, type, parentCode} | built | BUILT |
| Rename | `PATCH /accounts/:code` | built | BUILT |
| Hide/show | `POST /accounts/:code/active` | built | BUILT |
| Several ready-made charts to pick from | none found | not built | OPEN |
Current prototype: none (accounts are never shown).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Title, "Preview" / "Build my own" Tabs | PageHeader, Tabs | SPEC §1.4 |
| Body | Tree/table: code, name, type | DataTable | SPEC §1.4 |
| Footer | Use this chart; Add account | Button | SPEC §1.4 |
| Add dialog | code, name, type, parent | Dialog, Form | BUILT (`accountInput`) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Read-only list from `GET /accounts` grouped by type | Seeded accounts appear | BUILT |
| 2 | "Add account" dialog | New code appears in list | BUILT |
| 3 | Rename and hide actions | Changes persist | BUILT |
| 4 | "Preview" of alternative charts | needs template source | OPEN (O10.6) |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Code | Input | 2–40 chars, unique | BUILT (`accountInput`) |
| Name | Input | Required | BUILT |
| Type | Select | One of the fixed account types (`ACCOUNT_TYPES`); shown as plain words (Income, Expense, Asset, Liability, Equity) | BUILT; wording PROPOSAL |
| Parent | Combobox | Optional | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Use this chart | Confirms current list, next step | none | SPEC §1.4 |
| Add / rename / hide | Updates list; engine's own accounts cannot be changed | Toast; refusal message from server | BUILT (`accounts.test.ts` guards, unverified wording) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | "Loading preview…" | SPEC |
| Empty (build-own) | Blank list with "Add account" | SPEC |
| Invalid name | Blocked | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open step on fresh company | List of accounts shows, grouped | visual |
| 2 | Add account with duplicate code | Plain refusal | error |
| 3 | Rename an account | New name shows everywhere | action |
| 4 | Hide an account | Disappears from pickers, stays in old reports | edge |
| 5 | Try renaming a system account | Refused with reason | error |
| 6 | Debit/credit wording | Never shown to user | visual |
| 7 | Use this chart, then Back | List unchanged | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.6 | Where do the "ready-made charts" come from? No template list exists in code | Spec says Pick/build | one default chart only / several JSON templates |

---

## S10.5 — Financial year
> Sets the accounting year for each business. Numbering restarts each year.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/setup/financial-year` | PROPOSAL |
| Entry | After S10.4 | SPEC §1.5 |
| Exit | Save, to S10.6 | SPEC §1.5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List | `GET /financial-years?businessId=` | built | BUILT |
| Create | `POST /financial-years` {businessId, startsOn, endsOn} | built | BUILT |
| Lock/unlock | `POST /financial-years/:id/lock` | built (belongs to Admin FY lock, groups 20–25) | BUILT |
Current prototype: card "Year close — Financial years" in App.tsx (`submitFinancialYear`): two date boxes.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Per business block | Business name, start date, end date (prefilled 1 Apr to 31 Mar) | Card, DateInput | SPEC §1.5 |
| Footer | Back, Save | Button | SPEC §1.5 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | One block per business with default dates | Defaults show | SPEC §1.5 |
| 2 | Range validation (end after start) | Bad range blocked | SPEC §1.5 |
| 3 | Wire `POST /financial-years` | Rows in `GET /financial-years` | BUILT |
| 4 | Show the resulting number style, e.g. INV-001/26-27 | Preview text | SPEC S17-9 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Start date | DateInput | Required, DD/MM/YY, T shortcut | SPEC §1.5; PRD §5.11 |
| End date | DateInput | After start | SPEC §1.5 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | Creates a year per business | Toast | BUILT |
| Overlap with existing year | Server refusal shown plainly | Alert | OPEN (exact server rule unverified) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Prefilled default | editable | SPEC |
| Invalid range | blocked | SPEC |
| Locked year (later) | LockedPeriodBanner elsewhere | BUILT |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open step | 1 Apr to 31 Mar prefilled per business | visual |
| 2 | End before start | Blocked | error |
| 3 | Two businesses, different years | Each saved on its own | action |
| 4 | Save, then raise an invoice in April | Number carries 26-27 style | action |
| 5 | Type "T" in date | Fills today | edge |
| 6 | Date shown in DD/MM/YY | Matches rest of app | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.7 | Which year is created: the one containing "today", or the year the books start? | Opening date can be earlier | ask the user |

---

## S10.6 — Numbering patterns
> Shows how documents will be numbered. The app numbers everything; the owner never types a number.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/setup/numbering` | PROPOSAL |
| Entry | After S10.5 | SPEC §1.6 |
| Exit | Save, to S10.7 | SPEC §1.6 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Fixed format `INV-001/25-26`, per business, restarts each FY; prefixes INV, QUO, CN, PR (RV/PV/TRF built) | repository numbering (no route) | built in code, not settable | SPEC S17-9 |
| Read or change patterns | none | not built | OPEN |
Current prototype: none. (S17-4: old screen must not ask for a number.)

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Table | Document type, prefix, example (INV-001/26-27) | Table | SPEC §1.6; S17-9 |
| Footer | "Reset to default", Save | Button | SPEC §1.6 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Read-only example table | Examples match S17-9 format | SPEC S17-9 |
| 2 | Editable prefix/padding | needs backend + ruling | OPEN (O10.8) |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Prefix per type | Input | Collision flagged | SPEC §1.6; OPEN whether editable |
| Padding | Select | e.g. 3 digits | SPEC §1.6 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | Stores pattern | Toast | SPEC; not built |
| Reset to default | Restores INV/QUO/CN/PR | Toast | SPEC §1.6 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Defaults shown | yes | SPEC |
| Collision | Flag | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open | Examples show the year suffix | visual |
| 2 | Create invoice after setup | First number INV-001/yy-yy | action |
| 3 | Create in second business | Its own sequence starts at 001 | edge |
| 4 | Try to type a document number anywhere | Impossible (S17-4) | edge |
| 5 | Reset to default | Back to INV etc. | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.8 | Is the prefix editable in v1, or is S17-9's fixed format final? | Decides whether this screen is read-only | read-only note in Settings / editable prefix |

---

## S10.7 — Opening balances
> Enters what the business had on day one, typed or imported from Excel; differences are parked in Opening Balance Equity.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/setup/opening` (later reachable from Settings) | PROPOSAL |
| Entry | After S10.6; "Skip for now" allowed | SPEC §1.7 |
| Exit | Save/Skip to S10.8 or S10.9 | SPEC §1.7 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Ledger balances (one entry, plug = Opening Balance Equity) | `POST /opening-balances` {businessId, asAt, lines}; `GET`; `POST /opening-balances/:id/reverse` | built | BUILT |
| Customer owes us | `POST/GET /opening-customer-balances`, `/:id/receipts`, `/:id/reverse` | built | BUILT |
| We owe supplier | `POST/GET /opening-supplier-balances`, `/:id/settlements`, `/:id/reverse` | built | BUILT |
| Opening stock | `POST /inventory/movements` type OPENING | built | BUILT |
| Excel import | `GET /imports/kinds`, `POST /imports/inspect`, `/imports/preview`, `/imports/commit` (import-routes.ts); kinds `opening-balances`, `opening-customer-balances`, `opening-supplier-balances` | built | BUILT |
| Last import per company | `GET /imports/last` | built | BUILT |
Current prototype: none for opening balances; stock "Opening stock" option inside "Add stock" card (App.tsx `submitStockMovement`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Opening date ("as at") | DateInput, BackdateConfirm | BUILT (`asAt`, `confirmBackdatedMonth`) |
| Tabs | Account balances · Customers owe · We owe suppliers · Opening stock | Tabs | PROPOSAL |
| Body | Typing grid (account, amount; plain labels, no debit/credit) | DataTable, MoneyInput | SPEC §1.7; PRODUCT §9 |
| Side | "Import .xlsx" opens ImportWizard | ImportWizard | SPEC §1.7; BUILT |
| Footer | Difference line "Parked in Opening Balance Equity: ₹x", Save, Skip | MoneyText, Button | SPEC §1.7 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Opening-date picker and typing grid | Entered rows sum shown | SPEC §1.7 |
| 2 | Live difference line | Out-of-balance amount appears | SPEC §1.7 |
| 3 | Wire `POST /opening-balances` | Entry shows in `GET /opening-balances` | BUILT |
| 4 | Customer and supplier tabs | Balances appear in receivables | BUILT |
| 5 | ImportWizard upload → preview → confirm | Bad rows listed, skipped | BUILT; SPEC §1.7 |
| 6 | Reverse an opening set (history item rules, F) | Reversal visible | BUILT; F2 rules open |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Opening date | DateInput | Required; earlier-month confirm | BUILT |
| Account | Combobox | From chart | BUILT |
| Amount (Dr/Cr side) | MoneyInput | Side chosen by account type, not shown as debit/credit | PROPOSAL (server takes debit/credit paise) |
| Customer, amount | PartyPicker, MoneyInput | Positive; optional income portion | BUILT (`incomePaise`) |
| Supplier, amount | PartyPicker, MoneyInput | Positive | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | Posts one dated entry | Toast + difference note | BUILT |
| Import | Preview then commit | Result: created / skipped / failed | BUILT |
| Skip | Continue at zero | none | SPEC §1.7 |
| Receipt dated on or before opening date | Refused | message "already included" | SPEC S17-12(4) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No opening balances yet" | SPEC |
| Importing | "Importing…" | SPEC |
| Out of balance | Difference parked, shown | SPEC |
| Locked year | LockedPeriodBanner | BUILT |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Enter Cash 10,000 only | Difference 10,000 parked in equity | action |
| 2 | Balanced set | Difference zero | action |
| 3 | Import file with a bad row | Row skipped and listed with reason | error |
| 4 | Import same file twice | Second run creates nothing new (verify rule) | edge |
| 5 | Date in an earlier month | Back-date confirm asks first | edge |
| 6 | Customer opening 5,000 then check receivables | Shows 5,000 owed | action |
| 7 | Reverse the set | Reversal entry, original stays | action |
| 8 | Look for words debit/credit | None visible | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.9 | One screen for all four kinds, or only account balances here and parties via Customers/Suppliers screens? | Size of this step | tabs here / link out |
| O10.10 | F2 defaults (frozen flag, warning counts before saving opening dated after posted documents) not ruled | Warning text on this screen | see BUILD_PLAN_S18 §1 |

---

## S10.8 — Set app password and recovery code
> Chooses the daily password and shows the one-time recovery code to write down.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/auth/setup` | SPEC (task brief); PROPOSAL for step position |
| Entry | First run | SPEC §1.8 |
| Exit | Recovery code page, then S10.9 (or S10.2 if password goes first) | BUILT (AuthGate phases setup → code) |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create admin | `POST /auth/setup` {password, email?, googleSub?} returns {id, recoveryCode} (shown once) | built | BUILT |
| Change password later | `POST /auth/change-password` | built | BUILT |
| New recovery code later | `POST /auth/recovery-code` (needs session + current password) | built | BUILT |
Current prototype: `AuthGate.tsx` phase `setup` ("Choose a password for this workspace", Confirm, "Create and sign in") then phase `code` ("Your recovery code", "I have written it down"). Policy text: "At least 8 characters, including a letter and a number."

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Card 1 | Password, Confirm, policy hint, "Set password" | Form, Input | PROTO AuthGate; SPEC §1.8 |
| Card 2 | Recovery code in large monospace, warning, "I have written it down" | Card, Alert, Button | PROTO AuthGate |
| Extra | Print / copy recovery code | Button | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Password form with live strength hint | Weak password shows plain message | SPEC §1.8 |
| 2 | Wire `POST /auth/setup` then auto sign-in via `POST /auth/login` | Session token stored | BUILT |
| 3 | Recovery-code card; cannot continue until ticked "I wrote it down" | Code visible once | BUILT; PROTO |
| 4 | Failure after setup (sign-in fails) keeps code visible | Prototype already does this | PROTO |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Password | Input (password) | 8 or more, letters and numbers (server is the enforcer; its message is shown) | SPEC §1.8; PROTO |
| Confirm | Input | Must match | SPEC §1.8 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Set password | Creates admin, signs in, shows code | "Working…" | BUILT |
| I have written it down | Moves on; code never shown again | none | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Weak/mismatch | Plain message | SPEC |
| Already set up (409/refusal) | Go to login | BUILT (assumed; unverified) |
| Loading | "Working…" | PROTO |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Password "abc" | Refused with the hint wording | error |
| 2 | Mismatching confirm | Blocked | error |
| 3 | Valid password | Recovery code shown | action |
| 4 | Refresh while code showing | Code is not recoverable; check what happens (risk) | edge |
| 5 | Continue, then re-open Settings | No way to view old code | edge |
| 6 | Code font readable, easy to copy by hand | O vs 0, I vs 1 distinguishable | visual |
| 7 | Press setup twice quickly | One admin only | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.1 | Password step first (needed by the API) or last (spec order)? | Every other route needs a session | first (PROPOSAL); spec order needs a pre-login window in the API |
| O10.11 | Does the owner confirm the code by retyping part of it? | Stops "clicked through" | tick box only / retype 4 chars |

---

## S10.9 — Setup complete
> Confirms setup is done and sends the owner to the Dashboard.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/setup/done` | PROPOSAL |
| Entry | After the last setup step | SPEC §1.9 |
| Exit | "Go to Dashboard" (S11.5) | SPEC §1.9 |

### 2. Backend reality
| Need | Route | Status | Tag |
|---|---|---|---|
| none (summary reads existing lists) | `GET /companies`, `/businesses`, `/financial-years` | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Card | Tick, summary: company, businesses, year, chart, opening balances yes/no | Card, StatusChip | PROPOSAL |
| Primary | Go to Dashboard | Button | SPEC §1.9 |
| Hints | "Add first customer / item / invoice" | Button (links) | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Summary card from existing GETs | Names match what was typed | BUILT |
| 2 | Go to Dashboard | Lands on S11.5 | SPEC §1.9 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| none | | read-only | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Go to Dashboard | Navigates | none | SPEC |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Skipped steps | "Skipped: opening balances" with link back | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Finish setup | Summary correct | visual |
| 2 | Skip opening balances | Listed as skipped | edge |
| 3 | Go to Dashboard | Lands there, menu visible | action |
| 4 | Press Back in browser | Does not re-run setup | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.12 | Is this page worth having, or go straight to Dashboard? | Fewer clicks | keep / drop |

---

## S10.10 — App-password login
> Daily sign-in; works offline; locks after repeated wrong tries.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/auth/login` | SPEC (task brief) |
| Entry | App start, or after session expiry | SPEC §2.1 |
| Exit | Dashboard | SPEC §2.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Sign in | `POST /auth/login` {password} returns {token, expiresAt} | built | BUILT |
| Sign out | `POST /auth/logout` | built | BUILT |
| Lockout 5 tries / 15 min | `auth/session.ts` MAX_FAILED_ATTEMPTS=5, LOCKOUT_MS=15 min | built | BUILT |
| Attempts remaining count | unverified whether the error carries it | unverified | OPEN |
Current prototype: `AuthGate.tsx` phase `login` ("Enter your password", "Sign in", lock message "Locked until {time}").

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Card | Logo, password, Sign in, "Forgot password" link | Card, Input, Button | SPEC §2.1; PROTO |
| Alert | Wrong password / locked until time | Alert | PROTO |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form with Enter-key submit | Enter signs in | PROTO |
| 2 | Token stored in session store | Refresh keeps login within expiry | BUILT (`web/src/session.ts`) |
| 3 | Lock countdown | Time shown | PROTO |
| 4 | Attempts remaining text | only if server returns it | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Password | Input | Required; show/hide eye | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Sign in | POST login | "Working…" then Dashboard | BUILT |
| Wrong password | Stays | Plain message | SPEC |
| 5th wrong | Locked 15 min | "Locked until hh:mm" | BUILT; PROTO |
| Forgot password | Goes to S10.12 | none | SPEC §2.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Checking | "Checking this workspace…" + Try again | PROTO |
| Locked | Locked message, button disabled | PROTO |
| Server down | ErrorState with Try again | PROTO |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Correct password | Dashboard | action |
| 2 | Wrong password once | Plain message, field kept empty | error |
| 3 | Five wrong tries | Lock message with time | edge |
| 4 | Right password while locked | Still refused until time | edge |
| 5 | Close tab, reopen within 1 hour | Still signed in | action |
| 6 | Reopen after an hour idle | Login shown | edge |
| 7 | Browser autofill works | Fills password | visual |
| 8 | Offline (no internet) | Login still works | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.13 | Show "attempts remaining"? Spec says so | Needs server field | add to API / show only the lock |

---

## S10.11 — Session expiry
> After 1 hour idle the user is signed out, with a 1-minute warning; unsaved work is protected.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | none; a Dialog over any screen | SPEC §2.4 |
| Entry | 59 minutes idle | SPEC §2.4 |
| Exit | "Stay signed in" or sign-out to S10.10 | SPEC §2.4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Check session / expiry time | `GET /auth/session` | built | BUILT |
| Idle limit | `IDLE_TIMEOUT_MS` 3,600,000 (auth/session.ts) | built | BUILT |
| "Stay signed in" | any authenticated call renews (assumed; unverified) | unverified | OPEN |
Current prototype: none (AuthGate only checks at start).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dialog | "You will be signed out in 60 s", countdown, Stay signed in, Sign out now | AlertDialog | SPEC §2.4 |
| After expiry | Login with note "Your drafts are saved" | Alert | SPEC §2.4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Idle timer (mouse, key) in AppShell | Warning appears at 59 min (test with short value) | SPEC §2.4 |
| 2 | Stay signed in calls `GET /auth/session` | Timer resets | BUILT (to verify) |
| 3 | On 401, keep form state in memory and re-prompt login, then return | Typed work survives | SPEC §2.4 |

### 5. Fields
none.

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Stay signed in | Extends | Dialog closes | SPEC |
| Ignore | Signed out | Login with message | SPEC |
| 401 mid-save | Save not lost | "Sign in to finish saving" | SPEC §2.4; PROPOSAL (wording) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Warning | countdown | SPEC |
| Expired | login | SPEC |
| Offline | nothing differs | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Idle until warning (use test shortening) | Dialog shows | visual |
| 2 | Press Stay signed in | Dialog goes, timer resets | action |
| 3 | Ignore | Login appears | action |
| 4 | Half-typed invoice, let it expire, sign back in | Draft or typed content preserved | edge |
| 5 | Two tabs open | Both react consistently | edge |
| 6 | Screen reader announces the dialog | Yes | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.14 | What counts as "activity": any click or only saves? | Server idle is by request | any request / user input |

---

## S10.12 — Forgot password
> Resets the password when forgotten.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/auth/recover` | PROPOSAL |
| Entry | Link on S10.10 | SPEC §2.5 |
| Exit | Login | SPEC Part C |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Reset | `POST /auth/recover` {recoveryCode, newPassword}; returns a new code (shown once) | built | BUILT |
| Google verification | none; old Google/email match removed (S6-3) | contradicts app-flow §2.5 | SPEC S6-3 |
Current prototype: none (AuthGate has no recover phase).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Card | Recovery code, new password, confirm | Form | BUILT |
| After | New recovery code shown once | Card | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form | Wrong code gives plain refusal | BUILT |
| 2 | New-code screen as in S10.8 | Code shown once | BUILT |
| 3 | "No code?" help text | Explains data cannot be opened | PROPOSAL (mirrors AuthGate warning) |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Recovery code | Input | Required | BUILT |
| New password | Input | 8+, letters and numbers | SPEC §2.5 |
| Confirm | Input | Match | SPEC |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Set new password | Resets, ends all sessions, new code | Success then login | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Wrong code | Refused | BUILT |
| Used code | Refused (code burned on use) | BUILT |
| Offline | Works (no internet needed) | BUILT |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Correct code, good password | Reset, new code shown | action |
| 2 | Same old code again | Refused | error |
| 3 | Wrong code | Plain message, no hint about password | error |
| 4 | Weak new password | Policy hint | error |
| 5 | Sign in with new password | Works | action |
| 6 | Old password | No longer works | edge |
| 7 | Other open tab | Signed out | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O10.15 | App-flow §2.5 says Google reset; S6-3 ruled recovery code only. Update the spec wording? | Screen differs from spec | follow S6-3 (recommended by the ruling); keep both |

---

## Components used
| Component | Screens | Variant |
|---|---|---|
| Card | S10.1–S10.12 | Centred narrow card |
| Form, Input | all | Password variant with show/hide |
| Button | all | Primary / secondary / link |
| Alert | S10.1, S10.8, S10.10, S10.12 | error and warning |
| Progress | S10.2–S10.7 | Step indicator |
| RadioGroup | S10.2 | Accounting basis |
| Tabs, DataTable, Dialog | S10.4, S10.7 | |
| DateInput, BackdateConfirm | S10.5, S10.7 | |
| MoneyInput, MoneyText, PartyPicker | S10.7 | |
| ImportWizard | S10.7 | opening kinds |
| AlertDialog | S10.11 | Countdown |
| LockedPeriodBanner, ErrorState, LoadingState | S10.7, S10.10 | |

## New components needed
| Component | Why | Tag |
|---|---|---|
| SetupStepper (progress + step list) | Seven-step first run | PROPOSAL |
| RecoveryCodeCard (large monospace, copy/print, tick to continue) | Shown once, easy to misread | PROPOSAL (AuthGate has a plain version) |
| IdleTimerProvider | Drives S10.11 | PROPOSAL |
