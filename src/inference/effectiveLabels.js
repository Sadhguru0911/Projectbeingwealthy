/**
 * V5.3e step 5a (backlog 534, 550, 556): the labels the screens would read once necessity, the dates and the person's answers decide, worked out on a copy of the rows. Pure.
 * The library is read by the AI counterparty (`keyOfRow`, the name the Match model reads), never by the display name that still carries the bank's words (backlog 561).
 * Nothing in the app calls it yet; tools/step5BeforeAfter.cjs runs the real Home functions on the rows before and after.
 *
 * For each pile of payments (the key the recurring detector uses):
 *   declared     the person already answered (a typed or taught rule, or most rows edited by hand): every row keeps what it has
 *   observed     detector v2 reads the dates: Monthly, Quarterly, Semi-Annual or Annual makes the pile Recurring; "Irregular" makes it Irregular
 *   small        the typical payment is under MIN_COMMITMENT_AMOUNT (Rs 100): never a commitment (decided 18 Nov, backlog 558)
 *   expected     "Not enough history": the library entry's How often (or the library group's, when most entries of the group agree), else what is stored
 * A row edited by hand and a One-Time row keep their own How often. Then, for an Expense row whose necessity is known (stored, library entry, library group):
 *   control      = Necessary and Recurring: Committed; any other Necessary or Lifestyle: Flexible. No necessity: the stored control stays (backlog 550). One-Time, Transfer, Income, Investment: unchanged.
 */
import { keyBefore } from "../model/commitmentCheck.js";
import { containsWords, wordsOf, keyOfRow } from "../model/matchOf.js";
import { analysePile, isCardSideTransfer } from "./recurringStreams.js";
import { DETECTED } from "./recurringDetect.js";
import { buildNecessityIndex, deriveNecessity } from "./necessityDerive.js";
import { isHandEdited } from "./healRows.js";
import { isAnsweredRule } from "./answeredRules.js";

/** The library's expectation for a pile: the entry that reads its name, else the group's most common How often (at least 60% of the group's Expense entries). */
/** Decided 18 Nov (backlog 558): a pile whose payments are under this amount (the median) is not a commitment, however regular: bank charges of Rs 1 and Rs 5 are noise. */
export const MIN_COMMITMENT_AMOUNT = 100;

export function libraryPrior(entries, name, ruleGroup) {
  const hay = wordsOf(name || "");
  const e = entries.find((x) => x.category === "Expense" && (x.patterns || []).some((p) => containsWords(hay, p)));
  if (e) return e.frequencyClass ? { frequencyClass: e.frequencyClass, frequency: e.frequency || null, source: "library entry: " + e.merchant } : { frequencyClass: null, source: "library entry: " + e.merchant + " (expects nothing)" };
  const inGroup = ruleGroup ? entries.filter((x) => x.category === "Expense" && x.group === ruleGroup) : [];
  if (inGroup.length) {
    const tally = {}; inGroup.forEach((x) => { const k = x.frequencyClass || "none"; tally[k] = (tally[k] || 0) + 1; });
    const [top, n] = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    if (top !== "none" && n / inGroup.length >= 0.6) return { frequencyClass: top, frequency: null, source: "library group: " + ruleGroup };
  }
  return null;
}

/**
 * @param transactions, accounts, rules, merchantAliases  the book (old shapes)
 * @param entries   the library's entries (inline entries first, as the matcher reads them)
 * @param asOf      ISO date, the latest transaction in the book
 * @returns { transactions, report }  the same rows with the effective frequencyClass, frequency, control and necessity; report counts what changed
 */
export function effectiveLabels({ transactions, accounts = [], rules = [], merchantAliases = [], entries, asOf }) {
  const index = buildNecessityIndex(entries), cards = new Set(accounts.filter((a) => a.type === "creditCard").map((a) => a.id)), ruleById = new Map(rules.map((r) => [r.id, r]));
  const piles = new Map();
  for (const t of transactions) {
    if (!t.date || isCardSideTransfer(t, cards) || t.frequencyClass === "One-Time") continue; // a One-Time row says "this one does not repeat": it keeps its own How often and does not vote on the pile's rhythm (backlog 565)
    const key = keyBefore(t, merchantAliases);
    const p = piles.get(key) || { name: keyOfRow(t) || t.merchant || t.description, rows: [], ruleGroup: null, ruleDeclared: false, handEdited: 0 };
    p.rows.push(t);
    const r = t.matchedRuleId && ruleById.get(t.matchedRuleId);
    if (r && r.group && !p.ruleGroup) p.ruleGroup = r.group;
    if (isAnsweredRule(r)) p.ruleDeclared = true;
    if (t.handEdited) p.handEdited++;
    piles.set(key, p);
  }
  const frequencyOfPile = new Map(); // key -> { frequencyClass, frequency, how }
  for (const [key, p] of piles) {
    const declared = p.ruleDeclared || p.handEdited > p.rows.length / 2;
    if (declared) { frequencyOfPile.set(key, { how: "declared" }); continue; }
    const prior = libraryPrior(entries, p.name, p.ruleGroup);
    const amounts = p.rows.map((t) => Math.abs(+t.amount || 0)).sort((x, y) => x - y);
    if (amounts.length && amounts[Math.floor(amounts.length / 2)] < MIN_COMMITMENT_AMOUNT) { frequencyOfPile.set(key, { frequencyClass: "Irregular", frequency: null, how: "small" }); continue; }
    const a = analysePile({ rows: p.rows.map((t) => ({ date: t.date.slice(0, 10), amount: t.amount })), prior, asOf, declared: false });
    if (DETECTED.includes(a.frequency) && a.confidence === "Low" && p.rows.length < 3 && !(prior && prior.frequencyClass === "Recurring")) frequencyOfPile.set(key, { how: "stored" }); // two payments six or twelve months apart is a question for the card, not a reading that overrides what is stored (backlog 568)
    else if (DETECTED.includes(a.frequency)) frequencyOfPile.set(key, { frequencyClass: "Recurring", frequency: a.frequency, how: "observed" });
    else if (a.frequency === "Irregular") frequencyOfPile.set(key, { frequencyClass: "Irregular", frequency: null, how: "observed" });
    else if (prior && prior.frequencyClass) frequencyOfPile.set(key, { frequencyClass: prior.frequencyClass, frequency: prior.frequencyClass === "Recurring" ? prior.frequency || null : null, how: "expected" });
    else frequencyOfPile.set(key, { how: "stored" });
  }
  const report = { rows: transactions.length, byHow: {}, changed: { frequencyClass: 0, frequency: 0, control: 0, necessity: 0 } };
  const out = transactions.map((t) => {
    if (!t.date || t.category === "Income" || t.category === "Investment") return t;
    const key = isCardSideTransfer(t, cards) ? null : keyBefore(t, merchantAliases), f = key && frequencyOfPile.get(key);
    const next = { ...t };
    if (f) report.byHow[f.how] = (report.byHow[f.how] || 0) + 1;
    if (f && f.frequencyClass && !isHandEdited(t) && t.frequencyClass !== "One-Time") { next.frequencyClass = f.frequencyClass; next.frequency = f.frequency || undefined; if (!f.frequency) delete next.frequency; }
    if (t.category === "Expense") {
      const r = t.matchedRuleId && ruleById.get(t.matchedRuleId);
      const n = deriveNecessity({ name: keyOfRow(t) || t.merchant || t.description, direction: t.direction, group: r && r.group, necessity: t.necessity, frequencyClass: next.frequencyClass, subCategory: t.subCategory }, index);
      if (n.necessity) {
        next.necessity = n.necessity;
        if (next.frequencyClass !== "One-Time" && !isHandEdited(t)) next.control = n.necessity === "Necessary" && next.frequencyClass === "Recurring" ? "Committed" : "Flexible";
      }
    }
    for (const k of ["frequencyClass", "frequency", "control", "necessity"]) if ((next[k] || null) !== (t[k] || null)) report.changed[k]++;
    return next;
  });
  return { transactions: out, report };
}
