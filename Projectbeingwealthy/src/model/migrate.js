/**
 * Opening a saved book safely (MVP go-live plan A2; backlog 758, 759).
 *
 * A saved store carries the version of the model it was written in
 * (`store.schemaVersion`). This is the one place that decides what to do with it:
 *
 *  - the same version as this app reads: use it as it is;
 *  - an older one: bring it up one version at a time through MIGRATIONS, so a change
 *    to what is stored later costs the person nothing (the caller keeps a copy of the
 *    book first, see safetyCopy.js);
 *  - a newer one (an old copy of the app, cached in the browser, meeting a book that a
 *    newer one saved): refuse. Reading it could drop what this version does not know,
 *    and the next save would then write the loss back over the person's book;
 *  - anything that cannot be read or brought up to date: refuse, with the reason.
 *
 * A refusal never changes the book. The caller must not save over it.
 *
 * MIGRATIONS[n] takes a store at version n and returns a store at version n + 1. It
 * must not change the store it is given (a copy of that store is kept as it was) and
 * must not need a clock, a network or the browser. Every link has a test.
 *
 * Pure: no clock, no storage, no React.
 */

import { SCHEMA_VERSION } from "./schema.js";
import { normalizeBook } from "./people.js";

/**
 * Version 0 is a store saved before the version stamp was kept. No such store exists
 * in use; the link is here so the chain has a first, tested step, and so the whole
 * path (copy kept, notice shown, going back) can be run end to end by a test with a
 * store that says version 0.
 */
export const MIGRATIONS = {
  0: (store) => ({ ...store }),
  /**
   * Data format 1 to 2 (MVP plan A3; GOALS_AND_PROFILES_DESIGN.md 1, 2.7, 2.8; backlog 763, 766). Pure addition with
   * defaults, nothing rewritten: "me" is made, every account gets a sole holder (primary) that is "me", every goal
   * gets `ownerId` and every policy `policyholderId` set to "me", and the eight per-owner settings (budgets, cash
   * buffer, profile answers, household, whether it was answered, priority, priorities, when each was answered)
   * become the "self" entry of a per-owner map. See people.js and owners.js.
   */
  1: (store) => normalizeBook(store),
  /**
   * Data format 2 to 3 (A3b; backlog 768, 769). What the person answers, and what the app learns about them, is held per
   * person: yearly answers, card answers, the knowledge store (resolutions, dismissals, snoozes), chat threads, saved
   * prompts and the free-cash snooze join the per-owner settings, and the family and names answers move out of the
   * profile answers into Person records. Nothing is dropped; the screens read the same values as before.
   */
  2: (store) => normalizeBook(store),
};

/**
 * @param saved  a store as read from storage or from a backup file
 * @param opts   { current, migrations } for tests; the app passes nothing
 * @returns { status, store, from, to, steps, reason }
 *   status "current"    store is `saved`, untouched
 *   status "migrated"   store is the brought-up-to-date copy; `saved` is untouched
 *   status "newer"      store is null: it was written by a newer version of the app
 *   status "unreadable" store is null: `reason` says why
 */
export function openSavedStore(saved, opts) {
  const current = opts && opts.current !== undefined ? opts.current : SCHEMA_VERSION;
  const chain = (opts && opts.migrations) || MIGRATIONS;
  const stop = (status, from, reason) => ({ status, store: null, from, to: current, steps: [], reason });

  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return stop("unreadable", null, "the file has no store");
  const from = saved.schemaVersion;
  if (!Number.isInteger(from) || from < 0) return stop("unreadable", null, "the saved data does not say which version of the model it was written in");
  if (from > current) {
    return stop("newer", from, `this was saved by a newer version of the app (data format ${from}); this version reads up to format ${current}`);
  }
  if (from === current) return { status: "current", store: saved, from, to: current, steps: [], reason: null };

  let st = saved;
  const steps = [];
  for (let v = from; v < current; v++) {
    const link = chain[v];
    if (typeof link !== "function") return stop("unreadable", from, `there is no way to bring data format ${v} up to ${v + 1}`);
    let next;
    try { next = link(st); } catch (e) { return stop("unreadable", from, `bringing data format ${v} up to ${v + 1} failed: ${e && e.message ? e.message : "unknown error"}`); }
    if (!next || typeof next !== "object" || Array.isArray(next)) return stop("unreadable", from, `bringing data format ${v} up to ${v + 1} did not give a store`);
    st = { ...next, schemaVersion: v + 1 };
    steps.push(`${v} to ${v + 1}`);
  }
  return { status: "migrated", store: st, from, to: current, steps, reason: null };
}
