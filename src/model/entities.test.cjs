/** Tests for the entities added in V1b: Coverage, the loan schedule row, Policy,
 *  Merchant, Group and Rule (backlog 378, 383, 385, 390).
 *  Run: node src/model/entities.test.cjs */
(async () => {
  const assert = require("assert");
  const S = await import("./schema.js");
  const St = await import("./store.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const has = (problems, text) => problems.some((p) => p.includes(text));

  /* ---------------- Coverage ---------------- */

  t("a coverage record needs an account, a basis and a span", () => {
    const ok = { id: "c1", accountId: "bank1", basis: "observed", claimedFrom: "2026-01-01", claimedTo: "2026-01-31" };
    assert.deepStrictEqual(S.validateCoverage(ok), []);
    assert.ok(has(S.validateCoverage({ ...ok, basis: "guessed" }), "basis must be one of"));
    assert.ok(has(S.validateCoverage({ id: "c1", accountId: "a", basis: "observed" }), "needs a span"));
  });

  t("a span that ends before it starts is refused, claimed and observed alike", () => {
    assert.ok(has(S.validateCoverage({ id: "c1", accountId: "a", basis: "observed", claimedFrom: "2026-02-01", claimedTo: "2026-01-31" }), "claimedTo cannot fall before"));
    assert.ok(has(S.validateCoverage({ id: "c1", accountId: "a", basis: "observed", observedFrom: "2026-02-01", observedTo: "2026-01-31" }), "observedTo cannot fall before"));
  });

  t("a statement that prints no span is still valid: the rows alone can carry it", () => {
    assert.deepStrictEqual(S.validateCoverage({ id: "c1", accountId: "a", basis: "observed", observedFrom: "2026-01-02", observedTo: "2026-01-31", spanSource: "inferredFromRows" }), []);
  });

  t("how the span was arrived at is recorded, so an inferred gap can be shown as not stated", () => {
    const base = { id: "c1", accountId: "a", basis: "observed", claimedFrom: "2026-01-01", claimedTo: "2026-01-31" };
    ["claimed", "statementDate", "inferredFromRows"].forEach((v) => assert.deepStrictEqual(S.validateCoverage({ ...base, spanSource: v }), []));
    assert.ok(has(S.validateCoverage({ ...base, spanSource: "vibes" }), "spanSource must be one of"));
  });

  t("transactionCount is a whole number and never negative", () => {
    const base = { id: "c1", accountId: "a", basis: "observed", claimedFrom: "2026-01-01", claimedTo: "2026-01-31" };
    assert.deepStrictEqual(S.validateCoverage({ ...base, transactionCount: 0 }), []);
    assert.ok(has(S.validateCoverage({ ...base, transactionCount: -1 }), "never negative"));
    assert.ok(has(S.validateCoverage({ ...base, transactionCount: 1.5 }), "whole number"));
  });

  t("coverage is written with the document that produced it, and keyed so one upload gives one record", () => {
    let s = St.addAccount(St.emptyStore(), { id: "bank1", type: "bank" }).store;
    const cov = { accountId: "bank1", claimedFrom: "2026-01-01", claimedTo: "2026-01-31" };
    s = St.addCoverage(s, cov, { documentId: "doc1" }).store;
    s = St.addCoverage(s, cov, { documentId: "doc1" }).store;
    assert.strictEqual(Object.keys(s.coverage).length, 1);
    assert.strictEqual(Object.values(s.coverage)[0].documentId, "doc1");
    assert.strictEqual(Object.values(s.coverage)[0].basis, "observed");
    s = St.addCoverage(s, { accountId: "bank1", claimedFrom: "2026-02-01", claimedTo: "2026-02-28" }, { documentId: "doc2" }).store;
    assert.strictEqual(Object.keys(s.coverage).length, 2);
  });

  /* ---------------- Loan schedule row ---------------- */

  const row = (over) => ({ id: "r1", accountId: "loan1", dueDate: "2026-04-05", openingBalance: 100000, instalment: 10000, principal: 3000, interest: 7000, closingBalance: 97000, ...over });

  t("a loan schedule row is valid when its own arithmetic holds", () => {
    assert.deepStrictEqual(S.validateLoanScheduleRow(row()), []);
  });

  t("principal plus interest must equal the instalment", () => {
    assert.ok(has(S.validateLoanScheduleRow(row({ interest: 6000 })), "must equal the instalment"));
  });

  t("opening less principal must equal closing: interest does not reduce what is owed", () => {
    assert.ok(has(S.validateLoanScheduleRow(row({ closingBalance: 90000 })), "interest does not reduce what is owed"));
    // The row where interest IS wrongly subtracted is exactly what this catches.
    assert.ok(has(S.validateLoanScheduleRow(row({ closingBalance: 100000 - 10000 })), "interest does not reduce what is owed"));
  });

  t("a row is due until its instalment happens", () => {
    assert.deepStrictEqual(S.validateLoanScheduleRow(row({ status: "paid" })), []);
    assert.ok(has(S.validateLoanScheduleRow(row({ status: "pending" })), "status must be one of"));
    assert.strictEqual(St.addLoanScheduleRow(St.emptyStore(), row({ id: undefined })).added[0].status, "due");
  });

  t("rows are keyed by account and due date, so a schedule imported twice is one set", () => {
    let s = St.emptyStore();
    const r = { accountId: "loan1", dueDate: "2026-04-05", openingBalance: 100000, instalment: 10000, principal: 3000, interest: 7000, closingBalance: 97000 };
    s = St.addLoanScheduleRow(s, r, { documentId: "sch1" }).store;
    s = St.addLoanScheduleRow(s, r, { documentId: "sch1" }).store;
    assert.strictEqual(Object.keys(s.loanScheduleRows).length, 1);
    assert.strictEqual(Object.values(s.loanScheduleRows)[0].documentId, "sch1");
  });

  /* ---------------- Policy ---------------- */

  t("a policy carries its cover and the two values, each with its own date", () => {
    const p = { id: "pol1", accountId: "ins1", sumAssured: 5000000, premium: 24000,
      surrenderValue: { amount: 120000, asOf: "2026-03-31" }, fundValue: { amount: 450000, asOf: "2026-03-31" } };
    assert.deepStrictEqual(S.validatePolicy(p), []);
    assert.ok(has(S.validatePolicy({ ...p, fundValue: { amount: -1 } }), "fundValue.amount"));
    assert.ok(has(S.validatePolicy({ ...p, surrenderValue: 120000 }), "must be an object"));
    assert.ok(has(S.validatePolicy({ ...p, fundValue: { amount: 1, asOf: "2026-02-31" } }), "asOf must be a real calendar day"));
  });

  t("a term policy with no values at all is valid: most policies have none", () => {
    assert.deepStrictEqual(S.validatePolicy({ id: "pol2", accountId: "ins1", sumAssured: 10000000 }), []);
    assert.ok(has(S.validatePolicy({ id: "pol3" }), "needs the accountId"));
  });

  /* ---------------- Merchant, Group, Rule ---------------- */

  t("a merchant's default category must be one the app actually has", () => {
    assert.deepStrictEqual(S.validateMerchant({ id: "m1", name: "Swiggy", defaultCategory: "Expense" }), []);
    assert.ok(has(S.validateMerchant({ id: "m1", name: "Swiggy", defaultCategory: "Food" }), "defaultCategory must be one of"));
  });

  t("a rule says who made it, and its classification follows the same rules as an event's", () => {
    const r = { id: "ru1", pattern: "swiggy", source: "learned", scope: "counterparty", classification: { category: "Expense", subCategory: "Eating Out" } };
    assert.deepStrictEqual(S.validateRule(r), []);
    assert.ok(has(S.validateRule({ ...r, source: "system" }), "rule source must be one of"));
    assert.ok(has(S.validateRule({ ...r, scope: "description" }), "rule scope must be one of"));
    // A rule's classification is checked the same way an event's is, and a missing
    // link is reported rather than refused.
    assert.ok(has(S.validateRule({ ...r, classification: { category: "Spending" } }), "category must be one of"));
    assert.deepStrictEqual(S.validateRule({ ...r, classification: { category: "Transfer", subCategory: "Debt Payment" } }), []);
  });

  t("the six new entities are written and come back", () => {
    let s = St.emptyStore();
    s = St.addPolicy(s, { id: "pol1", accountId: "ins1", premium: 24000 }).store;
    s = St.addMerchant(s, { id: "m1", name: "Swiggy" }).store;
    s = St.addGroup(s, { id: "g1", name: "Eating Out" }).store;
    s = St.addRule(s, { id: "ru1", pattern: "swiggy", source: "learned" }).store;
    s = St.addCoverage(s, { accountId: "a1", claimedFrom: "2026-01-01", claimedTo: "2026-01-31" }, { documentId: "d1" }).store;
    s = St.addLoanScheduleRow(s, { accountId: "loan1", dueDate: "2026-04-05", principal: 3000, interest: 7000, instalment: 10000 }, { documentId: "s1" }).store;
    assert.deepStrictEqual(
      ["policies", "merchants", "groups", "rules", "coverage", "loanScheduleRows"].map((c) => Object.keys(s[c]).length),
      [1, 1, 1, 1, 1, 1]
    );
  });

  t("a bad write to any of them leaves the store exactly as it was", () => {
    const s = St.emptyStore();
    [["addPolicy", {}], ["addMerchant", { id: "m" }], ["addGroup", { id: "g" }], ["addRule", { id: "r" }],
     ["addCoverage", { accountId: "a" }], ["addLoanScheduleRow", { accountId: "l" }]].forEach(([fn, bad]) => {
      const r = St[fn](s, bad);
      assert.ok(r.problems.length, fn + " should have reported a problem");
      assert.strictEqual(r.store, s, fn + " changed the store");
    });
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
