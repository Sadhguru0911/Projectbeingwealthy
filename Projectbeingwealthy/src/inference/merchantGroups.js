/**
 * V5.3c.2 and V5.3c.3: Level 1 merchant groups (RULE_MATCH_MODEL.md sections 7 item 3, 12 and 14.3; backlog 489, 476).
 *
 * One merchant or person can reach the app under several names (`Zerodha Broking`, `Zerodha Broking Ltd`, `Rainmatter Technology`). A merchant group says
 * "these names are the same merchant or person". It is the first level; the spending group (Eating Out, Grocery) is the second and is not touched here:
 * a merchant group never decides Sub Category 2, and a name can be in a spending group and a merchant group at the same time.
 *
 *   links = { groups: [{ id, name, members: [merchant names], createdAt }], notSame: ["a|b", ...], later: { "<set key>": rowCountWhenAsked }, shortNames: { "<library id>|<pattern>": "yes" | "no" } }
 *   (`fundLinks` is the answers to the "same fund?" card for holdings, `{ sameAs: { "<account>|<new key>": "<old key>" }, notSame: { "<account>|<old key>|<new key>": "no" }, charges: { "<account>|<old date>|<new date>": "yes" | "no" } }`, see fundNames.js and unitCharges.js;
 *    `shortNames` is the answers to the two-letter name card, see shortNames.js; `printedKeys` is the answers to the printed-name card, `{ "<old key>|<new key>": "yes" | "no" }`, see printedNames.js)
 *
 * Members are the merchant names the rows carry (the same names the spending groups hold), so a group follows its rows by name.
 * A row in a group carries `merchantGroupId` (written by `healMerchantGroupLinks`, like `matchedRuleId`), and the recurring pile key reads it.
 *
 * The app asks, one card per set of names: "Are these the same merchant or person?" The triggers (decided 12 Nov):
 *   library  two of the person's names read as the same entry of the merchant library
 *   account  two names whose payments are linked to the same account
 *   similar  names that look alike once the bank's noise words are taken out (the near-duplicate finder)
 * "No, different" is remembered and never asked again; "Later" hides the card until the set has new payments.
 *
 * Pure. The library lookup, the noise-word reader and the formatters are passed in.
 */
import { libraryEntryId } from "./libraryRules.js";
import { keyOfRow } from "../model/matchOf.js";

export const emptyLinks = () => ({ groups: [], notSame: [], later: {}, shortNames: {}, printedKeys: {}, fundLinks: { sameAs: {}, notSame: {}, charges: {} } });
export const normalizeLinks = (x) => ({ groups: Array.isArray(x && x.groups) ? x.groups : [], notSame: Array.isArray(x && x.notSame) ? x.notSame : [], later: x && x.later && typeof x.later === "object" ? x.later : {}, shortNames: x && x.shortNames && typeof x.shortNames === "object" ? x.shortNames : {}, printedKeys: x && x.printedKeys && typeof x.printedKeys === "object" ? x.printedKeys : {}, fundLinks: { sameAs: x && x.fundLinks && x.fundLinks.sameAs && typeof x.fundLinks.sameAs === "object" ? x.fundLinks.sameAs : {}, notSame: x && x.fundLinks && x.fundLinks.notSame && typeof x.fundLinks.notSame === "object" ? x.fundLinks.notSame : {}, charges: x && x.fundLinks && x.fundLinks.charges && typeof x.fundLinks.charges === "object" ? x.fundLinks.charges : {} } });

const lc = (s) => String(s || "").trim().toLowerCase();
const slug = (s) => lc(s).replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
export const pairKey = (a, b) => [lc(a), lc(b)].sort().join("|");
export const setKeyOf = (names) => [...new Set(names.map(lc))].sort().join("||");
const nameOf = (t) => t.merchant || t.description;
const isFamily = (entry) => /generic|kirana|local\/regional|\bbill\b.*\bkeyword\b/i.test(String(entry.merchant || ""));

/** The group a name belongs to, or null. */
export const groupOfName = (links, name) => (links.groups || []).find((g) => g.members.some((m) => lc(m) === lc(name))) || null;

/** Per name: how many payments, the total, the last date, the rows, and the filings those rows carry. */
function statsByName(transactions) {
  const by = new Map();
  for (const t of transactions) {
    const n = nameOf(t); if (!n) continue;
    if (!by.has(n)) by.set(n, { name: n, rows: [], total: 0, last: "" });
    const s = by.get(n); s.rows.push(t); s.total += Math.abs(t.amount || 0); if (t.date > s.last) s.last = t.date;
  }
  return by;
}

/** Sets of names that look like one merchant, with the reason, by the three triggers. Names already in one group, and pairs the person said are different, are left out. */
export function candidateSets(transactions, links, deps) {
  const stats = statsByName(transactions);
  const notSame = new Set(links.notSame || []);
  const apart = (a, b) => notSame.has(pairKey(a, b));
  const found = []; // [{ names, trigger, why }]
  // library: two names reach the same library entry (identity only: the entry's classification is not needed, so a Low one counts)
  const byEntry = new Map();
  for (const s of stats.values()) {
    const sample = s.rows[0];
    const entry = deps.findLibrary ? deps.findLibrary(keyOfRow(sample) || s.name, sample.direction) : null;
    if (!entry || isFamily(entry)) continue;
    const id = libraryEntryId(entry);
    if (!byEntry.has(id)) byEntry.set(id, { entry, names: [] });
    byEntry.get(id).names.push(s.name);
  }
  for (const { entry, names } of byEntry.values()) if (names.length > 1) found.push({ names, trigger: "library", why: "Both read as " + entry.merchant + " in the merchant library.", suggest: entry.merchant });
  // account: names whose payments are linked to the same account
  const byAccount = new Map();
  for (const s of stats.values()) for (const t of s.rows) if (t.linkedAccountId) { if (!byAccount.has(t.linkedAccountId)) byAccount.set(t.linkedAccountId, new Set()); byAccount.get(t.linkedAccountId).add(s.name); }
  for (const [accountId, names] of byAccount) if (names.size > 1) {
    const acct = (deps.accounts || []).find((a) => a.id === accountId);
    found.push({ names: [...names], trigger: "account", why: "Both are linked to " + (acct ? acct.nickname : "the same account") + ".", suggest: acct ? acct.nickname : null });
  }
  // similar: the near-duplicate finder (names that share a core once noise words are removed)
  if (deps.core) {
    const byCore = new Map();
    for (const s of stats.values()) { const c = deps.core(s.name) || s.name; if (!byCore.has(c)) byCore.set(c, []); byCore.get(c).push(s.name); }
    for (const [core, names] of byCore) if (names.length > 1) found.push({ names, trigger: "similar", why: "The names look alike.", suggest: deps.title ? deps.title(core) : core });
  }
  // one set per name: sets that share a name are joined (a name is in at most one card); the reasons are kept
  const parent = new Map(); const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const add = (x) => { if (!parent.has(x)) parent.set(x, x); };
  found.forEach((f) => f.names.forEach((n) => { add(n); parent.set(find(n), find(f.names[0])); }));
  const sets = new Map();
  found.forEach((f) => { const r = find(f.names[0]); if (!sets.has(r)) sets.set(r, { names: new Set(), reasons: [] }); const s = sets.get(r); f.names.forEach((n) => s.names.add(n)); s.reasons.push(f); });
  const out = [];
  for (const s of sets.values()) {
    let names = [...s.names];
    // names that are already together in a group count as one; a set is only worth asking about while it holds two names that are not in one group yet
    const groupIds = new Set(names.map((n) => { const g = groupOfName(links, n); return g ? g.id : "name:" + lc(n); }));
    if (groupIds.size < 2) continue;
    // never join two names the person said are different
    const pairs = []; for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) pairs.push([names[i], names[j]]);
    if (pairs.some(([a, b]) => apart(a, b))) continue;
    out.push({ names, trigger: s.reasons[0].trigger, why: s.reasons.map((r) => r.why).filter((w, i, a) => a.indexOf(w) === i).join(" "), suggest: s.reasons.map((r) => r.suggest).find(Boolean) || names[0], stats: names.map((n) => stats.get(n)) });
  }
  return out;
}

// An Expense is filed Necessary / Lifestyle; Sub Category 1 (Salary, Dividend...) stays for the other categories, and the old Household / Personal tag is never shown or copied for an Expense (backlog 617).
const isExpense = (t) => t.category === "Expense";
const tagOf = (t) => (isExpense(t) ? t.necessity : t.subCategory) || "";
const filingKey = (t) => (t.category || "") + "|" + tagOf(t);
const filingLabel = (t) => (t.category || "Not filed") + (tagOf(t) ? " / " + tagOf(t) : "") + (t.frequencyClass ? " · " + t.frequencyClass : "");
const FILING_FIELDS = ["category", "subCategory", "necessity", "frequencyClass", "frequency", "control", "purpose"];
const copiedFields = (ref) => FILING_FIELDS.filter((k) => ref[k] !== undefined && !(k === "subCategory" && isExpense(ref)) && !(k === "necessity" && !isExpense(ref)));

/** The ways the rows of a set are filed, most payments first: [{ label, rows, names, ref }] where `ref` is a row that carries the filing. More than one means the names are filed differently. */
export function filingsOf(rows) {
  const by = new Map();
  for (const t of rows) {
    if (!t.category) continue;
    const k = filingKey(t);
    if (!by.has(k)) by.set(k, { key: k, label: filingLabel(t), rows: 0, names: new Set(), ref: t });
    const f = by.get(k); f.rows++; f.names.add(nameOf(t));
  }
  return [...by.values()].sort((a, b) => b.rows - a.rows).map((f) => ({ key: f.key, label: f.label, rows: f.rows, names: [...f.names], ref: f.ref }));
}

/** The choices a combine card offers for how to file every name, when the names are filed differently. Each carries the fields to copy. */
export function filingChoices(rows) {
  const f = filingsOf(rows);
  if (f.length < 2) return [];
  return f.map((x) => ({ key: x.key, label: x.label, rows: x.rows, names: x.names, fields: Object.fromEntries(copiedFields(x.ref).map((k) => [k, x.ref[k]])) }));
}

/**
 * One card per set of names that may be the same merchant or person, biggest first (payments, then spend).
 * deps: { findLibrary(name, direction) -> entry | null, core(name), title(core), accounts, fmtDate(iso), fmtMoney(n) }
 */
export function buildCombineCards(transactions, links0, deps) {
  const links = normalizeLinks(links0);
  const sets = candidateSets(transactions, links, deps);
  const cards = [];
  for (const s of sets) {
    const rows = s.stats.flatMap((x) => x.rows).sort((a, b) => (a.date < b.date ? 1 : -1));
    const setKey = setKeyOf(s.names);
    const asked = links.later[setKey];
    if (asked !== undefined && rows.length <= asked) continue; // "Later": back when the set has new payments
    const total = rows.reduce((n, t) => n + Math.abs(t.amount || 0), 0);
    const names = s.stats.map((x) => ({ name: x.name, rows: x.rows.length, total: x.total, totalText: deps.fmtMoney(x.total), last: x.last, lastText: deps.fmtDate(x.last) })).sort((a, b) => b.rows - a.rows);
    cards.push({
      key: "merge:" + setKey, merge: true, setKey, name: names.map((x) => x.name).slice(0, 2).join(" + ") + (names.length > 2 ? " + " + (names.length - 2) + " more" : ""),
      memberNames: names.map((x) => x.name), names, trigger: s.trigger, why: s.why, suggestName: s.suggest,
      meta: names.length + " names · " + rows.length + " payments · " + deps.fmtMoney(total) + " · last " + deps.fmtDate(rows[0].date),
      samples: rows.slice(0, 3).map((t) => ({ id: t.id, date: deps.fmtDate(t.date), text: nameOf(t) + " · " + String(t.description || "").replace(/\s+/g, " ").slice(0, 70), amount: t.amount, signed: (t.direction === "credit" ? "+" : "") + deps.fmtMoney(t.amount) })),
      more: Math.max(0, rows.length - 3), txnIds: rows.map((t) => t.id), total, rowCount: rows.length,
      ask: "Are these the same merchant or person?", filingChoices: filingChoices(rows), choices: ["Yes, same", "No, different", "Later"],
    });
  }
  return cards.sort((a, b) => b.rowCount - a.rowCount || b.total - a.total);
}

/** How many more sets of names may be the same once `imported` rows are added to the book (for the note after an import). Never negative. */
export function newCombineSets(transactions, imported, links0, deps) {
  return Math.max(0, buildCombineCards([...transactions, ...imported], links0, deps).length - buildCombineCards(transactions, links0, deps).length);
}

/** "Yes, same": the names become one group (joining a group one of them is already in). */
export function combineNames(links0, names, groupName, now) {
  const links = normalizeLinks(links0);
  const inGroups = new Set(names.map((n) => groupOfName(links, n)).filter(Boolean).map((g) => g.id));
  const all = new Set(names);
  (links.groups || []).filter((g) => inGroups.has(g.id)).forEach((g) => g.members.forEach((m) => all.add(m)));
  const keep = (links.groups || []).filter((g) => !inGroups.has(g.id));
  const prior = (links.groups || []).find((g) => inGroups.has(g.id));
  const clean = String(groupName || "").replace(/\s+/g, " ").trim() || (prior && prior.name) || names[0];
  const id = prior ? prior.id : "mg_" + slug(clean) + (keep.some((g) => g.id === "mg_" + slug(clean)) ? "_" + (keep.length + 1) : "");
  const group = { id, name: clean, members: [...all], createdAt: (prior && prior.createdAt) || now || new Date().toISOString() };
  return { ...links, groups: [...keep, group] };
}

/** "No, different": every pair in the set is remembered as different and never asked about again. */
export function keepApart(links0, names) {
  const links = normalizeLinks(links0), next = new Set(links.notSame);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) next.add(pairKey(names[i], names[j]));
  return { ...links, notSame: [...next] };
}

/** "Later": the card stays away until the set holds more payments than it did now. */
export function askLater(links0, setKey, rowCount) { const links = normalizeLinks(links0); return { ...links, later: { ...links.later, [setKey]: rowCount } }; }

/** A group the person ungroups, or a name taken out of it; a group left with fewer than two names is dropped. */
export function removeFromGroup(links0, groupId, name) {
  const links = normalizeLinks(links0);
  const groups = links.groups.map((g) => (g.id === groupId ? { ...g, members: g.members.filter((m) => lc(m) !== lc(name)) } : g)).filter((g) => g.members.length > 1);
  return { ...links, groups };
}

/**
 * Writes `merchantGroupId` on the rows of each group's names, and takes it off rows whose name is no longer in a group. Returns the same list when nothing changes.
 */
export function healMerchantGroupLinks(transactions, links0) {
  const links = normalizeLinks(links0);
  const idOf = new Map(); links.groups.forEach((g) => g.members.forEach((m) => idOf.set(lc(m), g.id)));
  let changed = 0;
  const next = transactions.map((t) => {
    const want = idOf.get(lc(nameOf(t))) || null, has = t.merchantGroupId || null;
    if (want === has) return t;
    changed++;
    if (want) return { ...t, merchantGroupId: want };
    const { merchantGroupId, ...rest } = t; return rest;
  });
  return { transactions: changed ? next : transactions, changed };
}

/**
 * "Edit once": file every row of these names the same way. Rows the person filed by hand keep their own filing. `fields` are the filing fields to copy.
 * Returns { transactions, changed, ruleIds } where ruleIds are the rules the changed rows follow (the caller files them the same way).
 */
export function fileTogether(transactions, names, fields) {
  const set = new Set(names.map(lc)); let changed = 0; const ruleIds = new Set();
  const next = transactions.map((t) => {
    if (!set.has(lc(nameOf(t))) || t.handEdited) return t;
    const patch = {}; for (const k of FILING_FIELDS) if (fields[k] !== undefined && (fields[k] ?? null) !== (t[k] ?? null)) patch[k] = fields[k];
    if (t.matchedRuleId) ruleIds.add(t.matchedRuleId);
    if (!Object.keys(patch).length) return t;
    changed++; return { ...t, ...patch };
  });
  return { transactions: changed ? next : transactions, changed, ruleIds: [...ruleIds] };
}

/** The fields a rule is given when a group is filed together (the rule's own text and source stay). */
export const ruleFilingFields = (fields) => Object.fromEntries(["category", "subCategory", "necessity", "frequencyClass", "frequency", "control", "purpose"].filter((k) => fields[k] !== undefined).map((k) => [k, fields[k]]));

/** Same merchant, different classification: the groups whose rows are filed more than one way (drift), with the ways. */
export function groupDrift(transactions, links0) {
  const links = normalizeLinks(links0), out = [];
  for (const g of links.groups) {
    const members = new Set(g.members.map(lc));
    const rows = transactions.filter((t) => members.has(lc(nameOf(t))));
    const choices = filingChoices(rows);
    if (choices.length > 1) out.push({ group: g, choices, rowCount: rows.length });
  }
  return out.sort((a, b) => b.rowCount - a.rowCount);
}

/** Totals per group: payments, money out and money in, first and last date, and the names. */
export function merchantTotals(transactions, links0) {
  const links = normalizeLinks(links0);
  return links.groups.map((g) => {
    const members = new Set(g.members.map(lc)), rows = transactions.filter((t) => members.has(lc(nameOf(t))));
    const out = rows.filter((t) => t.direction !== "credit").reduce((n, t) => n + Math.abs(t.amount || 0), 0), inn = rows.filter((t) => t.direction === "credit").reduce((n, t) => n + Math.abs(t.amount || 0), 0);
    const dates = rows.map((t) => t.date).sort();
    return { id: g.id, name: g.name, names: g.members, payments: rows.length, out, in: inn, first: dates[0] || null, last: dates[dates.length - 1] || null };
  }).sort((a, b) => b.out + b.in - (a.out + a.in));
}
