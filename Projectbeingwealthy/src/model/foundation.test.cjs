/** Tests for V5.1 (backlog 352, 403; V5_SCOPE.md section 7): the model definitions the gap
 *  analysis settled, replace and remove, and the version 2 store.
 *  Run: node src/model/foundation.test.cjs */
(async () => {
  const assert = require("assert");
  const S = await import("./schema.js");
  const St = await import("./store.js");
  const I = await import("./storageInterface.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const has = (problems, text) => problems.some((p) => p.includes(text));

  /* ---------------- V5.1a: the definitions ---------------- */

  const ev = { id: "e1", accountId: "a", date: "2026-01-05", amount: 10, direction: "out", sourceType: "typed" };

  await t("an event may carry its parts, channel, reference and counterparty type", () => {
    assert.deepStrictEqual(S.validateEvent({ ...ev, parts: { mode: "UPI", reference: "123" }, channel: "UPI", reference: "123", counterpartyType: "person" }), []);
    assert.ok(has(S.validateEvent({ ...ev, counterpartyType: "robot" }), "counterpartyType must be one of"));
    assert.ok(has(S.validateEvent({ ...ev, parts: "UPI" }), "parts must be an object"));
    assert.ok(has(S.validateEvent({ ...ev, channel: 5 }), "channel must be text"));
    assert.deepStrictEqual(S.validateEvent({ ...ev, description: "UPI/123/SWIGGY" }), []);
    assert.ok(has(S.validateEvent({ ...ev, description: 5 }), "description must be text"));
  });

  await t("the four decision flags and hand-edited must be true or false when present", () => {
    assert.deepStrictEqual(S.validateEvent({ ...ev, merchantLocked: true, noLinkedAccount: false, transferDismissed: false, pendingAccountName: "HDFC Loan", handEdited: true }), []);
    assert.ok(has(S.validateEvent({ ...ev, merchantLocked: "yes" }), "merchantLocked must be true or false"));
    assert.ok(has(S.validateEvent({ ...ev, pendingAccountName: 3 }), "pendingAccountName must be text"));
  });

  await t("an EPF contribution's wage month is a month, not a day", () => {
    assert.deepStrictEqual(S.validateEvent({ ...ev, wageMonth: "2023-03" }), []);
    assert.ok(has(S.validateEvent({ ...ev, wageMonth: "2023-13" }), "wageMonth must be a month"));
    assert.ok(has(S.validateEvent({ ...ev, wageMonth: "2023-03-01" }), "wageMonth must be a month"));
  });

  await t("an account's identifiers are limited to the known ones and are text as printed", () => {
    assert.deepStrictEqual(S.validateAccount({ id: "a", type: "bank", identifiers: { accountLast4: "1234", ifsc: "SCBL0036001" } }), []);
    assert.ok(has(S.validateAccount({ id: "a", type: "bank", identifiers: { pin: "1234" } }), 'identifier "pin" is not one of'));
    assert.ok(has(S.validateAccount({ id: "a", type: "bank", identifiers: { accountLast4: 1234 } }), "must be text as printed"));
  });

  await t("a document may carry the moment of import to the millisecond", () => {
    assert.deepStrictEqual(S.validateDocument({ id: "d", importedAt: "2026-08-31", importedAtMs: 1788179262602 }), []);
    assert.ok(has(S.validateDocument({ id: "d", importedAtMs: "yesterday" }), "importedAtMs must be a millisecond timestamp"));
  });

  await t("a goal keeps its created-on day beside its target date, and its plan fields", () => {
    const g = { id: "g", name: "Education", createdOn: "2026-09-03", targetDate: "2036-09-03", yearsToGoal: 10,
      sipPlannedMonthly: 10000, sipStartDate: "2026-10-01", fundingMethod: "sip", reserveMonthly: 0, manualLumpsumAllocation: 0 };
    assert.deepStrictEqual(S.validateGoal(g), []);
    assert.ok(has(S.validateGoal({ ...g, createdOn: "last week" }), "createdOn must be a real calendar day"));
    assert.ok(has(S.validateGoal({ ...g, sipPlannedMonthly: -1 }), "sipPlannedMonthly must be a number and never negative"));
    assert.ok(has(S.validateGoal({ ...g, yearsToGoal: -2 }), "yearsToGoal must be a number"));
    assert.deepStrictEqual(S.validateGoal({ ...g, sipStartDate: "" }), [], "the app stores an empty start date for a goal with no plan");
  });

  await t("an instrument keeps its type and its asset class as text, and neither is required", () => {
    assert.deepStrictEqual(S.validateInstrument({ id: "i", name: "Fund" }), []);
    assert.deepStrictEqual(S.validateInstrument({ id: "i", name: "Fund", instrumentType: "NPS", assetClass: "Equity" }), []);
    assert.ok(has(S.validateInstrument({ id: "i", name: "Fund", assetClass: 5 }), "assetClass must be text"));
  });

  await t("a change names the event, the field, the moment and what changed it", () => {
    const c = { id: "c1", eventId: "e1", field: "category", from: "Expense", to: "Income", at: "2026-10-28T10:00:00.000Z", by: "you" };
    assert.deepStrictEqual(S.validateChange(c), []);
    assert.ok(has(S.validateChange({ ...c, by: "someone" }), "must say what changed it"));
    assert.ok(has(S.validateChange({ ...c, eventId: "" }), "eventId"));
    assert.deepStrictEqual(St.addChange(St.emptyStore(), c).problems, []);
    assert.ok(St.addChange(St.emptyStore(), c).store.changes.c1);
  });

  /* ---------------- replace and remove ---------------- */

  await t("putRecord adds, then replaces by id, and validates like any other write", () => {
    let s = St.putRecord(St.emptyStore(), "accounts", { id: "a", type: "bank", nickname: "Main" }).store;
    assert.strictEqual(s.accounts.a.class, "asset", "the class follows the type");
    s = St.putRecord(s, "accounts", { id: "a", type: "bank", nickname: "Renamed" }).store;
    assert.strictEqual(Object.keys(s.accounts).length, 1);
    assert.strictEqual(s.accounts.a.nickname, "Renamed");
    const bad = St.putRecord(s, "accounts", { id: "b", type: "spaceship" });
    assert.ok(bad.problems.length && bad.store === s, "a refused record leaves the store as it was");
    assert.ok(has(St.putRecord(s, "nope", { id: "x" }).problems, "there is no collection"));
    assert.ok(has(St.putRecord(s, "groups", { name: "Eating Out" }).problems, "needs an id"));
  });

  await t("removeRecord removes by id and removing what is not there is not a problem", () => {
    let s = St.putRecord(St.emptyStore(), "rules", { id: "r", pattern: "swiggy", source: "learned" }).store;
    const r = St.removeRecord(s, "rules", "r");
    assert.deepStrictEqual(r.store.rules, {});
    assert.strictEqual(s.rules.r.pattern, "swiggy", "the earlier store is untouched");
    const again = St.removeRecord(r.store, "rules", "r");
    assert.deepStrictEqual(again.problems, []);
    assert.strictEqual(again.store, r.store, "nothing changed, so the same store comes back");
  });

  /* ---------------- the version 2 store ---------------- */

  await t("the store has the three new collections and a round trip through the adapter keeps them", async () => {
    let s = St.addChange(St.emptyStore(), { id: "c1", eventId: "e1", field: "category", at: "2026-10-28", by: "rule" }).store;
    s = { ...s, app: { budgets: { Food: 5000 } }, held: { transactions: [{ id: "weird" }] } };
    const adapter = I.createMemoryAdapter();
    const saved = await I.saveStore(adapter, s);
    assert.ok(saved.ok, JSON.stringify(saved));
    const back = await I.loadStore(adapter);
    assert.deepStrictEqual(back, s);
    assert.deepStrictEqual(I.COLLECTION_NAMES.filter((n) => ["changes", "app", "held"].includes(n)), ["changes", "app", "held"]);
  });

  await t("saveChanged rewrites only the collection that changed", async () => {
    const adapter = I.createMemoryAdapter();
    const a = St.emptyStore();
    await I.saveStore(adapter, a);
    const b = St.putRecord(a, "rules", { id: "r", pattern: "x", source: "typed" }).store;
    const r = await I.saveChanged(adapter, a, b);
    assert.deepStrictEqual(r.written, ["rules"]);
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
