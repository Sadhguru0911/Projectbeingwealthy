/** Tests for learner L27. Run: node src/learners/emergencyGoal.test.cjs */
(async () => {
  const L = await import("./emergencyGoal.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const cover = { cover: { months: 8.9, cash: 1200000, emergency: 0 } };
  const f = L.findNoEmergencyGoal({ goals: [{ type: "education" }], cover, monthsOfHistory: 12 });
  check("no emergency goal: the finding appears", f && f.id, "L27");
  check("it goes to Goals", f.act, "goals");
  check("it shows the months of cover", /8\.9 months/.test(f.body) && f.evidence.some((e) => /8\.9/.test(e)), true);
  check("it does not say there is no emergency money, or advise", /no emergency money|should|must|need to/i.test(f.title + " " + f.body), false);
  check("an emergency goal removes it", L.findNoEmergencyGoal({ goals: [{ type: "emergency" }], cover, monthsOfHistory: 12 }), null);
  check("no goals at all: it appears", L.findNoEmergencyGoal({ goals: [], cover, monthsOfHistory: 3 }).id, "L27");
  check("no data yet: nothing is said", L.findNoEmergencyGoal({ goals: [], cover: null, monthsOfHistory: 0 }), null);
  check("no cover figure: still states the fact, without a number", /months/.test(L.findNoEmergencyGoal({ goals: [], cover: null, monthsOfHistory: 2 }).body), false);
  check("one month: singular", /about 1 month of/.test(L.findNoEmergencyGoal({ goals: [], cover: { cover: { months: 1, cash: 1, emergency: 0 } }, monthsOfHistory: 5 }).body), true);
  console.log(`emergencyGoal: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
