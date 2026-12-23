/** 757: the words for a debt payment seen in the bank. Run: node src/loans/debtSeen.test.cjs */
(async () => {
  const assert = require("assert"); const D = await import("./debtSeen.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const money = (n) => "Rs " + n.toLocaleString("en-IN");
  const tx = (id, date, amount) => ({ id, date, amount });
  t("a steady payment: amount, usual day, count, first month and total in words", () => {
    const r = D.seenFacts({ transactionIds: ["a", "b", "c"], transactions: [tx("a", "2026-03-05", 40000), tx("b", "2026-04-05", 40000), tx("c", "2026-05-06", 40000), tx("z", "2026-05-07", 1)], money });
    assert.deepStrictEqual([r.count, r.total, r.amount, r.day, r.firstMonth, r.steady], [3, 120000, 40000, 5, "2026-03", true]);
    assert.strictEqual(r.words, "Rs 40,000 leaves your account on about the 5th of each month. 3 payments seen since Mar 2026, Rs 1,20,000 in all.");
  });
  t("a payment that varies says 'About' and does not claim one amount", () => {
    const r = D.seenFacts({ transactionIds: ["a", "b"], transactions: [tx("a", "2026-03-05", 40000), tx("b", "2026-04-05", 52000)], money });
    assert.strictEqual(r.steady, false); assert.ok(/^About Rs/.test(r.words), r.words);
  });
  t("one payment is stated as one; no rows, no entry", () => {
    assert.ok(/only payment seen so far/.test(D.seenFacts({ transactionIds: ["a"], transactions: [tx("a", "2026-03-05", 40000)], money }).words) && !/each month/.test(D.seenFacts({ transactionIds: ["a"], transactions: [tx("a", "2026-03-05", 40000)], money }).words));
    assert.strictEqual(D.seenFacts({ transactionIds: ["q"], transactions: [] }), null); assert.strictEqual(D.seenFacts({}), null);
  });
  console.log(`\n${pass} passed`);
})();
