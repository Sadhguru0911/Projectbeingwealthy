/** Tests for MVP plan A2 (backlog 759): the one safety copy kept before a book is replaced.
 *  Run: node src/model/safetyCopy.test.cjs */
(async () => {
  const assert = require("assert");
  const C = await import("./safetyCopy.js");
  const St = await import("./store.js");
  const I = await import("./storageInterface.js");
  const A = await import("./appStore.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const book = () => { const s = St.emptyStore(); s.events = { e1: { id: "e1", amount: 5 } }; s.app = { cashBuffer: 100 }; return s; };

  await t("a copy is kept whole and the info says why and when, without the copy", async () => {
    const ad = I.createMemoryAdapter();
    assert.strictEqual(await C.keepSafetyCopy(ad, book(), "restore", 1234), true);
    const info = await C.readSafetyInfo(ad);
    assert.deepStrictEqual(info, { why: "restore", at: 1234, schemaVersion: St.emptyStore().schemaVersion });
    const copy = await C.readSafetyCopy(ad);
    assert.deepStrictEqual(copy.store.events, book().events); assert.strictEqual(copy.why, "restore");
  });

  await t("only one copy is kept: a new one replaces the last", async () => {
    const ad = I.createMemoryAdapter();
    await C.keepSafetyCopy(ad, book(), "update", 1);
    const b2 = book(); b2.events.e2 = { id: "e2", amount: 9 };
    await C.keepSafetyCopy(ad, b2, "goback", 2);
    assert.strictEqual((await C.readSafetyInfo(ad)).why, "goback");
    assert.deepStrictEqual(Object.keys((await C.readSafetyCopy(ad)).store.events), ["e1", "e2"]);
  });

  await t("nothing kept reads as null, and a failed write is reported as false with no info left pointing at nothing", async () => {
    assert.strictEqual(await C.readSafetyInfo(I.createMemoryAdapter()), null);
    assert.strictEqual(await C.readSafetyCopy(I.createMemoryAdapter()), null);
    const bad = I.createFailingAdapter();
    assert.strictEqual(await C.keepSafetyCopy(bad, book(), "update", 1), false);
    assert.strictEqual(await C.keepSafetyCopy(null, book(), "update", 1), false);
  });

  await t("the copy sits beside the book: it is not a collection of the store, is never loaded into it, and does not make an empty browser look as if a book was saved", async () => {
    const ad = I.createMemoryAdapter();
    await C.keepSafetyCopy(ad, book(), "restore", 1);
    assert.ok(!I.COLLECTION_NAMES.includes(C.SAFETY_COPY) && !I.COLLECTION_NAMES.includes(C.SAFETY_INFO));
    assert.strictEqual(await A.hasSavedStore(ad), false);
    assert.deepStrictEqual((await I.loadStore(ad)).events, {});
    await I.saveStore(ad, book());
    assert.strictEqual(await A.hasSavedStore(ad), true);
  });

  await t("card answers are put inside the copy, since they are saved apart from the store today", () => {
    const s = book(); const a = [{ key: "k", group: "G" }];
    assert.deepStrictEqual(C.withCardAnswers(s, a).app.cardAnswers, a);
    assert.strictEqual(C.withCardAnswers(s, a).app.cashBuffer, 100, "the rest of app is kept");
    assert.strictEqual(s.app.cardAnswers, undefined, "the store given is not changed");
    assert.deepStrictEqual(C.withCardAnswers(s, null).app.cardAnswers, []);
  });

  await t("a book has content when it holds a record or an app setting; an empty one does not", () => {
    assert.strictEqual(C.bookHasContent(book(), St.RECORD_COLLECTIONS), true);
    assert.strictEqual(C.bookHasContent(St.emptyStore(), St.RECORD_COLLECTIONS), false);
    const onlyApp = St.emptyStore(); onlyApp.app = { chatThreads: [] };
    assert.strictEqual(C.bookHasContent(onlyApp, St.RECORD_COLLECTIONS), true);
    assert.strictEqual(C.bookHasContent(null, St.RECORD_COLLECTIONS), false);
  });

  await t("saving a store brought up to a newer format writes the new version stamp, so it is not brought up again on every open", async () => {
    const ad = I.createMemoryAdapter();
    const old = book(); old.schemaVersion = 0;
    await I.saveStore(ad, old);
    assert.strictEqual((await I.loadStore(ad)).schemaVersion, 0);
    const now = { ...old, schemaVersion: 1 };
    const r = await I.saveChanged(ad, old, now);
    assert.ok(r.written.includes("schemaVersion") && r.ok);
    assert.strictEqual((await I.loadStore(ad)).schemaVersion, 1);
    const same = await I.saveChanged(ad, now, now);
    assert.ok(!same.written.includes("schemaVersion"), "an unchanged version is not rewritten");
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
