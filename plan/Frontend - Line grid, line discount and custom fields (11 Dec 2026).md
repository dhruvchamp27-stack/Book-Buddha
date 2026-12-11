# Plan — Indian-style line grid, line discount and custom fields (11 Dec 2026, S49)

**Status: DRAFT, waiting for Dhruv's yes. No code before that (spec → plan → build).**
His answers so far are in `context/decisions.md` S49-3. Spec: PRD §4 (invoice fields), §5.11 (custom fields).

## What he asked for (his words, S49)
- "Replace this columns entirely with #, Particulars, qty, rate, total (which qty*rate), discount field as per the
  will of user, GST also if user needs it, then the net total … just like an Indian accounting software."
- "Allow the user to enter a custom field here too! We decided upon this! Keep the columns resizeable."
- Answers: custom fields **both** on the invoice (gear icon) and as line columns · first slice **invoices + bills** ·
  **all five** field types · resize = **drag + remember** · discount **% or ₹ per line** · Discount / GST / custom
  columns **switched on per invoice** via a "Columns" button.

## The target grid
```
 # | Particulars              | Qty | Rate (₹) | Total (₹) | [Discount] | [GST %] | [ISBN …] | Net total (₹) | ×
 1 | Novel A ▾ (or free text) |  10 |   250.00 |  2,500.00 |   10 %     |   18    | 978…     |      2,655.00 |
```
- **Particulars** = one box: type to search items, or just type free text. Picking an item still stores `itemId`
  (stock keeps moving); free text stores a description with no item.
- **Total, Discount ₹, GST ₹, Net total** all come from the server's preview. Nothing is calculated in the browser
  (HOT rule: money is integer paise, never computed in the browser), not even qty × rate.
- Columns drag-resizable; widths remembered on this PC (per grid: invoice, bill); double-click an edge to reset.
- Below 1,024 px the grid scrolls sideways instead of squashing (done S49 for today's grid).

## Three slices, in this order (each: build → test → his check → commit)

### Slice G1 — the new grid (mostly screens; one small server addition)
- New shared `LineGrid` replacing `LineItemsGrid` in: invoice + quotation editor, bill editor, recurring.
- Particulars combobox (search items; free text allowed), Columns menu, resize handles + remembered widths.
- Server: the preview returns per line `grossPaise` (qty × rate) next to today's line amount. No posting change.
- **Done when:** the four editors show the new columns; picking an item still moves stock (existing tests);
  widths survive a reload; web + backend gates green; seen at 1280 and 1024.

### Slice G2 — line discount (server + accounting; needs his figures first)
- Each line: `discountKind` (PERCENT | AMOUNT) + value. % is stored in basis points; ₹ in paise.
- **Rounding:** the % discount is rounded to the paisa per line, half up.
- **Indian GST rule:** a discount shown on the invoice reduces the taxable value, so GST is on the discounted line.
- **Worked example to confirm (his figures, P-G2-1):** 10 × ₹250 = 2,500.00; 10 % off = 250.00; taxable 2,250.00;
  GST 18 % = 405.00 (CGST 202.50 + SGST 202.50); **net 2,655.00**. Journal (recommended, sales booked NET):
  Dr Receivables 2,655.00 / Cr Sales 2,250.00 / Cr Output CGST 202.50 / Cr Output SGST 202.50 (+ the usual stock
  lines: Dr COGS / Cr Inventory at cost, unaffected by the discount).
- **Bills:** a line discount lowers the cost of the stock bought (Dr Inventory at the discounted cost). This interacts
  with the S17-10 bill-discount rule. Needs one worked bill example too (P-G2-2).
- **Everything that reads invoice lines must learn the discount (the ripple):**
  - a migration (new line columns) and the five schemas that share `invoiceLine` in `server.ts`;
  - posting, cancel-with-reversal, credit notes (a returned line gives back its discounted value) and the
    credit-note line link (I-2);
  - purchase returns and bill cost; recurring templates; quotation → invoice copy;
  - reports: `salesByItem` (shows net), customer/item profitability, cash-basis figures, project P&L;
  - import/export columns (CSV/xlsx) and the invoice/bill PDF.
- **Done when:** his worked figures match the app to the paisa; the October e2e and every gate stay green.

### Slice G3 — custom fields (all new: server, Settings, editors)
- Tables: `custom_field_definitions` (record type invoice|bill, placement INVOICE|LINE, name, type
  text|multiline|dropdown|switch|date, dropdown choices, show-on-print, active, order) and `custom_field_values`
  (record, optional line, field, value as text). Migration v51.
- API: list/add/edit/make-inactive definitions; values travel inside the invoice/bill body.
  Audit events for definitions and values.
- **Settings → "Custom fields"** section (the 11th): manage them centrally.
- **Gear icon** on the invoice/bill editor: add a field without leaving the page (same form as Settings).
- Line fields appear in the Columns menu; invoice fields sit in the header beside Terms / Due date.
- Shown on the PDF only when "show on print" is on.
- **Deferred:** a field as a duplicate-check key (e.g. ISBN), and fields on items, customers and reports (later slice).
- **Done when:** a field made in Settings and one made via the gear both save, reload, print (if switched on) and
  show in the audit log; gates green; seen at 1280 and 1024.

## Questions for Dhruv before building
1. **P-G2-1 / P-G2-2:** do the worked invoice figures above match yours? Please hand-work one bill with a line discount.
2. **Booking:** sales booked **net** of the line discount (recommended, Indian practice), or gross sales with the
   discount on the Discount Allowed account?
3. **Header Discount box:** keep the whole-invoice "Discount (₹)" box as well as line discounts (recommended:
   keep, as some invoices take a lump-sum discount), or remove it?
4. **Custom field values on a posted invoice:** editable later (they are not money; every change goes in the audit
   log; recommended) or locked like the figures?
5. **One writer:** G1's small server part, G2 and G3 all touch `repository.ts` / `server.ts`. Is the parallel backend
   session still writing there? If so, which session builds these?

## Workers (once approved)
- G1: one Sonnet worker for `LineGrid` + the four editors (screens only); I do the one-line server preview change.
- G2: one Sonnet worker for the server + migration (the only writer in `repository.ts` / `server.ts`), then one for
  screens/PDF/import-export. I check the figures myself.
- G3: one Sonnet worker for server + migration, one for Settings + gear + editors, in that order.
- Every brief restates: CBM first, no new context files, never touch secrets, run only its own folder's tests.
