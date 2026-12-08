# HOT — Book Buddha
## STANDING ORDER (S27-1 + S28, 2 Dec)
FRONTEND and BACKEND FIXES run in PARALLEL as two sessions. HOW to work fast + well: decisions.md "WORKING METHOD"
(near the top) — read it first. **Dhruv alone decides (S28-2)**; never defer to anyone else.

## Last session
Session 43 (8 Dec): slice 3 walked through and HELD → revised GST spec (S43-1/3) → slice 3 plan v2 written (waits P1–P8); Phase 6 started (S43-2): 6.0/6.0b + 6.1/6.3/6.4/6.5/6.6/6.8 built, tests green, NOTHING committed.

## State now — FRONTEND + read routes (this folder, branch `Prototype`, migration v42)
Phases 1–4 + 5.1–5.5 committed + pushed (8d5600a, cc24595). **Uncommitted S43 work (all checked by me, tests green):**
- Backend read routes (S43-2a, no migration) in `src/api/document-read-routes.ts` + `document-reads.ts` + new read-only
  repository helpers + 2 parsers in `server.ts`: bill/expense preview, `/suppliers/:id`, `/suppliers/:id/credits`,
  `/purchase-bills|expenses/:id/totals` + `/balances`, `/purchase-returns/preview` + `/:id/totals`. 3 new test files `purchase-*-routes.test.ts`. **Backend 1,889 / 159, tsc 0.**
- New web folders (NOT wired to router/sidebar yet): `screens/bills/` (list + view; editor NOT built), `screens/expenses/`,
  `screens/supplier-payments/` (pay panel, list, statement), `screens/supplier-returns/`. tsc -p web 0.
- `plan/Frontend - Phase 6 Buy and pay build plan (8 Dec 2026).md` (S43-2: two bill-number boxes; Save and post only).
Untracked, NOT ours to stage without asking: `.claude/launch.json`, `.claude/skills/impeccable|unslop/`, `context/design/*`,
`plan/Architecture review … (5 Dec 2026).md`. **NEVER stage `.claude/settings.local.json`.**

## NEXT STEP — resume here (session 44)
1. **Ask him P1–P8** of `plan/A2-A3 Slice 3 - Party-level notes and discounts build plan (1 Dec 2026).md` (v2, §2; my
   recs: all yes / P7 (b) / P8 separate branch `slice3-gst`). No slice-3 code before his OK. Spec: `plan/A2-A3 Slice 3 -
   Revised spec - notes, GST and discounts (8 Dec 2026).md`.
2. **Commit S43 work** (announce paths per hard rule 4; he did not answer the commit ask): read routes (1 commit), each web
   folder (1 each), plans + context (1). 6.6 label must change to "Debit note to supplier" (spec R12) — fix before/with commit.
3. Phase 6 remaining: 6.2 bill editor (uses `/purchase-bills/preview`; boxes "Bill no." + "Supplier's invoice no."),
   6.7 supplier credits panel, swap list/view balances to the 6.0b `/balances` + `/totals` routes (workers used total−paid),
   6.9 wire router + sidebar (me), then browser check vs October: PB-001 18,000 · PB-002 2,950 · EXP-001 2,360 · PR-001 1,500.
4. Later (C1 ruled): add "Settlement discount (GST not changed)" field to Receive payment (5.1) and Pay supplier (6.5).

## Waiting on him
1. P1–P8 (slice 3 plan v2) · S43 commit OK · attachments on supplier returns need a backend allow-list change (not read-only).
2. S42-3 calls · review A decisions · 4.0 dialog wording (S41-5) · N-4/N-6/N-7 backend · CA sign-off pack (C10) later.
3. S28 reviews · backend push + hooks fix (other checkout) · flags S26-11/10 · numbering codes ≤ 16 chars · **NO real DB
   (S11-16)** · **PENDING (S37-2) email OTP over SMTP** · customer/supplier page layout · S40-5.

## Corrections that must not be re-inherited
`getTrialBalance` = NET (S10-5) · `salesByItem` does NOT spread header discount/GST · a `SALE` stock row is NOT always
an invoice (S12-6) · cancelled payment = NO statement row · NO restore route until MB-15 · fair invoices → host customer ·
app numbers every document (S17-4; supplier bills keep the supplier's typed number) · S21-3 on/before opening needs
`confirmBeforeOpening` · S21-2 NO suggested refund account · a note NEVER moves cash (S25-2) · closing = Receivables −
Customer Credits · invoice lines have NO line discount · money = integer paise, never computed in the browser.
**S43:** October INV-002 / CN-001 has NO GST · a buyer's "debit note" is never a GST document · settlement discount STAYS
(C1) · CBM project for THIS folder = `C-Users-Admin-Desktop-Book-Buddha-Prototype-book-buddha` (the other is a different checkout).

## Workflow
Gates (`book-buddha/`): `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run web/src` ·
`npx vite build`; READ counts. Red ACCEPTANCE = STOP. ONE writer in repository.ts/server.ts. Sonnet workers (S41-2) on
disjoint files; I verify all myself + browser 1280/1024 (reload signs out). Stage by explicit path.
