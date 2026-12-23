/** Tests for wealth.js (debt, invest, networth, goals) and their catalogue status. Run: node src/ask/packs/wealth.test.cjs */
(async () => {
  const K = await import("./index.js"); const I = await import("../instant.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const tx = (id, date, amt, cat, sub) => ({ id, date, description: "X", merchant: "X", amount: amt, direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, accountId: "bank" });
  const f = { asOf: "2026-10-10", months: 4, cash: 50000, cushion: 0, lastTxnDate: "2026-10-08", aliases: [],
    accounts: [{ id: "bank", nickname: "HDFC", type: "bank" }, { id: "card", nickname: "SBI Card", type: "creditCard", lastKnownBalance: 12000 }],
    transactions: [tx("1", "2026-08-03", 5000, "Investment", "Add"), tx("2", "2026-09-03", 7000, "Investment", "Add"), tx("3", "2026-09-04", 100, "Expense", "Food")],
    debt: { hasData: true, currentOutstanding: 400000, asOfPeriod: "2026-10", cumulativePrincipalPaid: 100000, cumulativeInterestPaid: 30000, nextEmiPeriod: "2026-11", nextEmiAmount: 15000, loanComplete: false },
    holdings: [{ account: "Zerodha", asOf: "2026-10-01", invested: 100000, current: 120000, count: 8 }],
    netWorth: { bankTotal: 50000, creditCardOwed: 12000, marketTrackedValue: 120000, otherInvestmentsValue: 30000, totalDebt: 400000, totalAssets: 200000, totalLiabilities: 412000, netWorth: -212000 },
    netWorthPrevious: { netWorth: -230000 },
    goals: [{ name: "House", target: 5000000, monthsLeft: 60, sipPlannedMonthly: 25000, targetDate: "Oct 2031" }] };
  const d = K.buildPackFor("debt", f, null, null).data;
  check("debt: card, loan and next EMI", [d.card_owed_total, d.loans.loan_outstanding, d.loans.next_emi], [12000, 400000, 15000]);
  const iv = K.buildPackFor("invest", f).data;
  check("invest: gain, contributions and average (no securities listed)", [iv.accounts[0].gain, iv.contributions.length, iv.average_monthly_contribution, Object.keys(iv.accounts[0]).includes("holdings")], [20000, 2, 6000, false]);
  const nw = K.buildPackFor("networth", f).data;
  check("networth: totals and change", [nw.net_worth, nw.assets, nw.liabilities, nw.change_since_previous], [-212000, 200000, 412000, 18000]);
  const g = K.buildPackFor("goals", f).data;
  check("goals: target, date, months left", [g.goals[0].target, g.goals[0].goal_date, g.goals[0].months_left], [5000000, "Oct 2031", 60]);
  const empty = { ...f, accounts: [], debt: null, holdings: [], netWorth: null, goals: [], transactions: [tx("3", "2026-09-04", 100, "Expense", "Food")] };
  check("empty data: every pack says why it is unavailable", ["debt", "invest", "networth", "goals"].map((c) => !!K.buildPackFor(c, empty).unavailable), [true, true, true, true]);
  const st = Object.fromEntries(K.buildCatalogue(f).components.map((c) => [c.id, c.status])), se = Object.fromEntries(K.buildCatalogue(empty).components.map((c) => [c.id, c.status]));
  check("catalogue: usable with data, empty without", [st.debt, st.invest, st.networth, st.goals, se.debt, se.invest, se.networth, se.goals], ["partial", "partial", "partial", "partial", "empty", "empty", "empty", "empty"].map((x, i) => (i < 4 ? "available" : x)));
  const ans = (c, lens) => I.instantAnswer({ component: c, lens }, K.buildPackFor(c, f)).lines.join(" | ");
  check("instant: debt line", /SBI Card: owed ₹12,000/.test(ans("debt", "what_is_it")) && /next EMI ₹15,000/.test(ans("debt", "next_due")), true);
  check("instant: networth line", /Net worth: −₹2,12,000/.test(ans("networth", "what_is_it")) && /up ₹18,000/.test(ans("networth", "trend")), true);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
