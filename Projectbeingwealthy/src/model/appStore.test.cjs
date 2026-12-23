/** Tests for V5.1e (backlog 352; V5_SCOPE.md section 7): what the app needs to hold one store.
 *  Run: node src/model/appStore.test.cjs */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const A = await import("./appStore.js");
  const P = await import("./project.js");
  const R = await import("./residue.js");
  const St = await import("./store.js");
  const I = await import("./storageInterface.js");
  const O = await import("./owners.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const DEFAULTS = { budgets: {}, cashBuffer: 0, chatThreads: [], savedPrompts: [], knowledgeStore: { items: [] }, freeCashSnoozeUntil: "", household: { me: true }, householdAnswered: false, priority: null, priorities: [], profileAt: {}, profileQA: { answers: {} }, yearlyAnswers: {}, debtSchedules: [], otherInvestments: [] };

  /** A fake of React's setter: it holds the state and applies an updater function. */
  const harness = () => {
    let state = St.emptyStore();
    const setStore = (f) => { state = typeof f === "function" ? f(state) : f; };
    return { setters: A.makeSetters(setStore, DEFAULTS), get: () => state, set: (s) => { state = s; } };
  };

  await t("a store is built from the app's lists, settings flat in app, and the lists come back from it", () => {
    const flat = A.flattenBackupData(fixture.data);
    const { store, report } = A.storeFromLists(flat);
    assert.deepStrictEqual(report.problems.filter((p) => !/transaction/.test(p)), []);
    assert.deepStrictEqual(O.ownerValue(store.app.household, "self"), fixture.data.profile.household, "the one person's setting is the self's entry (data format 2)");
    assert.ok(store.people.self && Object.keys(store.holders).length === Object.keys(store.accounts).length, "me, and a holder on every account");
    assert.ok(!("profile" in store.app) && !("cardAnswers" in store.app));
    const out = P.projectData(store);
    assert.strictEqual(out.transactions.length, fixture.data.transactions.length);
    assert.strictEqual(out.accounts.length, fixture.data.accounts.length);
  });

  await t("flattening a backup moves the profile answers out of `profile` and leaves cardAnswers to their own key", () => {
    const f = A.flattenBackupData({ profile: { profileQA: { a: 1 }, priorities: ["x"] }, cardAnswers: [1], budgets: { a: 1 } });
    assert.deepStrictEqual(f, { profileQA: { a: 1 }, priorities: ["x"], budgets: { a: 1 } });
  });

  await t("the stamp is the same for the same content, ignores the stamp itself, and changes with any change", () => {
    const blob = { transactions: [{ id: "a", amount: 1 }], budgets: {} };
    const s = A.stampOfBlob(blob);
    assert.strictEqual(A.stampOfBlob({ ...blob }), s);
    assert.strictEqual(A.stampOfBlob({ ...blob, storeStamp: s }), s, "the stamp written into the copy does not change it");
    assert.notStrictEqual(A.stampOfBlob({ ...blob, budgets: { a: 1 } }), s);
    assert.notStrictEqual(A.stampOfBlob({ transactions: [{ id: "a", amount: 2 }], budgets: {} }), s);
  });

  await t("a setting that was never written reads as its default, and writing the default changes nothing", () => {
    const h = harness();
    const before = h.get();
    h.setters.setBudgets(DEFAULTS.budgets);
    assert.strictEqual(h.get(), before, "no change, no new store");
    h.setters.setBudgets((b) => ({ ...b, Food: 10 }));
    assert.deepStrictEqual(O.ownerValue(h.get().app.budgets, "self"), { Food: 10 });
    assert.deepStrictEqual(h.get().app.budgets, { byOwner: { self: { Food: 10 } } }, "held per owner");
    h.setters.setCashBuffer(5); h.setters.setCashBuffer((x) => x + 1);
    assert.strictEqual(O.ownerValue(h.get().app.cashBuffer, "self"), 6);
    const now = h.get();
    h.setters.setCashBuffer(6);
    assert.strictEqual(h.get(), now, "the same value is not a change");
  });

  await t("every setter the app uses exists and writes the setting it names", () => {
    const h = harness();
    const pairs = { setBudgets: "budgets", setCashBuffer: "cashBuffer", setChatThreads: "chatThreads", setSavedPrompts: "savedPrompts", setKnowledgeStore: "knowledgeStore", setFreeCashSnoozeUntil: "freeCashSnoozeUntil", setHomeLayout: "homeLayout", setActHistory: "actHistory", setHousehold: "household", setHouseholdAnsweredRaw: "householdAnswered", setPriority: "priority", setPrioritiesState: "priorities", setProfileAt: "profileAt", setProfileQA: "profileQA", setYearlyAnswers: "yearlyAnswers", setOtherInvestments: "otherInvestments" };
    for (const [fn, key] of Object.entries(pairs)) {
      assert.strictEqual(typeof h.setters[fn], "function", fn);
      h.setters[fn]("marker-" + key);
      assert.strictEqual(O.OWNER_KEYS.includes(key) ? O.ownerValue(h.get().app[key], "self") : h.get().app[key], "marker-" + key, key);
    }
    for (const fn of ["setTransactions", "setRulesRaw", "setMerchantAliases", "setGoals", "setAccounts", "setHoldingSnapshots", "setDebtSchedules"]) assert.strictEqual(typeof h.setters[fn], "function", fn);
  });

  await t("the owner settings are written under the owner the screens show; another owner's value is kept and not read by the self", () => {
    let who = "self";
    let state = St.emptyStore();
    const setters = A.makeSetters((f) => { state = typeof f === "function" ? f(state) : f; }, DEFAULTS, () => who);
    setters.setCashBuffer(100); who = "priya"; setters.setCashBuffer(50); setters.setBudgets({ Food: 9 });
    assert.deepStrictEqual(state.app.cashBuffer, { byOwner: { self: 100, priya: 50 } });
    assert.deepStrictEqual(O.ownerValue(state.app.budgets, "self", DEFAULTS.budgets), {}, "the self has no budget of their own yet");
    who = "self"; setters.setCashBuffer((x) => x + 1);
    assert.deepStrictEqual(state.app.cashBuffer, { byOwner: { self: 101, priya: 50 } });
    const unchanged = state; setters.setCashBuffer(101); assert.strictEqual(state, unchanged);
    assert.strictEqual(P.projectData(state).cashBuffer, 101, "a version 1 backup and the old copy get the self's value");
  });

  await t("the list setters take a value or an updater, like React's, and a bad value is an empty list", () => {
    const h = harness();
    h.setters.setAccounts([{ id: "a1", institution: "B", nickname: "Main", type: "bank" }]);
    h.setters.setTransactions((prev) => [...prev, { id: "t1", accountId: "a1", date: "2026-01-05", amount: 5, direction: "debit", merchant: "Shop", category: "Expense", subCategory: "Food" }]);
    assert.strictEqual(P.projectTransactions(h.get()).length, 1);
    h.setters.setTransactions((prev) => prev.map((x) => ({ ...x, amount: 9 })));
    assert.strictEqual(P.projectTransactions(h.get())[0].amount, 9);
    h.setters.setTransactions(undefined);
    assert.strictEqual(P.projectTransactions(h.get()).length, 0);
    h.setters.setRulesRaw([{ id: "r1", pattern: "shop", category: "Expense", subCategory: "Food", source: "learned", priority: 1 }]);
    assert.strictEqual(P.projectRules(h.get()).length, 1);
  });

  await t("handing a screen's own list back to its setter is not a change", () => {
    const h = harness();
    const { store } = A.storeFromLists(A.flattenBackupData(fixture.data));
    h.set(store);
    const list = P.projectTransactions(h.get());
    h.setters.setTransactions(list);
    assert.strictEqual(h.get(), store);
    h.setters.setTransactions((x) => x);
    assert.strictEqual(h.get(), store);
    const rules = P.projectRules(h.get());
    h.setters.setRulesRaw((prev) => prev.map((r) => ({ ...r })));
    assert.strictEqual(h.get(), store, "equal copies are not changes");
    assert.strictEqual(P.projectRules(h.get()), rules, "and the list is the same array");
  });

  await t("saving: the first save writes everything, the next only what changed, and a refusing store is reported", async () => {
    const adapter = I.createMemoryAdapter();
    const { store } = A.storeFromLists(A.flattenBackupData(fixture.data));
    assert.strictEqual(await A.hasSavedStore(adapter), false);
    assert.strictEqual(await A.writeSavedStore(adapter, null, store), true);
    assert.strictEqual(await A.hasSavedStore(adapter), true);
    const next = { ...store, app: { ...store.app, cashBuffer: 7 } };
    const writes = []; const spy = { ...adapter, putCollection: async (n, v) => { writes.push(n); return adapter.putCollection(n, v); } };
    assert.strictEqual(await A.writeSavedStore(spy, store, next), true);
    assert.deepStrictEqual(writes, ["app"], "only the collection that changed");
    const back = await A.readSavedStore(adapter);
    assert.ok(R.deepEqual(back.events, store.events));
    assert.strictEqual(await A.writeSavedStore(I.createFailingAdapter(), null, store), false);
    assert.strictEqual(await A.readSavedStore({ getCollection: async () => { throw new Error("boom"); } }), null);
  });

  await t("V5.3c: merchant groups (the setting) and a row's group id survive the store, and a setting round-trips through its setter", () => {
    const h = harness();
    h.setters.setAccounts([{ id: "a1", institution: "B", nickname: "Main", type: "bank" }]);
    const links = { groups: [{ id: "mg_rapido", name: "Rapido", members: ["Rapido", "Roppen"], createdAt: "2026-11-16T00:00:00Z" }], notSame: ["a|b"], later: { "x||y": 3 } };
    h.setters.setMerchantLinks(links);
    h.setters.setTransactions([{ id: "t1", accountId: "a1", date: "2026-01-05", amount: 5, direction: "debit", merchant: "Rapido", category: "Expense", subCategory: "Transport", merchantGroupId: "mg_rapido" }]);
    assert.deepStrictEqual(h.get().app.merchantLinks, links);
    assert.strictEqual(P.projectTransactions(h.get())[0].merchantGroupId, "mg_rapido", "the row keeps its group id");
    const flat = A.flattenBackupData(P.projectData(h.get()));
    assert.deepStrictEqual(flat.merchantLinks || A.storeFromLists(flat).store.app.merchantLinks, links, "and the backup carries the setting");
    const back = A.storeFromLists({ ...flat, merchantLinks: links }).store;
    assert.deepStrictEqual(back.app.merchantLinks, links);
    assert.strictEqual(P.projectTransactions(back)[0].merchantGroupId, "mg_rapido");
  });

  await t("A5: the other holders' names stay on the account through the store, the projection and a backup", async () => {
    const accts = [{ id: "a1", institution: "HDFC Bank", nickname: "Joint", type: "bank", uploadHistory: [], coHolderNames: ["ANKITA AGRAWAL"] }, { id: "a2", institution: "ICICI", nickname: "Own", type: "bank", uploadHistory: [] }];
    const store = A.storeFromLists({ accounts: accts, transactions: [], rules: [] }).store;
    const out = P.projectAccounts(store);
    assert.deepStrictEqual(out.find((a) => a.id === "a1").coHolderNames, ["ANKITA AGRAWAL"]);
    assert.strictEqual(out.find((a) => a.id === "a2").coHolderNames, undefined, "an account with none carries none");
    const again = P.projectAccounts(A.storeFromLists({ accounts: out, transactions: [], rules: [] }).store);
    assert.deepStrictEqual(again.find((a) => a.id === "a1").coHolderNames, ["ANKITA AGRAWAL"], "and a second round trip keeps them");
  });

  await t("a policy's link to its fund account (who made it, what was refused) and the fund account's policy number survive the store", async () => {
    const accts = [{ id: "p1", institution: "Tata AIA", nickname: "Whole life", type: "insurance", uploadHistory: [], policy: { fields: { policyNumber: { value: "U123456789" } }, lists: {}, fundLink: { accountId: "f1", by: "you" }, fundLinkNo: ["f9"] } },
      { id: "f1", institution: "Tata AIA", nickname: "Tata AIA", type: "mutualFund", uploadHistory: [], identifiers: { policyNumber: "U123456789" } }];
    const back = P.projectAccounts(A.storeFromLists({ accounts: accts, transactions: [], rules: [] }).store);
    assert.deepStrictEqual(back.find((a) => a.id === "p1").policy.fundLink, { accountId: "f1", by: "you" });
    assert.deepStrictEqual(back.find((a) => a.id === "p1").policy.fundLinkNo, ["f9"]);
    assert.strictEqual(back.find((a) => a.id === "f1").identifiers.policyNumber, "U123456789");
  });

  await t("the Home layout setting (backlog 795) is optional: absent reads as the standard layout, present goes through the store and back, and one person's is not another's", () => {
    const lay = { large: true, see: { order: ["m2", "m1"], hidden: { t5: true } } };
    const bare = A.storeFromLists({ accounts: [], transactions: [], rules: [] }).store;
    assert.strictEqual(bare.app && bare.app.homeLayout, undefined, "a book without it gains nothing");
    assert.strictEqual(O.ownerValue(bare.app && bare.app.homeLayout, "self"), undefined);
    const kept = A.storeFromLists({ accounts: [], transactions: [], rules: [], homeLayout: lay }).store;
    assert.deepStrictEqual(O.ownerValue(kept.app.homeLayout, "self"), lay);
    let state = bare, who = "self";
    const setters = A.makeSetters((f) => { state = typeof f === "function" ? f(state) : f; }, DEFAULTS, () => who);
    setters.setHomeLayout(lay); who = "priya"; setters.setHomeLayout({ large: false });
    assert.deepStrictEqual(O.ownerValue(state.app.homeLayout, "self"), lay);
    assert.deepStrictEqual(O.ownerValue(state.app.homeLayout, "priya"), { large: false });
  });

  await t("the Act history setting (backlog 801) is optional: absent reads as empty, present goes through the store and back, and one person's is not another's", () => {
    const hist = [{ key: "stale:acc1", title: "AU Small Finance Bank: last statement 31 Jul", section: "questions", outcome: "answered", at: "2026-12-17T10:00:00Z" }];
    const bare = A.storeFromLists({ accounts: [], transactions: [], rules: [] }).store;
    assert.strictEqual(bare.app && bare.app.actHistory, undefined, "a book without it gains nothing");
    const kept = A.storeFromLists({ accounts: [], transactions: [], rules: [], actHistory: hist }).store;
    assert.deepStrictEqual(O.ownerValue(kept.app.actHistory, "self"), hist);
    let state = bare, who = "self";
    const setters = A.makeSetters((f) => { state = typeof f === "function" ? f(state) : f; }, DEFAULTS, () => who);
    setters.setActHistory(hist); who = "priya"; setters.setActHistory([]);
    assert.deepStrictEqual(O.ownerValue(state.app.actHistory, "self"), hist);
    assert.deepStrictEqual(O.ownerValue(state.app.actHistory, "priya"), []);
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
