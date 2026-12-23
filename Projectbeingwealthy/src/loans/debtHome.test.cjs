/** Backlog 750 step 4: what Home reads from the Debt screen. Run: node src/loans/debtHome.test.cjs */
(async () => {
  const assert = require("assert");
  const { debtHomeOf } = await import("./debtHome.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const money = (n) => "Rs " + n;
  const L = (o) => ({ id: "a", name: "Home loan", owed: 1000, owedMonthAgo: 1100, emi: 100, lastPeriod: "2030-05", complete: false, source: "anchor", anchorDate: "2026-09-30", rate: 7.4, estimated: true, provisional: 0, monthRow: { emi: 100, principal: 60, interest: 40 }, ...o });

  t("nothing to say gives null", () => { assert.strictEqual(debtHomeOf({ loans: [], notKnown: [], money }), null); assert.strictEqual(debtHomeOf(null), null); });
  t("owed and EMIs add up; the last EMI is the latest of the open loans", () => {
    const d = debtHomeOf({ loans: [L({}), L({ id: "b", owed: 500, emi: 50, lastPeriod: "2036-10", owedMonthAgo: 520 })], money });
    assert.deepStrictEqual([d.count, d.owed, d.emiPerMonth, d.emiCount, d.lastPeriod], [2, 1500, 150, 2, "2036-10"]);
  });
  t("a paid-off loan is counted in what is owed (nothing) but not in EMIs or the last EMI", () => {
    const d = debtHomeOf({ loans: [L({}), L({ id: "b", owed: 0, emi: null, complete: true, lastPeriod: "2040-01", monthRow: null, owedMonthAgo: 10 })], money });
    assert.deepStrictEqual([d.owed, d.emiPerMonth, d.emiCount, d.lastPeriod], [1000, 100, 1, "2030-05"]);
  });
  t("against a month ago: lower, higher, same", () => {
    assert.strictEqual(debtHomeOf({ loans: [L({})], money }).changeWords, "Rs 100 lower than a month ago.");
    assert.strictEqual(debtHomeOf({ loans: [L({ owedMonthAgo: 900 })], money }).changeWords, "Rs 100 higher than a month ago.");
    const same = debtHomeOf({ loans: [L({ owedMonthAgo: 1000 })], money }); assert.strictEqual(same.changeWords, "The same as a month ago."); assert.strictEqual(same.change, 0);
  });
  t("no comparison unless every loan reaches back a month", () => {
    const d = debtHomeOf({ loans: [L({}), L({ id: "b", owedMonthAgo: null })], money });
    assert.strictEqual(d.change, null); assert.strictEqual(d.changeWords, "No comparison with a month ago yet.");
  });
  t("this month's EMIs split into interest and principal over the loans that have the row; the others are named", () => {
    const d = debtHomeOf({ loans: [L({}), L({ id: "b", name: "Car loan", monthRow: null })], money });
    assert.deepStrictEqual([d.thisMonth.emi, d.thisMonth.interest, d.thisMonth.principal, d.thisMonth.loans], [100, 40, 60, 1]);
    assert.deepStrictEqual(d.thisMonth.leftOut, ["Car loan"]);
  });
  t("no loan has this month's row: no split", () => { assert.strictEqual(debtHomeOf({ loans: [L({ monthRow: null })], money }).thisMonth, null); });
  t("what each figure rests on: a summary (with the rate when months were worked out) or an imported schedule", () => {
    const d = debtHomeOf({ loans: [L({}), L({ id: "b", source: "schedule" })], money, day: (s) => "D" + s });
    assert.strictEqual(d.basis[0].text, "the lender's loan summary of D2026-09-30, months since worked out at 7.4%"); assert.strictEqual(d.basis[1].text, "the schedule you imported");
    assert.strictEqual(debtHomeOf({ loans: [L({ estimated: false })], money, day: (s) => s }).basis[0].text, "the lender's loan summary of 2026-09-30");
  });
  t("provisional items are counted across loans", () => { assert.strictEqual(debtHomeOf({ loans: [L({ provisional: 1 }), L({ id: "b", provisional: 2 })], money }).provisional, 3); });
  t("loans not known are carried and make the Explore line say so; with no loan at all the figures are zero", () => {
    const d = debtHomeOf({ loans: [], notKnown: [{ id: "x", name: "Plot loan" }], money });
    assert.deepStrictEqual([d.count, d.owed, d.emiPerMonth, d.lastPeriod, d.change], [0, 0, 0, null, null]);
    assert.strictEqual(d.exploreLine, "1 loan to add"); assert.deepStrictEqual(d.notKnown, [{ id: "x", name: "Plot loan" }]);
  });
  t("the Explore line: loans, owed, last EMI, loans to add", () => {
    const d = debtHomeOf({ loans: [L({}), L({ id: "b", lastPeriod: "2036-10" })], notKnown: [{ id: "x", name: "P" }], money });
    assert.strictEqual(d.exploreLine, "2 loans, Rs 2000 owed · last EMI Oct 2036 · 1 loan to add");
    assert.strictEqual(debtHomeOf({ loans: [L({})], money }).exploreLine, "1 loan, Rs 1000 owed · last EMI May 2030");
  });
  console.log("all passed (" + pass + ")");
})().catch((e) => { console.error(e); process.exit(1); });
