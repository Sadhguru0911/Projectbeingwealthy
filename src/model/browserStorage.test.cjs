/** Tests for the localStorage adapter, the chooser and the persistent-storage
 *  request (backlog 357, step V2). The IndexedDB adapter itself is checked against a
 *  real IndexedDB in golden/browser-modelstore.cjs; stand-ins here would only test
 *  the stand-in.
 *  Run: node src/model/browserStorage.test.cjs */
(async () => {
  const assert = require("assert");
  const B = await import("./browserStorage.js");
  const I = await import("./storageInterface.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  /** A stand-in for localStorage, including the ways a real one misbehaves. */
  function fakeStorage(opts) {
    const o = opts || {}; const map = {};
    const api = {
      getItem: (k) => { if (o.throwOnRead) throw new Error("blocked"); return k in map ? map[k] : null; },
      setItem: (k, v) => { if (o.throwOnWrite) throw new Error("QuotaExceededError"); map[k] = String(v); },
      removeItem: (k) => { delete map[k]; },
    };
    // Object.keys() over a real localStorage lists its keys, so the fake does too.
    return new Proxy(api, { ownKeys: () => Object.keys(map), getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  }

  await t("a collection written to localStorage comes back the same", async () => {
    const a = B.createLocalStorageAdapter({ storage: fakeStorage() });
    assert.strictEqual(await a.putCollection("events", { e1: { id: "e1", amount: 100 } }), true);
    assert.deepStrictEqual(await a.getCollection("events"), { e1: { id: "e1", amount: 100 } });
  });

  await t("a collection never written comes back as null, not as an empty object", async () => {
    assert.strictEqual(await B.createLocalStorageAdapter({ storage: fakeStorage() }).getCollection("events"), null);
  });

  await t("each collection is its own key, so one change does not rewrite the rest", async () => {
    const a = B.createLocalStorageAdapter({ storage: fakeStorage() });
    await a.putCollection("events", { e1: 1 });
    await a.putCollection("accounts", { a1: 1 });
    assert.deepStrictEqual((await a.listCollections()).sort(), ["accounts", "events"]);
  });

  await t("a full store reports the write as failed rather than appearing to save", async () => {
    const a = B.createLocalStorageAdapter({ storage: fakeStorage({ throwOnWrite: true }) });
    assert.strictEqual(await a.putCollection("events", { e1: 1 }), false);
    assert.strictEqual(await a.usable(), false);
  });

  await t("corrupt stored text is treated as absent rather than taking the app down", async () => {
    const s = fakeStorage();
    s.setItem(B.PREFIX + "events", "{not json");
    assert.strictEqual(await B.createLocalStorageAdapter({ storage: s }).getCollection("events"), null);
  });

  await t("a browser that blocks site data altogether is handled, not crashed into", async () => {
    const a = B.createLocalStorageAdapter({ storage: null });
    assert.strictEqual(await a.getCollection("events"), null);
    assert.strictEqual(await a.putCollection("events", {}), false);
    assert.deepStrictEqual(await a.listCollections(), []);
    assert.strictEqual(await a.usable(), false);
  });

  await t("a whole store round-trips through the localStorage adapter", async () => {
    const St = await import("./store.js");
    const a = B.createLocalStorageAdapter({ storage: fakeStorage() });
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank" }).store;
    s = St.addEvents(s, [{ accountId: "bank1", date: "2026-04-05", amount: 500, direction: "in" }], { documentId: "d1", sourceType: "document" }).store;
    assert.strictEqual((await I.saveStore(a, s)).ok, true);
    assert.deepStrictEqual(await I.loadStore(a), s);
  });

  /* ---------------- the chooser ---------------- */

  const working = (name) => ({ name, async usable() { return true; }, async getCollection() { return null; }, async putCollection() { return true; }, async listCollections() { return []; }, async deleteCollection() { return true; } });
  const broken = (name) => ({ ...working(name), async usable() { return false; } });

  await t("IndexedDB is used when it opens", async () => {
    const r = await B.openBrowserStorage({ indexedDbAdapter: working("indexeddb"), localStorageAdapter: working("localstorage") });
    assert.strictEqual(r.name, "indexeddb");
    assert.strictEqual(r.durable, true);
    assert.strictEqual(r.fallbackReason, null);
  });

  await t("localStorage takes over when IndexedDB will not open, and the smaller limit is stated", async () => {
    const r = await B.openBrowserStorage({ indexedDbAdapter: broken("indexeddb"), localStorageAdapter: working("localstorage") });
    assert.strictEqual(r.name, "localstorage");
    assert.strictEqual(r.durable, true);
    assert.ok(r.fallbackReason.includes("5 million characters"));
  });

  await t("with neither store available the app falls back to memory and says the work will be lost", async () => {
    const r = await B.openBrowserStorage({ indexedDbAdapter: broken("indexeddb"), localStorageAdapter: broken("localstorage") });
    assert.strictEqual(r.name, "memory");
    assert.strictEqual(r.durable, false);
    assert.ok(r.fallbackReason.includes("Download a backup"));
    // It must still work, so a person can at least finish and export.
    assert.strictEqual(await r.adapter.putCollection("events", { e1: 1 }), true);
  });

  /* ---------------- persistent storage ---------------- */

  await t("a browser with no persistent storage request is reported as not asked", async () => {
    assert.deepStrictEqual(await B.requestPersistentStorage({}), { asked: false, granted: false, reason: "this browser has no persistent storage request" });
    assert.strictEqual((await B.requestPersistentStorage(null)).asked, false);
  });

  await t("an already persistent store is not asked again", async () => {
    const r = await B.requestPersistentStorage({ storage: { persisted: async () => true, persist: async () => { throw new Error("should not be called"); } } });
    assert.deepStrictEqual(r, { asked: false, granted: true, reason: "already persistent" });
  });

  await t("a granted request and a refused one are both reported as they came back", async () => {
    const yes = await B.requestPersistentStorage({ storage: { persisted: async () => false, persist: async () => true } });
    assert.deepStrictEqual(yes, { asked: true, granted: true, reason: null });
    const no = await B.requestPersistentStorage({ storage: { persisted: async () => false, persist: async () => false } });
    assert.strictEqual(no.granted, false);
    assert.ok(no.reason.includes("did not grant"));
  });

  await t("a request that throws is reported with the browser's own message", async () => {
    const r = await B.requestPersistentStorage({ storage: { persisted: async () => false, persist: async () => { throw new Error("not allowed here"); } } });
    assert.strictEqual(r.granted, false);
    assert.strictEqual(r.reason, "not allowed here");
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
