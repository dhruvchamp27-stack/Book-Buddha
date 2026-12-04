# Group 25 — Admin & safety (frontend report, groups 20–25)

Tags: SPEC · BUILT · PROTO · PROPOSAL · OPEN. Spec: app-flow §12.1–12.7; architecture.md R10 (import/export), R11 (backup), F (pre-opening history), G; rulings S14-3, S17-5, S17-12, S18-2, Q16, Q17. "Current prototype" = `web/src/App.tsx`: **only the "Traceability → Audit history" card** (`/audit-events?entityId=` for the selected invoice) and the "Journal entries" list. No error log, FY lock button, import, export, backup or archive screen exists (the lock route is not called anywhere in the prototype). The old prototype also has the "stock vs ledger tie-out" card with a journal back-fill (`runBackfill`, `/inventory/journal-backfill`), an admin repair tool that belongs to groups 10–15's stock group.

## Group intro — screens

| ID | Screen | One-line purpose | Backend status |
|---|---|---|---|
| S25.1 | Audit log | Read-only record of every data-changing action | partial: list only (3 fields), chain check not exposed |
| S25.2 | Error log | Technical developer log, separate from business actions | **not built** |
| S25.3 | FY lock | Lock a finished year; unlock | built (route); admin override not built |
| S25.4 | Import (two-phase) | Upload → match columns → preview → commit, for 12 kinds | built (CSV/JSON) |
| S25.5 | Opening import + confirm | Opening balances in bulk; back-dating confirm | built; F2 open |
| S25.6 | Export | CSV / JSON of lists and reports | built (19 datasets); xlsx/PDF pending Q16 |
| S25.7 | Backups (create, list, verify) | "Back up now"; see and check backups | built; automatic backups not wired |
| S25.8 | Restore | Put a backup back | **no route by design** (app shell) |
| S25.9 | Integrity check | Is the database healthy and the audit chain unbroken | partial: DB check inside backup verify; audit chain not exposed |
| S25.10 | Pre-opening history items (F) | Documents dated before the opening date, kept but posting nothing | built (flag + marker); no own screen |
| S25.11 | Archive masters (R14) | Active / Inactive for customers, suppliers, items, fairs, accounts | **partly built**: flag exists; enforcement not built |

## Shared rules

| Rule | What the screen does | Tag |
|---|---|---|
| A-1 | Admin-only area: V1 has a single admin login, so no permission screen; "no permission" state is not needed in V1 | SPEC PRD §2; app-flow §12 |
| A-2 | Everything destructive asks first (AlertDialog) and says plainly what it will do and whether it can be undone | SPEC CLAUDE.md; PRODUCT §4 |
| A-3 | Nothing here deletes accounting data; the audit log has no edit or delete | SPEC app-flow §12.1 |
| A-4 | Files travel as base64 in JSON (20 MB for imports and statements, 15 MiB for attachments) | BUILT (import-routes.ts, attachment-routes.ts; Q20) |
| G1/G2 | Behind login; 400 plain message; 500 → ErrorState | BUILT (server.ts) |

---

## S25.1 — Audit log
> A read-only list of who did what and when, tamper-evident; the proof nothing was changed quietly.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Audit log · `/admin/audit` | SPEC §12.1 (path PROPOSAL) |
| Entry | Also the "History" panel on any document (AuditTrailPanel) | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| List events | `GET /audit-events?entityId=` (server.ts 1648) → `{action, entityId, occurredAt}` only; ordered by id; **no actor, no before/after, no reason, no date or action filter, no paging** | partial | BUILT |
| Hash chain | Each event carries `prev_hash` and `hash`; `verifyAuditChain(db)` walks it (audit-log.ts 153) | built in code, **no route** | BUILT (code) |
| Who | `actor_id` is stored; the route does not return it | not exposed | OPEN |
| Events seen | `attachment.uploaded`, `attachment.deleted`, `backup.restored`, `import.committed`, `<doc>.recorded_as_history`, cash-flow section change, settings changes | built | BUILT |
| Export | none | not built | SPEC §12.1 (secondary: export) |
Current prototype: **"Traceability → Audit history"** card for the selected invoice only.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Audit log", search, date range, action filter, Export | PageHeader, FilterBar, ExportMenu | SPEC §12.1 |
| Table | When, Action (plain words), Record (number + link), Who, Details | DataTable | SPEC §12.1; Who/Details OPEN |
| Banner | "Chain check: OK / BROKEN at event N" | Alert | PROPOSAL (needs route) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Table of all events (screen-side filter by text, date) | Events show newest first | BUILT |
| 2 | Plain-words mapping of action codes ("invoice.finalized" → "Invoice posted") | No raw codes | PROPOSAL |
| 3 | Record link from entity id | Opens record | PROPOSAL |
| 4 | Route for actor, details and filters; chain-check route | Who and chain banner appear | OPEN |
| 5 | Export | CSV | SPEC §12.1 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| When | Text | date + time (IST) | BUILT |
| Action | Text | friendly label | PROPOSAL |
| Record | Link | by entity id | BUILT |
| Who | Text | single admin in V1 | OPEN |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Search / filter | Narrows the list | Instant | SPEC §12.1 |
| Click record | Opens the record | Navigates | PROPOSAL |
| Edit or delete an entry | Not possible, no buttons | – | SPEC §12.1 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No entries" | SPEC §12.1 |
| Large | Paginate or load more (route has no paging) | OPEN |
| Chain broken | Red banner with the first broken event | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Post an invoice | Event appears | action |
| 2 | Cancel it | New event; old stays | action |
| 3 | Import a file | `import.committed` event | action |
| 4 | Upload and delete an attachment | Two events | action |
| 5 | Search "invoice" | Filters | action |
| 6 | Look for Edit / Delete | None | visual |
| 7 | 10,000 events | Still opens fast | edge |
| 8 | Chain banner after tampering (test DB only, by Dhruv's developer) | Shows broken | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Return actor, reason and before/after values to the screen? | Spec says who / what / when | add fields |
| 2 | Expose the chain check as a route and show it here? | "Tamper-evident" must be visible | yes |
| 3 | Paging and filters server-side? | Size | add |

---

## S25.2 — Error log
> A separate developer log for technical crashes (PDF, mail, security), not business actions. **Not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Error log · `/admin/errors` | SPEC §12.2 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Any error-log store or route | none (`grep` for error log in src finds nothing); unexpected errors are only logged to the server console (`request.log.error` in `setErrorHandler`) and the client gets "Internal server error." | not built | SPEC §12.2 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Table | Time, Area, Message, Copy details | DataTable | SPEC §12.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | BACKEND: store, route, retention | – | OPEN |
| 1 | List + "Copy for support" | Works | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Message | Text | no secrets or personal data in the log | SPEC CLAUDE.md rule 1 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Copy | Copies text | Toast | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No errors recorded" | PROPOSAL |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Force a server error | Entry appears | action |
| 2 | 400 refusals | Not logged here | edge |
| 3 | Secrets | Not in message | edge |
| 4 | Clear? | Not allowed | edge |
| 5 | Order | Newest first | visual |
| 6 | Copy | Works | action |
| 7 | Size cap | Old entries dropped | edge |
| 8 | Separate from audit log | Yes | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Build in V1? Needed mostly by the developer | Scope | log file only / screen |

---

## S25.3 — FY lock
> Lock a finished financial year so nothing can be posted into it; unlock if ever needed.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Year lock; same list as Settings → Financial years (S24.3) · `/admin/year-lock` | SPEC §12.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Lock / unlock | `POST /financial-years/:id/lock {locked, reason?}` (server.ts 940) | built | BUILT |
| Effect | Posting into a locked year is refused absolutely, checked before back-dating (G) | built | BUILT |
| "Only Admin can correct into a locked period" (§12.3) | no override route; refusal is for everyone | not built | OPEN |
Current prototype: none (route never called).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Table | Business, Year, Status, Lock / Unlock | DataTable | BUILT |
| Dialog | Reason, plain explanation | ConfirmDialog | BUILT |
| Everywhere else | LockedPeriodBanner when a user tries to post | LockedPeriodBanner | SPEC Part D |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List per business | Years show | BUILT |
| 2 | Lock dialog with reason | Status Locked | BUILT |
| 3 | LockedPeriodBanner on every posting screen | Refusal text plain | SPEC Part D |
| 4 | Unlock | After Dhruv decides | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Reason | Textarea | optional in route; make required in UI | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Lock | POST locked:true | Chip Locked | BUILT |
| Try to post into it | Refused | Banner + message | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Locked | Lock icon | BUILT |
| Non-admin edit refused (§12.3) | Not applicable in V1 (one admin) | SPEC PRD §2 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Lock FY 25-26 | Locked | action |
| 2 | Post invoice dated inside | Refused | error |
| 3 | Cancel an old invoice inside | Refused (reversal would post inside) | error |
| 4 | Payment dated after the lock | Allowed (different year) | edge |
| 5 | Unlock | Posting works | action |
| 6 | Audit log | Lock and unlock events | action |
| 7 | Import rows inside | Failed with reason | edge |
| 8 | Bank statement line inside | Cannot post | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Should unlocking exist, and with what warning? | A lock you can undo is weaker | allow / refuse |
| 2 | Admin correction into a locked year | Spec §12.3 vs backend | build / drop |

---

## S25.4 — Import (two-phase)
> Bring data in from a file: pick the kind, upload, match columns, preview (nothing saved), then import; failed rows are listed, never abort the rest.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Import · `/admin/import` (also Import buttons on lists) | SPEC §12.4 |
| Rulings | S14-3 (existing numbers skipped; on/before opening date refused); S17-4 imports keep their own numbers; Q16 .xlsx pending | SPEC S14-3, S17-4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Kinds and fields | `GET /imports/kinds` (import-routes.ts 77): customers, suppliers, items, opening-balances, opening-customer-balances, opening-supplier-balances, invoices, purchase-bills, expenses, credit-notes, payments, supplier-payments | built | BUILT |
| Inspect | `POST /imports/inspect {kind, fileName, contentBase64}` → format, encoding, delimiter, headers, row count, first 10 rows, suggested map | built | BUILT |
| Preview | `POST /imports/preview {kind, fileName, contentBase64, columnMap, companyId, businessId?, dateFormat}` — real posting path, always rolled back; returns counts, outcomes, `backdated` | built | BUILT |
| Commit | `POST /imports/commit` same body; one outer transaction, each record or document in a savepoint; audit event `import.committed` | built | BUILT |
| Last import | `GET /imports/last?companyId=` (company required) → per kind: when, file, created, skipped, failed | built | BUILT |
| Rules | duplicate masters skipped or updated (items by name), multi-row documents grouped by number, existing number skipped, repeated payments by count, dated on/before opening → failed "would count twice", locked year → failed | built | BUILT (architecture R10) |
| xlsx | not accepted | pending Q16 | SPEC Q16 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Kind picker | Cards per kind with "Last imported: date, file, N created" from `/imports/last` | Card grid | BUILT |
| Wizard | 1 Upload (file, date format, business) · 2 Match columns · 3 Preview · 4 Result | ImportWizard | SPEC §12.4 |
| Preview | Totals to reconcile, created / updated / skipped / failed, row-by-row reasons, "N rows dated in a month already reported" | Table, Alert | SPEC §12.4; BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Kind picker with last-import line | Matches `/imports/last` | BUILT |
| 2 | Upload + inspect; show detected delimiter and encoding | Suggested map filled | BUILT |
| 3 | Column map with required fields marked | Next blocked if missing | BUILT |
| 4 | Preview screen | Counts and failures listed | BUILT |
| 5 | Commit with confirm ("This will create N records") | Result screen; audit event | BUILT |
| 6 | Download failed rows | CSV | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Kind | Card | one of 12 | BUILT |
| Date format | Select | YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY; never guessed | BUILT |
| Business | Select | needed for business-level kinds | BUILT |
| Column map | Select per field | by header name | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Preview | POST preview | Result table | BUILT |
| Commit | POST commit | "Importing…" then result | SPEC §12.4 |
| Re-import same file | Skipped rows, nothing doubled | "0 new" | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Importing | Progress | SPEC §12.4 |
| Failed rows | Listed with reason | SPEC §12.4 |
| File over 20 MB | 413-style refusal: message | BUILT |
| Bad base64 / unreadable file | 400 message | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Customers CSV | Created with app customer numbers | action |
| 2 | Same file again | All skipped | edge |
| 3 | Items with opening stock | Stock appears | action |
| 4 | Invoice file with 3 rows for one number | One invoice, 3 lines | action |
| 5 | Row dated before the opening date | Failed "would count twice" | edge |
| 6 | Row in a locked year | Failed | edge |
| 7 | Preview then close without committing | Nothing saved | action |
| 8 | Totals vs file | Reconcile | action |
| 9 | Windows-1252 and semicolon file | Detected | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Offer .xlsx after Q16 | Users use Excel | yes |
| 2 | Past-document kinds are CSV rows; what about credit notes against imported invoices? | History rules (S17-12) | document |

---

## S25.5 — Opening import + confirm
> Opening balances in bulk (general, customer, supplier), where the preview is also the back-dating confirmation.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | S25.4 with kind opening-balances / opening-customer-balances / opening-supplier-balances; also from first-run set-up (groups 10–15) | SPEC app-flow Part A |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Import kinds | the three `opening-*` kinds (import-masters.ts 318, 350, 389) | built | BUILT |
| Back-dating confirm | Preview flags rows dated in an earlier month; commit is the confirmation; the opening-import door was fixed in S18 to apply it (+1 test) | built | BUILT (architecture "Clock and back-dating"; Progress S18) |
| Typed (non-file) opening | `POST /opening-balances` (+ customer, supplier variants) — groups 10–15's / S20.14 | built | BUILT |
| F2 | warn with a count when an opening set is dated on or after posted documents; same when reversing the last opening set | not built, not ruled | OPEN (BUILD_PLAN_S18 F2) |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Wizard | as S25.4, preview adds "As at" date and totals by side | ImportWizard | BUILT |
| Warning | "N documents already posted are dated on or after this date" | Alert | OPEN (F2) |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Use S25.4 with opening kinds | Opening posts | BUILT |
| 2 | Preview shows the back-dating note and requires an explicit "I confirm" tick | Commit disabled until ticked | SPEC G |
| 3 | F2 warning | After ruling | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| As at | column | date; earlier month flagged | BUILT |
| Party, amount | columns | by name | BUILT |
| Confirm tick | Checkbox | enabled when preview flags back-dated rows | SPEC G |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Commit | Posts the opening entries | Result with totals | BUILT |
| Reverse later | via S20.14 and customer equivalent | Marked reversed | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Opening already exists | Warn: a second set adds to the first | OPEN |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Opening balances CSV | Posted at as-at date | action |
| 2 | Trial balance | Opening Balance Equity balances | action |
| 3 | Same file twice | Check duplicate behaviour | edge |
| 4 | Row last month | Flagged | edge |
| 5 | Opening customer balance | Receivables up | action |
| 6 | Opening supplier balance | Payables up | action |
| 7 | Then post a document dated before | Becomes history (F) | edge |
| 8 | Reverse | Entries reverse | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | F2 defaults | Double counting | warn and confirm |
| 2 | Importing opening twice | Not verified | check |

---

## S25.6 — Export
> Download any list or report as a file for Excel or the CA; the same menu appears on every list and report.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Export (picker page) and ExportMenu elsewhere · `/admin/export` | SPEC §12.5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Export | `GET /exports/:dataset?format=csv|json&companyId=&businessId=` + report filters (export-routes.ts 33) | built | BUILT |
| 19 datasets | customers, suppliers, items, invoices, credit-notes, payments, purchase-bills, supplier-payments, stock-movements, journal-entries, trial-balance, profit-and-loss, balance-sheet, customer-statement, customer-balance-detail, collections, stock-ageing, inventory-valuation-detail, item-profitability | built | BUILT |
| Re-importable | document datasets give one row per line with the importer's headers, so an export re-imports | built | SPEC architecture R10 |
| xlsx, PDF | not built | Q16 | SPEC Q16 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Picker | Dataset list with plain names, business filter, date filters where the dataset takes them, Format | Select, FilterBar | BUILT |
| Button | Download | Button | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Picker of 19 | File downloads | BUILT |
| 2 | Show only the filters a dataset takes | No 400 | BUILT |
| 3 | xlsx / PDF items | After install | SPEC Q16 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Dataset | Select | 19 | BUILT |
| Format | RadioGroup | CSV / JSON | BUILT |
| Filters | various | per dataset | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Download | GET with attachment header | File saved | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Error | Message | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Export customers | CSV opens in Excel | action |
| 2 | Export invoices then import into a new test company | Same invoices | edge |
| 3 | Filter not accepted by dataset | Hidden in UI | visual |
| 4 | Date in file name | Uses app "today" | visual |
| 5 | Dangerous text "=cmd" | Quoted | edge |
| 6 | Empty dataset | Header only | edge |
| 7 | JSON | Same columns | action |
| 8 | Large | Completes | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Full-company "export everything" bundle? | Backup covers it | backup only |

---

## S25.7 — Backups (create, list, verify)
> "Back up now": choose what is included, see existing backups, check a backup is good.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Backup · `/admin/backup` | SPEC §12.6 |
| Spec | "Backup: choose scope (everything — database/attachments/logo/audit log; or database only); the screen states plainly what is in and out" | SPEC §12.6 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /backups {scope: DATABASE_ONLY|EVERYTHING, label?}` → 201 manifest (backup-routes.ts 43); a copy that fails its own check answers 500 with the manifest | built | BUILT |
| List | `GET /backups` → `{backups}` (kind MANUAL / AUTOMATIC / PRE_RESTORE, time, scope, label) | built | BUILT |
| Verify | `POST /backups/:id/verify` → checks; 404 if missing | built | BUILT |
| Where backups go | a folder the caller chose explicitly (`backupsRoot`) | built | BUILT |
| Automatic daily backup | `runAutomaticBackup` exists (daily interval constant); not called from the API or app code I saw | not wired | OPEN |
| Logo | no logo exists yet (S24.10) | n/a | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Panel | Scope RadioGroup with a plain "In / not in" list, label, "Back up now" | RadioGroup, Card, Button | SPEC §12.6 |
| List | When, scope, kind, label, size?, Verified?, Verify button | DataTable | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | List backups | Table shows | BUILT |
| 2 | Back up now with progress | New row appears | SPEC §12.6 |
| 3 | Verify button with result list (each check ok / failed) | Pass or reasons | BUILT |
| 4 | "Last backup: N days ago" warning on dashboard when old | Shows | PROPOSAL |
| 5 | Automatic backups setting | After wiring | OPEN |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Scope | RadioGroup | Everything (database + attachments + audit log) / Database only | SPEC §12.6; BUILT |
| Label | Input | 1–200 characters, optional | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Back up now | POST | Progress then toast "Backup saved" | SPEC §12.6 |
| Verify | POST verify | Result Dialog | BUILT |
| Backup fails its own check | Error with manifest | Alert "Backup made but failed its check" | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No backups | "No backups yet — make one now" | PROPOSAL |
| Progress | Spinner | SPEC §12.6 |
| Error | Plain message | BUILT |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Back up Database only | Row appears | action |
| 2 | Back up Everything with an attachment | Bigger, includes files | action |
| 3 | Verify | All checks pass | action |
| 4 | Verify a damaged copy (developer test) | Fails with reasons | edge |
| 5 | Label with 300 characters | Refused | error |
| 6 | Two backups in a row | Two rows | edge |
| 7 | Plain "in / out" wording | Clear | visual |
| 8 | Audit log | Backup event? check | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Where is the backups folder chosen and shown? | Must be a place the user knows (USB, cloud folder) | choose in Settings |
| 2 | Automatic daily backups on or off by default? | Not wired | on |
| 3 | Is there a "last backup" nag? | Safety | yes |

---

## S25.8 — Restore
> Put a backup back: warn, offer a pre-restore backup first, then replace the database. **No HTTP route, by design.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Backup → Restore on a row · `/admin/backup` | SPEC §12.6 |
| Why no route | "Restoring replaces the open database, which belongs to the app shell" (backup-routes.ts comment, backup.ts header) | SPEC (code comment); HOT "There is NO restore route — by design" |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Restore function | `restoreBackup` in backup.ts 480: writes a database at a path that is NOT in use; takes a PRE_RESTORE backup; sanitises settings; verifies the result; writes audit `backup.restored` into the restored database | built in code | BUILT |
| HTTP | none | not built; needs the shell (packaging undecided, Q25) | SPEC Q25 |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dialog | Plain warning: "This replaces everything now in the app with the backup from <date>. A safety copy of today's data is made first." | AlertDialog | SPEC §12.6 |
| Steps | Choose backup → safety copy → restore → app restarts → result | Progress | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 0 | Shell mechanism to swap the database and restart (packaging decision) | Works | OPEN |
| 1 | Restore dialog | Safety copy appears in list | SPEC §12.6 |
| 2 | Result: verified, audit event, "Restored" | Shown | BUILT (code) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Backup | Select | from list | BUILT |
| Preserve users and counters | Checkbox | spec: "can preserve users + counters" | SPEC §12.6; OPEN how |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Restore | Pre-restore backup, replace, restart | Progress, then new data | SPEC §12.6 |
| Failure | Pre-restore backup stays intact | Alert | SPEC §12.6 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Not available | Button hidden until the shell supports it | PROPOSAL |

### 8. Testing checklist (once built)
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Backup, add an invoice, restore | Invoice gone | action |
| 2 | Pre-restore backup | Exists | action |
| 3 | Restore a damaged backup | Refused before replacing | error |
| 4 | Audit log | `backup.restored` | action |
| 5 | Attachments restored | Files open | action |
| 6 | Counters | Numbers continue correctly | edge |
| 7 | Cancel at the warning | Nothing changes | action |
| 8 | Session after restore | Login again | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Who performs restore: in-app button or a separate tool? | Shell undecided | decide with packaging |
| 2 | Preserve users and counters: meaning | Spec brief | clarify |

---

## S25.9 — Integrity check
> One button: "Is my data healthy?" — database checks, backup checks and the audit chain.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav / URL | Admin → Integrity · `/admin/integrity` | PROPOSAL |
| Spec | R11 `verifyDatabaseFile` and "tamper-evident" audit chain; no named screen in app-flow | SPEC architecture R11; app-flow §12.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Database file checks | `verifyDatabaseFile(dbPath)` runs inside `POST /backups/:id/verify` only | partial | BUILT |
| Audit chain check | `verifyAuditChain(db)` (audit-log.ts 153): first break with position and reason | built in code, no route | OPEN |
| Books checks (trial balance equal, subledgers tie) | tests prove it; no live route | not built | PROPOSAL |
Current prototype: the stock-vs-ledger tie-out card (`runBackfill` area) is the only integrity-style screen.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Card list | Database file · Audit chain · Books tie (trial balance, payables, receivables, stock) with green / red | Card, Badge | PROPOSAL |
| Action | "Check now" | Button | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Verify a fresh backup as the DB check | Result shown | BUILT |
| 2 | Add a route for the chain check | Card works | OPEN |
| 3 | Books-tie card from existing reports | Equalities shown | PROPOSAL |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Result | Badge | OK / Problem with plain reason | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Check now | Runs checks | Progress, results | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Problem found | Red, "Make a backup and contact support" | PROPOSAL |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Fresh data | All green | action |
| 2 | Verify a backup | Pass | action |
| 3 | Tamper with an audit row in a test copy | Chain red with the event | edge |
| 4 | Trial balance equal | Green | action |
| 5 | Payables vs balance sheet | Green | action |
| 6 | Stock vs inventory account | Green or explains | action |
| 7 | Long run time | Progress | edge |
| 8 | Wording | Plain | visual |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Is this screen wanted, or only the audit-log banner (S25.1)? | Scope | banner only / own page |

---

## S25.10 — Pre-opening history items (F)
> Documents dated on or before the opening date are kept as history: visible, marked "Before opening", counted nowhere, posting nothing.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Not its own page: a prompt on the save/finalise of any dated document, a marker on lists, and a filter "Before opening" | PROPOSAL |
| Rulings | S16-2(c), Q13 (shown in party history and lists marked "Before opening", left out of every total and report), S17-12 (payments after opening on a history document refused → use opening receipt/settlement; credit note or return against one refused; a history document can be cancelled, posts nothing; opening receipt/settlement on or before the opening date refused) | SPEC S17-12, Q13 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create as history | `confirmBeforeOpening: true` on finalise or payment bodies (finalize routes, `supplierPaymentInput`, `paymentInput`) | built | BUILT |
| Marker | `beforeOpening` on bills, expenses, invoices, payments; "Before opening" column in exports | built | BUILT |
| Opening date | latest live opening-balance `as_at` | built | BUILT |
| Cancel | status Cancelled + audit event, no journal | built | SPEC S17-12(3) |
| Audit | `<doc>.recorded_as_history` | built | BUILT |
| Dedicated list or counts | none | not built | PROPOSAL |
| F2 (opening sets vs documents already posted; reversing last opening set) | not ruled | open | OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Confirm dialog | "This is dated on or before your opening date (<date>). It will be kept as history and will not change your balances. Keep as history?" | ConfirmDialog | BUILT behaviour; wording PROPOSAL |
| Marker | "Before opening" badge on list rows and document header | Badge (HistoryMarker) | SPEC Q13 |
| Filter | "Show history" on lists | Switch | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Handle the refusal that asks for `confirmBeforeOpening` on every document door | Dialog appears, second attempt succeeds | BUILT |
| 2 | HistoryMarker component everywhere | Visible | SPEC Q13 |
| 3 | Totals footers say "excludes history" | Visible | SPEC Q13 |
| 4 | Plain refusals pointing to the opening balance (S17-12 messages) | Shown | SPEC S17-12 |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Before opening | Badge | read-only | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Confirm history | Document saved as FINALIZED history, no entry | Toast "Kept as history" | BUILT |
| Pay a history invoice dated after opening | Refused | Message to use opening receipt | SPEC S17-12 |
| Cancel a history document | Cancelled, nothing reverses | Chip | SPEC S17-12 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| History | Badge, excluded from totals | SPEC Q13 |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Set opening 01/04/25; add invoice dated 15/03/25 | Asks to keep as history | action |
| 2 | Trial balance | Unchanged by it | action |
| 3 | Receivables | Not in it | action |
| 4 | Customer history list | Shows with badge | visual |
| 5 | Credit note against it | Refused | error |
| 6 | Payment dated 10/04/25 | Refused (use opening receipt) | error |
| 7 | Cancel it | Cancelled, still no entry | action |
| 8 | Export | "Before opening: Yes" | action |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | F2 defaults (warn with a count; same on reversing last opening set; history flag frozen) | Not ruled | accept recommended |
| 2 | A dedicated "History" list page? | Visibility | filter only |

---

## S25.11 — Archive masters (R14): Active / Inactive
> Hide a customer, supplier, item, fair or account that is no longer used, without deleting anything; an Inactive master is hidden and frozen. **Enforcement not built.**

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | A "Make inactive" action on each master's list and detail, plus a "Show inactive" switch on lists | SPEC S18-2 |
| Rulings | S18-2: Inactive = hidden from the screens and frozen — no work of any kind until activated again; record stays in the database. Refused while anything is open on it (balance incl. opening, open credit or refund, stock on hand, draft or quotation, active recurring template, un-ended fair, hosted live fair). **Two states only** (Active / Inactive; no "Archived"). Past invoices and payments keep showing in reports for old periods | SPEC S18-2 |
| Proposed defaults (R14-Q3..Q8, awaiting his answers in REVIEW_PACK_S18 B3) | block on open drafts; fair "ended" = end date + 7 days (his answer recorded as "R14 Q3: end date + 7 days"); import rows naming an inactive master rejected "reactivate first"; recurring template skipped with a note | SPEC REVIEW_PACK_S18; OPEN |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Customers | `POST /customers/:id/active {active}` (server.ts 917); list has `activeOnly` | flag built | BUILT |
| Suppliers | `POST /suppliers/:id/active` (server.ts 1481); `GET /suppliers?activeOnly=` | flag built | BUILT |
| Items | `POST /items/:id/active` (server.ts 1080) | flag built | BUILT |
| Accounts | `POST /accounts/:code/active`; `GET /accounts?includeInactive=` | flag built; own guards | BUILT |
| Bank accounts / payment modes / bank rules | deactivate and reactivate routes; `active` in patch | built | BUILT |
| Fairs | no `active` | not built | SPEC S18-2 |
| Enforcement | "no document door checks it" (S18 research); "refused while anything open" not built | not built (R14-2, migration v35) | SPEC S18-2 |
| Customer delete | `DELETE /customers/:id` exists (server.ts 923): kept for no-accounting customers, groups 10–15 | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| List rows | Status chip Active / Inactive; "Show inactive" switch default off | StatusChip, Switch | SPEC S18-2 |
| Action | "Make inactive" with AlertDialog listing what blocks it, or confirming | AlertDialog | SPEC S18-2 |
| Inactive record | Read-only page with "Make active" | Alert, Button | SPEC S18-2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Status chips and the switch on the five master lists | Inactive hidden by default | BUILT (flag) |
| 2 | Pickers (PartyPicker, ItemPicker) never offer Inactive ones | Not selectable | SPEC S18-2 |
| 3 | Make inactive with the refusal list from the backend | Plain reasons | SPEC S18-2(a) — after R14-2 |
| 4 | Frozen state on the record (no edit, no new documents) | Read-only | SPEC S18-2 — after R14-2 |
| 5 | Reports still show old-period history | Totals tie | SPEC S18-2(c) |

### 5. Fields / columns
| Field | Component | Rules | Tag |
|---|---|---|---|
| Active | Switch / action | two states only | SPEC S18-2 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Make inactive | POST active:false (after R14-2 refuses if open items) | Toast or reasons list | SPEC S18-2 |
| Make active | POST active:true | Toast | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Inactive | Hidden in pickers and lists, read-only on direct link | SPEC S18-2 |
| Blocked | Dialog lists open items | SPEC S18-2(a) |

### 8. Testing checklist
| # | Check / do this | Expected result | Kind |
|---|---|---|---|
| 1 | Make a customer with no activity inactive | Hidden from lists and pickers | action |
| 2 | Make one with an open invoice inactive | Refused with reason | error |
| 3 | Open a hidden customer by link | Read-only | edge |
| 4 | Report for last year | Customer's old sales still show | action |
| 5 | Reactivate | Back | action |
| 6 | Imported row naming an inactive customer | Rejected "reactivate first" | edge |
| 7 | Recurring template for inactive customer | Skipped with note | edge |
| 8 | Fair with no end date | Cannot be made inactive | edge |

### 9. Open questions
| # | Question | Why it matters | Options |
|---|---|---|---|
| 1 | Answers to R14-Q3..Q8 (block on drafts, "ended" = end date + 7 days, import rule, who may archive, recurring skip) | Waiting in REVIEW_PACK_S18 B3 | accept defaults |
| 2 | Until R14-2 is built, hide Inactive in lists only or not at all? | Flag is not enforced | wait |

---

## Components used (Group 25)

| Component | Screens | Special variant |
|---|---|---|
| DataTable, FilterBar, PageHeader | S25.1, 25.3, 25.7 | |
| AuditTrailPanel | S25.1 (+ document pages) | list of events per record |
| ImportWizard | S25.4, S25.5 | kind picker, last-import line, back-dating tick |
| ExportMenu | S25.6 | CSV / JSON now |
| AlertDialog, ConfirmDialog | S25.3, 25.7–25.11 | plain warnings, A-2 |
| LockedPeriodBanner | S25.3 | |
| StatusChip, Badge (HistoryMarker) | S25.3, 25.10, 25.11 | |
| Alert | all | |
| Progress | S25.4, 25.7, 25.8 | |
| EmptyState, ErrorState, LoadingState | all | |

### New components needed
| Component | Why | Tag |
|---|---|---|
| HistoryMarker | "Before opening" badge reused on all lists | PROPOSAL |
| ChainStatusBanner | Shows audit-chain result | PROPOSAL |
| KindCard (import kind with last-import line) | S25.4 picker | PROPOSAL |
