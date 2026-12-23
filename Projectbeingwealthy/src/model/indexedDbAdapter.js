/**
 * The IndexedDB adapter (backlog 357, version 2 step V2).
 *
 * Why this exists: localStorage holds about 5.0 million characters per site, which
 * is roughly six years of history at the measured rate (DATA_MODEL.md 9.2).
 * IndexedDB has no such limit; its quota is a share of free disk, usually hundreds
 * of megabytes. Nothing else changes: the model layer only ever talks to the
 * interface in storageInterface.js, so this file is swappable.
 *
 * One object store holds one record per collection, keyed by the collection name.
 * Collections are kept apart rather than written as one combined blob, so adding a
 * transaction rewrites events and nothing else.
 *
 * Every call resolves rather than throwing: putCollection returns false when the
 * write did not happen, because a silent failed save is the bug 0.9.13.18 fixed.
 * The caller must always be able to tell the person.
 *
 * `indexedDB` is a parameter with a default so the adapter can be driven by a
 * stand-in in tests. The real check is a browser test against a real IndexedDB.
 */

export const DB_NAME = "being-wealthy-model";
export const STORE_NAME = "collections";
export const DB_VERSION = 1;

function globalIndexedDB() {
  return typeof window !== "undefined" && window.indexedDB ? window.indexedDB : null;
}

/** Wrap an IDBRequest so a caller can await it. Rejects with the request's own
 *  error, never a made-up one. */
function wrap(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("IndexedDB request failed"));
    if (request.onblocked === null) request.onblocked = () => reject(new Error("IndexedDB is blocked by another open tab"));
  });
}

/**
 * Open the database, creating the object store on first use.
 *
 * @returns the database, or null when IndexedDB is not usable at all: some private
 *          windows disable it, and a browser can refuse to open it. Null is a
 *          normal answer here, which is what lets the chooser fall back.
 */
export async function openDb(idb, dbName) {
  const factory = idb || globalIndexedDB();
  if (!factory) return null;
  try {
    const request = factory.open(dbName || DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
    };
    return await wrap(request);
  } catch {
    return null;
  }
}

/**
 * An adapter over IndexedDB, matching the interface in storageInterface.js.
 *
 * The database is opened once and kept, because opening it per call would be slow
 * and would multiply the ways a write can fail.
 */
export function createIndexedDbAdapter(options) {
  const opts = options || {};
  const dbName = opts.dbName || DB_NAME;
  let dbPromise = null;

  function db() {
    if (!dbPromise) dbPromise = openDb(opts.indexedDB, dbName);
    return dbPromise;
  }

  async function run(mode, work) {
    const database = await db();
    if (!database) return { ok: false, value: null };
    try {
      const tx = database.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      const value = await work(store);
      // A write is only done when the transaction completes: a quota failure
      // surfaces on the transaction, not on the individual request.
      if (mode === "readwrite") {
        await new Promise((resolve, reject) => {
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed"));
          tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction was aborted"));
        });
      }
      return { ok: true, value };
    } catch {
      return { ok: false, value: null };
    }
  }

  return {
    name: "indexeddb",
    dbName,

    async getCollection(name) {
      const r = await run("readonly", (store) => wrap(store.get(name)));
      return r.ok && r.value !== undefined ? r.value : null;
    },

    /** False when the write did not happen, so the caller can say so. */
    async putCollection(name, value) {
      const r = await run("readwrite", (store) => wrap(store.put(value, name)));
      return r.ok;
    },

    async listCollections() {
      const r = await run("readonly", (store) => wrap(store.getAllKeys()));
      return r.ok && Array.isArray(r.value) ? r.value : [];
    },

    async deleteCollection(name) {
      const r = await run("readwrite", (store) => wrap(store.delete(name)));
      return r.ok;
    },

    /** Whether the database could be opened at all. The chooser uses this to decide
     *  whether to fall back, rather than guessing from the browser's name. */
    async usable() {
      return (await db()) != null;
    },
  };
}
