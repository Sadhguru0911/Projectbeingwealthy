/**
 * Moving stored transactions to AI merchant names (backlog #162, step 3). Pure: no network, no state.
 * The caller asks Gemini for a name per distinct description, then asks this module what that would change.
 *  - Only the description text is ever sent (no amounts, dates, accounts).
 *  - A name is trusted by the same test as at import (`aiKeyFor`); otherwise the row keeps its old merchant and key.
 *  - Groups follow the row: the new merchant text joins whichever group the old text was in. If one new text would
 *    land in two different groups, those rows are left as they are and reported, so no answer is ever overwritten.
 *  - Rules match on the description, so they are not touched. Category, frequency, purpose, account stay as stored.
 */
import { aiKeyFor, counterpartyOf, incomeKindOf, displayNameOf, AI_MERCHANT_PROMPT } from "./aiMerchant.js";

/** Rows that still need a name, grouped by identical description. Skips rows already on AI names. */
export function descriptionsToName(transactions) {
  const by = new Map();
  for (const t of transactions || []) {
    if (t.aiRegime) continue;
    const d = String(t.description || "").trim();
    if (!d) continue;
    if (!by.has(d)) by.set(d, []);
    by.get(d).push(t.id);
  }
  return [...by.entries()].map(([description, ids]) => ({ description, ids }));
}

export function batchesOf(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** The text sent for one batch. Descriptions only. */
export function batchPrompt(descriptions) {
  return [
    "You are reading bank and card transaction descriptions. For each numbered description, return aiMerchant, counterpartyType, incomeKind and displayName.",
    ...AI_MERCHANT_PROMPT,
    "Return a JSON array with one object per description: {\"i\": <the number>, \"aiMerchant\": <name or null>, \"counterpartyType\": \"merchant\"|\"person\"|\"unclear\", \"incomeKind\": \"dividend\"|\"interest\"|\"other\"|null, \"displayName\": <name or null>}.",
    "Descriptions:",
    ...descriptions.map((d, i) => `${i + 1}. ${d}`),
  ].join("\n");
}

/** Gemini's array -> { description: {aiMerchant, counterpartyType} }, ignoring numbers that do not exist. */
export function readBatchAnswer(descriptions, answer) {
  const out = {};
  for (const r of Array.isArray(answer) ? answer : []) {
    const d = descriptions[Number(r && r.i) - 1];
    if (d === undefined) continue;
    const name = r.aiMerchant == null ? null : String(r.aiMerchant).trim() || null;
    const kind = incomeKindOf(r.incomeKind), shown = displayNameOf(r.displayName, name ? aiKeyFor(name, d) : null);
    out[d] = { aiMerchant: name, counterpartyType: counterpartyOf(r.counterpartyType), ...(kind ? { incomeKind: kind } : {}), ...(shown ? { displayName: shown } : {}) };
  }
  return out;
}

/**
 * What applying the names would do.
 * deps.displayName(key) is the same readable-name function used at import.
 * names: { [description]: {aiMerchant, counterpartyType} }
 */
export function buildMigrationPlan(transactions, merchantAliases, names, deps) {
  const groupOf = new Map();
  for (const g of merchantAliases || []) for (const v of g.variants || []) groupOf.set(v, g.id);
  const oldOf = (t) => t.merchant || t.description;
  const todo = (transactions || []).filter((t) => !t.aiRegime);
  // first pass: proposed new merchant text per row
  const proposed = todo.map((t) => {
    const n = names[String(t.description || "").trim()] || {};
    const key = n.aiMerchant ? aiKeyFor(n.aiMerchant, t.description) : null;
    return { t, n, key, merchant: key ? deps.displayName(key) : oldOf(t) };
  });
  // which groups would each new merchant text end up in?
  const groupsFor = new Map();
  const add = (m, g) => { if (!groupsFor.has(m)) groupsFor.set(m, new Set()); groupsFor.get(m).add(g); };
  for (const p of proposed) {
    if (!p.key) continue;
    const g = groupOf.get(oldOf(p.t)); if (g) add(p.merchant, g);
    const own = groupOf.get(p.merchant); if (own) add(p.merchant, own);
  }
  const blocked = new Set([...groupsFor.entries()].filter(([, s]) => s.size > 1).map(([m]) => m));
  const patches = {}; const aliasAdds = {};
  const merges = new Map(); const splits = new Map(); const conflicts = [];
  let renamed = 0, unchanged = 0, noName = 0;
  for (const p of proposed) {
    const { t, n, key } = p;
    const base = { aiRegime: true, matchKeyId: null, remarkKeyId: null, ...(n.aiMerchant ? { aiMerchant: n.aiMerchant } : {}), ...(n.counterpartyType ? { counterpartyType: n.counterpartyType } : {}), ...(n.incomeKind ? { aiIncomeKind: n.incomeKind } : {}), ...(n.displayName ? { aiDisplayName: n.displayName } : {}) };
    if (!key) { patches[t.id] = base; noName++; continue; }
    if (blocked.has(p.merchant)) { patches[t.id] = base; conflicts.push({ id: t.id, from: oldOf(t), to: p.merchant, groups: [...groupsFor.get(p.merchant)] }); continue; }
    patches[t.id] = { ...base, aiKey: key, merchant: p.merchant };
    const g = groupOf.get(oldOf(t));
    if (g && p.merchant !== oldOf(t)) (aliasAdds[g] = aliasAdds[g] || new Set()).add(p.merchant);
    if (p.merchant === oldOf(t)) unchanged++; else renamed++;
    if (!merges.has(p.merchant)) merges.set(p.merchant, new Set()); merges.get(p.merchant).add(oldOf(t));
    if (!splits.has(oldOf(t))) splits.set(oldOf(t), new Set()); splits.get(oldOf(t)).add(p.merchant);
  }
  const multi = (m, minus) => [...m.entries()].filter(([k, s]) => s.size > 1 || (s.size === 1 && false)).map(([k, s]) => ({ name: k, others: [...s] }));
  return {
    patches,
    aliasAdds: Object.fromEntries(Object.entries(aliasAdds).map(([g, s]) => [g, [...s]])),
    summary: {
      rows: todo.length, renamed, unchanged, noName, conflicts: conflicts.length,
      merges: multi(merges).map((x) => ({ to: x.name, from: x.others })),
      splits: multi(splits).map((x) => ({ from: x.name, to: x.others })),
    },
    conflicts,
  };
}
