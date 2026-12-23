/**
 * V5.3b.4: the rule editor's match fields and what saving would do (RULE_MATCH_MODEL.md section 14.2).
 *
 * The editor shows a rule's match as three labelled fields: counterparty text, remark text, contains or equals.
 * The rule keeps its stored shape (V5.3b.3): a counterparty rule has `pattern` (+ `matchRemark`), a remark-only rule has `scope: "remark"`
 * with the remark words in `pattern` and `remarkKey`; both carry `matchMode`. So the two old forms are one form in the editor, and a rule
 * moves between them just by which of the two texts is filled in (backlog 497).
 *
 * Pure. The matcher is passed in, so this file knows nothing of App.jsx.
 */
import { remarkKeyOf } from "./remark.js";
import { healTransactions, isHandEdited } from "./healRows.js";

const norm = (s) => String(s == null ? "" : s).trim().toLowerCase();

/** The match as the editor shows it. A rule with no `matchMode` yet reads the old way: a remark rule was the same words, any order (equals); every other rule was a substring (contains). */
export function editorMatchOf(rule) {
  const remarkOnly = rule.scope === "remark";
  return {
    text: remarkOnly ? "" : String(rule.pattern || ""),
    remark: remarkOnly ? String(rule.pattern || "") : String(rule.matchRemark || ""),
    mode: rule.matchMode === "equals" || rule.matchMode === "contains" ? rule.matchMode : remarkOnly ? "equals" : "contains",
  };
}

/** Did the person change the match (either text, or the mode)? Case and spacing at the ends do not count. */
export function matchChanged(rule, edited) {
  const was = editorMatchOf(rule);
  return norm(was.text) !== norm(edited.text) || norm(was.remark) !== norm(edited.remark) || was.mode !== edited.mode;
}

/** A match needs at least one of the two texts. */
export const matchIsValid = (edited) => norm(edited.text).length > 0 || norm(edited.remark).length > 0;

/** The rule with the editor's match fields written in. Only the match fields move; the rule's id and classification are the caller's. */
export function withMatchFields(rule, edited) {
  const text = norm(edited.text), remark = norm(edited.remark);
  const next = { ...rule };
  delete next.scope; delete next.remarkKey; delete next.matchRemark;
  if (!text && remark) { next.pattern = remark; next.scope = "remark"; next.remarkKey = remarkKeyOf(remark); }
  else { next.pattern = text; if (remark) next.matchRemark = remark; }
  next.matchMode = edited.mode === "equals" ? "equals" : "contains";
  return next;
}

/**
 * What saving `newRule` in place of `oldRule` would do to the rows. Only rows the rule touches (before or after) are looked at.
 *   keep       rows that follow this rule now and after
 *   gained     rows that would start following it
 *   moved      rows that follow it now and would follow another rule
 *   unmatched  rows that follow it now and would follow no rule (they keep their label; nothing re-labels them)
 *   changes    rows the app would actually update when the rule is saved (a label field or the rule they name differs)
 * A row the person edited by hand is never touched, so it is not counted.
 * `matchRule(description, rules, newestWins, row)` is the app's matcher.
 */
export function ruleEditImpact(transactions, rules, oldRule, newRule, matchRule) {
  const after = rules.map((r) => (r.id === oldRule.id ? newRule : r));
  const hitBy = (rule, t) => !!matchRule(t.description, [rule], false, t);
  const rows = transactions.filter((t) => t.description && !isHandEdited(t) && (hitBy(oldRule, t) || hitBy(newRule, t)));
  let keep = 0, gained = 0, moved = 0, unmatched = 0;
  rows.forEach((t) => {
    const b = matchRule(t.description, rules, false, t), a = matchRule(t.description, after, false, t);
    const was = !!b && b.id === oldRule.id, is = !!a && a.id === newRule.id;
    if (was && is) keep++;
    else if (!was && is) gained++;
    else if (was && a) moved++;
    else if (was) unmatched++;
  });
  const changes = healTransactions(rows, after, matchRule).changed;
  return { rows: rows.length, keep, gained, moved, unmatched, changes };
}
