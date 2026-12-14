import { useEffect, useRef } from "react";
import { fetchLineDefaults } from "./editor-api.js";
import { formatRupees } from "../../../lib/format.js";
import type { FormState, LineState } from "./form-state.js";

/**
 * Subscription lines: when a line's magazine or the period changes, ask the server for that magazine's Issues and Rate
 * over the period and fill them in. Both stay editable afterwards. Nothing is worked out here.
 * Lines that already carry Issues when the form opens (a saved draft) keep their saved values until the item or period changes.
 */
export function useSubscriptionPrefill(form: FormState, patchLine: (key: string, p: Partial<LineState>) => void): void {
  const done = useRef(new Map<string, string>());
  const seeded = useRef(false);
  const patchRef = useRef(patchLine);
  patchRef.current = patchLine;
  const formRef = useRef(form);
  formRef.current = form;

  useEffect(() => {
    if (!form.subscription) {
      // Switched off: forget what was fetched, so switching on again refills the lines.
      done.current.clear();
      return;
    }
    const from = form.subFrom;
    const to = form.subTo;
    if (!seeded.current) {
      seeded.current = true;
      for (const l of form.lines) if (l.itemId !== "" && l.issues !== "") done.current.set(l.key, `${l.itemId}|${from}|${to}`);
    }
    if (from === "" || to === "" || to < from) return;
    for (const l of form.lines) {
      if (l.itemId === "") continue;
      const sig = `${l.itemId}|${from}|${to}`;
      if (done.current.get(l.key) === sig) continue;
      done.current.set(l.key, sig);
      const key = l.key;
      const sentIssues = l.issues;
      const sentRate = l.rate;
      fetchLineDefaults(l.itemId, from, to)
        .then((d) => {
          // A newer item or period replaced this one while it was on its way: drop it.
          if (done.current.get(key) !== sig) return;
          const now = formRef.current;
          const cur = now.lines.find((x) => x.key === key);
          // Switched off, or the line is gone: nothing to fill.
          if (!now.subscription || cur === undefined) return;
          // Fill only what the person has not typed over since the request was sent.
          const patch: Partial<LineState> = { issuesRequired: d.issues === null };
          if (cur.issues === sentIssues) patch.issues = d.issues === null ? "" : String(d.issues);
          if (cur.rate === sentRate && d.ratePaise !== null) patch.rate = formatRupees(d.ratePaise);
          patchRef.current(key, patch);
        })
        // No defaults: the person can still type Issues and Rate. Not retried on every keystroke.
        .catch(() => undefined);
    }
  }, [form.subscription, form.subFrom, form.subTo, form.lines]);
}
