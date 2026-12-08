# A2/A3 Slice 3: party-level notes, GST notes, debit notes to suppliers, supplier credit use — build plan (v2, 8 Dec 2026)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development (or executing-plans). Checkbox
> steps. **Revision 2** replaces revision 1 (1 Dec), which is in git history. Spec: `plan/A2-A3 Slice 3 - Revised spec -
> notes, GST and discounts (8 Dec 2026).md`. Rulings: **S43-3** (C1–C10, his modifications), S26-1..8 where not reversed.

**Status:** DRAFT for Dhruv's approval. **No code before he approves this plan** (S43-3).
**Ship gate (C10):** the build may proceed after approval, but **no GST-related functionality ships** (push / merge /
release) until the CA has signed off the CA review pack (Task 11), recorded in `decisions.md`.

**Goal:**
1. A customer credit note is either a **GST credit note** (s.34, series `CN-`) or a **commercial credit note** (no GST,
   series `CCN-`).
2. A supplier document is a **debit note to supplier** (`DN-`). It is never a GST document. It either reverses input GST
   (ITC) against the **supplier's GST credit note** or does not touch GST.
3. Notes are raised against the party. A GST note always references **one** original invoice (C3).
4. GST type and rates are **inherited**, never picked. The GST deadline is **data-driven** (statutory cut-off and the
   annual-return filing date, C6).
5. A pending supplier GST credit note **never** reverses ITC automatically (C7).
6. Supplier credit can be used on a later bill or expense, and the use can be undone.
7. The settlement discount on receipts and payments **stays** (C1).

**Tech stack:** TypeScript, better-sqlite3, Fastify + zod, vitest. Backend files in `book-buddha/src` (this folder, C9).
Frontend (5.6 and the 6.x note screens) gets its own plan after this one.

---

## 1. Architecture (what changes and what does not)

**Kept as is:**
- **Tables and routes.** The existing `credit_notes` and `purchase_returns` tables, plus their lines, are extended
  (approach A). The internal names and the `/credit-notes` and `/purchase-returns` routes stay.
- **Linked item-return posting** stays **byte-identical**. The October figures prove it.
- **Entry sources.** The entries of a linked note keep the invoice or bill as `source_id`. An unlinked note's entries
  carry the note (`source_type` CREDIT_NOTE / PURCHASE_RETURN; TypeScript widening only).
- **FIX-3b settlement discount** on receipts and payments, with its tests and accounts, and slices 1–2 (refund, refund
  cancel, paid-at-once notes).
- **History.** Existing numbers (CN-, PR-) are never renumbered. Every existing entry stays as posted.

**New:**
- A note-level kind (`gst_kind`) and an ITC status on debit notes.
- Explicit GSTINs: a business GSTIN and state, plus snapshots on each note (C4).
- Two small rule tables for the GST deadline (C6).
- One new account for ITC pending reversal (C7).
- A `purchase_return_applications` table for supplier credit use.
- A GST checklist route (C7).

---

## 2. Questions for Dhruv on this plan (recommendation first)

| # | Question | Recommendation |
|---|---|---|
| **P1** | **C7 moves some existing test figures.** About 6 existing test files post GST supplier returns without a supplier note number: `purchase-returns`, `fix1-purchase-returns`, `line-tax`, `bill-discount`, `s20-refund-return`, `cash-flow-october`. Under C7 those returns would credit "ITC reversal pending", not Input GST. October is **not** affected, because PR-001 has no GST. | **Give those tests a supplier GST note number and date as input.** Their posted figures then stay exactly as today. Each changed test is listed in the Task 5 report for your OK. |
| **P2** | **A GST credit note when the business has no GSTIN recorded.** Every business today has none. | **Allow it, flag it on the GST checklist, and print "GSTIN not set".** Refusing it would block every return on a GST invoice, which works today. The CA gate (C10) covers shipping. |
| **P3** | **Old Q2 (PR- to DN- in test literals).** | **Still yes**, for tests that create **new** returns. Historic PR- numbers stay. |
| **P4** | **Which date the deadline is checked against.** The law speaks of declaring the note in a return; the app knows only the note date. | **Check the note date.** CA to confirm (Task 11). |
| **P5** | **The rule-table values** (section 4, D1). | Seeded as below. The **CA confirms** before ship (C10). |
| **P6** | **Which notes go in CN- vs CCN-.** Checked 8 Dec: October CN-001 is on INV-002, which has **no GST** (`taxType NONE`), and 28 of 39 test files make notes on no-GST invoices. "No GST charged = commercial" would renumber October's accepted CN-001 as CCN-001. A return on an exempt or nil-rated sale (most book sales) may also belong in the statutory series: Rule 53 speaks of a credit note against a *bill of supply* too. | **CN- = every note linked to an invoice that has a goods-returned line, plus every GST note** (`note_class` STATUTORY). **CCN- = adjustment-only notes with no GST** (COMMERCIAL). October CN-001 and every existing test keep CN-. GST lines appear only when the invoice charged GST. CA confirms (Task 11). |
| **P7** | **C7: what a pending debit note posts.** (a) Payables down by the full 1,180, with 180 parked in a **new ledger account** "ITC reversal pending". (b) Payables down by the goods value **1,000 only**: the 180 GST stays open with the supplier until the supplier's GST credit note is recorded, then Dr Payables 180 / Cr Input CGST 90 · Cr Input SGST 90 on its date. | **(b).** No new ledger account (in the spirit of C5). Input GST is untouched while pending. The supplier statement truly shows the 180 still open until the supplier issues the note. |
| **P8** | **C10 ship gate vs the one `Prototype` branch.** Holding slice-3 commits local would also block pushing Phase 6, which is on the same branch. | **A separate branch `slice3-gst` for slice 3** (your OK needed: no new branch without you), merged into Prototype after CA sign-off. Phase 6 keeps pushing on Prototype. Alternatives: hold all pushes, or keep GST notes behind an off-setting until sign-off. |

---

## 3. Accounting entries (₹; every one has a test)

Customer side. INV = 10,000 + 18% intra-state (CGST 900 + SGST 900) unless stated.

| # | Case | Entry |
|---|---|---|
| E1 | GST note, goods returned 1,000, invoice unpaid | Dr Sales 1,000 · Dr Output CGST 90 · Dr Output SGST 90 / Cr Receivables 1,180 |
| E2 | Same, invoice fully paid | … / Cr Customer Credits 1,180 |
| E3 | Same, invoice part-owed 500 | … / Cr Receivables 500 · Cr Customer Credits 680 (open balance first, as today) |
| E4 | GST note, post-sale discount 1,000 at 18% | Dr Discount Allowed 1,000 · Dr Output CGST 90 · Dr Output SGST 90 / Cr Receivables 1,180 |
| E5 | GST note on an **IGST** invoice, discount 1,000 | Dr Discount Allowed 1,000 · Dr Output IGST 180 / Cr Receivables 1,180 |
| E6 | GST note, "spread" 1,000 over invoice lines 4,000 @5% and 6,000 @18% | 400 @5% (CGST 10, SGST 10) + 600 @18% (CGST 54, SGST 54): Dr Discount Allowed 1,000 · Dr Output CGST 64 · Dr Output SGST 64 / Cr Receivables 1,128 |
| E7 | Commercial note, discount 1,000, linked, invoice unpaid | Dr Discount Allowed 1,000 / Cr Receivables 1,000 (output GST 1,800 untouched) |
| E8 | Commercial note, unlinked, goodwill 300 | Dr Discount Allowed 300 / Cr Customer Credits 300 |
| E9 | Use of E8's credit on INV-9 | Dr Customer Credits 300 / Cr Receivables 300 |
| E10 | Refunds of E2: 500, then 680 | Dr Customer Credits 500 / Cr Bank 500 · Dr Customer Credits 680 / Cr Cash 680 |
| E11 | Late goods return after the GST deadline (commercial) | Dr Sales 1,000 / Cr Receivables 1,000. Output GST stays. Refunding the GST too is a second commercial line: Dr Discount Allowed 180 / Cr Receivables 180 |
| E12 | Settlement discount at receipt (FIX-3b, **kept**) | Receipt 980 on INV 1,000: Dr Bank 980 · Dr Discount Allowed 20 / Cr Receivables 1,000 |
| E13 | Cancel any note | The exact reverse, dated the cancel date. Refused while a use or refund is live. |

Supplier side. Bill = 10,000 + 18% intra-state (Input CGST 900 + SGST 900) unless stated.

| # | Case | Entry |
|---|---|---|
| E14 | Debit note to supplier, goods 1,000 at FIFO lot cost, **supplier's GST credit note recorded**, bill unpaid | Dr Payables 1,180 / Cr Inventory 1,000 · Cr Input CGST 90 · Cr Input SGST 90 |
| E15 | Same, **supplier note pending** (C7; P7 rec (b)) | Dr Payables 1,000 / Cr Inventory 1,000. Input GST untouched; 180 still open with the supplier. *(Option (a): Dr Payables 1,180 / Cr Inventory 1,000 · Cr ITC reversal pending 180.)* |
| E16 | Later, the supplier's GST CN-88 dated 25/11 is recorded on E15 | Dr Payables 180 (Supplier Credits if the bill is paid) / Cr Input CGST 90 · Cr Input SGST 90, dated 25/11. *(Option (a): Dr ITC reversal pending 180 / Cr Input CGST 90 · Cr Input SGST 90.)* |
| E17 | Debit note, no GST (commercial), discount 200, bill unpaid | Dr Payables 200 / Cr Discount Received 200 |
| E18 | Debit note on an **expense** (rent 20,000 + IGST 3,600), reduction 2,000, supplier note recorded | Dr Payables 2,360 / Cr Rent 2,000 · Cr Input IGST 360 |
| E19 | E14 on a **paid** bill | Dr Supplier Credits 1,180 / Cr Inventory 1,000 · Cr Input CGST 90 · Cr Input SGST 90 |
| E20 | Use 500 of supplier credit on PB-9 (same fair) | Dr Payables 500 / Cr Supplier Credits 500 |
| E21 | Same use, note on Fair A, bill on Fair B | Fair A: Dr Inter-fair clearing 500 / Cr Supplier Credits 500 · Fair B: Dr Payables 500 / Cr Inter-fair clearing 500 |
| E22 | Undo E20 | The exact reverse, dated the undo day |
| E23 | Settlement discount at payment (FIX-3b, **kept**) | Payment 980 on PB 1,000: Dr Payables 1,000 / Cr Bank 980 · Cr Discount Received 20 |
| E24 | Cancel E15 before E16 | The exact reverse of E15. Pending cleared; nothing ever reached Input GST. |
| E25 | Cancel E15 after E16 | Reverse E16 first (dated the cancel date), then reverse E15 |

**Never:** a refund or a credit use carries GST. A commercial note or a pending debit note touches the Output or Input GST
ledgers. Money is computed in the browser.

---

## 4. GST and accounting validations (server-side; refusal → 400, plain words)

**Customer GST credit note (`gst_kind = GST`):**

| # | Rule | Refusal text (draft; words checked at build) |
|---|---|---|
| G1 | References exactly one finalized, uncancelled invoice of the **same customer and business** (C3) | "A GST credit note must be against one issued invoice of this customer." |
| G2 | GST lines only if the invoice's `tax_type` is not NONE. A goods return on a no-GST invoice is still a STATUTORY note (CN-) with no GST lines (P6). | "This invoice has no GST, so this note carries no GST." |
| G3 | Tax type is **inherited** from the invoice. A picked tax type is refused. | "The GST type comes from the invoice." |
| G4 | An item line's rate = its invoice line's rate. An adjustment line's rate must be one of the invoice's rates, or "spread" (server split pro rata by taxable value, paisa remainder to the largest group). | "18% is not a rate on INV-007; pick 5% or 12%, or spread it." |
| G5 | Cumulative cap per invoice: GST-note taxable value ≤ invoice taxable value, and tax per rate group ≤ the invoice's tax in that group (earlier notes included) | "This would credit more than INV-007 charged." |
| G6 | **Deadline (C6):** note date ≤ `gstNoteDeadline(invoice date, business)` (D1). Otherwise the GST kind is refused, and a commercial note is offered. | "The last date for a GST credit note on INV-007 was 30/11/26 (or the annual return date, if earlier). You can still make a credit note without GST." |
| G7 | Every adjustment line carries `adjustment_reason` (DISCOUNT, PRICE_CORRECTION, DEFICIENCY or OTHER). A **DISCOUNT** line on a GST note dated **before** the s.15(3)(b) relaxation date (D1 table, seeded 2026-11-01) needs `confirmPriorAgreement: true`. | "Confirm this discount was agreed before the sale and linked to this invoice." |
| G8 | Snapshots taken at finalize: business GSTIN and state, customer GSTIN, the invoice's number and date. Business GSTIN missing → allowed and **flagged** on the checklist (P2). | — |

**Customer commercial note (`gst_kind = COMMERCIAL`):**
- **G9:** no line carries a rate. The invoice link is optional. Item lines still need a linked invoice line (stock and
  lot cost).
- **G10:** the cap applies only when linked (as G5, on value). Unlinked notes are uncapped and go to Customer Credits.

**Debit note to supplier (`gst_kind = ITC_REVERSAL | NO_GST`):**
- **S1:** ITC_REVERSAL needs a linked bill **or** expense of the same supplier and business, with input GST > 0. Rates
  and split are inherited (bill / expense lines). The ITC reversed is capped at that document's input GST less earlier
  reversals.
- **S2 (C7):** supplier GST note number **and** date given → posts to Input GST (E14). Either one missing →
  `itc_status = PENDING`, posts to **ITC reversal pending** (E15) and appears on the checklist.
  - Recording the number and date later = route `POST /purchase-returns/:id/supplier-gst-note` → E16, dated the
    supplier note date (back-dating confirm and FY lock apply).
  - A duplicate supplier note number for the same supplier → **warning**, not a refusal.
- **S3:** NO_GST → no tax line. Allowed on any link or none. A goods return on a GST bill as NO_GST shows the warning
  "Input GST stays claimed on these goods."
- **S4:** item lines need a linked bill line, with stock on hand (as today). An expense debit note has adjustment lines
  only, capped at the expense's taxable value less earlier notes.

**Both sides:**

| # | Rule |
|---|---|
| A1 | **Account allow-list.** Customer: DISCOUNT_ALLOWED (default), SALES, user-created INCOME or EXPENSE accounts. Supplier: PURCHASE_DISCOUNT (default), PURCHASE_EXTRA_CHARGES, the expense's own account, user-created EXPENSE or INCOME accounts. **Refused:** asset, liability and equity accounts, ROUNDING, ROUND_OFF, COGS, STOCK_ADJUSTMENT, UNCATEGORIZED, UNCATEGORIZED_INCOME, and the new ITC_REVERSAL_PENDING. |
| A2 | A note is one kind only. Mixed lines are refused. |
| A3 | **Credit use:** same company and business; target finalized and uncancelled; amount ≤ min(credit left, target owed); use date ≥ note date and ≥ target date; never the note's own document. |
| A4 | Back-dating confirm and FY lock on every dated action (G, S21-3). Before-opening per the note's own date. Every action audited (R6). |

**D1 — deadline service (C6, no hard-coded date):**
- **Rule table** `gst_time_limits`, seeded (P5; the CA confirms):

  | Rule | Applies to | Value |
  |---|---|---|
  | `CN_DECLARE_BY` | supply FYs from 2021-22 | 30 November after the FY end (Finance Act 2022; **UNVERIFIED, CA**) |
  | `S15_3B_RELAXED_FROM` | — | 2026-11-01 |

  Each row has a `source` text. Values change only by migration.
- **FY with no rule** (before 2021-22): the GST kind is refused with "No GST deadline rule is set for FY 20-21." The
  app holds no data that old.
- **Filing dates** `gst_annual_returns(business_id, fy_label, filed_on)`, set by the user:
  `PUT /businesses/:id/gst-annual-returns/:fy`.
- **Deadline:** `gstNoteDeadline(invoiceDate, businessId)` = the earlier of the table cut-off for the invoice's FY and
  the recorded filing date.
- **Filing date not recorded:** the response carries the warning "Annual return filing date for 25-26 not recorded — the
  deadline may be earlier" (not a refusal).

**N — numbering:**
- **Series:** `CN-` (GST notes), `CCN-` (commercial), `DN-` (debit notes). Format `<P>-NNN/YY-YY`, per business per FY,
  max + 1 (as today).
- **Counters:** the existing PR- numbers and imported numbers never feed DN-. A historic CN- note back-filled as
  COMMERCIAL keeps its CN- number and is listed, not renumbered.
- **N1:** every number, app-made or imported, is ≤ 16 characters and uses only `[A-Za-z0-9-/]` (Rule 53).
- **N2:** UNIQUE index (business, number) per table. The migration **reports** any duplicates first and stops; it never
  repairs.
- **N3:** a number is given at first save (S17-8). Cancelled notes keep their number.

---

## 5. Readers of the note → document link (about 62 sites; each group has a task and a test with an unlinked note)

| Group | Task | Proving test |
|---|---|---|
| Customer / supplier delete guards (`repository.ts ~1202-1231`) | 3 | A party whose only document is an unlinked note cannot be deleted |
| Numbering, save, get, list | 3 | List by party returns unlinked notes; CN / CCN / DN counters independent |
| Finalize, cancel, latest-first, caps, stock back | 4, 5 | Unlinked finalize and cancel; latest-first applies to linked notes only |
| Refunds and uses reading `getInvoice(note.invoiceId)` / the bill | 4, 5, 6 | Refund, cancel refund and use of an unlinked note; FY lock read from the note's business |
| Statements, open items, credit-balance report | 8 | Unlinked rows; closing identity |
| Cash basis (`deriveCashView`) | 8 | Section 7 cash-basis tests |
| Credit-notes, sales-returns, stock-movement reports | 8 | Unlinked note under its own customer; sales-returns = item lines only |
| GST reports (output and input tax) | 8 | Only GST-kind / confirmed-ITC lines counted, in the note's (or supplier note's) month |
| Export skip (`exports.ts:225-228`), import duplicate check (`import-documents.ts:235-243`) | 9 | Unlinked note exported; re-import caught |
| Historic migration back-fills (v6, v7, v34) | — | Unchanged |

## 6. Global constraints

- **Gates** from `book-buddha/`, read the counts:
  - `npx tsc --noEmit -p .` → 0
  - `npx tsc --noEmit -p web` → 0
  - `npx vitest run --root .` → all green
  - `npx vite build` → OK
  - **Baseline** = the count at the start of Task 1, plus this slice's tests. **No test is deleted** (C1 dropped old Q1).
- Integer paise. Correction by reversal only. Bad input or an unknown id → 400, never 500.
- **October and the Testing.md "must never move" figures do not move. Red = STOP.**
- **Migrations:** only the orchestrator registers them (v43, v44). Rebuilds follow the v9 pattern. Version pins to
  update: `migration-v42-refund-cancel.test.ts:54-56`, `backup.test.ts:161`, `bill-discount.test.ts:41`,
  `payment-cancellation.test.ts:35`, `journal-dimensions.test.ts:211`.
- **Hard rules for every worker:**
  - CBM first, project `C-Users-Admin-Desktop-Book-Buddha-Prototype-book-buddha`.
  - Never touch secrets. No file in `context/`. No commit, install or delete.
  - Never change an existing test; report each one (P1 and P3 are the only approved kinds of change).
  - One worker on `repository.ts` / `server.ts` at a time.
  - Keep line endings.

---

## 7. Tasks

### Task 0 — Baseline (before any worker opens `repository.ts`)
- [ ] Phase 6.0 / 6.0b (read routes; 6.0b is still being built) finished, the **full** backend suite run by the
  orchestrator, and committed. Its baseline count is recorded here.
- [ ] Branch per P8.
- [ ] **G6 regression sweep.** Tests that make a GST note on an FY 25-26 invoice while "today" defaults to the real date
  (now past 30/11/26) would fail. Find them (grep) and pin their note date or `today` as an **input** change, listed for
  approval (same kind as P1).

### Task 1 — Migrations v43 (notes, GST data) and v44 (supplier credit uses)
**Files:** new `src/database/party-notes-schema.ts`, `gst-rules-schema.ts`, `purchase-return-applications-schema.ts`;
`migrations.ts` (orchestrator registers); `accounting/types.ts`; `purchasing-types.ts`. Test:
`src/database/migration-v43-party-notes.test.ts`.

**v43:**
- **Notes header.** `credit_notes` gains customer_id, business_id, fair_id, nullable invoice_id, tax_type,
  `gst_kind` ('GST' | 'COMMERCIAL'), `business_gstin`, `party_gstin`, `ref_number`, `ref_date`, `original_number`
  (imported).
- **Purchase returns header.** `purchase_returns` gains supplier_id, business_id, fair_id, nullable bill_id, `expense_id`
  (CHECK at most one), tax_type, `gst_kind` ('ITC_REVERSAL' | 'NO_GST'), `itc_status` ('NOT_APPLICABLE' | 'PENDING' |
  'REVERSED'), `supplier_gst_note_number`, `supplier_gst_note_date`, the snapshots, `ref_number`, `ref_date`.
- **Note lines.** `line_kind` (ITEM default | ACCOUNT), `account_code`, `rate_mode` (INHERIT | RATE | SPREAD).
- **Businesses.** `gstin`, `state_code` (nullable).
- **New tables.** `gst_time_limits` (seeded per D1) and `gst_annual_returns`.
- **New account (only if P7 = (a)).** Seed `ITC_REVERSAL_PENDING` "ITC reversal pending (supplier credit note
  awaited)", type LIABILITY, for every company. Under P7 (b), the recommendation, no account is added.
- **Uniqueness.** Duplicate report, then UNIQUE (business_id, number) on both note tables.
- **Naming (P6).** The customer column is `note_class` (STATUTORY | COMMERCIAL), with `has_gst` derived from the lines.
  The `gst_kind = GST / COMMERCIAL` wording elsewhere in this plan reads as: STATUTORY with GST lines / COMMERCIAL.

**Back-fill (classification only, no entry touched):**
- Credit notes: header from the invoice. Every existing note is linked with item lines, so `note_class` = STATUTORY
  (keeps its CN- number, P6).
- Returns: header from the bill. `gst_kind` = ITC_REVERSAL if the posted entry credited any INPUT_* account, else NO_GST.
  `itc_status` = REVERSED or NOT_APPLICABLE.
- Historic returns have no supplier note number. They are listed on the checklist as "historic, already reversed", not
  pending.

**v44:** `purchase_return_applications` (bill_id OR expense_id), copying `opening_supplier_credit_applications`.

- [ ] **Tests.** On a v42 database with a linked GST credit note (with refund and application), a no-GST credit note,
  a GST return with refund and a no-GST return:
  - every row and id is kept, and the back-fill is as above;
  - `foreign_key_check` is empty and the indexes are kept;
  - the GST rules are seeded and the new account exists;
  - refused: a note with no party, an ACCOUNT line without an account, a return with both a bill and an expense, and a
    duplicate number;
  - a second run changes nothing;
  - a duplicate-number database stops with the report.
- [ ] **Gate:** the full suite is green with no behaviour change; only version pins move.

### Task 2 — Business GSTIN, annual-return dates, deadline service
**Files:** `repository.ts` (business update, deadline), `server.ts` (`PATCH /businesses/:id` {gstin, stateCode?},
`GET|PUT /businesses/:id/gst-annual-returns/:fy`), new `src/accounting/gst-deadline.ts` (pure). Test:
`src/database/a3-gst-deadline.test.ts`.
- [ ] GSTIN: format and check-digit validation (same algorithm as `web/src/lib/gstin.ts`). The state code is derived
  from the first two digits, and a mismatched code is refused. An empty GSTIN is allowed (C4).
- [ ] **Deadline tests:**
  - an invoice dated 10/05/25 (FY 25-26) has deadline 30/11/26;
  - with the annual return filed 15/10/26, the deadline is 15/10/26;
  - FY 20-21 uses 30/09/21;
  - an unrecorded filing date returns the warning;
  - `S15_3B_RELAXED_FROM` is read from the table, never from a constant;
  - changing a table row in the test changes the answer, which proves nothing is hard-coded.

### Task 3 — Note header, kinds, numbering, snapshots
**Files:** `repository.ts` (`saveCreditNote`, `createPurchaseReturn`, `nextBusinessNumber` gains CCN and DN, get and
list), `server.ts` inputs (`customerId` / `supplierId`, optional link, `gstKind`, `supplierGstNote`). Test:
`src/database/a3-party-notes-header.test.ts`.
- [ ] **Tests:**
  - a linked note stores the invoice's party, business, fair and tax type, and refuses a different `customerId`;
  - CN-001 (GST), then CCN-001 (commercial), then CN-002: the counters are independent;
  - DN-001/25-26, then DN-002; an imported PR-007/25-26 does not move DN;
  - a 17-character or bad-character imported number → 400;
  - a duplicate → 400;
  - delete guards; list by party.
- [ ] Report failing tests. Literals are updated only per P3.

### Task 4 — Customer notes: lines, GST rules, posting, refunds, use, cancel
**Files:** `repository.ts` (`validateCreditNoteLines`, `creditNotePostings`, `finalizeCreditNote`, `cancelCreditNote`,
`applyCreditNote`, refunds), `server.ts`. Test: `src/database/a3-credit-notes-gst.test.ts`.
- [ ] One test per entry E1–E11 and E13, with exact lines and balances.
- [ ] One refusal test per rule G1–G10 and A1–A3. Specifically:
  - a control account (Receivables, Cash, Customer Credits, Output CGST, ITC_REVERSAL_PENDING) → 400;
  - an UNCATEGORIZED or STOCK_ADJUSTMENT account → 400;
  - a picked tax type on a GST note → 400;
  - a rate not on the invoice → 400;
  - mixed kinds → 400;
  - a GST note on a no-GST invoice → 400;
  - a GST note past the deadline → 400 naming the date, and the same note as commercial → OK (E11);
  - a GST discount line dated before the relaxation date without the confirm → 400.
- [ ] Linked item-only GST notes post **byte-identically** to today (compare with entries from the v42 code path).
  October green.

### Task 5 — Debit notes to supplier: ITC status, supplier GST note, expense link
**Files:** `repository.ts` (`validatePurchaseReturnLines`, `finalizePurchaseReturn`, `cancelPurchaseReturn`,
`recordSupplierRefund`, new `recordSupplierGstNote`), `server.ts` (`POST /purchase-returns/:id/supplier-gst-note`).
Test: `src/database/a3-debit-notes-itc.test.ts`.
- [ ] One test per entry E14–E19, E24 and E25.
- [ ] **Pending:**
  - the Input GST ledger and the input-tax report are **unchanged** by E15;
  - E16 dated on the supplier note date (back-dating confirm when needed);
  - recording a second time → 400;
  - a duplicate number → warning.
- [ ] **Expense link:** capped at the expense's taxable value; an item line refused; another supplier's expense refused.
  The NO_GST goods-return warning is returned.
- [ ] P1: update the ~6 listed test files by **adding** a supplier GST note to their inputs, and show that their posted
  figures are unchanged. Report each file:line.

### Task 6 — Supplier credit use and undo
**Files:** `repository.ts` (`applyDebitNoteCredit`, `unapplyDebitNoteCredit`, `listDebitNoteApplications`), `server.ts`
(`POST /purchase-returns/:returnId/applications`, `GET` the same, `POST /purchase-return-applications/:id/undo`). Tests:
`src/database/a3-supplier-credit-use.test.ts` and `src/api/a3-supplier-credit-use-routes.test.ts`.
- [ ] **Interfaces** as in revision 1 (id `je-debit-note-apply-<id>`; cross-fair `-a` / `-b`).
- [ ] **E20–E22:**
  - use DN credit 500 on a 2,000 bill → owes 1,500;
  - the same on an expense.
- [ ] **Refused:**
  - another supplier or another business;
  - more than the credit left, or more than the target owes;
  - the note's own document;
  - a draft or cancelled note;
  - a use date before the note or target date.
- [ ] Cancelling a debit note with a live use is refused. Audit events `purchase_return.applied` / `.unapplied`.
- [ ] Bill and expense open amounts, `recordSupplierPayment` caps, open items and the 6.0b balances routes all count
  the use.

### Task 7 — Settlement discount kept (C1): regression only
**Files:** none changed in behaviour. Test: `src/database/a3-settlement-discount-kept.test.ts`.
- [ ] E12 and E23 produce exactly today's entries.
- [ ] A settlement discount never touches any GST account.
- [ ] A short receipt with no discount stays a part payment.
- [ ] FIX-3b tests unchanged and green.
- [ ] The receipt or payment statement rows are unchanged.
- [ ] The Testing.md row "bill 1,000 · pay 980 + discount 20" stays as accepted (old Q1 dropped).

### Task 8 — Reports, statements, cash basis, GST checklist
**Files:** `reports-customers.ts`, `repository.ts` (`getSupplierStatement`, `deriveCashView`), `reports-sales.ts`,
`reports-transactions.ts`, `cash-flow.ts`, `open-items.ts`, the GST reports, new `GET /gst/checklist?businessId`. Test:
`src/database/a3-reports-gst-notes.test.ts`.
- [ ] **Statements:**
  - unlinked CCN −300 → CREDIT_USED / CREDIT_APPLIED rows;
  - closing = Receivables − Customer Credits (Payables − Supplier Credits);
  - supplier DN use rows likewise.
- [ ] **GST reports:**
  - output tax falls by E1 and E4–E6 in the **note's month**, never by E7, E8 or E11;
  - input tax falls by E14, E18 and E16 in the **supplier note's month**, never by E15 or E17.
- [ ] **Cash basis** (revision-1 rules kept):
  - an unlinked CCN in Dec, used in Jan → accrual Dec, cash Jan; undo in Feb → back in Feb;
  - a DN credit used on a later bill counts in the use month;
  - a refunded paid-at-once return, then a use of the rest → both recognised.
- [ ] **Checklist** lists:
  - debit notes with ITC pending;
  - GST notes whose business GSTIN is missing;
  - GST notes within 30 days of their deadline;
  - FYs with no annual-return date;
  - historic reversed returns without a supplier note number (marked "historic").
- [ ] **Other reports:**
  - the credit-notes report shows the kind column;
  - sales-returns and purchase-returns = item lines only;
  - cash flow: a note never moves cash.

### Task 9 — Import and export (both sides)
**Files:** `import-export/import-documents.ts`, `exports.ts`. Test: `src/import-export/a3-notes-import.test.ts`.
- [ ] **Credit-note columns:** Note kind, Original invoice no. + date, Customer, Fair, Line kind, Item, Qty, Line
  account, Rate mode / GST rate, Original number, Refund account + date + amount (S26-8), Apply-to invoice + amount +
  date.
- [ ] **Debit-note columns:** the same, plus ITC treatment and the supplier GST note no. + date. This is a **new**
  import and export.
- [ ] **Same validations:** every row goes through the same repository calls (save → finalize → refund / apply /
  record supplier note).
- [ ] **Tests:**
  - each G, S, A and N rule fires on import;
  - one bad row → nothing imported;
  - export → import round-trip keeps every column;
  - an unlinked note is exported;
  - re-import is caught as a duplicate;
  - an imported 17-character number is refused.

### Task 10 — Full gate, moved figures, hand-check
- [ ] All gates. List every failing expectation (file:line, old → new, rule). **STOP** if an October, "must never
  move" or hand-accepted figure moves.
- [ ] Hand-check script (scratch `vite-node`, fixed today) printing E1–E25 entries, balances, statements, accrual and
  cash P&L, GST report figures and the checklist, each with MATCH / MISMATCH.

### Task 11 — CA review pack (C10 ship gate)
- [ ] An HTML page (artifact or file, his choice). For each of L1–L6 and D1, it shows the rule as implemented, the
  table values, the refusal text, E1–E25 with GST-report effects, and the checklist. Each item has a sign-off box.
- [ ] Until the CA signs and the sign-off is recorded in `decisions.md`, GST-kind notes, ITC reversal and the deadline
  rules are **not pushed or released**. Commits stay local.

---

## 8. Edge-case test matrix (each row is a named test in Tasks 4–8)

| Case | Expected |
|---|---|
| Partial return, then a second return on the same line | Qty cap = sold − all finalized returns. GST at the line's rate. |
| Two GST notes on one invoice reaching the cap; a third | Third refused (G5) |
| Partial refunds ×3, the middle one cancelled | Credit left telescopes to the paisa; refusal above credit left |
| Cancel a note with a live use, then with a live refund | Refused each time; after undo / cancel refund → nets to nil |
| Cancel the earlier of two linked notes | Refused: latest first (linked only) |
| Note in the next FY, invoice in a locked FY | Allowed (note date open); G6 checked |
| Note on the deadline day; the day after | GST OK; GST refused, commercial OK |
| Annual return filed before 30 Nov | Deadline = filing date |
| GST note on an invoice whose customer has no GSTIN (B2C) | Allowed; party GSTIN snapshot empty |
| Business GSTIN missing | Allowed, flagged (P2) |
| Pending ITC debit note cancelled; or confirmed, then cancelled | E24 / E25 |
| Supplier GST note dated in a locked FY | Refused (FY lock); the user dates it in the open period on CA advice |
| Cross-fair use and undo | Each fair's trial balance balances at every step |
| Expense paid at once + debit note | Excess to Supplier Credits (mirror of slice 2) |
| Imported note: 17-character number; duplicate; control account | Row refused, nothing imported |
| Back-dated note (past month) | One confirm, as everywhere |

## 9. Regression tests (must stay green, unchanged unless listed under P1 / P3)

October e2e and `cash-flow-october` (figures fixed) · FIX-3b tests (9) and `bill-discount` S17-7 Q2 (kept by C1) ·
slices 1–2 (refund cancel, paid-at-once notes, counter refund) · `customer-credits.test.ts` (partial refunds) ·
opening credits (FIX-3c, S22-3, S23-1) · numbering S17-4 / S25 tests · audit chain (R6) · backup and restore.

## 10. Checkpoints and commits

- **Acceptance points for Dhruv:**
  1. After **Task 6**: documents and postings; hand-check E1–E25.
  2. After **Task 10**: reports, checklist, imports.
- **Commits** (each announced: paths, branch, message, why one commit; push only on a separate yes **and** after the CA
  sign-off for GST parts): T1 · T2 · T3 · T4 · T5 · T6 · T7 · T8 · T9 · this plan.

## 11. Follow-on frontend (own plan after this one)

| Item | What it covers |
|---|---|
| 5.6 | Credit-note editor with kind toggle and inherited GST; party-level note; settlement-discount field on Receive payment (C1) |
| 6.x | Debit note to supplier, with the supplier GST note box and "pending" state; supplier credit use; settlement discount on Pay supplier |
| Settings | Business GSTIN; annual-return filing dates |
| GST checklist | The GST checklist page |

Labels follow the spec R12: "GST credit note", "Credit note (no GST)", "Debit note to supplier", "Supplier's GST credit
note".
