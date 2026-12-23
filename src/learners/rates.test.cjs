/** Tests for the person's own rates and the idle-money learners. Run: node src/learners/rates.test.cjs */
(async () => {
  const R = await import("./rates.js"), I = await import("./idleMoney.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const mon = (i) => { const t = 2025 * 12 + 3 + i; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0") + "-28"; };
  const snaps = (n, f) => Array.from({ length: n }, (_, i) => ({ accountId: "a", asOfDate: mon(i), totalCurrentValue: f(i), totalInvestedValue: 100000 }));
  // 1% a month with nothing added: 12 steps give 1.01^12 - 1 = 12.7% a year
  const r = R.investmentReturn(snaps(13, (i) => 100000 * Math.pow(1.01, i)));
  check("1% a month, nothing added: 12.7% a year over 12 months", [r.annualPct, r.months], [12.7, 12]);
  check("a flat portfolio returns 0", R.investmentReturn(snaps(10, () => 100000)).annualPct, 0);
  check("too few months: no figure", R.investmentReturn(snaps(5, (i) => 100000 + i)), null);
  check("no snapshots: no figure", R.investmentReturn([]), null);
  // money added is not return: 10,000 added every month, value grows only by what is added
  const added = Array.from({ length: 13 }, (_, i) => ({ accountId: "a", asOfDate: mon(i), totalCurrentValue: 100000 + 10000 * i, totalInvestedValue: 100000 + 10000 * i }));
  check("money added is not counted as return", R.investmentReturn(added).annualPct, 0);
  // two accounts add up
  const two = [...snaps(13, (i) => 50000 * Math.pow(1.01, i)).map((s) => ({ ...s, totalInvestedValue: 50000 })), ...snaps(13, (i) => 50000 * Math.pow(1.01, i)).map((s) => ({ ...s, accountId: "b", totalInvestedValue: 50000 }))];
  check("two accounts together", R.investmentReturn(two).annualPct, 12.7);
  // bank rate: balance 100000 all year, 750 credited each quarter = 3% a year
  const acct = [{ id: "b1" }];
  const tx = []; for (let q = 0; q < 4; q++) tx.push({ accountId: "b1", date: mon(q * 3 + 5).slice(0, 8) + "30", category: "Income", subCategory: "Interest", direction: "credit", amount: 750 });
  tx.push({ accountId: "b1", date: mon(0), category: "Expense", direction: "debit", amount: 1 }, { accountId: "b1", date: mon(14), category: "Expense", direction: "debit", amount: 1 });
  const b = R.bankRate(tx, acct, () => 100000, "2026-07-10");
  check("750 a quarter on 100,000 is 3% a year", [b.annualPct, b.months, b.accounts], [3, 12, 1]);
  check("no interest rows: no figure", R.bankRate([{ accountId: "b1", date: "2026-01-01", category: "Expense", direction: "debit", amount: 1 }], acct, () => 1, "2026-07-10"), null);
  check("opportunity cost: 6,00,000 at 11% against 3%", R.opportunityCost(600000, 3, 11), { yearly: 48000, diffPct: 8 });
  check("equal rates: nothing", R.opportunityCost(600000, 11, 11).yearly, 0);
  check("investing below the bank: nothing", R.opportunityCost(600000, 11, 5).yearly, 0);
  check("a rate unknown: no figure, no assumed rate", [R.opportunityCost(600000, null, 11), R.opportunityCost(600000, 3, null)], [null, null]);
  check("double the amount doubles the figure, same percent", [R.opportunityCost(1200000, 3, 11).yearly, R.opportunityCost(1200000, 3, 11).diffPct], [96000, 8]);
  // learners
  const series = ["2026-04-30", "2026-05-31", "2026-06-30"].map((d, i) => ({ date: d, amount: [650000, 600000, 700000][i] }));
  const f = I.findIdleMoney({ series, bank: { annualPct: 3, interest: 18000, months: 12 }, invest: { annualPct: 11, months: 12 } });
  check("idle money is the amount free at every month-end", f.amount, 600000);
  check("it shows the 'if' with both rates and the difference", /about 11%/.test(f.body) && /about 3%/.test(f.body) && /48,000 a year/.test(f.body), true);
  check("it never says lost, wasted or what to do", /lost|waste|should|move it|invest it/i.test(f.title + f.body + f.evidence.join(" ")), false);
  check("one month-end with nothing free: no idle money", I.findIdleMoney({ series: [...series, { date: "2026-07-31", amount: 0 }], bank: null, invest: null }), null);
  check("no investment return: amount stated, no figure", /cannot be worked out/.test(I.findIdleMoney({ series, bank: { annualPct: 3, interest: 1, months: 12 }, invest: null }).body), true);
  const g = I.findEmergencyCash({ cashSetAside: 200000, bank: { annualPct: 3, interest: 6000, months: 12 }, invest: { annualPct: 11, months: 12 } });
  check("emergency cash in the bank: the figure is for that part only", [g.id, g.opportunityCost.yearly], ["L28", 16000]);
  check("no cash set aside: nothing", I.findEmergencyCash({ cashSetAside: 0, bank: null, invest: null }), null);
  console.log(`rates: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
