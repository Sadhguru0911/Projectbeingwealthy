/** 682: Debt Control's reconciliation of a loan. Run: node src/inference/loanRecon.test.cjs */
(async () => {
  const assert = require("assert");
  const R = await import("./loanRecon.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const row = (p, emi = 40000) => ({ period: p, dueDate: p + "-05", notBefore: "2026-01-31", emi, openingBalance: 1e6, principal: 30000, interest: 10000, closingBalance: 9.7e5 });
  const sched = [{ id: "plan:L", accountId: "L", importedAt: 0, entries: ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"].map((p) => row(p)) }];
  const d = (id, date, amount, o) => ({ id, date, amount: amount || 40000, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", accountId: "B", frequencyClass: "Recurring", ...o });
  const m = (period, status, txn, o) => ({ period, label: period, dueDate: period + "-05", emi: 40000, status, txn: txn || null, ...o });
  const fmt = { money: (n) => "Rs " + n, day: (x) => x, month: (p) => p };
  const rec = (months, tx) => R.reconcileLoan({ months, transactions: tx || [], schedules: sched, accountId: "L", fmt });

  t("a month with its debit tied is tied and unflagged; the debit and the difference are carried", () => {
    const r = rec([m("2026-02", "paid", { id: "a", date: "2026-02-05", amount: 40000 })]);
    assert.deepStrictEqual([r.rows[0].flag, r.rows[0].diff, r.rows[0].debit.id, r.counts.tied], [null, 0, "a", 1]); assert.strictEqual(r.ok, true);
  });
  t("a tied debit that is not the EMI is flagged 'differs', with the amount and the direction in words", () => {
    const r = rec([m("2026-02", "paid", { id: "a", date: "2026-02-05", amount: 46000 }), m("2026-03", "paid", { id: "b", date: "2026-03-05", amount: 39000 })]);
    assert.deepStrictEqual([r.rows[0].flag, r.rows[0].diff, r.rows[1].diff], ["differs", 6000, -1000]);
    assert.ok(/Rs 6000 more than the Rs 40000 EMI/.test(r.rows[0].words) && /Rs 1000 less/.test(r.rows[1].words), r.rows.map((x) => x.words)); assert.strictEqual(r.ok, false);
  });
  t("within Rs 5 is not a difference", () => { assert.strictEqual(rec([m("2026-02", "paid", { id: "a", date: "2026-02-05", amount: 40004 })]).rows[0].flag, null); });
  t("a month no debit pays, which a statement covers, is 'missing'; a month that cannot be checked is 'unchecked', not an error", () => {
    const r = rec([m("2026-02", "no debit"), m("2026-03", "not checked", null, { why: "no statement covers 2026-03" })]);
    assert.deepStrictEqual(r.rows.map((x) => x.flag), ["missing", "unchecked"]); assert.ok(/no statement covers/.test(r.rows[1].words)); assert.strictEqual(r.counts.missing, 1); assert.strictEqual(r.ok, false);
  });
  t("a fitting debit that is not tied yet is 'pending'; due and upcoming months carry no flag", () => {
    const r = rec([m("2026-05", "to confirm", { id: "e", date: "2026-05-05", amount: 40000 }), m("2026-06", "due"), m("2026-07", "future")]);
    assert.deepStrictEqual(r.rows.map((x) => x.flag), ["pending", null, null]); assert.deepStrictEqual(r.rows.map((x) => x.words).slice(1), ["due now", "upcoming"]); assert.strictEqual(r.counts.pending, 1);
  });
  t("debits that fit no month are listed with the reason; only a different amount can be tied, to the month it is near", () => {
    const tx = [d("a", "2026-02-05"), d("x", "2026-03-05", 47000), d("e", "2026-02-12"), d("o", "2026-04-05", 40000, { frequencyClass: "One-Time" })];
    const r = rec([m("2026-02", "paid", { id: "a", date: "2026-02-05", amount: 40000 })], tx.map((x) => (x.id === "a" ? { ...x, emiPeriod: "2026-02" } : x)));
    const by = Object.fromEntries(r.extras.map((x) => [x.txnId, x]));
    assert.deepStrictEqual(Object.keys(by).sort(), ["e", "o", "x"]);
    assert.strictEqual(by.x.canTie, "2026-03"); assert.strictEqual(by.e.canTie, null); assert.strictEqual(by.o.canTie, null);
    assert.ok(/Rs 47000 is not the 2026-03 EMI of Rs 40000/.test(by.x.words) && /within 20 days of an EMI already paid/.test(by.e.words) && /one-time/.test(by.o.words), r.extras.map((x) => x.words));
    assert.strictEqual(r.counts.extras, 3); assert.strictEqual(r.ok, false);
  });
  t("a debit with no month near it, and one whose months are all paid, say so", () => {
    const tx = [d("a", "2026-02-05", 40000, { emiPeriod: "2026-02" }), d("far", "2027-06-05"), d("t", "2026-02-24", 40000)];
    const r = rec([m("2026-02", "paid", { id: "a", date: "2026-02-05", amount: 40000 })], tx);
    const by = Object.fromEntries(r.extras.map((x) => [x.txnId, x]));
    assert.ok(/no schedule month is near this date/.test(by.far.words), by.far);
    assert.ok(by.t && (by.t.reason === "taken" || by.t.reason === "no row" || by.t.reason === "extra"), by.t);
  });
  t("a debit marked 'not an EMI' is listed apart and does not make the loan untidy", () => {
    const r = rec([m("2026-02", "paid", { id: "a", date: "2026-02-05", amount: 40000 })], [d("n", "2026-03-05", 40000, { emiPeriod: "", emiTieAuto: "undone" })]);
    assert.deepStrictEqual(r.notEmi, [{ txnId: "n", date: "2026-03-05", amount: 40000 }]); assert.deepStrictEqual([r.counts.notEmi, r.counts.extras, r.ok], [1, 0, true]);
  });
  t("another loan's debits and credits are not counted", () => {
    const r = rec([], [d("o", "2026-03-05", 47000, { linkedAccountId: "M" }), d("c", "2026-03-05", 47000, { direction: "credit" })]);
    assert.strictEqual(r.extras.length, 0); assert.strictEqual(r.rows.length, 0); assert.strictEqual(r.ok, true);
  });
  t("nothing in, nothing out", () => { const r = R.reconcileLoan({}); assert.deepStrictEqual([r.rows.length, r.extras.length, r.ok], [0, 0, true]); });

  t("an unlinked Debt Payment within Rs 5 of exactly one loan's EMI is suggested; near two loans or none is not; a linked or credit one is not", () => {
    const loans = [{ id: "L", name: "Home", emi: 40000 }, { id: "M", name: "Car", emi: 15000 }, { id: "N", name: "Bike", emi: 15003 }];
    const u = (id, amount, o) => d(id, "2026-03-05", amount, { linkedAccountId: null, ...o });
    const r = R.unlinkedLoanDebits({ transactions: [u("a", 40002), u("b", 15001), u("c", 99999), u("d", 40000, { linkedAccountId: "L" }), u("e", 40000, { direction: "credit" })], loans });
    assert.deepStrictEqual(r, [{ txnId: "a", date: "2026-03-05", amount: 40002, loanId: "L", loanName: "Home" }]);
    assert.deepStrictEqual(R.unlinkedLoanDebits({}), []);
  });
  t("757: a linked debit before the loan's first summary that fits no month is set apart quietly, not flagged; the same debit without a beforeDate is an extra", () => {
    const old = d("o1", "2025-11-05"), old2 = d("o2", "2025-12-05"), months = [m("2026-02", "paid", { id: "a", date: "2026-02-05", amount: 40000 })];
    const withDate = R.reconcileLoan({ months, transactions: [old, old2, d("a", "2026-02-05")], schedules: sched, accountId: "L", fmt, beforeDate: "2026-01-31" });
    assert.deepStrictEqual(withDate.before.map((x) => x.txnId), ["o1", "o2"]); assert.strictEqual(withDate.counts.before, 2); assert.strictEqual(withDate.extras.length, 0); assert.strictEqual(withDate.ok, true);
    const without = R.reconcileLoan({ months, transactions: [old, d("a", "2026-02-05")], schedules: sched, accountId: "L", fmt });
    assert.strictEqual(without.extras.length, 1); assert.strictEqual(without.before.length, 0); assert.strictEqual(without.ok, false);
  });
  t("757: a debit after the first summary's date that fits no month is still an extra", () => {
    const r = R.reconcileLoan({ months: [], transactions: [d("x", "2026-03-20", 123)], schedules: sched, accountId: "L", fmt, beforeDate: "2026-01-31" });
    assert.strictEqual(r.before.length, 0); assert.strictEqual(r.extras.length, 1);
  });
  t("757: matchingUnlinkedDebits finds unlinked Debt Payments within Rs 5 of the summary's EMI: count, total and span; links nothing", () => {
    const u = (id, date, amount, o) => ({ id, date, amount, direction: "debit", category: "Transfer", subCategory: "Debt Payment", ...(o || {}) });
    const tx = [u("a", "2026-07-05", 40000), u("b", "2026-08-05", 40003), u("c", "2026-09-05", 55000), u("d", "2026-10-05", 40000, { linkedAccountId: "L" }), u("e", "2026-10-06", 40000, { direction: "credit" }), u("f", "2026-11-05", 40000, { subCategory: "Self" })];
    const r = R.matchingUnlinkedDebits({ transactions: tx, emi: 40000 });
    assert.deepStrictEqual([r.count, r.total, r.firstDate, r.lastDate, r.items.map((i) => i.txnId)], [2, 80003, "2026-07-05", "2026-08-05", ["a", "b"]]);
    assert.deepStrictEqual(R.matchingUnlinkedDebits({ transactions: tx, emi: null }).count, 0); assert.deepStrictEqual(R.matchingUnlinkedDebits({}).count, 0);
    assert.ok(tx.every((x) => !x.linkedAccountId || x.id === "d"));
  });
  console.log(`\n${pass} passed`);
})();
