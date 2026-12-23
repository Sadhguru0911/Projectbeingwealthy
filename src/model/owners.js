/**
 * Who a setting belongs to (data format 2; GOALS_AND_PROFILES_DESIGN.md 2.8; backlog 763, 766).
 *
 * Every goal, budget and cash buffer, and every profile answer, has exactly one owner: a
 * person's id, or "household" (the Everyone view). The Everyone view adds the owners up;
 * nothing is copied between them, so nothing is counted twice.
 *
 * These settings in the store's `app` collection are held per owner (eight since data format 2, six more since 3, and the optional homeLayout and actHistory):
 *
 *   { byOwner: { self: <the value>, <anotherPersonId>: <their value>, household: <...> } }
 *
 * Before data format 2 the same keys held the value itself (a budgets object, a number,
 * a list). Those values are the one person's, so they become the "self" entry. The old
 * shape is still what the screens and the version 1 backup read and give, so this file
 * also turns a store's settings back into that shape (unwrapOwners).
 *
 * Pure: no clock, no storage, no React.
 */

/** The person who uses the app; the first person record (people.js). */
export const SELF_ID = "self";
/** The Everyone view as an owner. */
export const HOUSEHOLD_ID = "household";

/** The settings kept per owner. */
export const OWNER_KEYS = ["budgets", "cashBuffer", "profileQA", "household", "householdAnswered", "priority", "priorities", "profileAt",
  // data format 3: what the person answers and what the app learns about them is theirs too
  "yearlyAnswers", "cardAnswers", "knowledgeStore", "chatThreads", "savedPrompts", "freeCashSnoozeUntil",
  // backlog 795: how the person has laid out Home (cards shown, their order, text size). Optional: a book without it shows the standard layout.
  "homeLayout", "actHistory"];

/** Is this value already held per owner? A plain object with the one key `byOwner`. */
export function isOwned(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const keys = Object.keys(v);
  return keys.length === 1 && keys[0] === "byOwner" && !!v.byOwner && typeof v.byOwner === "object" && !Array.isArray(v.byOwner);
}

/** The value an owner has, or `fallback`. A value not yet held per owner is the self's. */
export function ownerValue(raw, ownerId, fallback) {
  if (raw === undefined) return fallback;
  if (isOwned(raw)) { const v = raw.byOwner[ownerId]; return v === undefined ? fallback : v; }
  return ownerId === SELF_ID ? raw : fallback;
}

/** The setting with one owner's value replaced; the others are kept as they were. */
export function setOwnerValue(raw, ownerId, value) {
  const base = isOwned(raw) ? raw.byOwner : raw !== undefined ? { [SELF_ID]: raw } : {};
  return { byOwner: { ...base, [ownerId]: value } };
}

/** `app` with each owner setting held per owner. Returns the same object when there is nothing to do. */
export function wrapOwners(app) {
  if (!app || typeof app !== "object") return app;
  let out = app;
  for (const k of OWNER_KEYS) {
    if (out[k] === undefined || isOwned(out[k])) continue;
    if (out === app) out = { ...app };
    out[k] = { byOwner: { [SELF_ID]: out[k] } };
  }
  return out;
}

/** `app` as the screens and a version 1 backup read it: each owner setting is the self's value. A setting with no self entry is left out. */
export function unwrapOwners(app) {
  if (!app || typeof app !== "object") return app;
  let out = app;
  for (const k of OWNER_KEYS) {
    if (!isOwned(out[k])) continue;
    if (out === app) out = { ...app };
    const v = out[k].byOwner[SELF_ID];
    if (v === undefined) delete out[k]; else out[k] = v;
  }
  return out;
}
