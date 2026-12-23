// Tests for the explicit result of every learner (backlog 320/321). Run: node src/learners/results.test.cjs
(async () => {
  const T = await import("./threats.js"), I = await import("./idleMoney.js"), E = await import("./emergencyGoal.js"), { STANCE } = await import("./lanes.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const mk = (i) => { const t = 2025 * 12 + 3 + i; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0"); };
  const F = STANCE.FLAGGED, P = STANCE.IN_PLACE, N = STANCE.NEEDS_HISTORY;
  // Every result: a status, a working list (all three statuses), a reason when it needs data, and a finding only when flagged.
  const shape = (name, r, status) => {
    check(name + ": status", r.status, status);
    check(name + ": working is given", Array.isArray(r.working) && r.working.length > 0, true);
    check(name + ": finding only when flagged", (r.finding !== null) === (status === F), true);
    check(name + ": reason only when it needs data", (typeof r.missing === "string" && r.missing.length > 0) === (status === N), true);
  };
  // L40
  const wob = [0, 2000, -1500, 1000, -2000, 500, 1500, -1000, 2500, -500, 1000, -1500];
  const mon = (n, v) => Array.from({ length: n }, (_, i) => ({ month: mk(i), variable: v(i) }));
  const base = (i) => 60000 + wob[i % wob.length];
  const rising = mon(15, (i) => (i < 12 ? base(i) : 60000 + 9000 * (i - 11)));
  const a1 = T.assessSpendingAboveBaseline({ months: rising }), a2 = T.assessSpendingAboveBaseline({ months: mon(15, base) }), a3 = T.assessSpendingAboveBaseline({ months: mon(5, base) });
  shape("L40 flagged", a1, F); shape("L40 in place", a2, P); shape("L40 needs data", a3, N);
  check("L40 measure is the percent above the usual month, lower is better", [a1.measure.value > 10, a1.measure.better, Math.abs(a2.measure.value) < 10], [true, "lower", true]);
  check("L40 needs-data says how many months are missing", /Needs 4 more complete months/.test(a3.missing) && /you have 5/.test(a3.missing), true);
  check("L40 working shows the steps in all statuses", [a1, a2].map((r) => /Your usual range/.test(r.working.join(" ")) && /Steady-climb test/.test(r.working.join(" "))), [true, true]);
  check("L40 find returns the same finding as the result", T.findSpendingAboveBaseline({ months: rising }), a1.finding);
  check("L40 find is null when in place or without data", [T.findSpendingAboveBaseline({ months: mon(15, base) }), T.findSpendingAboveBaseline({ months: mon(5, base) })], [null, null]);
  // L41
  const cover = (arr) => arr.map((m, i) => ({ date: mk(i) + "-28", months: m }));
  const c1 = T.assessCoverFalling({ series: cover([9, 8.6, 8.1, 7.5, 7.2, 6.4, 6]) }), c2 = T.assessCoverFalling({ series: cover([8, 8.1, 8, 8.2, 8, 8.1, 8]) }), c3 = T.assessCoverFalling({ series: cover([8, 8.1]) });
  shape("L41 flagged", c1, F); shape("L41 in place", c2, P); shape("L41 needs data", c3, N);
  check("L41 measure is months of cover now, higher is better", [c1.measure, c2.measure.value, c3.measure], [{ value: 6, better: "higher" }, 8, null]);
  check("L41 needs-data says what is missing", /Needs 4 more month-ends/.test(c3.missing), true);
  check("L41 find agrees", [T.findCoverFalling({ series: cover([9, 8.6, 8.1, 7.5, 7.2, 6.4, 6]) }) === null, T.findCoverFalling({ series: cover([8, 8.1]) })], [false, null]);
  // L42
  const share = (arr) => arr.map((p, i) => ({ date: mk(i) + "-28", pct: p, name: "Fund A" }));
  const s1 = T.assessConcentrationRising({ series: share([30, 33, 36, 40, 44, 49, 55]) }), s2 = T.assessConcentrationRising({ series: share([40, 41, 40, 39, 41, 40, 40]) }), s3 = T.assessConcentrationRising({ series: [] });
  shape("L42 flagged", s1, F); shape("L42 in place", s2, P); shape("L42 needs data", s3, N);
  check("L42 measure is the largest share now, lower is better", [s1.measure, s3.measure], [{ value: 55, better: "lower" }, null]);
  // L44
  const tx = []; const add = (id, date, amount) => tx.push({ id, date, amount });
  for (let i = 0; i < 12; i++) add("g" + i, mk(i) + "-05", 1500);
  for (let i = 9; i < 12; i++) add("s" + i, mk(i) + "-09", 499);
  const today = mk(12) + "-10";
  const com = (name, prefix, ids, extra) => ({ name, pattern: { recurs: true }, frequency: "Monthly", transactionIds: ids, lastAmount: 0, category: "Expense", ...extra });
  const gym = com("Gym", "g", Array.from({ length: 12 }, (_, i) => "g" + i), { lastAmount: 1500 }), sub = com("Streaming", "s", ["s9", "s10", "s11"], { lastAmount: 499 });
  const d1 = T.assessCommitmentChanges({ commitments: [gym, sub], transactions: tx, today }), d2 = T.assessCommitmentChanges({ commitments: [gym], transactions: tx, today }), d3 = T.assessCommitmentChanges({ commitments: [gym], transactions: tx.slice(9, 12), today: mk(3) + "-10" });
  shape("L44 flagged", d1, F); shape("L44 in place", d2, P); shape("L44 needs data", d3, N);
  check("L44 reports events: no measure", [d1.measure, d2.measure, d3.measure], [null, null, null]);
  check("L44 flagged lists the new payment", /New payment: Streaming/.test(d1.finding.body), true);
  check("L44 needs 6 months of history (decided 18 Oct)", [T.MIN_HISTORY_MONTHS, /at least 6 months/.test(d3.missing)], [6, true]);
  check("L44 find keeps its old shape", Object.keys(T.findCommitmentChanges({ commitments: [gym, sub], transactions: tx, today })).sort(), ["ended", "finding", "newOnes"]);
  check("L44 with no transactions needs data", T.assessCommitmentChanges({ commitments: [], transactions: [], today }).status, N);
  // L45
  const net = []; for (let i = 0; i < 12; i++) net.push({ id: "n" + i, date: mk(i) + "-07", amount: -(i < 9 ? 649 : 799) });
  const netflix = { name: "Netflix", pattern: { recurs: true }, frequency: "Monthly", category: "Expense", transactionIds: net.map((t) => t.id) };
  const e1 = T.assessStepUps({ commitments: [netflix], transactions: net }), e2 = T.assessStepUps({ commitments: [gym], transactions: tx }), e3 = T.assessStepUps({ commitments: [sub].map((c) => ({ ...c, transactionIds: ["s9", "s10"] })), transactions: tx });
  shape("L45 flagged", e1, F); shape("L45 in place", e2, P); shape("L45 needs data", e3, N);
  check("L45 measure is the extra a year, lower is better", [e1.measure, e2.measure], [{ value: 1800, better: "lower" }, { value: 0, better: "lower" }]);
  check("L45 working lists every amount paid", /Netflix: paid .*649.*799/.test(e1.working.join(" ")), true);
  check("L45 find agrees", [T.findStepUps({ commitments: [netflix], transactions: net }).id, T.findStepUps({ commitments: [gym], transactions: tx })], ["L45", null]);
  // L16
  const idleSeries = [{ date: "2026-07-31", amount: 244987 }, { date: "2026-08-31", amount: 275320 }], zero = [...idleSeries, { date: "2026-09-30", amount: 0 }];
  const i1 = I.assessIdleMoney({ series: idleSeries }), i2 = I.assessIdleMoney({ series: zero }), i3 = I.assessIdleMoney({ series: [] });
  shape("L16 flagged", i1, F); shape("L16 in place", i2, P); shape("L16 needs data", i3, N);
  check("L16 measure is the smallest free amount, lower is better", [i1.measure, i2.measure], [{ value: 244987, better: "lower" }, { value: 0, better: "lower" }]);
  check("L16 find agrees with the old behaviour", [I.findIdleMoney({ series: idleSeries }).amount, I.findIdleMoney({ series: zero }), I.findIdleMoney({ series: [] })], [244987, null, null]);
  // L28
  const g1 = I.assessEmergencyCash({ cashSetAside: 200000, hasGoal: true }), g2 = I.assessEmergencyCash({ cashSetAside: 0, hasGoal: true }), g3 = I.assessEmergencyCash({ cashSetAside: 0, hasGoal: false });
  shape("L28 flagged", g1, F); shape("L28 in place", g2, P); shape("L28 needs data", g3, N);
  check("L28 measure is the bank cash set aside, lower is better", [g1.measure, g3.measure], [{ value: 200000, better: "lower" }, null]);
  check("L28 without hasGoal behaves as before", [I.findEmergencyCash({ cashSetAside: 200000 }).amount, I.findEmergencyCash({ cashSetAside: 0 })], [200000, null]);
  // L27
  const cv = { cover: { months: 9, cash: 500000 } };
  const m1 = E.assessNoEmergencyGoal({ goals: [], cover: cv, monthsOfHistory: 6 }), m2 = E.assessNoEmergencyGoal({ goals: [{ type: "emergency", name: "Safety", target: 600000 }], cover: cv, monthsOfHistory: 6 }), m3 = E.assessNoEmergencyGoal({ goals: [], cover: null, monthsOfHistory: 0 });
  shape("L27 flagged", m1, F); shape("L27 in place", m2, P); shape("L27 needs data", m3, N);
  check("L27 is a yes/no learner: no measure", [m1.measure, m2.measure, m3.measure], [null, null, null]);
  check("L27 find agrees", [E.findNoEmergencyGoal({ goals: [], cover: cv, monthsOfHistory: 6 }).id, E.findNoEmergencyGoal({ goals: [{ type: "emergency" }], cover: cv, monthsOfHistory: 6 }), E.findNoEmergencyGoal({ goals: [], cover: null, monthsOfHistory: 0 })], ["L27", null, null]);
  // No result says what to do, praises, or uses a loss word
  const all = [a1, a2, a3, c1, c2, c3, s1, s2, s3, d1, d2, d3, e1, e2, e3, i1, i2, i3, g1, g2, g3, m1, m2, m3];
  check("no working or reason uses advice, praise or loss words", all.some((r) => /\b(should|must|wasted|lost|well done|great)\b/i.test(r.working.join(" ") + " " + (r.missing || ""))), false);
  console.log(pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
