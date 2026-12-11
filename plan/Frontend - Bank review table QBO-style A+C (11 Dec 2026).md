# Bank review as a QuickBooks-style table (A + C) — Implementation Plan (11 Dec 2026)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]`.
> Project rules: the main session briefs Sonnet workers and checks every result itself (`.claude/CLAUDE.md`).

**Goal:** On the Pending tab you decide most bank lines without opening anything: pick the payee and category (or
accept the match) in the row and press its button. Tick several ready lines and post them together.

**Architecture:** Two small server additions: a **match summary** for all pending lines in one call (today matches load
one line at a time), and a **batch** route that posts/excludes several lines in ONE transaction (all or nothing). The
screen swaps the Pending tab's table for a new `ReviewTable`; row drafts live in page state until posted. Clicking the
row (not a control) still opens today's `LinePanel` for split, find other matches, transfer, exclude, business, rule.
Posted and Excluded tabs do not change.

**Tech stack:** React 19, TanStack Query, Tailwind v4 tokens, Fastify + better-sqlite3 (nested `db.transaction` = savepoint),
vitest. No new dependency.

**Spec (short design, decided in chat 11 Dec):**
- **His words:** "go with the QBO style only completely for bank transaction categorization … multiple columns for easy
  categorization … it involves easy navigation too" → picked **A + C** ("go with A + C, plan it").
- **Approaches weighed:** A in-row decisions (**chosen**) · B same columns but read-only, decide in the panel (dropped:
  looks like QBO, works like today) · C tick boxes + post selected (**chosen**, on top of A).
- **QBO layout, our rules (fixed parts never bend):** rules only PRE-FILL, never post (S45) · no AI guesses · posted lines
  are never edited, only Undone (reversal) · money figures come from the server (integer paise, never computed in the
  browser) · our own look and words (Money out / Money in, Pending), not QBO branding.
- **Non-goals:** Posted/Excluded tab redesign · searchable combobox (later offer) · saving drafts across a reload ·
  attachments column · QBO "Modify selected" (bulk-change category) · Gmail/other S45-6 items.

## Decided by Dhruv
- **Q-B1 ANSWERED 11 Dec: "Post at once"** (S47-8) — the row button posts with no dialog; toast "Posted · Undo".

## Asked (kept for the record)
- **Q-B1 — one click or confirm?** Rec: **row button posts at once** (the click is the confirm), a toast says
  "Posted · Undo" for 8 s; a back-dated month still asks first. Batch "Post selected" ALWAYS shows one confirm with the
  lines and the total. Alternative: keep today's "what will be recorded" dialog on every row (safer, slower).
- **My calls (correct me if wrong):** a found match wins over a rule's category (QBO does the same) · Payee is free text
  with suggestions from customers, suppliers and earlier payees (the server takes a name, `partyName`) · batch is
  all-or-nothing, the error names the line · batch offers Post selected and Exclude selected · below 1280 px the Payee
  column folds into the row panel (no room at 1024).

## Global constraints
- Spacing tokens only `ds-1/2/3/4/6/8`; colours only from `tokens.css`; statuses dot + word (S47-2); selects via `Select`.
- Account choices exclude `BLOCKED_ROLES` / `BLOCKED_CODES` (`BankReviewPage.tsx:19-20`); the server refuses them too.
- No horizontal scroll at 1280 or 1024 (content 959 / 719 px). Table-fixed widths: tick 36 · Date 72 · Money out 100 ·
  Money in 100 · Action 128 = 436; 1280: Bank text rest · Payee 150 · Category 186; 1024: Bank text rest · Category 176 (widened in W2: "Choose business" was clipped at 104).
- One writer in `repository.ts` / `server.ts` / `review-queue.ts` at a time. CBM first (hard rule 11). No new files in
  `context/`. Never touch secrets.

## Review focus (most likely to bite; each gets a test in its task)
1. A line with **no business** in a company with several businesses: row button reads "Choose business" and opens the
   panel; it is never ticked into a batch (W1, W2).
2. **Batch with one bad line** (e.g. FY-locked date): nothing posts, every line stays Pending, the message names the line (B2).
3. **Refresh after posting** removes the row, updates the Pending count and the bank card count, and drops it from the
   selection; drafts of other rows survive (W1, W2).
4. **Two exact matches** for one line: the cell says "2 matches", the button opens the panel's match list instead of
   guessing (B1, W1).
5. **Keyboard:** Tab moves Payee → Category → button along a row; Enter on the button acts; Space on the row's tick box
   ticks; Esc closes the panel (W1, W2).

---

### Task B1: match summary for all pending lines (server, Sonnet)
**Files:** Modify `src/banking/review-queue.ts` (new function after `findMatches`), `src/api/review-queue-routes.ts`.
Test: `src/banking/review-queue.test.ts`, `src/api/review-queue-routes.test.ts`.
**Produces:** `GET /bank-feed/match-summary?companyId=&accountCode=` → `{ lines: MatchSummary[] }`,
`interface MatchSummary { lineId: string; exactCount: number; best: { kind: "DOCUMENT"; document: DocumentMatch } | { kind: "POSTED"; posted: PostedLineMatch } | null }`,
`function matchSummary(ctx: ReviewContext, companyId: string, accountCode: string): MatchSummary[]`.
- [ ] Tests first: (a) one open invoice with outstanding = line amount → `exactCount 1`, `best.kind "DOCUMENT"`;
  (b) two equal invoices → `exactCount 2`, `best` = the first by `findMatches`' ranking; (c) none equal → `exactCount 0,
  best null`; (d) a posted journal line of the same signed amount counts (`kind "POSTED"`); (e) only `FOR_REVIEW` lines
  of that account appear. Run → FAIL.
- [ ] Implement by reusing `findMatches` per line; "exact" = `outstandingPaise === |amountPaise|` or posted
  `amountPaise === line.amountPaise`. Route validates `companyId` and `accountCode` like `GET /bank-feed/lines`.
- [ ] Run tests → PASS; backend gate. **Done when:** the 5 tests pass and `tsc -p .` is 0.

### Task B2: batch post / exclude (server, Sonnet; after B1 — same files)
**Files:** Modify `src/banking/review-queue.ts`, `src/api/review-queue-routes.ts`; tests beside them.
**Produces:** `POST /bank-feed/batch`, body `{ items: BatchItem[]; confirm: boolean; confirmBackdatedMonth?: boolean }`,
`type BatchItem = { lineId: string; kind: "add"; splits: SplitInput[]; partyName?: string; narration?: string }
 | { lineId: string; kind: "match"; documents?: MatchDocumentInput[]; journalLineIds?: number[] }
 | { lineId: string; kind: "transfer"; otherAccountCode: string } | { lineId: string; kind: "exclude"; reason?: string }`.
Reply: preview `{ confirmed: false; results: { lineId; willPost; backdated?; message? }[] }`; confirmed
`{ confirmed: true; lineIds: string[] }`. `function batchReview(ctx, input): BatchReply`.
- [ ] Tests first: (a) preview of 2 adds + 1 match returns 3 results and posts nothing (journal count unchanged);
  (b) confirm posts all 3, each line leaves `FOR_REVIEW`, each has its audit row; (c) one item with no business →
  HTTP 400, message starts with the line's date and bank text, NOTHING posted, all lines still `FOR_REVIEW`;
  (d) 201 items → 400 "At most 200 lines at once."; (e) same lineId twice → 400; (f) a back-dated line without
  `confirmBackdatedMonth` → preview flags `backdated: true`, confirm refuses like the single route. Run → FAIL.
- [ ] Implement: preview = each item through the existing single-line preview path; confirm = ONE outer
  `db.transaction` calling the existing `addLine` / `matchLine` / `transferLine` / `excludeLine` with `confirm: true`
  (inner transactions become savepoints, so any throw rolls back everything). Wrap a thrown error with the line label.
- [ ] Run tests → PASS; full backend gate. **Done when:** 6 tests pass, backend suite green, `tsc -p .` 0.

### Task W1: the Pending table with in-row decisions (web, Sonnet; after B1)
**Files:** Create `web/src/screens/banking/review/ReviewTable.tsx`, `row-draft.ts`, `row-draft.test.ts`,
`ReviewTable.test.tsx`. Modify `BankReviewPage.tsx` (Pending tab renders `ReviewTable`), `api.ts`
(`useMatchSummary(companyId, code)`).
**Produces:** `type RowAction = "CHOOSE_BUSINESS" | "MATCH" | "OPEN_MATCHES" | "POST" | "TRANSFER" | "PICK_CATEGORY"`;
`interface RowDraft { mode: "match" | "categorise"; partyName: string; accountCode: string | null }`;
`function initialDraft(entry: QueueEntry, summary: MatchSummary | undefined): RowDraft`;
`function rowAction(entry: QueueEntry, summary: MatchSummary | undefined, draft: RowDraft, businessCount: number): RowAction`.
- [ ] `row-draft.test.ts` first: no business + 2 businesses → `CHOOSE_BUSINESS`; exact match → mode `match`, `MATCH`;
  `exactCount 2` → `OPEN_MATCHES`; rule ADD suggestion → mode `categorise`, account and payee pre-filled, `POST`;
  rule TRANSFER → `TRANSFER`; nothing → `PICK_CATEGORY`; switching a matched row to categorise keeps the match for
  switching back. Run → FAIL, implement, PASS.
- [ ] `ReviewTable.test.tsx`: columns in order (tick, Date, Bank text, Payee, Category or match, Money out, Money in,
  Action); match cell reads "Match · INV-001 · Raman Books"; picking a category enables Post; Post calls
  `/bank-feed/lines/:id/add` with `splits: [{ accountCode, amountPaise: |amount| }]` and `partyName` (per Q-B1:
  at once, or via the confirm dialog); clicking the row (not a control) opens `LinePanel`; after posting the row
  leaves and other rows keep their drafts; keyboard order Payee → Category → button.
- [ ] Build the table: widths from Global constraints; Payee = text input with a `<datalist>` of known names; Category
  cell = `Select` of allowed accounts, or the match text with a small "Categorise instead" link (and "Use match" back);
  rule-filled cells show "Rule: <name>" muted under the value. Button words: Match · Post · Transfer · Choose business ·
  "2 matches" (opens panel). Bank text truncates with the full text in `title`.
- [ ] Web gate. **Done when:** tests pass; in Chrome at 1280 and 1024 on the October HDFC data: the NEFT 23,600 row
  shows the invoice match and posts with one press; CHGS 354 posts to Bank charges from the row; UPI 1,180 opens the
  panel and splits 1,000 + 180 as today; no sideways scroll.

### Task W2: tick boxes and "Post selected" (web, Sonnet; after B2 and W1)
**Files:** Create `BatchBar.tsx`, `BatchConfirmDialog.tsx`, tests. Modify `ReviewTable.tsx`, `api.ts` (`postBatch`).
- [ ] Tests first: ticking shows a bar "3 selected · Post selected · Exclude selected · Clear"; header tick selects
  only READY rows (action MATCH, POST or TRANSFER); a `CHOOSE_BUSINESS` / `PICK_CATEGORY` / `OPEN_MATCHES` row's tick is
  disabled with a tooltip saying why; Post selected → preview → dialog lists each line (date, bank text, what it
  becomes, amount) and the server's totals → Post → one `/bank-feed/batch` call with `confirm: true`; a 400 keeps the
  dialog open with the server's message and posts nothing; after success the selection empties and the count updates.
- [ ] Implement; web gate. **Done when:** tests pass and in Chrome two ready lines post together and land in Posted.

### Task W3: acceptance and context (main session)
- [ ] Browser walk at 1280 + 1024 with his October figures (Phase 7 plan's 7.x Done-when): NEFT 23,600 matched,
  UPI 1,180 = 1,000 + 180, bank charge 354 posted, reconcile reaches 0, register ends 71,966. All 5 gates.
- [ ] `decisions.md` (Q-B1 answer, S47 rulings), `Progress.md`, `Testing.md` rows. Announce commits (B1+B2 one,
  W1+W2 one); push only on his yes.

## Gates (run in `book-buddha/`, vitest suites one after the other)
`npx tsc --noEmit -p .` · `npx tsc --noEmit -p web` · `npx vitest run --root . --dir src` · `npx vitest run --root . web/src` · `npx vite build`
