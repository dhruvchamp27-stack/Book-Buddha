# decisions.md — Book Buddha

*On-demand allied file. Seeded 2026-11-14 from the repo docs (DD = Design Document,
DEC = plan/Decisions — the 15 questions, FD = Feature Design V1, H13 = 13 Nov handoff).
These pre-date this harness, so they keep their original IDs. **Future** decisions made
in a session use the harness convention `S<session>-<n>` (e.g. S1-1), newest at the top.*

## Rules and lessons carried forward (moved from Progress.md, S17-11)
- ~~Build backend only, no UI (session 8)~~ — SUPERSEDED by S27-1 (frontend starts) and S28 (frontend and backend
  fixes run in parallel once he has reviewed the S28 plans). Screenshots only of things that really work.
- A slice is accepted when the accounting logic is satisfied (S12-1). The nineteen questions are closed (S11-1 to S11-22); do not re-ask them.
- Where the data model forces a choice, make it and say so; accounting policy is Dhruv's (S9-1 trade-off; v18 and v19 precedent).
- Date the entry, never the stock layer. FIFO runs ORDER BY occurred_at, rowid. Restored stock goes to the end of the queue (v19).
- A stock reversal stamps the BILL's id on the movement, then asserts the ledger equals valuation (session 9 bug).
- Reports key on entry_date, not created_at, and group by chart_accounts type or role via JOIN, never a hard-coded code list.
- An unknown fair must throw, not return zero rows (S11-9).
- A new seeded account needs a new frozen seed list and a new migration; migration-v15-seeding goes red by design, so add the list there.
- Migration tests: build to version n-1, insert rows by raw SQL, call the new apply function directly. A whole-chain run on an empty database tests nothing.
- Any rebuild of chart_accounts must replay every trigger that mentions it (journal_lines_account_exists).
- The posting door rejects a 0/0 journal line; filter zero lines out first.
- New API routes are protected automatically; a public route must be added to PUBLIC_ROUTES deliberately. Every new route needs an HTTP test.
- buildApi takes two positional arguments: buildApi(repository, { __unsafeDisableAuthForTests: true }).
- Fastify tests cannot use fake timers; age a session with validateSession(token, future).
- Edit with the Edit or Write tool, never perl -i -pe (it eats $ signs). Write markdown with Write, not a shell heredoc.
- Reproduce a defect before fixing it; mutation-test key assertions; restore by byte comparison, never git checkout while work is uncommitted.
- Triage any red test: old behaviour, stale count, or an ACCEPTANCE figure (stop and look; never edit it).
- Verify a stated blocker in the code before planning around it (S9-3: "purchase returns blocked on S7-2" was never true).
- Maximum two builders, never both in repository.ts; the orchestrator owns migrations.ts and runs the full suite alone (S5-5).
- Stage by explicit path, one commit per idea, honest limits in the commit message.
- Builder rules (every brief restates): CBM first · no new `context/` file · never open `.env`, secrets or `*.db` · only own files · no installs · no git writes · journal writes only via `postJournalEntry`, audit only via `appendAuditEvent` (`single-writer.test.ts` enforces) · money in whole paise · every new posting names one business · reversals not edits · every create/update/cancel audited · gates unpiped, counts read · loop until green, then report.

## WORKING METHOD — fast and good (S28, his ask: "start like a boom"). Read this at the start of a build session.
**Start (≤ 5 min):** HOT + Progress auto-load. Open ONLY the plan file for the task (HOT names it). Do not re-read
context files "to orient"; open decisions.md / Testing.md by Grep for the ruling id you need. CBM for code, never whole files.
**Orchestrator vs workers:** the main session plans, briefs, checks, talks to him. Workers do bulk reading, writing
and building. Sonnet = code + non-trivial research/plans; Haiku = file updates, extraction, transfers; the advisor
(stronger model) BEFORE committing to an approach and BEFORE saying "done".
**Parallel by default:** independent tasks on DISJOINT files go out in ONE message, `run_in_background: true`.
Safe pairs: frontend (`book-buddha/web/**`) ‖ backend (`book-buddha/src/**`) · a planner (writes to scratchpad) ‖ a
builder · a page/HTML builder ‖ anything. NEVER two writers in `repository.ts` or `server.ts`; only the orchestrator
registers migrations (`migrations.ts`) and runs the full suite.
**Brief template (every worker):** goal · files to read (exact paths) · files it may change · output path (scratchpad
for drafts; the orchestrator merges) · "DONE WHEN" (a command or a count) · reply format (counts, UNVERIFIED list) ·
hard rules restated (CBM first, no new context files, no secrets, no installs, no git writes, Dhruv alone decides).
Note each live brief in Progress.md working area (1–2 lines).
**Check before you pass it on:** verify every worker claim with a cheap check (grep counts, a gate run, open 2–3
rows). A red ACCEPTANCE figure = STOP. Never relay an unchecked report.
**Context hygiene:** big outputs go to files, never into chat; read files with offset/limit; long sweeps → workers.
When context nears its limit, save state (session-end skill) rather than push on degraded.
**Talking to him:** short questions, a recommendation each, answers recorded as `S<n>-<k>` in decisions.md the
same turn; review pages as artifacts (store `views`) for many verdicts at once; a plain HTML file when he asks for a file.
**Two tracks in parallel (after he OKs the S28 plans):** run them as TWO sessions so each keeps its own context:
(1) FRONTEND session — `plan/Frontend - Master build plan (2 Dec 2026).md`, Phase 0 first (gates G1–G7, then
installs, harness, look by eye); writes only `book-buddha/web/**` (+ package.json on the approved install).
(2) BACKEND session — `plan/Backend - B-F fixes, missing backend and defects plan (2 Dec 2026).md` + Batch A slice
3/4 plans; writes only `book-buddha/src/**`. Same branch is OK because the files are disjoint, but each session
stages ONLY its own paths; a git worktree per track is cleaner but needs his OK (no new branch without him).
Shared files (package.json, context files): one owner at a time — the backend session owns context/ updates,
the frontend session sends it a one-line note via SendMessage.
**Design skills (S28-3), frontend only:** `impeccable` + `ui-ux-pro-max` (project copy) + `unslop:unslop` at the
Layout step; `design:ux-copy` at the Words step; `dataviz` before any chart. Never run impeccable `init`/`document`.
**Finish every session:** session-end skill → HOT (<50 lines), Progress (≤60), any changed allied file → announce
the commit (paths, branch, message, why one commit) → push only on a separate yes.

## Open to-dos and spec questions (moved from Progress.md, S17-11; may be stale)
**Waiting on Dhruv**
- Is the other Claude session in this folder his, and should it continue (S13-3)?
- Smaller calls: base64 vs multipart for attachments (S11-19, defaulted to base64); OPENING_DATE label in Collections; `web/src/App.tsx` StockMovementType lacks the v22 types (UI is his).
- R12 set-two calls to confirm: over-payment matching refused in V1 (part-payment allowed) · statements CSV/JSON only · rules cannot target the Uncategorised accounts · Add/Split/Uncategorise post as vouchers · an import that adds nothing still writes an import row and audit event · matching a document overwrites the line's business; posted-line matches show exact amounts only · deleting a bank rule is a hard delete (audited); a TRANSFER rule cannot target its own bank account.
- R12 set-one calls (from Builder B, unasked): a credit note / purchase return on a document paid at once into a bank posts back to THAT bank; a credit document naming a money account/mode/reference is refused (name them on each payment). (The `PUT /invoices/:id` reset-to-CASH trap is fixed by S17 Builder A.)
- R10 choices made without him: customer/supplier payments are also refused on or before the opening date; imported credit notes confirm back-dating automatically (the preview is the confirmation). (Equal-payments rule replaced by S16-3 / Builder B.)
- Amend FD §D6 to two Uncategorized accounts (S11-8): wording edit only, no migration — confirm done.
- **S17-10 edge (asked 22 Nov; ON HOLD — Dhruv is checking, do not build either option until he rules):** a bill discount EQUAL to the stock value on a bill that is ALL stock (nothing payable). Saves, but finalize fails: the ledger refuses a nil payable line. Options:
  (a) refuse at save: "The bill discount equals the whole bill, so nothing is payable. Record free stock as a stock adjustment instead." The free stock then goes in through a stock adjustment.
  (b) allow it as a nil-total bill: stock comes in at nil cost and no journal entry is posted.
  (a) is recommended because a bill with nothing to pay has no ledger story; (b) leaves a "posted" bill with no entry, which the audit and cancel-with-reversal rules do not expect. With other lines (freight etc.) the equal case already posts fine.
- **F plan (22 Nov, for his approval) — pre-opening items as HISTORY (S16-2(c), Q13).** Today the app
  ACCEPTS and POSTS a document/payment dated on/before the opening date (counts twice); only imports refuse.
  Design: a `before_opening` 0/1 column (v33) on invoices, purchase_bills, expenses, credit_notes,
  purchase_returns, payments, supplier_payments; status stays FINALIZED. Rule enforced at WRITE: a history
  item is never journalled and never moves stock, so every ledger-based report (TB, BS, P&L, GL, cash
  flow, §13) excludes it untouched; 14 read paths that read document tables directly (open items/
  receivables/ageing, payables, supplier statement ×4, customer credit balance, sales-by-item, sales
  returns, cash view loops) get `before_opening = 0`. Confirm like `confirmBackdatedMonth`:
  "This is dated before your opening date — it will be kept as history and not posted. Continue?";
  imports keep such rows as history automatically (per-row "kept as history"). Numbering unchanged
  (app numbers for app documents, imported keep theirs). Defaults proposed: flag frozen at finalize; warn
  with a count before reversing the last opening set or saving one dated after posted documents;
  vouchers/transfers out of scope (no party). Questions put to him: payment after opening on a history
  invoice/bill · credit note/return on a history document · cancel a history document · opening-balance
  receipt dated exactly ON the opening date (today allowed). **BUILT 22 Nov.** Builder's own calls (for
  review): a history finalize/cancel returns an empty, unstored entry id `history-…`; a payment on/before
  opening against a POSTED document is refused; a history supplier payment cannot carry a settlement
  discount; credit/return refusals also at draft save; applying credit to / refunding a history document
  refused; a note/return dated pre-opening against a posted document is itself history; the importer
  accepts and ignores a "Before opening" column (history always decided from the date).
**Build work still open (see Progress.md live briefs for order)**
- R10 follow-ups: .xlsx import/export and PDF export need a package install (Q16: name each package + size, ask first).
- Pre-opening HISTORY: BUILT (F, 22 Nov); F2 open (see BUILD_PLAN_S18.md §1). Still to build: back-dating confirm on every dated entry (Q12) · GST per line (Q24) · round-off line (Q23). The full order is in `book-buddha/BUILD_PLAN_S18.md`.
**From todos.md (seeded 14 Nov; may be stale)**
- FD §H listed as open: archive scope; auto-record payment on a bank match; whether the Uncategorized account is auto-created or named by the owner (section header says closed — confirm).
- Subscriptions deferred (S1-5). Outside advisers: CA (principal vs agent on magazine resale, GST timing, "Exempt" scope); lawyer (buyer personal data under DPDP Rules 2025). The old todos.md build order is superseded by HOT.md.
**Open spec conflicts and technical decisions**
- Rounding: whole rupee (DD §7.4, PRD) vs exact paise (ANTI §4, TEST §5.3). Tax placement: per-line GST (DD §13.1) vs invoice-level (prototype).
- Reports count: 8 in BP vs about 17 in DD §12. Archive scope: v1-skip (DEC Q7) vs v2 (DD §1.5/§17) vs V1 (FD/H13). M4 challan↔invoice link: pending (DEC) vs decided (DD §11.4).
- Tech stack (TS + Fastify + SQLite + React) never formally confirmed. Desktop packaging: Tauri vs Electron undecided; how it installs for a non-engineer. PDF extraction library: pdfplumber/Camelot are Python, prototype is TS. OCR: Tesseract vs PaddleOCR; whether cloud OCR is allowed.
- Who builds: Sonnet builds, Opus reviews (ANTI §5), proposed not owner-confirmed. Test basis: fixtures partly answered by Vitest tests. Prototype roles: admin/accountant/viewer vs Phase-1 admin-only (DD §15.1).
- Canonical repo path: docs say D:\dhruv-book-accounting-app\Book-Buddha-github; this checkout is C:\Users\Admin\Desktop\Book Buddha — confirm which. Build status: docs say nothing built; HOT shows a working prototype. Prototype cancel: claimed as reversal, unverified.
- `testing/testing.md` is a stale draft (says DD §5 unwritten; calls a fair a tag). Phase 2 design open: invoicing-user login and recovery, permission matrix, tablet layout, LAN, connection drop (DD §2.4).

## OPEN QUESTIONS FOR DHRUV — S27 handoff (1 Dec 2026; he said "I'll answer all questions later")
*Next session: ask these briefly (short chat, any order he likes), record each answer as an S28-n ruling below, and
delete the answered line here. "Rec" = the orchestrator's recommendation.*

**Frontend (S27-1)** — brainstorm step 1; no code, install, scaffold or branch until he approves a design doc.
- FE-1 When the first piece of the frontend is done, what does he want to sit down and do with it? (Sets which
  screens come first and what "done" means. Open question, no options. Report suggests invoice list as pilot.)
- FE-2 Branch: `context/design/STATUS.md` puts design work on `Prototype`; we are on `autonomous/book-buddha-finish`.
  Which branch? (Memory rule: no new branch / switch without his yes.)
- FE-3 Install Tailwind + shadcn (+ 21st.dev components) in `book-buddha/web/`? Hard rule 2 needs his yes.
- FE-4 Mockups / clickable demo first (report §7) or straight to code for the pilot screen? Rec: mockups of the pilot.
- FE-5 Report decisions still open: D1 palette + fonts (method ruled: pick by eye from 2–3 sample looks of the
  invoice list) · D6 dashboard content · D7 "Issued" or "Finalised" · D8 password before company? · D9 forgot
  password via recovery code or Google · D10 screens for features the backend lacks (coming-soon, hide, or build it).

**S28 reviews (session 29 first job)** — three files for him: frontend master plan (gates G1–G5, G7), backend plan
(26 open questions at the ends of Parts 1/3 and 2; BUILD/LATER/HIDE picks), acceptance HTML (TST-REF-2, TST-S21-6).

**Review page B–F** — ANSWERED in full, see **S28-1** below. Left open from it: the page's own button fix (an
auto-reply in thread 56c913b2 claims "version 3" fixed it; NOT verified; he said ask him later) · open B4 thread
76791d3b (leave for him to resolve) · cards C3-F2 and C6-F1 still name Puneet/Manish (page edits on hold).

**Batch A (A2 + A3)**
- A-1 Accept slice 1? Review = `git show 9c91521 1cc5ab4 284a8f7` (+ plan 247c906). Hand-check 4/4 (S26).
- A-2 Accept slice 2 (uncommitted diff)? Re-run S27: hand-check 4/4 MATCH (scratchpad `a2-slice2-handcheck.ts`),
  57/57 slice 2 + October tests. Includes **S26-11** (October Sunrise statement gains CN-001 −1,000 / +1,000 rows,
  closing 5,000 unchanged — OK?) and **S26-10** (cash-basis guard for pre-slice-2 notes kept — OK?).
  He asked for rows 8–12 "in detail": build that page via a WORKER before asking (facts in the two slice plans,
  `git diff` of the 7 updated tests, design §9).
- A-3 Commit slice 2 as 5 commits (HOT "UNCOMMITTED" list)? Announce paths/message per hard rule 4.
- A-4 Slice 3 plan (`plan/A2-A3 Slice 3 …`) OK? Plus **Q1** delete FIX-3b tests (`fix3b-settlement-discount.test.ts`
  whole, 9; `bill-discount.test.ts` "S17-7 Q2" block, 2) and **Q2** PR- → DN- literals in 19 test files (labels only).
  13 orchestrator calls in the plan may be overruled. Also: no purchase-return import/export exists — want one later?

**Push**
- P-1 `git merge -s ours origin/autonomous/book-buddha-finish`, then a normal push of 39+ commits? (Origin's 4 S18
  commits are superseded; no force-push.)
- P-2 That merge drops origin's c730051 (`.claude/settings.json` hooks use `$CLAUDE_PROJECT_DIR`; ours are hard-coded
  `C:/Users/Admin/...` paths). Re-apply it as its own commit? Rec: yes (works if the folder moves).

**Older, still open**
- O-1 Customer/supplier statements have no date range or opening balance at a date (found S26) — want one?
- O-2 Bad input (rate, qty) and unknown-id lookups still answer 500, not 400 (S25) — fix as a small extra?
- O-3 Purchase lines keep no MRP / discount % (net price booked) — want them? (S24)
- O-4 Still parked: RC-6 cancel reason (S22) · journal entries by hand (S22) · `run-agent-pair.ps1` (until he finds it).

## Session decisions (harness convention, newest first)

- **S35-1..6 (2026-12-05) — BACKEND ARCHITECTURE RULINGS, carried in S54** from `Desktop\Book Buddha\context\decisions.md`,
  where they were never committed (S54-2). Verbatim in substance:
  - S35-1 **STOCK IS OWNED PER BUSINESS** ("stock need to belong to the business in which it is being recorded"). Item list
    shared company-wide; stock quantities and costs belong to one business. Today FIFO uses one company-wide pool per item,
    so a buy in A and a sale in B leaves each business's books wrong (bought Rs 1,000 in A, sold Rs 1,500 in B → A shows
    Inventory Dr 1,000 with 0 units; B shows Inventory Cr 1,000). Plan: `plan/Backend - Per-business stock and company rules
    (5 Dec 2026).md` (carried in S54; UNBUILT).
  - S35-2 **SHARED vs PER BUSINESS** ("Agreed"). Company-wide: customers, suppliers, item list, projects, chart of accounts,
    bank and cash accounts, bank rules, expense categories. Per business: invoices, quotations, credit notes, receipts, bills,
    expenses, supplier payments, every ledger entry, stock quantities and costs, financial years and locks, opening balances,
    document numbering.
  - S35-3 **USER-DEFINED, NOT FIXED** ("accepted your recommendation"): customer numbering categories become a user list
    (today fixed SCH/LIB/CLG/RET/GEN); financial-year start month a setting (April default); each business has its own
    address, logo, GSTIN and document prefixes (INV-001 in one, MAG-001 in another).
  - S35-4 **ONE COMPANY PER INSTALL** ("accepted"): a second company is refused; "All businesses" = that company's only.
  - S35-5 **S34-8 STAYS FOR NOW** ("Then let's go with that only for now…"): two businesses, Books and Magazines; only
    S35-1 and S35-6 change it.
  - S35-6 **PROJECTS (FAIRS): VERY IMPORTANT, PARKED** ("Will work out on this soon… Mark it very important for now.").
    (Since taken up: Phase 8 renamed fairs → projects, S46.)
- **S36 (2026-12-05) — FRONTEND RULINGS, Prototype session** (numbered S36 because the backend session took S35-1..6 for
  the architecture rulings: per-business stock, shared/per-business split, user-defined lists + business details, one
  company per install, S34-8 stays, Projects VERY IMPORTANT parked — see the backend folder's decisions.md and
  `plan/Architecture review - company, businesses and projects (5 Dec 2026).md` here).
  - S36-1 **No strikethrough anywhere in the app.** Cancelled = "Cancelled" chip + muted text (number link included).
  - S36-2 **"Admin & safety" → Settings with a gear icon.** One Settings page common to all businesses.
  - S36-3 **Invoice list fit:** no Due column — the due note ("Overdue · N days", "Due in N days", "Due dd/mm/yyyy")
    sits under the status chip (QBO-style); Customer never under 160px; Fair shows from 1110px of card (window 1440, menu
    open); below that the table scrolls inside its card, never the page. Paid/cancelled rows show the chip only
    (orchestrator's call, told to him).
  - S36-4 **"Coming soon" tag stays** (S34-4); long nav names truncate with a tooltip.
  - S36-5 **Business switcher (Stage 1):** "All businesses" lists get a Business column; creating in "All" opens with a
    required empty Business picker; current business named in two places (switcher + under each page title), no
    colours; no "Manage businesses" link; remember last business per PC; keyboard shortcut to open it (key TBD, must not
    clash with browser shortcuts).
  - S36-6 **Sign-in reference = shadcn `login-02`**, image panel left empty until the logo and its animation exist.
    OPEN: install shadcn + add login-02 (adapted: password only, Forgot → recovery code) vs recreate with our pieces.
  - S36-7 Dev sample: company "Demo Company" with two businesses, Books and Magazines (`web/e2e/seed-dev.ts`).
- **S37 (2026-12-07, FRONTEND on `Prototype`):**
  - S37-1 **Sign-in = shadcn installed** (he ran the choice: `npx shadcn@latest add login-02`). Hand-written
    `components.json` (no init), `@/` alias, `cn` package; shadcn colour names mapped to tokens in app.css.
  - S37-2 **Email OTP recovery over SMTP — REQUESTED, then PAUSED (pending) by him.** Wants: OTP sent only to the
    account's recovery email, from a sender he supplies later (sender email + app password BLANK for now, config ready
    so no code change is needed later). Needs the BACKEND session (could not start it over Remote Control); brief is in
    this session's transcript (S37). OPEN: replaces the recovery code (S6-3) or sits beside it? Rec: beside (offline).
  - S37-3 **MVP FIRST, then enhance (his "Yes", replaces the per-screen 10-step standard of the Frontend master
    plan Part 1 for now).** PASS 1: every screen, in the master plan's phase order (Part 2), at basic depth. Each screen
    keeps only: real-backend wiring (step 3), loading/empty/error states (step 5), tests for every money flow (part of
    step 7). Screens with no backend (G3 D10, 16) are hidden. His acceptance moves to the END of each phase (his
    figures), not per screen. PASS 2: navigation polish, shortcuts (switcher key), design-skill passes, a11y, fonts,
    column prefs, extras, email OTP (S37-2), hidden screens as backend lands. Unchanged: money only from the backend.
  - S37-4 **Setup questions — "Accept all" (orchestrator's recommendations):** O10.1 password step first (as built) ·
    O10.2 no Google sign-in · O10.3 Cash/Accrual asked once at setup, Accrual preselected, one plain line · O10.4 at least
    one business required · O10.5 rename/retire business → pass 2 (backend) · O10.6 one standard chart, shown for review ·
    O10.7 FY = the one containing the books start date · O10.8 numbering shown read-only in the S17-9 format · O10.12 no
    "Setup complete" page, straight into the app · O10.14 idle = any key or click. Also: O10.13 settled (server sends
    "N attempt(s) remaining"); O10.11 tick/button only.
  - S37-5 **Backend gaps are STACKED, not built from here:** every missing backend piece goes on
    `plan/Backend asks from frontend - stack (7 Dec 2026).md`; he opens the backend session himself and asks here how
    to run it. Business column (S36-5) built; in "All businesses" Fair now shows only from 1230px of card (was 1110).
  - S37-6 **Polish loop + QBO reference (his words "A", "Consider plan approved", "proceed with implementation
    directly"; "you can scrape a test sample company on QBO… then just note them down and build"):** Claude reviews a
    finished screen and writes numbered findings in `plan/Codex task chat.md`; a worker fixes; Claude verifies each.
    Codex CLI's Windows sandbox fails on this PC (helper exe missing) and its fallback ran outside the sandbox → stopped;
    Sonnet workers do the fixes until he repairs Codex (a reinstall = his call). Before building a screen Claude MAY
    check the QBO test-drive sample company for view/navigation; notes go to `context/design/qbo-review/` (patterns,
    not branding). Suppliers: no delete (inactive only); no "Owed" column until the backend sends it (B-10).
- **S40 (2026-12-07, FRONTEND on `Prototype`) — his answers, all four recommendations:**
  - S40-1 New item Unit starts as **"each"**. · S40-2 **Default GST rate on the item**, filled into invoice lines and
    changeable there (backend ask B-19). · S40-3 **Opening balances stay in the sidebar footer.** · S40-4 Email OTP
    (S37-2) sits **beside** the offline recovery code, not instead of it.
  - S40-5 Top bar stays pinned when scrolling (built). **PARKED for pass 2 polish:** decide which screens drop the top
    bar altogether (reports were only an example; idea = per-screen-type top bar). Do not build until he picks.
  - S40-6 New/edit customer and supplier open as a **right-hand side panel** over the list (QBO-style), not a page.
- **S41-1 (2026-12-08, FRONTEND):** "Yes, build it" — `plan/Frontend - Sidebar, tooltips and customer-supplier panel
  (8 Dec 2026).md` approved as written, including every "(my call)" line (no outside-click close, discard confirm,
  messages in the panel footer, ship-to tick copies Bill to, 140px money box, "Saved" toast after item edit).
- **S41-3:** "Yes, both" — all recommendations taken: on EDIT, Ship to copies Bill to only when Bill to was changed
  (untouched old records stay as they are; narrows S41-1) · supplier panel says Bill to / Ship to · "Saved." also when
  nothing changed · tooltips only when text is really cut off · invoice header/totals tooltips stay · no section
  headings in the panel · discard dialog dims the panel · duplicate warning's button = "Change details" · the four
  commits approved. Pinned page headers covering the top bar stay with S40-5 (parked).
- **S41-4 (8 Dec):** full UI/UX review + QBO benchmarking + next-phase planning ordered. His words: Opus decides the
  standards, research and design details, reviews and iterates; Sonnet does the research; "After the research start
  with Phase 4&5 immediately"; built screens: "I'll have an eye on it, before making any changes" (review A is for his
  review only). Outputs: `plan/UI review A …`, `plan/UI plan B …`, `plan/Frontend - Phase 4 and 5 build plan …`,
  research in `plan/research (8 Dec 2026)/`. No live QBO (reCAPTCHA); not bypassed.
- **S41-5 (8 Dec):** "Yes, start 4.0" — Phase 4 slice 4.0 (new shared pieces only, no built file changed) approved.
  Then "Yes, commit" — 4.0 committed as 797599f (22 new files). **My calls, NOT yet reviewed by him:** dialog words
  ("Post with this date?" / "Post anyway" / "Go back"; "Leave without saving?" / "Keep editing" (default focus) / "Leave";
  date error "Enter a date like 22/10/25."), date typing shortcuts T = today, M = month start, DDMM (2210 = 22 Oct this
  year), DDMMYYYY; dates in new pieces show DD/MM/YY per S19-1 (posting dialog's opening date fixed from DD/MM/YYYY).
  The ux-copy skill was not run on these words. **Still unanswered:** plan B Q1 (add totals route N-1), Q2 (where list
  amounts B-2/B-3 live), and which backend folder gets N-1, B-3, B-19, N-7, N-4.
- **S41-6 (8 Dec, session end):** his words: "After this make the push and pause, we'll resume with phase 5 later.
  Update the context files properly and note my decisions accurately to smoothly continue in new session." Done: context
  files + this session's plan/research files committed, Prototype pushed (fast-forward, 0 behind), build PAUSED before
  slice 4.1. **Open point to settle first next session (do not assume):** Phase 4 is not finished (4.1 editor, 4.2 view,
  4.3–4.7 remain) and 5.1 opens from the invoice view (4.2), so ask him: Phase 5 now (starting from the invoice list row /
  customer page; 5.1's customer-panel button is held until review A), or finish Phase 4 first and then Phase 5?
  **ANSWERED (same day): "Finish Phase 4 first".** Order on resume: 4.1 invoice editor → 4.2 view + 4.3 attachments ‖
  4.4 quotations ‖ 4.6 recurring → 4.5 credit notes → 4.7 list wiring (still held until he reviews A) → then Phase 5.
- **S41-2:** "keep sonnet only then" — Codex stays out of this build (sandbox fault unrepaired); Sonnet workers only.
- **S42-1 (8 Dec, FRONTEND):** his words: "complete whole of the phase 4 and 5 … Where unable to take decision refer QBO".
- **S42-2 (8 Dec), three "Yes (Recommended)":** (a) read-only backend routes added IN THIS folder's `book-buddha/src`,
  NO migration (narrows S37-5 for this case only): totals preview N-1, list amounts B-3, customer credits N-3, returnable,
  GET customer · (b) holds on 4.7 and the 5.1 customer-panel button LIFTED · (c) local commit per checked slice, no push.
- **S42-3 (orchestrator calls, QBO-led, for his review):** recurring Stop and Pause share the one `active` flag (a stopped
  template can be resumed; screen says so) · saved credit-note drafts are read-only (no PUT) · picking an item fills its
  GST and switches tax type to CGST+SGST with a note · receive payment = one invoice only, no discount field, no
  allocation across invoices · CustomerFormPage Receive payment button sits in the edit panel. **Not doable without
  backend/migration:** N-4 cancel reason on invoices, N-6 edit a recurring template's body. **5.6 blocked** on Batch A slice 3.
- **S43-1 (8 Dec, FRONTEND):** slice 3 plan walked through; his words: "hold for my call for now, and you resume with
  further development". Slice 3 (Q1, Q2, 13 calls) stays ON HOLD; 5.6 stays blocked.
- **S43-2 (8 Dec):** Phase 6 plan `plan/Frontend - Phase 6 Buy and pay build plan (8 Dec 2026).md` — "Yes, start".
  (a) "Yes, add them": four read-only routes in this folder's `document-read-routes.ts`, NO migration — bill preview,
  expense preview, `GET /suppliers/:id`, `GET /suppliers/:id/credits` · (b) **"Two boxes"** (against the rec): bill
  editor shows "Bill no." (required, `number`) AND "Supplier's invoice no." (optional, `supplierInvoiceNumber`) ·
  (c) "Only Save and post": no Save draft on bills/expenses until a draft-edit route exists.
- **S43-3 (8 Dec) — SLICE 3 REVISED SPEC RULED** (`plan/A2-A3 Slice 3 - Revised spec - notes, GST and discounts (8 Dec
  2026).md`), his modifications in his words: C1 keep settlement discounts on receipts and payments (reverses S26-2(1)) ·
  C2 separate series GST notes CN- / commercial CCN- (reverses S26-5(a)) · C3 one original invoice per GST note in V1 ·
  C4 one business = one GST registration in V1 "but store GSTIN explicitly to support future multi-GSTIN expansion" ·
  C5 no Sales/Purchase Returns ledgers · C6 "Do not hardcode a blanket 30 November refusal. Implement validation based
  on the applicable GST statutory deadline, including the annual return filing date. Allow commercial adjustments …
  separately from GST adjustments" · C7 pending supplier GST credit note numbers allowed with a missing-information
  checklist; "Pending notes must not automatically qualify for ITC adjustments" · C8 sales-side debit notes out of V1 ·
  C9 build in this folder · C10 "CA sign-off is mandatory before any GST-related functionality is shipped". Next: revised
  build plan for his approval; no code before it.
- **S44-1 (9 Dec) — GST PARKED FOR MVP.** His words: "assume that GST is not of that much importance, then getting an MVP
  ready, so we can skip the GST related things for now which are too statutory in nature … I am a CA myself."
  Effect: slice 3's statutory GST parts (C3, C4 GSTIN, C6 deadline + rule tables, C7 ITC pending, Task 11 CA pack) are
  OUT of the MVP; P1, P2, P4, P5, P7 are moot. Today's GST posting on linked returns stays as is (byte-identical).
  Slice 3 for MVP = non-GST parts only. He is the CA, so C10's sign-off is his.
- **S44-3 (9 Dec):** P3 "Agreed" — DN- for NEW debit notes only; old PR- numbers never change · P6 "Agreed for now" —
  ONE series CN- for every customer note in the MVP (C2's CN-/CCN- split returns with the GST work) · P8 "No separate
  branch, wait for that" — slice 3 (non-GST) builds on `Prototype`; no `slice3-gst` branch.
- **S44-2 (9 Dec):** "Keep full rename": supplier returns read "Debit note to supplier" on every label (R12), bill
  button "New debit note". Words "Phase" (this folder) and "Stage" (roadmap) = the same thing; say **Phase**.
- **S46-1 (10 Dec) — FAIRS RENAMED TO PROJECTS.** His words: "rename this full functionality as Projects feature of QBO
  and call it by that name only and not by fairs." Phase 8 is the Projects phase. How deep (screens only, or API and
  database too) is for that session to put to him.
- **S46-2 (10 Dec) — PHASE 8 PLAN: P8-Q2..Q7 AGREED** ("Agreed on rest"), plan `plan/Frontend - Phase 8 Projects build
  plan (10 Dec 2026).md`: four statuses + notes (migration v48 proposed), Canceled instead of delete · `/projects/summary`
  + project filter on invoice/bill/expense lists · page tabs Overview/Transactions/Details/Files with an interim
  profitability statement · "Projects" own sidebar item, "Stock & fairs" → "Stock" · incentive = expense, subscriptions
  deferred · he hand-checks the Pune figures (accrual 12,000 − 8,650 = 3,350; cash 7,000 − 5,750 = 1,250).
  The "where we differ" list was explained in plain words (own Project field, Canceled not delete, no time/budgets).
  QBO study notes: `context/design/qbo-review/08-projects.md`.
- **S46-3 (10 Dec) — P8-Q1: FULL RENAME NOW** (his words: "Rename everything now", chosen over (a) visible-only):
  database, API, code and screens say project, not fair. How (migration, audit history, acceptance test) to be put to
  him before any build.
- **S46-4 (10 Dec) — RENAME QUESTIONS ANSWERED** (plan "Full rename"): R-Q1 "Accept" — old audit entries keep "fair"
  (hash seal) · R-Q2 "Allowed name edits" — ACCEPTANCE tests (8 + `acceptance/` runners) get names-only edits, no
  figure changed, diff shown to him · R-Q3 "Rename code" — `INTER_FAIR_CLEARING` → `INTER_PROJECT_CLEARING` + name ·
  R-Q4 yes — v48 rename, v49 status + notes · R-Q5 yes — old backups upgrade, import accepts old "Fair" header ·
  R-Q6 "Works, if this session can make the changes on the backend … itself" — THIS session writes the backend
  (`book-buddha/src` on `Prototype`), no extra session; `Desktop\Book Buddha` is an older copy (v42) and is not touched ·
  R-Q7 yes — read the S35 rulings in `Desktop\Book Buddha\context\decisions.md` before 8.R1.
- **S46-5 (10 Dec) — CLOSED by S47-1:** R-Q3 was approved on "a plain link", but posted lines are also held by
  guard triggers (`journal_lines_no_update`, `chart_accounts_no_delete`). As built, v48 drops both, moves the lines'
  account label, restores them byte-identical (tested). Alternative: retire the old account, new code for new postings
  only (leaves a dead "Inter-fair Clearing" in every install).
- **S47-1 (11 Dec) — RELABEL OLD CLEARING LINES** (his words: "Relabel old entries"): v48 stays as built — inside the
  migration only, the 2 guard triggers are dropped, posted lines move to `INTER_PROJECT_CLEARING`, triggers restored
  byte-identical. No retired account left behind. Unblocks the rename commit.
- **S47-2 (11 Dec) — NO COLOURED LABEL BOXES** (his words: "do not separate this info with another color … do it all
  over the app"; picked "A and dots"): type labels = plain text; statuses = coloured dot + plain word, no fill. Filter
  tabs stay. Plan `plan/Frontend - UI polish U1-U2 dropdowns and labels (11 Dec 2026).md` (U2).
- **S47-3 (11 Dec) — DROPDOWNS STYLED IN PLACE, CHROME** (app runs in Chrome): the native select is styled with
  `appearance: base-select` (U1), not swapped for Radix Select; other browsers fall back to the plain list.
  Searchable Combobox for customer/item/account = a later, separate offer.
- **S47-4 (11 Dec) — SIGN-IN SURVIVES A RELOAD** (his words: "yes, fix the reload sign-out after U1/U2"). Replaces
  S6-2's "not persisted": the token goes to **sessionStorage** (kept on reload, gone when the browser closes, never
  localStorage); the lock button, a 401 and the server's expiry still end it. Built after U1/U2, in `web/src/session.ts`.
- **S47-5 (11 Dec) — APP BACKGROUND CREAM #faf7f0** (his words: "Can we replace with cream #faf7f0"): `--bg` was
  #f5f7f2, a grey-green labelled "cream". Only `--bg` changed; table band / borders warmed by S47-7.
- **S47-7 (11 Dec) — WARM GREYS APP-WIDE** (his words: "Yes, everywhere in the app!"): surface-sunken #f1ece2,
  border #e5dfd3, border-strong #857c6e (4.1:1 on white), neutral-tint #ede7dc. Text colours and brand green unchanged.
- **S47-8 (11 Dec) — BANK REVIEW = QBO-STYLE TABLE, A + C; ROW POSTS AT ONCE** (his words: "go with A + C, plan it",
  "Post at once"): decide in the row (payee, category or match) + tick boxes to post/exclude several (one confirm,
  all-or-nothing). Row button posts with no dialog; toast "Posted · Undo" 8 s; a back-dated month still asks. Plan:
  `plan/Frontend - Bank review table QBO-style A+C (11 Dec 2026).md`.
- **S47-9 (11 Dec) — ICONS = LUCIDE, ONE PER AREA, HOVER MOTION** (his words: "Yes, build it", "animation on all icons"):
  `lucide-react` 1.90.0 (ISC; Iconoir dropped, no rupee icon). Customers and Suppliers both `users`; Reports `chart-line`
  (only the line moves); Bank rules `workflow`; `list-filter` = app-wide filter icon; custom motions for quote (pen
  writes), book (opens), transfer (two rays), lorry (drives in + speed lines). Hover/focus only, plays once, off under
  reduced motion; greyed "Coming soon" items animate too. Picks: `context/design/Book Buddha icon library references.md`.
- **S48-1 (11 Dec) — PHASE 9 REPORTS WAITS; PHASE 10 CONTROL NEXT** (his words: "I can only provide a screenshot for
  now or we'll tackle this phase later, start with phase 10 if possible"). AppFolio reports sit behind a login; he may
  send screenshots later. Phase 10 gets its own plan, confirmed by him before code.
- **S48-2 (11 Dec) — COMMIT CHECKED SLICES** ("Yes, commit checked slices"): one local commit per slice once gates are
  green and it is seen in the browser, message announced in chat. Push still needs his yes each time.
- **S48-3 (11 Dec) — P8-Q7 PUNE FIGURES CONFIRMED** ("Yes, they match"): accrual 12,000 − 8,650 = 3,350 (27.9 %),
  cash 7,000 − 5,750 = 1,250 are his hand figures for 8.3.
- **S48-4 (11 Dec) — PHASE 10 PLAN APPROVED** (`plan/Frontend - Phase 10 Control build plan (11 Dec 2026).md`):
  Q1 widen the audit list — "show changes based on timeline, i.e. time to time! Just like QBO" · Q2 Books check yes ·
  Q3 business name + address edit yes · Q4 restore waits · Q5 one Settings place · Q6 start-up tamper banner.
- **S48-5 (11 Dec) — PHASE 13 POLISH AND FRONTEND CHECK added at the end** (his ask): loaders A–D (skeleton rows, busy
  button, thin top bar, start-up lotus), logo set E (simplified small mark), motions F–I (row posted + Undo, side
  panel/tab glide, changed figure glows once, tick for big moments; never count money up), the 9 frontend checks, and
  his calm walk. He also wants MORE polish and look ideas researched ("use LLM council … sub agents for research") —
  **only after Phases 8 and 10 are built and committed**; presented with where/how/demo, added only as approved.
- **S47-6 (11 Dec) — "TO REVIEW" → "PENDING"** (his words: "Replace this with Pending"): bank review tab, its empty
  state, Undo wording and the account card count ("3 pending", "Nothing pending"). The "Review" verbs stay.
- **S49-1 (11 Dec) — GREY-GREEN BACK; GREEN HOVER ON ALL MENUS** (shown live A/B; he picked "B: grey-green page" and
  "All menus"): REVERSES S47-5 and S47-7. `--bg` #f5f7f2, sunken #eceee7, border #dce1d6, border-strong #7c8476,
  neutral-tint #e8ebe3; cards/forms stay white. New `--hover-tint` = brand green 8% (`hover:bg-hover-tint`) on the
  sidebar, Settings menu, business switcher, top-bar icons and every dropdown item; table-row hovers stay grey.
- **S49-2 (11 Dec) — UNSTAMPED AUDIT EVENTS READ AS THE ONE COMPANY — MY FIX, AWAITING HIS CONFIRMATION**: most
  writers store `company_id` NULL and the stamp is inside the hash, so it is never back-filled. The timeline's company
  filter reads NULL as "this company" (only for a company that exists). Found in the Phase 10 walk: 85 of 109 entries
  were hidden from the Audit log. Leans on Decision 6 (one company per install), whose guard is NOT built yet.
- **S49-3 (11 Dec) — INDIAN-STYLE LINE GRID + CUSTOM FIELDS, his answers**: grid = # | Particulars | Qty | Rate |
  Total (qty×rate) | [Discount] | [GST] | Net total; Particulars = item OR free text in one box. Discount per line,
  typed as % or ₹ (switch); Discount, GST and custom columns switched on per invoice via a "Columns" button (GST
  shows once a GST type is picked). Custom fields BOTH invoice-level (gear) AND as line columns; first slice =
  invoices + bills; all five types; columns drag-resizable, width remembered on this PC, double-click resets.
  Plan before code: `plan/Frontend - Line grid, line discount and custom fields (11 Dec 2026).md`.
- **S49-4 (11 Dec) — BANK REVIEW: ONE PICKER FOR CUSTOMER, SUPPLIER OR ACCOUNT** (his words: "Replace this
  vendor/customer name or accounts"): a customer/supplier pick pays their open invoices/bills **oldest first** (same
  business); money **more than they owe is refused for now** ("Why not to keep it like QBO exact? Refuse for now":
  QBO keeps it as an unapplied credit, which needs an advances slice); **Payee column removed**. Plan:
  `plan/Frontend - Bank review party picker (11 Dec 2026).md`.
- **S49-5 (11 Dec) — FOUR COMMITS APPROVED** ("Yes, commit all four"): c6e96a5 theme, 53ffd56 backend 10.0c + audit
  fix, fa8721e Phase 10 screens, f8a27c7 line-grid errors. Not pushed.
- **S49-6 (11 Dec) — PICKER BUILT ("Approve, build it"); HIS LOOK FIXES:** column named **"Supplier/Customer"** (his
  words: "Name it Supplier/Customer"); table "tabular, like QBO with alternative row colors" = line between columns +
  every second row shaded (`bg-bg`); server errors never shown raw (plain message, 2 lines max). My calls, taken at the
  plan's recommendation: I wrote the small read-only server route; customers only on money in, suppliers only on money
  out; a rule pre-filling a customer is LATER (rules store an account only).
- **S49-7 (11 Dec) — TOP-BAR DATE PILL REMOVED** ("Remove this, not needed"): "31/10/2025 · FY 2025-26" chip gone from
  the top bar; today's date stays in Settings → Today's date. `fyLabel` kept (tested, reusable).
- **S50-1 (12 Dec) — PHASE 9 REPORTS RESUMES ON QBO; APPFOLIO IGNORED FOR NOW** ("Use QBO, draft plan - ignore
  appfolio for now!"). Supersedes S48-1's hold and S45-2's AppFolio study. Plan: `plan/Frontend - Phase 9 Reports build
  plan (12 Dec 2026).md` (P9-Q1..Q7 open). The QBO sample company showed a captcha, which was not passed: the existing qbo-review notes are used.
- **S50-2 (12 Dec) — PHASE 9 PLAN APPROVED** ("Yes to all seven"): P9-Q1..Q7 as recommended. Work goes to background
  workers; the main session stays free for his reviews.
- **S50-3 (12 Dec) — INVOICE LIST: ONE ACTION BUTTON** ("Push all this into action button only"; picked "One icon
  button"): the green text link (Receive payment / Continue editing / View) moves into the row menu as its bold first
  item; one ⋯ icon button per row. Other lists with the same pattern: his call. Then: **vertical ⋮ dots** (his words: "Make vertical 3 dots").
- **S50-4 (12 Dec) — A DATE TYPED WITHOUT A YEAR TAKES THIS CALENDAR YEAR** ("always catch 26 when no year is
  mentioned"): 3112 / 31/12 → 31/12/2026 from the PC clock, not the app's settable "today" (which only T and M follow).
  Shortcuts DDMM, DDMMYY, DDMMYYYY, D/M already worked; error now reads "Enter a date like 22/10/26, or just 2210."
- **S50-5 (12 Dec) — Cash | Accrual switch restyled** ("proper spacing and padding"): sized to its buttons, 36px, sunken track.
- **S50-6 (12 Dec) — P9-Q7 CHANGED: QBO's FULL CUSTOMIZE PANEL IS IN PHASE 9** ("we need have all those, those all
  options sits under Customize"). Plan section to be written from QBO + `context/design/QBO report customize - observed 18 Nov 2026.md`.
- **S50-7 (12 Dec) — STAR GREEN + POP; TOP BAR LIKE QBO; REPORT TOOLBAR ICONS.** Favourite star green with a one-time
  pop (reduced motion respected). Business switcher moved to the top bar's left, transparent; search shorter and centred.
  Report toolbar: Refresh · Email · Message (both "Coming soon") · Print · Export icons.
- **S50-8 (12 Dec) — 9.8 CUSTOMIZE ANSWERS:** C-Q1 order a → b → c, **"keep checking if any part from backend is missing
  or not, and we just not build on frontend"**: before every frontend slice, list the server gaps first, and never fake a
  missing server part in the browser. C-Q2 statements get everything (recommended) · C-Q3 calculated fields after
  Phase 12 · C-Q4 Save As yes, no logo tick yet, ÷1000/rounding with a "Figures rounded" footer.
- **S50-9 (12 Dec) — NEW PHASE 14 "DOCUMENT LAYOUTS"** ("Add a new phase for deciding the layouts of Documents like
  invoices, quotes and all other such documents, just like QBO or like appfolio, that appears when their doc is exported
  either in PDF or in excel any format"): QBO "Custom form styles" model; master plan row 14. Planned after Phase 9; its
  own plan, approved by him before code. Note: logo/GSTIN fields wait with GST (S44-1) unless he lifts that for layouts.
- **S50-10 (12 Dec) — BARCODE SCAN + OCR UPLOAD go in PHASE 13** ("Add the barcode scan and OCR upload part in the
  phase 13"): server parts exist (`/items/by-barcode`, R15 `/bills/scan` + `/save`); screens only. Master plan row 13.
- **S50-11 (12 Dec) — LINE GRID Q2 ANSWERED: book sales NET of the line discount** ("Yes this way! Can we mould it to
  allow both way?"): net = default (Indian practice); offer gross + "Discount Allowed" as a ONE company-level setting
  (not per invoice, so reports stay comparable), changeable only for future documents. Line grid Q1, Q3–Q5 still open.
- **S50-12 (12 Dec) — WORK AREA WHITE** ("let the working space or working form on any page be white"): top bar + page
  area = `bg-surface` (white); the sidebar keeps grey-green `--bg` as the frame. Sticky page headers follow (white).
  **REVERTED same day** ("You made it whole white, please reverse that to original"): grey-green `--bg` stays. Next
  session ASK what he meant (likely only the input boxes white, they are `bg-transparent` today) before any change.
- **S51-9 (12 Dec) — PHASE 11 PLAN APPROVED** ("Yes to all seven"): P11-Q1..Q7 as recommended (4 tiles + Needs
  attention + Profit card, no chart; Home = landing; fresh company = 3 first steps; exact figures; dead menu entries greyed).
- **S53-1 (13 Dec) — HOME OVERDUE 5,000 ACCEPTED** ("Accept 5,000"): on the screen path the invoice form's default
  "Due on receipt" makes INV-004 (22/10) 9 days overdue on 31/10; plan §4 Home = overdue 5,000 (the API seed sends no
  due date, which never counts as overdue). The storyline keeps the form default.
- **S53-2 (13 Dec) — NO LONG EXPLAINER TEXT** (his words: "Either we remove them or replace them with either any kind of
  error message or another message that occurs or appears after any action has been taken by the user… keep it generic"):
  standing subtitles, hints and banners that explain a screen go; short messages appear only after an action (error,
  toast, confirm). Sweep list from the S53 walk awaits his item-by-item OK (confirm-dialog text and real warnings asked).
- **S53-3 (13 Dec) — S53 WALK FIXES APPROVED** ("Approve as proposed"): frontend snags + S53-2 sweep built on `Prototype`.
  SERVER items go to the backend list, never faked in the browser: (a) journal memos name things — "Cash to HDFC Current",
  "Receipt from Raman Books", DD/MM/YY — not codes, UUIDs or ISO dates (seen in reconcile, register, reports); (b) opening
  stock "Recorded on" and a cancelled payment's status carry the books' date, not the PC's (13/12/26); (c) bill GST error
  "A taxable purchase requires a positive tax rate." in plain words. Left as is: generic "Bank" account, account codes on
  add, no starter expense categories, no payee on split bank lines (his calls if he wants them).
- **S54-1 (13 Dec) — STANDING ORDER TO THE MERGE AND E2E TESTING, FOR EVERY SESSION** ("Your order - but mark this order
  for all the upcoming sessions"; replaces his first ask to clear gaps + SMTP before the merge). Steps, in order:
  (1) clean-up of 4 stray `.xlsx` — DONE S54 (Recycle Bin); (2) Phase 12.3 October storyline + 12.4 Playwright in the
  gates — the measure for the merge; (3) read the backend folder (outside this repo: ASK his OK first) — unpushed work,
  migration numbers (v43–v46 reserved there, S45-5); (4) tidy the uncommitted files here (his call per file) and decide
  the design branch `claude/brand-design`; (5) merge frontend + backend on a NEW branch (his OK for the branch), then
  every gate + October storyline; (6) close gaps 4, 5, 9 (pdf-check `display`, BS columns A = L + E, doc links beyond Oct);
  (7) SMTP email OTP password recovery (S37-2) as its own small slice — sender + app password from him, never stored by me;
  (8) end-to-end testing with him. Gaps 1, 2, 3, 6, 8 (P&L by party, by item, Cash Flow columns, PDF > 12 months,
  documentType in exports) = his call, now or after the MVP; gap 7 (paper print) = his hand check. 12.5 TST, mobile/tablet
  (S52-2) and his walkthrough follow after step 8 unless he re-orders. Why: work done on one side before the merge adds
  conflicts; the October storyline proves the merged app against his figures.
- **S54-2 (13 Dec) — NO MERGE: `Prototype` IS THE ONE MVP LINE; SHIP TO `main` WHEN READY** (his words: "the whole MVP will
  be designed over here only, along with the back end and the front end, and full MVP will be developed on this branch
  only. And as things gets ready, and as things that gets decided, we will push it to the main for production"). REVISES
  S54-1: the frontend/backend merge (steps 3–5) is dropped. The backend has lived on `Prototype` since S46-4;
  `origin/autonomous/book-buddha-finish` (6 commits, 5 Dec) and `Desktop\Book Buddha` (v42) are retired and left untouched.
  Their one code change, B1/B2 invoice list amounts, was rebuilt here (S42-2); its batching (5,000 invoices 16 s → 0.26 s)
  is to be checked against ours. Read S54 (his OK): no unsent commits there; S35-1..6 rulings and the per-business stock
  plan existed only uncommitted there and are now carried in (above, and `plan/`). Shipping to `main` later first needs
  hard rule 3 and the main-branch git hooks changed, on his OK at that time. Revised order (HOT): 12.3/12.4 → tidy
  uncommitted files + bring the design branch's sign-in into `Prototype` once he approves it → invoice-list speed check →
  gaps 4, 5, 9 → SMTP OTP recovery → e2e testing with him → ship to `main` when he says. Per-business stock (S35-1,
  unbuilt) = his call on when.
- **S54-3 (13 Dec) — PER-BUSINESS STOCK, Q1: REFUSE THE SALE** ("Refuse the sale"): a business selling an item it holds
  no stock of is refused, with a message naming who holds it (stock plan §2). No stock transfer between businesses
  (slice 3 dropped). He chose to start with the stock build plan (plan §0 revision S54); Q2–Q7 still open.
- **S55 (14 Dec) — MAGAZINES BUILT (036f104, 8f925a1, 3b0c4a0, 46dac58); rulings made for him, each his to overturn:**
  S55-1 commit/push without asking, this session only ("do not wait for my approval only for this session").
  S55-2 a challan is numbered at create (invoice parity); draft challans can't be cancelled or deleted.
  S55-3 report "effective on as-of": posted ≤ as-of and not reversed ≤ as-of (challans `cancelled_on`; invoices/CNs their
  reversal date) — reversals are dated the cancel day. S55-4 a challan dated before its invoice is reported as an orphan,
  not refused. S55-5 a renewal (subscription) invoice MAY settle OTHER invoices' lines, never its own; item-line credit
  notes against a subscription invoice refused; a credit note settles only lines of its own invoice (server rule).
  S55-6 CASH basis: challan income/COGS recognised on the challan date (MONEY_VOUCHER pattern), even if the invoice is
  unpaid; cash "gross sales" still counts invoice cash. S55-7 report default status = All (Σ Balance ties to Unearned).
  S55-8 table reports show all 18 columns (no picker). **His answers (14 Dec):** S55-9 opening balances to Unearned
  Revenue are allowed ("It okay to post opening balance"; no manual JE exists) → report shows an "Opening balance – not
  linked to a subscription" row so Σ still ties (built 2ce6934; Magazine cell shows the business name — my call). S55-6, S55-7, S55-8 agreed. B-1/B-2 brand step agreed. CR roadmap after magazines. CR-26 report redesign stacked (later).
  **S56-1 (14 Dec)** B-1 brand cherry-pick SKIPPED (his pick): the draft brand files are still on disk and differ from
  76629e3 (only the logo png is identical); the hook blocks me from discarding them — he clears them first.
  **S56-2 (14 Dec) — MANUAL JOURNAL ENTRIES INTO V1** ("to make it a proper accounting SaaS"). His rulings: works "the same
  way it works on QBO! respecting the scope of this app" → Receivables/Payables lines need a customer/supplier and act as
  their open items; Inventory allowed value-only with a "Not linked to stock" row (his "B"); "Edit allowed but never
  deleting allowed, reversal allowed too" (edit = reversal + repost under the same number underneath, my build call);
  recurring JEs yes ("Need 1 only"), JE import later; approach A = own Journal entry document. "Do not build anything" —
  brainstorm all items, present every spec + plan together. Spec: `plan/Spec - Manual journal entries (14 Dec 2026).md`.
  **S56-3 recon facts (for the V1 specs):** one ADMIN only (`auth_users.role` CHECK 'ADMIN', no role checks anywhere);
  audit actor = user id per request (good for per-user history); API binds 127.0.0.1 and does NOT serve the web build
  (Vite does), no TLS, no CORS; SQLite no WAL/busy_timeout; no invoice print route; invoice editor has no barcode box
  (`GET /items/by-barcode` exists). Layout: drawer under 1024 px already, Playwright 1280×800 only, editor grid min 860 px,
  invoice table ~956 px, design-system.md §9 says phone not in docs. Bank import = CSV/XLSX/JSON only, 3 amount
  layouts, fingerprint dedupe; OCR = liteparse + OCRia-nano (text layer first, all-or-nothing OCR, 5 pages max), text
  only (no word boxes used), Tesseract eng+guj second read; no PDF password handling. OPEN Q (item 1, asked twice): where
  is the PC during a fair, and how does the tablet connect — decides LAN vs internet/offline-sync.
  **S55-10 (14 Dec) — THREE V2 ITEMS MOVE INTO V1** ("we need them in V1"): (1) invoicing-only users on other devices
  (tablet at a fair, over the LAN) + roles; (2) tablet and phone layouts; (3) bank statement import from PDF with OCR.
  Supersedes S51-10 and PRD §2/§16 "v2" for these three. Brainstorm → spec → plan in a NEW session (his choice); not started.
  Recon so far: server listens on 127.0.0.1 only (src/api/main.ts:8); bank import = src/banking/statement-import.ts;
  bill OCR engine src/ocr (R15) is the likely base for PDF statements.
- **S54-4..S54-9 (13 Dec) — MAGAZINE SUBSCRIPTIONS, CHALLANS, RECONCILIATION REPORT** (brainstorm; spec
  `plan/Spec - Magazine subscriptions, challans and reconciliation (13 Dec 2026).md`). Supersedes the deferral in S1-5/S46-2.
  **S54-4** price lives on the item only, same for all customers ("price change is effected in stock master or inventory
  list only"); dated price list, several changes a year; item gets an issue frequency ("We need this definitely").
  **S54-5** accounting per PRD §5.9: subscription invoice → Unearned Revenue, challan moves its share to Sales ("I meant as
  PRD only" — booking the whole period as a sale up front "is not appropriate"). **S54-6** a challan posts at the price in
  effect on its date ("Use the latest effective price always"); the challan is the printable delivery note. **S54-7** the
  reconciliation is a read-only report in Reports, true on any date ("if opened any time, it reveals the truth"); the app
  assumes nothing about delivery. **S54-8** settlement stays generic — credit note, new invoice, a line on next period's
  invoice, or a discount ("try to keep it generic"); settlement lines post to Unearned Revenue, not Sales (my proposal, in
  spec §6.4, for his check). **S54-9** calendar (frequency) + challans together ("A is needed and maybe B too");
  multi-invoice challans ignored for now. Build: one new session, backend → API → frontend.
- **S52-2 (13 Dec) — ORDER BEFORE HIS WALKTHROUGH** (his words: "I'll first take with the walkthrough is changes that I
  want, but before that merging the frontend and backend both will take place and other things too, like mobile version or
  tab version"): his walkthrough (Phases 9/11 walks + the changes he wants) comes AFTER (a) merging the frontend and backend
  work together and (b) other things such as a mobile and a tablet version. OPEN: confirm the mobile/tablet version is now in
  scope before the MVP walkthrough — it differs from S51-10 (other-device invoicing after the MVP). Phase 12 resumes first (his pause).
- **S52-1 (13 Dec) — PHASE 12 PROOF PLAN APPROVED** ("Yes, as recommended"; plan file 13 Dec): Phase 12 runs BEFORE 13 and
  14 · build the 2 missing screens G1 (receive a customer's opening balance) + G2 (pay a supplier's opening balance) inside
  Phase 12, as "Receive payment" / "Pay" on the party's row in Opening balances · the October storyline (Playwright) runs before
  every push and at each phase end, not every commit · fixes from his Phase 9/11 walks update the test in the same commit ·
  TST = his hand walk; accounting corners automated only if he asks.
- **S51-10 (12 Dec) — OTHER-DEVICE INVOICING STAYS PHASE 2, AFTER THE MVP** ("Yes, after the MVP"): invoicing-only users on
  phones/tablets over the LAN (DD §2.4) are not pulled into Phases 11–14; PC layouts only until then.
- **S45 (10 Dec) — PHASE 7 BANK, frontend session.**
  - S45-1 **Fairs = QBO's Projects feature** (his words: "Fairs = QBO Projects feature"): model and screens follow QBO Projects.
  - S45-2 **Reports: study AppFolio** for report screen presentation and navigation ("their navigation too"); not yet done.
  - S45-3 **Phase 7 plan approved** ("Approve all six"): P7-Q1 Banking sidebar group · Q2 card figures, no "bank says" ·
    Q3 QBO's inline review row (changed from side panel) · Q4 one 36 px register row, no in-place edit · Q5 receipt/
    payment voucher words and layout · Q6 server split/match difference (built as 7.0b). QBO study → lessons 1–14 in the plan.
  - S45-4 **May check the QBO sample company** before each screen (view and navigation), note it in qbo-review, then build.
  - S45-5 **Migration v47** = attachments on VOUCHER + INTERNAL_TRANSFER (7.8). He chose v47 ("v47 (Recommended)");
    v43–v46 stay reserved for the other checkout / slice 3; the runner applies missing versions by set, so gaps are safe.
  - S45-6 **Gmail SMTP email module: LATER** ("Add this as a task for now and we'll deal with it later!"). Not built.
  - S45-7 On acceptance status in the S45 walkthrough he said "almost accepted by me!" (no slice named; not a sign-off).
  - Lesson: design spacing tokens are ds-1/2/3/4/6/8 only; an unknown one (ds-5) silently gives no gap — grep for it.

- **S28-3 (2026-12-02) — FRONTEND SKILLS INSTALLED ("Yes, install all three"), after the repos were read:**
  `ui-ux-pro-max` (nextlevelbuilder, MIT, latest: 141 UX rules) and `impeccable` 4.13.0 (pbakaus, Apache-2.0) copied
  into `.claude/skills/` (untracked, not committed). Impeccable WITHOUT its hooks and with the engine launcher
  (`scripts/impeccable`, `.cmd`) REMOVED, so nothing auto-runs or downloads; never run its `init`/`document` (they
  write PRODUCT.md/DESIGN.md). `unslop@heydamir` plugin (CC BY 4.0, no hooks) at `--scope local` (marketplace added in
  user settings; `.claude/settings.local.json` changed — never stage it). Unslop is VISUAL, not wording: the Words
  step uses `design:ux-copy`. The older app-installed `ui-ux-pro-max:ui-ux-pro-max` plugin stays; use the project one.
- **S28-2 (2026-12-02) — HIS RULE: DHRUV IS THE ONLY DECISION-MAKER** ("remove it! Dhruv is the only one taking
  decisions"). Never park a call with Puneet/Manish or anyone else; every open point goes to him with a rec (and the
  statutory source for tax). The three "ask Puneet/Manish" notes in this file now read as pending with Dhruv.
- **S28-1 (2026-12-02) — HIS REVIEW OF BATCHES B–F, ALL 18 CARDS RULED** (page
  https://claude.ai/code/artifact/2d35ab7a-efcc-4b15-9680-06d2e1f6ba10, `views` store + chat; notes stand where a
  button did not save). **OK as built:** B2, C1, C2, C4, C6, C7, D1, D2, E1, F2 (calls C2-F1, C6-F1, D1-F1, D2-F1, F2-F1,
  F2-F2 agreed = keep). **Changes to build (nothing built yet):**
  (1) **B1-F1** old entry before opening date AND in a past month → ONE confirmation with TWO separate checkboxes (engine
  keeps both confirms). (2) **B3-F1** keep minus line; **B3-F2** after an undo the screen offers "Apply credit now".
  (3) **B4-F1** opening supplier credit usable on expenses on credit too (after slice 3); **B4-F2** Supplier Balance
  Detail report with the frontend reports. (4) **Overpayments, customer AND supplier** (his wording on B4: real ₹5,500
  bank payment on a ₹5,000 balance → ₹5,000 settles, ₹500 becomes supplier credit, at bank categorisation or later;
  customer side the same, extra = customer credit for future use or refund, as QBO): allow, but SHOW the excess and ask
  before saving it as credit (typo guard). Goes into Batch A's credit work (slice 3/4 plan). Excess is a liability
  (Customer Credits / asset Supplier Credits), never income; cash basis counts it when applied. **GST:** advance for
  goods — GST deferred; advance for taxable services — GST due on receipt (GST Council FAQ; CGST s.13) → the app must
  tell a service advance apart from an ordinary unapplied credit (design in the slice plan, for his OK).
  (5) **C3:** F1 keep, F3 keep; **F2 ruled:** discounts reduce line values before GST; freight is an added charge
  included in taxable value (CGST s.15); keep pro-rata spread. Checked 2 Dec: `computeTaxBreakdown` (engine.ts) already
  does this (taxable = subtotal − discount + extra charge; extra charge never negative) → **C3 accepted, no change.**
  (6) **C5-F1** reason REQUIRED to reopen a locked FY; **C5-F2** any user for v1, owner-only with Phase 2 roles.
  (7) **D3-F1** before a PDF download, warn if any text will print as "?" and let him continue or cancel. NOT part of
  D3, separate future decisions: more OCR models for Hindi/Gujarati (R15; PaddleOCR shortlisted S22-C, install needs
  his yes) · barcode use when bill OCR fails (a scan only finds items already saved with that code) · Hindi/Gujarati
  screen language (never decided; frontend question). (8) **E2-F1** warn on a bad ISBN-10 check digit, allow saving;
  **E2-F2** upper-case in-house codes at save and scan, keep stripping hyphens; one-time conversion of existing codes,
  FIRST list codes that would collide after upper-casing / hyphen removal and have him resolve them, then update.
  (9) **F1-F1** verify the audit chain automatically at start-up and after a restore; on failure a clear warning naming
  the first broken event; **F1-F2** keep unkeyed hash for v1, print the latest fingerprint on backups / month-end.
- **S27-1 (2026-12-01) — HIS RULING: ORDER SET ASIDE, START THE FRONTEND BUILD** ("Setting the order and then
  starting the build"): overrides S17-1 BUILD → REVIEW → TESTS and S19-2's pause for the frontend. Batch A slices
  3–4, his review of B–F (review page https://claude.ai/artifact/6ao8sVVM9TGwMHG2MD23xj, verdicts in its `views`
  store) and TST stay open in parallel. Frontend goes through brainstorming → design doc → plan first.

- **S26-12 (2026-12-01) — SLICE 3 PLAN DRAFTED, AWAITING HIS OK** (`plan/A2-A3 Slice 3 - Party-level notes and
  discounts build plan (1 Dec 2026).md`; advisor-reviewed). Open for him: **Q1** yes to delete the FIX-3b tests
  (`fix3b-settlement-discount.test.ts` whole, 9; `bill-discount.test.ts` "S17-7 Q2" block, 2); **Q2** PR- → DN-
  literals in 19 test files (labels only, incl. 2 October files). 13 orchestrator calls listed for him to overrule.
- **S26-11 (2026-12-01) — OCTOBER STEP CHANGE FOR HIS REVIEW (end figure unchanged):** slice 2 Task 4 (design call
  7) adds CN-001's two rows to Sunrise's statement: `october.e2e.test.ts` ~553 rows now INV-004 +5,000, CN-001
  CREDIT_NOTE −1,000, CN-001 CREDIT_NOTE_REFUND +1,000; closing still 5,000. Updated by the orchestrator under
  S26-4 Q3 ("re-done with the same end figures"); revert = restore the one-row list if he disagrees.
- **S26-10 (2026-12-01) — SLICE 2 TASK 3: one guard beyond the plan, KEPT (orchestrator):** in the cash-basis walk a
  note on a paid-at-once document with `refundable_paise` 0 (a note made before slice 2, which credited Cash) keeps
  the old per-entry path. Checked safe: a cancelled note keeps its `refundable_paise` and stays held, so a cancel
  never moves a reported month; tests `cancelled note never refunded` / `refund and note both cancelled later`.

- **S26-9 (2026-12-01) — SLICE 1 COMMITTED LOCALLY, NOT PUSHED** (his pick, rec): slice 2 edits the same files, so
  slice 1's four commits go in first to keep the two apart; his slice 1 review is then `git show` of those commits.
  He also said "Pause this commit … I'll review everything later" — review stays pending; push waits for his yes.
- **S26-8 (2026-12-01) — IMPORTED CASH-SALE NOTES: "Refund account" import column goes in SLICE 3's import work**
  (his words). Until then an imported note on a cash sale leaves its credit open in Customer Credits until a refund
  is recorded. No purchase-return import exists.
- **S26-7 (2026-12-01) — SLICE 2 PLAN APPROVED with calls 1–4** (`plan/A2-A3 Slice 2 - Paid-at-once notes and counter
  refund build plan (1 Dec 2026).md`): (1) cash basis — a cash-sale note counts when the money goes back / credit is
  used, not on the note date (design §6.7, call 8; same-day counter return = same figures); (2) cash-sale credit may
  be used on a later credit invoice; (3) "Return and refund now" only on paid-at-once documents; (4) refund account
  always picked (S21-2). October end figures must not move; only event 17's steps change (S26-4 Q3). Also: he
  approved updating 6 statement tests to option (a) (hand example closing 15,000 → 14,000 = Receivables 15,000 −
  Customer Credits 1,000; supplier PB-sc return −2,000 → −5,000, closing 0 → −3,000).

- **S26-6 (2026-12-01) — A2+A3 DESIGN DOC APPROVED ("Consider approved and go ahead"):**
  `plan/A2-A3 - Refunds and notes design (1 Dec 2026).md`. Next: build plan (slice by slice), then build slice 1.
- **S26-5 (2026-12-01) — RULED: (a) ONE SERIES + an optional GST note number** ("One series but also an optional
  field to enter any GST credit note number written on that GST document so more feasibility for the user"):
  every credit / debit note gets an optional free-text **GST note number** (e.g. the supplier's own GST credit
  note number on a debit note, or a separate GST document number); shown and searchable, carried in import /
  export; never used for the app's own CN- / DN- numbering. Question as put (builder check of the
  A2+A3 design doc. A "no GST change" discount note is a commercial credit note (not a s.34 GST note); a rated
  one is a GST note. Options: (a) **one CN- / DN- series for both (rec)** — simplest; the app has no GSTR-1
  report yet, and "GST on sales" reads Output GST lines only, so no-GST notes never touch GST figures; revisit when
  a GST return export is built (CA question then); (b) separate series (e.g. CN- for GST notes, CCN- for
  commercial) — cleaner GSTR-1 serial ranges later, but a note mixing both kinds of line must be split.
- **S26-4 (2026-12-01) — A2+A3 BUILD SHAPE: ALL FOUR RECS ACCEPTED ("Agreed, go on with the design part!"):**
  Q1 one counter action · Q2 Debit note DN-001/25-26 · Q3 accepted figures re-done (same end figures) · Q4 four
  slices in the order below. Design doc: `plan/A2-A3 - Refunds and notes design (1 Dec 2026).md`. Recon (Sonnet fact sheet,
  key lines re-read by orchestrator). **Facts that drive the design:** `credit_notes.invoice_id` and
  `purchase_returns.bill_id` are NOT NULL (schema.ts:85, purchase-returns-schema.ts:28); notes carry no
  business / fair / tax type of their own (all from the document); note lines are items or free text, no account.
  A CASH invoice's note credits Cash/Bank itself (repository.ts:2924-2931) — October e2e event 17 (CN-001 on
  INV-002) relies on it. **Today's customer statement is in effect option (b):** the CREDIT_NOTE row carries only
  the receivable part, the Customer Credits part and refunds are not rows, CREDIT_APPLIED lowers the balance,
  credit is reported beside it (`unappliedCreditPaise`, reports-customers.ts:99-230); supplier statement likewise
  (repository.ts:7604-7684). The opening-credit rows (FIX-3c/S22-3) ALREADY follow (a) — the model to copy.
  No cancel exists for any refund (4 kinds); no undo for `applyCreditNote`; supplier return credit can only be
  refunded, never used on a bill. Bank match: IN→invoices, OUT→bills only; link_kind CHECK has no refund kind
  (statement-lines-schema.ts:60). FIX-3b discount: recordPayment / recordSupplierPayment options, cash-basis
  walk, statements, API; no UI, no import column; tests fix3b (9), migration-v37 (3), bill-discount S17-7 Q2.
  **Approach — one sensible shape (orchestrator's call):** extend the EXISTING note / return documents rather than
  add a parallel "adjustment note" (a second kind of note would break S26-2 (3) "one note, user picks the line").
  Table-rebuild migrations: invoice / bill link nullable; note gets customer/supplier, business, fair (optional),
  tax type; a line is an ITEM line (return: stock + quantity cap, needs the linked document for lot cost) or an
  ACCOUNT line (Discount Allowed / Discount Received / other, GST "no change" default or a rate). An unlinked
  note = account lines only. Statement moves to (a) by copying the opening-credit row pattern (note at full
  amount, refund row, credit-applied rows net to nil). New: cancel for all 4 refund kinds, undo for credit use,
  use of supplier note credit on a bill / expense (+undo), bank link kinds CUSTOMER_REFUND / SUPPLIER_REFUND.
  FIX-3b options removed; accounts DISCOUNT_ALLOWED / PURCHASE_DISCOUNT stay (used by account lines).
  **Questions to him:** (Q1) counter return on a cash sale — rec ONE action "Return and refund now" that makes
  the note AND the refund (two documents, two rows, same date) vs two separate steps. (Q2) supplier document name
  — rec rename to **Debit note, DN-001/25-26** (it now carries discounts, not just returns; touches S17-4
  numbering he accepted) vs keep "Purchase return PR-001". (Q3) accepted figures — October e2e event 17 gains an
  explicit same-day refund step (end figures expected unchanged) and the Testing.md bill-discount row "980 + 20
  settlement" is re-done as payment 980 + debit note 20 (same end figures: payables 0, Discount Received 20);
  needs his explicit OK (ACCEPTANCE red = STOP). (Q4) four slices in order: (1) cancel-refund + refund rows +
  statement (a); (2) paid-at-once note → Customer Credits + counter action; (3) party-level notes with account
  lines, FIX-3b removed, supplier credit use; (4) bank-line refunds. Each with its own hand-check figures.

- **S26-3 (2026-12-01) — A3 RECOMMENDATIONS ACCEPTED ("Accepted"):** supplier side = a **debit note** (mirror
  of the customer credit note; the built "remainder: DISCOUNT" option on payments gives way too). D5 = each note
  line carries its GST choice, **default "no GST change"** (commercial credit note); a GST rate only for a true
  GST credit note. A3 is now fully ruled (S26-2 + S26-3). **His standing ask:** once the frontend exists, test
  and inspect EVERY such accounting / bookkeeping corner through the screens (list kept in Testing.md, "Frontend
  accounting corners"). **Balance Sheet check (run S26, scratch script, not in repo):** paid INV 1,000 + CN 300
  → Assets Cash 1,000 · Liabilities **CUSTOMER_CREDITS 300** · balanced; + unpaid INV-2 1,000 → Receivables
  1,000 AND Customer Credits 300 shown GROSS (not netted); credit applied → Receivables 700, credits nil.
  So a customer in credit is already a liability (correct); SUPPLIER_CREDITS is the asset mirror (code read).
- **S26-2 (2026-12-01) — A3 DISCOUNTS: HIS DIRECTION "go the QBO way" (part open; nothing built):** compared
  with QBO (no discount field on Receive Payment; discount = a credit memo with a Discount line, applied with
  the payment; vendor credit on the supplier side). His rulings: (1) a settlement discount is a **credit note**
  (customer) raised for the gap and applied with the receipt — the built "remainder: DISCOUNT" option on a
  receipt (FIX-3b, v37) gives way to this; a short receipt is simply a part payment, the rest stays owed.
  (2) A credit / debit note is raised **against the customer / supplier**; linking it to an invoice / bill is
  **optional**, the user's choice. (3) The **user picks what each note line is** (a discount, a return, ...)
  and the account follows from it. (4) Statement: the receipt and the note are two documents, so **two rows**
  (this settles D6). (5) **Cancel each separately** — cancelling the receipt leaves the note, and vice versa.
  Verified gap today: `saveCreditNote` (repository.ts ~2862) REQUIRES a finalized invoice and item lines; a
  purchase return REQUIRES a bill — (2) and (3) are real builds. **Example (customer):** INV ₹1,000; receipt
  ₹980 → Dr Bank 980 / Cr Receivables 980 (₹20 still owed); credit note "Discount" ₹20, no GST change →
  Dr Discount Allowed 20 / Cr Receivables 20 → owed nil. Statement: INV 1,000 Dr · Receipt 980 Cr (bal 20 Dr)
  · CN 20 Cr (bal 0). Same ledger result as the built one-entry version; now two documents. **Open, put to
  him with recommendations:** supplier side — debit note (mirror of the customer side, rec) vs keep the
  built remainder option; D5 — GST on a discount line: rec default "no GST change" (a commercial / financial
  credit note, normal Indian practice), user may pick the GST rate only for a GST credit note (s.34 CGST;
  s.15(3)(b): discount agreed before the sale and linked to the invoices).
- **S26-1 (2026-12-01) — A2 STATEMENT BALANCE: OPTION (a) CHOSEN ("Then let's go with it"):** ONE running
  balance on the customer / supplier statement. The credit note / return shows at its FULL amount, so the
  balance may go **below zero** (the party is in credit); the refund is its own row and brings it back. Same as
  QBO (credit memo + refund cheque as separate rows, negative balance while the credit is open) and Tally.
  Applies to "paid at once" sales and bills too: the note never touches Cash/Bank itself (his S25-2 point 2).
  **Worked example (customer Ramesh, GST left out for clarity):**
  | Date | Row | Entry | Dr | Cr | Balance |
  |---|---|---|---|---|---|
  | 1 Dec | Invoice INV-001 | Dr Receivables / Cr Sales | 1,000 | | 1,000 Dr (owes us) |
  | 5 Dec | Receipt (bank) | Dr Bank / Cr Receivables | | 1,000 | 0 |
  | 10 Dec | Credit note CN-001 (books returned) | Dr Sales / Cr Customer Credits (nothing owed, so all to credits) | | 300 | **300 Cr (in credit)** |
  | 12 Dec | Refund (bank) | Dr Customer Credits / Cr Bank | 300 | | 0 |
  Without the refund, the 300 Cr stays and can instead be applied to his next invoice (Dr Customer Credits / Cr
  Receivables). (Entries corrected S26: the app has no Sales Returns account; a note on a paid invoice goes to
  Customer Credits, verified by a run.) **Supplier mirror:** bill ₹2,000 paid → return ₹500 (Dr Supplier Credits /
  Cr Inventory) → supplier shows **500 Dr (owes us)** → refund received (Dr Bank / Cr Supplier Credits) → 0 (today
  the supplier statement shows no supplier credit at all; this fixes it). Next for A2: approaches → short
  design doc → his OK → plan → build (bank-line "Customer / Supplier refund", cancel-refund D4).

- **S25-2 (2026-11-30) — OPEN: A2 REFUNDS REFRAMED BY HIM (brainstorm, nothing built):** his three changes (his note
  said "E-2", taken as A2): (1) from an imported bank line choose "Customer refund" / "Supplier refund", link it to an
  existing credit note / return OR create note + refund in the same flow, matched so never posted twice; (2) cash
  changing hands = its own refund/receipt linked to the note — a note alone never implies money moved; (3) note and
  refund as SEPARATE rows on the customer / supplier statement. Recon (verified): bank matchDocuments
  (banking/review-queue.ts ~l.610) matches IN→open invoices, OUT→open bills only; link_kind CHECK has no refund kind
  (needs a table-rebuild migration); a refund is linkable today only as EXISTING (link-only). Point 2 is already true
  for credit sales but NOT for a "paid at once" invoice/bill: the note/return posts straight to Cash/Bank (settlement
  account, repository.ts ~2573/2579) — his rule changes that. Statements: CREDIT_NOTE / RETURN rows carry only the
  receivable/payable part; refunds are not rows; supplier statement shows no supplier credit at all. Undo of a bank
  refund match NEEDS cancel-refund (D4, absent: repository.ts ~3280) — D4 folds into this. **Question put to him,
  unanswered:** statement balance once refunds are rows — (a) ONE running balance, full note amount, may go below zero
  (party in credit), refund row brings it back (Tally-style; Claude's pick) or (b) balance = only what they owe,
  refunds as info rows, credit shown beside it. Next after his answer: cash-sale note behaviour, then approaches → short
  design doc → his approval → plan → build.
- **S25-1 (2026-11-30) — HIS REVIEW, BATCH A1 NUMBERING ACCEPTED ("A1 accepted and agreed"):** with the three
  recommended fixes: (D1) editing / finalising an issued, cancelled or quotation document answers a plain 400
  message, never "Internal server error"; (D2) a draft or quotation re-dated into another FY takes that year's next
  number (app-format numbers only; the old number is not reused); (D3) converting a quotation dates the invoice on the
  conversion day ("today"), payment terms (days to due date) kept. Abandoned-draft gaps stay as S17-8 ruled.
  Batch F added by him: R6 audit log + 7d/8c cash-basis figures get their own review.
- **S24-1 (2026-11-28) — R15 OCR: ENGINE + PLAN RULINGS ("Go on with the rest"):** trial on 9 bills (his Prajapati
  2199 as PDF + as scan; 6 CC BY 4.0 synthetic GST bills from HF `Divya52/indian-gst-invoices`; old smoke bill):
  **OCRia 76/78 fields, ~1 s/bill; Tesseract 56/78 (+ misread his date 23/13/2026), ~4 s** → **OCRia chosen**.
  Plan `plan/R15 - Bill OCR build plan (28 Nov 2026).md` approved with: D1 nothing saved until Save; **D2 his
  change: a new supplier is shown, the USER CONFIRMS, then it is created and the bill saved** (backend refuses
  without the confirm flag); D3 items matched by barcode/ISBN then exact name, else "pick an item"; D4 MRP/disc%
  shown, not stored (unit price = net price); D5 LiteParse 2.21.4 (60 MB) + OCRia model (47.8 MB measured)
  installed; D6 expenses too; **D7 no supplier prints in Gujarati, BUT Gujarati books may carry a Gujarati-only
  title** → item descriptions must read Gujarati script (tested on a made Gujarati-title bill). More unseen test
  bills approved. No AI in the parser: printed text can never instruct it. **S24-2 (his pick, option a):** on a made
  Gujarati-title bill OCRia garbled "કરણ ઘેલો" and was one letter off on "સરસ્વતીચંદ્ર ભાગ ૧"; Tesseract eng+guj read
  both exactly → **when a bill has Gujarati lines, a second Tesseract (eng+guj) read supplies those titles**;
  OCRia stays the main engine; guj/eng language data ships with the app (offline, no download).
- **S23-2 (2026-11-28) — BARCODE SCAN, APPROVED AS SUGGESTED ("Approved till I understand"):** backend only (screens
  come with the UI). v41 `items.barcode` (nullable, normalised: spaces/hyphens stripped; a valid ISBN-10 stored as its
  ISBN-13). Set on create/edit/import, shown on export. **Same barcode on two items: WARN AND ALLOW** (DD §6.6
  duplicate-check key; editions stay separate) — a scan returns every match, inactive ones marked. **ISBN-10 → ISBN-13:
  YES**, at save and at lookup. Scan returns what a new line needs (name, unit, prices, MRP, GST rate, stock on hand).
  Out: auto-adding a line to a saved document, label printing, camera scan.

- **S23-1 (2026-11-28) — SUPPLIER MIRROR OF S22-3, APPROVED ("Go on"):** an opening supplier credit (supplier in
  debit at opening, v38) can be USED on a later purchase bill of the same supplier and business: Dr PAYABLES /
  Cr SUPPLIER_CREDITS on the use date, split through Inter-fair Clearing for a fair's bill; undone by reversal.
  **Bills only** — not expenses on credit (his words "a later bill"; he did not pick the wider option). It
  settles the bill everywhere (bill paidPaise → open items, payables, payment cap, cancel block, purchase-return
  split, cash view); credit left = amount − receipts − live uses; no reverse while a use stands; statement shows
  two rows netting to nil. Undo after a later return ALLOWED (as cancelSupplierPayment). No balance-detail minus
  line: no supplier balance-detail report exists. Table v40 `opening_supplier_credit_applications`.

- **S22-C (2026-11-28) — OCR ENGINE BY COMPARISON TRIAL (supersedes the OCRia pick in S22-B (3)):** he asked which
  is better; no clear winner on paper — OCRia-nano-1 is 5 days old with only its maker's claims (strong on photos and
  poor print, Hindi + Gujarati, ~100–140 MB, revenue-capped licence + attribution); Tesseract is proven and light
  (Apache 2.0, Hindi + Gujarati) but weak on phone photos; PaddleOCR is proven, strong on photos, Apache 2.0, Gujarati
  support unconfirmed, more glue work from Node. Cloud OCR (Google/Microsoft) left out: bill data leaves the PC and
  per-page cost, against offline-first. **Ruling (his):** run the same 2–3 of his real bills through OCRia and
  Tesseract, plus PaddleOCR if Gujarati matters on his bills; score how many supplier names, dates, amounts and GST
  figures each reads right; keep the one that gets his bills right. Trial runs in a scratch area, outside the app;
  installing the candidates still needs his OK.
- **S22-B (2026-11-28) — BUILT + OCR ENGINE:** (1) S22-3 built: an opening customer credit can be USED on a later
  invoice of the same customer and business (Dr Customer Credits / Cr Receivables on the use date; split through
  Inter-fair Clearing for a fair's invoice, as a credit note is), undone by reversal; it counts as settlement
  everywhere (open items, statement, cash view, payment cap, cancel guard). Undo after a later credit note is
  ALLOWED, mirroring cancelPayment (the note's refundable part stays owed back). Balance Detail shows unused credit
  as a MINUS line; its total is now receivables LESS unused opening credits (`openingCreditsPaise` discloses it).
  (2) Fonts: Noto Sans Devanagari + Gujarati (OFL, notofonts releases) in `book-buddha/assets/fonts`; pdfkit/fontkit
  shapes conjuncts; PDF text copy-out is imperfect (print is right). (3) OCR: he rejected Tesseract and picked
  **OCRia-nano-1** (LlamaIndex, 8.1M params, CPU, Node via `@llamaindex/liteparse`). Licence read: free for
  commercial use under USD 2M revenue AND USD 2M funding; a "Competing Service" barred at any size; attribution
  (s.7) required. He ruled **in-house use only** (fits). Charset includes Devanagari + Gujarati. Install not yet
  approved: he asked for size/weight disclosure first. (4) Barcode-gun entry asked: not in code or spec (only an
  ISBN duplicate-check custom field, not built); proposed as a slice. (5) He reminded: orchestrator + workers.
- **S22 (2026-11-28) — HIS ANSWERS TO THE OPEN QUESTIONS + LEFTOVERS:** (1) fonts: download Noto Sans
  Devanagari + Gujarati now (github.com/notofonts) — wiring into PDFs is the next slice. (2) imported customers
  and suppliers are ALWAYS Active, like items (S21-1 #14): a "No" is read (a bad value fails) and reported
  "Imported as Active…" — BUILT. (3) opening customer credit, QBO way: apply to a later invoice (and refund) +
  negative line on Customer Balance Detail — PLAN NEXT. (4) FIX-1 calls kept: a no-item return is capped by the
  VALUE billed for that description; bill GST reads with the discount on stock lines only (no real data, S11-16).
  (5) delete the stray `book-buddha/0.3.0` + `0.5` (done); commit his `.claude/CLAUDE.md` edit. (6) leftovers, all
  done: inactive-master bypass removed (no caller since S21-4 (1)); offline restore audits actor "restore";
  2,000-invoice speed bar 10 s → 15 s (11–12 s under full-suite load); exports DROP the always-blank "Before
  opening" column (old files with it still import, ignored). (7) RC-6 (cancel reason on invoice / credit note /
  purchase return) DEFERRED to a future version; manual journal entries parked as a future slice. (8) **OCR GAP:**
  bill/expense OCR was approved for V1 (S11-15, FD §E: read PDF → pre-filled draft bill for review, offline OCR for
  scans, cloud only if chosen) but never became a slice; R12 excluded PDF/OCR. DD/PRD still say v2 (tidy-up owed).
  Proposed as slice R15; library choice open. RC-5 built as S21-4 (2): import commit needs `confirmBackdatedMonth`.

- **S21-4 (2026-11-24) — FIX PLAN APPROVED + 4 answers (all as suggested):** (1) an import row dated on or
  before the opening date is REJECTED: "move your opening date back first" (matches S20-2). (2) the import
  preview is NOT the back-dating confirm: commit needs its own confirm when rows are back-dated (RC-5).
  (3) moving "today" backwards needs a reason; restoring a backup clears any set "today" (RC-8). (4) customer
  settlement discounts post to a NEW expense account "Discount allowed". Fix groups: FIX-1 purchase returns ·
  FIX-2 QuickBooks-style posting (S21-3) · FIX-3 payments/refunds/opening credits · FIX-4 masters/sign-in +
  repository route items · FIX-5 import/export/PDF · FIX-6 routes/dates. 1–4 serial on repository.ts.

- **S21-3 (2026-11-24) — HISTORY REPLACED BY QUICKBOOKS-STYLE POSTING (his pick, "C: post everything, you
  adjust"; REPLACES S16-2(c)/Q13/S17-12 history and S21-2 (4)(5)(7)(9)):** every document posts, whatever its
  date. Nothing is "kept as history". To avoid double counting, the USER moves the opening date back and
  re-enters the opening balances by hand (QBO's advice); the app never adjusts them itself. Overlap warnings
  STAY (F2 + a warning when posting a document dated on or before a live opening set). (6) is moot (it posts).
  **Also ruled ("Yes, apply all"):** (2) no suggested refund account; (5) BUILD customer opening CREDIT
  balances + refund against them, and check the supplier equivalent; a "discount or still owed" choice on
  BOTH supplier payments and customer receipts.

- **S21-2 (2026-11-24) — HIS RULINGS ON THE S21-1 "ELABORATE" ITEMS + REV QUESTIONS:**
  (2) **REPLACES S20-1(5):** NO suggested refund account from payment history — the refund is recorded from
  the account it actually left (e.g. matched from the SBI bank feed); user picks it (undo commit 63357b5's
  default). (4) keep: no discount on a history supplier payment (fix the opening balance instead). (5) keep
  refused + message "already included in the opening balance"; he asked how a customer IN CREDIT at opening
  is refunded — finding: `saveOpeningCustomerBalance` takes amount > 0 only, so a credit opening balance
  cannot be entered per customer (GAP, put to him). (6) **REFUSE** a credit note / purchase return dated on or
  before opening against a posted document: "date it after the opening date" (fixes RB-1). (7) keep: refused
  at draft save with a "historical document" message. (9) keep for now, BUT he asked whether history can be
  removed so everything posts like QBO — options put to him, OPEN. (12) Total row in TB PDF, Excel AND CSV.
  RB-2: ONE business-wide opening date; customer/supplier opening sets must use it. RA-4: approved — the
  bill discount spreads over the SAME lines for stock cost and GST. S20-1(4): fix — supplier payment entry
  description shows the settlement discount; AND the user must decide, when paying less than outstanding,
  whether the rest is a settlement discount or still pending (backend support + UI question).

- **S21-1 (2026-11-24) — HIS ANSWERS TO THE 20 OPEN CALLS (list in chat S21; numbers below are that list):**
  (1) Cash Flow: opening entries show ONLY as the opening cash balance, never as flows (confirms call C /
  S20-1(6)). (3) a payment dated on/before opening against a POSTED document is refused: yes. (8) importer decides history
  from the date, ignores a "Before opening" column: yes. (10) PDFs must print Hindi AND Gujarati: add fonts
  (needed later for user invoices too). (11) "Rs" in PDFs: works; keep both "Rs" and ₹ available.
  (13) xlsx import must report its own format, separate from CSV. (14) **CHANGES R14 import:** an imported
  item is ALWAYS active; the user makes it inactive by hand (no inactive-on-import). (15) unknown fair → error:
  yes. (16) strict cancel body: yes. (17) **No sign-in = no entry, ever** — no write without a password;
  an audit actor may never be null. (18) push: yes (ask at push time per S11-17). (19) cleanup and (20)
  `.claude/CLAUDE.md` edit: WAIT. **To elaborate (with how QuickBooks Online does it + suggested answer, and
  add each as a user test point in Testing.md):** 2, 4, 5, 6, 7, 9, 12. He also asked: every accounting
  answer is checked against QuickBooks. Pending from REV for him: RB-1 (#6 now recommended REFUSE),
  RB-2 global cutoff, RA-4 GST on stock-only bill discount (Dhruv to rule).

- **S20-2 (2026-11-23) — F2 imports:** he said "Yes" to the recommendation: an import row that would save an
  opening set over posted documents FAILS with the count message; importers never auto-confirm
  `confirmOpeningOverlap` (auto-confirm would bring back the silent double count).
- **S20 finding:** S20-1 (5) and (7) were already the code's behaviour. (5) the refund default already looked
  only at the document's own live payments. (7) the S17-7 bill discount is spread into stock lot costs, so a
  return at lot cost already reverses its share; separate clawback code would double count.

- **S20-1 (2026-11-23) — HIS RULING ON THE "CALLS MADE WITHOUT HIM" (REVIEW_PACK_S18 Part C + I-2 calls):**
  **(4) Settlement discount:** stays on the posted entry (no own column), BUT the posted entry must clearly show
  the discount amount and link to its source transaction — CHECK at REV, FIX if not. **(5) Refund account:**
  default = the account used for the payment being refunded; only if that payment is not identifiable, the
  account of the latest live payment — CHANGES orchestrator call A (FIX). **(6)** opening entries never cash
  flows — not addressed; stays as built, still unconfirmed. **(7) Bill return discount:** a return reverses the portion of the original bill discount
  allocated to the returned items — REPLACES H's "no clawback" (FIX). **(9) Rounding:** nearest rupee, except a
  total below Rs 0.50 is kept exact; round-off on P&L, excluded from sales reports (matches what I-2 built;
  PRD line 66 updated). **(8) F builder calls and (11) Q16-2 calls:** NOT ruled — check against the review pack /
  REV evidence first, then put to him.

- **I-2 calls (orchestrator, 2026-11-23; mechanics S19-3 left open, for REV):** (a) a pro-rata discount /
  extra-charge spread gives the leftover paise to the line with the largest taxable value (first on a tie);
  (b) `round_off_paise` = the signed amount ADDED to the pre-round total to give the document total, so on an
  invoice +44 is Cr ROUND_OFF 0.44, and on a bill/expense +44 raises the payable and is Dr ROUND_OFF;
  (c) a credit note "completes" its invoice when the invoice's pre-round total minus all its finalized notes'
  pre-round totals (this one included) is exactly 0; that note carries the invoice's round-off; (d) a
  NONZERO line rate on a document whose tax type is NONE is refused; (e) tax and sales post one line per
  rate group, each tagged with its rate; a single-rate document posts today's journal line for line;
  (f) the CGST/SGST halving reuses the engine's existing rule; (g) round-off is stored at finalize only.
  **I-2 builder's own calls (for REV):** engine.ts/types.ts changed (outside brief; accepted); the journal
  rate tag rides a WeakMap beside line objects, only the ledger door writes it; an invoice under 50 p is not
  rounded; drafts show computed round-off in get, 0 in list; a taxed doc with rate 0 is allowed if a line
  has a rate; credit-note line rate = own → linked invoice line → document; return line rate = matched bill
  line; **GAP: a purchase return never reverses a bill's typed round-off** (fully returned bill still owes
  it); item default rate is stored only (no repository pre-fill exists); ROUND_OFF in cash flow = "Other
  income received"; sales reports exclude ROUND_OFF, P&L includes it.
  **Q16-2 builder's own calls (for REV):** xlsx import = base64 in the existing `contentBase64`, detected
  by zip header or name; `ParsedTabular.format` reports "CSV" for xlsx; xlsx cells are typed strings, so no
  CSV-style `'` formula guard; the trial-balance PDF adds its own Total row (the export has none); PDF
  prints non-Latin-1 text as "?"; production PDFs compressed.

- **S19-3 (2026-11-23) — HIS RULING: "All defaults"** on the S19 decision sheet (from REVIEW_PACK_S18.md):
  **I-Q1..I-Q10** all defaults (rate per line, tax type per document; item default rate pre-fills only;
  tax rounded per RATE GROUP; discount/freight spread pro rata over lines — GST treatment for
  Dhruv to confirm; invoices round to nearest rupee, ≥50 p up; bills/expenses optional typed round-off
  under Rs 1, default 0; NEW `ROUND_OFF` income account, `ROUNDING` stays cash-view only; only the credit
  note that completes an invoice reverses its round-off; 0% lines allowed and shown separately; old
  invoices never re-rounded). **Q16-a..c** yes: install SheetJS 0.20.3 (CDN tgz) + pdfkit 0.21.0 +
  @types/pdfkit (dev); PDF for the 9 reports, .xlsx for the rest; "Rs" instead of ₹ in PDFs.
  **R14** (two states per S18-2): Q1 all five masters (customers, suppliers, items, fairs, chart
  accounts); Q3 open draft/quotation BLOCKS inactivation; Q5 a fair may go inactive only after its end
  date (set one first); Q6 import row naming an inactive record is rejected "reactivate first"; Q7 any
  signed-in user, audit-logged. Q4/Q8 moot under S18-2(a). **F2**: warn with a count + require a confirm
  (both the save-after-posted-documents case and reversing the last live set); documents untouched,
  history flag frozen. **New from the frontend report:** N1 fix now (transfers/vouchers drop
  `confirmBackdatedMonth`); N2 stored settable "today" + read/set route; N3 audit events gain actor and
  reason + a chain-verify route; N4 optional cancel reason on bills and expenses; N5 fair get-by-id +
  edit, and an all-payments list; N6 (one receipt over several invoices) = its own slice later.

- **S19-2 (2026-11-23) — HIS RULING ON THE FRONTEND REPORT:** "I am considering the full report you make
  as your recommendations only and will discuss all the changes later, once backend and review completes.
  Hence, speed and intelligence is what expected." So `context/design/frontend-report/` stays as
  Claude's recommendations. The screen-by-screen review is **paused after foundations (S19-1)**;
  component group 1 (G1-1..G1-6) was presented and not ruled. It resumes only after the backend build
  and REV/FIX/TST are complete. Do not ask design questions until then.

- **S19-1 (2026-11-23) — HIS RULING ON THE DESIGN FOUNDATIONS (frontend report `01-foundations.md`
  O-F1..O-F10): "Accept all"**, i.e. Claude's recommendations, in full:
  (1) notifications = **Sonner** (confirm at install); (2) motion = **plain CSS first**, a library only if
  a list or page transition needs it; (3) **light mode only in v1**, but dark values are defined for every
  token; (4) "Cube Motion" stays unknown until he sends a link, so the proposed spacing rules apply:
  scale 4/8/12/16/24/32 only, page padding 24, fields 16 apart, table rows 36 px, dialogs 24 padding;
  (5) negative amounts in **brackets** (1,250.00), plus the word "Credit" on statements, never shown by
  colour alone; (6) **WCAG 2.2 AA**; (7) **desktop only**, tested at 1280 and 1024 wide, sidebar collapses
  when narrow, no phone layouts (tablet = Phase 2); (8) palette and fonts chosen **by eye** from 2–3
  sample looks of the invoice list; (9) **compact** tables, **Lucide** icons; (10) defaults: **Indian**
  grouping, **DD/MM/YY**. O-F11 (where installs happen) is deferred to install time. Token sizes, radius
  and motion durations in `01-foundations.md` (b) are accepted with it.

- **S18-2 (2026-11-22) — HIS RULING ON "INACTIVE" (R14, replaces R14-Q2 default):** "No Inactive shall
  mean user cannot carry out any work on it! They need to be activated - they are not visible only on the
  UI but exists." So INACTIVE = hidden from the screens and frozen: NO work of any kind until it is
  activated again. The record stays in the database. Follow-ups ruled the same day: (a) making a master
  Inactive is REFUSED while anything is open on it (balance incl. opening, open credit/refund, stock on
  hand, draft/quotation, active recurring template, un-ended fair, hosted live fair). (b) TWO STATES ONLY:
  Active / Inactive; no "Archived" (replaces FD §F's third state). (c) Past invoices and payments KEEP
  showing in reports for old periods, so the books tie. R14 = make the existing `active` flag real (add it
  to fairs; chart accounts keep their own guards), not a new status column.

- **S18-1 (2026-11-22) — HIS RULING ON THE S17-10 EDGE: "refuse it".** A bill discount EQUAL to the stock
  value on an all-stock bill (nothing payable) is REFUSED AT SAVE with: "The bill discount equals the whole
  bill, so nothing is payable. Record free stock as a stock adjustment instead." Option (b), a nil bill, is
  rejected. **BUILT 22 Nov:** refused when payable = 0 (lines − discount + extra charge ≤ 0), at create
  and at finalize; there is no draft-edit door for bills. The old test pinning "saves but cannot post" was replaced.

- **S18 (2026-11-22) — ASKED, NOT YET RULED.** The I-1 mini-spec (GST per line + round-off, I-Q1..10),
  the Q16 installs (SheetJS 0.20.3 from the CDN + pdfkit 0.21.0, Q16-a..d), and the R14-1 mini-spec
  (archive, R14-Q1..8) were put to him with their recommended defaults. The full text and the
  hand-worked figures are in `book-buddha/REVIEW_PACK_S18.md`. Two research findings: customers,
  suppliers and items ALREADY have an `active` flag, though no document door checks it; and the
  `ROUNDING` account is cash-view only, so the plan is a NEW `ROUND_OFF` account. Migrations stay
  v34 = I and v35 = R14.

- **S17-13 (2026-11-22) — HIS RULINGS FOR THE REMAINING PLAN.** (1) G back-dating tests: the app gets a
  settable "today" (clock); each test pins its own month — the October ACCEPTANCE test may change its
  SETUP only (pin today), never figures or request bodies. (2) D's expenses-import defaults KEPT as built
  (blank payment account → Payables if a supplier is named, else Cash; one amount per expense).
  (3) Old React screen `web/src/App.tsx`: remove the invoice-number and credit-note-number boxes as a small
  fix (like Q22); no other screen work. Full plan + briefs: `book-buddha/BUILD_PLAN_S18.md`.

- **S17-12 (2026-11-22) — HIS RULINGS ON F (pre-opening history): his answers to the four questions
  below. The F plan's other defaults were NOT ruled by him: the frozen flag; a warning with a count
  before saving an opening set dated after posted documents; the same before reversing the last opening
  set. They are open as F2 in `book-buddha/BUILD_PLAN_S18.md` §1.**
  (1) A payment dated AFTER the opening date on a history invoice/bill is REFUSED: "record it as a receipt
  against the customer's / settlement against the supplier's opening balance". (2) A credit note or
  purchase return against a history document is REFUSED, pointing to the opening balance. (3) A history
  document CAN be cancelled: status Cancelled + audit event, posts nothing. (4) An opening-balance
  receipt/settlement dated ON or before the opening date is REFUSED ("already included in the opening
  balance") — was allowed on the date itself.

- **S17-11 (2026-11-22) — HIS RULING: Progress.md ≤ 60 LINES (WHOLE FILE); Testing.md ≤ 200 LINES,
  STRUCTURED/TABULAR.** "I said 50 is the upper limit, raising it now to 60, rest transfer all the test
  details to Testing file … keep that under 200 lines only." He chose whole-file (not summary-only).
  Progress.md = summary + the live briefs of the current session only (one or two lines each); test
  details → Testing.md (tables); slice definitions → architecture.md; rules/lessons and open spec
  questions → decisions.md; closed briefs dropped (git history keeps them). CLAUDE.md rule 10 updated.

- **S17-10 (2026-11-22) — HIS RULING: A BILL DISCOUNT LARGER THAN THE BILL'S STOCK VALUE IS REFUSED**
  ("Refuse it"), instead of spilling the excess to Discount received. Follows from S17-7 (discount is on
  stock items only), so a discounted bill with NO stock lines is refused too (stock value 0) — told him.
  Built after S17-E leaves repository.ts. **Agreed messages (400, shown on screen):** (1) "The bill discount
  (Rs 800.00) is more than the value of the stock items on this bill (Rs 700.00). A bill discount applies to
  stock items only — lower the discount or check the lines." (2) No stock lines: "This bill has no stock
  items, so it cannot carry a bill discount. A bill discount applies to stock items only." Checked at save
  AND finalize.

- **S17-9 (2026-11-22) — HIS RULINGS: NUMBER FORMAT + OCTOBER TEST LABELS.** (1) Format `INV-001/25-26`
  (TRF style), per business, restarting each financial year; prefixes INV, QUO, CN, PR (RV/PV/TRF already
  built). (2) **The October ACCEPTANCE test may be edited for LABELS ONLY** — typed numbers removed for
  app-created documents (4 invoices, CN-001, PR-001) and the app's numbers expected (e.g. INV-004/25-26);
  every approved figure unchanged; PB-001/PB-002/EXP-001 keep their own numbers.

- **S17-8 (2026-11-22) — HIS RULING: AN APP DOCUMENT GETS ITS NUMBER WHEN FIRST SAVED** (not at finalize).
  Offered: finalize keeps the GST series gap-free (drafts can't be deleted, so an abandoned draft keeps
  its number); he chose first save. Completes S17-4.

- **S17-4 (2026-11-22) — HIS RULING: NO MANUAL NUMBERING; THE APP NUMBERS WHAT IT CREATES (replaces
  S16-9(2)).** His words: "app shall give normal numbering only but screen will have an option to open the
  linked quotation … No manual numbering in the app anywhere where a doc is been created else it may
  disturb the accounting flow." And: "App given number only on document created through the app, all
  rest identified from their respective document number only." So: (a) documents the app ORIGINATES get
  the next number in the app's series (quotation conversion and recurring runs included; the "refuse a
  taken number" path and the optional `number` on convert go away); (b) an invoice made from a quotation
  stores a LINK to it (backend: the quotation id on the invoice, readable both ways) so the screen can
  jump to it; (c) documents that originate ELSEWHERE keep their own number — imported past documents keep
  their old number; a supplier's bill is identified by the supplier's own bill number (typed from the
  paper). Orchestrator's reading, to confirm at the mini-spec: series = `TRF`-style `<PREFIX>-001/26-27`
  per business per financial year (reuse `nextDocumentNumber`); number given at FINALIZE (no gaps from
  deleted drafts, GST practice), drafts unnumbered; expenses follow the supplier-bill rule (vendor's
  receipt number).
- **S17-5 (2026-11-22) — HIS RULING: Q16, Q17, Q18, Q23 AND THE 2 SLOW TESTS JOIN THIS SESSION'S AIM**
  ("Then let's aim to complete this too!"). Q16 installs still need each package named + sized and his yes.
- **S17-6 (2026-11-22) — HIS RULINGS: R13 = DIRECT METHOD ONLY; sections as proposed** — Capital, Opening
  Balance Equity, Loans → Financing; an asset account he creates asks for a section (default Operating);
  everything else Operating. Needs a per-account section setting (migration). S15-4 (OD/CC) and 12c
  (internal transfers are not cash flows) apply.
- **S17-7 (2026-11-22) — HIS RULING: BILL DISCOUNT IS ON STOCK ITEMS ONLY.** "The discount is assumed to be
  on stock items only and not for related expenses" — spread pro-rata by value across the STOCK lines only,
  per unit in whole paise, remainder on the last unit (Q1); non-stock lines keep their full price.

- **S17-1 (2026-11-22) — HIS ORDER: BUILD → REVIEW → TESTS (replaces "tests FIRST" in S16-11).** His
  words: "Build this pending work and then review and then write the tests." Builders still finish with
  tsc 0, the EXISTING suite green and the October ACCEPTANCE green; old-behaviour tests that an S16
  ruling deliberately reverses may be updated; an ACCEPTANCE test is never edited. New tests are written
  after the orchestrator's review. Step 1 (S16-9) shown to him again for review while the build starts.
- **S17-2 (2026-11-22) — HIS RULING: NO SUB-CUSTOMER LIST/REPORT FOR FAIR BUYERS.** "As fair comes under
  Project feature of our app, hence, No sub-customer wise report needed for customers under project."
  Closes the open half of S16-9(3). Buyer name/contact on each fair invoice stays as recorded.
- **S17-3 (2026-11-22) — HIS RULING: R14 (archive) ONLY IF R13 IS COMPLETED THIS SESSION.** Otherwise
  stays deferred (S12-4). Told him the backend list also holds Q16 (.xlsx/PDF, install), Q17 expenses
  import, Q18 every report exports, Q23 rupee round-off line, plus the 2 slow tests — all verified
  unbuilt in the code on 22 Nov; asked where they fit.

- **S16-11 (2026-11-21) — HIS ORDER FOR SESSION 17.** Aim: "complete the full backend in next session,
  with all or little pending tests". Order: (1) first he completes the "taken invoice numbers refused"
  change (S16-9; already committed 1196954 and pushed — ask him what is left); (2) then the tests for the
  work not built yet (S16 slice, bill discount, GST per line, cash flow) and the two slow tests to watch;
  (3) then build those features. R10 leftovers (.xlsx/PDF need an install, expenses import) are not in
  his list — ask where they fit. R14 archive stays deferred (S12-4).
- **S16-10 (2026-11-21) — HIS RULING: THE SEVEN PARKED ACCEPTANCE SLICES ARE CLOSED.** His words: "Close
  those slices for now! As acceptance tests were already done." **R1, R2, R4, R4b, R5, R7, R8 are
  ACCEPTED** under S12-1 (accounting logic is the bar) on the S16 evidence: the all-together run S12-3
  asked for (1,060 tests green) and the October 2025 end-to-end ACCEPTANCE test on his approved figures
  (S16-5), green on both bases. Offered first and declined: a slice-by-slice map to the test proving each.
  "For now": anything found later is a defect (S12-1), not a re-opened slice. The "figures unconfirmed"
  labels on the R4/R4b ACCEPTANCE tests are removed; no figure changed. R3, R4c stay hand-verified;
  7d, 8c stay on trust. **No acceptance backlog remains** ("No backlog probably should now remain"): the
  slices built after the pause and marked "parked" (R9 documents, R10 import/export, R11 backup, R12
  banking, §13 reports 1–6, S10-4 write-down) were in the same all-together run and are closed on the
  same basis — told to him in the same turn, to object if he wants any re-opened. He also asked that no
  temporary files remain.
- **S16-9 (2026-11-21) — HIS ANSWERS ON S16-8.** (1) **Supplier payments follow S16-7(3)** — a supplier
  payment cancelled in a later month leaves the earlier month alone: CONFIRMED as built. (2) **A taken
  invoice number is REFUSED, never renumbered** ("Refuse, I'll number it"): quotation conversion now takes
  an optional `number` (default `INV-<quotation number>`) and refuses a taken one; a recurring run whose
  number is taken is refused and reported as that template's failure (its next run date does not move).
  This REPLACES S16-8(3). (3) **Fair sales stay under the fair's host customer**; his words: "Host
  customer and book sold to each already enables app to collect data of customers at that time so those
  will be sub customers" — the buyer recorded on each fair invoice (buyerName/buyerContact) is a
  sub-customer of the host. Whether that needs its own sub-customer list/report is NOT yet asked — ask
  when the fair/customer screens are planned. S16-8(2), (4), (5) needed no ruling (no real alternative).
- **S16-8 (2026-11-21) — MY CALLS IN THE DEFECT FIXES, AWAITING HIS CONFIRMATION.** Built while fixing
  D1–D16 (all 16 now fixed; 1,059 tests green). (1) **S16-7(3) extended to SUPPLIER payments:** a supplier
  payment cancelled in a later month also leaves the earlier month alone (cash P&L shows the take-back in
  the cancel month) — same principle, same code path. (2) **Document cancelled after its payments were
  cancelled:** the cash view takes back whatever is still recognised on the document's cancellation date
  (without it, that sequence threw a rounding error). (3) **D11 numbering helpers:** quotation conversion
  and recurring invoices now pick the next FREE number (`INV-<n>`, then `-2`, `-3`) instead of failing; an
  imported duplicate is a FAILED row. (4) **D5:** cancelling a credit note takes back the note's OWN
  restored lot first (like a purchase return from its bill's lot); refused if that lot has gone out again.
  (5) **D12:** deactivating any CASH/BANK account with a non-zero balance is refused on the generic route
  too, with the bank route's wording.
- **S16-7 (2026-11-21) — HIS RULINGS: D9, D11, D16 (answered in one go, all as recommended).**
  (1) **D9, cash basis, purchase return:** the part set against an open bill lowers what is still owed
  from the return date (months already reported never move); the part already paid (a supplier credit)
  is recognised as a negative on the **refund** date — "June, refund month". Mirrors customer credit notes.
  (2) **D11, invoice numbers:** unique **per business**; a **cancelled invoice keeps its number** (no reuse,
  GST practice); quotations are a separate series. No DB unique index this pass (scan data first).
  (3) **D16, cancelled payment on cash basis:** **closed months never change** — January keeps its 100 and
  the cancellation month shows −100. **This REPLACES S8-1's retroactive vanishing** for the cash P&L.
  S13-1 (no customer-statement row for a cancelled payment) is a statement rule and is NOT changed.
- **S16-6 (2026-11-21) — HIS RULING: CASH-BASIS OCTOBER CHECKS STAY AS A KNOWN DEFECT.** His words:
  "Keep as known defect". The October acceptance test (`src/e2e/october.e2e.test.ts`) matches every
  approved figure except the cash-basis P&L, which the app refuses for these books (400 "out of
  tolerance: 1,800,000 moved, 1,650,000 recognised" on PB-001 — a purchase return on a PAID bill
  breaks the cash view; same root as known defect D9, wider). The two cash cases (net 11,750; R2's 0
  for 1–7 Oct and 11,800 to 8 Oct) stay `it.fails` with the approved figures unchanged; they go red
  when the fix lands, then flip to `it`. Recommended as the first defect fix. Still open: whether
  walk-in buyers at a fair are booked under the host (the app requires it, repository.ts:4858; no
  figure changes) — the workings' "walk-in customer" wording waits on his yes.
- **S16-5 (2026-11-21) — HIS RULING: OCTOBER END-TO-END FIGURES APPROVED.** `book-buddha/E2E-WORKINGS.md`
  sections 2–5 approved as written ("approved your given figures"): TB 123,860 · HDFC 71,966 · Cash
  8,550 · Receivables 5,000 · Inventory 15,550 · accrual profit 13,850 · cash profit 11,750 · BS
  102,110. With them, as recommended: customer-returned stock goes to the BACK of the FIFO queue at
  original cost; stock returned to a supplier leaves from that bill's OWN lot. He then asked that the
  external audit reports in `Desktop\Book Buddha Accounting Audit\` (all but the screen plan) be read
  by Haiku workers so the October test can also cover any real gaps they name.

- **S16-4 (2026-11-21) — HIS RULINGS: THE 26-QUESTION ROUND.** (Q-numbers from the session-16 list.)
  **Bill discount (unblocked):** Q1 spread across units in whole paise, remainder on the LAST unit
  (7 × Rs 100 less Rs 150 → 6 at 78.57 + 1 at 78.58 = 550.00). Q2 a discount ON THE BILL = trade
  discount, reduces stock cost; a discount taken AT PAYMENT = settlement, booked as "Discount
  received" income.
  **R12 calls, all confirmed as built:** Q3 over-payment match refused (use Add) · Q4 rules never target
  Uncategorised · Q5 Add/Split/Uncategorise post RV/PV vouchers · Q6 an empty re-import still logs an
  import row + audit event · Q7 a document match gives the line the document's business · Q8 posted-line
  matches exact amount only · Q9 rule delete is a hard delete, audited · Q10 a transfer rule can't target
  its own bank · Q11 matched money is cancelled by undoing the bank line first.
  **S16 slice details:** Q12 back-dated = dated in an EARLIER CALENDAR MONTH than today (credit-note rule,
  everywhere) · Q13 history items show in party history and document lists marked "Before opening",
  excluded from every total and report · Q14 add to S16: restore writes an audit event; zero-cost
  write-down checks the FY lock · Q15 stock comes in only via a bill, opening stock or a "stock
  adjustment" posting Dr Inventory / Cr Stock adjustment (closes S7-1(d)).
  **Imports/exports:** Q16 installs for .xlsx and PDF approved IN PRINCIPLE — name each package and size
  and ask again before installing · Q17 expenses import IS in V1 · Q18 every report exports (P&L, BS,
  six §13 reports).
  **Housekeeping:** Q19 the other session's work (3 commits on 19 Nov, none since: /status skill, IMPLEMENTATION_PROGRESS
  write-up, report-routes brief) — **KEEP IT** (closes S13-3) ·
  Q20 keep base64 uploads (S11-19 closed) · Q21 backend-only through R13, then screens · Q22 minimal
  update of `web/src/App.tsx` for the v22 stock types approved.
  **Older spec:** Q23 books keep exact paise; invoice total rounded to the rupee with a "Round off" line ·
  Q24 **GST PER LINE** — mixed rates on one invoice happen (larger change; plan it as its own slice) ·
  Q25 packaging decided later, Tauri the lean choice · Q26 two people work on this from separate PCs;
  both repo paths are right — ignore.

- **S16-3 (2026-11-21) — HIS RULING: REPEATED PAYMENTS IN IMPORTS (replaces S16-1(b)).** Equal
  payments (same document, amount, date) WITHIN ONE FILE all import. An equal payment already in
  the books from an EARLIER file is skipped as a duplicate (re-import stays safe). Add a small
  banner showing the last import date so the user sees what was already brought in. The S16 rulings
  form one backlog slice ("S16 slice"), to be planned before building.

- **S16-2 (2026-11-21) — HIS RULINGS, round two (not yet built).**
  (a) **On-account documents can't name a bank — KEPT.** The bank goes on each payment.
  (b) **Editing a document never changes its money account unless the user sends a new one** — "bank
  changes only if user wills to". Aim: keep the app generic. Fixes Builder B behaviour 3.
  (c) **Pre-opening-date payments: warn, don't refuse** — he wants the history (documents, payments,
  details) visible in the app, not only an opening balance. OPEN RISK raised with him: posting them
  counts them twice against the opening balances. **HIS RULING: "Yes, history only."** Items dated
  on/before the opening date are kept as HISTORY: visible, linked to party/fair, searchable, marked
  "before opening date", NEVER posted to the journal. Opening balances stay the books' only figure.
  Applies to imported documents too (softens S14-3(2) from refuse → keep as history).
  (d) **Back-dating warning EVERYWHERE**, not only credit notes. Current rule (credit notes,
  `finalizeCreditNote`): an entry dated in an earlier calendar month than today needs an explicit
  confirm. Extend the same rule to every dated entry; imports show it per row in the preview.
  Supersedes S16-1(d), which is now part of this.

- **S16-1 (2026-11-21) — HIS RULINGS ON OPEN ITEMS (not yet built).**
  (a) **Refund account is the user's choice.** A credit note / purchase return on a document paid at
  once into a bank may refund through ANY money account the user picks — not forced to the original
  bank (overrides Builder B's behaviour 1). Proposed: default = the original account, user may change.
  (b) **Repeated payments must all import** — "that's not necessary" (to collapse them). Re-run safety
  is kept by the 12e occurrence rule: the k-th equal payment in a file is skipped only when ≥ k already
  exist (proposed; to confirm).
  (c) **Attachment upload/delete must write an audit event** (closes S13-2).
  (d) **Purchase-return back-dating needs a warning**, like credit notes (closes S11-21).
  (e) `context/AGENT_BRIEF_R9_ROUTES.md` deleted on his instruction (untracked, never committed).
  Still open, explained to him: Builder B 2 and 3; R10 choices 2 and 3; the R12 set-two calls.

- **S15-6 (2026-11-21) — HIS RULING: ONE COMMIT POINT FOR ALL OF R12.** "No commit, full R12
  altogether." Set one (12a–12d) stays UNCOMMITTED in the working tree; set two (12e–12g) is built
  on top; commits are announced once, when 12a–12g are all reviewed and green.
- **S15-5 (2026-11-21) — R12 SET ONE (12a–12d) BUILT, REVIEWED, WIRED.** Four Sonnet builders in
  parallel; orchestrator re-ran each, wired migrations v25 bank_accounts / v26 money_movements /
  v27 bank_reconciliations and the routes, wrote `src/banking/r12-set-one.e2e.test.ts` (HDFC
  October end to end over HTTP). Gates: tsc 0 · 919 tests / 76 files · vite 1.18s. Open for him:
  three behaviours Builder B added unasked (see Progress.md → 12b status).
- **S15-4 (2026-11-21) — HIS RULING: OD/CC.** Borrowing by default; Balance Sheet = current
  borrowing/liability. Cash flow: an overdraft counts as cash only if repayable on demand AND part
  of everyday cash management; a cash credit does not qualify merely for being short-term. Built
  as chart type LIABILITY + role BANK; `bank_accounts.part_of_cash_management` defaults 0 for
  OD/CC, 1 for current/savings, set by the user, audit-logged.
- **S15-1..3 (2026-11-21) — HIS RULINGS: R12 SCOPE.** (1) "R12" means the QBO bank categorisation
  (12e–12g); 12a–12d are its foundation, built first. (2) A payment can go through ANY cash or bank
  account, with a payment mode (NEFT, RTGS, UPI, …, editable list). (3) Transfers are named
  **Internal Transfers**. Delivery: two sets, briefs first, builders released together, orchestrator
  reviews each set; every brief names the tests to pass; builders loop until green.

- **S14-4 (2026-11-20) — R10 IMPORT/EXPORT BUILT, NOT PUSHED.** Four commits: `9037872` codec,
  `098ce15` exports, `d2fa92b` import engine + masters + documents + routes, `aecc96a` end-to-end
  checks. Gates on the final tree: tsc 0 · 856 tests / 64 files · vite 1.23s; migration still v22.
  Orchestrator choices awaiting his confirmation: equal payments in one file import once; payments
  also refused on/before the opening date; imported credit notes auto-confirm back-dating. Not
  built: .xlsx/PDF (install), expenses import.

- **S14-3 (2026-11-20) — HIS RULINGS FOR R10 IMPORT.** (1) Imported past invoices and bills are
  **posted** (finalized on their own dates), not left as drafts. (2) A document dated **on or
  before** the opening-balance date is **refused** and listed — it would count twice against the
  opening receivables/payables. (3) An imported invoice line naming an item **reduces stock** by
  FIFO like a normal invoice (short stock → that invoice refused). (4) A customer/supplier whose
  name or GSTIN already exists is **skipped and listed**. He asked about creating sub-customers
  instead; that would change the finished customer slice (schema), so the recommended option
  stands. Also set by the orchestrator, not him: a failed document is skipped and collected
  (spec §14.1 wins over the finishing plan's "atomic"); the unit of atomicity is one document;
  dates use the format chosen in the column map, never guessed; CSV + JSON only (xlsx/PDF =
  install, ask). Full design: Progress.md → Definitions → R10.

- **S14-2 (2026-11-20) — HIS RULING: R13 CASH FLOW STATEMENT COMES AFTER THE ALL-TOGETHER TEST
  RUN.** He spotted that R13 was missing from Progress.md's slice table. It is not built (only the
  account-class groundwork exists, `chart-accounts-schema.ts`). The S12-3 standing order stops at
  R12, so asked whether R13 joins the build before testing: **no**. Order stays R10 → bill
  discount → R12 → test everything together → **then R13**.

- **S14-1 (2026-11-20) — HIS SETUP: ORCHESTRATOR AND WORKERS, CLOSED CONTEXT FOLDER.** Main
  session plans, briefs and checks; Sonnet/Haiku workers; context folder closed to ten files;
  `Progress.md` (≤50-line summary + working area) auto-loaded with HOT; CBM first for all agents.
  Nine leftover context files merged into Progress.md and removed. Autocompact left at 300K by
  his choice. Commit `b81cdcf`.

- **S13-5 (2026-11-19) — PAUSED BY HIM, NOTHING HALF-BUILT, EVERYTHING PUSHED.** Session 13 built
  and pushed six slices: reports 1–3 (`9cd1838`), report 6 (`cf84fe9`), routes for all four +
  `getReceivables` fair filter (`9cd503c`), R9 attachment routes 2–5 (`fa4ab42`), S10-4 stock-entry
  correction / v22 (`2cb332f`), R11 backup-verify-restore (`2952c28`). Final tree: tsc 0 · 714
  tests, 56 files · vite built. Resume at **R10 import/export, design first.**

- **S13-4 (2026-11-19) — MY CALL: R11 BUILT BEFORE R10.** R10 needs a shared import → review →
  post engine designed before any code; R11 was self-contained and low accounting risk, so it ran
  in parallel with stock correction instead. Same scope, order swapped. Restore has **no HTTP
  route on purpose**: replacing the open database belongs to the app shell (`src/backup/backup.ts`
  header). Restore never overwrites — it takes a pre-restore backup, moves the old file aside,
  migrates, re-verifies, rolls back on failure. "Sanitise settings" turned out to mean only
  discarding saved sign-in sessions; the schema has nothing else to sanitise and no logo.

- **S13-3 (2026-11-19) — FINDING: A SECOND CLAUDE SESSION COMMITS IN THIS SAME CHECKOUT.** Between
  23:09 and 23:10 it made `6e0369e` (/status skill), `a5c20cb` (IMPLEMENTATION_PROGRESS write-up)
  and `7d3d71e` (committed my in-flight routes brief "as a plan"). No collision this time; two
  sessions committing in one working tree can. **Ask him whether it is his and should continue.**

- **S13-2 (2026-11-19) — FINDING FOR HIM: ATTACHMENT UPLOAD AND DELETE WRITE NO AUDIT LOG.**
  `storeAttachment` / `deleteAttachment` leave no tamper-evident trace, and the audit log is a
  fixed part of this product. Deliberately NOT added by the build agent — it is his call. Also:
  `createdBy` is stored null (the signed-in user is not yet passed to the engine).

- **S13-1 (2026-11-19) — DEFINITIONS INCONSISTENCY, RESOLVED BY THE RULES: A CANCELLED PAYMENT HAS
  NO STATEMENT ROW.** The hand table in `REPORT_DEFINITIONS_S12.md` §1 said the cancelled 11 Apr
  receipt shows "both rows netting to nil"; the same section's row rules (and `getReceivables`)
  say a cancelled payment never settled anything and is excluded. The rules were followed; the
  balance is 18,000 either way. Also found: `getReceivables` never had the fair filter 0a said it
  would get "for free" — added in `9cd503c`, behaviour without a fair unchanged.

- **S12-7 (2026-11-19) — PAUSED MID-SLICE, NOTHING HALF-BUILT.** He asked to pause. The four
  remaining §13 reports (customer statement, balance detail, collections, item profitability) are
  **fully specified and not yet coded**. The Sonnet build agent was dispatched and died at its
  first step on the account's 5-hour rate limit, **writing nothing to the repo** — verified with
  `git status`. So the resume point is clean: start the build, do not look for partial work.
  Brief: `context/BRIEF_customer_reports.md`; spec: `context/REPORT_DEFINITIONS_S12.md`.

- **S12-6 (2026-11-19) — MY FINDING, NOT HIS RULING: A `SALE` STOCK ROW IS NOT ALWAYS AN INVOICE,
  AND A CANCELLATION IS DATED THE DAY IT HAPPENS.** Read out of `repository.ts` before coding
  report 6, because the definitions flagged it as unverified. `consumeInvoiceStock` writes `SALE`
  under the INVOICE's id; `restoreInvoiceStock` (cancellation) writes `SALE_REVERSAL` under the
  **same invoice id**; `restoreCreditNoteStock` writes `SALE_REVERSAL` under the **NOTE's** id; and
  `cancelCreditNote` writes `SALE` under the **NOTE's** id. So a COGS query that assumes
  `movement_type = 'SALE'` implies an invoice will silently drop rows. Also: `cancelInvoice` stamps
  its reversal `entryDate: istDateOf()` — the cancellation day, never the invoice's date — which is
  why report 6's COGS tie-out is asserted **with no date filter only**. Written up in full as
  RESOLUTION R7 in `context/REPORT_DEFINITIONS_S12.md`.

- **S12-5 (2026-11-19) — A REAL DATING BUG WAS FOUND IN THE POSTED BOOKS AND FIXED (`fadb6c8`).
  HE SHOULD KNOW THIS ONE.** `saveDraft` dated an invoice that carried no explicit date by
  `new Date().toISOString().slice(0, 10)` — the **UTC** calendar — while the whole app's business
  date is **IST (UTC+5:30)**, a rule already written into `journal-dimensions-schema.ts`. An
  invoice entered between 00:00 and 05:29 IST was therefore stored a day early; `invoiceEntryDate`
  reads that column back, so the **posted journal entry**, the P&L period, the General Ledger and
  the ageing reports all carried the wrong day. Across 31 March the sale landed in the financial
  year that had just closed. Treated as a bug against an already-settled rule rather than an open
  accounting question, so it was fixed (`istDateOf()`) with three tests
  (`src/database/invoice-date-ist.test.ts`) rather than stopping to ask. **Two read fallbacks
  remain** (`repository.ts:1678` and `:2374`) that still default a legacy NULL `invoiceDate` to a
  raw `created_at` timestamp — not fixed this session, recorded here so it is not forgotten.

- **S12-4 (2026-11-19) — R14 (ARCHIVE A CLOSED YEAR) IS DEFERRED TO A FUTURE VERSION.** His words:
  *"R14 is not needed, mark it for future versions."* It leaves the V1 scope entirely. **The build
  target is now R12 (banking)**, with R13 (cash flow) immediately after it in the pasted order.
  Nothing in R1–R13 depends on R14, so this removes work without leaving a hole.

- **S12-3 (2026-11-19) — THE STANDING ORDER FOR EVERY SESSION, IN HIS OWN WORDS, AND ACCEPTANCE
  REPORTS ARE PAUSED UNTIL THE BUILD REACHES R12.** His words: *"Pause on acceptance tests, do the
  tests in the above prompt, then will continue with development work and build everything till R12.
  Then till R12 will run all the tests for pending ones and the newly build and check the backend
  end to end."* and *"Mark this for every session."*
  **So the order is fixed, and supersedes S11-14's "one acceptance slice at a time" pacing:**
  (1) BUILD through R12 in his pasted order — the five missing R7 reports, the attachment API,
  stock-entry correction, the bill-discount inventory treatment, CSV/JSON import-export, backup and
  restore with integrity checks, then banking; (2) ONLY THEN run every test together — the seven
  pending acceptance slices AND everything newly built — and check the backend end to end.
  **The seven outstanding acceptance reports (R1, R2, R4, R4b, R5, R7, R8) are therefore PARKED,
  not cancelled**, and R7's acceptance now waits on R7 actually being finished (S12-2).
  **S12-1 still governs HOW they are run when they resume** (accounting logic is the bar, Sonnet or
  Haiku writes the tests by complexity, I review every figure and run every gate myself).
  **One conflict in the pasted prompt, flagged not silently resolved:** it asks for UI alongside each
  slice ("Add repository, API, UI, and tests") and for the frontend at item 9, while
  `context/RESUME_PROMPT.md` records that he builds the frontend himself. His own "check the backend
  end to end" settles it for now — **backend first through R12**; the frontend items (9 and 10) sit
  past R12 and will be put to him when the build reaches them.

- **S12-2 (2026-11-19) — R7 IS NOT FULLY BUILT, AND WAS WRONGLY CARRIED AS "BUILT, ACCEPTANCE
  OUTSTANDING". FIVE OF THE §13 REPORTS DO NOT EXIST.** Found while building the backend status
  table he asked for. Built and reachable: A/P ageing, sales by item / customer / business / tax,
  credit-note report, sales-return report, stock movement, transaction detail by account,
  transaction list by date, open invoices, inventory valuation. **Absent, with no function anywhere
  in `src/`:** (1) **customer statements** — `getSupplierStatement` exists, the customer side never
  did; (2) **stock ageing**; (3) **item profitability**; (4) **Collections** (the only
  `invoiceCollections` in the repo is internal cash-view plumbing at `repository.ts:481`, not the
  report); (5) **Customer Balance Detail**. The item and customer FILTERS that `REMAINING_BUILD_PLAN.md`
  listed as missing ARE built. **Consequence:** R7 acceptance can only cover what exists; the five
  absent reports are new development, not acceptance, and must be re-planned as a slice of their own.

- **S12-1 (2026-11-19) — ACCEPTANCE NOW MEANS "THE ACCOUNTING LOGIC IS SATISFIED", AND THE TESTS
  THEMSELVES ARE DELEGATED TO SONNET/HAIKU BY COMPLEXITY, WITH ME REVIEWING EVERY FIGURE.** His
  words: *"From now on acceptance report shall be meant accepted if it satisfies the accounting
  logic rest will be figured out later. So you can use sonnet/haiku depending on complexity to do
  the acceptance tests and finish this backlog. You review the work done and output of acceptance
  yourself and close this backlog."*
  **What this changes from S11-14:** (a) acceptance no longer waits on HIS signature of each figure
  — a slice is accepted when the accounting is demonstrably right, and anything else found later is
  a separate defect; (b) **R8 is NO LONGER BLOCKED behind the discount slice (S11-1)** — its
  accounting logic (purchase returns, payment cancellation by reversal, bill discount as posted) can
  be accepted on its own, and the odd-paise remainder stays an open build question, not an
  acceptance blocker; (c) the model choice is mine to make per slice, and I review and run every
  gate myself. **What it does NOT change:** I still derive the expected figures from the accounting
  BEFORE looking at what the code returns (S11-14), and **an `ACCEPTANCE` test he has personally
  signed — R3, R4c — is still untouchable** (`CLAUDE.md`).

- **S11-22 (2026-11-18) — ITEM 16 / S11-11 BUILT AS A VISIBLE ROUNDING LINE ON THE CASH P&L, NOT AS
  A POSTED ENTRY. His words were not buildable literally, and this records why.** He said *"adjust
  automatically through a designated rounding account where necessary, ensuring the final
  transaction balances exactly. Never silently ignore discrepancies."* **There is no transaction to
  balance.** The gap lives ONLY in the derived CASH view; the posted ledger is already exact to the
  paise because `postJournalEntry` refuses an unbalanced entry. **Posting a journal entry to close
  the gap was rejected and must stay rejected:** it would be a posting created because a REPORT was
  run, carrying whatever date the report ran on, which breaks S1-6 (a reported month cannot move).
  So the adjustment belongs in the report. **His principle is honoured where the gap actually is.**
  **The mechanism, for whoever reads this cold:** a payment recognises each line as
  `round(line x paid / total)` (`allocateProportionally`, `accounting/engine.ts:351`). Each line is
  rounded on its own, so the shares need not sum to the cash that moved. **Worked by hand, not read
  off the code:** a Rs 118 invoice (SALES 10000, CGST 900, SGST 900 paise) part-paid Rs 50 gives
  4237 + 381 + 381 = **4999 paise against 5000 collected** — one paise short. It is
  self-correcting: `allocateProportionally` telescopes, so at full collection every line is exact.
  **His ruling, asked as a straight either/or with both reports drawn out: SHOW THE ROUNDING LINE.**
  Income and GST keep their true proportional shares and a visible `ROUNDING` line carries the
  difference, so the cash P&L ties to cash exactly. He rejected absorbing the paise into the
  largest line — that also balances and loses no money, but you cannot see it, and "never silently
  ignore" is his own phrase. The line vanishes once invoices are fully collected.
  **Three things the build must get right, each a trap:** (a) the account is ONE `ROUNDING` account
  and the amount is **signed** — the gap goes both ways (a Rs 118 invoice part-paid 7 paise
  recognises 8), so a negative rounding line is correct and must not be split into an income side
  and an expense side; (b) **the tolerance is checked PER DOCUMENT, never on the report total.**
  Each line can round by at most half a paise, so one allocation cannot be adrift by more than
  about half its line count — but a report covering many documents legitimately sums many such
  gaps, so a bound applied to the aggregate would fire on correct arithmetic. Beyond the per-document
  bound it is NOT rounding, it is a defect, and it must raise rather than absorb — that is the
  "never silently ignore" half; (c) it applies to **every document type in the cash view**, not just
  invoices: a bill's expense and input-GST shares are rounded the same way, and if they are left
  alone the cash view's expenses stop tying to the cash actually paid out.
  **Accrual basis is untouched** — it has no gap to close.

- **S11-21 (2026-11-18) — BACK-DATING INTO AN ALREADY-REPORTED MONTH IS ALLOWED, BUT NEVER
  SILENTLY.** He chose "allow it, but warn" over allowing it silently and over refusing it. The
  date he types is honoured; the app says plainly that it falls in a month already passed and that
  those figures will change, and he confirms. **Refusing was rejected for a reason worth keeping:**
  goods that genuinely came back in January must be recordable in January, and a rule that forbids
  it would make the books less true, not safer. **Silence was rejected because of S11-3** — "do not
  silently rewrite historical reports". **Backend shape, since there is no UI:** finalizing a note
  dated in a calendar month earlier than the current IST month is REFUSED unless the caller passes
  an explicit confirmation flag, and the refusal names the date and the month it will move. The
  same two-step shape as S11-7 (a bank match asks before posting). The financial-YEAR lock is
  unchanged and still absolute — this warning only governs an earlier month inside an OPEN year.
  **An inconsistency this creates, to put to him later:** a purchase return (v19) already carries
  its own date and can be back-dated with no warning at all. Either it gets the same guard or the
  difference needs a reason. **Not changed in this slice** — he was asked about credit notes.

- **S11-20 (2026-11-18) — A CREDIT NOTE WITH NO DATE TYPED STILL POSTS AT FINALIZE. S4-8 SURVIVES
  AS THE DEFAULT; S11-4 IS OPT-IN.** Settling a real collision between two of his own rulings,
  found when the v20 build turned `ACCEPTANCE S4-8` in `customer-credits.test.ts` red (it expected
  the entry on 2026-02-10 and got 2026-01-25 — the amounts were all correct, only the month moved).
  **The history matters:** originally a note took its date from `created_at`, the draft-save
  stamp, which back-dated a February finalisation into January and re-measured it (January's cash
  expenses jumped from 2,400 to 3,257.14 after the fact). On 2026-11-17 he ruled **S4-8 — date it
  at finalize** — and explicitly accepted the trade-off, buying the S1-6 guarantee that a reported
  month cannot move. S11-4 hands that ability back.
  **His ruling: no date typed means the note posts on the day it is FINALIZED, exactly as now.**
  A note is back-dated only when he deliberately types a date. **Why this is the right split, in
  his own words' terms:** he asked that the transaction date be *"specified independently"* —
  specified, not guessed. Defaulting to the draft-save date (the other option, and what the first
  build did) guesses a transaction date out of a creation timestamp, which is the precise confusion
  his own S11-4 tells us to separate. **Consequences:** `ACCEPTANCE S4-8` passes UNCHANGED and
  needs no re-signing, so no figure he has accepted moves; `note_date` must be left **NULL** when
  no date is given, and `getCreditNote` must NOT fall back to `created_at` for NULL (the first
  build's fallback is what produced the failure); `finalizeCreditNote` posts on `note_date` when
  it is set and `istDateOf()` when it is not. **The test's title and doc comment must be amended**
  to say it now pins the DEFAULT rather than the only behaviour — the figures stay untouched.

- **S11-19 (2026-11-18) — ITEM 9, R9 ATTACHMENTS USE BASE64 INSIDE ORDINARY JSON. Taken as the
  default because he did not answer it.** His message for item 9 repeated the accounting block
  already recorded as S11-1 to S11-5 — evidently a paste in place of an answer, not an answer. The
  default needs **nothing from him**: base64 installs no package, and `@fastify/multipart` would
  need his hands because npm is not on PATH in a tool shell, which hard rule 2 would require him to
  approve anyway. **So base64 is the choice that respects "ask before installing" by not needing to
  ask.** One consequence to build: Fastify's default `bodyLimit` is **1 MB** and base64 inflates a
  file by about 33%, so a 1 MB PDF arrives as ~1.4 MB and would be rejected — `bodyLimit` must be
  raised deliberately on the attachment routes. If he ever wants large attachments, swapping to
  multipart stays contained inside `src/attachments/`. **This closes the R9 gate.**

- **S11-18 (2026-11-18) — ITEM 8, `.gitignore`: he has relaxed the question, and it is already
  committed.** His words: *"If it is not needed, or if it is not meant to be committed, or push,
  you can keep it local. Thats not a issue."* It went in as **f4f252f** at the close of session 10
  (S11-12), which is the right outcome regardless: ignoring `.codebase-memory/` belongs in the
  repo, because the folder is a machine-local search index that no clone should ever carry. **It
  stays committed.** Not reverted — reverting a correct commit on his general "not an issue" would
  be reading permission into a shrug.

- **S11-17 (2026-11-18) — ITEM 7 ANSWERED AND CLOSED: THE SLOW FIRST PUSH *WAS* A SIGN-IN WINDOW,
  AND HE CLEARED IT BY HAND.** His words: *"Yes, I myself by hand fixed this push issue by signing
  into the Github when needed. And now you are able to make the push."* So of the two explanations
  carried out of session 8, the first is the true one: Git Credential Manager opened a GitHub
  sign-in window, the 60-second attempt was it waiting on him, and he completed it at the screen.
  **What follows, and must not be lost:** the credential is his and was renewed by hand, so it
  **can lapse again** — and when it does, a push will block on a pop-up he may not be there to
  click. **Therefore: never leave a push in the foreground (the tool timeout kills it and the
  failure looks like "pushing does not work" — the exact false fact S8-5 had to undo); always run
  it in the background; and always ask him first** (hard rule 4 — "yes, commit" is not "yes,
  push"), even though he has now twice said pushing is fine.

- **S11-16 (2026-11-18) — ITEM 6 CLOSED: THERE IS NO REAL DATABASE, SO THE R4c BACKFILL HAS NOTHING
  TO RUN AGAINST.** His words: *"Whatever db files are there, its on repo only, However, that
  session said something about making of a temporary database and meet the test on it, and then
  have, may have removed that Database file."* **His recollection is correct and it is verified:**
  a search of the whole repo for `*.db` and `*.sqlite*` (excluding `node_modules`) returns
  **nothing**, `git ls-files` tracks no database at all, and the default path
  (`src/api/main.ts:4` — `BOOK_BUDDHA_DATABASE ?? "book-buddha.db"`) does not exist on disk. The
  throwaway database session 10 built for the R4c scenarios was in the scratchpad and is gone, as
  intended. **So scenario 2's figures stay what `R4C-WORKINGS.md` already says they are —
  invented, demonstrating the shape of the problem, not his books.** The item reopens only when he
  has real books: then the dry run goes against a **copy**, read-only, he reads his own numbers,
  and he decides. **His live file is never touched, and the copy is never made by me** —
  `BOOK_BUDDHA_DATABASE` may point outside this repo.

- **S11-15 (2026-11-18) — ITEM 13, THE FEATURE DESIGN IS APPROVED AS THE V1 DESIGN.** His word:
  *"Agreed on 13 too."* `Feature Design - Bank Categorization, Bill OCR & Archive (V1).md`
  (repo root, sections A–H) is no longer "unapproved" — it is the V1 design for **R12 banking**,
  **bill OCR**, and **R14 archive**, on the basis of S11-6 (archive = masters only), S11-7 (a bill
  match asks before posting) and S11-8 (auto-created holding accounts). **One amendment follows
  from S11-8:** §D6 of that document assumes a SINGLE `Uncategorized` account; he asked for two,
  an income side and an expense side, so §D6 must be amended before the slice is built. Approval
  builds nothing by itself — it moves the document out of "blocked on the owner" (closing the
  three §H open items carried since S1-2) and queues the tidy-up pass through the Design Document
  (§1.5/§17), APP_FLOW, PRD and Features List that the document's own status line calls for.

- **S11-14 (2026-11-18) — ITEM 18, HOW THE REMAINING SEVEN SLICES GET ACCEPTED: I BUILD THE
  WORKINGS, SONNET WRITES THE TESTS, I REVIEW, AND HE READS ONE PLAIN-ENGLISH REPORT PER SLICE.**
  His words: *"Can you yourself make the tests for each and give me the report at the end. Make
  sonnet do the test you give to him and you review and if still unsure ask them else can move on.
  However, make a simple plain english report file of all the test that you will run to understand
  what you did, what test you run, what you actually tested, expected and actual output and
  difference. In simple readable format."* And on pace: *"Keep the order and pace default: one
  slice at a time."*
  **The loop per slice, fixed by this:** (1) I derive the expected figures from the spec and the
  accounting, NOT from what the code currently returns — deriving them from the code would only
  prove the code agrees with itself; (2) Sonnet writes the tests to those figures; (3) I run them
  and review; (4) **I escalate to him only where I am genuinely unsure**, otherwise I move on;
  (5) a **plain-English report file per slice** — what the slice does, each test run, what it
  actually tested, expected vs actual, and the difference where they disagree. Format follows
  `R4C-WORKINGS.md`, which he accepted, but in his language, not test language.
  **Order: R4 (opening balances) first**, because the default "R8 first" is now blocked behind
  S11-1; then one at a time through R4b, R1, R2, R5, R7, and **R8 last**, after the discount slice.
  **What this changes about acceptance:** his standing rule in `CLAUDE.md` is *"Acceptance = the
  user's hand-worked figures, not a passing technical test."* He has delegated the working-out,
  not the judgement — the report is what he judges, and a disagreement I find must be reported as
  a disagreement, never quietly reconciled.

- **S11-13 (2026-11-18) — ITEM 17, 7d AND 8c ARE ACCEPTED ON TRUST, NOT HAND-VERIFIED. RECORD THE
  DIFFERENCE.** His words: *"Unsure of this figures but can proceed if everything is working
  well."* The figures were his own, given on 2026-11-15, and the app reproduces all of them as
  `ACCEPTANCE` tests — but he did **not** re-work them this time. **So 7d and 8c are NOT the same
  grade of sign-off as R3 and R4c**, which he worked through figure by figure (and in R4c's case
  found a real defect doing it). They are recorded as **accepted on trust, conditional on the
  slice genuinely working** — the condition he attached. They come back to him if anything later
  contradicts them. **Hand-verified: R3, R4c. Accepted on trust: 7d, 8c. Outstanding: R1, R2, R4,
  R4b, R5, R7, R8** — seven, down from nine.

- **S11-12 (2026-11-18) — ITEM 19 AND ITEM 8 ARE CLOSED BY ACTION: both were committed at the end
  of session 10, before he was asked.** His question was *"Commit is now done, right?"* — **yes.**
  `git status` is clean, branch `autonomous/book-buddha-finish`, nothing unpushed. The trial-balance
  fix is **d23a609** *"Trial balance: report balances, not gross movements (owner-found)"* (the
  seven files of item 19); `.gitignore` went on its own as **f4f252f** (item 8's default); the
  context files followed as **06bbfa2** and **f5213f5**. So the RESUME_PROMPT text *"HE DID NOT
  ANSWER THIS, SO IT IS STILL UNCOMMITTED"* was already stale when it was written. **Nothing has
  been pushed, and nothing will be without asking him again.**

- **S11-11 (2026-11-18) — ITEM 16, the one-paise gap: NOT acceptable as-is. A tolerance plus a
  named rounding account.** His words: *"Allow minor rounding differences within a defined
  tolerance. Automatically adjust through a designated rounding account where necessary, ensuring
  the final transaction balances exactly. Never silently ignore discrepancies."* This **overrides
  the default** ("acceptable, it is exact once fully collected"). Work implied: a `ROUNDING`
  account in the chart, a stated tolerance, and the adjustment posted — not absorbed.

- **S11-10 (2026-11-18) — ITEM 15, the general ledger shows the TRANSACTION DATE he entered.**
  Default approved: *"Display the actual transaction date entered by the user. Maintain the
  posting/creation timestamp separately for audit purposes."* `GeneralLedgerRow.date` = `entryDate`;
  the posting timestamp stays stored and available to the audit trail. Same principle as S11-4.

- **S11-9 (2026-11-18) — ITEM 14, a report for a fair that does not exist returns an ERROR.**
  Default approved: *"Return a clear error explaining that the selected fair does not exist. Do not
  generate an empty report that could be mistaken for zero sales."*

- **S11-8 (2026-11-18) — ITEM 12, the holding accounts are AUTO-CREATED and renameable.** His
  words: *"Automatically create appropriate default accounts, such as Uncategorized Income and
  Uncategorized Expense. Allow users to rename them while preserving their account types."* Note he
  split one account into **two** — an income side and an expense side — which the default did not
  say. The rename must not be allowed to change `type`.

- **S11-7 (2026-11-18) — ITEM 11, a bank line that matches a bill ASKS BEFORE POSTING.** Default
  approved: *"Ask for confirmation before posting - Agreed."* Consistent with his no-auto-post rule
  (FD §H, D5).

- **S11-6 (2026-11-18) — ITEM 10, archive covers MASTERS ONLY in V1.** His words: *"Masters only in
  V1; retain documents and audit history."* Documents and the audit log are never archived away.

- **S11-5 (2026-11-18) — ITEM 5, income accounts: one default sales account NOW, but the design
  must carry an income account PER ITEM.** His words: *"Keep one default sales account initially,
  but support income account mapping at the item/service level so different product categories can
  eventually use separate income accounts without requiring manual account selection on every
  invoice."* This goes **further than the default** ("one income account now, revisit when he wants
  the split"): the mapping lives on the item master, not on the invoice screen — he never wants to
  pick an account while invoicing. **Consequence for what is already built:** the hardcoded
  `SALES` debit in `finalizeCreditNote` (`repository.ts:1401`) is latent today but becomes a real
  defect the moment item mapping exists — a credit note must credit back the SAME income account
  the invoice used. Fix it when the mapping slice is built, not before.

- **S11-4 (2026-11-18) — ITEM 4, A CREDIT NOTE GETS ITS OWN DATE. Default approved, and it is
  build work.** His words: *"Maintain a separate transaction date and creation/finalisation
  timestamp. Allow the transaction date to be specified independently."* One migration (**v20**);
  existing notes keep their finalise date as their transaction date. The pattern to copy is the
  purchase return (v19), which already carries its own date. Same principle as S11-10.

- **S11-3 (2026-11-18) — ITEM 3, cancelling a receipt: keep the original, keep the trail, respect
  the lock.** His words: *"Preserve the original transaction and its audit trail. Do not silently
  rewrite historical reports. Record cancellations and reversals in the appropriate accounting
  period, respecting closed-period restrictions."* The default (leave as built, warn in the R13
  cash-flow report) satisfies "do not silently rewrite" only if the warning is actually built —
  **so the warning is now required, not optional.** The harder half is "respecting closed-period
  restrictions": today the cash view is derived from live receipts and nothing is posted for the
  financial-year lock to refuse, so cancelling an October receipt in December still moves October's
  cash profit. Settling that is its own slice, to be scoped with R13.

- **S11-2 (2026-11-18) — ITEM 2, freight on a purchase return: reverse only what is actually
  refunded.** His words: *"Non-refundable freight should remain an expense. Reverse only amounts
  actually refunded or recoverable. If freight was capitalised into inventory, account for it
  accordingly."* The built behaviour (no clawback of freight) **matches this for freight that was
  expensed** — which is what `PURCHASE_EXTRA_CHARGES` does today. The second sentence is the live
  part: once S11-1 moves discount into inventory cost, the same question is asked of freight, and
  capitalised freight must come back out of the layer on a return. **This item is downstream of
  S11-1 and is scoped with it.**

- **S11-1 (2026-11-18) — ITEM 1, THE DEFAULT IS OVERRULED: A TRADE DISCOUNT MUST REDUCE THE COST OF
  THE STOCK, NOT BE BOOKED AS INCOME.** His words: *"Trade discounts must reduce the actual
  inventory purchase cost rather than being recorded as income. Distinguish these from
  early-payment or settlement discounts, which may have different accounting treatment."* This is
  AS 2 and it reverses what v18 built. **What is built today:** `postPurchaseBill`
  (`accounting/engine.ts:264`) credits the whole discount to `PURCHASE_DISCOUNT` ("Discount
  Received", INCOME) and the stock layer is carried at the FULL list cost — so until the goods
  sell, both inventory and this year's income are overstated by the discount.
  **What this answer requires:** (a) the discount is spread into the goods cost before the layer is
  written; (b) `PURCHASE_DISCOUNT` survives but only for **settlement / early-payment** discounts,
  which are a financing gain and stay income — so the bill needs to tell the two kinds apart;
  (c) the ACCEPTANCE figures in `src/database/bill-discount.test.ts` change, so R8 cannot be put to
  him for sign-off until this is done. **The hard part, named in session 9 and not solved:** a
  stock layer stores an integer `unit_cost_paise` (`purchasing-schema.ts:83`), so Rs 150 off a
  7-unit bill does not divide into equal whole-paise unit costs. The remainder must be put
  somewhere deliberately — it cannot be rounded away, because the layer value must still tie to the
  INVENTORY balance to the paise. **This is a build slice of its own, and it is the largest piece
  of work his nineteen answers have created.** S11-2 rides on it.

- **S10-7 (2026-11-18) — HOW THE REST OF THE BACKLOG GETS CLEARED: he answers it cold, in
  writing, as the opening message of session 11.** His words: *"Pause on this, I will answer all of
  them, as my starting prompt in next session."* Session 10 put every remaining open item to him as
  **one numbered batch of nineteen questions**, each carrying a default he can approve in a word —
  his own instruction earlier in the session was *"Ask all the queries together"*, which overrode
  the one-at-a-time rule in `RESUME_PROMPT.md` for this batch. **The nineteen questions, verbatim
  and with their defaults, are the top block of `context/RESUME_PROMPT.md`.** They are NOT
  duplicated here, so that there is only ever one copy to go stale. Each answer he gives becomes
  its own **S11-n** entry in this file, dated, in the words he used; a default he waves through in
  a batch is recorded as approved by batch, with the default's wording, not written up as though
  he had argued it out. Items 1, 4, 5 and 9 of that list can change code that already exists, so
  they get said out loud the moment his answer lands. **Nothing in the batch may be re-asked from
  scratch and the list must not be re-derived** — it took a session to assemble, and three of its
  items (Subscriptions, the four R4c decisions, S7-2) were only kept out of it because the record
  showed he had already ruled.
- **S10-6 (2026-11-18) — R4c IS SIGNED OFF. OWNER ACCEPTANCE, the SECOND slice to get there after
  R3.** He reviewed the R4c figures, **rejected one and accepted the rest**. The rejection became
  S10-5 (the trial balance printed gross movements; now Rs 15,250 a side). The six figures he
  signed, in his own words "all other validated figures": opening stock **Rs 10,000** credited to
  `OPENING_BALANCE_EQUITY` · stock adjustment **Rs 1,250** credited to `STOCK_ADJUSTMENT` ·
  **accrual net profit Rs 2,750** · **cash net profit Rs 1,500** · **closing inventory Rs 8,750**,
  equal to the stock valuation to the paise · **balance sheet Rs 12,750**. `ACCEPTANCE R4c` in
  `stock-journal.test.ts` is retitled from "(figures unconfirmed)" to **"(CONFIRMED S10-6)"** and
  `R4C-WORKINGS.md` is headed APPROVED, with the correction and the old figures kept visible.
  **With S10-1 to S10-4 settling its four decisions, R4c is fully closed except one thing: the
  backfill has still never been run against his real database, and must not be without his
  explicit say-so.** **Acceptance still outstanding for NINE slices** — 7d, 8c, R1, R2, R4, R4b,
  R5, R7, R8 — **and none of them has a workings document yet**, so none can be signed in
  conversation until one is written per slice. (Both HOT and the session-9 resume brief said
  "nine slices await, only R3 signed off"; the list named TEN. The count was wrong, not the list.)

- **S10-5 (2026-11-18) — OWNER-FOUND DEFECT, FIXED: THE TRIAL BALANCE WAS PRINTING GROSS
  MOVEMENTS, NOT BALANCES. He caught it in the R4c acceptance figures.** Reviewing R4c he said the
  trial balance must total **Rs 15,250** a side, not Rs 17,750, and that the extra Rs 2,500
  duplicated on each side had to go while the report still reflected the journal entries.
  **He was right.** `getTrialBalance` (`repository.ts`) passed `getReportAccountRows` straight
  through, and that helper returns `SUM(debit_paise)` and `SUM(credit_paise)` **per account** — the
  gross movement. So INVENTORY read **Dr 11,250 / Cr 2,500** instead of the **Dr 8,750** actually
  held, and every account with activity on both sides inflated BOTH totals by the same figure.
  **Why it survived nine sessions and 528 tests: it always balanced.** The R4c acceptance test
  asserted only `debits === credits`, which is true of a gross trial balance too. A balanced
  report is not a correct one — the lesson to carry.
  **THE FIX, presentation only:** `getTrialBalance` now nets each account to `debit - credit` and
  puts the result on ONE side, zeroing the other. An account netting to exactly nil is **kept at
  0/0** (his sub-choice, so the report still shows it had activity). **Nothing else changed:** the
  P&L already netted (`creditPaise - debitPaise`), the balance sheet works from `balancePaise`, and
  the UI's R4c tie-out computes `debitPaise - creditPaise` — identical before and after. No
  posting, no migration, no other report.
  **FOUR tests went red; all four pinned the OLD gross shape and none was an `ACCEPTANCE` test**
  (every `ACCEPTANCE` test passed untouched, so no figure he has accepted moved):
  `report-filters` and `report-fair-filter` each compared the report against a raw
  `SUM/GROUP BY` query — now netted the same way, regression intent unchanged · `purchasing` (API)
  pinned PAYABLES Dr 3,800 / Cr 11,800, now **Cr 8,000**, and an EXPENSE booked-then-cancelled,
  now the 0/0 row · `repository.test` pinned INVENTORY Cr 3,500, now **Cr 1,500**.
  **That last one is worth knowing:** in that fixture inventory nets to a CREDIT while stock is
  held, because a bare `PURCHASE` movement posts nothing yet FIFO still consumes it (S7-1(d)).
  Netting makes that hole **visible** instead of hiding it in the gross columns.
  **The R4c acceptance test now pins Rs 15,250 a side and the INVENTORY row at Dr 8,750** — the
  assertion that would have caught this. Gates after the fix: **528/528 in 44 files, tsc clean,
  vite build clean.** `R4C-WORKINGS.md` corrected, with the old figures and the reason kept visible.

- **S10-4 (2026-11-18) — OWNER RULING: BUILD THE STOCK-REVERSAL SLICE, AND BUILD IT BEFORE R9.
  This closes R4C-WORKINGS decision 4 AND the carried finding S7-2 — one answer, both items.**
  His words: "Yes, before R9." **The gap:** `addStockMovement` requires a POSITIVE quantity and
  there is no reversal or delete — the only public operations are add and list. So shrinkage and
  breakage have no way in, and since R4c a mistyped opening quantity is wrong in the stock reports
  **and** in `OPENING_BALANCE_EQUITY`, with no correction path. That sits against
  **cancel-with-reversal**, a fixed rule of this project.
  **Scope as put to him and accepted:** a negative adjustment plus a reversal for an existing
  movement, posting `Dr STOCK_ADJUSTMENT / Cr INVENTORY`; **refusing to remove more than the FIFO
  layers actually hold**; **refusing a locked financial year**. Sized to him as roughly R9's size.
  **BUILD-ORDER CHANGE, recorded here because it supersedes the session-9 brief:** the order is now
  **stock reversal → R9 attachments → R10 → R11 backup → R12 banking → R13 cash flow → R14
  archive.** The slice takes the next free migration version if it needs one (v20 was free at the
  close of session 9). Note for whoever builds it: the removal side must respect `getStockLayers`'s
  replay semantics (S10-2) — a reversal is NOT a back-dated layer.

- **S10-3 (2026-11-18) — OWNER RULING: a stock recount STAYS OUT of the cash-basis P&L.**
  R4C-WORKINGS decision 3 of 4, settled. His words: "Leave it out." The figures put to him are the
  app's own, from R4C-WORKINGS scenario 1 (produced by running it, not hand arithmetic): a recount
  finding 5 atlases at Rs 250 credits `STOCK_ADJUSTMENT` Rs 1,250, so **accrual net profit
  Rs 2,750** while **cash net profit is Rs 1,500** — the recount is absent from the cash view.
  Rationale accepted: a recount moves no money, so a cash-basis statement has nothing to recognise.
  This confirms S7-1's "pinned in a test, deliberately not changed" as deliberate POLICY rather
  than an assistant's default. **No code change, no rework.** If it is ever reversed, the cash-basis
  walk would have to visit `STOCK_MOVEMENT`-sourced entries, which it never does today.

- **S10-2 (2026-11-18) — OWNER RULING: a back-dated stock entry dates the ENTRY ONLY; the stock
  LAYER stays at the end of the FIFO queue.** R4C-WORKINGS decision 2 of 4, settled. His words:
  "Keep it as built." **Why it is not cosmetic, verified in the code this session:**
  `getStockLayers` (`repository.ts:3886`) stores nothing about which lot a sale consumed — it
  REPLAYS every movement from scratch, `ORDER BY occurred_at, rowid`, on every call. So a layer's
  date decides, today and retrospectively, what the app believes a sale months ago consumed.
  **The figure put to him** (worked from the code, not from a run, and labelled as such when
  asked): buy 10 @ Rs 250 on 1 Sep, sell all 10 on 20 Sep (COGS Rs 2,500 posted, inventory nil),
  then on 10 Nov enter 10 older atlases @ Rs 180 as opening stock dated 1 Apr. **As built:** ledger
  inventory Rs 1,800, stock report Rs 1,800, **out by Rs 0.** **If the layer were back-dated too:**
  the April lot jumps ahead of the September sale, the stock report says Rs 2,500 against a ledger
  of Rs 1,800 — **a Rs 700 hole**, with Rs 2,500 of COGS already posted on an issued invoice and no
  document to explain the gap. Keeping the layer at the end is the only version where the INVENTORY
  account and the stock valuation agree **by construction**, which is R4c's whole purpose.
  **The cost he accepted:** the stock-movement report lists such a movement in ENTRY order (10 Nov)
  while its journal entry is correctly dated 1 Apr, so the two reports disagree about where it sits
  in time. No figure is wrong; it is presentation, and fixable separately by sorting that report on
  the entry date. **No code change, no rework: this confirms what is built.**

- **S10-1 (2026-11-18) — OWNER RULING: opening stock KEEPS the one-business rule and the
  refusal.** R4C-WORKINGS decision 1 of 4, carried five sessions, now settled. An item belongs to a
  *company* but a journal entry needs a *business*, so R4c's `Dr INVENTORY / Cr
  OPENING_BALANCE_EQUITY` has to be filed under one business and the item alone does not say which.
  **As built, and now confirmed:** with exactly ONE business on the company the app uses it
  silently; with TWO OR MORE it **refuses and names them** rather than guessing. His words: "Keep
  the refusal." Rationale put to him and accepted: the refusal is the safe half — it never files
  capital (Rs 10,000 of Opening Balance Equity on the 40-atlas example) under the wrong business.
  **The consequence he accepted deliberately: opening stock can no longer be entered before a
  business exists**, and the app says so in plain words. Rejected: always requiring the business to
  be typed — safer in theory, needlessly fiddly in the common one-business case. The rule stays in
  the single helper `resolveStockMovementBusiness`, so reversing it is a one-line change.
  **No code change, no rework: this confirms what is built.**

- **S9-1 (2026-11-18) — ASSISTANT FINDING, OWNER DECISION PENDING: a bill discount (v18) does
  not reduce what the stock is carried at.** The discount credits its own INCOME account
  (`PURCHASE_DISCOUNT`) and INVENTORY is debited at FULL line cost. Netting it into the goods cost
  was ruled out by the data model, not by preference: a stock layer holds an **integer**
  `unit_cost_paise`, so a header discount cannot be pushed into it exactly, and a bill of pure
  stock lines has **no expense debit** to net against - netting there drives EXPENSE to a credit
  balance, the same shape as the SALES-in-debit hole closed in session 8. Debiting INVENTORY in
  full is also what keeps the INVENTORY ledger equal to the stock-layer value **by construction**.
  **The trade-off for him to rule on: under AS 2 a trade discount normally reduces the cost of
  the inventory.** Net profit is identical either way; what differs is the timing (discount income
  now, versus a lower COGS when the goods sell) and the balance-sheet carrying value.

- **S9-2 (2026-11-18) — ASSISTANT DECISION, OWNER MAY OVERRULE: a purchase return claws back the
  bill's DISCOUNT in proportion, but NOT its EXTRA CHARGE.** Returning a discounted bill in full
  must give back exactly what was owed, so the discount comes back with the goods (and the return
  that completes the bill absorbs the remaining headroom, so it lands on nil rather than stranding
  a paisa). Freight **in** is treated differently: it was really incurred on the inward journey
  and a supplier does not refund it because the goods later went back. Say if it should be
  reversed in proportion too - it is a small change.

- **S9-3 (2026-11-18) — CORRECTION OF A RECORDED FACT: S7-2 never blocked purchase returns.**
  HOT.md carried "purchase returns are BLOCKED on S7-2 (stock cannot go out in reverse)" from
  session 8. That was wrong: `getStockLayers` already understands `PURCHASE_REVERSAL` and removes
  the purchase's **own lot** (matching source id AND unit cost), never the oldest layer, which is
  the only correct behaviour when goods go back to the supplier they came from. **S7-2 itself
  still stands exactly as written** - there is no reversal path for a *user-entered*
  `addStockMovement`. Only the "blocks R8" inference was false, and nothing had to be built.

- **S9-4 (2026-11-18) — CORRECTION OF A RECORDED FACT: there is no separate `web` tsc gate.**
  HOT.md listed "web tsc clean" as a fourth gate. `web/tsconfig.json` does not exist and the root
  `tsconfig.json` has `"include": ["src"]`, so `tsc.cmd -p web/tsconfig.json` exits 2. The web
  side is covered by the **vite build**. Three gates, not four.

- **S8-5 (2026-11-17) — A FALSE FACT CORRECTED: pushing DOES work from a tool shell.** Sessions
  4-8 carried "a tool shell CANNOT push (no tty for the credential manager)" in the resume brief
  and acted on it for four sessions. Nobody re-tested it. Measured today, dry-run only, on
  `autonomous/book-buddha-finish`: with `GIT_TERMINAL_PROMPT=0` alone it exited 0 on a clean
  fast-forward but took **over 60s** and the tool timeout killed it first — which is exactly what
  "cannot push" looks like from the inside. Re-run with Git Credential Manager's own interactivity
  also off (`GCM_INTERACTIVE=never`, `-c credential.interactive=false`) it exited 0 in **3
  seconds**. So a credential is stored under `credential.helper=manager` and works with every
  prompt shut off; `gh` is not logged in and is not needed. **STILL UNRESOLVED:** whether the slow
  first attempt was GCM opening a sign-in window that the owner completed at the screen, or just a
  slow first fetch — ask him. If a window appeared, the credential can lapse and the next first
  push would block on a popup, so never run one in the foreground. **The lesson generalises: a
  hung command is not a broken capability.** A timeout was written down as an impossibility and
  inherited as fact. Re-run in the background before recording a limitation. **Permission is
  unchanged — ask him before every push, feature branch only, never `main`.**
- **S8-4 (2026-11-17) — ASSISTANT FINDING, NOT FIXED: a credit note has no date of its own, so a
  return cannot be back-dated.** `CreditNote` (`src/accounting/types.ts`) carries no date field, so
  its journal entry is dated the day it is FINALIZED. A return against a May invoice therefore
  lands in today's month, and a return that belongs in a closed period cannot be entered there at
  all. Found while wiring the sales reports: a date-filtered sales report nets off a credit note
  that the filter should have excluded. **Pinned in a test** (`reports-wiring.test.ts`) with the
  reason rather than changed — giving credit notes a date is a schema change, not report wiring.
- **S8-3 (2026-11-17) — `GeneralLedgerRow.date` IS NOW `postedAt`; the ledger presents
  `entryDate`.** The carry-over from S5-7 is settled. The field held the POSTING timestamp while
  being called "date" and rendered as one, so a back-dated entry appeared under today — visible on
  screen with four invoices dated 2025-03 to 2026-06 all showing 11/17/2026. **Renamed rather than
  redefined**, so the compiler found every reader; the only one was the ledger table. `entryDate`,
  the transaction date, already existed beside it.
- **S8-2 (2026-11-17) — THE AGEING REPORTS' `asAtDate` AGES, IT DOES NOT RECONSTRUCT.** A document
  dated after the as-at date is excluded, but **settlement is counted as it stands today**. So the
  report answers "how old is what is still owed, counted from this date", NOT "what was owed on
  that date": an invoice raised in March and paid last week reads as settled even when asked as at
  April. A true as-at position needs the open-items query to date settlements too. **Stated on the
  type**, not implied away. Also: the exclusion applies **only when a date was asked for** — with
  none, an invoice dated tomorrow is still owed now, and dropping it would hide a real debt.
- **S8-1 (2026-11-17) — R8 AS BUILT: cancelling a payment corrects ACCRUAL today but rewrites the
  CASH view's ORIGINAL period. THE ASSISTANT'S CHOICE, OPEN TO REVERSAL — a decision for the
  owner.** `cancelPayment` marks the row, leaves the original entry exactly as posted and posts a
  reversing entry dated TODAY, so accrual is corrected in the current period and the old one is
  untouched. But the **cash view is DERIVED from the documents, not posted**: a cancelled receipt
  simply stops being recognised, so the cash P&L of the month the money came in changes
  retrospectively — and **the financial-year lock does not protect it, because nothing is posted
  for the lock to refuse**. Proved live: May's cash profit went 100,000 → 0 on cancellation while
  accrual stayed 100,000. **Pinned in a test, deliberately not changed.**

- **S7-2 (2026-11-17) — ASSISTANT FINDING, NOT FIXED: a stock movement cannot be reversed,
  deleted or entered negative, and R4c makes that hurt more.** The only public operations are
  `addStockMovement` and `listStockMovements`; there is no reversal and quantity must be positive
  (the upward-only gap first flagged in **S5-3**). Before R4c a mistyped opening quantity was wrong
  in the stock reports alone; now it is also wrong in `OPENING_BALANCE_EQUITY`, with no correction
  path — which sits badly against **cancel-with-reversal**, a fixed rule of this project.
  **Recommended as its own small slice** (negative adjustment + movement reversal, `Dr
  STOCK_ADJUSTMENT / Cr INVENTORY`, refusing to remove more than the FIFO layers hold and refusing
  a locked year). Put to the owner as decision 4 of `book-buddha/R4C-WORKINGS.md`. **Not built.**
- **S7-1 (2026-11-17) — R4c AS BUILT (`b932d26`, `c844e90`): hand-entered stock reaches the ledger.
  FOUR CHOICES WERE THE ASSISTANT'S, inside the owner's S5-3 ruling, and all four are open to
  reversal — they are decisions 1–4 of `book-buddha/R4C-WORKINGS.md`, awaiting his word.**
  (a) **NO MIGRATION, so v17 is still free.** `journal_entries.source_type` has no CHECK in SQLite,
  so `"STOCK_MOVEMENT"` is a TypeScript widening; a movement counts as posted exactly when an entry
  carries its id, which is also what makes the backfill idempotent — no link table needed.
  (b) **`businessId` is derived when the item's company has exactly one business, and REFUSED
  (naming them) when it has more.** Items belong to a company; a journal entry needs a business.
  Consequence: **opening stock can no longer be entered before a business exists** — refused in
  plain words, now asserted at the API level. The rule lives in ONE helper
  (`resolveStockMovementBusiness`) so reversing it is a one-line change.
  (c) **`occurredOn` dates the JOURNAL ENTRY only; `stock_movements.occurred_at` stays the
  insertion instant.** FIFO consumes layers `ORDER BY occurred_at`, so a back-dated layer would
  jump the queue and silently re-measure COGS already posted on issued invoices. The FY lock
  applies through the door on `occurredOn`.
  (d) **A bare `PURCHASE` movement still posts nothing** (the bill posts it, so posting here would
  double-count) — and that is now the ONE remaining way inventory moves with no entry, so the
  backfill plan **counts those rows** rather than letting a tie-out report claim agreement.
  Also: the cash-basis walk never visits these entries, so a recount shows on accrual and is absent
  from cash. **Pinned in a test, deliberately not changed** — decision 3 for the owner.
- **S6-5 (2026-11-17) — ASSISTANT FINDING, CORRECTED: headroom cannot compress in the Claude
  DESKTOP app at all, so a zero compression count is not evidence an agent ignored it.**
  *First diagnosis in this session was WRONG and is corrected here.* The MCP tool initially
  reported its proxy at `127.0.0.1:8787` as unreachable, and that was taken at face value.
  `headroom doctor` then showed the opposite: **the proxy is running and healthy** (up 2h 14m,
  v0.40.0, `/readyz` ready, routing installed for this project, kompress ready). The real cause is
  one line of its output — **`claude desktop: agent sessions bypass the proxy (Desktop overwrites
  ANTHROPIC_BASE_URL)`**, with the note *"Desktop routing is not supported yet (see #869); use the
  terminal Claude Code CLI for proxy-routed sessions."* `headroom_stats` confirms it: **0 API
  requests**. A direct `headroom_compress` probe on a deliberately compressible payload also came
  back byte-identical with `transforms: ["router:noop"]`.
  **Consequence:** in the desktop app, headroom compression is impossible for the orchestrator AND
  every subagent, no matter how forcefully a brief insists on it. **Session 5's conclusion that four
  of five agents ignored headroom was therefore almost certainly wrong — they could not have used
  it.** Do not instruct agents to "turn headroom on" in a desktop session; it cannot be done from
  inside. **To actually get compression, run the session from the terminal Claude Code CLI**, where
  `doctor` already reports claude routed and hooks installed. CBM, by contrast, works normally here
  and is the real context-saving lever in the desktop app.
- **S6-4 (2026-11-17) — ASSISTANT FINDING, NOT FIXED: nothing type-checks `web/`.** The only
  `tsconfig.json` has `include: ["src"]` and `rootDir: "src"`, so `tsc.cmd` never sees the UI, and
  `vite build` is esbuild transpile-only, which reports syntax and unresolved-import errors but no
  type errors. So the UI is outside the gate. A standalone check run by hand
  (`tsc --noEmit --jsx react-jsx --module esnext --moduleResolution bundler --lib ES2022,DOM,DOM.Iterable
  --strict --skipLibCheck web/src/main.tsx`) exits 0 today, so the tree is clean — it is simply
  unguarded. Folding `web/` into the gate needs its own `tsconfig.web.json`, because `rootDir: "src"`
  forbids adding it to the existing one. **Not done: it is a build change, not part of the auth fix.**
- **S6-3 (2026-11-17) — `/auth/recover` WILL REQUIRE A RECOVERY CODE ISSUED AT SETUP. Owner ruled.**
  Today `recoverPassword` (`repository.ts:4352`) resets the admin password on a bare `googleSub` or
  `email` match against the admin row, with no secret fixed at setup, and it revokes every live
  session as it goes. It must stay public to be useful, so auth is not fully fixed while it stands.
  The handler's comment says the caller must have verified the Google identity already, but over
  HTTP the endpoint IS the trust boundary, so nothing verifies it. **Ruling:** setup generates a
  one-time recovery code, shows it once to be written down, and stores only its hash; `/auth/recover`
  then requires it. Rejected: requiring the old password (that is change-password without a session
  and cannot help with a FORGOTTEN password, which is the only case recovery exists for) and dropping
  recovery (backup and restore are unbuilt — R11 — so a forgotten password would lose the database).
  **Consequence: this consumes migration v16, so R4c's migration becomes v17.**
  **AS BUILT** (`7ab89fe`, after `a1ac6bd` and `e69860f`). Three choices were the assistant's,
  made INSIDE the owner's ruling and open to reversal: (a) **using a code burns it** — a replacement
  is issued in the same transaction and returned once, so a code read over a shoulder cannot be
  replayed and the owner is never left with no way in; (b) a new **authenticated** `POST
  /auth/recovery-code`, requiring the current password as well as a session, since without it a
  database set up before v16 could never obtain a code at all; (c) a NULL `recovery_code_hash`
  **refuses** rather than falling back to the old email match, because falling back for exactly
  those rows would leave the hole open on the owner's own database. The code is 150 bits over an
  alphabet without 0/O/1/I, normalised for case, dashes and spaces. At that entropy no attempt limit
  was added and the login lockout is untouched. Proven live over HTTP, not only in tests: wrong code
  refused, the real code accepted in lower case with dashes stripped, old password dead, spent code
  refused on replay, minting without a session refused. The migration is mutation-proofed — making
  it a no-op turns the recovery tests red with "no column named recovery_code_hash".
- **S6-2 (2026-11-17) — A MINIMAL SETUP/LOGIN GATE WAS ADDED TO THE PROOF-OF-CONCEPT PAGE. Owner
  ruled.** Enforcing auth broke `web/src/App.tsx` outright: it had no login screen, its `api()`
  helper sent no authorization header, and all fourteen endpoints it calls are non-public. The owner
  chose to add the gate now rather than leave the only working page dead until the real UI.
  Built as `web/src/AuthGate.tsx` plus `web/src/session.ts`, with a one-line change to `api()` and
  three lines in `main.tsx`, so it can be deleted in one piece later rather than unpicked.
  **The token is held in module scope and is NOT persisted** — the owner chose the minimal version
  over the localStorage one, so a page refresh signs you out. Verified by driving the real app in a
  browser against a throwaway database: first-run setup, mismatched passwords, the server's own
  password-policy message, sign-in, a wrong password showing the lockout counter, and
  `GET /api/companies` returning 200 only once the token was attached.
- **S6-1 (2026-11-17) — THE API HAD NO AUTHENTICATION AT ALL; IT NOW FAILS CLOSED. Assistant
  finding, design agreed with the owner before building.** All 101 routes were registered with no
  `onRequest`/`preHandler` hook of any kind; only `/auth/logout`, `/auth/session` and
  `/auth/change-password` read the bearer token, inside their own handlers. Every invoice, payment,
  report, cancellation and opening-balance route answered an unauthenticated caller. The session
  machinery already worked — nothing enforced it — so this was a defect, not a missing feature.
  **Design:** one `onRequest` hook in `buildApi`, deny by default. A route is public only when it
  carries `config: { public: true }`, read from the matched route's own config and NEVER matched on
  URL strings. Public set is exactly `GET /health`, `GET /auth/status`, `POST /auth/setup`,
  `POST /auth/login`, `POST /auth/recover`. An unconfigured database refuses with **409** rather than
  falling open; missing, malformed, revoked, expired and never-issued tokens get **401**.
  **Measured on Fastify 5.12.8, not assumed:** the hook DOES run for a path matching no route, where
  the route config is absent, so an unknown path is denied instead of 404-leaking which paths exist.
  The derived route table holds 146 entries — 101 real routes plus 45 auto-generated HEAD mirrors —
  so the public set surfaces as SEVEN literals, not five (`HEAD /health`, `HEAD /auth/status`).
  **Test opt-out:** `buildApi(repo, { __unsafeDisableAuthForTests: true })`, opt-in, default off,
  unreachable from `createApi`, `main.ts`, any env var and any config file. Used at the 28 existing
  call sites across 11 test files. Signing each world in instead would have written audit events and
  session rows, shifting the audit-chain sequence assertions and the fake-clock files.
  **Mutation-proofed twice:** making the hook a no-op left 136 of the 139 non-public
  routes answering unauthenticated callers (the 3 exceptions — `POST /auth/logout`, `GET` and `HEAD /auth/session` — authenticate inside
  their own handlers; `/auth/change-password` parses its body BEFORE checking the token, so it
  answered 400 and counted as leaked); wrongly marking one route public is caught by name against the
  literal public list. Both restored byte-identically, proven with `cmp`. Commit `a1ac6bd`.
  **Side benefit:** `onRequest` runs before body parsing, so an unauthenticated bad-payload request
  to `/auth/change-password` now gets 401 instead of a 400 that revealed the schema.
- **S5-11 (2026-11-17) — CROSS-FAIR CREDIT APPLICATIONS USE INTER-FAIR CLEARING ENTRIES. OWNER
  RULING, after a correction by the assistant.**
  The measured facts: a credit note raised on a Fair A invoice carries Fair A. `applyCreditNote`
  tagged its single entry with the TARGET invoice's fair (`repository.ts:1682-1689`), so
  `CUSTOMER_CREDITS` was created in Fair A and discharged in Fair B, netting to zero only
  company-wide. On a fair-filtered Trial Balance, Fair A showed a Rs 400 credit and Fair B a Rs 400 debit.
  **Assistant's framing error, corrected:** the owner was first told that "cash profit moves Rs 400
  from Fair A to Fair B", which implied profit was misattributed. It was not. Fair A going Rs 1,000
  to Rs 600 is goods coming back from a Fair A sale; Fair B going Rs 0 to Rs 400 is its own invoice
  settled by credit rather than cash. Each fair records its own event, and fair-wise P&L was already
  accurate on both bases. On that framing the owner first chose a per-line fair dimension; once
  corrected, he chose clearing entries instead.
  **Ruling:** when the source note's fair differs from the target invoice's fair, the application
  posts TWO single-fair balanced entries through a new `INTER_FAIR_CLEARING` account (ASSET, no role,
  seeded by migration v15): `Dr CUSTOMER_CREDITS / Cr INTER_FAIR_CLEARING` tagged with the SOURCE fair,
  then `Dr INTER_FAIR_CLEARING / Cr RECEIVABLES` tagged with the TARGET fair. The cross-fair movement
  becomes visible and named, not hidden in a customer-liability account. Untagged counts as a
  different fair from tagged, so those split too; both untagged does not split.
  **Why it is safe:** the cash view reads applications from the `credit_note_applications` table,
  not from journal-entry ids (`repository.ts:2363`), so splitting the entry leaves every cash-basis
  figure identical. Journal dimensions are per ENTRY: `fair_id` is on `journal_entries` (added by
  v6, `project-dimension-schema.ts:46-48`), and `journal_lines` has no fair column (`schema.ts:109-116`),
  so one entry cannot carry both fairs.
- **S5-10 (2026-11-17) — MIGRATION v11 MUST NOT OVERWRITE AN ACCOUNT NAME THE OWNER CHOSE. OWNER
  RULING.**
  v11 renames `UNCATEGORIZED` to its explicit expense name (S4-4). The first version matched
  `name <> target`, so it overwrote ANY name without a trace, including one the owner had chosen. It
  now matches `name = <the v9 default>` (`customer-credits-schema.ts:162-165`), which keeps a custom
  name. It is idempotent by construction: after the rename the name no longer equals the default, so
  a re-run matches nothing. Both names are derived from the frozen seed lists rather than retyped,
  so they cannot drift from the seeds. `V9_SEED_ACCOUNTS` (`chart-accounts-schema.ts:73`) was
  exported for that, its contents untouched. The old pin was inverted, and a second test covers the
  other direction (`migration-v11-realistic-chart.test.ts`, S5-10 cases).
  **Carry-over the owner must know:** a database that has ALREADY run v11 while carrying a custom
  name has already lost that name. This protects only a database that has not yet reached v11;
  v11 will not re-run on one that has.
- **S5-9 (2026-11-17) — BOTH R3 FIGURE SETS CONFIRMED. OWNER RULING, after reviewing the workings.**
  He asked to see the derivation first. `book-buddha/R3-WORKINGS.md` was written from instrumented
  runs of the real app, and he approved both scenarios after reviewing the event sequence, the
  journal entries, the monthly cash figures and the year-to-date reconciliation.
  - **APPLY accepted:** March nets to zero (minus Rs 400 on invoice A, plus Rs 400 on invoice B,
    no cash moved). **His condition:** the remaining Rs 600 is recognised WHEN COLLECTED, now a
    guarded step in the acceptance test (collected 10 April; April shows Rs 600; cash year to date
    reaches Rs 1,600 and equals accrual; January and March do not move).
  - **SPLIT accepted:** January income Rs 14,000 / COGS Rs 5,600; February income Rs 0 / COGS Rs 400;
    March income minus Rs 1,500; April income minus Rs 2,500; year to date converges on accrual at
    income Rs 10,000 / COGS Rs 6,000.
  - **Policy confirmed:** allocation is ACCOUNT-WIDE and proportional, NOT line by line. Every income
    account moves by the same fraction, and every cost account by the same fraction.
  - **Wording correction, applied:** after the full Rs 5,000 note, the revised invoice value is
    Rs 10,000, not Rs 14,000. Three figures are now separated: Rs 10,000 is the revised invoice value
    (accrual); Rs 14,000 is the bill net of only the Rs 1,000 that came off it, the other Rs 4,000
    being a liability recognised when refunded; and Rs 14,000 is also the January cash income
    already recognised.
  - The "figures unconfirmed" marking is removed from both ACCEPTANCE tests. No approved figure was
    changed.
  - **Standing instruction:** do not change approved figures or introduce further accounting
    adjustments without identifying the reason and obtaining approval.
- **S5-8 (2026-11-17) — ASSISTANT FINDING, NOT FIXED: `finalizeCreditNote` hardcodes the `SALES`
  account.** A credit note always debits the account code `SALES`, whatever income account the
  original sale went to. Confirmed at `src/database/repository.ts:1401`, inside `finalizeCreditNote`
  (lines 1364-1439). If invoice income ever lands in a user-created income account, the note still
  debits `SALES`, so per-account figures would be wrong. Report totals would still tie to the Profit
  & Loss, because both sides move together. It is **latent today**: no invoice path can post to a
  user-created income account. **OPEN QUESTION for the owner:** how an invoice chooses its income
  account. The fix needs that ruling. It is not urgent while the invoice path cannot reach a user
  account.
- **S5-7 (2026-11-17) — ASSISTANT FINDING: four existing reports are thinner than their names.**
  Found while building R7. Bringing these four up to standard is part of finishing R7.
  - `/reports/fair-sales` (`src/api/server.ts:1080`; `getFairSales`, `repository.ts:2060`) takes only
    an optional `fairId`. It has no dates and ignores `businessId`. It ignores credit notes and
    recomputes gross-with-GST from invoice lines rather than reading the journal. It lists only fairs
    that exist, so an invoice with no fair is silently dropped.
  - `/reports/sales-by-item` (`server.ts:1067`; `getSalesByItem`, `repository.ts:998`) has no filters.
    It sums invoice lines before discount, extra charge and GST. It ignores credit notes. It
    inner-joins `items`, so a line with no item is dropped.
  - `/reports/receivables`, `/reports/low-stock` and `/reports/inventory-valuation` (`server.ts:1077`,
    `1066`, `1065`) take no filters.
  - The journal-anchored reports (Trial Balance, Profit & Loss, Balance Sheet, General Ledger) DO take
    date filters. **Carry-over:** `GeneralLedgerRow.date` (`repository.ts:460`) still exposes the
    posting timestamp, not the transaction date. The new reports in `reports-sales.ts` and
    `reports-transactions.ts` deliberately key on `entry_date` instead.
- **S5-6 (2026-11-17) — ASSISTANT NOTE: two report filters cannot be built as asked, and why.**
  - An **item** filter is impossible on the sales, tax and transaction reports. The journal has no
    item dimension, and item-level sales would need an invented rule for spreading discount, extra
    charge and GST across lines. Those reports now refuse an item filter outright (`refuseItemFilter`,
    `reports-sales.ts:135`; `refuseFilter`, `reports-transactions.ts:103`) rather than silently
    ignoring it. `itemId` DOES work on `creditNoteReport`, `salesReturnReport` and
    `stockMovementReport`.
  - A **business** filter is impossible on `stockMovementReport`: stock movements are not recorded
    per business. It refuses one (`stockMovementConditions`, `reports-transactions.ts:259`).
  - **OWNER DECISION, not a build task:** a per-line item dimension, or a stated rule for apportioning
    discount and GST, is what would unblock item-level sales reporting.
- **S5-5 (2026-11-17) — ASSISTANT FINDING: a deterministic fuzz test was mistaken for flakiness.**
  The test "never posts a negative or zero line and lands on accrual totals (fuzz)", in
  `src/database/purchasing.test.ts:684`, runs 60 rounds and builds a freshly migrated database in
  each. It is deterministic (fixed seed `12345`), but it exceeded vitest's 5-second default whenever
  another suite ran at the same time. That produced the one-off `331/332` result seen earlier in the
  session. It now carries an explicit 30-second timeout (`purchasing.test.ts:743`). **This was a
  timeout under load, NOT a real failure.** Only the orchestrator should run the full suite; agents
  run their own files, so concurrent runs stop causing it.
- **S5-4 (2026-11-17) — YEAR CLOSE IS DERIVED; THE LOCK IS THE CLOSE. Owner ruled.** No closing
  journal entry is ever posted. Retained earnings is COMPUTED as income less expenses whenever the
  Balance Sheet is drawn, which `getBalanceSheet` already does (`RETAINED_EARNINGS` is derived and
  deliberately has no row in `chart_accounts`, so nothing can post to it). Owner chose this over
  the textbook closing entry, which would put lines on INCOME/EXPENSE accounts that every report
  and the cash-view walk would then have to learn to exclude. **Consequence:** R5-rem shrinks from
  a build to a presentation change — splitting the derived figure into retained earnings BROUGHT
  FORWARD and profit FOR THE YEAR at the financial-year boundary. Nothing is posted, so no month
  can move and S1-6 is safe by construction.
- **S5-3 (2026-11-17) — OPENING STOCK IS EQUITY; A STOCK ADJUSTMENT IS AN EXPENSE. Owner ruled.**
  Opening stock posts `Dr INVENTORY / Cr OPENING_BALANCE_EQUITY`. A mid-year ADJUSTMENT
  (shrinkage, breakage, a recount) is a current-year event and posts against a stock-adjustment
  EXPENSE account instead, so it reaches this year's P&L rather than sitting in equity forever.
  Owner chose this over the build plan's wording, which sent both to `OPENING_BALANCE_EQUITY`.
  Needs one new seed account. **Gap found while building, NOT covered by this ruling:**
  `addStockMovement` rejects a non-positive quantity, so stock can only ever be adjusted UPWARD.
  Shrinkage and breakage — the owner's own examples — cannot be entered at all today. Flagged to
  him; stock-out adjustments are deliberately NOT in R4.
- **S5-2 (2026-11-17) — AN OPENING RECEIVABLE SHOWS INCOME ONLY IF OPENING SALES SIT BEHIND IT.
  Owner ruled, in his own words:** “Can show as an income only if that sale or sale related details
  are entered in the opening balance of Sales i.e. user shows credit sales and receivables of same
  or proportionate amount - any and then based on that related working shows income, if there's no
  opening sale balance for the debtor amount then treat it as no income and simply is a balance
  sheet movement only.” So an opening customer balance of Y carries an income figure X (0 ≤ X ≤ Y);
  collecting it recognises X × collected/Y on the cash basis, and X = 0 makes the collection a pure
  balance-sheet movement. Assistant's design for encoding it is recorded with the R4 build.
- **S5-1 (2026-11-17) — ~~R3 IS STILL NOT SIGNED OFF~~ SUPERSEDED BY S5-9, which signs it off.
  Kept for the record: the owner asked to SEE THE WORKINGS before ruling.**
  Shown the APPLY figures (March nets to zero) and the SPLIT figures (Rs 1,000 offset / Rs 4,000
  refundable, February expense Rs 400), he chose neither “correct” nor “wrong” but asked for the
  derivation line by line before ruling. `book-buddha/R3-WORKINGS.md` is written for that purpose,
  from instrumented dumps of the real walk rather than hand arithmetic. **Both ACCEPTANCE tests
  keep their “figures unconfirmed” marking until he rules.** Two further R3 rulings are also open:
  the cross-fair cash shift (S5-5 candidate, pinned in `credit-apply-cross-fair.test.ts`) and the
  silent overwrite of a renamed UNCATEGORIZED (pinned in `migration-v11-realistic-chart.test.ts`).
- **S4-8 (2026-11-17) — A CREDIT NOTE IS DATED AT FINALIZE. OWNER RULED; BUILT in `1977466`.**
  Owner chose (a) over giving a note its own document date and over refusing to finalize into
  a reported month. **Trade-off he accepted:** a note finalized late lands in the month it was
  FINALIZED, not the month the goods came back; in exchange a closed month can never move.
  The refund and apply date guards now date from the note's POSTED entry, not its draft row.
  The pinned defect test became `ACCEPTANCE S4-8`. Original finding, for the record: `finalizeCreditNote` dates its entry from the note's
  `created_at`, which is stamped when the DRAFT is saved. A note drafted in January and finalized
  in February is therefore back-dated into January, where it re-measures any payment falling
  between the two dates. Reproduced: two payments of Rs 3,000 on 20 and 30 Jan, a freight note
  drafted 25 Jan and finalized 10 Feb — January cash expenses jump **2,400 → 3,257.14**, a month
  already reported moved by a February action. That is **S1-6 broken by an ordinary workflow**
  (raise the paperwork, finalize it later), and it predates this session. Three ways out, and the
  choice is yours because it decides what date a credit note HAS: **(a)** date it at FINALIZE —
  simplest, January can never move, but a note raised late lands in the month it was entered;
  **(b)** give a credit note its own document date as an invoice has, defaulting to today — most
  faithful to the paperwork, but a schema change (v13) and a new input; **(c)** keep draft dating
  and REFUSE to finalize into a month already reported. Pinned in `customer-credits.test.ts` as an
  open test holding today's behaviour; it becomes the acceptance test for whichever you pick.
- **S4-7 (2026-11-17) — CREDIT-NOTE CANCELLATION: three rules, assistant's design.** Completes
  S4-1 and closes the dead end where one mistaken note froze its invoice for good. Correction by
  REVERSAL (both entries negated on the cancel date, restored stock sent back out), never
  deletion, so no reported month moves. (1) **Newest note first** — each note's split was taken
  against the balance outstanding at ITS OWN moment, so undoing an earlier one first leaves the
  later splits unjustifiable. (2) **Nothing already refunded or applied** — that money is gone,
  and reversing a REFUND is still unbuilt, so a discharged note can never be cancelled. Tell the
  owner if that bites in practice; it is the obvious next gap. (3) **The returned stock must
  still be on hand** — if it has been sold on, cancelling would drive the item negative.
- **S4-6 (2026-11-17) — THE REFUND MONTH IS THE CASH MONTH. Owner acceptance figures.**
  Invoice Rs 11,800 (10 units, 18% GST), cost Rs 6,000, PAID IN FULL on 20 Jan. Two units come
  back on 10 Feb (note Rs 2,360, cost Rs 1,200). Refunded in cash on 5 Mar. Owner confirmed:
  **Jan** income 10,000 / GST 1,800 / COGS 6,000; **Feb** nothing at all; **Mar** income -2,000 /
  GST -360 / COGS -1,200; year to date then equals accrual (8,000 / 1,440 / 4,800). Confirms
  S1-6 against the alternative of recognising when the GOODS return. Held as `ACCEPTANCE` tests.
- **S4-5 (2026-11-17) — BOTH DISCHARGE ROUTES SHIP IN R3. Owner ruled.** A credit note can be
  settled either by refunding cash or by holding the credit and setting it against the customer's
  NEXT invoice. Owner chose both now over refund-only, accepting that it touches the cash-view
  walk twice in one slice. Per S1-6 an applied credit is recognised on the APPLICATION date.
- **S4-1 (2026-11-17) — BUILD THE REFUND PATH. Owner ruled the WHAT; the HOW below is the
  assistant's design, not the owner's instruction.** Supersedes the refusal in S3-3.
  A credit note may now exceed what is still unpaid. The excess becomes a real liability to the
  customer and is discharged by a recorded refund. Shape: the note's settlement credit SPLITS —
  `RECEIVABLES` up to what is still outstanding, a new `CUSTOMER_CREDITS` account for the excess —
  so receivables land on zero instead of going negative, and the money owed back is visible as a
  liability rather than hidden behind `getReceivables`' `outstanding > 0` filter. A refund is its
  own dated event (`Dr CUSTOMER_CREDITS / Cr CASH|BANK`) in its own table, so the `CHECK IN
  ('CASH')` on `payments.payment_account` is not in the way. Per S1-6 the REFUND, not the note,
  is the cash-view event: it reduces revenue in the refund month. The slice also gives credit
  notes a CANCELLED path (the status exists in the type and nothing sets it), which is what makes
  an invoice carrying a note cancellable again.
- **S4-2 (2026-11-17) — THE S2-2/S3-5 RE-BASE FIGURES ARE CONFIRMED.** Owner's figures for a
  Rs 11,800 invoice, a Rs 2,360 note raised before any collection (Rs 9,440 owed) and Rs 5,900
  collected: cash income Rs 5,000, COGS Rs 3,000, GST Rs 900 — 62.5% of the after-return lines,
  not 50% of the original bill. `cash-view.test.ts` "ACCEPTANCE re-base" is now a CONFIRMED
  acceptance figure, not a pending one.
- **S4-3 (2026-11-17) — A CREDIT NOTE THAT CLEARS THE BALANCE IS A SETTLEMENT EVENT. AMENDS
  S2-2.** Owner ruled on the stranded-cost gap. S2-2 said nothing hits the cash P&L on a note's
  date; that holds for the note's OWN lines, but when the note extinguishes what is owed, the
  lines the customer KEPT are fully settled and their remaining recognition lands in the note's
  month. Mechanically this is a true-up of `current − recognised` per account at the note's date,
  which also reverses any share already attributed to a line the note later waived. Consequence
  the owner accepted: the note's month can show an expense with no cash moving (Rs 2,000 in the
  pinned case). This closes the open test in `cash-view.test.ts` and makes the cash view converge
  on accrual whenever a document is fully settled, by note or by payment.
- **S4-4 (2026-11-17) — `UNCATEGORIZED` SPLITS INTO INCOME AND EXPENSE. Settles S3-2.** Owner
  chose the split over leaving one expense account: an uncategorised bank RECEIPT sitting in an
  expense account reads as a negative expense and misstates both halves of the P&L. One migration,
  landing ahead of R4. Nothing posts to the account yet, so there is no data to move.
- **S3-5 (2026-11-16) — S2-2 is implemented as an EVENT-ORDERED WALK, not a net denominator.
  This supersedes S3-4.** The first attempt simply divided by (invoice less credit notes).
  That looked equivalent and was not: it re-measures every EARLIER payment against the new
  lines, so returning a line that carried no COGS raised the COGS of an already-reported
  month (reproduced: January cash expenses 120,000 → 180,000 from a February note). The
  derivation now replays each invoice's notes and payments in date order; at a note the
  remainder is re-based and recognitions already emitted are never revisited, which is what
  your wording in S2-2 actually describes ("the REST of the invoice is then recognised
  against that smaller balance"). Notes sort before payments on the same date. It still
  converges on the accrual figure at full settlement.
- **S3-4 (2026-11-16) — S2-2 implemented as a NET DENOMINATOR in the cash view.** The
  derivation recognised each document's lines in proportion to cash received over the
  document total; the lines were netted for credit notes but the denominator was not, so the
  cash view never converged on accrual (settling the net 944,000 of a 1,180,000 invoice gave
  80% of the net lines, and the gap never closed). The denominator is now invoice total less
  finalized credit notes. Safe only because of S3-3: a note can no longer invalidate a
  payment already recognised in a closed month, which is what S1-6 forbids. **Figures moved
  in one pinned test — income 400000→500000, expenses 240000→300000, GST 72000→90000 —
  and need your confirmation.**
- **S3-3 (2026-11-16) — A credit note may NOT exceed what is still UNPAID, and an invoice
  carrying a credit note cannot be CANCELLED. Needs your ruling.** Note the asymmetry: a
  CASH invoice can still be credited, because that refunds through CASH and leaves nothing
  negative. S1-6 also treats "issued but not refunded" as a normal state, so refusing is a
  departure from your own wording — allowing it means building the refund path in the same
  slice. Crediting an invoice the customer had already paid drove RECEIVABLES negative:
  the books said money was due back, and no refund path exists to pay it. `getReceivables`
  then hid the row behind its "outstanding > 0" filter. Refusing is the same choice
  `cancelInvoice` already makes ("an invoice with recorded payments cannot be cancelled"),
  and it also removes the S1-6 contradiction that `cash-view.test.ts` had pinned with a
  decision pending. **Cost: a genuine return-after-payment is blocked until the refund path
  is built.** If you would rather allow it, the refund path has to land in the same slice.
- **S3-2 (2026-11-16) — `UNCATEGORIZED` is seeded as an EXPENSE. ASSUMPTION, needs your
  nod.** S2-1 approved the code but not its class. It is the landing account for an
  uncategorised bank line, and the large majority of those are costs. If you would rather
  have both an uncategorised income and an uncategorised expense account, say so — it is a
  seed-row change plus one more migration, not a rework.
- **S3-1 (2026-11-16) — `chart_accounts` carries a nullable `role` column. DEPARTURE from
  `ARCHITECTURE_AND_DATABASE.md:299`, recorded deliberately.** The doc's shape is
  `(company_id, code, name, type, parent_id, active)`. Two readers need something `type`
  cannot express: (a) `gstOnSalesPaise` must pick out output GST, which is a LIABILITY like
  payables, and (b) the cash view must exclude the settlement accounts — cash, bank,
  receivables, payables — while keeping inventory and GST, which no classification by the
  five classes can distinguish. S2-1 already requires the table to know which accounts are
  control accounts ("cannot be user-created"), so the column was needed regardless. S2-1's
  "derived from the class" rule is unaffected: it governs USER accounts, which never have a
  role. `parent_id` is also named `parent_code`, because it references `code` (the primary
  key) rather than a surrogate id.
- **S2-2 (2026-11-16) — A credit note on an unpaid/part-paid invoice RE-BASES the
  remainder.** The note reduces what is still owed; the rest of the invoice is then
  recognised against that smaller balance as cash arrives, and **nothing hits the cash P&L
  on the note date**. Owner chose this over "settle on the note date" and over "no effect
  until money moves". Reason: it is the only one of the three that converges to the accrual
  figure when the returned goods carry a **different margin** from those kept — the other
  two leave COGS permanently wrong on a part-paid invoice. Fills the gap in S1-6, which did
  not cover the commonest case (a note raised before the invoice is settled).
- **S2-1 (2026-11-16) — SUPERSEDES S1-4. Build a real `chart_accounts` table; do NOT
  hardcode the account list.** Owner asked whether the app lets a user create accounts; the
  spec says it must, in five places: DD line 14 ("starts blank — you create … chart of
  accounts") and §3.4; Features List ("pick a ready-made set **or** build your own; add/
  rename anytime"); APP_FLOW §1.4 ("blank list with 'Add account'") and §11.4; DD line 138
  ("create an account and set its opening balance directly"). `ARCHITECTURE_AND_DATABASE.md`
  line 299 already specifies the table: `chart_accounts (company_id, code, name, type,
  parent_id, active)`. The prototype's fixed 13-code SQL `CHECK` therefore **contradicts the
  approved spec**, and is self-defeating: a CHECK value cannot be added at runtime, so
  "add/rename anytime" is impossible by construction. Shape:
  - `journal_lines.account` **stays the TEXT code** — no data rewrite, existing queries keep
    working. `code` is immutable and UNIQUE; renaming changes `name` only.
  - Drop the code `CHECK`; enforce with a `BEFORE INSERT` **trigger** plus an FK. A trigger
    fires on every connection whatever `PRAGMA foreign_keys` says — the one property the
    CHECK had. `postJournalEntry` must look the account up in the DB, not a static set.
  - Reports group by the table's `type` through a JOIN, **never** a hardcoded code list, so
    "a new code is silently dropped and unbalances the sheet" becomes structurally impossible.
  - **DEPARTURE from the architecture doc, recorded deliberately:** system accounts are
    seeded ONCE with `company_id` NULL, not per company. The prototype allows several
    companies; per-company seeding would duplicate codes and make an FK on `code` impossible.
    User accounts carry their own `company_id`.
  - Seeded accounts (owner-approved this session): the existing 13 plus `UNEARNED_REVENUE`,
    `BANK`, `UNCATEGORIZED`, `OPENING_BALANCE_EQUITY`, `CAPITAL`, `LOANS`, `OTHER_ASSETS`,
    `OTHER_LIABILITIES`, `OTHER_INCOME`.
  - A user account picks exactly one of the five classes; normal side, cash-view inclusion
    and cash-flow bucket are DERIVED from the class, never chosen. Control accounts (cash,
    bank, receivables, payables, inventory, GST) cannot be user-created.
  - The account-creation **page** is UI, deferred with all other UI; the backend lands now.
- **S1-6 (2026-11-15) — Credit notes in the cash view are recognised when the adjustment
  ACTUALLY happens, never retroactively.** Owner's wording: recognise on the date a note is
  **refunded or applied**, not pro rata against the original invoice's collections. Issued
  but not refunded/applied → **no** cash-P&L impact. Refund issued → reduce revenue **in the
  refund month**. Credit applied to a later invoice/payment → reduce revenue **when used**.
  A previously collected invoice → **never rewrite an earlier month's cash figures**.
  Principle: cash reports reflect the period the adjustment occurs in. Same principle as
  S1-1's reversal dating. **The code currently does the OPPOSITE** (`deriveCashView` folds a
  note into its invoice pro rata), so this is a build item — `REMAINING_BUILD_PLAN.md` S3,
  which also needs a refund path.
- **S1-5 (2026-11-15) — Subscriptions / deferred revenue DEFERRED; a new "all report
  formats" slice added.** DD §11.6 still has three open items (early-closure behaviour,
  statement layouts, refund-vs-carry-forward default). Owner instead wants a slice building
  out the full report set (§13) — `REMAINING_BUILD_PLAN.md` S7.
- **S1-4 (2026-11-15) — Chart of accounts: add ALL FOUR new codes in ONE migration.**
  `UNEARNED_REVENUE`, `BANK`, `UNCATEGORIZED`, `OPENING_BALANCE_EQUITY`. The `journal_lines`
  account `CHECK` is a fixed list rebuilt by migration, so one rebuild beats three or four.
  Answers the long-open gate question (3). This also forces a latent fix: the hardcoded
  account lists in `getBalanceSheet` / `getProfitAndLoss` / `deriveCashView` must become one
  classification map, because a code missing from one of them silently unbalances the sheet.
- **S1-3 (2026-11-15) — No more per-slice plan files.** One consolidated
  `book-buddha/REMAINING_BUILD_PLAN.md` replaces `SLICE_n_PLAN.md`; the assistant scopes the
  work itself and builds, rather than gating each slice on a written plan.
- **S1-1 (2026-11-15) — Cash vs accrual = ACCRUAL-ALWAYS posting + a Cash/Accrual toggle
  at the report level.** Resolves conflict **#10** (`todos.md`) toward DD §4.5 / QBO. The
  engine **always** posts accrual (AR/AP kept accurate) regardless of a company's preferred
  method; the company's preference is only the **default report setting**, never a posting
  restriction. Cash-basis reports are **derived from actual payment allocations** (partial
  payments supported); no duplicate journals. This **supersedes** the per-company
  posting-time deferral built in Slices 1–6 and in commit `5576a21`, which is refactored
  away in **Slice 7b**; existing data preserved, regression tests added.
  **BUILT 2026-11-15** as Slice 7 (`5fc5aa8`, `4db437a`, `fbd358c`, `710d4f6`): the toggle
  applies to the **P&L only** — Trial Balance and Balance Sheet stay accrual-only, because
  keeping AR/AP on the books (owner's rule) means a cash Balance Sheet cannot balance until
  there is an Unearned Revenue account (Subscriptions). Acceptance figures reproduced but
  **not yet confirmed** by the owner.
- **S1-2 (2026-11-15) — Banking is its own slice; bank categorization + bill OCR live
  there.** Confirms conflict **#4** toward V1 scope, but the Feature Design (FD) is still
  **UNAPPROVED** with 3 open items (FD §H, below) — recorded as blocked on the owner, not
  scheduled, until those are settled.

## Foundational / scope (DD)
- **One company per install**, one DB file. Phase 1 = single-user **Admin**; Phase 2 =
  invoicing-only users (create & cancel, never delete, scoped data). (DD §1.4, §2.3–2.4)
- **Auth:** Google sign-in for setup/recovery; app password daily, ≥8 chars with
  letters+numbers; lockout 15 min after 5 tries; auto sign-out after 1 h idle. (DD §15.2)
- **Fair = a first-class Project** tied to one customer, with its own P&L (no per-fair
  Balance Sheet). Tags are a separate, lighter system. (DD §3.3, §10, §12.1, §13.3)

## The 15 questions (DEC, 9 Nov)
- **M1** — track-stock books: stock arrives by ordinary data entry; leaves via a
  challan for subscriptions, else at the invoice.
- **M2** — no-stock magazines: handled like M1 under subscription accounting.
- **M3** — credit customers: ordinary credit sale, payment when received, no
  challan-first.
- **M4** — challan↔invoice link: **DEC marks PENDING**, but DD §11.4 records it as
  DECIDED (invoice first; one invoice→many challans; one challan→one invoice;
  multi-invoice challans in v2). → **conflict, see `todos.md`.**
- **Q1** — customer credit: two ledgers (advances + credit notes), one combined
  balance shown.
- **Q2** — customer **merge is in V1** (merges identities, not transactions).
- **Q3** — P&L supports both **cash and accrual**.
- **Q4** — eight fixed reports + a simple report builder. *(DD §12 later lists ~17
  fixed reports; Build Plan still says 8 → conflict.)*
- **Q5** — payment amount & customer **frozen after save**; corrections are
  reverse-and-re-enter.
- **Q6** — partial / deposit on an invoice allowed, with its own due date.
- **Q7** — archive as a third state **skipped in v1 (DEC)** — **FD later reverses this
  into V1** → conflict.
- **Q8** — date tokens `:MONTH`, `:QUARTER`, `:YEAR` in v1 (also `:WEEK`, DD §13.5).
- **Q9** — tamper-evident **hash-chain audit log in v1**.
- **Q10** — low-stock threshold per item, business-level fallback.
- **Q11** — numbering resets with the FY, per document type.
- *(1A, 3C, 4A, 5A are referenced by DEC but DEFINED in DD/FD, not DEC.)*

## Other settled decisions (DD)
- **Stock:** per-item Track Yes/No; Yes→No blocked while stock remains. FIFO for
  tracked; untracked expensed at purchase. Negative stock blocked. (DD §6)
- **Posting source:** the document decides who posts — direct invoice posts all;
  linked challan recognises delivery; standalone challan posts nothing. (DD §6.5)
- **Rounding:** invoice/quotation totals round to the nearest whole rupee (≥50p up);
  receipts keep paise. *(DD §7.4, "adopted 12 Nov from Magazine PRD v4" — CONTESTED;
  ANTI & TEST say exact paise → conflict, see `todos.md`.)*
- **Invoice numbering:** `INV-001/26-27`, per business, reset each FY; number used on
  first save even as draft. Autosave with a leave-warning on unfinalised drafts.
  (DD §7.2–7.3)
- **Customers:** classification required; category SCH/LIB/CLG/RET/GEN auto-numbered
  from 0001; duplicate warn-but-allow; up to two contacts. (DD §5)
- **Payments:** methods Cash / Bank Transfer / UPI / Cheque / Other; `PMT-001/26-27`.
  (DD §9)
- **Subscriptions:** generic deferred revenue (not a magazine mode); price history by
  date; supply-date rate applies; **settlement/variance engine in V1** (refund /
  carry-forward / balance-due). (DD §11)
- **Credit notes:** separate, visually distinct document; issuance raises the credit
  pool, application creates a Credit-type payment. (DD §8.2)
- **Challan:** a real document, linked or standalone. (DD §8.3)
- **Import/Export:** real .xlsx + CSV; two-phase preview→column-map; failed rows
  skipped & collected. Backup scope user-selectable; restore sanitises settings.
  (DD §14)

## Bank categorization / OCR / archive (FD, 13 Nov — AWAITING OWNER APPROVAL)
- Moved **v2 → V1** (FD §A; H13 §3). Rationale: cut repetitive data entry.
- **Intake (D1):** CSV/Excel (primary, offline) · digital PDF (offline, no OCR) ·
  scanned PDF (offline Tesseract fallback, flagged "please check") · optional cloud OCR
  only when online and chosen.
- **Review queue (D2–D3):** imported lines aren't in the books until accepted; each
  line → **Add** (new bill/income) or **Match** (to open invoice/bill = a payment, or
  to an existing entry); app suggests, user confirms.
- **Bank rules (D5):** pre-fill only, **no auto-post in V1**. Helpers: split, transfer,
  Uncategorized holding account, exclude+undo (D6).
- **OCR for supplier bills (E):** same engine pre-fills a Bill for review; source file
  attached; never auto-posts.
- **Archive (F):** third state (Active/Inactive/**Archived**) — hidden, retained,
  reversible, audit-logged; blocked while live stock or an open balance exists.
- **Rejected (G):** live bank feed, reconciler-only role, auto-posting, one bank
  account per business.


## Not a decision
`reference/` (Invoice Ninja inspection) is **reference-only** — where it differs from
our rules (their cancel doesn't restore stock; they edit locked invoices; they recycle
numbers), **our rules win**. See `reference/Inspection summary …`.
