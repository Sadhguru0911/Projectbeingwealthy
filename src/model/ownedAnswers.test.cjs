/** Tests for data format 3 (A3b; backlog 768, 769): what the person answers and what the app learns about them is theirs.
 *  The family and names answers are Person records in the book and answers on the screens; six more settings are held per person;
 *  card answers are in the book. The 2 to 3 link.
 *  Run: node src/model/ownedAnswers.test.cjs
 *  Also on real backups: BW_REAL_BACKUP=<file> node src/model/ownedAnswers.test.cjs */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const O = await import("./owners.js");
  const P = await import("./people.js");
  const M = await import("./migrate.js");
  const St = await import("./store.js");
  const S = await import("./schema.js");
  const Pj = await import("./project.js");
  const A = await import("./appStore.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const deepFreeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };

  const child = { value: { relation: "children", name: "Miss Asha Rao", age: { age: 6, at: "2026-03-31" }, placeholder: false, from: { accountId: "acc_1" }, confirmed: true, doubt: null, printed: null }, source: "confirmed", at: "2026-10-22T12:00:00.000Z" };
  const wife = { value: { relation: "partner", name: "Mrs. Rita Rao", age: { age: 39, at: "2026-03-31" }, placeholder: false, from: null, confirmed: false, doubt: "second_partner", printed: null }, source: "policy", at: "2026-10-23T12:00:00.000Z" };
  const tick = { value: { relation: "parents", name: null, age: null, placeholder: true, from: null, confirmed: true }, source: "asked", at: "2026-10-01T00:00:00.000Z" };
  const names = { value: { names: ["Mr. Sam Rao", "SAM RAO"], candidates: [{ name: "S RAO", from: "acc_1" }], rejected: ["RITA RAO"] }, source: "policy", at: "2026-10-22T12:02:31.843Z" };
  const answers = () => ({ P01: { value: 41, source: "asked", at: "2026-10-01T00:00:00.000Z" }, "F:p-asha": child, "F:p-rita": wife, "F:h-parents": tick, "N:names": names });
  const withQA = (qa) => { const s = P.normalizeBook(St.emptyStore()); return { ...s, app: { profileQA: { byOwner: { self: qa } } } }; };

  await t("a named family member is a person, a tick with no name stays an answer, and the names go on 'me'", () => {
    const s = P.normalizeBook(deepFreeze(withQA({ answers: answers(), state: {} })));
    assert.deepStrictEqual(Object.keys(s.people).sort(), ["p-asha", "p-rita", "self"]);
    const a = s.people["p-asha"];
    assert.deepStrictEqual([a.name, a.relation, a.age, a.ageAsOf, a.confirmed, a.tracked, a.fromAccountId], ["Miss Asha Rao", "child", 6, "2026-03-31", true, false, "acc_1"]);
    assert.deepStrictEqual(S.validatePerson(a), []); assert.deepStrictEqual(S.validatePerson(s.people["p-rita"]), []);
    assert.strictEqual(s.people["p-rita"].doubt, "second_partner");
    const kept = s.app.profileQA.byOwner.self.answers;
    assert.deepStrictEqual(Object.keys(kept).sort(), ["F:h-parents", "P01"], "only the tick and the other answers stay answers");
    const me = s.people.self;
    assert.strictEqual(me.name, "Mr. Sam Rao", "'me' is named from the person's own answer");
    assert.strictEqual(me.confirmed, true);
    assert.deepStrictEqual(me.names.map((n) => [n.state, n.name]), [["confirmed", "Mr. Sam Rao"], ["confirmed", "SAM RAO"], ["candidate", "S RAO"], ["rejected", "RITA RAO"]]);
    assert.deepStrictEqual(S.validatePerson(me), []);
  });

  await t("what the screens read is exactly what they wrote", () => {
    const qa = { answers: answers(), state: { x: 1 } };
    const s = P.normalizeBook(withQA(qa));
    const seen = P.profileAnswersOf(s, "self", null);
    assert.deepStrictEqual(seen.answers, qa.answers);
    assert.deepStrictEqual(seen.state, qa.state);
    assert.strictEqual(P.profileAnswersOf(s, "self", null), seen, "the same object while nothing changed");
    assert.strictEqual(Pj.projectData(s).profileQA.answers["F:p-asha"].value.age.at, "2026-03-31");
  });

  await t("a book with no family and no names gives the answers back as they are", () => {
    const qa = { answers: { P01: { value: 1 } }, state: {} };
    const s = P.normalizeBook(withQA(qa));
    assert.strictEqual(P.profileAnswersOf(s, "self", null), s.app.profileQA.byOwner.self);
    assert.deepStrictEqual(Object.keys(s.people), ["self"]);
    assert.strictEqual(s.people.self.name, "Me");
  });

  await t("a screen's write files the family: added, changed and removed; and a no-op write changes nothing", () => {
    let st = P.normalizeBook(St.emptyStore());
    const set = (fn) => { const w = A.makeSetters((f) => { st = P.normalizeBook(typeof f === "function" ? f(st) : f); }, { profileQA: { answers: {}, state: {} } }); fn(w); };
    set((w) => w.setProfileQA((qa) => ({ ...qa, answers: { ...qa.answers, "F:p-asha": child, "F:h-parents": tick } })));
    assert.deepStrictEqual(Object.keys(st.people).sort(), ["p-asha", "self"]);
    const before = st;
    set((w) => w.setProfileQA((qa) => qa));
    assert.strictEqual(st, before, "same value: no change");
    set((w) => w.setProfileQA((qa) => ({ ...qa, answers: { ...qa.answers, "F:p-asha": { ...child, value: { ...child.value, confirmed: false, doubt: "not_ticked" } } } })));
    assert.strictEqual(st.people["p-asha"].confirmed, false); assert.strictEqual(st.people["p-asha"].doubt, "not_ticked");
    set((w) => w.setProfileQA((qa) => { const a = { ...qa.answers }; delete a["F:p-asha"]; return { ...qa, answers: a }; }));
    assert.deepStrictEqual(Object.keys(st.people), ["self"], "dropped from the answers, gone from the people");
    assert.ok("F:h-parents" in P.profileAnswersOf(st, "self", null).answers, "the tick stays");
  });

  await t("a name the person confirms names 'me'; the lists keep their order", () => {
    let st = P.normalizeBook(St.emptyStore());
    const set = (fn) => { const w = A.makeSetters((f) => { st = P.normalizeBook(typeof f === "function" ? f(st) : f); }, { profileQA: { answers: {}, state: {} } }); fn(w); };
    set((w) => w.setProfileQA((qa) => ({ ...qa, answers: { ...qa.answers, "N:names": { value: { names: [], candidates: [{ name: "Sam Rao", from: null }] }, source: "statement", at: "2026-10-01T00:00:00.000Z" } } })));
    assert.strictEqual(st.people.self.name, "Me", "a candidate is not yet the person's name");
    set((w) => w.setProfileQA((qa) => ({ ...qa, answers: { ...qa.answers, "N:names": { value: { names: ["Sam Rao"], candidates: [] }, source: "confirmed", at: "2026-10-02T00:00:00.000Z" } } })));
    assert.strictEqual(st.people.self.name, "Sam Rao");
    assert.deepStrictEqual(P.profileAnswersOf(st, "self", null).answers["N:names"].value, { names: ["Sam Rao"], candidates: [], rejected: [] });
  });

  await t("the six more settings are held per person, and the screens still see the self's value", () => {
    const app = { chatThreads: [{ id: 1 }], savedPrompts: ["a"], knowledgeStore: { items: {} }, freeCashSnoozeUntil: "2026-12-01", yearlyAnswers: { y: 1 }, cardAnswers: [{ key: "k" }], debtSchedules: [{ a: 1 }] };
    const s = P.normalizeBook({ ...St.emptyStore(), app });
    for (const k of ["chatThreads", "savedPrompts", "knowledgeStore", "freeCashSnoozeUntil", "yearlyAnswers", "cardAnswers"]) {
      assert.ok(O.isOwned(s.app[k]), k); assert.deepStrictEqual(s.app[k].byOwner.self, app[k], k);
    }
    assert.strictEqual(s.app.debtSchedules, app.debtSchedules, "a list tied to accounts is owned through the account's holder, not per person");
    const out = Pj.projectData(s);
    for (const k of Object.keys(app)) assert.deepStrictEqual(out[k], app[k], k);
  });

  await t("the 2 to 3 link brings a format 2 book up without losing anything, and leaves the one it was given alone", () => {
    const s2 = deepFreeze({ ...P.normalizeBook({ ...St.emptyStore(), app: { chatThreads: [{ id: 1 }], profileQA: { answers: answers(), state: {} } } }), schemaVersion: 2 });
    // build a real format 2 shape: family still inside the answers
    const f2 = deepFreeze({ ...St.emptyStore(), schemaVersion: 2, people: { self: P.selfPerson() }, app: { chatThreads: [{ id: 1 }], profileQA: { byOwner: { self: { answers: answers(), state: {} } } } } });
    const r = M.openSavedStore(f2);
    assert.strictEqual(r.status, "migrated"); assert.deepStrictEqual(r.steps, ["2 to 3"]); assert.strictEqual(r.store.schemaVersion, 3);
    assert.ok(r.store.people["p-asha"] && r.store.people["p-rita"]);
    assert.deepStrictEqual(r.store.app.chatThreads, { byOwner: { self: [{ id: 1 }] } });
    assert.strictEqual(Object.keys(f2.people).length, 1, "the book given is left as it was");
    assert.deepStrictEqual(Pj.projectData(r.store).profileQA.answers, answers());
    assert.ok(s2);
  });

  await t("a backup round trip: the store written out and read back gives the same answers and the same people", async () => {
    const B = await import("./backupV2.js");
    const s = P.normalizeBook(withQA({ answers: answers(), state: {} }));
    const file = B.buildBackupV2(s, "2026-12-13T00:00:00.000Z");
    const read = B.readBackup(JSON.parse(JSON.stringify(file)));
    assert.deepStrictEqual(read.report.problems, []);
    assert.deepStrictEqual(P.profileAnswersOf(read.store, "self", null).answers, answers());
    assert.deepStrictEqual(Object.keys(read.store.people).sort(), ["p-asha", "p-rita", "self"]);
  });

  const real = process.env.BW_REAL_BACKUP;
  if (real) await t("a real backup: the family and names come out as people and read back as the very same answers", () => {
    const file = JSON.parse(fs.readFileSync(real, "utf8")); const data = file.data || file;
    const flat = A.flattenBackupData(data);
    const { store } = A.storeFromLists(flat);
    const was = ((flat.profileQA && flat.profileQA.answers) || {});
    const now = Pj.projectData(store).profileQA;
    const strip = (a) => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, k === "N:names" ? { ...v, value: { names: v.value.names || [], candidates: v.value.candidates || [], rejected: v.value.rejected || [] } } : v]));
    assert.deepStrictEqual(strip((now && now.answers) || {}), strip(was)); // a backup made before the profile existed has none
    const famWas = Object.keys(was).filter((k) => k.startsWith("F:") && was[k].value && !was[k].value.placeholder && was[k].value.name).length;
    assert.strictEqual(Object.keys(store.people).filter((k) => k !== "self").length, famWas);
    Object.values(store.people).forEach((p) => assert.deepStrictEqual(S.validatePerson(p), [], p.id));
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.log("FAILED:", e.message); console.log(e.stack.split("\n").slice(0, 6).join("\n")); process.exit(1); });
