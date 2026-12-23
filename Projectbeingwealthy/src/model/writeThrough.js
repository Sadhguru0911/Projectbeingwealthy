/**
 * Writes from the old lists into the store (backlog 352, version 2 step V5.1e).
 *
 * The screens still hand the app a whole new list when something changes (a changed
 * transaction, a deleted rule, a new account). The app keeps one store, so each of
 * those writes lands here, and only the records that actually changed are translated
 * and put into it. The model's own writers (store.js) are still the only thing that
 * validates and stamps a record; this file decides which records to give them.
 *
 *   writeList(store, "transactions", prevList, nextList)
 *
 * `prevList` is what the store projects today (project.js), `nextList` what the screen
 * wants. A record counts as changed when it is not the very object that was projected;
 * the screens copy a record to change it and hand back the others untouched, so the
 * test is exact and costs nothing. A record the model refuses is kept whole in `held`
 * and still comes out in the list.
 *
 * Pure. Never throws on bad input: a list that is not a list is read as empty.
 *
 * Scaffolding, with project.js and residue.js: deleted at V5.9 when the screens read
 * the model directly.
 */

import { importV1Backup } from "./importV1.js";
import { projectTransactions, projectRules, projectGroups, projectGoals, projectAccounts, projectSnapshots, seedProjection } from "./project.js";
import { deepEqual } from "./residue.js";
import { hasImpossibleLink } from "./schema.js";
import { linkRulesToGroups } from "./ruleGroups.js";
import { labelChanges } from "./changeLog.js";

/** The lists that are one model record to one old record. */
const ONE_TO_ONE = {
  transactions: { collection: "events", seed: "events" },
  rules: { collection: "rules", seed: "rules" },
  merchantAliases: { collection: "groups", seed: "groups" },
  goals: { collection: "goals", seed: null },
};

export const PROJECT = { transactions: projectTransactions, rules: projectRules, merchantAliases: projectGroups, goals: projectGoals, accounts: projectAccounts, holdingSnapshots: projectSnapshots };

const asList = (v) => (Array.isArray(v) ? v : []);
const bare = (data, opts) => importV1Backup({ beingWealthyBackup: true, data }, { residue: true, ...opts });

function withHeld(store, list, records) {
  const held = { ...(store.held || {}) };
  if (records.length) held[list] = records; else delete held[list];
  return { ...store, held };
}

/**
 * `opts` is optional. With `opts.now` (a function giving the moment as an ISO string) a change to a transaction's label is
 * written to the change log (changeLog.js, backlog 432); `opts.cause` and `opts.ruleId` say what changed it when the caller knows.
 * Without it nothing is logged, so every caller that does not ask behaves as before.
 */
export function writeList(store, list, prevList, nextInput, opts) {
  const out = writeListCore(store, list, prevList, nextInput);
  if (list === "transactions" && out !== store && opts && typeof opts.now === "function") return withLabelLog(store, out, prevList, nextInput, opts);
  if (out === store || (list !== "rules" && list !== "merchantAliases")) return out;
  // A rule names its group by name; the model also keeps the group's id on the rule (backlog 365), and a rename follows by that id.
  let renames = null;
  if (list === "merchantAliases") {
    const was = new Map(asList(prevList).filter((g) => g && g.id != null).map((g) => [g.id, g.canonical]));
    for (const g of asList(nextInput)) if (g && g.id != null && was.has(g.id) && was.get(g.id) !== g.canonical && g.canonical) (renames = renames || new Map()).set(g.id, g.canonical);
  }
  return linkRulesToGroups(out, renames);
}

/** Add the label changes of this write to the store's log, and drop the log of a row that is gone. */
function withLabelLog(before, after, prevList, nextInput, opts) {
  const events = after.events || {}, log = before.changes || {};
  let changes = log, touched = false;
  const entries = labelChanges(prevList, asList(nextInput), { at: opts.now(), cause: opts.cause, ruleId: opts.ruleId, taken: (id) => id in log })
    .filter((c) => c.eventId in events); // a row the model refused is not in the book, so it has no history
  if (entries.length) { changes = { ...changes }; for (const c of entries) changes[c.id] = c; touched = true; }
  const gone = Object.values(changes).filter((c) => c && !(c.eventId in events));
  if (gone.length) { if (!touched) changes = { ...changes }; for (const c of gone) delete changes[c.id]; touched = true; }
  return touched ? { ...after, changes } : after;
}

function writeListCore(store, list, prevList, nextInput) {
  const cfg = ONE_TO_ONE[list];
  if (!cfg) throw new Error(`writeList does not handle ${list}`);
  const next = asList(nextInput);
  if (next === prevList) return store;
  const prevSet = new Set(prevList), nextSet = new Set(next);
  // A record is unchanged when it is the very object that was projected, or an equal copy
  // of it: a screen that rebuilds a list from copies has not changed anything.
  let prevById = null;
  const equalIds = new Set();
  const unchanged = (r) => {
    if (prevSet.has(r)) return true;
    if (!r || r.id == null) return false;
    if (!prevById) { prevById = new Map(); for (const p of prevList) if (p && p.id != null && !prevById.has(p.id)) prevById.set(p.id, p); }
    const p = prevById.get(r.id);
    if (p && deepEqual(p, r)) { equalIds.add(r.id); return true; }
    return false;
  };
  const changed = next.filter((r) => !unchanged(r));
  const removed = prevList.filter((r) => !nextSet.has(r) && !(r && r.id != null && equalIds.has(r.id)));
  const heldBefore = (store.held || {})[list] || [];
  const heldBeforeSet = new Set(heldBefore);

  let s = store;
  const coll = { ...s[cfg.collection] };
  const affectedGoals = new Set();
  let touched = false;

  // Gone: a held record leaves `held`; a model record leaves its collection.
  for (const r of removed) {
    if (heldBeforeSet.has(r)) continue;
    if (r && r.id != null && r.id in coll) { delete coll[r.id]; touched = true; affectedGoals.add(r.id); }
  }

  // Changed or new: read them as the importer would, on their own.
  let fresh = null;
  if (changed.length) {
    fresh = bare({ [list]: changed }, { knownAccounts: Object.keys(s.accounts || {}) }).store;
    for (const [id, rec] of Object.entries(fresh[cfg.collection])) {
      affectedGoals.add(id);
      if (id in coll && deepEqual(coll[id], rec)) continue; // an equal record is kept as it is
      coll[id] = rec; touched = true;
    }
    if (cfg.seed) {
      // The screen's own record is what the model record gives back: hand it back as it is.
      const last = new Map();
      // A screen's record is handed back as it is, unless it names a linked account its category cannot have: then the model's own record is given back, without it (backlog 483).
      changed.forEach((r) => { if (r && r.id != null && !(cfg.seed === "events" && hasImpossibleLink(r))) last.set(r.id, r); });
      for (const [id, rec] of Object.entries(fresh[cfg.collection])) { const r = last.get(id); if (r) seedProjection(cfg.seed, rec, r); }
    }
  }

  // A goal's allocations are made from its old record's account keys, not stored on the
  // model's goal, so a goal that was changed always re-writes them.
  if (list === "goals" && (changed.length || removed.length)) touched = true;

  // Order: the model keeps records in the order they were added; the screen's list may
  // have a new record first or a sorted order. Rebuild when they differ, so the list
  // comes back as it was handed over.
  const heldNow = [...heldBefore.filter((h) => nextSet.has(h) || (h && h.id != null && equalIds.has(h.id))), ...(fresh ? (fresh.held || {})[list] || [] : [])];
  const heldSet = new Set(heldNow);
  const want = [];
  const seen = new Set();
  for (const r of next) {
    if (r && r.id != null && !heldSet.has(r) && r.id in coll && !seen.has(r.id)) { want.push(r.id); seen.add(r.id); }
  }
  const have = Object.keys(coll);
  let ordered = coll;
  if (have.length !== want.length || have.some((id, i) => id !== want[i])) {
    ordered = {};
    for (const id of want) ordered[id] = coll[id];
    for (const id of have) if (!(id in ordered)) ordered[id] = coll[id];
    touched = true;
  }

  const heldSame = heldNow.length === heldBefore.length && heldNow.every((h, i) => h === heldBefore[i]);
  const collSame = !touched;
  if (collSame && heldSame) return store;
  s = { ...s, [cfg.collection]: collSame ? store[cfg.collection] : ordered };
  if (list === "goals" && !collSame) {
    const alloc = {};
    for (const [id, a] of Object.entries(s.allocations || {})) if (!affectedGoals.has(a.goalId)) alloc[id] = a;
    if (fresh) Object.assign(alloc, fresh.allocations);
    s.allocations = alloc;
  }
  return heldSame ? s : withHeld(s, list, heldNow);
}

/** Transactions set aside because their account was not there: read them again. Those the
 *  model now accepts join the events (at the end); the rest stay set aside. */
function retryWaiting(s) {
  const waiting = (s.held || {}).transactions || [];
  const fresh = bare({ transactions: waiting }, { knownAccounts: Object.keys(s.accounts || {}) }).store;
  const got = Object.entries(fresh.events || {});
  if (!got.length) return s;
  const events = { ...s.events };
  const byId = new Map(waiting.map((r) => [r && r.id, r]));
  for (const [id, rec] of got) { events[id] = rec; const r = byId.get(id); if (r && !hasImpossibleLink(r)) seedProjection("events", rec, r); }
  return withHeld({ ...s, events }, "transactions", (fresh.held || {}).transactions || []);
}

/** The collections the account lists make: accounts, what they have uploaded and read,
 *  the policies on them, and the holdings in each snapshot. */
const ACCOUNT_SIDE = ["institutions", "accounts", "documents", "coverage", "positions", "instruments", "holdings", "policies"];

export function writeAccountSide(store, which, nextInput) {
  const prevList = PROJECT[which](store);
  const next = asList(nextInput);
  if (next === prevList) return store;
  if (next.length === prevList.length && next.every((r, i) => r === prevList[i] || deepEqual(r, prevList[i]))) return store;
  const accounts = which === "accounts" ? next : projectAccounts(store);
  const snapshots = which === "holdingSnapshots" ? next : projectSnapshots(store);
  const { store: fresh } = bare({ accounts, holdingSnapshots: snapshots });
  let s = store;
  for (const name of ACCOUNT_SIDE) {
    // The positions a loan schedule wrote ("loanpos:") belong to the schedules, not to this side: they are set aside and put back as they were.
    const isLoanPos = (k) => name === "positions" && (k.startsWith("loanpos:") || k.startsWith("loananchor:"));
    const oldAll = s[name] || {};
    const oldC = Object.fromEntries(Object.entries(oldAll).filter(([k]) => !isLoanPos(k)));
    const loanOnly = Object.fromEntries(Object.entries(oldAll).filter(([k]) => isLoanPos(k)));
    const newC = fresh[name] || {};
    // keep record objects that did not change, and the collection itself if nothing did
    const keys = Object.keys(newC);
    const sameKeys = keys.length === Object.keys(oldC).length && keys.every((k, i) => k === Object.keys(oldC)[i]);
    let same = sameKeys;
    const merged = {};
    for (const k of keys) {
      const keep = k in oldC && deepEqual(oldC[k], newC[k]) ? oldC[k] : newC[k];
      if (keep !== oldC[k]) same = false;
      merged[k] = keep;
    }
    if (!same) s = { ...s, [name]: { ...merged, ...loanOnly } };
  }
  let held = { ...(s.held || {}) };
  let heldChanged = false;
  for (const l of ["accounts", "holdingSnapshots"]) {
    const h = (fresh.held || {})[l] || [];
    const old = (s.held || {})[l] || [];
    if (h.length === old.length && h.every((r, i) => r === old[i] || deepEqual(r, old[i]))) continue;
    heldChanged = true;
    if (h.length) held[l] = h; else delete held[l];
  }
  if (heldChanged) s = { ...s, held };
  // An account that has just arrived may be the one a set-aside transaction was waiting for.
  const waiting = (s.held || {}).transactions || [];
  const arrived = Object.keys(s.accounts || {}).some((id) => !(id in (store.accounts || {})));
  if (waiting.length && arrived) s = retryWaiting(s);
  return s;
}

/** The terms a loan account summary gave (id "loananchor:") belong to the anchor, not to the saved schedules: a schedule re-save leaves them as they were. */
const anchorTerms = (c) => Object.fromEntries(Object.entries(c || {}).filter(([k]) => k.startsWith("loananchor:")));
const ownTerms = (c) => Object.fromEntries(Object.entries(c || {}).filter(([k]) => !k.startsWith("loananchor:")));

/** Loan schedules are kept whole in `app`, and read into the model's schedule rows, their closing-balance positions and their terms. */
export function writeDebtSchedules(store, nextInput) {
  const prev = (store.app || {}).debtSchedules;
  const next = asList(nextInput);
  if (next === prev) return store;
  const { store: fresh } = bare({ debtSchedules: next });
  const same = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => deepEqual(a[k], b[k]));
  const rows = fresh.loanScheduleRows || {};
  const terms = fresh.loanTerms || {};
  // The positions a schedule wrote are the ones whose id starts "loanpos:"; every other position is left exactly as it is.
  const ours = (ps) => Object.fromEntries(Object.entries(ps || {}).filter(([k]) => k.startsWith("loanpos:")));
  const newPos = ours(fresh.positions), oldPos = ours(store.positions);
  const out = { ...store, app: { ...store.app, debtSchedules: next }, loanScheduleRows: same(rows, store.loanScheduleRows || {}) ? store.loanScheduleRows : rows, loanTerms: same(terms, ownTerms(store.loanTerms)) ? store.loanTerms : { ...terms, ...anchorTerms(store.loanTerms) } };
  if (!same(newPos, oldPos)) {
    const kept = Object.fromEntries(Object.entries(store.positions || {}).filter(([k]) => !k.startsWith("loanpos:")));
    out.positions = { ...kept, ...newPos };
  }
  return out;
}

/** One setting or list kept in `app`. */
export function writeApp(store, key, value) {
  const app = store.app || {};
  if (app[key] === value) return store;
  return { ...store, app: { ...app, [key]: value } };
}
