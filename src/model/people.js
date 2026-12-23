/**
 * "Me" and the one tag every account carries (data format 2; GOALS_AND_PROFILES_DESIGN.md 1, 2; backlog 763).
 *
 * The first person in a book is the person using the app. It is made before anything is
 * uploaded, with a provisional name ("Me") that the existing "Is X your name?" question
 * fills in. Every account has a holder (the link to the person whose it is); with one
 * person that is always "me", marked primary. A goal's `ownerId` and a policy's
 * `policyholderId` default to "me".
 *
 * `normalizeBook` is the one function that guarantees all this, and it is cheap: it
 * returns the very store it was given when nothing is missing. It runs when a book is
 * opened, on every change to the store, and as the data format 1 to 2 migration.
 *
 * Pure: no clock, no storage, no React.
 */

import { SELF_ID, wrapOwners, isOwned, setOwnerValue } from "./owners.js";
import { fingerprint, validatePerson } from "./schema.js";

/** What a person is called until they say. */
export const SELF_PLACEHOLDER_NAME = "Me";

export function selfPerson() {
  return { id: SELF_ID, name: SELF_PLACEHOLDER_NAME, relation: "self", tracked: true, confirmed: false, source: "asked" };
}

/** The person using the app, or null. */
export function selfOf(store) {
  const people = (store && store.people) || {};
  if (people[SELF_ID]) return people[SELF_ID];
  return Object.values(people).find((p) => p && p.relation === "self") || null;
}

/** The id of the person using the app (always set after normalizeBook). */
export const selfId = (store) => { const s = selfOf(store); return s ? s.id : SELF_ID; };

export function holderId(accountId, personId, role) { return fingerprint("holder", accountId, personId, role); }

/**
 * Make sure the book has "me", every account has a holder, and every goal and policy has its owner.
 * Takes away holders whose account or person is gone. Never changes a record that is already right.
 */
export function normalizeBook(store) {
  if (!store || typeof store !== "object") return store;
  let s = store;
  const me = selfId(s);
  if (!selfOf(s)) s = { ...s, people: { ...(s.people || {}), [SELF_ID]: selfPerson() } };

  // Every account has a holder. An account with none is the person's own: a sole holder, filed under them.
  const accounts = s.accounts || {};
  const holders = s.holders || {};
  const held = new Set(Object.values(holders).map((h) => h && h.accountId));
  let nextHolders = null;
  for (const id of Object.keys(accounts)) {
    if (held.has(id)) continue;
    const rec = { id: holderId(id, me, "sole"), personId: me, accountId: id, role: "sole", primary: true };
    (nextHolders = nextHolders || { ...holders })[rec.id] = rec;
  }
  // A holder whose account or person is gone has nothing to say.
  const people = s.people || {};
  for (const [hid, h] of Object.entries(nextHolders || holders)) {
    if (h && (!(h.accountId in accounts) || !(h.personId in people))) { nextHolders = nextHolders || { ...holders }; delete nextHolders[hid]; }
  }
  if (nextHolders) s = { ...s, holders: nextHolders };

  // A goal belongs to somewhere, a policy to someone.
  const own = (collection, field) => {
    const c = s[collection] || {}; let next = null;
    for (const [id, r] of Object.entries(c)) {
      if (!r || (r[field] != null && r[field] !== "")) continue;
      (next = next || { ...c })[id] = { ...r, [field]: me };
    }
    if (next) s = { ...s, [collection]: next };
  };
  own("goals", "ownerId");
  own("policies", "policyholderId");

  // The per-owner settings.
  const app = wrapOwners(s.app);
  if (app !== s.app) s = { ...s, app };

  // Data format 3: family and names answers found in the profile answers become Person records (the setter does this on every write; this catches a book that arrives with them inside).
  const pqa = s.app && isOwned(s.app.profileQA) ? s.app.profileQA.byOwner[SELF_ID] : undefined;
  if (pqa && pqa.answers && Object.entries(pqa.answers).some(([k, a]) => (k.startsWith(FAMILY_PREFIX) && personFromFamilyAnswer(k.slice(FAMILY_PREFIX.length), a)) || (k === NAMES_KEY && movableNames(a)))) s = writeProfileAnswers(s, SELF_ID, pqa, { authoritative: false });
  return s;
}

/* ------------------------------------------------------------------ */
/* Family and names: answers in the profile, records in the book        */
/* (data format 3; backlog 768; PROFILE_MODEL.md sections 3 and 5)      */
/* ------------------------------------------------------------------ */
/*
 * The screens and the readers still see these as profile answers: `F:<id>` for each family member and
 * `N:names` for the names the person appears under (src/profile/family.js, names.js). In the book they are
 * Person records: a named family member is a person (relation, name, age and when it was true, whether the
 * person has confirmed, any doubt, the account it was read from), and the names are on "me".
 *
 * What stays an answer: a household tick with no name yet ("has children"). It is an answer, not a person.
 *
 * `joinProfileAnswers` puts the records back as the answers the screens read; `writeProfileAnswers` takes
 * the answers a screen wrote and files them as records. Joined and split again, nothing changes.
 */
export const FAMILY_PREFIX = "F:";
export const NAMES_KEY = "N:names";
const REL_TO_PERSON = { partner: "partner", children: "child", parents: "parent", other: "other" };
const REL_FROM_PERSON = { partner: "partner", child: "children", parent: "parents", other: "other" };
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const sourceToPerson = (a) => (a === "policy" || a === "statement" || a === "imported" ? "imported" : "asked");

/** One `F:<id>` answer as a Person record, or null when it is not a named person the model will take (it then stays an answer). */
export function personFromFamilyAnswer(id, ans) {
  const v = ans && ans.value; if (!v || v.placeholder || !v.name || !REL_TO_PERSON[v.relation]) return null;
  const p = { id, name: v.name, relation: REL_TO_PERSON[v.relation], tracked: false, confirmed: !!v.confirmed, source: sourceToPerson(ans.source), answerSource: ans.source, answeredAt: ans.at };
  if (v.age && typeof v.age === "object") { p.age = v.age.age; if (DAY.test(String(v.age.at))) p.ageAsOf = v.age.at; else if (v.age.at != null) p.ageAtText = String(v.age.at); }
  if (v.doubt != null) p.doubt = v.doubt;
  if (v.printed != null) p.printed = v.printed;
  if (v.from && v.from.accountId) p.fromAccountId = v.from.accountId;
  return validatePerson(p).length ? null : p;
}

/** A Person record as the `F:<id>` answer the screens read. */
export function familyAnswerFromPerson(p) {
  const age = p.age == null ? null : { age: p.age, at: p.ageAsOf != null ? p.ageAsOf : p.ageAtText != null ? p.ageAtText : null };
  return { value: { relation: REL_FROM_PERSON[p.relation] || "other", name: p.name, age, placeholder: false, from: p.fromAccountId ? { accountId: p.fromAccountId } : null, confirmed: !!p.confirmed, doubt: p.doubt != null ? p.doubt : null, printed: p.printed != null ? p.printed : null }, source: p.answerSource || (p.source === "imported" ? "policy" : "asked"), at: p.answeredAt };
}

/** The names answer as the state of the names on "me". */
function namesFromAnswer(ans) {
  const v = (ans && ans.value) || {};
  const list = [];
  (v.names || []).forEach((n) => list.push({ name: n, state: "confirmed" }));
  (v.candidates || []).forEach((c) => list.push(c && c.from != null ? { name: c.name, state: "candidate", from: c.from } : { name: c && c.name, state: "candidate" }));
  (v.rejected || []).forEach((n) => list.push({ name: n, state: "rejected" }));
  return list;
}
const movableNames = (ans) => { const l = namesFromAnswer(ans); return l.length > 0 && l.every((n) => n && n.name); }; // an answer with no names in it stays an answer
function namesAnswerFromSelf(me) {
  const names = me.names || [];
  const value = {
    names: names.filter((n) => n.state === "confirmed").map((n) => n.name),
    candidates: names.filter((n) => n.state === "candidate").map((n) => (n.from !== undefined ? { name: n.name, from: n.from } : { name: n.name })),
    rejected: names.filter((n) => n.state === "rejected").map((n) => n.name),
  };
  return { value, source: me.namesSource, at: me.namesAt };
}

const joinCache = new WeakMap();
/**
 * The profile answers of the person using the app, with their family and names put back as answers.
 * Gives back `qa` itself when the book has none (and the same object again for the same qa and people, so a screen is not told something changed when it did not).
 */
export function joinProfileAnswers(qa, people) {
  if (!people) return qa;
  const fam = Object.values(people).filter((p) => p && p.relation && p.relation !== "self");
  const me = Object.values(people).find((p) => p && p.relation === "self");
  const hasNames = !!(me && me.names && me.names.length);
  if (!fam.length && !hasNames) return qa;
  const base = qa || { answers: {}, state: {} };
  let byPeople = joinCache.get(base); if (!byPeople) { byPeople = new WeakMap(); joinCache.set(base, byPeople); }
  const hit = byPeople.get(people); if (hit) return hit;
  const answers = { ...(base.answers || {}) };
  fam.forEach((p) => { answers[FAMILY_PREFIX + p.id] = familyAnswerFromPerson(p); });
  if (hasNames) answers[NAMES_KEY] = namesAnswerFromSelf(me);
  const out = { ...base, answers };
  byPeople.set(people, out);
  return out;
}

/** The profile answers one owner's screens read: for the person using the app, the joined answers. */
export function profileAnswersOf(store, ownerId, fallback) {
  const raw = store && store.app ? store.app.profileQA : undefined;
  const mine = raw === undefined ? undefined : isOwned(raw) ? raw.byOwner[ownerId] : ownerId === SELF_ID ? raw : undefined;
  const base = mine === undefined ? fallback : mine;
  return ownerId === SELF_ID ? joinProfileAnswers(base, store && store.people) : base;
}

/**
 * Write the profile answers an owner's screen produced. For the person using the app, the named family members
 * and the names go into Person records and the rest stays in the answers.
 * `authoritative` (a screen's write, which was given the joined answers): a family member the answers no longer
 * hold is taken away. Not authoritative (answers found in a book): records are added or brought up to date, none removed.
 */
export function writeProfileAnswers(store, ownerId, qa, opts) {
  const authoritative = !opts || opts.authoritative !== false;
  const raw = store.app ? store.app.profileQA : undefined;
  const put = (value) => ({ ...store, app: { ...(store.app || {}), profileQA: setOwnerValue(raw, ownerId, value) } });
  if (ownerId !== SELF_ID || !qa || !qa.answers) return put(qa);
  const rest = {}, found = {}; let names = null;
  for (const [k, ans] of Object.entries(qa.answers)) {
    if (k.startsWith(FAMILY_PREFIX)) { const p = personFromFamilyAnswer(k.slice(FAMILY_PREFIX.length), ans); if (p && p.id !== SELF_ID) { found[p.id] = p; continue; } }
    else if (k === NAMES_KEY) { const list = namesFromAnswer(ans); if (movableNames(ans)) { names = { list, source: ans.source, at: ans.at }; continue; } }
    rest[k] = ans;
  }
  const people = { ...(store.people || {}) };
  let changed = false;
  if (authoritative) for (const [id, p] of Object.entries(people)) if (p && p.relation && p.relation !== "self" && !(id in found)) { delete people[id]; changed = true; }
  for (const [id, p] of Object.entries(found)) { if (JSON.stringify(people[id]) !== JSON.stringify(p)) { people[id] = p; changed = true; } }
  const meId = selfId(store);
  if (names) {
    const me = people[meId] || selfPerson();
    const confirmed = names.list.find((n) => n.state === "confirmed");
    const next = { ...me, names: names.list, namesSource: names.source, namesAt: names.at };
    if (confirmed && (!me.name || me.name === SELF_PLACEHOLDER_NAME)) { next.name = confirmed.name; next.confirmed = true; } // "me" is named from the person's own answer
    if (JSON.stringify(next) !== JSON.stringify(me)) { people[meId] = next; changed = true; }
  }
  const stripped = { ...qa, answers: rest };
  const out = put(stripped);
  return changed ? { ...out, people } : out;
}
