/**
 * The one interface the model layer uses to persist itself (backlog 357, version 2
 * step V1).
 *
 * The point of this file is that the model never names a browser store. It asks an
 * adapter for a collection and hands back a collection. The IndexedDB adapter is
 * step V2; a memory adapter lives here so the store and the selectors can be
 * exercised in tests without a browser.
 *
 * Collections are saved one per key, not as one combined blob, which is what today's
 * app does and what makes every change rewrite everything (DATA_MODEL.md 9.2).
 *
 * Every call is async, because IndexedDB is, and a caller written against the
 * memory adapter must work unchanged against it.
 */

import { emptyStore } from "./store.js";

/** The collections that make up a store, in the order a load reads them. */
export const COLLECTION_NAMES = [
  "people", "institutions", "accounts", "holders", "documents",
  "events", "positions", "instruments", "holdings", "goals", "allocations",
  "coverage", "loanScheduleRows", "loanTerms", "loanAdjustments", "policies", "merchants", "groups", "rules", "matches",
  "changes", "app", "held",
];

/**
 * An adapter implements:
 *   getCollection(name)        -> object keyed by id, or null when never written
 *   putCollection(name, value) -> true when written, false when it could not be
 *   listCollections()          -> the names it currently holds
 *   deleteCollection(name)     -> true when removed
 *
 * putCollection returns false rather than throwing when the store is full or
 * blocked, because a silent failed save is the bug that 0.9.13.18 fixed: the caller
 * must be able to tell the person.
 */
export function createMemoryAdapter(seed) {
  const data = new Map(Object.entries(seed || {}));
  return {
    name: "memory",
    async getCollection(name) { return data.has(name) ? data.get(name) : null; },
    async putCollection(name, value) { data.set(name, value); return true; },
    async listCollections() { return [...data.keys()]; },
    async deleteCollection(name) { return data.delete(name); },
  };
}

/** An adapter that refuses every write, for testing what the app does when the
 *  browser's store is full or blocked. */
export function createFailingAdapter() {
  return {
    name: "failing",
    async getCollection() { return null; },
    async putCollection() { return false; },
    async listCollections() { return []; },
    async deleteCollection() { return false; },
  };
}

/** Read a whole store. Collections never written come back empty, so a first run
 *  gets an empty store rather than an error. */
export async function loadStore(adapter) {
  const store = emptyStore();
  for (const name of COLLECTION_NAMES) {
    const got = await adapter.getCollection(name);
    if (got && typeof got === "object") store[name] = got;
  }
  const version = await adapter.getCollection("schemaVersion");
  if (typeof version === "number") store.schemaVersion = version;
  return store;
}

/**
 * Write a whole store, one collection at a time.
 *
 * @returns { ok, written, failed } - ok is false if any collection failed, and the
 *          names of those that did are listed, so the caller can say what was lost
 *          rather than reporting a save that did not happen.
 */
export async function saveStore(adapter, store) {
  const written = [], failed = [];
  for (const name of COLLECTION_NAMES) {
    const done = await adapter.putCollection(name, store[name] || {});
    (done ? written : failed).push(name);
  }
  const versionDone = await adapter.putCollection("schemaVersion", store.schemaVersion);
  if (!versionDone) failed.push("schemaVersion");
  return { ok: failed.length === 0, written, failed };
}

/** Write only the collections that changed between two stores, which is the point
 *  of keeping them apart: adding one transaction rewrites events, not everything. */
export async function saveChanged(adapter, before, after) {
  const written = [], failed = [], skipped = [];
  for (const name of COLLECTION_NAMES) {
    if (before && before[name] === after[name]) { skipped.push(name); continue; }
    const done = await adapter.putCollection(name, after[name] || {});
    (done ? written : failed).push(name);
  }
  // A store brought up to a newer data format has a new version stamp; without it written, it would be brought up again on every open.
  if (before && before.schemaVersion !== after.schemaVersion) {
    const stamped = await adapter.putCollection("schemaVersion", after.schemaVersion);
    (stamped ? written : failed).push("schemaVersion");
  }
  return { ok: failed.length === 0, written, failed, skipped };
}
