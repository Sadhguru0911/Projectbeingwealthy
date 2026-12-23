/** Tests for the group E learners. Run: node src/learners/threats.test.cjs */
(async () => {
  const T = await import("./threats.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const mk = (i) => { const t = 2025 * 12 + 3 + i; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0"); };
  const months = (n, inc, exp) => Array.from({ length: n }, (_, i) => ({ month: mk(i), income: inc(i), expense: exp(i) }));
  // trend
  check("a falling series is a steady fall", T.trend([10, 9, 8, 7, 6, 5, 4, 3]).pDown < 0.01, true);
  check("a flat series is not a trend", T.trend([5, 5, 5, 5, 5, 5, 5, 5]).pDown > 0.2, true);
  check("too few points: no trend", T.trend([1, 2, 3]), null);
  check("one spike in a flat series is not a trend", T.trend([5, 5, 5, 20, 5, 5, 5, 5]).pDown > 0.05, true);
  // L40 (redefined): everyday spending above the person's own usual range for 3 months running. The earlier months wobble a little around 60,000.
  const wob = [0, 2000, -1500, 1000, -2000, 500, 1500, -1000, 2500, -500, 1000, -1500];
  const mon = (n, v) => Array.from({ length: n }, (_, i) => ({ month: mk(i), variable: v(i) }));
  const base = (i) => 60000 + wob[i % wob.length];
  const rising = mon(15, (i) => (i < 12 ? base(i) : 60000 + 9000 * (i - 11)));       // the last 3 months: 69,000, 78,000, 87,000
  const f = T.findSpendingAboveBaseline({ months: rising });
  check("three months above the usual range is found", f && f.id, "L40");
  check("it gives the typical earlier and latest spending", f && f.numbers.variableLate > f.numbers.variableEarly && f.numbers.variableGrowth > 0, true);
  check("it says nothing about what to do", /should|must|cut|reduce/i.test(f.body), false);
  check("it shows the usual range and how it was worked out", /median absolute deviation/.test(f.evidence.join(" ")), true);
  check("no rise: nothing", T.findSpendingAboveBaseline({ months: mon(15, base) }), null);
  check("one big trip month is not reportable", T.findSpendingAboveBaseline({ months: mon(15, (i) => (i === 14 ? 210000 : base(i))) }), null);
  check("two high months and then a normal one: nothing", T.findSpendingAboveBaseline({ months: mon(15, (i) => (i === 12 || i === 13 ? 90000 : base(i))) }), null);
  check("a trip month in the earlier months does not hide a real rise", !!T.findSpendingAboveBaseline({ months: rising.map((m, i) => (i === 3 ? { ...m, variable: 210000 } : m)) }), true);
  check("a month only slightly above the median is inside the usual range: nothing", T.findSpendingAboveBaseline({ months: mon(15, (i) => (i >= 12 ? 61500 : base(i))) }), null);
  check("too little history: nothing", T.findSpendingAboveBaseline({ months: rising.slice(0, 8) }), null);
  const withG = rising.map((m, i) => ({ ...m, groups: { Dining: i < 12 ? 20000 : 20000 + (m.variable - 60000) * 0.8, Fuel: 5000 } }));
  // the 10% size rule: a tight spender whose last 3 months are 5% up is above a very tight range, but not 10% above the baseline
  check("above the range but less than 10% above the baseline: nothing", T.findSpendingAboveBaseline({ months: mon(15, (i) => (i >= 12 ? 63000 : 60000 + (i % 2 ? 150 : -150))) }), null);
  check("above the range and 10% or more above: found", T.findSpendingAboveBaseline({ months: mon(15, (i) => (i >= 12 ? 67000 : 60000 + (i % 2 ? 150 : -150))) }).id, "L40");
  // one-offs in the baseline are set aside and shown; the cap keeps only the 12 months before the window
  const withOne = T.findSpendingAboveBaseline({ months: rising.map((m, i) => (i === 3 ? { ...m, variable: 210000 } : m)) });
  check("a one-off in the baseline is named in the working", /Set aside as one-offs/.test(withOne.evidence.join(" ")) && withOne.numbers.oneOffs === 1, true);
  const longHist = mon(20, (i) => (i < 8 ? 30000 : i < 17 ? base(i) : 60000 + 9000 * (i - 16)));
  check("the baseline rolls: only the 12 months before the window are used (the old low months are not)", Math.abs(T.findSpendingAboveBaseline({ months: longHist }).numbers.variableEarly - 60000) < 3000, true);
  // B: a steady climb for a volatile spender. The usual range is wide so the level check does not fire, but the climb is steady and big enough.
  const wide = [0, 9000, -8000, 5000, -9000, 7000, -6000, 8000, -7000, 4000, -5000, 6000];
  const climb = (n, start) => mon(n, (i) => 60000 + wide[i % wide.length] + (i >= start ? 3500 * (i - start + 1) : 0));
  const c15 = T.findSpendingAboveBaseline({ months: climb(15, 6) });
  check("a steady climb inside a wide range is found by the trend test, not the level test", c15 && c15.via.join(","), "trend");
  check("the trend test does not start before 12 months", T.findSpendingAboveBaseline({ months: climb(11, 5) }), null);
  check("no climb, same wobble: nothing", T.findSpendingAboveBaseline({ months: mon(15, (i) => 60000 + wide[i % wide.length]) }), null);
  check("a climb that is steady but under 10% of the baseline: nothing", T.findSpendingAboveBaseline({ months: mon(15, (i) => 60000 + wide[i % wide.length] + (i >= 6 ? 400 * (i - 5) : 0)) }), null);
  check("a finding by the level test says via level", f.via.includes("level"), true);
  check("it names the group where the rise is", T.findSpendingAboveBaseline({ months: withG }).numbers.where, "Dining");
  check("robust spread ignores one wild value", T.robustSpread([10, 11, 9, 10, 10, 500]).median <= 10.5 && T.robustSpread([10, 11, 9, 10, 10, 500]).scale < 3, true);
  check("a flat series falls back to the mean absolute deviation (not zero) when it has any wobble", T.robustSpread([5, 5, 5, 5, 6]).scale > 0, true);
  // L41, L42
  const cover = (arr) => arr.map((m, i) => ({ date: mk(i) + "-28", months: m }));
  check("cover falling is found", T.findCoverFalling({ series: cover([9, 8.6, 8.1, 7.5, 7.2, 6.4, 6]) }).id, "L41");
  check("cover steady or rising: nothing", [T.findCoverFalling({ series: cover([8, 8.1, 8, 8.2, 8, 8.1, 8]) }), T.findCoverFalling({ series: cover([6, 6.5, 7, 7.5, 8, 8.5, 9]) })], [null, null]);
  const share = (arr) => arr.map((p, i) => ({ date: mk(i) + "-28", pct: p, name: "Fund A" }));
  check("concentration rising is found", T.findConcentrationRising({ series: share([30, 33, 36, 40, 44, 49, 55]) }).id, "L42");
  check("concentration flat or falling: nothing", [T.findConcentrationRising({ series: share([40, 41, 40, 39, 41, 40, 40]) }), T.findConcentrationRising({ series: share([55, 50, 45, 40, 36, 33, 30]) })], [null, null]);
  // L44 / L45
  const tx = []; const add = (id, date, amount) => tx.push({ id, date, amount });
  for (let i = 0; i < 12; i++) add("g" + i, mk(i) + "-05", 1500);                 // gym: all year, fixed
  for (let i = 0; i < 12; i++) add("n" + i, mk(i) + "-07", i < 9 ? 649 : 799);    // netflix: steps up for the last 3 months
  for (let i = 0; i < 6; i++) add("o" + i, mk(i) + "-09", 400);                   // old: stopped 6 months ago
  for (let i = 9; i < 12; i++) add("w" + i, mk(i) + "-11", 999);                  // new: started 3 months ago
  const com = (key, name, ids, extra) => ({ key, name, category: "Expense", frequency: "Monthly", lastAmount: 1, pattern: { recurs: true }, transactionIds: ids, ...extra });
  const commitments = [com("g", "Gym", Array.from({ length: 12 }, (_, i) => "g" + i)), com("n", "Netflix", Array.from({ length: 12 }, (_, i) => "n" + i)), com("o", "Old plan", Array.from({ length: 6 }, (_, i) => "o" + i), { lastAmount: 400 }), com("w", "New app", [9, 10, 11].map((i) => "w" + i), { lastAmount: 999 })];
  const today = mk(11) + "-28";
  const ch = T.findCommitmentChanges({ commitments, transactions: tx, today });
  check("a new commitment is found", ch.newOnes.map((x) => x.name), ["New app"]);
  check("an ended commitment is found", ch.ended.map((x) => x.name), ["Old plan"]);
  check("a steady one is neither", ch.newOnes.concat(ch.ended).some((x) => x.name === "Gym"), false);
  check("no changes: no finding", T.findCommitmentChanges({ commitments: commitments.slice(0, 1), transactions: tx, today }).finding, null);
  const incC = { key: "i", name: "Interest payout", category: "Income", frequency: "Monthly", lastAmount: 1013, pattern: { recurs: true }, transactionIds: [0, 1, 2].map((i) => "i" + i) };
  const txI = tx.concat([0, 1, 2].map((i) => ({ id: "i" + i, date: mk(i) + "-03", amount: 1013 })));
  const chI = T.findCommitmentChanges({ commitments: [commitments[0], incC], transactions: txI, today });
  check("an ended income is worded as income, not as a payment", [chI.finding.title, /^Income not seen since/.test(chI.finding.body), /Payment/.test(chI.finding.body)], ["A regular income has stopped appearing", true, false]);
  const chM = T.findCommitmentChanges({ commitments: commitments.concat([incC]), transactions: txI, today });
  check("income and payments are listed apart", chM.finding.body.indexOf("Income not seen") < chM.finding.body.indexOf("Payment not seen") && /^Your recurring income and payments/.test(chM.finding.title), true);
  const su = T.findStepUps({ commitments, transactions: tx });
  check("a step up is found with old, new and the yearly effect", su.ups.map((u) => [u.name, u.from, u.to, u.yearly]), [["Netflix", 649, 799, 1800]]);
  check("a single higher payment is not a step", T.findStepUps({ commitments: [com("n", "Netflix", Array.from({ length: 12 }, (_, i) => "n" + i))], transactions: tx.map((t) => (t.id === "n11" ? t : t.id === "n10" ? { ...t, amount: 649 } : t)) }), null);
  check("a variable amount is not a step", T.findStepUps({ commitments: [com("v", "Power", ["a", "b", "c", "d"])], transactions: [{ id: "a", date: "2026-01-01", amount: 3000 }, { id: "b", date: "2026-02-01", amount: 3500 }, { id: "c", date: "2026-03-01", amount: 4100 }, { id: "d", date: "2026-04-01", amount: 4100 }] }), null);
  // topShareSeries
  const snaps = [{ accountId: "a", asOfDate: "2026-01-28", holdings: [{ instrumentKey: "x", name: "X", currentValue: 60 }, { instrumentKey: "y", name: "Y", currentValue: 40 }] }, { accountId: "a", asOfDate: "2026-02-28", holdings: [{ instrumentKey: "x", name: "X", currentValue: 80 }, { instrumentKey: "y", name: "Y", currentValue: 20 }] }];
  check("largest share per month-end", T.topShareSeries(snaps, ["2026-01-31", "2026-02-28", "2025-12-31"]).map((s) => [s.date, Math.round(s.pct)]), [["2026-01-31", 60], ["2026-02-28", 80]]);
  console.log(`threats: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
