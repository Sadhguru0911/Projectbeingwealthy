/**
 * What the app needs to hold one store (backlog 352, version 2 step V5.1e).
 *
 * The app's state used to be twenty-odd separate lists and settings. It is now one
 * store, and the lists and settings are read out of it (project.js) and written back
 * into it (writeThrough.js). This file is the glue: building a store from the lists the
 * app loads or restores, the settings' defaults, and the stamp that says whether the
 * saved store and the saved old-format copy agree.
 *
 * Pure apart from the two small storage helpers at the end, which take an adapter.
 * Scaffolding, with project.js: the old-format copy is dropped at V7.
 */

import { importV1Backup } from "./importV1.js";
import { ENTITY_LISTS } from "./project.js";
import { PROJECT, writeList, writeAccountSide, writeDebtSchedules, writeApp } from "./writeThrough.js";
import { loadStore, saveStore, saveChanged } from "./storageInterface.js";
import { NOT_THE_BOOK } from "./safetyCopy.js";
import { SELF_ID, OWNER_KEYS, ownerValue, setOwnerValue } from "./owners.js";
import { normalizeBook, profileAnswersOf, writeProfileAnswers } from "./people.js";

/** The settings and lists kept in the store's `app` collection, flat. The record lists
 *  (transactions, rules, accounts, groups, holdings, goals) are not here: they are
 *  model records. cardAnswers (the answers given on review cards) is here since data format 3.
  *  Sixteen of them (OWNER_KEYS in owners.js) are held per owner (eight since data format 2, six more since 3, and the optional homeLayout, backlog 795, and actHistory, backlog 801). */
export const APP_KEYS = [
  "budgets", "cashBuffer", "chatThreads", "savedPrompts", "knowledgeStore", "freeCashSnoozeUntil", "homeLayout", "actHistory",
  "household", "householdAnswered", "priority", "priorities", "profileAt", "profileQA", "yearlyAnswers",
  "debtSchedules", "otherInvestments", "merchantLinks", "matchKeys", "cardAnswers",
];

/**
 * Build a store from the lists the app holds (a loaded blob, a restored backup).
 * @param lists  { transactions, rules, accounts, merchantAliases, holdingSnapshots, goals, ...APP_KEYS }
 * @returns { store, report } - report.problems names any record the model refused (kept whole in the store)
 */
export function storeFromLists(lists) {
  const data = {};
  for (const k of ENTITY_LISTS) data[k] = Array.isArray(lists[k]) ? lists[k] : [];
  for (const k of APP_KEYS) if (lists[k] !== undefined) data[k] = lists[k];
  const built = importV1Backup({ beingWealthyBackup: true, data }, { residue: true });
  // Data format 2: "me", a holder on every account, an owner on every goal and policy, the settings held per owner (people.js).
  return { ...built, store: normalizeBook(built.store) };
}

/** A backup's data section in the app's own flat shape: the profile answers a backup
 *  keeps together under `profile` are separate settings here. */
export function flattenBackupData(d) {
  const out = { ...d };
  const pf = d.profile && typeof d.profile === "object" ? d.profile : null;
  if (pf) for (const k of ["profileQA", "household", "householdAnswered", "priority", "priorities", "profileAt", "yearlyAnswers"]) if (pf[k] !== undefined) out[k] = pf[k];
  delete out.profile;
  delete out.cardAnswers; // saved under its own key
  return out;
}

/** A short fingerprint of a string: enough to tell two saved copies apart, not a
 *  security measure. */
export function stampOf(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${text.length.toString(36)}-${h.toString(36)}`;
}

/** The old-format copy is a plain object; its stamp is that of the object without the stamp itself. */
export function stampOfBlob(blob) {
  const { storeStamp, ...rest } = blob || {};
  return stampOf(JSON.stringify(rest));
}

/** Has a store ever been saved through this adapter? */
export async function hasSavedStore(adapter) {
  try { return (await adapter.listCollections()).some((n) => !NOT_THE_BOOK.includes(n)); } catch { return false; }
}

export async function readSavedStore(adapter) {
  try { return await loadStore(adapter); } catch { return null; }
}

/** Save the store: everything the first time, then only the collections that changed.
 *  @returns true when every write succeeded */
export async function writeSavedStore(adapter, before, after) {
  try {
    const r = before ? await saveChanged(adapter, before, after) : await saveStore(adapter, after);
    return r.ok;
  } catch { return false; }
}

/**
 * The setters the screens already call, one per list and setting, each writing into the
 * store. They keep the signature of a React state setter: a value, or a function from
 * the current value to the next. `setStore` is the one real setter; `defaults` gives the
 * value of a setting nothing has written yet (the same constant each time, so an
 * unwritten setting is the same object on every read).
 */
export function makeSetters(setStore, defaults, getOwner, getNow) {
  const owner = typeof getOwner === "function" ? getOwner : () => SELF_ID; // whose settings the screens are showing: the person using the app until a profile view exists
  const resolve = (v, cur) => (typeof v === "function" ? v(cur) : v);
  // A transaction setter takes an optional second argument { cause, ruleId } saying what is changing the labels (changeLog.js); with `getNow` given, label changes are logged.
  const list = (name) => (v, meta) => setStore((st) => { const prev = PROJECT[name](st); return writeList(st, name, prev, resolve(v, prev), name === "transactions" && typeof getNow === "function" ? { now: getNow, cause: meta && meta.cause, ruleId: meta && meta.ruleId } : undefined); });
  const accountSide = (name) => (v) => setStore((st) => { const prev = PROJECT[name](st); return writeAccountSide(st, name, resolve(v, prev)); });
  const ownerSetting = (key) => (v) => setStore((st) => {
    const who = owner(), raw = st.app ? st.app[key] : undefined;
    const cur = key === "profileQA" ? profileAnswersOf(st, who, defaults[key]) : ownerValue(raw, who, defaults[key]); // the profile answers include the family and names, which are people in the book
    const next = resolve(v, cur);
    if (next === cur) return st; // the same value, written or not, is not a change
    if (key === "profileQA") return writeProfileAnswers(st, who, next);
    return writeApp(st, key, setOwnerValue(raw, who, next));
  });
  const setting = (key) => OWNER_KEYS.includes(key) ? ownerSetting(key) : (v) => setStore((st) => {
    const has = st.app && st.app[key] !== undefined;
    const cur = has ? st.app[key] : defaults[key];
    const next = resolve(v, cur);
    if (next === cur && !has) return st;
    return writeApp(st, key, next);
  });
  const debt = (v) => setStore((st) => {
    const has = st.app && st.app.debtSchedules !== undefined;
    const cur = has ? st.app.debtSchedules : defaults.debtSchedules;
    const next = resolve(v, cur);
    if (next === cur && !has) return st;
    return writeDebtSchedules(st, next);
  });
  return {
    setTransactions: list("transactions"), setRulesRaw: list("rules"), setMerchantAliases: list("merchantAliases"), setGoals: list("goals"),
    setAccounts: accountSide("accounts"), setHoldingSnapshots: accountSide("holdingSnapshots"), setDebtSchedules: debt,
    setBudgets: setting("budgets"), setCashBuffer: setting("cashBuffer"), setChatThreads: setting("chatThreads"), setSavedPrompts: setting("savedPrompts"),
    setKnowledgeStore: setting("knowledgeStore"), setFreeCashSnoozeUntil: setting("freeCashSnoozeUntil"), setHomeLayout: setting("homeLayout"), setActHistory: setting("actHistory"), setHousehold: setting("household"),
    setHouseholdAnsweredRaw: setting("householdAnswered"), setPriority: setting("priority"), setPrioritiesState: setting("priorities"),
    setProfileAt: setting("profileAt"), setProfileQA: setting("profileQA"), setYearlyAnswers: setting("yearlyAnswers"), setOtherInvestments: setting("otherInvestments"), setMerchantLinks: setting("merchantLinks"), setMatchKeys: setting("matchKeys"), setCardAnswers: setting("cardAnswers"),
  };
}
