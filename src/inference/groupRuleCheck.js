/**
 * V5.3e (backlog 583): the rules behind a Level 1 merchant group. Your words (19 Nov): a merchant group should not have two rules, and when a group is made any conflict between rules
 * is shown and resolved. Pure; the app's own matcher is passed in (`test`, `norm`), so "which rules cover these names" is the very same matching the app applies.
 *
 * A group is the set of merchant names its rows carry. A rule covers the group when it matches at least one row of those names (not only the rules the rows follow now:
 * a rule that a stronger rule shadows still covers). The group is in conflict when
 *   overlap     two covering rules match the same row (for example `excitel` and `excitel broadband`): one of them is a duplicate, or they disagree
 *   disagree    covering rules file the names differently (category, sub category, necessity, how often, repeats every, control, personal or business)
 * Rules for names that read differently (a group of Rapido and Roppen Transportation Services has a rule for each, they cannot become one pattern) are not a conflict while they agree.
 */
export const GROUP_RULE_FIELDS = ["category", "subCategory", "necessity", "frequencyClass", "frequency", "control", "purpose"];
const lc = (s) => String(s || "").trim().toLowerCase();
const nameOfRow = (t) => t.merchant || t.description;
const filingOf = (r) => Object.fromEntries(GROUP_RULE_FIELDS.map((k) => [k, r[k] ?? null]));

/** deps: { test(normText, rule, rawDescription, row) -> boolean, norm(text) -> normalised text } */
export function groupRuleCheck({ group, transactions, rules, deps }) {
  const names = new Set((group.members || []).map(lc));
  const rows = (transactions || []).filter((t) => t.description && names.has(lc(nameOfRow(t))));
  const texts = rows.map((t) => deps.norm(t.description || ""));
  const covering = [];
  for (const r of rules || []) {
    if (r.source === "system") continue;
    const matched = []; rows.forEach((t, i) => { if (deps.test(texts[i], r, t.description || "", t)) matched.push(t.id); });
    if (!matched.length) continue;
    covering.push({ id: r.id, pattern: r.pattern, source: r.source || null, own: r.source === "user" || (r.priority || 0) >= 1000 || !!r.editedByYou, editedByYou: !!r.editedByYou, priority: r.priority || 0, matched, followed: rows.filter((t) => t.matchedRuleId === r.id).length, filing: filingOf(r) });
  }
  const overlaps = [];
  for (let i = 0; i < covering.length; i++) for (let j = i + 1; j < covering.length; j++) {
    const b = new Set(covering[j].matched), shared = covering[i].matched.filter((id) => b.has(id));
    if (shared.length) overlaps.push({ a: covering[i].id, b: covering[j].id, rows: shared.length });
  }
  const differing = GROUP_RULE_FIELDS.filter((k) => new Set(covering.map((c) => c.filing[k])).size > 1);
  const clear = covering.length < 2 || (!overlaps.length && !differing.length);
  return { groupId: group.id, name: group.name, rowIds: rows.map((t) => t.id), rules: covering, overlaps, differing, clear };
}

/** A short, stable text for "has anything changed since the person accepted it as it is". */
export const groupRuleSignature = (check) => check.rules.map((c) => c.id + ":" + GROUP_RULE_FIELDS.map((k) => c.filing[k] ?? "").join("/")).sort().join(";");

/**
 * The person chooses the rule whose filing the whole group takes. Then:
 *   - a covering rule whose rows are all also matched by the chosen one is a duplicate and is removed (never a system rule);
 *   - every other covering rule keeps its text (it covers names the chosen one does not read) and takes the chosen filing, marked edited by you;
 *   - rows of the group take the filing unless the person edited them by hand; a row that named a removed rule is pointed at the rule that applies now (`pick(rules)(row)`).
 * Returns { transactions, rules, removed: [rule ids], aligned: n rules changed, rows: n rows changed }.
 */
export function resolveGroupRules({ check, keepId, transactions, rules, pick, now }) {
  const keep = check.rules.find((c) => c.id === keepId);
  if (!keep) return { transactions, rules, removed: [], aligned: 0, rows: 0 };
  const keepMatched = new Set(keep.matched), fields = keep.filing;
  const removed = new Set(check.rules.filter((c) => c.id !== keepId && c.matched.every((id) => keepMatched.has(id)) && (rules.find((r) => r.id === c.id) || {}).source !== "system").map((c) => c.id));
  const covering = new Set(check.rules.map((c) => c.id)); let aligned = 0;
  const nextRules = rules.filter((r) => !removed.has(r.id)).map((r) => {
    if (!covering.has(r.id) || r.id === keepId) return r;
    const patch = {}; for (const k of GROUP_RULE_FIELDS) if ((r[k] ?? null) !== (fields[k] ?? null)) patch[k] = fields[k];
    if (!Object.keys(patch).length) return r;
    aligned++; return { ...r, ...patch, editedByYou: true, ...(now ? { updatedAt: now } : {}) };
  });
  const ids = new Set(check.rowIds); let changed = 0;
  const nextTxns = transactions.map((t) => {
    if (!ids.has(t.id)) return t;
    const patch = {};
    if (t.matchedRuleId && removed.has(t.matchedRuleId)) patch.matchedRuleId = (pick ? pick(nextRules)(t) : null) || undefined;
    if (!t.handEdited && t.category === "Expense") {
      for (const k of GROUP_RULE_FIELDS) if (fields[k] !== undefined && (t[k] ?? null) !== (fields[k] ?? null)) patch[k] = fields[k];
      if (fields.frequencyClass === "One-Time") patch.control = null;
    }
    if (!Object.keys(patch).length) return t;
    changed++; const out = { ...t, ...patch }; if (out.matchedRuleId === undefined) delete out.matchedRuleId; return out;
  });
  return { transactions: changed ? nextTxns : transactions, rules: nextRules, removed: [...removed], aligned, rows: changed };
}
