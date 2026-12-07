# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
Frontend starts (S27-1). **Once he has reviewed the three S28 files, FRONTEND and BACKEND FIXES run in PARALLEL as two
sessions** (his words: "parallelly will start with frontend and backend fix"). HOW to work fast + well: decisions.md
"WORKING METHOD" (near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 40 (7 Dec, FRONTEND): app opened for his walk on a fresh seed DB (`.claude/launch.json`); S40-1..6 recorded
(B-19 added); top bar pinned on scroll (TopBar.tsx, tsc 0 both configs, app tests 36/36); redesign agreed in chat, plan not written.

## State now
Branch `autonomous/book-buddha-finish`. Migration **v42** (slice 3 plan takes v43/v44). Gates (1 Dec): tsc 0 ·
**1,726 / 142 files** · vite OK (S28 changed no code). **39 commits not pushed**; origin's c730051 hooks fix would be
dropped by `merge -s ours` — re-apply only on his yes. PUSH only after asking. NO new branch without him.
**UNCOMMITTED:** slice 2 code (repository.ts, server.ts, reports-customers.ts, 5 new a2-* tests, 7 updated tests),
both slice plans, context files, and S28's files: `plan/Frontend - Master build plan (2 Dec 2026).md`,
`plan/Backend - B-F fixes, missing backend and defects plan (2 Dec 2026).md`,
`plan/Acceptance tests - Book Buddha (2 Dec 2026).html`, `.claude/skills/impeccable/`, `.claude/skills/ui-ux-pro-max/`.
**NEVER stage `.claude/settings.local.json`** (changed by the Unslop install).

## NEXT STEP — resume here (session 41)
FRONTEND: write ONE file `plan/Frontend - Sidebar, tooltips and customer-supplier panel (<date>).md` (short design +
build plan) and get his OK; then Sonnet workers build, checked in browser at 640–1536px. Agreed in S40 (he OK'd queries):
(1) switcher list floats (cause: absolute list inside `aside` overflow-y-auto, BusinessSwitcher.tsx:216) · <1024px menu
hides behind ☰ in top bar, overlay, closes on pick/Esc · rail hides greyed unbuilt items (my call) · (2) own tooltips
(Radix, already installed) replace `title=` (53 in 17 files) · (3) customer/supplier = right side panel ~720px over the
list (routes router.tsx:41-45), sticky header ×/footer Save; widths by content; Classification+Numbering in one row;
Email+Phone row; "+ Add second phone/website/note" (auto-shown if filled); GSTIN short + state hint from first 2 digits
(display only); "Ship to same as Bill to" · (4) money boxes: ₹ prefix, right-aligned, compact (opening/fields.tsx first).
Do NOT start Phase 4 (invoice editor) until he says. Polish: money-box error wraps; no "Saved" on item edit; opening-stock
list all businesses (B-18). Backend gaps B-1..B-19. Untracked (ask first): `plan/Architecture review…`, `context/design/*`.
BACKEND (other folder): S35 plan's 7 questions still wait for him.

## Waiting on him — full list: decisions.md "OPEN QUESTIONS FOR DHRUV" + the two plans' question lists
1. S28 reviews · slice 1+2 review · slice 3 plan + Q1/Q2 · push + hooks fix · flags S26-11, S26-10.
2. Review page one-"Agree"-per-card bug: ask him later (a "version 3" fix claim is unverified) · Batch A detail page
   unfinished · RC-6 deferred · journals by hand parked · **NO real DB (S11-16).**
3. **PENDING (S37-2): email OTP recovery over SMTP** — paused by him; needs a backend session started on the PC.
4. Still open: Fair hidden at 1440 in "All businesses" OK? · "Rounding" vs "Round off"? · fonts timing · numbering codes
   School/Library/College/Retail/General? · customer/supplier record page layout · S40-5 which screens drop the top bar (pass 2).

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · THREE gates (Playwright 4th from frontend Phase 0) · `salesByItem` does NOT spread
header discount/GST · a `SALE` stock row is NOT always an invoice (S12-6) · cancelled payment = NO statement row ·
NO restore route until MB-15 · fair invoices → host customer · app numbers every document (S17-4) · S21-3 everything
posts, on/before opening needs `confirmBeforeOpening` · S21-2 NO suggested refund account · line ids INTEGER · bill
discount lives in lot costs · a note NEVER moves cash (S25-2) · closing = Receivables − Customer Credits · C3 OK.

## Workflow
Gates from `book-buddha/`: `npx tsc --noEmit -p .` · `npx vitest run --root .` · `npx vite build`; READ counts.
ACCEPTANCE red = STOP. ONE writer in repository.ts/server.ts; orchestrator owns migrations; `git commit -F <file>`.
CBM `C-Users-Admin-Desktop-Book-Buddha-book-buddha`. LF repository/reports-customers/open-items/tests; CRLF server.ts.
