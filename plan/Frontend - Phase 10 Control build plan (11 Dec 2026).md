# Frontend — Phase 10 (Control): build plan (11 Dec 2026)

Why now: Phase 9 Reports waits for his AppFolio screenshots (S48-1, "start with phase 10 if possible"). Master plan row
10: Settings · audit log + verify (start-up banner) · FY lock/reopen (reason required) · import · export · backup and
restore · integrity check. Proven by: lock FY → posting refused, cancel allowed; tamper a test DB → banner names the
first broken event. Same method as Phases 7–8: one backend writer in `src/**`, Sonnet workers on screen folders that
never overlap, every slice checked by me in the browser at 1280 and 1024, one local commit per checked slice (S48-2).
Where a design call is unclear, QBO decides (S42-1); QBO's Settings and Audit log are looked at before 10.1/10.3
(S45-4) and noted in `context/design/qbo-review/`.
**STATUS: APPROVED (S48-4): Q1 yes, shown as a TIMELINE "time to time, just like QBO" (newest first, grouped by
day, each entry who · what · why, opens to before → after) · Q2 yes · Q3 name + address · Q4 · Q5 · Q6 yes.**

## What the server has today (read from the code, 11 Dec)
| Area | Routes | Web uses it? | Gap |
|---|---|---|---|
| Today's date | `GET/PUT /settings/today` (PUT: `today` nullable + optional `reason`) | GET only (top bar) | none |
| Chart of accounts | `GET/POST /accounts`, `PATCH /accounts/:code` (name), `POST /accounts/:code/active`, `PUT /chart-accounts/:code/cash-flow-section` | GET only | none |
| Business identity | `GET/POST /businesses` | yes | **no edit route** (rename, address, GSTIN, logo: B-5..7) |
| Financial years | `GET/POST /financial-years`, `POST /financial-years/:id/lock` (`locked`, `reason`; reopen needs a reason) | GET/POST | none — lock writes an audit event; posting into a locked year is refused in `ledger.ts` |
| Audit log | `GET /audit-events?entityId=` → `{action, entityId, occurredAt}` only; `GET /audit/verify` → `{ok, checked}` or `{ok:false, firstBrokenId, failure, message}` | list only (document history) | **list hides who, why, before/after (all stored since v8); no filters, no paging** |
| Import | `GET /imports/kinds`, `POST /imports/inspect`, `/imports/preview`, `/imports/commit`, `GET /imports/last` | no | none |
| Export | `GET /exports/:dataset` (19 datasets; csv/json/xlsx/pdf), `GET /exports/:dataset/pdf-check` | no | none |
| Backups | `POST /backups` (scope, label), `GET /backups`, `POST /backups/:id/verify` | no | restore: **no route by design** (needs the desktop shell) |
| Integrity check | `PRAGMA integrity_check` only inside backup verify | no | **no "books tie" check** |
| Security | `POST /auth/change-password`, `POST /auth/recovery-code` | no | none |
| Active / inactive | customers, suppliers, items, accounts, projects | yes (Phase 3, 8) | none |

## Questions for Dhruv (my recommendation first)
- **P10-Q1 Audit log route.** Widen `GET /audit-events`: return who, entity type, reason, before/after; filters
  (date from/to, action, entity type, entity id); paging (50 a page, newest first). Rec: **yes** — without it the
  screen cannot say who changed what or why.
- **P10-Q2 Integrity check ("books tie").** New `GET /integrity-check`: database check, trial balance balances,
  customer and supplier balances tie to their control accounts, stock value ties to the stock account, audit chain
  verified — each a pass/fail line with the figures. Rec: **yes** (small; reuses existing report code).
- **P10-Q3 Business details edit.** `PATCH /businesses/:id` for name and address only (GSTIN and logo wait with GST,
  S44-1). Rec: **name + address now**.
- **P10-Q4 Restore.** Stays out until the desktop app shell exists; the Backups page says so in one line. Rec: **yes**.
- **P10-Q5 Layout.** One Settings place, QBO style: `/settings` with a left list — Business · Today's date · Chart of
  accounts · Financial years · Security · Import · Export · Backups · Audit log · Books check. Sidebar "Settings" goes
  live. Rec: **yes**.
- **P10-Q6 Start-up banner.** On every start the app calls `/audit/verify`; if broken, a red banner on every screen:
  "The change history has been altered near entry #N. Restore a backup or contact support." with the first broken
  entry; it cannot be dismissed. Rec: **yes**.

## Slices (after his answers)
| Slice | What | Files (writer) | Done when |
|---|---|---|---|
| 10.0b | Backend: P10-Q1 audit list (filters, paging, who/why/before/after) · Q2 `GET /integrity-check` · Q3 `PATCH /businesses/:id` (audited) | `src/**` (one writer) | backend gate green, count only up; tests for filters/paging, each tie line, business edit audit |
| 10.1 | Settings shell `/settings/*` + Business + Today's date (with reason) + Security (change password, new recovery code shown once) | `web/src/screens/settings/{shell,business,today,security}/*` | today set → top bar changes; password change signs in with the new one |
| 10.2 | Chart of accounts: list by type, add, rename, active/inactive, cash-flow section | `screens/settings/accounts/*` | a new expense account appears in the expense picker |
| 10.3 | Financial years: list, lock (dialog says posting stops, cancel still works), reopen with a reason | `screens/settings/years/*` | lock Oct FY → posting an October invoice refused in plain words; cancelling one still works |
| 10.4 | Audit log table (plain sentences: who · what · when · why, before → after on open), filters, paging, "Chain verified" badge + start-up banner (Q6) | `screens/settings/audit/*`, banner in `app/*` (last) | tamper a TEST DB copy → banner names the first broken entry |
| 10.5 | Import wizard: kind → file → map columns → preview → commit (back-dated confirm) + last imports | `screens/settings/import/*` | October customers CSV imports; a bad row shows its reason |
| 10.6 | Export (dataset, format, filters, PDF "?" warning) + Backups (create, list, verify checks) + Books check (Q2) | `screens/settings/{export,backups,check}/*` | file opens in Excel; backup verifies; books check all green on October data |
| 10.7 | Wiring: sidebar, routes, query keys | `web/src/app/*` | sidebar → each section → back without reload; gates green |

Gates after every slice: `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run
--root . web/src` · `npx vite build`; counts read, red ACCEPTANCE = stop.
