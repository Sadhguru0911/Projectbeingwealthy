/**
 * V5.3b.2: the read-only cutover check of recurring commitments (RULE_MATCH_MODEL.md sections 13.14 and 16).
 *
 * Pure, and it changes nothing. A recurring commitment is a pile of Recurring rows that are "the same thing". Today the
 * pile key is `commitmentGroupKey` in App.jsx (linked account, then a sameCommitment group by the row's merchant name,
 * then the rule the row follows, then the merchant), with the category appended. After the move to the Match model the
 * key is the agreed design of 12 Nov: the linked account, then a spending group flagged "treat these names as one
 * recurring bill" (matched by the rule's match name), then the match; category appended. This file computes both on the
 * same rows and says which piles stay, split or join, so the person sees any change in commitments before the cutover.
 *
 * `keyBefore` copies today's rule exactly; it is checked against App.jsx by reading, not imported (App.jsx is not importable here).
 */

const isRecurring = (t) => t.frequencyClass === "Recurring";

/** Today's pile key. */
export function keyBefore(t, groups = []) {
  if (t.linkedAccountId) return `acct:${t.linkedAccountId}:${t.category}`;
  const raw = t.merchant || t.description;
  const g = groups.find((x) => x.type === "sameCommitment" && (x.variants || []).includes(raw));
  if (g) return `group:${g.id}:${t.category}`;
  if (t.matchedRuleId) return `rule:${t.matchedRuleId}:${t.category}`;
  return `merchant:${raw}:${t.category}`;
}

/** The pile key after the move: a group's members are match names, so the row's rule (its match) is looked up by name. */
export function keyAfter(t, rules = [], groups = []) {
  if (t.linkedAccountId) return `acct:${t.linkedAccountId}:${t.category}`;
  const rule = t.matchedRuleId ? rules.find((r) => r.id === t.matchedRuleId) : null;
  if (rule) {
    const g = groups.find((x) => x.type === "sameCommitment" && (x.variants || []).includes(rule.pattern));
    if (g) return `group:${g.id}:${t.category}`;
    return `rule:${rule.id}:${t.category}`;
  }
  return `merchant:${t.merchant || t.description}:${t.category}`;
}

/** The piles of Recurring rows (a card-side transfer is not a second payment), as { key: [row ids] }. */
export function piles(transactions, accounts, keyOf) {
  const cards = new Set((accounts || []).filter((a) => a.type === "creditCard").map((a) => a.id));
  const out = {};
  for (const t of transactions) {
    if (!isRecurring(t) || (t.category === "Transfer" && cards.has(t.accountId))) continue;
    (out[keyOf(t)] = out[keyOf(t)] || []).push(t.id);
  }
  return out;
}

/**
 * @param before { transactions, accounts, rules, merchantAliases } today's lists
 * @param after  the same lists after `applyMigration`
 * @returns what stays, splits and joins
 */
export function compareCommitments(before, after) {
  const pb = piles(before.transactions, before.accounts, (t) => keyBefore(t, before.merchantAliases));
  const pa = piles(after.transactions, after.accounts, (t) => keyAfter(t, after.rules, after.merchantAliases));
  const keyOfRowAfter = new Map();
  for (const [k, ids] of Object.entries(pa)) ids.forEach((id) => keyOfRowAfter.set(id, k));
  const name = (id) => { const t = before.transactions.find((x) => x.id === id); return t ? (t.merchant || t.description) : id; };
  const same = [], split = [], gone = [];
  for (const [k, ids] of Object.entries(pb)) {
    const landing = new Map();
    ids.forEach((id) => { const a = keyOfRowAfter.get(id); landing.set(a, (landing.get(a) || 0) + 1); });
    if (landing.size === 1 && !landing.has(undefined) && pa[[...landing.keys()][0]].length === ids.length) same.push({ key: k, rows: ids.length });
    else if (landing.has(undefined) && landing.size === 1) gone.push({ key: k, rows: ids.length, name: name(ids[0]) });
    else split.push({ key: k, rows: ids.length, name: name(ids[0]), landing: [...landing].map(([a, n]) => ({ key: a || "(no longer Recurring)", rows: n })) });
  }
  // an after-pile that holds rows from more than one before-pile is a join
  const beforeKeyOfRow = new Map();
  for (const [k, ids] of Object.entries(pb)) ids.forEach((id) => beforeKeyOfRow.set(id, k));
  const joins = [];
  for (const [k, ids] of Object.entries(pa)) {
    const from = new Set(ids.map((id) => beforeKeyOfRow.get(id)));
    if (from.size > 1 || from.has(undefined)) joins.push({ key: k, rows: ids.length, fromPiles: [...from].map((f) => f || "(was not Recurring)") });
  }
  const big = (p) => Object.values(p).filter((ids) => ids.length >= 3).length;
  return {
    pilesBefore: Object.keys(pb).length, pilesAfter: Object.keys(pa).length, bigBefore: big(pb), bigAfter: big(pa),
    rowsBefore: Object.values(pb).flat().length, rowsAfter: Object.values(pa).flat().length,
    same: same.length, split, joins, gone,
  };
}
