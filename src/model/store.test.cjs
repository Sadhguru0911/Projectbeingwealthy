/** Tests for the model's writes (backlog 352, step V1).
 *  Run: node src/model/store.test.cjs */
(async () => {
  const assert = require("assert");
  const St = await import("./store.js");
  const S = await import("./schema.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const has = (problems, text) => problems.some((p) => p.includes(text));

  const base = () => St.addAccount(St.emptyStore(), { id: "bank1", type: "bank", nickname: "Savings" }).store;
  const ev = (over) => ({ accountId: "bank1", date: "2026-04-10", amount: 100, direction: "in", ...over });
  const doc = { documentId: "doc1", sourceType: "document" };

  t("an empty store has every collection and the schema version", () => {
    const s = St.emptyStore();
    ["people", "institutions", "accounts", "holders", "documents", "events", "positions", "instruments", "holdings", "goals", "allocations"]
      .forEach((c) => assert.deepStrictEqual(s[c], {}, c + " missing"));
    assert.strictEqual(s.schemaVersion, 3);
  });

  t("class is filled in from the type, so it can never disagree with it", () => {
    const r = St.addAccount(St.emptyStore(), { id: "c1", type: "creditCard" });
    assert.deepStrictEqual(r.problems, []);
    assert.strictEqual(r.store.accounts.c1.class, "liability");
    // Even a caller that insists on the wrong class gets the right one.
    assert.strictEqual(St.addAccount(St.emptyStore(), { id: "c2", type: "creditCard", class: "asset" }).store.accounts.c2.class, "liability");
  });

  t("a bad write leaves the store exactly as it was", () => {
    const s = base();
    const r = St.addAccount(s, { id: "x", type: "savings" });
    assert.ok(has(r.problems, "account type must be one of"));
    assert.strictEqual(r.store, s, "the same store object should come back");
    assert.deepStrictEqual(r.added, []);
  });

  t("writes never mutate: the store before a write is unchanged after it", () => {
    const s = base();
    const before = JSON.stringify(s);
    St.addEvents(s, [ev()], doc);
    assert.strictEqual(JSON.stringify(s), before);
  });

  t("every event in a batch is stamped with the document it came from", () => {
    const r = St.addEvents(base(), [ev(), ev({ date: "2026-04-11", amount: 250, direction: "out" })], doc);
    assert.deepStrictEqual(r.problems, []);
    assert.strictEqual(r.added.length, 2);
    r.added.forEach((e) => { assert.strictEqual(e.documentId, "doc1"); assert.strictEqual(e.sourceType, "document"); });
  });

  t("an event that names its own source keeps it, so a batch can mix a statement with an answer", () => {
    const r = St.addEvents(base(), [ev(), ev({ date: "2026-04-12", sourceType: "answer", documentId: undefined })], doc);
    assert.strictEqual(r.added[0].sourceType, "document");
    assert.strictEqual(r.added[1].sourceType, "answer");
  });

  t("a batch is all or nothing: one bad row writes none of them, and every problem is reported", () => {
    const r = St.addEvents(base(), [ev(), ev({ amount: -5 }), ev({ direction: "sideways" })], doc);
    assert.strictEqual(Object.keys(r.store.events).length, 0);
    assert.ok(has(r.problems, "event 2:"), r.problems);
    assert.ok(has(r.problems, "event 3:"), r.problems);
  });

  t("the same statement imported twice gives the same ids, so rows are not duplicated", () => {
    const rows = [ev(), ev({ date: "2026-04-11", amount: 250, direction: "out" })];
    const first = St.addEvents(base(), rows, doc);
    const second = St.addEvents(first.store, rows, doc);
    assert.strictEqual(Object.keys(second.store.events).length, 2);
  });

  t("two genuinely identical movements on one day are kept apart, not collapsed", () => {
    const r = St.addEvents(base(), [ev({ counterparty: "Shop" }), ev({ counterparty: "Shop" })], doc);
    assert.strictEqual(Object.keys(r.store.events).length, 2);
  });

  t("two payments of the same amount on the same day to different people are different events", () => {
    const r = St.addEvents(base(), [ev({ counterparty: "Asha" }), ev({ counterparty: "Bala" })], doc);
    assert.strictEqual(Object.keys(r.store.events).length, 2);
  });

  t("a position written twice from the same document on the same day is one reading", () => {
    let s = base();
    s = St.addPosition(s, { accountId: "bank1", asOf: "2026-03-31", value: 1000 }, doc).store;
    s = St.addPosition(s, { accountId: "bank1", asOf: "2026-03-31", value: 1000 }, doc).store;
    assert.strictEqual(Object.keys(s.positions).length, 1);
  });

  t("a classification is set as its own step, because the person confirms it in Review", () => {
    const added = St.addEvents(base(), [ev()], doc);
    const id = added.added[0].id;
    assert.strictEqual(added.store.events[id].classification, undefined);
    const r = St.classifyEvent(added.store, id, { category: "Income", subCategory: "Salary" });
    assert.deepStrictEqual(r.problems, []);
    assert.strictEqual(r.store.events[id].classification.category, "Income");
  });

  t("a classification that breaks the rules is refused and the event keeps what it had", () => {
    const added = St.addEvents(base(), [ev()], doc);
    const id = added.added[0].id;
    const r = St.classifyEvent(added.store, id, { category: "Spending" });
    assert.ok(has(r.problems, "category must be one of"));
    assert.strictEqual(r.store.events[id].classification, undefined);
  });

  t("a transfer with no account on the other side is still recorded, and the gap is visible", () => {
    const added = St.addEvents(base(), [ev()], doc);
    const id = added.added[0].id;
    const r = St.classifyEvent(added.store, id, { category: "Transfer", subCategory: "Debt Payment" });
    assert.deepStrictEqual(r.problems, []);
    assert.strictEqual(S.missingLink(r.store.events[id].classification), true);
  });

  t("classifying an event that does not exist is a problem, not a silent no-op", () => {
    assert.ok(has(St.classifyEvent(base(), "nope", { category: "Expense" }).problems, "no event with id"));
  });

  t("linking two events is symmetric and both must exist", () => {
    const r = St.addEvents(base(), [ev(), ev({ accountId: "bank1", date: "2026-04-11", amount: 100, direction: "out" })], doc);
    const [a, b] = r.added.map((e) => e.id);
    const linked = St.linkEvents(r.store, a, b);
    assert.deepStrictEqual(linked.problems, []);
    assert.strictEqual(linked.store.events[a].linkedEventId, b);
    assert.strictEqual(linked.store.events[b].linkedEventId, a);
    assert.ok(has(St.linkEvents(r.store, a, "missing").problems, "no event with id missing"));
    assert.ok(has(St.linkEvents(r.store, a, a).problems, "cannot be linked to itself"));
  });

  t("the same person cannot be added to the same account twice in the same role", () => {
    let s = base();
    s = St.addHolder(s, { personId: "me", accountId: "bank1", role: "sole" }).store;
    s = St.addHolder(s, { personId: "me", accountId: "bank1", role: "sole" }).store;
    assert.strictEqual(Object.keys(s.holders).length, 1);
    s = St.addHolder(s, { personId: "partner", accountId: "bank1", role: "joint" }).store;
    assert.strictEqual(Object.keys(s.holders).length, 2);
  });

  t("an allocation records a goal's claim on an account with its own amount", () => {
    let s = base();
    s = St.addGoal(s, { id: "g1", name: "Emergency fund", targetAmount: 300000 }).store;
    const r = St.addAllocation(s, { id: "al1", goalId: "g1", accountId: "bank1", amount: 120000 });
    assert.deepStrictEqual(r.problems, []);
    assert.strictEqual(r.store.allocations.al1.amount, 120000);
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
