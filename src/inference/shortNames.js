/**
 * V5.3d.1: the two-letter name card (backlog 513, decided 16 Nov "Ask first").
 *
 * The merchant library files a payment by a bare two-letter name (VI for Vodafone Idea, PW for Physics Wallah) the way it files any other, but it makes NO rule
 * from it: two letters are too easy to hit by accident. This asks the person once, per name: "Is VI Vi (Vodafone Idea)?"
 *
 *   Yes   the library rule for that exact name is made (a normal library rule, `allowShort`), so the payee shows on the Rules tab and follows the library
 *   No    nothing is made and the row keeps the label the library gave it, as before
 *   Either answer is remembered per name (`links.shortNames["<library id>|<pattern>"]`), so the name is never asked about again.
 *
 * A name that already has its rule (the person typed one, or it was made before) is not asked about. Cards are optional: not counted as something that needs the person.
 *
 * Pure. The library lookup and the formatters are passed in.
 */
import { libraryEntryId, libraryRuleFor, isLibraryRule } from "./libraryRules.js";
import { matchHits, lineOf, wordsOf, keyOfRow } from "../model/matchOf.js";
import { normalizeLinks } from "./merchantGroups.js";

const nameOf = (t) => t.merchant || t.description;
const isShort = (p) => wordsOf(p).join("").length <= 2;

/** The key an answer is remembered under. */
export const shortKey = (entry, pattern) => libraryEntryId(entry) + "|" + String(pattern).toLowerCase();

/**
 * One card per library entry whose two-letter name reads some payments in the book and has no rule yet, most payments first.
 * deps: { findLibrary(name, direction) -> entry | null, fmtDate(iso), fmtMoney(n) }
 */
export function buildShortNameCards(transactions, rules, links0, deps) {
  const links = normalizeLinks(links0);
  const byKey = new Map();
  for (const t of transactions) {
    if (t.handEdited || !t.category) continue;
    const name = nameOf(t); if (!name) continue;
    const entry = deps.findLibrary(keyOfRow(t) || name, t.direction); // the library is looked up by the row's Match key (backlog 620, step 4)
    if (!entry || entry.category == null || entry.classificationConfidence === "Low") continue;
    if (t.category !== entry.category || (t.subCategory || null) !== (entry.sub || null)) continue; // the row is filed by the library, as the labeller does it
    const line = lineOf(t);
    const pattern = (entry.patterns || []).find((p) => matchHits({ text: p, mode: "contains" }, line));
    if (!pattern || !isShort(pattern)) continue;
    const key = shortKey(entry, pattern);
    if (links.shortNames[key]) continue; // asked before: yes or no
    const rule = libraryRuleFor(entry, t, undefined, { allowShort: true });
    if (!rule || (rules || []).some((r) => r.id === rule.id || (isLibraryRule(r) && r.libraryId === rule.libraryId && wordsOf(r.pattern).join(" ") === wordsOf(rule.pattern).join(" ")))) continue;
    if (!byKey.has(key)) byKey.set(key, { key, entry, pattern, rule, rows: [], total: 0, last: "" });
    const g = byKey.get(key); g.rows.push(t); g.total += Math.abs(t.amount || 0); if (t.date > g.last) g.last = t.date;
  }
  return [...byKey.values()].sort((a, b) => b.rows.length - a.rows.length || b.total - a.total).map((g) => {
    const rows = [...g.rows].sort((a, b) => (a.date < b.date ? 1 : -1));
    const shown = g.pattern.toUpperCase();
    return {
      key: "short:" + g.key, short: true, shortKey: g.key, name: shown, rule: g.rule, ruleId: g.rule.id,
      ask: "Is “" + shown + "” " + g.entry.merchant + "?",
      why: "The merchant library files these payments as " + g.entry.merchant + " because the name is “" + shown + "”. A two-letter name is easy to hit by accident, so no rule is made unless you confirm it.",
      meta: rows.length + " payment" + (rows.length === 1 ? "" : "s") + " · " + deps.fmtMoney(g.total) + " · last " + deps.fmtDate(rows[0].date),
      samples: rows.slice(0, 3).map((t) => ({ id: t.id, date: deps.fmtDate(t.date), text: nameOf(t) + " · " + String(t.description || "").replace(/\s+/g, " ").slice(0, 70), amount: t.amount, signed: (t.direction === "credit" ? "+" : "") + deps.fmtMoney(t.amount) })),
      more: Math.max(0, rows.length - 3), txnIds: rows.map((t) => t.id), total: g.total, rowCount: rows.length,
      choices: ["Yes, that is it", "No, not this"],
    };
  });
}

/** The answer to a card, remembered per name. Returns the links; the caller adds `card.rule` to the rules on yes. */
export function rememberShortName(links0, card, choice) {
  const links = normalizeLinks(links0);
  const answer = choice === "Yes, that is it" ? "yes" : choice === "No, not this" ? "no" : null;
  return answer ? { ...links, shortNames: { ...links.shortNames, [card.shortKey]: answer } } : links;
}
