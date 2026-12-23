/**
 * Actions in Review and account management that change more than one list at once
 * (version 2 step V5.3, backlog 464 and 465). Old lists in, new lists out; nothing here
 * touches the store or the screen, and a record that does not change is returned as the
 * very same object, so the write into the store sees only what really changed.
 *
 *   deleteAccountLists   an account and everything that points at it
 *   deleteBatchLists     one statement's transactions and its trace in the account
 *   renameGroupLists     a merchant group's new name, carried to the rules that named it
 *   removeVariantLists   one merchant out of a group
 *   deleteGroupLists     a group, and the rules that would put its merchants back
 *   forgetRuleLinks      rows that say a rule labelled them, when that rule is going (backlog 431)
 *   healDanglingRuleIds  the same, for rows already left pointing at a rule that is not there
 *   mergeRepairedRules   the dead-rule repair: which rules it keeps, renames or drops
 *
 * deleteBatchLists and removeVariantLists are the code that was in App.jsx, moved without
 * change. deleteAccountLists, renameGroupLists and deleteGroupLists also clear what the
 * old code left pointing at something that no longer exists.
 */

const asList = (v) => (Array.isArray(v) ? v : []);
const lower = (v) => String(v == null ? "" : v).toLowerCase();

/** Maps a list, keeping the list itself when no record changed. */
function mapKeep(list, fn) {
  let changed = false;
  const out = list.map((r) => { const n = fn(r); if (n !== r) changed = true; return n; });
  return changed ? out : list;
}

/**
 * Deletes an account and every record across the lists that belongs to it, then clears
 * what other records say about it: a transaction elsewhere linked to the account, to one
 * of its transactions, or substantiated by it; a rule that names it as its linked account.
 * `cleared` counts what was cleared, for the message.
 */
export function deleteAccountLists(lists, accountId) {
  const transactions = asList(lists.transactions), rules = asList(lists.rules);
  const gone = new Set(transactions.filter((t) => t.accountId === accountId).map((t) => t.id));
  const cleared = { transactionLinks: 0, ruleLinks: 0 };
  const keptTxns = gone.size ? transactions.filter((t) => t.accountId !== accountId) : transactions;
  const txns = mapKeep(keptTxns, (t) => {
    const hit = t.linkedAccountId === accountId || t.substantiatedByAccountId === accountId || (t.linkedTransactionId != null && gone.has(t.linkedTransactionId));
    if (!hit) return t;
    cleared.transactionLinks++;
    const next = { ...t };
    if (next.linkedAccountId === accountId) next.linkedAccountId = null;
    if (next.substantiatedByAccountId === accountId) next.substantiatedByAccountId = null;
    if (next.linkedTransactionId != null && gone.has(next.linkedTransactionId)) next.linkedTransactionId = null;
    return next;
  });
  const nextRules = mapKeep(rules, (r) => {
    if (r.linkedAccountId !== accountId) return r;
    cleared.ruleLinks++;
    return { ...r, linkedAccountId: null };
  });
  const without = (list) => { const l = asList(list); return l.some((x) => x.accountId === accountId) ? l.filter((x) => x.accountId !== accountId) : l; };
  const accounts = asList(lists.accounts);
  return {
    transactions: txns,
    holdingSnapshots: without(lists.holdingSnapshots),
    debtSchedules: without(lists.debtSchedules),
    otherInvestments: without(lists.otherInvestments),
    accounts: accounts.some((a) => a.id === accountId) ? accounts.filter((a) => a.id !== accountId) : accounts,
    rules: nextRules,
    cleared,
  };
}

/**
 * Removes one import's transactions and its trace in the account's history, leaving rules
 * alone. Any transaction elsewhere linked to a deleted one has that link cleared. (Moved
 * from App.jsx unchanged, except that records that did not change are kept as they were.)
 */
export function deleteBatchLists(lists, accountId, batchId) {
  const prev = asList(lists.transactions);
  const deletedIds = new Set(prev.filter((t) => t.importBatchId === batchId).map((t) => t.id));
  const kept = prev.filter((t) => t.importBatchId !== batchId);
  const transactions = mapKeep(kept, (t) => (t.linkedTransactionId && deletedIds.has(t.linkedTransactionId) ? { ...t, linkedTransactionId: null } : t));
  const accounts = mapKeep(asList(lists.accounts), (a) => {
    if (a.id !== accountId) return a;
    return {
      ...a,
      balanceHistory: (a.balanceHistory || []).filter((h) => h.importBatchId !== batchId),
      uploadHistory: (a.uploadHistory || []).filter((h) => h.batchId !== batchId),
    };
  });
  return { transactions, accounts };
}

/** A rule names its group by the group's name, so a rule that named `name` is the one meant. */
const namesGroup = (r, name) => !!r.group && lower(r.group) === lower(name);

/** Renames a group; the rules that named it follow it, so a rename never leaves a rule naming a group that no longer exists. */
export function renameGroupLists(lists, id, newName) {
  const groups = asList(lists.merchantAliases), rules = asList(lists.rules);
  const g = groups.find((x) => x.id === id);
  if (!g) return { merchantAliases: groups, rules };
  const oldName = g.canonical;
  return {
    merchantAliases: mapKeep(groups, (x) => (x.id === id ? { ...x, canonical: newName } : x)),
    rules: lower(oldName) === lower(newName) ? rules : mapKeep(rules, (r) => (namesGroup(r, oldName) ? { ...r, group: newName } : r)),
  };
}

/**
 * Takes one merchant out of a group (the group goes when its last merchant does). A rule that named this group for
 * the merchant forgets it too, or the group would quietly put the merchant back. `transactions` is read only: the
 * rules to forget are those behind this merchant's transactions. (Moved from App.jsx unchanged.)
 */
export function removeVariantLists(lists, id, variant) {
  const groups = asList(lists.merchantAliases), rules = asList(lists.rules), transactions = asList(lists.transactions);
  const g = groups.find((x) => x.id === id);
  const nextGroups = groups.map((x) => (x.id === id ? { ...x, variants: x.variants.filter((v) => v !== variant) } : x)).filter((x) => x.variants.length > 0);
  if (!g) return { merchantAliases: groups, rules };
  const ruleIds = new Set(transactions.filter((t) => (t.merchant || t.description) === variant && t.matchedRuleId).map((t) => t.matchedRuleId));
  return {
    merchantAliases: nextGroups,
    rules: mapKeep(rules, (r) => (namesGroup(r, g.canonical) && ruleIds.has(r.id) ? { ...r, group: undefined } : r)),
  };
}

/** Deletes a group. A rule that named it forgets it, or the next import would put the merchants straight back. */
export function deleteGroupLists(lists, id) {
  const groups = asList(lists.merchantAliases), rules = asList(lists.rules);
  const g = groups.find((x) => x.id === id);
  if (!g) return { merchantAliases: groups, rules };
  return {
    merchantAliases: groups.filter((x) => x.id !== id),
    rules: mapKeep(rules, (r) => (namesGroup(r, g.canonical) ? { ...r, group: undefined } : r)),
  };
}

/**
 * A row says which rule labelled it (`matchedRuleId`), and a row with that id is one the rules may relabel; a row with a
 * label and no id is the person's own and is left alone (healRows, Re-apply). So when a rule goes, a row that still names it
 * must not: it would be relabelled, or have its label cleared, by a rule that no longer exists (backlog 431).
 *
 * `pick(row)` says which of the rules that remain now applies to the row (an id), or nothing. A row nothing else
 * applies to keeps its label and loses the id, so it stays as it is. Rows that name no rule that is going are returned as
 * the very same objects.
 */
export function forgetRuleLinks(transactions, goneIds, pick) {
  const gone = goneIds instanceof Set ? goneIds : new Set(goneIds || []);
  const list = asList(transactions);
  if (!gone.size) return list;
  return mapKeep(list, (t) => {
    if (t.matchedRuleId == null || !gone.has(t.matchedRuleId)) return t;
    const { matchedRuleId, ...rest } = t;
    const to = pick ? pick(t) : null;
    return to ? { ...rest, matchedRuleId: to } : rest;
  });
}

/** Rows left naming a rule that is not in `rules`: the same as above, for what earlier versions left behind. `changed` counts rows. */
export function healDanglingRuleIds(transactions, rules, pick) {
  const have = new Set(asList(rules).map((r) => r.id));
  const list = asList(transactions);
  const gone = new Set();
  for (const t of list) if (t.matchedRuleId != null && !have.has(t.matchedRuleId)) gone.add(t.matchedRuleId);
  if (!gone.size) return { transactions: list, changed: 0 };
  const next = forgetRuleLinks(list, gone, pick);
  let changed = 0;
  next.forEach((t, i) => { if (t !== list[i]) changed++; });
  return { transactions: next, changed };
}

/**
 * The dead-rule repair gives a rule that matches nothing a pattern that does match. When another rule already has that
 * pattern the repaired rule is dropped instead. `plan` is [{rule, res}] with res.ok and res.pattern, as repairDeadRule
 * gives them; `priorityOf` makes the new priority from the pattern. Returns the new rules and, for each rule dropped, the
 * rule that has its pattern, so rows that named it can follow.
 */
export function mergeRepairedRules(rules, plan, priorityOf) {
  let next = [...asList(rules)];
  const dropped = new Map();
  for (const { rule, res } of plan) {
    if (!res || !res.ok) continue;
    const taken = next.find((x) => x.id !== rule.id && String(x.pattern).toLowerCase() === res.pattern);
    if (taken) { dropped.set(rule.id, taken.id); next = next.filter((x) => x.id !== rule.id); }
    else next = next.map((x) => (x.id === rule.id ? { ...x, pattern: res.pattern, priority: priorityOf(res.pattern) } : x));
  }
  return { rules: next, dropped };
}
