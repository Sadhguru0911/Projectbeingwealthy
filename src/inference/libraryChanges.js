/**
 * Library corrections as cards (RULE_MATCH_MODEL.md 26.10, backlog 620 step 5 and 622; decided 26 Nov).
 *
 * A library rule is the person's once it is made. When the library is corrected, the rule is NOT rewritten: the person is shown what would change and
 * accepts or skips each one.
 *   Nothing the person could notice changes   the rule only takes the new library version, silently (`quietBump`).
 *   The entry files it differently            a card: what changes (old to new), how many payments follow the rule, "Yes, use the new filing" / "No, keep mine".
 *   Yes   the rule takes the entry's filing and the new version; payments that follow the rule and were not filed by hand follow it.
 *   No    the rule keeps its filing and takes the new version, so this correction is not offered again (the next library version may offer a new one).
 *   A rule the person edited (`editedByYou`), one whose entry is gone, cannot file any more or no longer reads its text, is never offered anything.
 * A library rule still ranks below the person's typed and taught rules (decided 26 Nov); that is the matcher's, nothing here.
 *
 * Pure.
 */
import { isLibraryRule, libraryEntryId, fieldsOf, FIELD_KEYS, usable, same, entryStillReads } from "./libraryRules.js";
import { isHandEdited } from "./healRows.js";

const LABEL = { category: "Category", subCategory: "Sub Category 1", necessity: "Necessary / Lifestyle", group: "Spending group", direction: "Applies to" };
const show = (v) => (v == null || v === "" ? "none" : v === "debit" ? "money out" : v === "credit" ? "money in" : String(v));
const eligible = (r, version) => isLibraryRule(r) && !r.editedByYou && (Number(r.libraryVersion) || 0) < version;

/** What the library says now for this rule, or null when the rule is not offered anything. { entry, diffs: [{ field, label, from, to }] } */
function changeFor(rule, byId, version) {
  if (!eligible(rule, version)) return null;
  const entry = byId.get(rule.libraryId);
  if (!usable(entry) || !entryStillReads(rule, entry)) return null;
  const fresh = fieldsOf(entry);
  const diffs = FIELD_KEYS.filter((k) => !same(rule[k], fresh[k])).map((k) => ({ field: k, label: LABEL[k], from: show(rule[k]), to: show(fresh[k]), value: fresh[k] == null ? null : fresh[k] }));
  return { entry, diffs, fresh };
}

const indexOf = (entries) => new Map(entries.map((e) => [libraryEntryId(e), e]));

/** The rules with the new library version on every library rule the library has not changed anything for. Returns the same array when there is nothing to do. */
export function quietBump(rules, entries, version) {
  const byId = indexOf(entries); let bumped = false;
  const out = (rules || []).map((r) => {
    const c = changeFor(r, byId, version);
    if (!c || c.diffs.length) return r;
    bumped = true; return { ...r, libraryVersion: version };
  });
  return bumped ? out : rules;
}

/** One card per library rule the library now files differently, most payments first.
 *  deps: { fmtDate(iso), fmtMoney(n) } */
export function libraryChangeCards(rules, entries, transactions, version, deps) {
  const byId = indexOf(entries), cards = [];
  (rules || []).forEach((rule) => {
    const c = changeFor(rule, byId, version);
    if (!c || !c.diffs.length) return;
    const rows = (transactions || []).filter((t) => t.matchedRuleId === rule.id && !isHandEdited(t)).sort((a, b) => (a.date < b.date ? 1 : -1));
    const name = c.entry.merchant;
    cards.push({
      key: "libchange:" + rule.id + "|" + version, libraryChange: true, ruleId: rule.id, name, version,
      ask: "The library now files " + name + " differently. Use its new filing?",
      why: c.diffs.map((d) => d.label + ": " + d.from + " → " + d.to).join(" · ") + ". This rule is yours, so nothing changes unless you say yes.",
      meta: rows.length ? rows.length + " payment" + (rows.length === 1 ? "" : "s") + " follow this rule · last " + deps.fmtDate(rows[0].date) : "No payment follows this rule yet",
      diffs: c.diffs, rowCount: rows.length, txnIds: rows.map((t) => t.id),
      samples: rows.slice(0, 3).map((t) => ({ id: t.id, date: deps.fmtDate(t.date), text: (t.merchant || t.description || "") + " · " + String(t.description || "").replace(/\s+/g, " ").slice(0, 70), amount: t.amount, signed: (t.direction === "credit" ? "+" : "-") + deps.fmtMoney(Math.abs(t.amount || 0)) })),
      more: Math.max(0, rows.length - 3),
      choices: ["Yes, use the new filing", "No, keep mine"],
    });
  });
  return cards.sort((a, b) => b.rowCount - a.rowCount);
}

/** The answer to a card: the rules after it. Yes: the rule takes the entry's filing and the version; No: the version only. Anything else: unchanged. */
export function answerLibraryChange(rules, entries, card, choice, version) {
  const yes = choice === "Yes, use the new filing", no = choice === "No, keep mine";
  if (!yes && !no) return rules;
  const entry = indexOf(entries).get((rules.find((r) => r.id === card.ruleId) || {}).libraryId);
  return rules.map((r) => {
    if (r.id !== card.ruleId) return r;
    if (no || !entry) return { ...r, libraryVersion: version };
    const next = { ...r }; FIELD_KEYS.forEach((k) => delete next[k]);
    return { ...next, ...fieldsOf(entry), libraryVersion: version };
  });
}
