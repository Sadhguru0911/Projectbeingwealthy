/** Tests for tagging holdings to goals (backlog 787). Run: node src/goals/tagTracking.test.cjs */
(async () => {
  const assert = require("assert");
  const T = await import("./tagTracking.js");
  const G = await import("./goalPlan.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  t("a goal's tags read back as key and percent; a whole holding is 100", () => {
    const g = { assignedInstrumentKeys: ["a", "b"], assignedShares: { b: 40 } };
    assert.deepStrictEqual(T.tagsOf(g), { a: 100, b: 40 });
    assert.deepStrictEqual(T.tagsOf({}), {});
  });

  t("the patch stores shares only for a part of a holding", () => {
    assert.deepStrictEqual(T.tagPatch({ a: 100, b: 40 }), { assignedInstrumentKeys: ["a", "b"], assignedShares: { b: 40 } });
    assert.deepStrictEqual(T.tagPatch({ a: 100 }), { assignedInstrumentKeys: ["a"], assignedShares: undefined });
    assert.deepStrictEqual(T.tagPatch({}), { assignedInstrumentKeys: [], assignedShares: undefined });
  });

  t("what other goals have taken adds up, and a released goal takes nothing", () => {
    const goals = [
      { id: "g1", assignedInstrumentKeys: ["a"], assignedShares: { a: 60 } },
      { id: "g2", assignedInstrumentKeys: ["a", "b"] , state: "paused" },
      { id: "g3", assignedInstrumentKeys: ["a"], state: "achieved" },
      { id: "g4", assignedInstrumentKeys: ["a"], state: "archived" },
    ];
    assert.deepStrictEqual(T.takenElsewhere(goals, "gX"), { a: 160, b: 100 });
    assert.deepStrictEqual(T.takenElsewhere(goals, "g2"), { a: 60 });
    assert.strictEqual(T.availablePct({ a: 60 }, "a"), 40);
    assert.strictEqual(T.availablePct({ a: 160 }, "a"), 0);
    assert.strictEqual(T.availablePct({}, "a"), 100);
  });

  t("the value of tags is each holding's value times its share; a holding that left the statement is counted as missing", () => {
    const holdings = [{ instrumentKey: "a", investedValue: 100000, currentValue: 150000 }, { instrumentKey: "b", investedValue: 50000, currentValue: 40000 }];
    assert.deepStrictEqual(T.valueOfTags({ a: 100, b: 50, z: 100 }, holdings), { invested: 125000, current: 170000, growth: 45000, missing: 1 });
    assert.deepStrictEqual(T.valueOfTags({}, holdings), { invested: 0, current: 0, growth: 0, missing: 0 });
  });

  t("the lumpsum needed today, alone and with a monthly amount, reaches the target", () => {
    const base = { target: 2593742, returnPct: 12, months: 120 };
    const alone = G.lumpsumUnder(base);
    assert.ok(Math.abs(G.projectedValue({ current: alone, returnPct: 12, months: 120 }) - 2593742) < 5);
    assert.ok(Math.abs(alone - 835000) < 2000, "about 8.35 lakh: " + alone);
    const mixed = G.lumpsumUnder({ ...base, sipMonthly: 5000 });
    assert.ok(mixed > 0 && mixed < alone);
    assert.ok(Math.abs(G.projectedValue({ current: mixed, sipMonthly: 5000, returnPct: 12, months: 120 }) - 2593742) < 5);
    assert.strictEqual(G.lumpsumUnder({ ...base, current: 3000000 }), 0);
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.log("FAILED:", e.message); process.exit(1); });
