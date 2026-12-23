/** Tests for MVP plan A2 (backlog 759): opening a saved book safely - the version check and the chain of migrations.
 *  Run: node src/model/migrate.test.cjs */
(async () => {
  const assert = require("assert");
  const M = await import("./migrate.js");
  const St = await import("./store.js");
  const { SCHEMA_VERSION } = await import("./schema.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const deepFreeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };
  const book = (v) => { const s = St.emptyStore(); s.schemaVersion = v; s.events = { e1: { id: "e1", amount: 5 } }; return s; };

  await t("a store at the version this app reads is used as it is", () => {
    const s = book(SCHEMA_VERSION);
    const r = M.openSavedStore(s);
    assert.strictEqual(r.status, "current"); assert.strictEqual(r.store, s); assert.deepStrictEqual(r.steps, []);
  });

  await t("a store from a newer version is refused, never read, and the reason names both formats", () => {
    const r = M.openSavedStore(book(SCHEMA_VERSION + 4));
    assert.strictEqual(r.status, "newer"); assert.strictEqual(r.store, null);
    assert.strictEqual(r.from, SCHEMA_VERSION + 4); assert.strictEqual(r.to, SCHEMA_VERSION);
    assert.ok(r.reason.includes("newer version of the app") && r.reason.includes(`format ${SCHEMA_VERSION + 4}`) && r.reason.includes(`format ${SCHEMA_VERSION}`));
  });

  await t("the shipped chain brings version 0 up to the current version without touching the records or the store it was given", () => {
    const s = deepFreeze(book(0));
    const r = M.openSavedStore(s);
    assert.strictEqual(r.status, "migrated"); assert.strictEqual(r.from, 0); assert.strictEqual(r.to, SCHEMA_VERSION);
    assert.strictEqual(r.store.schemaVersion, SCHEMA_VERSION);
    assert.deepStrictEqual(r.store.events, s.events);
    assert.strictEqual(s.schemaVersion, 0, "the store given is left as it was");
    assert.deepStrictEqual(r.steps, ["0 to 1", "1 to 2", "2 to 3"].slice(0, SCHEMA_VERSION));
  });

  await t("a chain of several links runs in order, each on the result of the last", () => {
    const seen = [];
    const chain = { 1: (s) => { seen.push(1); return { ...s, a: 1 }; }, 2: (s) => { seen.push(2); return { ...s, b: s.a + 1 }; } };
    const r = M.openSavedStore(book(1), { current: 3, migrations: chain });
    assert.strictEqual(r.status, "migrated"); assert.deepStrictEqual(seen, [1, 2]); assert.strictEqual(r.store.b, 2); assert.strictEqual(r.store.schemaVersion, 3);
    assert.deepStrictEqual(r.steps, ["1 to 2", "2 to 3"]);
  });

  await t("a missing link, a link that throws and a link that returns nothing are each refused with a reason, and give no store", () => {
    let r = M.openSavedStore(book(1), { current: 3, migrations: { 1: (s) => s } });
    assert.strictEqual(r.status, "unreadable"); assert.strictEqual(r.store, null); assert.ok(r.reason.includes("no way to bring data format 2 up to 3"));
    r = M.openSavedStore(book(1), { current: 2, migrations: { 1: () => { throw new Error("boom"); } } });
    assert.strictEqual(r.status, "unreadable"); assert.ok(r.reason.includes("boom"));
    r = M.openSavedStore(book(1), { current: 2, migrations: { 1: () => null } });
    assert.strictEqual(r.status, "unreadable"); assert.ok(r.reason.includes("did not give a store"));
  });

  await t("something that is not a store, or has no usable version, is refused", () => {
    for (const bad of [null, undefined, "x", 4, [], {}, { schemaVersion: "1" }, { schemaVersion: -1 }, { schemaVersion: 1.5 }]) {
      const r = M.openSavedStore(bad); assert.strictEqual(r.status, "unreadable", JSON.stringify(bad)); assert.strictEqual(r.store, null);
    }
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
