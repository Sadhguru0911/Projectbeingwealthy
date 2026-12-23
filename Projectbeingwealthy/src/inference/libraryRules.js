/**
 * V5.3b.5: the merchant library as rules (RULE_MATCH_MODEL.md sections 7 and 12; backlog 506).
 *
 * The library is the built-in list of known merchants and how each is filed. Until now it was only looked up while a statement was labelled:
 * it never became a rule, so nothing could say where a label came from, and an update could not tell what the person had changed.
 *
 *   Lazy creation    A library entry becomes a rule the first time a payment is filed by it, never all at once (about 400 patterns; a person meets a few dozen).
 *   Library version  The rule carries the entry's id (`libraryId`) and the library version it was made from (`libraryVersion`).
 *   Edited by you    A change to a library rule's match or classification by the person sets `editedByYou`. A library update refreshes the rules that
 *                    still read as the library made them and never touches one the person changed.
 *
 * A library rule reads like any rule on the Match model. Since 26 Nov (backlog 620, step 3) its text is the row's Match key and its mode is equals, like a rule made
 * from a card or a tag; the library spelling only decides THAT the entry applies (the row's key contains it). A row with no key at all keeps the old form: the spelling, contains.
 * It is below every rule the person typed or taught
 * (its priority is the pattern's length, with no boost: the "automatic" tier of ruleOrder.js) and carries `direction` when the library entry
 * applies one way only ("sign" in the library: a Zerodha credit is a redemption, not a purchase).
 * It is stored as an ordinary rule with source "learned": `libraryId`, `libraryVersion`, `editedByYou` and `direction` travel as the store's
 * carried fields, like `matchMode`.
 *
 * Pure.
 */
import { matchHits, lineOf, wordsOf, containsWords } from "../model/matchOf.js";

export const LIBRARY_VERSION = 6; // 4 was the CSV-generated library (backlog 339); 5 removes the shared RELIANCE RETAIL and the shadowed Google Play entry (16 Nov); 6 (24 Nov) carries necessity and How often and the Home loan EMI and Adyar fixes to library rules made earlier (backlog 553, 544)

const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

/** A stable id for a library entry: its merchant name, the way it applies (debit, credit or either) and its first pattern. The library holds the same
 *  merchant more than once (Zerodha credit = redemption, Zerodha debit = purchase; two entries named Rapido, the second a Low-confidence Dunzo row: backlog 512), so the name alone is not enough.
 *  A Low entry never makes a rule, so its "_low" id is never stored. */
export function libraryEntryId(entry) {
  return "lib_" + slug(entry.merchant || "entry") + "_" + (entry.sign || "any") + "_" + slug((entry.patterns || [])[0] || "none") + (entry.classificationConfidence === "Low" ? "_low" : "");
}

/** The duplicated ids in a list of entries (none expected). */
export function duplicateLibraryIds(entries) {
  const seen = new Set(), dup = new Set();
  entries.forEach((e) => { const id = libraryEntryId(e); if (seen.has(id)) dup.add(id); seen.add(id); });
  return [...dup];
}

/** The fields a library entry decides on a rule. Used by creation and by refresh, so a refreshed rule is the rule the entry would make today. */
export function fieldsOf(entry) {
  const spendGroup = entry.group && (entry.category === "Expense" || entry.category === "Income");
  return { category: entry.category, ...(entry.sub ? { subCategory: entry.sub } : {}), ...(spendGroup ? { group: entry.group } : {}), ...(entry.sign ? { direction: entry.sign } : {}), ...(entry.necessity ? { necessity: entry.necessity } : {}) };
}
export const FIELD_KEYS = ["category", "subCategory", "group", "direction", "necessity"];

/** Can this library entry make a rule at all? A guess the library marks Low, or an entry that only identifies the merchant, never files anything (findLibraryEntry). */
export const usable = (e) => !!e && e.category != null && e.classificationConfidence !== "Low";

/**
 * The rule for a library entry that has just filed `row`, or null. `row` is what the matcher reads (key, remark, description).
 * No rule when: the entry cannot file a payment; none of its patterns reads this row (contains, whole words: the library may have found the name
 * somewhere the rule would not read); or the spelling that read the row is a bare two-letter token (VI, PW), which is too easy to hit by accident to be taken on its own
 * (unless `opts.allowShort`: the person confirmed it on a card, see shortNames.js).
 * The rule's text is the row's Match key and its mode is equals (RULE_MATCH_MODEL.md 26.3, 26.6); the library entry's spelling is not copied into it.
 */
export function libraryRuleFor(entry, row, version = LIBRARY_VERSION, opts = {}) {
  if (!usable(entry)) return null;
  const line = lineOf(row);
  const pattern = (entry.patterns || []).find((p) => matchHits({ text: p, mode: "contains" }, line));
  if (!pattern || (wordsOf(pattern).join("").length <= 2 && !opts.allowShort)) return null; // opts.allowShort: the person said yes to the short-name card (V5.3d.1, backlog 513)
  const key = wordsOf(line.key).join(" ").toLowerCase(); // the row's Match key; empty when the row has none, then the rule keeps the spelling and contains
  const text = key || pattern.toLowerCase(), mode = key ? "equals" : "contains";
  return {
    id: "rule_" + libraryEntryId(entry) + "_" + slug(text), pattern: text, matchMode: mode, ...fieldsOf(entry), purpose: "Personal",
    source: "learned", priority: text.length, libraryId: libraryEntryId(entry), libraryVersion: version,
  };
}

export const isLibraryRule = (r) => !!(r && r.libraryId);

/** What counts as the person changing a library rule: its match or what it files. (Its priority and source follow from an edit and are not themselves one.) */
export const EDIT_KEYS = ["pattern", "scope", "matchMode", "matchRemark", "category", "subCategory", "group", "necessity", "frequencyClass", "frequency", "control", "purpose", "linkedAccountId", "direction"];
export const same = (a, b) => (a == null || a === "" ? null : a) === (b == null || b === "" ? null : b);

/** Marks every library rule the person changed between `prev` and `next` as edited by them. Rules that are not library rules, and a list with no such change, come back as they were. */
export function flagEditedLibraryRules(prev, next) {
  if (!Array.isArray(next) || !Array.isArray(prev)) return next;
  const before = new Map(prev.map((r) => [r.id, r]));
  let changed = false;
  const out = next.map((r) => {
    const o = before.get(r.id);
    if (!o || o === r || !isLibraryRule(o) || r.editedByYou || EDIT_KEYS.every((k) => same(o[k], r[k]))) return r;
    changed = true;
    return { ...r, editedByYou: true };
  });
  return changed ? out : next;
}

/** Does the library entry still read this rule's text? A rule on a row's key (equals) is still the library's while one of the entry's spellings is read inside that key;
 *  an older rule still names its spelling exactly. */
export function entryStillReads(rule, entry) {
  if (!entry) return false;
  const spellings = entry.patterns || [];
  return rule.matchMode === "equals" ? spellings.some((p) => containsWords(wordsOf(rule.pattern), wordsOf(p))) : spellings.some((p) => wordsOf(p).join(" ") === wordsOf(rule.pattern).join(" "));
}

/** Does the rule's direction (debit or credit only) allow this row? A rule with no direction, or a row with none, always does (as findLibraryEntry reads a sign). */
export const directionOk = (rule, row) => !rule || !rule.direction || !row || !row.direction || rule.direction === row.direction;
