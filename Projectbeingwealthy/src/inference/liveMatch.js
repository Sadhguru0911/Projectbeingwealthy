/**
 * V5.3b.3 slice 2: the live matcher for a book whose rules carry the Match model fields (RULE_MATCH_MODEL.md).
 *
 * A rule is "on the Match model" when it has `matchMode` ("contains" | "equals"). Its Match is read from the rule:
 *   - a counterparty rule: text = pattern, remark = matchRemark (if any), mode = matchMode;
 *   - a remark rule (scope "remark"): remark = pattern, no counterparty text, mode = matchMode.
 * A book with no such rule never comes here: `matchRule` in App.jsx keeps today's code for it, so those books behave as before.
 * A book with at least one such rule (a migrated book) is matched here, every rule by its own kind of test:
 *   - a rule on the Match model is read by `matchHits` (src/model/matchOf.js: whole words, equals/contains, remark);
 *   - an older rule still in the book is read by today's tests (passed in as `legacyHit`), so nothing is lost part-way.
 * Which rule wins when several hit: a rule with a remark first; then typed, taught, automatic (the tier); then equals before contains;
 * then the longer text; then the rule's number (priority); then, on a new import, the newest; then the id.
 *
 * Pure.
 */
import { matchHits, wordsOf, lineOf } from "../model/matchOf.js";
import { ruleTier } from "./ruleOrder.js";
import { isLibraryRule, directionOk } from "./libraryRules.js";

export const usesMatchModel = (rule) => !!(rule && (rule.matchMode === "contains" || rule.matchMode === "equals"));
const bookCache = new WeakMap();
/** Does any rule in the list use the Match model? Remembered per list, so a screen asking row after row does not walk it each time. */
export function bookUsesMatchModel(rules) {
  if (!Array.isArray(rules)) return false;
  let v = bookCache.get(rules);
  if (v === undefined) { v = rules.some(usesMatchModel); bookCache.set(rules, v); }
  return v;
}

/** The Match a rule on the Match model stands for. */
export function ruleAsMatch(rule) {
  const remarkOnly = rule.scope === "remark";
  return { id: rule.id, text: remarkOnly ? "" : rule.pattern, remark: remarkOnly ? rule.pattern : (rule.matchRemark || ""), mode: rule.matchMode };
}
const hasRemark = (r) => (r.scope === "remark") || !!(r.matchRemark && wordsOf(r.matchRemark).length);
const sizeOf = (r) => { const m = usesMatchModel(r) ? ruleAsMatch(r) : { text: r.scope === "remark" ? "" : r.pattern, remark: r.scope === "remark" ? r.pattern : "" }; return wordsOf(m.text).join(" ").length + wordsOf(m.remark).join(" ").length; };
const stamp = (r) => String(r.updatedAt || r.createdAt || "");

/** Sort comparator over the rules that hit: negative when `a` wins. */
export function compareHits(a, b, newestWins = false) {
  return (hasRemark(a) ? 0 : 1) - (hasRemark(b) ? 0 : 1)
    || ruleTier(b) - ruleTier(a)
    || (a.matchMode === "equals" ? 0 : 1) - (b.matchMode === "equals" ? 0 : 1)
    || sizeOf(b) - sizeOf(a)
    || (Number(b.priority) || 0) - (Number(a.priority) || 0)
    || (newestWins ? stamp(b).localeCompare(stamp(a)) : 0)
    || String(a.id).localeCompare(String(b.id));
}

/** The winning rule for a line, or null. `row` is the transaction (or what an import knows of one); `legacyHit(rule)` tests a rule that is not on the Match model. */
export function pickMatchRule(rules, row, legacyHit, newestWins = false) {
  const line = lineOf(row);
  const hits = rules.filter((r) => (usesMatchModel(r) ? matchHits(ruleAsMatch(r), line) && (!isLibraryRule(r) || directionOk(r, row)) : legacyHit(r))); // a library rule that applies one way only (a credit at a broker is a redemption) reads rows going that way only (V5.3b.5)
  return hits.sort((a, b) => compareHits(a, b, newestWins))[0] || null;
}

/** V5.3b.3: the Match model fields for a rule made now (RULE_MATCH_MODEL.md section 12). A rule already on the model keeps its own. In a book on the model, a rule taught
 *  from a tagging reads the key exactly (equals) and a rule typed on the Rules tab reads whole words (contains); the mode used is the first that still reaches the rows the
 *  rule was made from, and if none does the rule is left on today's test. A book not on the model gets nothing: its rules are made as before.
 *  `chosenMode` (the Rules-tab form, backlog 619, step 3 of 620): the mode the person picked; it is used as picked. */
export function matchFieldsFor(book, existing, pattern, rows, typed = false, chosenMode = null) {
  if (existing && existing.matchMode) return { matchMode: existing.matchMode, ...(existing.matchRemark ? { matchRemark: existing.matchRemark } : {}) };
  if (!bookUsesMatchModel(book)) return {};
  if (chosenMode === "equals" || chosenMode === "contains") return { matchMode: chosenMode }; // the person chose it on the new-rule form (backlog 619)
  for (const mode of typed ? ["contains"] : ["equals", "contains"]) { if ((rows || []).every((t) => matchHits({ text: pattern, mode }, lineOf(t)))) return { matchMode: mode }; }
  return {};
}
/** The same for a rule made from a remark card: it reads the remark's words, the same words in any order (equals), as a remark rule always has. */
export const remarkFieldsFor = (book, existing) => (existing && existing.matchMode ? { matchMode: existing.matchMode } : bookUsesMatchModel(book) ? { matchMode: "equals" } : {});
