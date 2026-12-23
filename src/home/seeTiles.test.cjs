// Tests for the See tiles and the income profile (backlog 312/313). Run: node src/home/seeTiles.test.cjs
// The profile is tested on several made-up people, not on one person's data: salaried, freelancer, investor, job change, one-time only, too short.
(async () => {
  const S = await import("./seeTiles.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const mk = (i) => { const t = 2025 * 12 + i; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0"); }; // i = 0 is Jan 2025
  const inc = (i, amount, cls, freq, name) => ({ date: mk(i) + "-05", category: "Income", direction: "credit", amount, frequencyClass: cls, frequency: freq || null, merchant: name || "x" });
  const exp = (i, amount, sub) => ({ date: mk(i) + "-10", category: "Expense", direction: "debit", amount, subCategory: sub || "Household", frequencyClass: "Irregular" });
  const TODAY = mk(12); // 12 complete months: 2025-01 to 2025-12
  const run = (tx, n = 12) => S.incomeProfile(S.monthlyFigures(tx, { todayKey: mk(n) }));

  // --- Salaried: a monthly salary every month, a one-time bonus in one month (left out)
  const sal = []; for (let i = 0; i < 12; i++) { sal.push(inc(i, 100000, "Recurring", "Monthly", "Employer")); sal.push(exp(i, 60000)); }
  sal.push(inc(9, 400000, "One-Time", null, "Bonus"));
  let r = run(sal); check("salaried: Recurring", r.profile, "recurring"); check("salaried: label", r.label, "Recurring");
  check("salaried: the one-time bonus is shown as left out", r.working.some((l) => /one-time credits of/.test(l)), true);

  // --- Freelancer: invoices of different sizes, none repeating; one far above the rest in month 8
  const fl = []; const amts = [40000, 52000, 30000, 61000, 45000, 38000, 55000, 420000, 47000, 33000, 58000, 41000];
  amts.forEach((a, i) => { fl.push(inc(i, a, "Irregular", null, "Client " + i)); fl.push(exp(i, 35000)); });
  r = run(fl); check("freelancer: Variable", r.profile, "variable");
  check("freelancer: the big month is named as a surge", r.surges, [mk(7)]);
  check("freelancer: label names the surge", /^Variable, with surges in /.test(r.label), true);

  // --- Freelancer with no month standing out: Variable, no surge named
  const fl2 = []; [40000, 52000, 30000, 61000, 45000, 38000, 55000, 49000, 47000, 33000, 58000, 41000].forEach((a, i) => fl2.push(inc(i, a, "Irregular", null, "Client " + i)));
  r = run(fl2); check("steady-ish irregular: Variable with no surge", [r.profile, r.surges, r.label], ["variable", [], "Variable"]);

  // --- Investor: dividends every quarter, marked recurring; the other months have no income
  const inv = []; for (let i = 0; i < 12; i++) inv.push(exp(i, 20000)); [2, 5, 8, 11].forEach((i) => inv.push(inc(i, 50000, "Recurring", "Quarterly", "Fund")));
  r = run(inv); check("quarterly recurring income: Recurring (quiet months are not counted)", r.profile, "recurring");

  // --- Investor whose dividends are not marked recurring: Variable
  const inv2 = []; for (let i = 0; i < 12; i++) inv2.push(exp(i, 20000)); [2, 5, 8, 11].forEach((i) => inv2.push(inc(i, 50000, "Irregular", null, "Co" + i)));
  r = run(inv2); check("irregular dividends: Variable", r.profile, "variable");

  // --- Job change: salary for the first 6 months, then irregular contract work
  const jc = []; for (let i = 0; i < 12; i++) jc.push(i < 6 ? inc(i, 90000, "Recurring", "Monthly", "Employer") : inc(i, 20000 + 7000 * (i % 3), "Irregular", null, "Client"));
  r = run(jc); check("job change: window is the latest 6 months only, all irregular, so Variable", r.profile, "variable");
  const jc2 = []; for (let i = 0; i < 12; i++) jc2.push(i < 9 ? inc(i, 90000, "Recurring", "Monthly", "Employer") : inc(i, 20000, "Irregular", null, "Client"));
  r = run(jc2); check("job change part-way through the window: Mixed", r.profile, "mixed");

  // --- Salary plus a large irregular side income in some months: Mixed
  const mx = []; for (let i = 0; i < 12; i++) { mx.push(inc(i, 50000, "Recurring", "Monthly", "Employer")); if (i % 3 === 0) mx.push(inc(i, 90000, "Irregular", null, "Side")); }
  r = run(mx); check("salary plus big side income in some months: Mixed", r.profile, "mixed");

  // --- Not enough months
  r = run(sal, 5); check("5 months: no profile", r.profile, null); check("5 months: says how many are missing", /Needs 1 more complete month /.test(r.missing) && /you have 5/.test(r.missing), true);
  // --- One-time credits only
  r = run(Array.from({ length: 8 }, (_, i) => inc(i, 100000, "One-Time", null, "Refund" + i)), 8); check("one-time credits only: no profile", [r.profile, /No income/.test(r.missing)], [null, true]);
  // --- A statement month with no transactions at all is not counted as a month
  const gap = []; for (let i = 0; i < 12; i++) if (i !== 4) gap.push(inc(i, 100000, "Recurring", "Monthly", "Employer"));
  check("a month with no transaction is not listed", S.monthlyFigures(gap, { todayKey: mk(12) }).length, 11);

  // --- Figures
  const fig = S.monthlyFigures([inc(0, 100000, "Recurring", "Monthly"), exp(0, 30000, "Personal"), { date: mk(0) + "-12", category: "Expense", direction: "credit", amount: 5000, subCategory: "Personal", frequencyClass: "Irregular" }, { date: mk(0) + "-15", category: "Investment", direction: "debit", amount: 20000 }, { date: mk(0) + "-20", category: "Investment", direction: "credit", amount: 5000 }], { loanInterest: { [mk(0)]: 3000 }, todayKey: mk(1) });
  check("spending = expense less refunds plus loan interest", fig[0].spending, 28000);
  check("savings = income less spending; investing is not spending", fig[0].savings, 72000);
  check("net invested = put in less taken out", fig[0].invested, 15000);
  check("spending by group, with loan interest as its own group", fig[0].groups, { Personal: 25000, "Loan interest": 3000 });
  check("the current month is not complete and is left out", S.monthlyFigures([inc(3, 1, "Recurring")], { todayKey: mk(3) }).length, 0);

  // --- Comparison with last month
  const c = S.compareWithLastMonth;
  check("one month: no comparison", c([100], "higher").kind, "none");
  check("income up well beyond the usual swing: better", c([100, 102, 99, 101, 103, 140], "higher").kind, "better");
  check("spending up well beyond the swing: worse", c([100, 102, 99, 101, 103, 140], "lower").kind, "worse");
  check("spending down well beyond the swing: better", c([100, 102, 99, 101, 103, 60], "lower").kind, "better");
  check("a change inside the usual swing: about the same", c([100, 110, 95, 108, 98, 104], "higher").kind, "same");
  check("no change: about the same", c([100, 110, 95, 108, 98, 98], "higher").text, "About the same as last month.");
  const early = c([100, 120], "higher"); check("too few months: plain change, marked early", [early.kind, early.early, /early/.test(early.text)], ["better", true, true]);
  check("the sentence carries both numbers", /₹1,00,000, now ₹1,40,000/.test(c([100000, 140000], "higher").text), true);

  // --- Tiles
  const t = S.seeTiles(S.monthlyFigures(sal, { todayKey: TODAY }));
  check("four tiles", t.map((x) => x.id), ["income", "spending", "savings", "investments"]);
  const incT = t[0]; check("income tile: latest month and usual", [incT.value, incT.usual], [100000, 100000]);
  check("income tile: sparkline is the last 6 months", incT.spark.length, 6);
  check("tile working lists month-by-month figures and the usual month", incT.working.length === 2 && /usual month/.test(incT.working[1]), true);
  check("no tiles without a complete month", S.seeTiles([]), []);
  const wording = JSON.stringify(t) + JSON.stringify(S.incomeProfile(S.monthlyFigures(sal, { todayKey: TODAY })));
  check("no advice, praise or percent-return words", /should|great|well done|growth|return|wasted|lost/i.test(wording), false);

  // --- Understand rows
  const ur = S.understandRows(S.monthlyFigures([inc(0, 100000, "Recurring", "Monthly"), inc(0, 5000, "One-Time"), exp(0, 30000, "Personal"), exp(0, 10000, "Household")], { loanInterest: { [mk(0)]: 2000 }, todayKey: mk(1) }));
  check("understand: groups largest first, loan interest as a group", ur.groups.map((g) => [g.group, g.now]), [["Personal", 30000], ["Household", 10000], ["Loan interest", 2000]]);
  check("understand: income by source", ur.sources, [{ source: "Recurring", amount: 100000 }, { source: "One-time", amount: 5000 }]);
  check("understand: savings lines start with income and end with what is left and the investing note", [ur.savingsLines[0], /left after spending \u20B963,000/.test(ur.savingsLines[ur.savingsLines.length - 2]), /investing is not counted/.test(ur.savingsLines[ur.savingsLines.length - 1])], ["Income \u20B91,05,000", true, true]);
  check("understand: nothing without a complete month", S.understandRows([]), null);

  // --- A stored backup, if one is present (the user's own data: shape only, not the point of the rule)
  try {
    const d = JSON.parse(require("fs").readFileSync(process.env.BW_BACKUP || "/dev/null", "utf8")).data;
    const rr = S.incomeProfile(S.monthlyFigures(d.transactions, { todayKey: "2026-10" }));
    console.log("backup profile:", rr.label, "|", (rr.working || []).slice(0, 3).join(" / ").slice(0, 200));
    check("backup: a profile is given or says what is missing", rr.profile !== null || typeof rr.missing === "string", true);
  } catch (e) { /* no backup supplied */ }

  console.log(pass + " passed, " + fail + " failed");
  process.exit(fail ? 1 : 0);
})();
