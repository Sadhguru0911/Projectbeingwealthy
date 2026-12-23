/**
 * The way back: from the model to the lists the screens read today (backlog 352,
 * version 2 step V5.1), and the residue that makes the way back exact.
 *
 * V5 moves the app onto the model one step at a time. While the screens still read
 * the old lists (transactions, rules, accounts with their upload and balance
 * histories, holding snapshots, goals, groups), the lists are worked out from the
 * store, so there is one source of truth and the store is what gets saved.
 *
 * Two functions do the work and they are checked against each other:
 *
 *   attachResidue(store, data)  walks the old lists beside the store an import made
 *                               from them, and records on each model record every
 *                               field the model does not reproduce (see residue.js).
 *   projectData(store)          builds the old lists from the model's own fields,
 *                               laying each record's residue over the top.
 *
 * Because the residue is worked out by comparing the original with what the model
 * alone gives back, `projectData(attachResidue(import(data)))` equals `data` by
 * construction, whatever the data holds. That is the invariant the tests check, and
 * the residue's contents are the honest list of what the model does not describe yet.
 *
 * Where a record is one thing to the model and two things to the old lists, there
 * are named slots rather than one: a document carries `legacyUpload` (the upload
 * entry on its account) and `legacySnapshot` (the holdings snapshot of the same
 * file); a position carries `legacyReading` (the account's balance-history entry).
 * The slot's presence says the old list had that record; its content is the residue.
 *
 * Records the model refuses, and old records that cannot be matched to a model
 * record, are kept whole in `store.held`, under the old list's own name, and come
 * back out at the end of that list. Nothing is dropped.
 *
 * All of this is scaffolding. It is deleted at V5.9, after the code that reads the
 * old fields has gone. A step that moves a field into the model must take it out of
 * the residue first, or the old value would show through.
 */

import { fingerprint, isDay, holdingKey, GOAL_EXTRA_FIELDS } from "./schema.js";
import { unwrapOwners, SELF_ID } from "./owners.js";
import { profileAnswersOf } from "./people.js";
import { positionId } from "./store.js";
import { residueOf, restore, deepEqual, deepEqualLoose } from "./residue.js";

const OLD_DIRECTION = { out: "debit", in: "credit" };
const OLD_RULE_SOURCE = { typed: "user", learned: "learned" };
/** Kinds the importer works out itself, so the old record never carried them. */
const DERIVED_KINDS = new Set(["statement", "snapshot", "document", "unknown"]);

/** The old lists the model describes. Every other top-level key of a backup's data
 *  is not an entity yet and is kept whole in `store.app`. */
export const ENTITY_LISTS = ["transactions", "rules", "accounts", "merchantAliases", "holdingSnapshots", "goals"];

const clean = (o) => { for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k]; return o; };
const day = (v) => (isDay(v) ? v : undefined);

/** The id an upload entry becomes. One definition, used by the importer and here. */
export function docIdOfUpload(accountId, u) {
  return u.batchId || u.snapshotId || fingerprint("doc", accountId, u.fileName || "", String(u.importedAt || ""));
}
export function docIdOfSnapshot(snap, asOf) {
  return snap.batchId || snap.id || fingerprint("doc", snap.accountId, asOf);
}
export function instrumentIdOfHolding(h) {
  // A brokerage statement prints a ticker and no ISIN (V5.7 step 8): the ticker identifies the line, so a reworded name does not make a second instrument.
  if (!h.isin && typeof h.ticker === "string" && h.ticker.trim()) return fingerprint("instrument", "ticker:" + h.ticker.trim().toUpperCase());
  return h.isin || fingerprint("instrument", h.name || "", h.amc || "");
}

/* ------------------------------------------------------------------ */
/* One record at a time: what the model's own fields give back          */
/* ------------------------------------------------------------------ */

export function oldTransaction(e) {
  const c = e.classification || {};
  return clean({
    id: e.id, accountId: e.accountId, importBatchId: e.documentId, date: e.date,
    description: e.description, merchant: e.counterparty, amount: e.amount, direction: OLD_DIRECTION[e.direction],
    category: c.category, subCategory: c.subCategory, group: c.group, control: c.control, necessity: c.necessity,
    frequency: c.frequency, frequencyClass: c.frequencyClass, purpose: c.purpose, linkedAccountId: c.linkedAccountId,
    matchedRuleId: e.ruleId, aiKey: e.merchantId, handEdited: e.handEdited,
    parts: e.parts, counterpartyType: e.counterpartyType,
    merchantLocked: e.merchantLocked, noLinkedAccount: e.noLinkedAccount,
    transferDismissed: e.transferDismissed, pendingAccountName: e.pendingAccountName,
    emiPeriod: e.emiPeriod, emiTieAuto: e.emiTieAuto, adjustmentId: e.adjustmentId, adjustmentDeclined: e.adjustmentDeclined,
  });
}

export function oldRule(r) {
  const c = r.classification || {};
  return clean({
    id: r.id, pattern: r.pattern, scope: r.scope === "remark" ? "remark" : undefined,
    source: OLD_RULE_SOURCE[r.source], priority: r.priority, createdAt: r.createdAt, matchId: r.matchId,
    category: c.category, subCategory: c.subCategory, group: c.group, control: c.control, necessity: c.necessity,
    frequency: c.frequency, frequencyClass: c.frequencyClass, purpose: c.purpose, linkedAccountId: c.linkedAccountId,
  });
}

export function oldGroup(g) {
  return clean({ id: g.id, canonical: g.name, variants: g.members, type: g.kind });
}

export function oldGoal(g, allocations) {
  return clean({
    id: g.id, name: g.name, type: g.goalType, costToday: g.targetAmount, targetDate: g.targetDate,
    inflationRate: g.inflationRate, returnRate: g.returnRate, emergencyMonths: g.emergencyMonths, costIsEstimate: g.costIsEstimate,
    yearsToGoal: g.yearsToGoal, sipPlannedMonthly: g.sipPlannedMonthly, sipStartDate: g.sipStartDate,
    reserveMonthly: g.reserveMonthly, reserveAlready: g.reserveAlready, manualLumpsumAllocation: g.manualLumpsumAllocation,
    assignedInstrumentKeys: allocations && allocations.length ? allocations.map((a) => a.accountId) : undefined,
    assignedShares: allocations && allocations.some((a) => typeof a.share === "number") ? Object.fromEntries(allocations.filter((a) => typeof a.share === "number").map((a) => [a.accountId, a.share])) : undefined,
    // A4: the goal's own defined fields, shown to the screens when present. The owner is shown only when it is not the person themselves, so a book without other owners reads exactly as before.
    ...goalExtrasOut(g),
  });
}

function goalExtrasOut(g) {
  const out = {};
  for (const k of GOAL_EXTRA_FIELDS) if (g[k] !== undefined && !(k === "ownerId" && g[k] === SELF_ID)) out[k] = g[k];
  return out;
}

/** An upload entry: the document, and what its coverage says about the period. */
export function oldUpload(doc, cov) {
  const claimed = cov && cov.spanSource === "claimed";
  return clean({
    batchId: doc.id, fileName: doc.fileName, kind: DERIVED_KINDS.has(doc.kind) ? undefined : doc.kind,
    importedAt: doc.importedAtMs != null ? doc.importedAtMs : doc.importedAt,
    periodStart: cov ? cov.observedFrom : undefined, periodEnd: cov ? cov.observedTo : undefined,
    statementDate: cov ? cov.statementDate : undefined, transactionCount: cov ? cov.transactionCount : undefined,
    extractedPeriodStart: claimed ? cov.claimedFrom : undefined, extractedPeriodEnd: claimed ? cov.claimedTo : undefined,
  });
}

export function oldBalanceReading(p) {
  return clean({ date: p.asOf, balance: p.value, importBatchId: p.documentId, state: p.state });
}

export function oldHoldingElement(pos, holding, instrument) {
  return clean({
    name: instrument && instrument.name, isin: instrument && instrument.isin, amc: instrument && instrument.fundHouse,
    sectorOrCategory: instrument && instrument.sectorOrCategory, folioNumber: holding && holding.folio,
    status: holding && holding.status === "closed" ? "Closed" : undefined,
    currentValue: pos.value, units: pos.units, investedValue: pos.investedValue,
  });
}

/* ------------------------------------------------------------------ */
/* Indexes over a store                                                 */
/* ------------------------------------------------------------------ */

function indexStore(store) {
  const ix = { docsByAccount: {}, coverageByDoc: {}, readingsByAccount: {}, policiesByAccount: {}, positionsByDoc: {}, allocationsByGoal: {}, snapshotDocs: [] };
  for (const d of Object.values(store.documents || {})) {
    if (d.legacyUpload) (ix.docsByAccount[d.accountId] = ix.docsByAccount[d.accountId] || []).push(d);
    if (d.legacySnapshot) ix.snapshotDocs.push(d);
  }
  ix.snapshotDocs.sort((a, b) => a.legacySnapshot.__seq - b.legacySnapshot.__seq);
  for (const c of Object.values(store.coverage || {})) if (c.documentId) ix.coverageByDoc[c.documentId] = c;
  for (const p of Object.values(store.positions || {})) {
    if (p.legacyReading) (ix.readingsByAccount[p.accountId] = ix.readingsByAccount[p.accountId] || []).push(p);
    if (p.documentId) (ix.positionsByDoc[p.documentId] = ix.positionsByDoc[p.documentId] || []).push(p);
  }
  for (const p of Object.values(store.policies || {})) (ix.policiesByAccount[p.accountId] = ix.policiesByAccount[p.accountId] || []).push(p);
  for (const a of Object.values(store.allocations || {})) (ix.allocationsByGoal[a.goalId] = ix.allocationsByGoal[a.goalId] || []).push(a);
  return ix;
}

/** An account as the model alone gives it back, nested histories included, before
 *  the account's own residue is laid over. */
function accountBase(store, ix, a) {
  const inst = a.institutionId && store.institutions ? store.institutions[a.institutionId] : null;
  const uploads = (ix.docsByAccount[a.id] || []).map((d) => restore(oldUpload(d, ix.coverageByDoc[d.id]), d.legacyUpload));
  const readings = (ix.readingsByAccount[a.id] || []).map((p) => restore(oldBalanceReading(p), p.legacyReading));
  const pol = (ix.policiesByAccount[a.id] || [])[0];
  return clean({
    id: a.id, institution: inst ? inst.name : undefined, nickname: a.nickname, type: a.type,
    status: a.status === "closed" ? "closed" : undefined, closedOn: a.closedOn,
    identifiers: a.identifiers, coHolderNames: a.coHolderNames,
    uploadHistory: uploads.length ? uploads : undefined,
    balanceHistory: readings.length ? readings : undefined,
    policy: pol ? pol.raw : undefined,
  });
}

function snapshotBase(store, ix, d) {
  const here = (ix.positionsByDoc[d.id] || []).filter((p) => p.accountId === d.accountId);
  const total = here.find((p) => !p.holdingId && !p.legacyReading);
  const reads = here.filter((p) => p.holdingId && p.legacy);
  const first = total || reads[0];
  const holdings = reads.map((p) => {
    const h = store.holdings[p.holdingId];
    return restore(oldHoldingElement(p, h, h && store.instruments[h.instrumentId]), p.legacy);
  });
  return clean({
    accountId: d.accountId, batchId: d.id, asOfDate: first ? first.asOf : undefined,
    totalCurrentValue: total ? total.value : undefined, totalInvestedValue: total ? total.investedValue : undefined,
    holdings: holdings.length ? holdings : undefined,
  });
}

const stripSeq = (legacy) => { const { __seq, ...rest } = legacy; return rest; };

/* ------------------------------------------------------------------ */
/* The way back                                                         */
/* ------------------------------------------------------------------ */

/* Each list on its own, so a screen that reads one list is not rebuilt when another
 * changes. Records that are one model record to one old record are remembered by the
 * model record, so an unchanged transaction comes back as the very same object and
 * nothing downstream sees it as new. */
const memo = { events: new WeakMap(), rules: new WeakMap(), groups: new WeakMap() };
function remembered(kind, m, build) {
  let o = memo[kind].get(m);
  if (!o) { o = build(); memo[kind].set(m, o); }
  return o;
}
/** Tell the projection that this old record is what the model record gives back, so it
 *  returns that very object. Used by the write-through, which holds the record the
 *  screen just made. */
export function seedProjection(kind, model, old) { memo[kind].set(model, old); }

/* A list is also remembered by its collection, so asking twice of the same store gives
 * the same array: a screen that hands back the list it was given has changed nothing. */
const listCache = new WeakMap();
function cachedList(coll, held, build) {
  if (!coll || typeof coll !== "object") return build();
  const hit = listCache.get(coll);
  if (hit && hit.held === held) return hit.arr;
  const arr = build();
  listCache.set(coll, { held, arr });
  return arr;
}

export function projectTransactions(store) {
  const held = (store.held || {}).transactions;
  return cachedList(store.events, held, () => [...Object.values(store.events || {}).map((e) => remembered("events", e, () => restore(oldTransaction(e), e.legacy))), ...(held || [])]);
}
export function projectRules(store) {
  const held = (store.held || {}).rules;
  return cachedList(store.rules, held, () => [...Object.values(store.rules || {}).map((r) => remembered("rules", r, () => restore(oldRule(r), r.legacy))), ...(held || [])]);
}
export function projectGroups(store) {
  const held = (store.held || {}).merchantAliases;
  return cachedList(store.groups, held, () => [...Object.values(store.groups || {}).map((g) => remembered("groups", g, () => restore(oldGroup(g), g.legacy))), ...(held || [])]);
}
export function projectGoals(store) {
  const ix = { allocationsByGoal: {} };
  for (const a of Object.values(store.allocations || {})) (ix.allocationsByGoal[a.goalId] = ix.allocationsByGoal[a.goalId] || []).push(a);
  return [...Object.values(store.goals || {}).map((g) => restore(oldGoal(g, ix.allocationsByGoal[g.id]), g.legacy)), ...((store.held || {}).goals || [])];
}
export function projectAccounts(store) {
  const ix = indexStore(store);
  return [...Object.values(store.accounts || {}).map((a) => restore(accountBase(store, ix, a), a.legacy)), ...((store.held || {}).accounts || [])];
}
export function projectSnapshots(store) {
  const ix = indexStore(store);
  return [...ix.snapshotDocs.map((d) => restore(snapshotBase(store, ix, d), stripSeq(d.legacySnapshot))), ...((store.held || {}).holdingSnapshots || [])];
}

/** Keep the previous object for every record that has not changed, so a list rebuilt
 *  from several collections hands the screens the same records it did before. */
export function stabilizeList(prev, next) {
  if (!prev || !prev.length) return next;
  const before = new Map();
  for (const r of prev) if (r && r.id != null) before.set(r.id, r);
  let same = prev.length === next.length;
  const out = next.map((r, i) => {
    const p = r && r.id != null ? before.get(r.id) : undefined;
    const keep = p && deepEqual(p, r) ? p : r;
    if (keep !== prev[i]) same = false;
    return keep;
  });
  return same ? prev : out;
}

/** The lists the screens read, built from the store. This is the `data` section of a
 *  version 1 backup: every list, and every setting kept in `app`. */
export function projectData(store) {
  const out = {
    transactions: projectTransactions(store), rules: projectRules(store), accounts: projectAccounts(store),
    merchantAliases: projectGroups(store), holdingSnapshots: projectSnapshots(store), goals: projectGoals(store),
  };
  for (const [k, v] of Object.entries(unwrapOwners(store.app) || {})) out[k] = v; // the settings held per owner come out as the one person's value, the shape the screens and a version 1 backup read
  if (store.app && store.app.profileQA !== undefined) out.profileQA = profileAnswersOf(store, SELF_ID, out.profileQA); // the family and names are people in the book; the old shape has them as answers
  for (const [k, list] of Object.entries(store.held || {})) if (!ENTITY_LISTS.includes(k)) out[k] = [...(out[k] || []), ...list];
  return out;
}

/* ------------------------------------------------------------------ */
/* The way in: record what the model does not reproduce                 */
/* ------------------------------------------------------------------ */

/**
 * Lay residue and held records onto the store an import made from `data`.
 * Pure. Returns a new store; the one passed in is untouched.
 */
export function attachResidue(store, data) {
  let s = { ...store };
  const held = {};
  const hold = (list, rec) => { (held[list] = held[list] || []).push(rec); };

  /* Non-entity state is kept whole. */
  const app = {};
  for (const k of Object.keys(data)) if (!ENTITY_LISTS.includes(k)) app[k] = data[k];
  s.app = { ...s.app, ...app };

  /* 1:1 lists. When an id appears twice only the last record reached the store, so
   * the earlier ones are held; a record the store does not have is held. */
  const oneToOne = (list, collection, project) => {
    const recs = data[list] || [];
    const last = {};
    recs.forEach((r, i) => { if (r && r.id != null) last[r.id] = i; });
    const next = { ...s[collection] };
    recs.forEach((r, i) => {
      const m = r && r.id != null && last[r.id] === i ? next[r.id] : undefined;
      if (!m) { hold(list, r); return; }
      const legacy = residueOf(r, project(m));
      next[r.id] = legacy ? { ...m, legacy } : m;
    });
    s[collection] = next;
  };

  /* Documents: the upload entries of each account. */
  const docs = { ...s.documents };
  const ix0 = indexStore(s);
  for (const a of data.accounts || []) {
    for (const u of a.uploadHistory || []) {
      const id = docIdOfUpload(a.id, u);
      const doc = docs[id];
      if (!doc || doc.accountId !== a.id) continue;
      docs[id] = { ...doc, legacyUpload: residueOf(u, oldUpload(doc, ix0.coverageByDoc[id])) || {} };
    }
  }
  s.documents = docs;

  /* Positions: the account's balance-history entries. */
  const positions = { ...s.positions };
  for (const a of data.accounts || []) {
    for (const h of a.balanceHistory || []) {
      const asOf = day(h.asOfDate) || day(h.date);
      if (!asOf || typeof h.balance !== "number") continue;
      const id = positionId({ accountId: a.id, asOf, documentId: h.importBatchId, sourceType: h.importBatchId ? "document" : "typed" });
      const p = positions[id];
      if (!p || p.holdingId) continue;
      positions[id] = { ...p, legacyReading: residueOf(h, oldBalanceReading(p)) || {} };
    }
  }

  /* Holdings: each element beside the reading it became. */
  const snapshots = data.holdingSnapshots || [];
  const plan = [];
  snapshots.forEach((snap, i) => {
    const asOf = day(snap.asOfDate);
    const docId = asOf ? docIdOfSnapshot(snap, asOf) : null;
    const doc = docId ? s.documents[docId] : null;
    if (!doc || doc.accountId !== snap.accountId) { hold("holdingSnapshots", snap); return; }
    for (const h of snap.holdings || []) {
      const instrumentId = instrumentIdOfHolding(h);
      const holdingId = holdingKey(snap.accountId, instrumentId, h.folioNumber || undefined);
      const pid = positionId({ accountId: snap.accountId, holdingId, asOf, documentId: docId, sourceType: "document" });
      const p = positions[pid];
      const holding = s.holdings[holdingId];
      if (!p || !holding) continue;
      positions[pid] = { ...p, legacy: residueOf(h, oldHoldingElement(p, holding, s.instruments[holding.instrumentId])) || {} };
    }
    plan.push({ snap, doc, i });
  });
  s.positions = positions;

  /* Snapshots: whatever the elements and totals do not reproduce. */
  const ix1 = indexStore(s);
  const docs2 = { ...s.documents };
  for (const { snap, doc, i } of plan) {
    const legacy = residueOf(snap, snapshotBase(s, ix1, { ...doc, legacySnapshot: { __seq: i } })) || {};
    docs2[doc.id] = { ...docs2[doc.id], legacySnapshot: { ...legacy, __seq: i } };
  }
  s.documents = docs2;

  /* Accounts last, because their histories are built from the pieces above. */
  const ix2 = indexStore(s);
  const accounts = { ...s.accounts };
  const seenAccount = {};
  for (const a of data.accounts || []) {
    const m = accounts[a.id];
    if (!m || seenAccount[a.id]) { hold("accounts", a); continue; }
    seenAccount[a.id] = true;
    const legacy = residueOf(a, accountBase(s, ix2, m));
    accounts[a.id] = legacy ? { ...m, legacy } : m;
  }
  s.accounts = accounts;

  oneToOne("transactions", "events", oldTransaction);
  oneToOne("rules", "rules", oldRule);
  oneToOne("merchantAliases", "groups", oldGroup);
  const ixG = indexStore(s);
  oneToOne("goals", "goals", (m) => oldGoal(m, ixG.allocationsByGoal[m.id]));

  s.held = { ...s.held, ...held };
  return s;
}

/** What is still carried in residue, by record kind and key, with counts: the list of
 *  what the model does not describe yet. */
export function residueInventory(store) {
  const counts = {};
  const add = (kind, legacy, skip) => {
    if (!legacy) return;
    for (const k of Object.keys(legacy)) {
      if (k === "__seq" || (skip && skip.includes(k))) continue;
      const key = `${kind}.${k === "__absent" ? "(removed on the way out: " + legacy.__absent.join(", ") + ")" : k}`;
      counts[key] = (counts[key] || 0) + 1;
    }
  };
  for (const e of Object.values(store.events || {})) add("transaction", e.legacy);
  for (const r of Object.values(store.rules || {})) add("rule", r.legacy);
  for (const g of Object.values(store.groups || {})) add("group", g.legacy);
  for (const g of Object.values(store.goals || {})) add("goal", g.legacy);
  for (const a of Object.values(store.accounts || {})) add("account", a.legacy);
  for (const d of Object.values(store.documents || {})) { add("upload", d.legacyUpload); add("snapshot", d.legacySnapshot); }
  for (const p of Object.values(store.positions || {})) { add("balance reading", p.legacyReading); if (p.holdingId) add("holding", p.legacy); }
  for (const [list, recs] of Object.entries(store.held || {})) counts[`held.${list}`] = recs.length;
  return counts;
}

export { deepEqualLoose };
