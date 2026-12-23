/**
 * Choosing where the model's data lives in a browser (backlog 357, version 2 step V2).
 *
 * Two adapters and one chooser:
 *
 *  - IndexedDB is the main store. No practical size limit, so the capacity problem
 *    measured in DATA_MODEL.md 9.2 goes away.
 *  - localStorage is the fallback, for a browser where IndexedDB cannot be opened
 *    (some private windows disable it). It carries the old 5 million character
 *    limit, so it is a fallback and not a choice.
 *
 * The chooser asks the adapter whether it works rather than guessing from the
 * browser's name, because the same browser behaves differently in a private window.
 *
 * Persistent storage is requested separately. A browser may evict a site's data
 * under disk pressure; asking marks the data as worth keeping. The answer is
 * reported, never assumed: a refused request is a real outcome the person may need
 * to know about.
 */

import { createIndexedDbAdapter } from "./indexedDbAdapter.js";
import { createMemoryAdapter } from "./storageInterface.js";

/** The same prefix the app already uses, so one browser profile keeps version 1
 *  and version 2 data apart without either seeing the other's keys. */
export const PREFIX = "being-wealthy:model:";

function globalLocalStorage() {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null; // reading localStorage itself throws when site data is blocked
  }
}

/**
 * An adapter over localStorage, matching the interface in storageInterface.js.
 *
 * Each collection is one key, so a change to events does not rewrite accounts. The
 * value is JSON, because localStorage holds strings only.
 */
export function createLocalStorageAdapter(options) {
  const opts = options || {};
  const store = opts.storage !== undefined ? opts.storage : globalLocalStorage();
  const prefix = opts.prefix || PREFIX;

  return {
    name: "localstorage",

    async getCollection(name) {
      if (!store) return null;
      try {
        const raw = store.getItem(prefix + name);
        return raw == null ? null : JSON.parse(raw);
      } catch {
        // Unreadable or corrupt: treat as absent rather than taking the app down.
        return null;
      }
    },

    async putCollection(name, value) {
      if (!store) return false;
      try {
        store.setItem(prefix + name, JSON.stringify(value));
        return true;
      } catch {
        // Quota exceeded, or writing is blocked. False, never silence.
        return false;
      }
    },

    async listCollections() {
      if (!store) return [];
      try {
        return Object.keys(store).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
      } catch {
        return [];
      }
    },

    async deleteCollection(name) {
      if (!store) return false;
      try {
        store.removeItem(prefix + name);
        return true;
      } catch {
        return false;
      }
    },

    async usable() {
      if (!store) return false;
      try {
        const probe = prefix + "__probe";
        store.setItem(probe, "1");
        store.removeItem(probe);
        return true;
      } catch {
        return false;
      }
    },
  };
}

/**
 * Ask the browser not to evict this site's data.
 *
 * @returns { asked, granted, reason } - asked is false where the browser has no
 *          such call. granted is what the browser actually answered; it is never
 *          assumed, and a refusal is reported rather than hidden.
 */
export async function requestPersistentStorage(nav) {
  const n = nav !== undefined ? nav : (typeof navigator !== "undefined" ? navigator : null);
  if (!n || !n.storage || typeof n.storage.persist !== "function") {
    return { asked: false, granted: false, reason: "this browser has no persistent storage request" };
  }
  try {
    if (typeof n.storage.persisted === "function" && (await n.storage.persisted())) {
      return { asked: false, granted: true, reason: "already persistent" };
    }
    const granted = await n.storage.persist();
    return { asked: true, granted: !!granted, reason: granted ? null : "the browser did not grant it" };
  } catch (e) {
    return { asked: true, granted: false, reason: e && e.message ? e.message : "the request failed" };
  }
}

/**
 * Pick the store to use: IndexedDB when it opens, otherwise localStorage, otherwise
 * memory.
 *
 * Memory means nothing survives the page being closed, which is a real state in a
 * locked-down browser. It is returned with `durable: false` so the caller can warn
 * the person rather than letting them work and lose it.
 *
 * @returns { adapter, name, durable, fallbackReason }
 */
export async function openBrowserStorage(options) {
  const opts = options || {};

  const idb = opts.indexedDbAdapter || createIndexedDbAdapter({ indexedDB: opts.indexedDB, dbName: opts.dbName });
  if (await idb.usable()) return { adapter: idb, name: idb.name, durable: true, fallbackReason: null };

  const ls = opts.localStorageAdapter || createLocalStorageAdapter({ storage: opts.localStorage, prefix: opts.prefix });
  if (await ls.usable()) {
    return {
      adapter: ls, name: ls.name, durable: true,
      fallbackReason: "this browser would not open its larger store, so the smaller one is in use: about 5 million characters in total",
    };
  }

  return {
    adapter: createMemoryAdapter(), name: "memory", durable: false,
    fallbackReason: "this browser is not letting the app save anything, so your work will be lost when this page closes. Download a backup before you finish.",
  };
}
