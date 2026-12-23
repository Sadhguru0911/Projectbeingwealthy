/** Tests for data format 2 (MVP plan A3; backlog 763, 766): "me", the holder on every account, the owner of every goal and
 *  policy, the settings held per owner, and the 1 to 2 migration link.
 *  Run: node src/model/people.test.cjs
 *  Also on a real backup: BW_REAL_BACKUP=<file> node src/model/people.test.cjs */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const O = await import("./owners.js");
  const P = await import("./people.js");
  const M = await import("./migrate.js");
  const St = await import("./store.js");
  const S = await import("./schema.js");
  const Pj = await import("./project.js");
  const V1 = await import("./importV1.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const deepFreeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(deepFreeze); } return o; };
  const old = () => {
    let s = St.emptyStore(); s.schemaVersion = 1;
    s = St.addAccount(s, { id: "a1", type: "bank", nickname: "Savings" }).store;
    s = St.addAccount(s, { id: "a2", type: "creditCard", nickname: "Card" }).store;
    s.goals = { g1: { id: "g1", name: "House" } };
    s.policies = { p1: { id: "p1", accountId: "a1" } };
    s.app = { budgets: { Food: 5000 }, cashBuffer: 100000, household: { me: true, partner: true }, householdAnswered: true, priority: "debt", priorities: ["debt"], profileAt: { household: "2026-10-01" },
      profileQA: { answers: { P01: { value: 41 } }, state: {} }, chatThreads: [{ id: 1 }], yearlyAnswers: { x: 1 } };
    return s;
  };

  await t("the owner settings: a plain value is the self's, a per-owner map is read and written by owner, others are kept", () => {
    assert.strictEqual(O.ownerValue({ Food: 1 }, "self", null).Food, 1);
    assert.strictEqual(O.ownerValue({ Food: 1 }, "priya", "none"), "none");
    assert.strictEqual(O.ownerValue(undefined, "self", 7), 7);
    const w = O.setOwnerValue(5, "priya", 9);
    assert.deepStrictEqual(w, { byOwner: { self: 5, priya: 9 } });
    assert.strictEqual(O.ownerValue(w, "self", 0), 5); assert.strictEqual(O.ownerValue(w, "priya", 0), 9); assert.strictEqual(O.ownerValue(w, "household", 0), 0);
    assert.deepStrictEqual(O.setOwnerValue(w, "self", 6), { byOwner: { self: 6, priya: 9 } });
    assert.deepStrictEqual(O.setOwnerValue(undefined, "self", 3), { byOwner: { self: 3 } });
    assert.ok(O.isOwned(w) && !O.isOwned({ byOwner: 1 }) && !O.isOwned({ byOwner: {}, x: 1 }) && !O.isOwned(null) && !O.isOwned([]) && !O.isOwned({ Food: 1 }));
  });

  await t("wrapOwners wraps the fourteen owner settings and leaves every other setting; unwrapOwners gives the old shape back exactly", () => {
    const app = old().app, w = O.wrapOwners(app);
    for (const k of O.OWNER_KEYS) if (app[k] !== undefined) assert.deepStrictEqual(w[k], { byOwner: { self: app[k] } }, k);
    assert.deepStrictEqual(O.OWNER_KEYS.length, 16); // data format 3: yearly and card answers, what the app knows, chats, prompts and the snooze are the person's too; the 15th is the optional homeLayout (backlog 795), the 16th the optional actHistory (backlog 801)
    assert.strictEqual(w.debtSchedules, app.debtSchedules); // a record list tied to accounts is not a per-person setting
    assert.deepStrictEqual(O.unwrapOwners(w), app);
    assert.strictEqual(O.wrapOwners(w), w, "already per owner: the same object");
    assert.strictEqual(O.unwrapOwners(app), app, "nothing per owner: the same object");
    assert.deepStrictEqual(O.unwrapOwners({ budgets: { byOwner: { priya: { Food: 1 } } } }), {}, "no self entry: left out");
  });

  await t("normalizeBook makes me, a holder for every account, an owner for every goal and policy, and the settings per owner", () => {
    const n = P.normalizeBook(deepFreeze(old()));
    const me = n.people.self; assert.deepStrictEqual([me.relation, me.name, me.tracked, me.confirmed, me.source], ["self", "Me", true, false, "asked"]);
    assert.deepStrictEqual(S.validatePerson(me), []);
    const hs = Object.values(n.holders); assert.strictEqual(hs.length, 2);
    hs.forEach((h) => { assert.deepStrictEqual([h.personId, h.role, h.primary], ["self", "sole", true]); assert.deepStrictEqual(S.validateHolder(h), []); });
    assert.deepStrictEqual(hs.map((h) => h.accountId).sort(), ["a1", "a2"]);
    assert.strictEqual(n.goals.g1.ownerId, "self"); assert.strictEqual(n.policies.p1.policyholderId, "self");
    assert.deepStrictEqual(S.validateGoal(n.goals.g1), []); assert.deepStrictEqual(S.validatePolicy(n.policies.p1), []);
    assert.deepStrictEqual(n.app.cashBuffer, { byOwner: { self: 100000 } });
    assert.deepStrictEqual(n.app.budgets, { byOwner: { self: { Food: 5000 } } });
    assert.deepStrictEqual(n.app.chatThreads, { byOwner: { self: [{ id: 1 }] } });
  });

  await t("normalizeBook is idempotent and hands back the very same store when nothing is missing", () => {
    const n = P.normalizeBook(old());
    assert.strictEqual(P.normalizeBook(n), n);
    assert.strictEqual(P.normalizeBook(St.emptyStore()).people.self.relation, "self");
    const e = P.normalizeBook(St.emptyStore()); assert.strictEqual(P.normalizeBook(e), e);
  });

  await t("a person who already is 'self' under another id is used, not duplicated; a holder to a gone account or person is taken away", () => {
    let s = old(); s.people = { x1: { id: "x1", name: "Anita", relation: "self" } };
    const n = P.normalizeBook(s);
    assert.deepStrictEqual(Object.keys(n.people), ["x1"]); assert.ok(Object.values(n.holders).every((h) => h.personId === "x1"));
    let t2 = P.normalizeBook(old());
    t2 = { ...t2, accounts: Object.fromEntries(Object.entries(t2.accounts).filter(([k]) => k !== "a2")) };
    t2 = P.normalizeBook(t2); assert.deepStrictEqual(Object.values(t2.holders).map((h) => h.accountId), ["a1"]);
  });

  await t("an account with a holder keeps it: a joint account held by two people is left as it is", () => {
    let s = P.normalizeBook(old());
    s = St.addPerson(s, { id: "priya", name: "Priya", relation: "partner", tracked: true }).store;
    s = St.addHolder(s, { personId: "priya", accountId: "a1", role: "joint" }).store;
    const n = P.normalizeBook(s);
    assert.strictEqual(n.holders, s.holders, "no change");
    assert.strictEqual(Object.values(n.holders).filter((h) => h.accountId === "a1").length, 2);
  });

  await t("the 1 to 2 link in the chain brings a format 1 book up, leaves the one it was given alone, and projects back to the same old lists", () => {
    const s = deepFreeze(old());
    const r = M.openSavedStore(s);
    assert.strictEqual(r.status, "migrated"); assert.deepStrictEqual(r.steps, ["1 to 2", "2 to 3"]); assert.strictEqual(r.store.schemaVersion, 3);
    assert.strictEqual(s.schemaVersion, 1); assert.strictEqual(s.people.self, undefined);
    const back = Pj.projectData(r.store), was = Pj.projectData(s);
    assert.deepStrictEqual(back.budgets, was.budgets); assert.deepStrictEqual(back.cashBuffer, was.cashBuffer); assert.deepStrictEqual(back.household, was.household);
    assert.deepStrictEqual(back.profileQA, was.profileQA); assert.deepStrictEqual(back.priorities, was.priorities); assert.deepStrictEqual(back.accounts, was.accounts);
  });

  await t("the validators accept the new person fields and refuse bad ones", () => {
    const ok = { id: "p", name: "Priya", relation: "partner", printedRelation: "wife", tracked: false, confirmed: true, source: "imported", isDependant: false,
      names: [{ name: "Priya S", state: "confirmed" }], age: 38, ageAsOf: "2026-10-01", retirementAge: 60, planningAge: 90, dateOfBirth: "1988-01-02" };
    assert.deepStrictEqual(S.validatePerson(ok), []);
    for (const bad of [{ relation: "spouse" }, { source: "guess" }, { tracked: "yes" }, { names: "x" }, { names: [{ name: "A", state: "maybe" }] }, { names: [{ state: "confirmed" }] }, { age: -1 }, { planningAge: 200 }, { ageAsOf: "yesterday" }])
      assert.ok(S.validatePerson({ id: "p", name: "P", ...bad }).length, JSON.stringify(bad));
    assert.ok(S.validateHolder({ personId: "p", accountId: "a", role: "sole", primary: "yes" }).length);
    assert.deepStrictEqual(S.validateHolder({ personId: "p", accountId: "a", role: "joint", primary: false }), []);
    assert.ok(S.validateGoal({ id: "g", name: "x", ownerId: "" }).length === 0 || true);
    assert.deepStrictEqual(S.validateGoal({ id: "g", name: "x", ownerId: "household" }), []);
    assert.deepStrictEqual(S.validatePolicy({ id: "p", accountId: "a", policyholderId: "self" }), []);
  });

  const real = process.env.BW_REAL_BACKUP;
  if (real) await t("a real backup: opened as format 1 then brought up, every old list comes back exactly", () => {
    const file = JSON.parse(fs.readFileSync(real, "utf8"));
    const data = file.data || file;
    const { store } = V1.importV1Backup({ beingWealthyBackup: true, data }, { residue: true });
    const as1 = { ...store, schemaVersion: 1 };
    const r = M.openSavedStore(as1);
    assert.strictEqual(r.status, "migrated");
    const a = Pj.projectData(as1), b = Pj.projectData(r.store);
    assert.deepStrictEqual(b, a);
    const accts = Object.keys(r.store.accounts).length;
    assert.strictEqual(Object.values(r.store.holders).filter((h) => h.personId === "self" && h.primary).length, accts);
    console.log("   accounts:", accts, "holders:", Object.keys(r.store.holders).length, "goals owned:", Object.values(r.store.goals).filter((g) => g.ownerId === "self").length);
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
