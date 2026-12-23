/** Tests for the goal reading and the retirement planner (C8). Run: node src/goals/goals.plan.test.cjs */
(async () => {
  const assert = require("assert");
  const G = await import("./goalPlan.js");
  const R = await import("./retirement.js");
  const { callEngine } = require("../../golden/load-engine.cjs");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ""} ${a} vs ${b}`);

  await t("the monthly amount here equals the app's goal arithmetic (same convention, with and without a yearly increase)", async () => {
    const m = await callEngine("computeGoalMath", [1000000, 10, 12, 10, { stepUpPct: 7 }]);
    near(G.contributionFactor(12, 120, 0) * m.sipRequired, m.targetCorpus, 1, "flat");
    near(G.contributionFactor(12, 120, 7) * m.sipStartRequired, m.targetCorpus, 1, "stepped");
  });

  await t("the verdict: met, ahead, on track, behind with the two fixes", () => {
    const base = { target: 2593742, returnPct: 12, months: 120 };
    assert.strictEqual(G.goalVerdict({ ...base, current: 3000000 }).status, "met");
    assert.strictEqual(G.goalVerdict({ ...base, sipMonthly: 11687 }).status, "onTrack");
    assert.strictEqual(G.goalVerdict({ ...base, sipMonthly: 13500 }).status, "ahead");
    const b = G.goalVerdict({ ...base, sipMonthly: 8000 });
    assert.strictEqual(b.status, "behind");
    near(b.addMonthly, 3688, 2); assert.strictEqual(b.moveMonths, 29);
    const none = G.goalVerdict({ ...base, sipMonthly: 0 });
    assert.strictEqual(none.status, "behind"); near(none.addMonthly, 11687, 2);
  });

  await t("what-if: the same goal under other rates, and with a yearly increase", () => {
    near(G.monthlyUnder({ target: 2593742, returnPct: 12, months: 120 }), 11687, 2);
    near(G.monthlyUnder({ target: 2593742, returnPct: 12, months: 120, stepUpPct: 10 }), 8010, 5);
    near(G.monthlyUnder({ target: 2593742, returnPct: 12, months: 120, stepUpPct: 5 }), 9720, 5);
    assert.ok(G.monthlyUnder({ target: 2593742, returnPct: 8, months: 120 }) > 11687);
  });

  await t("the split: prices rising, what goes in, what grows", () => {
    const s = G.targetSplit({ costToday: 1000000, target: 2593742, sipRequired: 11687, months: 120, amountBasis: "today" });
    near(s.pricesRising, 1593742, 1); near(s.putIn, 1402440, 1); near(s.growth, 1191302, 2);
    assert.strictEqual(G.targetSplit({ costToday: 1000000, target: 1000000, sipRequired: 5000, months: 100, amountBasis: "onDate" }).pricesRising, 0);
  });

  await t("gentle checks are plain sentences and never block", () => {
    assert.deepStrictEqual(G.goalChecks({ costToday: 100, returnPct: 12, inflationPct: 8, years: 5, type: "car" }), []);
    assert.strictEqual(G.goalChecks({ costToday: 0, returnPct: 12, inflationPct: 8, years: 5, type: "car" }).length, 1);
    assert.ok(G.goalChecks({ costToday: 100, returnPct: 18, inflationPct: 8, years: 5, type: "car" })[0].includes("18%"));
    assert.strictEqual(G.goalChecks({ costToday: 100, returnPct: 8, inflationPct: 8, years: 0.5, type: "shortterm" }).length, 1);
    assert.strictEqual(G.goalChecks({ costToday: 100, returnPct: 0, inflationPct: 8, years: 0.5, type: "shortterm", targetInPast: true }).length, 1);
  });

  await t("retirement: the design's worked example (age 35, retire 60, spend 60,000, prices 6%, 10% before, 8% after, 12 lakh set aside)", () => {
    const p = R.planRetirement({ age: 35, retireAge: 60, planAge: 90, monthlySpendToday: 60000, inflationPct: 6, returnBeforePct: 10, returnAfterPct: 8, savedToday: 1200000, stepUpPct: 7 });
    near(p.monthlySpendAtRetirement, 257512, 1);
    near(p.firstYearSpend, 3090147, 2);
    const [big, med, small] = p.choices;
    near(big.pot, 103004897, 3000); near(med.pot, 88289912, 5); near(small.pot, 77252434, 3000);
    near(med.monthlyNeeded, 61045, 1); near(med.monthlyStart, 33309, 1);
    near(p.savedAtRetirement, 13001647, 5, "12 lakh grown 25 years at 10%");
    assert.ok(big.lastsTo > med.lastsTo && med.lastsTo > small.lastsTo, "bigger cushion lasts longer");
    assert.deepStrictEqual([big.lastsTo, med.lastsTo, small.lastsTo], [110, 99, 92]);
    assert.ok(!big.shortOfPlan && !med.shortOfPlan && !small.shortOfPlan);
  });

  await t("retirement: with nothing set aside the monthly amount is 71,587; lower returns shorten how long it lasts and trigger the warning", () => {
    const base = { age: 35, retireAge: 60, planAge: 90, monthlySpendToday: 60000, inflationPct: 6, returnBeforePct: 10, returnAfterPct: 8 };
    near(R.planRetirement(base).choices[1].monthlyNeeded, 71587, 1);
    const low = R.planRetirement({ ...base, returnAfterPct: 6 });
    assert.deepStrictEqual(low.choices.map((c) => c.lastsTo), [92, 87, 84]);
    assert.deepStrictEqual(low.choices.map((c) => c.shortOfPlan), [false, true, true]);
  });

  await t("retirement: ending loan payments can be left out, and rent or a pension lowers the pot", () => {
    const base = { age: 35, retireAge: 60, monthlySpendToday: 72000, endingPaymentsMonthly: 12000, inflationPct: 6, returnBeforePct: 10, returnAfterPct: 8 };
    assert.strictEqual(R.monthlySpendToday(base), 72000);
    assert.strictEqual(R.monthlySpendToday({ ...base, excludeEndingPayments: true }), 60000);
    assert.strictEqual(R.monthlySpendToday({ ...base, excludeEndingPayments: true, lifestyleChangePct: -10 }), 54000);
    const without = R.planRetirement(base).choices[1].pot;
    const withRent = R.planRetirement({ ...base, otherIncome: [{ label: "Rent", perYearToday: 120000, fromAge: 60, toAge: 90 }] }).choices[1].pot;
    assert.ok(withRent < without);
    const once = R.planRetirement({ ...base, oneTimeExpenses: [{ label: "Wedding", costToday: 1000000, atAge: 65 }] }).choices[1].pot;
    assert.ok(once > without);
  });

  await t("retirement: the balance by age ends at 0 when the money runs out and starts at the pot", () => {
    const inp = { age: 35, retireAge: 60, planAge: 100, monthlySpendToday: 60000, inflationPct: 6, returnBeforePct: 10, returnAfterPct: 8 };
    const p = R.planRetirement(inp); const rows = R.balanceByAge(inp, p.choices[2].pot);
    assert.strictEqual(rows[0].age, 60); assert.strictEqual(rows[0].balance, p.choices[2].pot); assert.strictEqual(rows[rows.length - 1].balance, 0);
  });

  await t("retirement: the stored block works the plan out again, and a change keeps the pot, rates and block in step", () => {
    const input = { age: 35, retireAge: 60, planAge: 90, monthlySpendToday: 60000, inflationPct: 6, returnBeforePct: 10, returnAfterPct: 8, savedToday: 1200000, cushion: "medium" };
    const { block, plan } = R.retirementBlock(input);
    assert.strictEqual(block.withdrawalRatePct, 3.5); assert.strictEqual(block.cushion, "medium");
    const goal = { type: "retirement", costToday: plan.chosen.pot, inflationRate: 6, returnRate: 10, retirement: block, sipStepUpPct: 0 };
    assert.strictEqual(R.planRetirement(R.inputFromGoal(goal)).chosen.pot, plan.chosen.pot);
    const big = R.retirementPatch(goal, { cushion: "big" });
    assert.strictEqual(big.costToday, plan.choices[0].pot); assert.strictEqual(big.retirement.withdrawalRatePct, 3); assert.strictEqual(big.amountBasis, "onDate");
    const lower = R.retirementPatch(goal, { returnBeforePct: 8, inflationPct: 7 });
    assert.strictEqual(lower.returnRate, 8); assert.strictEqual(lower.inflationRate, 7); assert.ok(lower.costToday > plan.chosen.pot);
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.log("FAILED:", e.message); process.exit(1); });
