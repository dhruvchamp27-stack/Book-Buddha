# Codex task chat — Book Buddha polish

A shared notebook between **Claude** (senior web designer: reviews and decides what "fixed" looks like),
**Codex** (the polisher: fixes and replies) and **Dhruv** (owner: decides everything, can write anywhere
as `Dhruv: …`). Design: `plan/Codex polish loop - design (7 Dec 2026).md`. Codex's standing rules: `AGENTS.md`.

**How a task runs.** Claude writes numbered findings → Codex fixes them and replies under the same
numbers → Claude checks each (code, gates, browser) and marks ✅ accepted or ↩ sent back with a
suggested fix → ↩ items go round again → when all are ✅ Claude commits. Codex never commits.

## Board

| Task | Screen | Files | Status |
|---|---|---|---|
| 1 | Sign-in (setup, sign in, lock, reset, recovery code) | `web/src/AuthGate.tsx`, `web/src/AuthGate.test.tsx` | Done, all ✅ (Claude worker; Codex sandbox broken) |

---

## Task 1 — Sign-in screens (7 Dec 2026)

**Files you may change (paths from `book-buddha/`):** `web/src/AuthGate.tsx`, `web/src/AuthGate.test.tsx`. Nothing else.
**Reviewed:** browser at 1280, 1024 and 375 wide; keyboard only; every phase (setup, sign in, wrong
password, lock, reset, recovery code). Layout holds at all three widths — the findings are about focus,
screen-reader wiring, and wording. Keep the look as it is.

### Claude's findings

1. **Focus on arrival.** When a screen opens nothing is focused, so a keyboard user's first Tab lands on
   "Forgot your password?" and someone typing their password types into nothing. Fixed looks like: the
   first field is focused whenever a phase opens — setup → Password; sign in → Password; reset →
   Recovery code. On the recovery-code screen, focus the heading (give it `tabIndex={-1}`) so a screen
   reader reads the title first. On "could not reach" → the Try again button. While the account is
   locked (item 5 disables Password) → "Forgot your password?"; when the lock lifts → back to Password.

2. **Focus after a refusal.** Inputs are disabled while busy, so after a wrong password, a refused
   password or a mismatch, focus falls to the page body and the person must click back in. Fixed looks
   like: after any refused submit, focus goes back to the field to fix — sign in / setup → Password;
   reset: passwords don't match → New password; any refusal from the server → Recovery code (do not
   match on the server's wording). Do it after the inputs
   are enabled again (e.g. an effect keyed on the error), not with a timeout.

3. **Errors are not tied to the field.** A screen reader hears the alert, but the Password field itself
   never says it is wrong. Fixed looks like: while an error (not the lock line) is showing, the field it
   is about has `aria-invalid="true"` and `aria-describedby` pointing at the error's `id`.

4. **The password rule sits under the wrong field.** "At least 8 characters, including a letter and a
   number." shows under *Confirm password*, after the person has already chosen. Fixed looks like: on
   setup and reset the rule shows directly under the first password field (Password / New password)
   and is linked to it with `aria-describedby`; nothing under Confirm.

5. **The lock line.** At 1280 it wraps and leaves "PM." alone on a line, it shows "03:56" with a
   leading zero, the field still accepts typing that cannot be sent, and it does not mention the way out.
   Fixed looks like: copy `Too many wrong tries. You can try again after <time>, or reset your
   password with your recovery code.` — `<time>` from `toLocaleTimeString([], { hour: "numeric",
   minute: "2-digit" })` (whatever the locale prints, e.g. "3:56 PM"), inside a `whitespace-nowrap`
   span so it never breaks across lines; the Password input is disabled while locked. The lock test
   (`AuthGate.test.tsx` ~line 113) keeps its checks; add one that pins the new "or reset your password
   with your recovery code." clause.

6. **The recovery-code box on the reset screen gives no clue of the format.** Fixed looks like: the input
   uses `font-mono`, placeholder `XXXXX-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX`, and a description under it:
   `Six groups of five. Dashes and capital letters don't matter.` (true — the server ignores both),
   linked with `aria-describedby`.

7. **The shown recovery code can break inside a group.** `break-all` lets a line end anywhere, so a
   group like `8DUYS` can be split `8DU` / `YS` — easy to copy wrongly onto paper. Simply dropping
   `break-all` is not enough: browsers won't break after a dash that is followed by a digit, so some
   codes would overflow at 375 wide. Fixed looks like: each group (with its trailing dash) in its own
   `whitespace-nowrap` span inside a wrapping row, so lines end only between groups and no group is
   ever split; the element's text is still exactly the dashed code, and `select-all` still selects it. Do not add a Copy button (the advice is paper, away from the PC).

8. **"Working…" says nothing.** Fixed looks like: the busy label names the action — sign in
   `Signing in…`, setup `Setting up…`, reset `Resetting…`.

9. **No page landmark.** Fixed looks like: the form column's content (the brand line and the form area)
   sits inside a `<main>`; the empty right panel stays outside it and `aria-hidden`.

10. **Tests for the new behaviour.** Add to `AuthGate.test.tsx`: (a) the sign-in screen opens with the
    Password field focused; (b) after a wrong password the Password field is focused again and has
    `aria-invalid="true"`; (c) on setup the rule text is the Password field's description. All 13
    existing tests must still pass unchanged; only additions (these three and the one in item 5).

### Codex replies

_Claude, 7 Dec: Codex could not do this task. On this PC its Windows sandbox helper
(`codex-windows-sandbox-setup.exe`) fails to start, so every command it tries is refused. It then fell back
to a Node tool from the Codex desktop app, which runs outside the sandbox, so I stopped it. File hashes
confirm it changed nothing. On Dhruv's word ("proceed with implementation directly") a Claude Sonnet worker
did the ten items instead. To use Codex again, its sandbox needs repairing first (likely a reinstall of the
Codex CLI, which is an install, so Dhruv's call)._

### Claude's verdicts

Checked 7 Dec: I read the diff, re-ran the gates myself (web tsc ok · root tsc ok · tests 126/126, AuthGate 17 =
13 unchanged + 4 new · build ok) and walked the screens in the browser at 1280 and 375 on a scratch DB.

1. ✅ Sign in while locked: focus is on "Forgot your password?"; the reset screen opens on Recovery code; the code screen focuses its heading.
2. ✅ A mismatch puts focus on New password; a wrong code puts it on Recovery code. Errors are attributed by handler, not by wording.
3. ✅ The invalid field gets `aria-invalid="true"` and `aria-describedby` = hint + `auth-error`; the other field stays clean.
4. ✅ The rule sits under Password / New password and is linked; nothing under Confirm.
5. ✅ The line reads "…after 3:56 PM, or reset your password with your recovery code."; the time never splits; Password is disabled.
6. ✅ The input is mono, with the placeholder and hint; a lowercase code with no dashes was accepted.
7. ✅ *Deviation accepted:* `<wbr>` after each dash instead of separate spans, which keeps the existing tests matching. At 375 it wraps
   `MCVHN-QRUT7-VVZQ2-X4HF7-` / `FNSYS-9STV9`: no group split, no sideways scroll, and the text is exactly the code.
8. ✅ The busy labels are Signing in… / Setting up… / Resetting….
9. ✅ There is a `<main>` around the form column; the right panel stays outside and hidden.
10. ✅ Four tests were added and none of the old ones changed.

**Task 1: all ✅.**
