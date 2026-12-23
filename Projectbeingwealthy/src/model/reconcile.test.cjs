/** Tests for the one reconciliation check (backlog 352 and 355, step V1).
 *  Run: node src/model/reconcile.test.cjs */
(async () => {
  const assert = require("assert");
  const St = await import("./store.js");
  const R = await import("./reconcile.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const doc = { documentId: "doc1", sourceType: "document" };
  const APRIL = { from: "2026-04-01", to: "2026-04-30" };

  /** An account with an opening reading, a closing reading, and the rows between. */
  function make(type, opening, closing, rows) {
    let s = St.addAccount(St.emptyStore(), { id: "a1", type }).store;
    if (opening != null) s = St.addPosition(s, { accountId: "a1", asOf: "2026-03-31", value: opening }, doc).store;
    if (closing != null) s = St.addPosition(s, { accountId: "a1", asOf: "2026-04-30", value: closing }, { documentId: "doc2", sourceType: "document" }).store;
    const r = St.addEvents(s, (rows || []).map((x) => ({ accountId: "a1", ...x })), doc);
    assert.deepStrictEqual(r.problems, [], JSON.stringify(r.problems));
    return r.store;
  }

  t("a bank account balances: opening plus money in less money out", () => {
    const s = make("bank", 1000, 1300, [
      { date: "2026-04-05", amount: 500, direction: "in" },
      { date: "2026-04-20", amount: 200, direction: "out" },
    ]);
    const r = R.reconcile(s, "a1", APRIL);
    assert.strictEqual(r.ran, true);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.expected, 1300);
    assert.strictEqual(r.difference, 0);
  });

  t("a missing row is caught, and the difference says by how much", () => {
    const s = make("bank", 1000, 1300, [{ date: "2026-04-05", amount: 500, direction: "in" }]);
    const r = R.reconcile(s, "a1", APRIL);
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.expected, 1500);
    assert.strictEqual(r.difference, -200);
    assert.ok(r.reason.includes("the statement says 1300"));
  });

  t("paise add up without float noise failing a check that should pass", () => {
    const s = make("bank", 0, 0.3, [
      { date: "2026-04-05", amount: 0.1, direction: "in", counterparty: "a" },
      { date: "2026-04-06", amount: 0.2, direction: "in", counterparty: "b" },
    ]);
    assert.strictEqual(R.reconcile(s, "a1", APRIL).ok, true);
  });

  t("a credit card balances: opening plus spending less payments", () => {
    const s = make("creditCard", 5000, 2500, [
      { date: "2026-04-02", amount: 1500, direction: "out" },
      { date: "2026-04-15", amount: 4000, direction: "in" },
    ]);
    assert.strictEqual(R.reconcile(s, "a1", APRIL).ok, true);
  });

  t("a loan balances on principal alone: the interest paid does not reduce it", () => {
    const s = make("debt", 100000, 97000, [
      { date: "2026-04-05", amount: 3000, direction: "in", classification: { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "bank1" } },
      { date: "2026-04-05", amount: 7000, direction: "out", classification: { category: "Expense", subCategory: "Interest" } },
    ]);
    const r = R.reconcile(s, "a1", APRIL);
    assert.strictEqual(r.ok, true);
    assert.ok(r.identity.includes("Interest is a cost"));
  });

  t("a loan with an unclassified row does not run the check at all, rather than passing it", () => {
    const s = make("debt", 100000, 97000, [{ date: "2026-04-05", amount: 3000, direction: "in" }]);
    const r = R.reconcile(s, "a1", APRIL);
    assert.strictEqual(r.ran, false);
    assert.strictEqual(r.ok, null);
    assert.strictEqual(r.unknownEvents, 1);
    assert.ok(r.reason.includes("was not run"));
  });

  t("a PF account balances: contributions and interest in, withdrawals out", () => {
    const s = make("otherInvestment", 120000, 147800, [
      { date: "2026-04-30", amount: 1800, direction: "in", counterparty: "employee" },
      { date: "2026-04-30", amount: 550, direction: "in", counterparty: "employer" },
      { date: "2027-03-31", amount: 0, direction: "in", counterparty: "ignored outside the period" },
      { date: "2026-04-15", amount: 25450, direction: "in", counterparty: "interest" },
    ]);
    assert.strictEqual(R.reconcile(s, "a1", APRIL).ok, true);
  });

  t("a market account is not failed: the difference is growth, which is the remainder", () => {
    const s = make("mutualFund", 50000, 58000, [
      { date: "2026-04-05", amount: 5000, direction: "in", classification: { category: "Investment", subCategory: "Add", linkedAccountId: "bank1" } },
    ]);
    const r = R.reconcile(s, "a1", APRIL);
    assert.strictEqual(r.ran, true);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.growth, 3000);
    assert.strictEqual(r.difference, null);
  });

  t("a redemption reduces what growth has to explain", () => {
    const s = make("demat", 50000, 40000, [
      { date: "2026-04-05", amount: 12000, direction: "out", classification: { category: "Investment", subCategory: "Redemption", linkedAccountId: "bank1" } },
    ]);
    assert.strictEqual(R.reconcile(s, "a1", APRIL).growth, 2000);
  });

  t("an insurance policy has nothing to reconcile and says so", () => {
    const s = make("insurance", 1000, 1000, []);
    const r = R.reconcile(s, "a1", APRIL);
    assert.strictEqual(r.ran, false);
    assert.ok(r.reason.includes("holds no balance of its own"));
  });

  t("without an opening or a closing the check does not run, and says which is missing", () => {
    assert.ok(R.reconcile(make("bank", null, 1300, []), "a1", APRIL).reason.includes("no opening balance"));
    assert.ok(R.reconcile(make("bank", 1000, null, []), "a1", APRIL).reason.includes("no closing balance"));
    assert.ok(R.reconcile(make("bank", 1000, 1300, []), "a1", {}).reason.includes("a period with a from and a to date"));
    assert.ok(R.reconcile(make("bank", 1000, 1300, []), "nope", APRIL).reason.includes("no such account"));
  });

  t("a statement's own printed opening and closing can be used before anything is saved", () => {
    const s = make("bank", null, null, [{ date: "2026-04-05", amount: 500, direction: "in" }]);
    const r = R.reconcile(s, "a1", APRIL, { opening: 1000, closing: 1500 });
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.expected, 1500);
  });

  t("a closing reading from an earlier day is not taken as the period's closing", () => {
    let s = St.addAccount(St.emptyStore(), { id: "a1", type: "bank" }).store;
    s = St.addPosition(s, { accountId: "a1", asOf: "2026-03-31", value: 1000 }, doc).store;
    s = St.addPosition(s, { accountId: "a1", asOf: "2026-04-15", value: 1500 }, { documentId: "doc2", sourceType: "document" }).store;
    assert.ok(R.reconcile(s, "a1", APRIL).reason.includes("no closing balance"));
  });

  t("reconcileAll covers every account in one pass", () => {
    let s = make("bank", 1000, 1300, [{ date: "2026-04-05", amount: 300, direction: "in" }]);
    s = St.addAccount(s, { id: "pol1", type: "insurance" }).store;
    const all = R.reconcileAll(s, APRIL);
    assert.strictEqual(all.length, 2);
    assert.strictEqual(all.find((x) => x.accountId === "a1").ok, true);
    assert.strictEqual(all.find((x) => x.accountId === "pol1").ran, false);
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
