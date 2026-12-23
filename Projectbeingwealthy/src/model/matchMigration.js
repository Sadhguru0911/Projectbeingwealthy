/**
 * V5.3b.1: the move from today's rule book to the Match model (RULE_MATCH_MODEL.md sections 5 to 17).
 *
 * Pure. It reads the old lists (transactions, rules, merchantAliases) and returns what the new book would be, without
 * touching anything. Nothing in the app calls it yet: the wiring is V5.3b.3, and the matcher is V5.3b.2. What it does
 * is the dry run of 12 and 13 Nov, as code, so the real code and the report agree:
 *
 *   - every distinct counterparty key (the cleaned name the reader gave) is its own Match; a Rule is one Match and one
 *     classification;
 *   - the person's typed and taught rules are kept; the labeller's own rules (priority under 1000, never typed or taught)
 *     are cleared, and a kept rule that no transaction follows in the new book is dropped (decided 13 Nov);
 *   - a key already covered by a kept rule follows it; every other key gets a new taught rule (match mode equals) carrying
 *     the classification its rows already have;
 *   - a kept rule named in `remarkRules` (communite, food) becomes a remark match: it reads the remark of the line, and a
 *     remark match beats a counterparty match; an old remark rule (scope "remark") becomes a remark match with mode equals;
 *   - a spending group exists for Expense and Income only (backlog 492): a rule of any other category has no group;
 *   - a linked account only on a Transfer (not External) or an Investment (backlog 483).
 *
 * The person's decisions that belong to one backup come in as options, not as code: `promoteTyped` (rule ids to treat as
 * typed: travel on scapia), `remarkRules` (rule ids that become remark matches), `ruleEdits` ({ ruleId: fields to change },
 * e.g. the food rule's control), `keepRules` (rule ids never dropped).
 */

import { aiKeyFor } from "../inference/aiMerchant.js";
import { remarkKeyOf } from "../inference/remark.js";
import { ruleTier } from "../inference/ruleOrder.js";
import { canCarryLink, fingerprint } from "./schema.js";
import { keyOfRow, remarkOfRow, lineOf, matchOf } from "./matchOf.js";
import { addMatch } from "./store.js";
import { isHandEdited } from "../inference/healRows.js";

const BOOST = 1000;
const norm = (s) => String(s || "").replace(/[^A-Za-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().toUpperCase();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Whole-word containment, case blind: the words of `p` appear in `text` as whole words in order. */
export const wordIn = (p, text) => !!p && new RegExp("(^|\\W)" + esc(String(p).toLowerCase()) + "(\\W|$)").test(String(text || "").toLowerCase());
const GROUPED = new Set(["Expense", "Income"]);
const HEAL_FIELDS = ["category", "subCategory", "necessity", "frequencyClass", "frequency", "control", "purpose", "linkedAccountId"]; // the fields healRows.js copies from a rule onto a row

// The key and the remark of a row are read by the matcher's own helpers (V5.3b.2), so the migration and the matcher can never disagree.
export { keyOfRow, remarkOfRow };

const mostCommon = (rows, f) => {
  const c = new Map();
  for (const t of rows) { const k = JSON.stringify(f(t)); c.set(k, (c.get(k) || 0) + 1); }
  const top = Math.max(...c.values()), tied = new Set([...c].filter(([, n]) => n === top).map(([k]) => k));
  const newest = [...rows].sort((a, b) => String(b.date).localeCompare(String(a.date))).find((t) => tied.has(JSON.stringify(f(t))));
  return { value: f(newest), distinct: c.size };
};

/**
 * @param data  { transactions, rules, merchantAliases } in the old shapes
 * @param opts  { promoteTyped, remarkRules, ruleEdits, keepRules }
 * @returns { matches, rules, groups, rowChanges, cleared, dropped, report }
 */
export function migrateRules(data, opts = {}) {
  const tx = data.transactions || [], oldRules = data.rules || [], oldGroups = data.merchantAliases || [];
  const promote = new Set(opts.promoteTyped || []), remarkIds = new Set(opts.remarkRules || []), keepIds = new Set(opts.keepRules || []);
  const edits = opts.ruleEdits || {};
  const tier = (r) => (promote.has(r.id) ? 3 : ruleTier(r));
  const isRemark = (r) => remarkIds.has(r.id) || r.scope === "remark";
  const byPriority = (a, b) => tier(b) - tier(a) || (Number(b.priority) || 0) - (Number(a.priority) || 0);

  const withEdits = oldRules.map((r) => (edits[r.id] ? { ...r, ...edits[r.id] } : r));
  const kept = withEdits.filter((r) => tier(r) >= 2), legacy = withEdits.filter((r) => tier(r) === 1);
  const key = new Map(tx.map((t) => [t.id, keyOfRow(t)]));
  const rowsByKey = new Map();
  for (const t of tx) { const k = key.get(t.id); if (!rowsByKey.has(k)) rowsByKey.set(k, []); rowsByKey.get(k).push(t); }

  // a remark match reads the remark of the line; it comes before any counterparty match
  const remarkRulesSorted = kept.filter(isRemark).sort(byPriority);
  const remarkHit = (r, t) => { const rem = remarkOfRow(t); return r.scope === "remark" && r.remarkKey ? !!rem && remarkKeyOf(rem) === r.remarkKey : wordIn(r.pattern, rem); };
  const remarkAssigned = new Map();
  for (const t of tx) { const r = remarkRulesSorted.find((x) => remarkHit(x, t)); if (r) remarkAssigned.set(t.id, r.id); }
  const covering = (k) => kept.filter((r) => !isRemark(r) && wordIn(r.pattern, k)).sort(byPriority)[0] || null;

  // the group a key already sits in: the group its rows' merchant names are listed under, else a cleaned-name match
  const grpExact = new Map(), grpNorm = new Map();
  for (const g of oldGroups) for (const v of g.variants || []) { grpExact.set(v, g.canonical); const n = norm(v); if (!grpNorm.has(n)) grpNorm.set(n, new Set()); grpNorm.get(n).add(g.canonical); }
  const groupOfKey = (k) => {
    const c = new Map();
    for (const t of rowsByKey.get(k) || []) { const g = grpExact.get(t.merchant); if (g) c.set(g, (c.get(g) || 0) + 1); }
    if (c.size) return [...c].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
    const n = grpNorm.get(k); return n ? [...n].sort()[0] : undefined;
  };

  // ---- the new book
  const book = new Map(); // rule id -> { rule, kind, keys, rows }
  for (const r of kept) {
    const typed = tier(r) === 3, remark = isRemark(r);
    book.set(r.id, { rule: r, kind: remark ? "remark" : "kept", source: typed ? "typed" : "taught", mode: r.scope === "remark" && r.remarkKey ? "equals" : "contains", remark, keys: new Set(), rows: 0 });
  }
  const rowRule = new Map(), conflicts = [], disagree = [];
  for (const [k, rowsAll] of [...rowsByKey].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const rows = rowsAll.filter((t) => !remarkAssigned.has(t.id));
    if (!rows.length) continue;
    const cov = covering(k);
    const short = (t) => [t.category, t.subCategory], full = (t) => [t.category, t.subCategory, t.control, t.purpose, t.linkedAccountId];
    const cs = mostCommon(rows, short), cf = mostCommon(rows, full);
    if (cs.distinct > 1) conflicts.push({ key: k, rows: rows.length, what: "category / sub category 1" });
    else if (cf.distinct > 1) conflicts.push({ key: k, rows: rows.length, what: "control / purpose / linked account only" });
    if (cov) {
      book.get(cov.id).keys.add(k);
      for (const t of rows) rowRule.set(t.id, cov.id);
      if (rows.some((t) => t.category !== cov.category || t.subCategory !== cov.subCategory)) disagree.push({ key: k, rule: cov.pattern, rows: rows.length });
    } else {
      const fc = mostCommon(rows, (t) => [t.frequencyClass, t.frequency]).value, [category, subCategory, control, purpose, linked] = cf.value;
      const id = fingerprint("rule", k), g = groupOfKey(k);
      const rule = { id, pattern: k, source: "learned", priority: k.length + BOOST, category, subCategory, control, purpose, frequencyClass: fc[0], frequency: fc[1], group: g, linkedAccountId: canCarryLink(category, subCategory) ? linked : undefined };
      book.set(id, { rule, kind: "new", source: "taught", mode: "equals", remark: false, keys: new Set([k]), rows: 0 });
      for (const t of rows) rowRule.set(t.id, id);
    }
  }
  for (const t of tx) if (remarkAssigned.has(t.id)) { const id = remarkAssigned.get(t.id); rowRule.set(t.id, id); book.get(id).keys.add(key.get(t.id)); }
  for (const t of tx) book.get(rowRule.get(t.id)).rows++;

  // a kept rule that no transaction follows, today or in the new book, goes (decided 13 Nov: "if there are no transactions on those rules then drop them");
  // a promoted, remark or named rule stays. A rule whose rows now follow another rule (a remark match) stays: it still serves the next payment.
  const followedToday = new Map();
  for (const t of tx) followedToday.set(t.matchedRuleId, (followedToday.get(t.matchedRuleId) || 0) + 1);
  const dropped = [];
  for (const [id, b] of [...book]) if (b.kind !== "new" && !b.rows && !followedToday.get(id) && !promote.has(id) && !keepIds.has(id) && !b.remark) { dropped.push({ id, pattern: b.rule.pattern, source: b.source }); book.delete(id); }

  // ---- records in the old shapes, plus matchId
  const cleanRule = (r) => {
    const o = { ...r };
    if (!GROUPED.has(o.category)) delete o.group; // a spending group exists for Expense and Income only (backlog 492)
    if (o.linkedAccountId && !canCarryLink(o.category, o.subCategory)) delete o.linkedAccountId;
    for (const f of Object.keys(o)) if (o[f] === undefined) delete o[f];
    return o;
  };
  const matches = [], rules = [];
  for (const [id, b] of book) {
    const matchId = fingerprint("match", id);
    const r = cleanRule({ ...b.rule, matchId, source: b.source === "typed" ? "user" : "learned" });
    if (b.source === "taught" && !(Number(r.priority) >= BOOST)) r.priority = (Number(r.priority) || String(r.pattern).length) + BOOST; // a taught rule is at 1000 or more
    rules.push(r);
    const m = { id: matchId, mode: b.mode, source: b.source };
    if (b.remark) m.remark = String(b.rule.pattern); else m.text = String(b.rule.pattern);
    matches.push(m);
  }

  // ---- spending groups: members are the names of the matches whose rule sits in the group
  const memberNames = new Map();
  for (const r of rules) if (r.group) { if (!memberNames.has(r.group)) memberNames.set(r.group, new Set()); memberNames.get(r.group).add(r.pattern); }
  const groups = oldGroups.map((g) => ({ ...g, variants: [...(memberNames.get(g.canonical) || [])].sort() }));
  const noGroup = rules.filter((r) => !r.group).length;

  // ---- rows: only the rule they follow and a re-derived key change; every label stays as it is
  const rowChanges = [];
  for (const t of tx) {
    const next = rowRule.get(t.id), k = key.get(t.id), ch = {};
    if (t.matchedRuleId !== next) ch.matchedRuleId = next;
    if (t.aiKey && t.aiKey !== k && t.aiMerchant && aiKeyFor(t.aiMerchant, t.description) === k) ch.aiKey = k;
    if (Object.keys(ch).length) rowChanges.push({ id: t.id, ...ch });
  }

  // ---- checks
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  // the real matcher (matchOf.js, V5.3b.2) reads every row against the new matches: it must pick the rule the migration gave the row
  const ruleOfMatch = new Map(rules.map((r) => [r.matchId, r.id]));
  const rematchDiff = tx.filter((t) => { const m = matchOf(matches, lineOf(t)); return !m || ruleOfMatch.get(m.id) !== rowRule.get(t.id); }).map((t) => t.id);
  // What the app's own tidy-up (src/inference/healRows.js) would do to a row on opening: every row not edited by hand takes the non-empty fields of the rule it follows.
  // Counted for today's book and for the new one, so a move of rows between rules that changes a label shows up here and is not found by surprise.
  const driftOf = (rowsRule) => {
    const by = {}; let rows = 0;
    for (const t of tx) {
      const r = rowsRule(t); if (!r || isHandEdited(t)) continue;
      const fs = HEAL_FIELDS.filter((f) => r[f] !== null && r[f] !== undefined && r[f] !== "" && r[f] !== t[f]);
      if (fs.length) { rows++; for (const f of fs) by[f] = (by[f] || 0) + 1; }
    }
    return { rows, by };
  };
  const oldRuleById = new Map(withEdits.map((r) => [r.id, r]));
  const driftToday = driftOf((t) => oldRuleById.get(t.matchedRuleId)), driftNew = driftOf((t) => ruleById.get(rowRule.get(t.id)));
  const texts = new Map();
  for (const m of matches) { const kk = `${(m.text || m.remark).toLowerCase()}|${m.mode}|${m.remark ? "r" : "c"}`; texts.set(kk, (texts.get(kk) || 0) + 1); }
  const checks = [
    ["every transaction follows exactly one rule", rowRule.size === tx.length && tx.every((t) => ruleById.has(rowRule.get(t.id)))],
    ["a re-match of every row picks the rule it was given", rematchDiff.length === 0],
    ["no rule has a spending group unless it is an Expense or an Income", rules.every((r) => !r.group || GROUPED.has(r.category))],
    ["no rule has a linked account its category cannot carry", rules.every((r) => !r.linkedAccountId || canCarryLink(r.category, r.subCategory))],
    ["every kept rule is followed by a transaction, today or in the new book, or was asked for by name", [...book].every(([id, b]) => b.kind === "new" || b.rows > 0 || followedToday.get(id) > 0 || promote.has(id) || keepIds.has(id) || b.remark)],
    ["every rule has its own match", rules.length === matches.length && rules.every((r) => matches.some((m) => m.id === r.matchId))],
    ["every taught rule is at 1000 or more, so it is read as the person's own", rules.every((r) => r.source === "user" || Number(r.priority) >= BOOST)],
    ["no two matches share the same text, mode and kind (a finding of the backup itself if not)", [...texts.values()].every((n) => n === 1)],
  ].map(([name, ok]) => ({ name, ok }));

  const report = {
    transactions: tx.length, keys: rowsByKey.size, keptRules: kept.length, legacyRules: legacy.length, matches: matches.length,
    newRules: [...book.values()].filter((b) => b.kind === "new").length, keptInBook: [...book.values()].filter((b) => b.kind !== "new").length,
    remarkMatches: [...book.values()].filter((b) => b.remark).length, remarkRows: remarkAssigned.size,
    droppedKept: dropped, rowsChanged: rowChanges.length, healDriftToday: driftToday, healDriftNew: driftNew, rematchDiffs: rematchDiff, conflicts, disagree, noGroup, groups: groups.length,
    checks,
  };
  return { matches, rules, groups, rowChanges, cleared: legacy.map((r) => r.id), dropped, report };
}

/** The rules as the live app reads them (V5.3b.3): each carries its match's mode (`matchMode`); a remark match is a rule with scope "remark" and the remark in `pattern`. */
export function liveRules(m) {
  const byId = new Map(m.matches.map((x) => [x.id, x]));
  return m.rules.map((r) => {
    const mt = byId.get(r.matchId), o = { ...r, matchMode: mt.mode };
    if (mt.remark) { o.scope = "remark"; o.pattern = mt.remark; delete o.remarkKey; }
    return o;
  });
}

/** The old lists after the move: the same rows with only the rule they follow (and a re-derived key) changed. Pure.
 *  `opts.live` writes the rules in the form the live app matches (`liveRules`) and leaves the groups as they are: group variants stay the
 *  merchant names the rows carry, which the group lookups read, until the Level 1 groups (V5.3c) move them. */
export function applyMigration(data, m, opts = {}) {
  const by = new Map(m.rowChanges.map((c) => [c.id, c]));
  return { ...data, transactions: (data.transactions || []).map((t) => (by.has(t.id) ? { ...t, ...by.get(t.id), id: t.id } : t)), rules: opts.live ? liveRules(m) : m.rules, merchantAliases: opts.live ? data.merchantAliases : m.groups };
}

/** The matches laid into a store (the importer carries the rules and their matchId; the matches themselves live only in the model). */
export function withMatches(store, matches) {
  let s = store;
  for (const m of matches) { const r = addMatch(s, m); if (r.problems.length) throw new Error(`match ${m.id}: ${r.problems.join("; ")}`); s = r.store; }
  return s;
}
