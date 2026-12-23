/**
 * The printed-counterparty name as a card (backlog 624, step 5; RULE_MATCH_MODEL.md 27.7).
 *
 * A row the AI gave no (usable) name has as its Match key the app's own guess from the bank line (source "bank text"). When the bank printed a counterparty, that printed
 * text is a better, honest key (source "counterparty printed"). Changing a key can change which rule a payment follows, so it is never silent:
 *   - same text already (the printed counterparty equals today's key): only the label changes, no card (done in matchKeys.js `withMatchKeys`).
 *   - different text: one card per name, "The bank printed X for these payments. Name them that?" Yes: the rows are marked `printedKey` and their key is written again; the rule they
 *     follow takes the new text so they keep their filing. No: nothing changes and the name is not asked about again (`links.printedKeys["<old key>|<new key>"]`).
 * A card is offered only when a dry run proves every payment keeps its filing: either the one rule they follow is a learned rule made from the old key (not typed, not from the
 * library, not edited, no remark) that follows nothing else and takes the new text, or another rule already reads the printed text and files them exactly the same way (they
 * join it; their old rule then follows nothing). Otherwise the payments keep the old key and the Review reason still lists them.
 * A book with a rule that is not on the Match model is not offered anything (its old-style rules cannot be dry-run here).
 *
 * Pure. The formatters are passed in.
 */
import { keyOfRow, printedKeyOfRow, wordsOf, matchHits, lineOf } from "../model/matchOf.js";
import { usesMatchModel, pickMatchRule, ruleAsMatch } from "./liveMatch.js";
import { isLibraryRule } from "./libraryRules.js";
import { aiNameUsable } from "./aiMerchant.js";
import { isHandEdited } from "./healRows.js";
import { normalizeLinks } from "./merchantGroups.js";

export const PRINTED_YES = "Yes, name them as printed";
export const PRINTED_NO = "No, keep the current name";
const never = () => false;
const mapKeyOf = (oldKey, newKey) => String(oldKey).toLowerCase() + "|" + String(newKey).toLowerCase();
// the fields a rule files a payment by: two rules that agree on all of them file every payment the same way
const FILING = ["category", "subCategory", "group", "control", "purpose", "frequencyClass", "frequency", "linkedAccountId", "necessity", "direction"];
const sameFiling = (a, b) => FILING.every((k) => (a[k] == null || a[k] === "" ? null : a[k]) === (b[k] == null || b[k] === "" ? null : b[k]));
const asPrinted = (t) => ({ ...t, printedKey: true, matchKeyId: null });

/** The rule after its text follows the new key. Priority follows the text length only where it was the length formula (1000 + length). */
function movedRule(rule, newKey) {
  const oldLen = String(rule.pattern || "").length, was = Number(rule.priority);
  return { ...rule, pattern: newKey, ...(Number.isFinite(was) && was === 1000 + oldLen ? { priority: 1000 + newKey.length } : {}) };
}

/** One card per name the bank printed that would change a payment's key, most payments first.
 *  deps: { fmtDate(iso), fmtMoney(n) } */
export function buildPrintedNameCards(transactions, rules, links0, deps) {
  const links = normalizeLinks(links0), list = rules || [];
  if (list.some((r) => !usesMatchModel(r))) return [];
  const groups = new Map();
  for (const t of transactions || []) {
    if (t.printedKey || aiNameUsable(t)) continue;
    const pk = printedKeyOfRow(t), cur = keyOfRow(t);
    if (!pk || !cur || pk === cur) continue;
    const mk = mapKeyOf(cur, pk);
    if (links.printedKeys[mk]) continue; // asked before: yes or no
    if (!groups.has(mk)) groups.set(mk, { mk, oldKey: cur, newKey: pk, rows: [], printed: "" });
    const g = groups.get(mk); g.rows.push(t); if (!g.printed) g.printed = String((t.parts || {}).counterpartyName || "").replace(/\s+/g, " ").trim();
  }
  const cards = [];
  for (const g of groups.values()) {
    const ids = new Set(g.rows.map((t) => t.id));
    const followed = [...new Set(g.rows.map((t) => { const r = pickMatchRule(list, t, never); return r ? r.id : ""; }))];
    if (followed.length > 1) continue; // payments of one name follow different rules: not simple enough to move one rule
    const rule = followed[0] ? list.find((r) => r.id === followed[0]) : null;
    if (followed[0] && !rule) continue;
    const clash = list.find((r) => (!rule || r.id !== rule.id) && !r.matchRemark && r.scope !== "remark" && wordsOf(r.pattern).join(" ") === g.newKey); // a rule that already reads the printed text
    let nextRules = list, join = null;
    if (clash) {
      // Another rule already reads this printed name. The payments would follow it; allowed only when it files them exactly as their own rule does, so nothing visible changes.
      if (!rule) continue;
      const picks = [...new Set(g.rows.map((t) => { const r = pickMatchRule(list, asPrinted(t), never); return r ? r.id : ""; }))];
      const other = picks.length === 1 && picks[0] ? list.find((r) => r.id === picks[0]) : null;
      if (!other || !sameFiling(rule, other)) continue;
      join = other;
    } else if (rule) {
      if (rule.source !== "learned" || isLibraryRule(rule) || rule.editedByYou || rule.matchRemark || rule.scope === "remark") continue;
      if (wordsOf(rule.pattern).join(" ") !== g.oldKey) continue; // the rule is not simply this key
      if ((transactions || []).some((t) => !ids.has(t.id) && matchHits(ruleAsMatch(rule), lineOf(t)))) continue; // it also follows other payments: leave it
      nextRules = list.map((r) => (r.id === rule.id ? movedRule(r, g.newKey) : r));
    }
    // dry run: every payment of the name picks the rule it should (the moved rule, the one it joins, or none as now), and no other payment is moved
    const want = join ? join.id : rule ? rule.id : "";
    if (g.rows.some((t) => { const r = pickMatchRule(nextRules, asPrinted(t), never); return (r ? r.id : "") !== want; })) continue;
    if ((transactions || []).some((t) => !ids.has(t.id) && !t.printedKey && (pickMatchRule(nextRules, t, never) || {}).id !== (pickMatchRule(list, t, never) || {}).id)) continue;
    const rows = [...g.rows].sort((a, b) => (a.date < b.date ? 1 : -1));
    const shown = g.printed || g.newKey;
    cards.push({
      key: "printed:" + g.mk, printedName: true, mapKey: g.mk, name: shown, oldKey: g.oldKey, newKey: g.newKey, ruleId: rule && !join ? rule.id : null, ruleText: rule ? String(rule.pattern) : "", joinsRuleId: join ? join.id : null,
      ask: "The bank printed “" + shown + "” for these payments. Name them that?",
      why: "Today they are named “" + g.oldKey + "”, the app’s own guess from the bank line. " + (join ? "If you say yes, they follow your rule “" + String(join.pattern) + "”, which already reads that name and files them the same way. Your rule “" + String(rule.pattern) + "” then follows nothing; you can remove it on the Rules tab." : rule ? "If you say yes, your rule “" + String(rule.pattern) + "” takes the printed name, so these payments keep their filing." : "No rule follows these payments, so nothing else changes.") + " If you say no, nothing changes and we won’t ask again.",
      meta: rows.length + " payment" + (rows.length === 1 ? "" : "s") + " · last " + deps.fmtDate(rows[0].date),
      samples: rows.slice(0, 3).map((t) => ({ id: t.id, date: deps.fmtDate(t.date), text: (t.merchant || t.description || "") + " · " + String(t.description || "").replace(/\s+/g, " ").slice(0, 70), amount: t.amount, signed: (t.direction === "credit" ? "+" : "-") + deps.fmtMoney(Math.abs(t.amount || 0)) })),
      more: Math.max(0, rows.length - 3), txnIds: rows.map((t) => t.id), rowCount: rows.length,
      choices: [PRINTED_YES, PRINTED_NO],
    });
  }
  return cards.sort((a, b) => b.rowCount - a.rowCount || String(a.name).localeCompare(String(b.name)));
}

/** The answer to a card: { transactions, rules, links }. Yes: the rows are marked `printedKey` and lose their saved key (so it is written again from the printed text), the rule follows.
 *  No: only the answer is remembered. Anything else: unchanged. */
export function answerPrintedName(transactions, rules, links0, card, choice) {
  const links = normalizeLinks(links0), yes = choice === PRINTED_YES, no = choice === PRINTED_NO;
  if (!yes && !no) return { transactions, rules, links };
  const next = { ...links, printedKeys: { ...links.printedKeys, [card.mapKey]: yes ? "yes" : "no" } };
  if (no) return { transactions, rules, links: next };
  const ids = new Set(card.txnIds);
  return {
    transactions: transactions.map((t) => (ids.has(t.id) ? asPrinted(t) : t)),
    rules: card.ruleId ? rules.map((r) => (r.id === card.ruleId ? movedRule(r, card.newKey) : r)) : rules,
    links: next,
  };
}
