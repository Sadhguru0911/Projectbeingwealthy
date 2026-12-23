/** Tests for what a new goal stores about itself (A4). Run: node src/model/goalDefaults.test.cjs */
(async () => {
  const assert = require("assert");
  const G = await import("./goalDefaults.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  await t("the three return choices are 7, 10 and 12; anything else is the person's own", () => {
    assert.strictEqual(G.returnChoiceFor(7), "safe");
    assert.strictEqual(G.returnChoiceFor("10"), "balanced");
    assert.strictEqual(G.returnChoiceFor(12), "growth");
    assert.strictEqual(G.returnChoiceFor(11), "custom");
    assert.strictEqual(G.returnChoiceFor(0), "custom");
  });

  await t("the target date is the day made plus the years in whole months, kept inside a short month", () => {
    assert.strictEqual(G.goalTargetDate("2026-12-13", 8), "2034-12-13");
    assert.strictEqual(G.goalTargetDate("2026-12-13", 1.5), "2028-06-13");
    assert.strictEqual(G.goalTargetDate("2026-08-31", 0.5), "2027-02-28");
    assert.strictEqual(G.goalTargetDate("2024-01-31", 1 / 12), "2024-02-29");
    assert.strictEqual(G.goalTargetDate("2026-12-13", 0), "2026-12-13");
  });

  await t("a new long goal is active, reviewed today, in today's money, with its rates marked as suggested unless typed", () => {
    const f = G.newGoalFields({ type: "house", yearsToGoal: 8, returnRate: 12 }, "2026-12-13", {});
    assert.deepStrictEqual(f, { state: "active", reviewedOn: "2026-12-13", amountBasis: "today", inflationIsSuggested: true, returnIsSuggested: true, returnChoice: "growth", targetDate: "2034-12-13" });
    const g = G.newGoalFields({ type: "car", yearsToGoal: 3, returnRate: 9 }, "2026-12-13", { inflation: true, returnRate: true });
    assert.strictEqual(g.inflationIsSuggested, false);
    assert.strictEqual(g.returnIsSuggested, false);
    assert.strictEqual(g.returnChoice, "custom");
  });

  await t("an emergency fund has no rate, no basis and no date; a short goal keeps the date it was given", () => {
    assert.deepStrictEqual(G.newGoalFields({ type: "emergency", yearsToGoal: 0.5 }, "2026-12-13"), { state: "active", reviewedOn: "2026-12-13" });
    const s = G.newGoalFields({ type: "shortterm", yearsToGoal: 0.5, targetDate: "2027-03-01" }, "2026-12-13");
    assert.deepStrictEqual(s, { state: "active", reviewedOn: "2026-12-13" });
    const s2 = G.newGoalFields({ type: "shortterm", yearsToGoal: 0.5 }, "2026-12-13");
    assert.strictEqual(s2.targetDate, "2027-06-13");
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.log("FAILED:", e.message); process.exit(1); });
