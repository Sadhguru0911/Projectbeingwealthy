/** Backlog 718: the full schedule view's data. Run: node src/loans/fullSchedule.test.cjs */
(async () => {
  const assert = require("assert");
  const { fullScheduleOf } = await import("./fullSchedule.js");
  const { generatePlan } = await import("../model/loanPlan.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const plan = generatePlan({ asOfDate: "2026-09-30", outstanding: 1000000, rate: 12, emi: 100000, remainingMonths: 11 }, {});
  const lp = { anchor: { asOfDate: "2026-09-30" }, rate: 12, emi: 100000, plan };

  t("rows run from the month after the summary to the last month, closing at zero", () => {
    const s = fullScheduleOf(lp, "2026-12-06");
    assert.ok(s.ok); assert.strictEqual(s.firstPeriod, "2026-10"); assert.strictEqual(s.rows.length, plan.rows.length);
    assert.strictEqual(s.rows[s.rows.length - 1].closing, 0); assert.strictEqual(s.payoffPeriod, plan.endPeriod);
  });
  t("months up to this month are 'worked', later ones 'ahead'; the totals cover only the months ahead", () => {
    const s = fullScheduleOf(lp, "2026-12-06");
    assert.deepStrictEqual(s.rows.filter((r) => r.when === "worked").map((r) => r.period), ["2026-10", "2026-11", "2026-12"]);
    const ahead = plan.rows.filter((r) => r.period > "2026-12");
    assert.strictEqual(s.aheadCount, ahead.length);
    assert.strictEqual(s.interestToPay, ahead.reduce((x, r) => x + r.interest, 0));
    assert.strictEqual(s.principalToPay, ahead.reduce((x, r) => x + r.principal, 0));
    assert.strictEqual(s.paymentToPay, s.interestToPay + s.principalToPay);
  });
  t("principal still to pay equals the balance after the current month's row", () => {
    const s = fullScheduleOf(lp, "2026-12-06");
    const cur = s.rows.filter((r) => r.when === "worked").pop();
    assert.ok(Math.abs(s.principalToPay - cur.closing) < 1);
  });
  t("before the first month after the summary nothing is worked out yet", () => {
    const s = fullScheduleOf(lp, "2026-09-30");
    assert.strictEqual(s.rows.filter((r) => r.when === "worked").length, 0); assert.strictEqual(s.aheadCount, plan.rows.length);
  });
  t("after the end month no EMI is ahead and nothing is still to pay", () => {
    const s = fullScheduleOf(lp, "2030-01-01");
    assert.strictEqual(s.aheadCount, 0); assert.strictEqual(s.interestToPay, 0); assert.strictEqual(s.principalToPay, 0);
  });
  t("a summary that lacks a key term says which one, and gives no rows", () => {
    const bad = (anchor) => fullScheduleOf({ anchor: { asOfDate: "2026-09-30" }, plan: generatePlan(anchor, {}) }, "2026-12-06");
    let s = bad({ asOfDate: "2026-09-30", outstanding: null, rate: 12, emi: 1000 }); assert.ok(!s.ok); assert.deepStrictEqual(s.missing, ["outstanding balance"]);
    s = bad({ asOfDate: "2026-09-30", outstanding: 1e6, rate: null, emi: 1000 }); assert.deepStrictEqual(s.missing, ["interest rate"]);
    s = bad({ asOfDate: "2026-09-30", outstanding: 1e6, rate: 12, emi: null }); assert.deepStrictEqual(s.missing, ["EMI"]);
    assert.ok(!fullScheduleOf(null, "2026-12-06").ok);
  });
  t("an EMI below the month's interest keeps the rows to that point and carries the warning", () => {
    const p = generatePlan({ asOfDate: "2026-09-30", outstanding: 1000000, rate: 12, emi: 5000, remainingMonths: 11 }, {});
    const s = fullScheduleOf({ anchor: { asOfDate: "2026-09-30" }, rate: 12, emi: 5000, plan: p }, "2026-12-06");
    assert.ok(s.ok); assert.ok(s.warnings.length > 0); assert.strictEqual(s.payoffPeriod, null);
  });
  t("a part-payment note rides on its month", () => {
    const p = generatePlan({ asOfDate: "2026-09-30", outstanding: 1000000, rate: 12, emi: 100000, remainingMonths: 11 }, { adjustments: [{ kind: "prepayment", effectiveDate: "2026-11-01", amount: 200000 }] });
    const s = fullScheduleOf({ anchor: { asOfDate: "2026-09-30" }, rate: 12, emi: 100000, plan: p }, "2026-12-06");
    assert.ok(s.rows.find((r) => r.period === "2026-11").notes.some((n) => /prepayment/.test(n)));
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
