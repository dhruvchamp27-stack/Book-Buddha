# Slice 3 — Revised specification: credit notes, debit notes, GST and discounts (8 Dec 2026)

**Status:** DRAFT for Dhruv's approval. Nothing is built. It changes nothing until he approves. The slice 3 build plan
(`plan/A2-A3 Slice 3 - Party-level notes and discounts build plan (1 Dec 2026).md`) and rulings S26-2..S26-8 are left
as they were. Where this spec **reverses one of his own rulings**, it says so and asks (section 2).
**Primary aim:** correct accounting and GST, not tests that pass.

---

## 0. Facts this spec stands on (checked in this folder, branch `Prototype`, 8 Dec)

| # | Fact | Where |
|---|---|---|
| F1 | A customer item return debits **SALES** directly, per GST rate. There is no Sales Returns account. | `repository.ts:5747` |
| F2 | A supplier item return credits **INVENTORY** at lot cost and **reverses Input GST** at the bill's rates. The rest goes to PAYABLES / SUPPLIER_CREDITS. | `finalizePurchaseReturn` ~7163, `purchaseReturnTaxLines` |
| F3 | Seeded INCOME / EXPENSE accounts include control-type ones: STOCK_ADJUSTMENT, UNCATEGORIZED, UNCATEGORIZED_INCOME, PURCHASE_EXTRA_CHARGES, ROUNDING, ROUND_OFF, COGS. DISCOUNT_ALLOWED is EXPENSE; PURCHASE_DISCOUNT ("Discount Received") is INCOME. | `chart-accounts-schema.ts` |
| F4 | GSTIN is stored on **customers and suppliers only**. The **business has no GSTIN or state**, and no place of supply is stored. An invoice holds only `tax_type` (NONE / CGST_SGST / IGST) plus a rate per line. | schemas, `server.ts:42-48` |
| F5 | Numbers come from `nextBusinessNumber` as max + 1 per business per FY, e.g. `CN-001/25-26` (12 characters). **No UNIQUE index** on note or return numbers. | `repository.ts` ~2640 |
| F6 | Several partial refunds per note, a refund account always picked, cancel refund, and credit left exactly to the paisa are **built and tested** (slices 1–2). | `customer-credits.test.ts:209` |
| F7 | The settlement discount on receipts and payments (FIX-3b, v37) is **built and tested**: one entry, Dr Discount Allowed / Cr Receivables. | `recordPayment`, `recordSupplierPayment` |
| F8 | This folder is at **migration v42** and already has the slice-2 routes (`/purchase-returns/return-and-refund`). Slice 3 can land **here**. (HOT's "slice 2 uncommitted" is about the other checkout.) | `migrations.ts`, `server.ts:1843` |

## 1. Law used (secondary sources checked 8 Dec; **CA to confirm before build**)

| # | Rule | Effect on the design |
|---|---|---|
| L1 | CGST s.34(1): a **registered supplier** may issue a GST credit note when one or more tax invoices overstate value or tax, goods are returned, or the supply is deficient. Since **1 Nov 2026** (Finance Act 2026, Notfn 03/2026-CT) this expressly includes a s.15(3)(b) discount. | A GST credit note always points back to a tax invoice. |
| L2 | s.15(3)(b) as amended 1 Nov 2026: the **prior-agreement and invoice-linkage conditions are dropped**. The recipient must still **reverse its ITC**. Notes dated before 1 Nov 2026 fall under the old test. | A post-sale discount may now carry GST, but only on a GST credit note. |
| L3 | Circular 92/11/2019: a **financial / commercial credit note without GST** may always be issued. It does **not** reduce the value of supply or the output tax. | A "no GST" note is a separate kind of document, never reported as a GST note. |
| L4 | s.34(2): a credit note must be **declared by 30 November after the end of the FY of the supply** (or the annual-return date, if earlier). | No GST reduction after that date: the note can only be commercial. |
| L5 | Rule 53(1A): the note carries a **serial number of at most 16 characters** (letters, digits, `-`, `/`), **unique for the FY**, plus the **number and date of the original invoice(s)**, value, rate and tax. | Length check, uniqueness, original reference. |
| L6 | A GST **debit note** (s.34(3)) is issued by the **supplier** when value goes **up**. A buyer's "debit note" for a purchase return is a **commercial document only**. For a purchase return, the GST document is the **supplier's GST credit note**, and the buyer reverses ITC against it. | Our supplier-side document is never a GST document. We record the supplier's note number. |

Sources: CBIC [s.34](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter7/section34_v1.00.html) ·
[Circular 92/11/2019](https://gstcouncil.gov.in/sites/default/files/2024-06/circular-cgst-92.pdf) ·
[LKS on Finance Act 2026 ss.153-155, from 1 Nov 2026](https://www.lkslaw.com/insights/updates/indirect-tax-update/cgst-act-2017-amendments-by-sections-153-to-155-of-the-finance-act-2026-effective-from-1-november-2026) ·
[Taxscan on post-sale discounts after Finance Act 2026](https://www.taxscan.in/top-stories/post-sale-discounts-under-gst-after-finance-act-2026-what-changes-for-itc-reversal-and-credit-notes-1449893) ·
[Tally on credit notes](https://tallysolutions.com/gst/credit-note-under-gst/).
I have not read the CBIC text of Rule 53 or the enacted wording of the Finance Act. The CA confirms L4, L5 and L2's ITC condition.

---

## 2. Decisions that need Dhruv (recommendation first). Each blocks the requirement shown.

| # | Question | Recommendation | Blocks |
|---|---|---|---|
| **C1** | Settlement discount at receipt / payment: keep the built FIX-3b as a **"Settlement discount (no GST change)"**? This **reverses S26-2(1) and part of S26-3**, which said "a discount is always a note". | **Keep it.** It is legitimate, built and tested, and does not touch GST. A discount that should reduce GST goes on a GST credit note. Q1 (deleting 11 tests) and slice-3 Task 6 are dropped. | R6, R13 |
| **C2** | Numbering: **separate series** for GST credit notes (`CN-`) and commercial credit notes (`CCN-`)? This **reverses S26-5(a)**, "one series". | **Separate.** The GST series must be consecutive and unique (L5). Commercial notes in the same series would leave gaps in the reported range. Existing CN- numbers are never renumbered. | R1, R9 |
| **C3** | Can one GST credit note cover **several invoices** in v1? | **One invoice per GST note in v1** (the law allows several, it does not require it). A volume discount across invoices becomes one GST note per invoice, or a commercial note. A link table can be added later without rebuilding anything. | R2 |
| **C4** | Is one **"business" one GST registration (GSTIN)**? | **Yes, assume so.** Then numbering per business = per GSTIN, and credit is never used across businesses. If a business can hold two GSTINs, numbering must move to per-GSTIN. | R8, R9 |
| **C5** | Separate **Sales Returns / Purchase Returns ledgers**? | **No, not now.** Moving item returns off SALES would move the October figures. "Sales returns" and "Purchase returns" stay as **report** views. | R4 |
| **C6** | A GST credit note after the s.34(2) deadline (L4): refuse it, or warn? | **Refuse the GST kind; offer "commercial (no GST)".** A late goods return then keeps output GST (see R3, example E). | R3 |
| **C7** | Supplier's GST credit note number: **required** before input GST can be reversed, or may it be "pending"? | **Optional, shown as "Awaiting supplier's GST credit note"** in a list, so a missing number is never silent. | R1, R11 |
| **C8** | A GST debit note on our **sales** side (price goes **up** after the invoice)? | **Out of scope.** Raise a new invoice. A supplier's GST debit note is recorded as a new bill. | R12 |
| **C9** | Where slice 3 is built. | **This folder**, branch Prototype (F8). | all |
| **C10** | CA sign-off on L2, L4, L5 and the ITC treatment before any GST code ships. | **Yes.** | R3, R9 |

---

## 3. The model in one table (the basis for the 13 sections)

| Side | Document (UI name, internal table) | Classification `gst_kind` | GST effect | Number |
|---|---|---|---|---|
| Customer | **Credit note** (`credit_notes`) | `GST` — a s.34 note, must reference a tax invoice | Output GST reduced at the **invoice's** rates and split | `CN-001/26-27` (statutory series) |
| Customer | **Credit note** (`credit_notes`) | `COMMERCIAL` — no GST, invoice optional | None; never in a GST report | `CCN-001/26-27` (C2) |
| Supplier | **Debit note to supplier** (`purchase_returns`) | `ITC_REVERSAL` — the supplier gives a GST credit note | Input GST credited at the **bill's** rates; supplier's note no. and date recorded | `DN-001/26-27` (internal; old PR- numbers kept) |
| Supplier | **Debit note to supplier** (`purchase_returns`) | `NO_GST` — commercial | None; ITC untouched | `DN-` (same internal series) |

A note is **one kind, never mixed** (this replaces the per-line GST choice of S26-3). Each line is **Goods returned**
(an item line, needs the original line) or **Adjustment** (an account line).

---

## 4. The 13 requirements

### R1 Accounting notes vs GST notes
- **Original:** S26-3 / call 2: each line chooses "no GST change" or a rate; one note can mix both; one series (S26-5).
- **Corrected:** the classification lives on the **note**: `gst_kind` GST / COMMERCIAL on the customer side, ITC_REVERSAL / NO_GST on the supplier side. No mixing. GST notes get the statutory series. Commercial notes never feed GST reports.
- **Why:** a GST credit note is reported **whole** in the return. A commercial line inside it would be misreported, or would leave a document that is half statutory (L1, L3).
- **Entries:** GST note on INV 1,000 + 18% (CGST+SGST), goods returned → Dr Sales 1,000, Dr Output CGST 90, Dr Output SGST 90 / Cr Receivables 1,180. Commercial "goodwill" note 500 → Dr Discount Allowed 500 / Cr Receivables (or Customer Credits) 500; no GST line.
- **Changes:** DB `credit_notes.gst_kind`, `purchase_returns.gst_kind`, plus `supplier_gst_note_number` and `supplier_gst_note_date`. Backend: kind-specific validation; GST reports read GST-kind notes only. Frontend: a kind toggle first, then lines. Back-fill (R13).

### R2 Original invoice references
- **Original:** call 1: one optional `invoice_id` / `bill_id` (or `expense_id`). Call 4: item lines need it.
- **Corrected:** a **GST** note **must** reference one finalized, uncancelled invoice of the same customer and business (C3: one per note in v1). An item line must reference its original invoice line (as today). A **commercial** note: reference optional. Supplier side: `bill_id` OR `expense_id`, optional for NO_GST, **required for ITC_REVERSAL** (the reversal must match tax that was actually claimed). The note stores the reference's number and date, so a printed note shows "against INV-007/26-27 dated 03/05/26" (L5).
- **Why:** L1 and L5 need the original invoice. Standalone commercial adjustments stay free (L3).
- **Changes:** validation only, plus a read of the reference's number and date for print and export. A multi-invoice link table is deferred (C3).

### R3 GST treatment
- **Original:** call 5: an unlinked note's user **picks** CGST+SGST or IGST. Call 2: an account line picks any rate.
- **Corrected:** on a GST note, **tax type and rates are inherited, never picked**:
  - Item lines take their invoice line's rate (as today).
  - An adjustment line picks **one of the rates on the referenced invoice**. "Spread over the invoice" splits the line across the invoice's rates in proportion to taxable value; the server does the arithmetic and gives any paisa remainder to the largest group.
  - The split is CGST+SGST or IGST exactly as on the invoice. An invoice with `tax_type` NONE cannot take a GST note.
  - A rate change since the invoice is ignored: the **original** rate applies.
  - The deadline (L4) is checked on the note date against the invoice's FY (C6).

  The supplier side mirrors this from the bill or expense. Place of supply is never re-derived: the app has no business GSTIN or state (F4), and inheriting the original document's tax type is the only safe rule until N-7.
- **Why:** a picked tax type could post IGST against a CGST+SGST invoice and misstate the return. The app cannot validate a pick (F4).
- **Entries:**
  - **A.** Post-sale discount on INV 10,000 @ 18% intra-state, GST note 1,000 → Dr Discount Allowed 1,000, Dr Output CGST 90, Dr Output SGST 90 / Cr Receivables 1,180.
  - **B.** The same discount as a commercial note → Dr Discount Allowed 1,000 / Cr Receivables 1,000; output GST 1,800 stays.
  - **C.** An IGST invoice follows the same pattern with Dr Output IGST 180.
  - **D.** Invoice lines 5% (4,000) + 18% (6,000), "spread" 1,000 → 400 @ 5% (CGST 10 + SGST 10) and 600 @ 18% (CGST 54 + SGST 54); Cr Receivables 1,128.
  - **E.** A late goods return (after the deadline), commercial → Dr Sales 1,000 / Cr Receivables 1,000. Output GST is not recoverable, so the customer is owed only 1,000 unless the business chooses to refund the GST as well (Dr Discount Allowed 180 / Cr Receivables 180).
- **Changes:** remove the free `tax_type` and rate input on notes. Add a server rate check against the reference. Add the proportional split. Add the deadline check (`noteDate > 30 Nov of FY(invoice)+1` → refuse GST kind). For notes dated before 1 Nov 2026, the old s.15(3)(b) conditions apply to discount lines: the app shows a confirm "a discount agreed before the sale and linked to this invoice" (L2).

### R4 Account selection
- **Original:** call 3: any INCOME or EXPENSE account except ROUNDING, ROUND_OFF and COGS.
- **Corrected:** an **allow-list per side**, because the type rule still lets STOCK_ADJUSTMENT, UNCATEGORIZED*, PURCHASE_EXTRA_CHARGES and OTHER_INCOME through (F3):
  - **Customer:** DISCOUNT_ALLOWED (default), SALES (a price correction or allowance, which acts as a contra-revenue), and accounts **the user created** of type INCOME or EXPENSE.
  - **Supplier:** PURCHASE_DISCOUNT (default), PURCHASE_EXTRA_CHARGES (a freight charge billed in error), the **expense's own account** on an expense note, and user-created EXPENSE or INCOME accounts.
  - **Always refused:** asset, liability and equity accounts, ROUNDING, ROUND_OFF, COGS, STOCK_ADJUSTMENT, UNCATEGORIZED*.
  - Stock moves **only** through item lines.
- **Why:** contra-income (SALES as an allowance) and contra-expense (crediting the original expense) are legitimate. Uncategorised and stock-adjustment accounts would hide errors. C5 keeps SALES as the return account so October does not move.
- **Changes:** a code-level allow-list plus an `is_system` read (seeded codes). Plain refusal text names the allowed accounts.

### R5 Goods returns vs expense adjustments
- **Original:** call 4: an expense debit note may have account lines only, capped at the expense's pre-tax amount.
- **Corrected:**
  - **Goods returned** = item lines, which need the original bill or invoice line. Quantity is capped at sold or bought minus already returned (as today). Stock and cost follow FIFO (F2). A return on a bill also needs the stock to be on hand (as today).
  - **Adjustment** on an **expense**: any allowed expense account, the expense's own account offered first. Value capped at the expense's taxable value less earlier notes. ITC reversal capped at the expense's input GST less earlier reversals (a damaged-service or rate-difference debit note is legitimate).
  - **Adjustment** on a **bill** (a rate difference on stock) → Discount Received (simplification: it does not re-cost lots already sold; CA note).
  - Caps apply to **linked** notes only. Unlinked commercial notes are uncapped but can only sit in party credit.
- **Entries:** debit note on an expense "Rent 20,000 + IGST 3,600" for 2,000 rent reduction, ITC_REVERSAL (supplier's GST CN-88) → Dr Payables 2,360 / Cr Rent 2,000, Cr Input IGST 360.
- **Changes:** validation in `validatePurchaseReturnLines`; expense link (call 1, kept).

### R6 Discounts
- **Original:** call 10 and S26-2(1): FIX-3b removed; any receipt or payment carrying a discount gets a 400; a discount is only ever a note.
- **Corrected (C1):** four kinds, each with its own treatment:

| Kind | Where | GST | Entry (₹) |
|---|---|---|---|
| Trade discount, on the invoice face | Invoice / bill header discount (built) | Reduces taxable value (s.15(3)(a)) | Invoice is posted net |
| Cash / settlement discount, at receipt | **Receipt "Settlement discount" (FIX-3b, kept)** | None | Receipt 980 on INV 1,000: Dr Bank 980, Dr Discount Allowed 20 / Cr Receivables 1,000 |
| Post-sale discount reducing GST | **GST credit note**, linked (R3 A) | Output GST reduced; customer reverses ITC | As R3 A |
| Post-sale discount without GST | **Commercial credit note** | None | Dr Discount Allowed / Cr Receivables or Customer Credits |

  The supplier side mirrors this: payment 980 on PB 1,000 → Dr Payables 1,000 / Cr Bank 980, Cr Discount Received 20. If the supplier issues a GST credit note for it → a debit note to the supplier with ITC_REVERSAL: Dr Payables 23.60 / Cr Discount Received 20, Cr Input GST 3.60.
- **Why:** blanket refusal rejects a legitimate, already accepted practice. Requirement 6.
- **Changes:** slice 3 drops Task 6 and Q1 (no test deleted). The UI labels the field "Settlement discount (GST not changed)". Phase 5.1 and 6.5 gain that optional field later.

### R7 Refunds
- **Original:** slices 1–2: refund account always picked, several partial refunds, cancel refund (built, F6).
- **Corrected: no change.** Extend the same rules to unlinked and commercial notes and to debit notes. Credit left = note credit − refunds (not cancelled) − uses (not undone). A refund is refused above credit left, and before the note date. A cancelled refund re-opens credit. Refunds never carry GST (GST already moved on the note).
- **Entries:** CN 1,180 fully in credit; refund 500 then 680 → Dr Customer Credits 500 / Cr Bank 500; Dr Customer Credits 680 / Cr Cash 680; credit left 0.
- **Changes:** reuse slice-1/2 code; tests for unlinked and supplier-credit-use interplay.

### R8 Customer and supplier credit use
- **Original:** calls 8–9: same party and business, never the note's own document, cross-fair through INTER_FAIR_CLEARING.
- **Corrected:** keep these, and add:
  - same **company** and **business** (= GSTIN, C4); never across businesses;
  - the target is finalized and uncancelled, an invoice (customer) or a PAYABLES bill or expense (supplier);
  - amount ≤ min(credit left, target still owed);
  - **use date ≥ note date and ≥ target date**;
  - a use is a settlement only and **never moves GST**.
- **Entries:**
  - Use 500 on INV-9 → Dr Customer Credits 500 / Cr Receivables 500.
  - Cross-fair (debit note on Fair A, bill on Fair B): Fair A: Dr Inter-fair clearing 500 / Cr Supplier Credits 500; Fair B: Dr Payables 500 / Cr Inter-fair clearing 500. The business total nets clearing to nil, and each fair's trial balance balances.
  - Undo → reversal dated on the undo day.
- **Changes:** new `purchase_return_applications` table (as planned). Date and boundary checks on both sides.

### R9 Numbering
- **Original:** call 7 + S26-5: one CN- series; a DN- counter separate from PR-; max + 1 per business per FY; optional free-text "GST note number" on every note.
- **Corrected:**
  - Statutory `CN-` series for GST notes and `CCN-` for commercial ones (C2).
  - Supplier side: the `DN-` internal series; old PR- numbers are kept, never renumbered.
  - **New UNIQUE index (business, FY label, number)** per table. The migration first **reports** any duplicates; it never "fixes" them silently.
  - A **≤ 16 character and character-set check** on every app number and imported number (L5). Today's longest is 13 (`CCN-1000/26-27`); the open idea of category codes (HOT) would break it, so that idea must respect the limit.
  - Number at first save, as today (S17-8). A cancelled note keeps its number and shows as cancelled.
  - On the customer side, the free-text "GST note number" is **dropped for GST notes** (the CN- number *is* the statutory number; two numbers for one document mislead) and kept only as "Original number" on imported notes. On the supplier side it becomes "Supplier's GST credit note no. + date" (C7).
  - The counter reads the note's own `business_id`.
- **Why:** L5, and no two numbers for one statutory document. This narrows S26-5, so it is flagged.

### R10 Journal entries, statements and reports
- **Original:** call 6: unlinked notes source the note itself, linked notes keep the invoice as source. Call 12: statement rows the same for both.
- **Corrected: keep both** (backward compatible). Additions:
  - Every note entry and audit event carries the note id. Cancel = reversal (no delete), refused while the note is used or refunded.
  - Linked notes keep "latest note on the document first".
  - The statement closing stays Receivables − Customer Credits (Payables − Supplier Credits).
  - **GST reports** (GST on sales and purchases) count **GST-kind notes only, in the note's month**.
  - Commercial notes appear in P&L and statements, never in GST.
  - Cash basis as plan Task 7.
- **Entry table (linked = open balance first, rest to credits):**

| Case | Entry |
|---|---|
| GST goods return, invoice unpaid 1,180 | Dr Sales 1,000, Dr Output CGST 90, Dr Output SGST 90 / Cr Receivables 1,180 |
| Same, invoice already paid | … / Cr Customer Credits 1,180 |
| Commercial unlinked 300 | Dr Discount Allowed 300 / Cr Customer Credits 300 |
| Debit note to supplier, goods 1,500 + ITC 270, bill paid | Dr Supplier Credits 1,770 / Cr Inventory 1,500, Cr Input CGST 135, Cr Input SGST 135 |
| Debit note NO_GST discount 200, bill open | Dr Payables 200 / Cr Discount Received 200 |
| Cancel any of the above | The exact reverse, dated the cancel date |

- **Cross-period:**
  - A note in a later month or FY than its invoice posts in the note's period (accrual P&L and GST month = note date).
  - The note date is checked against the FY lock and the back-dating confirm.
  - Cancelling a GST note that may already be in a filed return shows a warning: "amend your GST return".

### R11 Import and export
- **Original:** call 11: credit-note import (invoice optional, Customer, Fair, Line account, Line GST, GST note number, Refund account). No debit-note import or export.
- **Corrected:**
  - Columns: Note kind (GST / Commercial), Original invoice no. + date, Customer, Fair, Line kind (Goods / Adjustment), Item, Qty, Line account, GST rate (**must match the invoice**; blank on commercial), Original number (imported), Refund account + date + amount (S26-8), and optionally Apply-to invoice + amount + date.
  - **Debit notes to supplier get the same import and export**, plus ITC treatment and the supplier's GST credit note no. and date.
  - Every row goes through the **same** repository calls (save → finalize → refund / apply). One bad row → nothing imported (as today).
  - Imported numbers are checked for length and uniqueness (R9).
- **Changes:** `import-documents.ts` (both kinds), `exports.ts` (both kinds, unlinked included).

### R12 Terminology

| Term in UI | Meaning | Internal |
|---|---|---|
| **GST credit note** | Our s.34 note to a customer, against one invoice | `credit_notes`, gst_kind GST, CN- |
| **Credit note (no GST)** | Our commercial note to a customer | gst_kind COMMERCIAL, CCN- |
| **Sales returns** | Goods-returned lines on customer notes (a report) | item lines |
| **Debit note to supplier** | Our commercial document to a supplier ("never a GST document" shown once) | `purchase_returns`, DN- |
| **Purchase returns** | Goods-returned lines on debit notes (a report) | item lines |
| **Supplier's GST credit note** | The supplier's statutory document we record | `supplier_gst_note_number/date` |
| **Settlement discount (GST not changed)** | Discount taken at receipt or payment | FIX-3b |

"GST debit note" is not used anywhere in v1 (C8). Phase 6 worker W5's label "Supplier return / Also called a debit note" is
**replaced** by "Debit note to supplier" when this is approved.

### R13 Existing architecture and history
- **Kept:**
  - Tables and routes (approach A), `/purchase-returns`.
  - Linked-note posting, byte-identical.
  - The source_id rule; slices 1–2.
  - FIX-3b (no test deleted); DISCOUNT accounts.
  - Existing numbers (PR-, CN-).
  - The October figures and all "must never move" figures. **Red = stop.**
- **Back-fill (classification only; no entry re-posted):**
  - An existing credit note on an invoice whose tax type is not NONE → `GST`; NONE → `COMMERCIAL`.
  - An existing return whose entry credited Input GST → `ITC_REVERSAL`, else `NO_GST`.
  - Existing CN- numbers stay in the GST series. A historic number that would now count as COMMERCIAL keeps its CN- number (listed in the migration report, not renumbered).
- **Migration v43:** header columns as plan Task 1, + `gst_kind`, reference number and date, supplier GST note number and date, the UNIQUE indexes (after the duplicate report). **v44:** `purchase_return_applications`.

---

## 5. Edge cases (each becomes a test)

| Case | Rule |
|---|---|
| Partial return, then a second return on the same line | Quantity cap = sold − all finalized returns. GST at the line's rate. |
| Several partial refunds, one cancelled | Credit left telescopes to the paisa (built). Refusal above credit left. |
| Several notes on one invoice | Cumulative cap ≤ invoice taxable value. Cancel the latest note first (linked). |
| A note on a cancelled invoice / cancelling an invoice that has notes | Refused / refused (as today). |
| Cancelling a note that has been used or refunded | Refused: "undo the use / cancel the refund first". After that, reversal nets to nil. |
| Undoing a credit use | Reversal on the undo date; credit open again; cash basis takes it back in that month. |
| Note in the next FY against an invoice in a locked FY | Allowed (a new document); GST deadline check (L4). |
| Note after 30 Nov of the next FY | GST kind refused; commercial allowed (C6). |
| Invoice with tax type NONE / customer without GSTIN | Only commercial notes / GST note allowed (B2C), and reporting waits for a GSTR-1 export. |
| Cross-fair credit use | Two entries through INTER_FAIR_CLEARING; each fair balances. |
| Expense paid at once + debit note | Excess to Supplier Credits (mirror of slice 2). |
| Imported number over 16 characters or duplicated | Row refused, nothing imported. |

## 6. What changes in the slice 3 build plan (once approved)

| Plan item | Change |
|---|---|
| Q1 (delete FIX-3b tests), Task 6, call 10 | **Dropped** (C1). |
| Q2 (PR- → DN- in tests) | Still needed: only new notes get DN-, and test literals for *new* returns change. |
| Calls 2, 3, 5 | Replaced by R1, R3, R4 (kind on the note, inherited rates, allow-list). |
| Calls 1, 4, 7, 11 | Amended by R2, R5, R9, R11. |
| Calls 6, 8, 9, 12, 13 | Kept, with R8's date and boundary checks added. |
| New tasks | GST kind + reference validation + deadline; numbering index + length check; debit-note import / export. |
| Gates | Unchanged; October red = stop; CA sign-off before the GST code (C10). |

## 7. Effect on the Phase 6 work running now
- No Phase 6 worker touches notes, discounts or backend posting.
- W4 (pay supplier) has **no discount field**: under C1 an optional "Settlement discount" field comes back later (5.1 receive likewise).
- W5 (supplier returns) labels change per R12.
- **Commits of 6.5 and 6.6 are held until C1 and R12 are ruled.**
