/** Tests for the storage interface the model persists itself through (backlog 357, step V1).
 *  Run: node src/model/storageInterface.test.cjs */
(async () => {
  const assert = require("assert");
  const St = await import("./store.js");
  const I = await import("./storageInterface.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const sample = () => {
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank" }).store;
    return St.addEvents(s, [{ accountId: "bank1", date: "2026-04-05", amount: 500, direction: "in" }], { documentId: "d1", sourceType: "document" }).store;
  };

  await t("a store saved and loaded again is the same store", async () => {
    const a = I.createMemoryAdapter();
    const before = sample();
    const saved = await I.saveStore(a, before);
    assert.strictEqual(saved.ok, true);
    assert.deepStrictEqual(saved.failed, []);
    const after = await I.loadStore(a);
    assert.deepStrictEqual(after, before);
  });

  await t("a first run loads an empty store rather than failing", async () => {
    const after = await I.loadStore(I.createMemoryAdapter());
    assert.deepStrictEqual(after, St.emptyStore());
  });

  await t("each collection is saved under its own key, not as one combined blob", async () => {
    const a = I.createMemoryAdapter();
    await I.saveStore(a, sample());
    const names = await a.listCollections();
    I.COLLECTION_NAMES.forEach((n) => assert.ok(names.includes(n), n + " was not written on its own"));
    assert.ok(names.includes("schemaVersion"));
    assert.ok(!names.includes("appData"), "nothing should be written as one combined blob");
  });

  await t("a store that cannot be written reports it rather than appearing to save", async () => {
    const r = await I.saveStore(I.createFailingAdapter(), sample());
    assert.strictEqual(r.ok, false);
    assert.deepStrictEqual(r.written, []);
    assert.ok(r.failed.includes("events"));
    assert.ok(r.failed.includes("schemaVersion"));
  });

  await t("only what changed is rewritten: adding one event does not rewrite everything", async () => {
    const a = I.createMemoryAdapter();
    const before = sample();
    await I.saveStore(a, before);
    const after = St.addEvents(before, [{ accountId: "bank1", date: "2026-04-06", amount: 10, direction: "out" }], { documentId: "d1", sourceType: "document" }).store;
    const r = await I.saveChanged(a, before, after);
    assert.deepStrictEqual(r.written, ["events"]);
    assert.ok(r.skipped.includes("accounts"));
    assert.strictEqual(r.ok, true);
    assert.strictEqual(Object.keys((await I.loadStore(a)).events).length, 2);
  });

  await t("with nothing changed, nothing is written at all", async () => {
    const a = I.createMemoryAdapter();
    const s = sample();
    await I.saveStore(a, s);
    const r = await I.saveChanged(a, s, s);
    assert.deepStrictEqual(r.written, []);
    assert.strictEqual(r.skipped.length, I.COLLECTION_NAMES.length);
  });

  await t("a failed partial save names the collection that was lost", async () => {
    const a = I.createMemoryAdapter();
    const before = sample();
    await I.saveStore(a, before);
    const only = { ...a, async putCollection(n, v) { return n === "events" ? false : a.putCollection(n, v); } };
    const after = St.addEvents(before, [{ accountId: "bank1", date: "2026-04-06", amount: 10, direction: "out" }], { documentId: "d1", sourceType: "document" }).store;
    const r = await I.saveChanged(only, before, after);
    assert.strictEqual(r.ok, false);
    assert.deepStrictEqual(r.failed, ["events"]);
  });

  await t("the entities added in V1b are saved and loaded with the rest", async () => {
    const St2 = await import("./store.js");
    const a = I.createMemoryAdapter();
    let s = St2.addAccount(St2.emptyStore(), { id: "bank1", type: "bank" }).store;
    s = St2.addCoverage(s, { accountId: "bank1", claimedFrom: "2026-01-01", claimedTo: "2026-01-31" }, { documentId: "d1" }).store;
    s = St2.addLoanScheduleRow(s, { accountId: "loan1", dueDate: "2026-04-05", principal: 3000, interest: 7000, instalment: 10000 }, { documentId: "s1" }).store;
    s = St2.addPolicy(s, { id: "pol1", accountId: "ins1" }).store;
    s = St2.addMerchant(s, { id: "m1", name: "Swiggy" }).store;
    s = St2.addGroup(s, { id: "g1", name: "Eating Out" }).store;
    s = St2.addRule(s, { id: "ru1", pattern: "swiggy", source: "learned" }).store;
    assert.strictEqual((await I.saveStore(a, s)).ok, true);
    assert.deepStrictEqual(await I.loadStore(a), s);
    ["coverage", "loanScheduleRows", "policies", "merchants", "groups", "rules"]
      .forEach((c) => assert.ok(I.COLLECTION_NAMES.includes(c), c + " is not saved on its own"));
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
