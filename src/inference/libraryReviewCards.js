/**
 * V5.3e step 5b (backlog 542): the review card for every Medium and Low library match. Pure; nothing in the app calls it yet (report-only first, like steps 3 to 5a).
 *
 * One card per payee (the AI counterparty, the name the library reads) whose library entry has classificationConfidence Medium or Low.
 *   Medium  the library's default is applied now and the card says "to confirm"
 *   Low     nothing is applied until the person confirms (held back)
 * The card carries every field the library fills, the library's value beside what the rows hold now, so the person can confirm or edit:
 *   Category, Group, Necessary / Lifestyle, How often, Repeats every (the library has no value for Personal or business: the card shows what the rows hold).
 * No card for a payee the person already answered (a typed or taught rule, or most of the rows edited by hand), for High entries, for Income and Investment rows, or for a card's own side of a bill payment.
 * Cards are ordered most material first (rupees paid in the book).
 */
import { keyOfRow } from "../model/matchOf.js";
import { isCardSideTransfer } from "./recurringStreams.js";
import { buildNecessityIndex, entryFor } from "./necessityDerive.js";
import { isHandEdited } from "./healRows.js";
import { isAnsweredRule } from "./answeredRules.js";
import { controlFor } from "./libraryNecessity.js";

const mode = (xs) => { const m = new Map(); xs.filter((x) => x != null && x !== "").forEach((x) => m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };

/**
 * @returns { cards: [card], counts: { Medium: {payees, rows, rupees}, Low: {...} } }
 * card = { payee, entry, confidence, status, rows, rupees, first, last, fields: [{ field, library, now, differs }], differs }
 */
export function buildLibraryReviewCards({ transactions, accounts = [], rules = [], entries }) {
  const index = buildNecessityIndex(entries), cardIds = new Set(accounts.filter((a) => a.type === "creditCard").map((a) => a.id)), ruleById = new Map(rules.map((r) => [r.id, r]));
  const byPayee = new Map(), followers = new Map(); // followers: how many rows each rule files (all rows), to tell the payee's own rule from a broader one
  for (const t of transactions || []) if (t.matchedRuleId) followers.set(t.matchedRuleId, (followers.get(t.matchedRuleId) || 0) + 1);
  for (const t of transactions || []) {
    if (t.category !== "Expense" || !t.date || isCardSideTransfer(t, cardIds)) continue;
    const payee = keyOfRow(t) || t.merchant || t.description, entry = entryFor(index, payee, t.direction);
    if (!entry || (entry.classificationConfidence !== "Medium" && entry.classificationConfidence !== "Low")) continue;
    const key = entry.merchant + "|" + payee, p = byPayee.get(key) || { payee, entry, rows: [], declared: false, handEdited: 0 };
    p.rows.push(t);
    const r = t.matchedRuleId && ruleById.get(t.matchedRuleId);
    if (isAnsweredRule(r)) p.declared = true;
    if (isHandEdited(t)) p.handEdited++;
    byPayee.set(key, p);
  }
  const cards = [], counts = { Medium: { payees: 0, rows: 0, rupees: 0 }, Low: { payees: 0, rows: 0, rupees: 0 } };
  for (const p of byPayee.values()) {
    if (p.declared || p.handEdited > p.rows.length / 2) continue;
    const e = p.entry, rs = p.rows, dates = rs.map((t) => t.date.slice(0, 10)).sort();
    const rule = mode(rs.map((t) => t.matchedRuleId)), r = rule && ruleById.get(rule);
    const field = (name, library, now) => ({ field: name, library: library ?? null, now: now ?? null, differs: library != null && now != null && library !== now });
    const fields = [
      field("Category", e.category, mode(rs.map((t) => t.category))),
      field("Group", e.group, (r && r.group) || null),
      field("Necessary / Lifestyle", e.necessity, mode(rs.map((t) => t.necessity))),
      field("How often", e.frequencyClass || "Irregular", mode(rs.map((t) => t.frequencyClass))),
      field("Repeats every", e.frequencyClass === "Recurring" ? e.frequency || null : null, mode(rs.map((t) => t.frequency))),
      field("Personal or business", null, mode(rs.map((t) => t.purpose))),
    ];
    const rupees = rs.reduce((n, t) => n + Math.abs(+t.amount || 0), 0), confidence = e.classificationConfidence;
    // 581: what already decides these rows. hand = rows you filed yourself (Confirm leaves them as they are); followed = the rule most rows follow, and whether it is only this payee's (own) or covers other payments too.
    const handRows = rs.filter(isHandEdited), libHow = e.frequencyClass || "Irregular";
    const hand = { count: handRows.length, differing: handRows.filter((t) => (e.necessity && t.necessity !== e.necessity) || (t.frequencyClass || null) !== libHow || (libHow === "Recurring" && e.frequency && t.frequency !== e.frequency)).length };
    const mine = r ? rs.filter((t) => t.matchedRuleId === r.id).length : 0, others = r ? Math.max(0, (followers.get(r.id) || 0) - mine) : 0;
    const followed = r && r.scope !== "remark" ? { id: r.id, pattern: String(r.pattern || ""), own: others === 0, others, editedByYou: !!r.editedByYou, exact: String(r.pattern || "").toLowerCase() === String(p.payee || "").toLowerCase(), group: r.group || null } : null;
    cards.push({ key: "libreview:" + e.merchant + "|" + p.payee, payee: p.payee, ruleId: rule || null, txnIds: rs.map((t) => t.id), subCategory: mode(rs.map((t) => t.subCategory)), purpose: mode(rs.map((t) => t.purpose)), group: e.group || null, hand, followed, entry: e.merchant, confidence, status: confidence === "Medium" ? "applied, to confirm" : "held back until confirmed", rows: rs.length, rupees: Math.round(rupees), first: dates[0], last: dates[dates.length - 1], fields, differs: fields.filter((f) => f.differs).map((f) => f.field) });
    counts[confidence].payees++; counts[confidence].rows += rs.length; counts[confidence].rupees += Math.round(rupees);
  }
  cards.sort((a, b) => b.rupees - a.rupees);
  return { cards, counts };
}

const FREQUENCIES = ["Monthly", "Quarterly", "Semi-Annual", "Annual"];

/**
 * The cards as the Home deck draws them (after an import and on Home, until answered). Pure.
 * deps: { title(name), fmtDate(iso), fmtMoney(n), newIds? (ids of the rows of the latest import), groupNames? (the groups the person has), currentGroup?(rows) (the group these rows' merchant is in now) }. A card's `fields` holds what the person confirms or changes: Necessary / Lifestyle, How often, Repeats every (shown only for Recurring).
 * Medium: the library's value is already used and the card asks to confirm. Low: nothing is used until the person confirms; the library's value is the suggestion.
 */
export function libraryReviewDeckCards(result, transactions, deps) {
  const byId = new Map((transactions || []).map((t) => [t.id, t])), fresh = new Set((deps && deps.newIds) || []);
  const mapped = result.cards.map((c) => {
    const f = Object.fromEntries(c.fields.map((x) => [x.field, x]));
    const rows = c.txnIds.map((id) => byId.get(id)).filter(Boolean).sort((a, b) => (a.date < b.date ? 1 : -1));
    const nec = f["Necessary / Lifestyle"].library, how = f["How often"].library || "Irregular", rep = f["Repeats every"].library || "Monthly";
    const low = c.confidence === "Low", name = deps.title(c.payee);
    const diff = c.differs.filter((x) => x !== "Category" && x !== "Group").map((x) => x.toLowerCase());
    // 581: say what already decides these rows, so a Confirm is never a surprise (no second rule, hand-filed rows stay).
    const notes = [], fl = c.followed, hd = c.hand;
    if (hd && hd.count) notes.push(hd.count + " of these " + (hd.count === 1 ? "payment is" : "payments are") + " filed by you" + (hd.differing ? " (" + hd.differing + " differ" + (hd.differing === 1 ? "s" : "") + " from the library)" : "") + ". Confirm leaves " + (hd.count === 1 ? "it" : "them") + " as you filed.");
    if (fl && fl.own && !fl.exact) notes.push("These payments follow your rule \u201C" + fl.pattern + "\u201D, which covers only this name. Confirm updates that rule; no second rule is made.");
    if (fl && !fl.own) notes.push("These payments follow the broader rule \u201C" + fl.pattern + "\u201D, which also files " + fl.others + " other payment" + (fl.others === 1 ? "" : "s") + ". Confirm adds a rule for this name only; the broader rule stays.");
    const groupNow = (deps.currentGroup && deps.currentGroup(rows)) || null, groupStart = groupNow || c.group || "";
    return {
      key: c.key, libraryReview: true, notes, ruleOwn: !!(fl && fl.own), groupNow, groupOptions: deps.groupNames || [], low, name, payee: c.payee, ruleId: c.ruleId, txnIds: c.txnIds, rowCount: c.rows, total: c.rupees, group: c.group, category: f.Category.library,
      ask: low ? "I am not sure how to file " + name + ". Is this right?" : "I filed " + name + " like this. Is it right?",
      why: (low ? "The library only has a guess for this name, so nothing is used until you confirm. " : "This is what the library says for this name, and it is already used. ") + (diff.length ? "It differs from how your payments are filed now: " + diff.join(", ") + "." : ""),
      meta: c.rows + " payment" + (c.rows === 1 ? "" : "s") + " \u00B7 " + deps.fmtMoney(c.rupees) + (rows.length ? " \u00B7 last " + deps.fmtDate(rows[0].date) : ""),
      samples: rows.slice(0, 3).map((t) => ({ id: t.id, date: deps.fmtDate(t.date), text: String(t.description || "").replace(/\s+/g, " ").slice(0, 70), amount: t.amount, signed: (t.direction === "credit" ? "+" : "") + deps.fmtMoney(Math.abs(t.amount || 0)) })),
      more: Math.max(0, rows.length - 3),
      fields: { necessity: nec || "Lifestyle", howOften: how, repeats: how === "Recurring" ? rep : null, group: groupStart }, frequencies: FREQUENCIES,
      choices: ["Confirm", "Not now"],
      isNew: c.txnIds.some((id) => fresh.has(id)),
    };
  });
  // Cards for payees in the latest import first, then the older unanswered ones; most material first inside each (decided 19 Nov, backlog 579).
  return [...mapped.filter((c) => c.isNew), ...mapped.filter((c) => !c.isNew)];
}

/**
 * The person's answer to one card: the payee's rows take it (and are marked hand-edited, so no rule writes over them) and the payee's rule takes it too and is marked edited by you,
 * so later imports follow it and the card is never asked again. Pure. Returns { transactions, rules }.
 *   fields: { necessity: "Necessary" | "Lifestyle", howOften: "Recurring" | "Irregular" | "One-Time", repeats, group? }
 * 581: rows the person filed by hand keep how they were filed. When the rows follow a rule that covers only this payee (card.ruleOwn), that rule is updated; no second rule is made.
 *   Only when the rows follow a broader rule (or none) is a rule for this exact name added.
 * 580: group is written to the payee's rule when it is not the group the payee is in now (card.groupNow); the caller files the merchant in it (fileMerchantGroup).
 * Returns { transactions, rules, group (the group the person set, or null), updatedRuleId, createdRuleId }.
 *   opts: { newId(prefix), matchFields(prev, existing, pattern, rows) }
 */
export function answerLibraryReview({ transactions, rules, card, fields, opts }) {
  const nec = fields.necessity === "Necessary" ? "Necessary" : "Lifestyle", how = ["Recurring", "Irregular", "One-Time"].includes(fields.howOften) ? fields.howOften : "Irregular";
  const rep = how === "Recurring" ? (FREQUENCIES.includes(fields.repeats) ? fields.repeats : "Monthly") : null, control = how === "One-Time" ? null : controlFor(nec, how);
  const ids = new Set(card.txnIds), label = { necessity: nec, frequencyClass: how, frequency: rep, control };
  const outRows = transactions.map((t) => (ids.has(t.id) && t.category === "Expense" && !isHandEdited(t) ? { ...t, ...label, handEdited: true } : t));
  const chosen = normalizeGroupName(fields.group), groupChanged = !!chosen && chosen.toLowerCase() !== String(card.groupNow || "").toLowerCase(), group = groupChanged ? chosen : null;
  const pattern = String(card.payee || "").toLowerCase();
  if (!pattern) return { transactions: outRows, rules, group, updatedRuleId: null, createdRuleId: null };
  const own = card.ruleOwn && card.ruleId && rules.find((r) => r.id === card.ruleId && r.scope !== "remark");
  const existing = own || rules.find((r) => String(r.pattern).toLowerCase() === pattern && r.scope !== "remark");
  const rows = outRows.filter((t) => ids.has(t.id));
  const base = existing ? { ...existing } : { id: opts.newId("rule"), pattern, category: "Expense", subCategory: card.subCategory || undefined, group: chosen || undefined, purpose: card.purpose || "Personal", source: "learned", priority: pattern.length + 1000, ...(opts.matchFields ? opts.matchFields(rules, null, pattern, rows) : {}) };
  const next = { ...base, ...label, editedByYou: true, ...(existing && groupChanged ? { group: chosen } : {}) };
  if (!existing) next.priority = pattern.length + 1000; // a rule made from your answer is yours (taught, 1000 and over)
  return { transactions: outRows, rules: existing ? rules.map((r) => (r.id === existing.id ? next : r)) : [...rules, next], group, updatedRuleId: existing ? existing.id : null, createdRuleId: existing ? null : next.id };
}

const normalizeGroupName = (g) => { const n = String(g || "").replace(/\s+/g, " ").trim(); return /^others?$/i.test(n) ? "Others" : n; };

/**
 * 580: the merchants (names as the rows read) go into the chosen spending group, leaving any other group they were in (the person chose it on the card). Pure.
 * aliases: the merchant groups [{ id, canonical, type, variants }]; returns the same array when nothing changes.
 */
export function fileMerchantGroup(aliases, variants, name, newId = (p) => p + "_" + Date.now()) {
  const g = normalizeGroupName(name), vs = [...new Set((variants || []).filter(Boolean))];
  if (!g || !vs.length) return aliases;
  const isCat = (a) => (a.type || "category") === "category", key = (x) => String(x).toLowerCase();
  let changed = false;
  let next = aliases.map((a) => {
    if (!isCat(a) || key(a.canonical) === key(g)) return a;
    const keep = a.variants.filter((v) => !vs.some((x) => key(x) === key(v)));
    if (keep.length === a.variants.length) return a;
    changed = true; return { ...a, variants: keep };
  });
  const ex = next.find((a) => isCat(a) && key(a.canonical) === key(g));
  if (ex) {
    const add = vs.filter((v) => !ex.variants.some((x) => key(x) === key(v)));
    if (add.length) { changed = true; next = next.map((a) => (a === ex ? { ...a, variants: [...a.variants, ...add] } : a)); }
  } else { changed = true; next = [...next, { id: newId("mg"), canonical: g, type: "category", variants: vs }]; }
  return changed ? next : aliases;
}
