/**
 * Test life 0: Rohan, 41. Salary plus side income, two loans, school fees, a yearly premium, quarterly tax, a family trip, a raise
 * followed by rising spending, savings moved between his own accounts. 18 months, ending 28 Sep 2026.
 * See LEARNER_LAYER.md section 11. Row shapes are copied from src/demo/generateDemoData.js (the shapes the real engine reads).
 *
 * build({ emergency: "none" | "goal" }) returns { name, asOf, data, truth }.
 *   data  = what the app would hold (accounts, transactions, goals, holdingSnapshots, debtSchedules, ...)
 *   truth = what is really true, worked out by this file from its own inputs, never by the app's functions.
 * Not in this version yet: the two credit cards, the freelance-income type question, the house-upgrade goal, the policy (they need the
 * card, policy and goal parts of the harness; recorded in LEARNER_LAYER.md).
 */
const MONTHS = ["2025-04", "2025-05", "2025-06", "2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"];
const AS_OF = "2026-09-28";
const RAISE_INDEX = 9; // January 2026
const d = (i, day) => MONTHS[i] + "-" + String(day).padStart(2, "0");
const r2 = (n) => Math.round(n * 100) / 100;
const FREELANCE = [30000, 0, 45000, 60000, 12000, 38000, 0, 52000, 26000, 34000, 41000, 0, 28000, 47000, 22000, 60000, 35000, 31000];
const CLIENTS = ["NEFT-ACME CONSULTING PVT LTD", "UPI-BRIGHTWAVE DIGITAL", "IMPS-NOVA DESIGN STUDIO"];
const FREQ_STEP = { Monthly: 1, Quarterly: 3, "Semi-Annual": 6, Annual: 12 };

function build(opts) {
  const o = { emergency: "none", ...(opts || {}) };
  const accounts = [
    { id: "acc_b1", institution: "HDFC Bank", nickname: "HDFC Salary", type: "bank", uploadHistory: [{ periodStart: "2025-04-01", periodEnd: AS_OF }], balanceHistory: [{ asOfDate: "2025-03-31", balance: 450000 }], lastKnownBalance: 0 },
    { id: "acc_b2", institution: "ICICI Bank", nickname: "ICICI Savings", type: "bank", uploadHistory: [{ periodStart: "2025-04-01", periodEnd: AS_OF }], balanceHistory: [{ asOfDate: "2025-03-31", balance: 600000 }], lastKnownBalance: 0 },
    { id: "acc_home", institution: "HDFC Bank", nickname: "Home Loan", type: "debt", loanType: "Home Loan" },
    { id: "acc_car", institution: "ICICI Bank", nickname: "Car Loan", type: "debt", loanType: "Car Loan" },
    { id: "acc_mf", institution: "Zerodha Coin", nickname: "Mutual funds", type: "mutualFund", uploadHistory: [] },
  ];
  const txns = []; let n = 0;
  const push = (accountId, f) => { txns.push({ id: "t" + (++n), accountId, importBatchId: "b_" + accountId, purpose: "Personal", ...f }); };
  const rec = (accountId, i, day, desc, merchant, amount, extra) => push(accountId, { date: d(i, day), description: desc, merchant, amount, direction: "debit", category: "Expense", subCategory: "Fixed", frequencyClass: "Recurring", frequency: "Monthly", control: "Committed", ...extra });
  const spendRows = []; // variable spending, so the truth can be worked out without the app
  const creep = (i) => (i < RAISE_INDEX ? 1 : 1 + (1.03 * (i - RAISE_INDEX + 1)) / (MONTHS.length - RAISE_INDEX));

  MONTHS.forEach((_, i) => {
    push("acc_b1", { date: d(i, 1), description: "SALARY CREDIT PRIME SOFTWARE LTD", merchant: "Salary", amount: i < RAISE_INDEX ? 200000 : 220000, direction: "credit", category: "Income", subCategory: null, frequencyClass: "Recurring", frequency: "Monthly", control: null });
    if (i === 11) push("acc_b1", { date: d(i, 20), description: "ANNUAL BONUS PRIME SOFTWARE LTD", merchant: "Bonus", amount: 200000, direction: "credit", category: "Income", subCategory: null, frequencyClass: "Irregular", control: null });
    rec("acc_b1", i, 5, "ACH D-HDFC BANK HOME LOAN EMI-50200123", "Home Loan EMI", 55000, { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "acc_home" });
    rec("acc_b1", i, 7, "ACH D-ICICI BANK CAR LOAN EMI-77120931", "Car Loan EMI", 18000, { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "acc_car" });
    rec("acc_b1", i, 8, "UPI-ZERODHA COIN SIP-MUTUAL FUND", "SIP", 30000, { category: "Investment", subCategory: "Add", control: null, linkedAccountId: "acc_mf" });
    rec("acc_b1", i, 5, "NETFLIX.COM 4009", "Netflix", 649, { control: "Flexible" });
    rec("acc_b1", i, 6, "UPI-SPOTIFY INDIA-120021", "Spotify", 119, { control: "Flexible" });
    rec("acc_b1", i, 10, "UPI-CULT FIT GYM-2231", "Gym", 1500, { control: "Flexible" });
    rec("acc_b1", i, 12, "UPI-BESCOM BILL PAYMENT-BBPS", "Electricity", 4000, { control: "Committed" });
    rec("acc_b1", i, 15, "UPI-ACT BROADBAND-9988", "Internet", 1000, { control: "Flexible" });
    // savings moved between his own accounts: not income, not spending (both sides)
    push("acc_b1", { date: d(i, 9), description: "UPI-SELF TRANSFER TO ICICI SAVINGS", merchant: "Own account", amount: 20000, direction: "debit", category: "Transfer", subCategory: "Self", frequencyClass: "Recurring", frequency: "Monthly", control: null });
    push("acc_b2", { date: d(i, 9), description: "UPI-SELF TRANSFER FROM HDFC", merchant: "Own account", amount: 20000, direction: "credit", category: "Transfer", subCategory: "Self", frequencyClass: "Recurring", frequency: "Monthly", control: null });
    // freelance income into the second account, from three payers; a month can be empty
    if (FREELANCE[i] > 0) {
      const two = FREELANCE[i] >= 50000;
      const parts = two ? [Math.round(FREELANCE[i] * 0.6), FREELANCE[i] - Math.round(FREELANCE[i] * 0.6)] : [FREELANCE[i]];
      parts.forEach((amt, k) => push("acc_b2", { date: d(i, 14 + k * 9), description: CLIENTS[(i + k) % 3] + "-" + (4100 + i * 7 + k), merchant: "Freelance", amount: amt, direction: "credit", category: "Income", subCategory: null, frequencyClass: "Irregular", control: null }));
    }
    // variable spending: irregular, rising after the raise
    const f = creep(i);
    [["Groceries", "UPI-BIGBASKET ORDER", 10000, 6], ["Groceries", "UPI-ZEPTO ORDER", 10000, 20], ["Eating out", "UPI-ZOMATO ORDER", 9000, 17], ["Shopping", "UPI-AMAZON PAY", 14000, 22], ["Fuel", "UPI-INDIAN OIL PUMP", 6500, 11], ["Household", "UPI-URBAN COMPANY HOME", 24000, 3]].forEach(([m, desc, base, day], k) => {
      const amt = Math.round((base * f * (0.96 + ((i * 7 + k * 3) % 9) / 100)) / 10) * 10;
      push("acc_b1", { date: d(i, day), description: desc + "-" + (3000 + i * 11 + k), merchant: m, amount: amt, direction: "debit", category: "Expense", subCategory: "Variable", frequencyClass: "Irregular", control: "Flexible" });
    });
  });
  // quarterly advance tax, twice-yearly school fee, yearly premium
  [2, 5, 8, 11, 14, 17].forEach((i) => rec("acc_b1", i, 15, "ONLINE ADVANCE TAX PAYMENT ITD CHALLAN 280", "Advance Tax", 45000, { frequency: "Quarterly" }));
  [2, 8, 14].forEach((i) => rec("acc_b1", i, 9, "UPI-DPS SCHOOL FEES-778812", "School Fee", 60000, { frequency: "Semi-Annual", purpose: "Household" }));
  [0, 12].forEach((i) => rec("acc_b1", i, 14, "UPI-STAR HEALTH INSURANCE PREMIUM-5521", "Health Insurance", 38000, { frequency: "Annual" }));
  // one family trip (a single large spend), and one refund
  push("acc_b1", { date: d(4, 12), description: "UPI-MAKEMYTRIP FAMILY TRIP-88211", merchant: "Travel", amount: 150000, direction: "debit", category: "Expense", subCategory: "Variable", frequencyClass: "Irregular", control: "Flexible" });
  push("acc_b1", { date: d(13, 8), description: "AMAZON REFUND-OD1123", merchant: "Shopping", amount: 4500, direction: "credit", category: "Expense", subCategory: "Variable", frequencyClass: "Irregular", control: "Flexible" });
  // The savings account (acc_b2) is credited interest of 3% a year each quarter-end (Jun, Sep, Dec, Mar), on its month-end balances for the quarter; acc_b1 credits none.
  {
    const bal2 = {}; let run = 600000;
    const byDate = txns.filter((t) => t.accountId === "acc_b2").sort((x, y) => x.date.localeCompare(y.date));
    MONTHS.forEach((m) => { byDate.filter((t) => t.date.slice(0, 7) === m).forEach((t) => { run += t.direction === "credit" ? t.amount : -t.amount; }); bal2[m] = run; });
    [2, 5, 8, 11, 14].forEach((qi) => { // quarter-ends Jun 25, Sep 25, Dec 25, Mar 26, Jun 26 (the Sep 26 credit is not yet in the statement)
      const ms = [MONTHS[qi - 2], MONTHS[qi - 1], MONTHS[qi]], avg = ms.reduce((x, m) => x + bal2[m], 0) / 3, amt = r2((avg * 0.03) / 4);
      push("acc_b2", { date: d(qi, 30), description: "INT.PD:CREDIT INTEREST", merchant: "Bank interest", amount: amt, direction: "credit", category: "Income", subCategory: "Interest", frequencyClass: "Recurring", frequency: "Quarterly", control: null });
    });
  }
  txns.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id, undefined, { numeric: true }));

  // debt schedules (same shape as the demo loan schedule)
  const sched = (accountId, start, rate, emi) => { let bal = start; const entries = MONTHS.map((m) => { const interest = r2(bal * rate / 12), principal = r2(emi - interest), closingBalance = r2(bal - principal); bal = closingBalance; return { period: m, principal, interest, emi, closingBalance }; }); return { accountId, importedAt: Date.parse("2025-04-01"), entries }; };
  const debtSchedules = [sched("acc_home", 5200000, 0.086, 55000), sched("acc_car", 640000, 0.095, 18000)];

  // holdings: an equity fund fed by the SIP, and a liquid fund
  const EQ = "isin:INF000EQ0001", LIQ = "isin:INF000LQ0001";
  let inv = 900000, eqVal = 1000000; const eqFactor = [1.01, 1.02, 0.99, 1.03, 1.01, 0.98, 1.02, 1.01, 1.03, 0.99, 1.02, 0.97, 1.03, 1.02, 1.01, 1.02, 0.99, 1.02];
  const holdingSnapshots = MONTHS.map((m, i) => {
    inv += 30000; eqVal = r2((eqVal + 30000) * eqFactor[i]);
    const liq = r2(400000 * (1 + 0.006 * (i + 1))), liqInv = 400000;
    return { id: "snap_" + i, accountId: "acc_mf", asOfDate: m + "-28", importedAt: Date.parse(m + "-28"), totalCurrentValue: r2(eqVal + liq), totalInvestedValue: inv + liqInv,
      holdings: [{ instrumentKey: EQ, name: "Parag Parikh Flexi Cap Fund", instrumentName: "Parag Parikh Flexi Cap Fund", currentValue: eqVal, investedValue: inv }, { instrumentKey: LIQ, name: "Axis Liquid Fund", instrumentName: "Axis Liquid Fund", currentValue: liq, investedValue: liqInv }] };
  });
  const last = holdingSnapshots[holdingSnapshots.length - 1];
  const goals = [{ id: "goal_edu", name: "Child's education", type: "education", createdAt: Date.parse("2025-04-01"), yearsToGoal: 9, costToday: 3000000, costIsEstimate: false, inflationRate: 10, returnRate: 12, sipPlannedMonthly: 0, manualLumpsumAllocation: 0 }];
  if (o.emergency === "goal") goals.push({ id: "goal_em", name: "Emergency fund", type: "emergency", createdAt: Date.parse("2025-04-01"), yearsToGoal: 0.5, emergencyMonths: 6, costToday: 0, assignedInstrumentKeys: [LIQ], emergencyCash: 200000 });

  const data = { accounts, transactions: txns, goals, holdingSnapshots, debtSchedules, otherInvestments: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 150000,
    household: { me: true, partner: true, kids: true }, householdAnswered: true, priorities: ["security"], profileQA: { answers: {}, state: {} } };

  // ---- truth, worked out here from the inputs above
  const bal = { acc_b1: 450000, acc_b2: 600000 };
  txns.forEach((t) => { if (bal[t.accountId] !== undefined) bal[t.accountId] += t.direction === "credit" ? t.amount : -t.amount; });
  const byMonth = {}; MONTHS.forEach((m) => { byMonth[m] = { income: 0, expense: 0, debtPayments: 0, invested: 0, self: 0 }; });
  txns.forEach((t) => {
    const m = t.date.slice(0, 7), b = byMonth[m], amt = t.direction === "credit" ? t.amount : -t.amount;
    if (t.category === "Income" && t.direction === "credit") b.income += t.amount;
    else if (t.category === "Expense") b.expense += -amt;
    else if (t.category === "Investment") b.invested += -amt;
    else if (t.category === "Transfer" && t.subCategory === "Debt Payment") b.debtPayments += -amt;
    else if (t.category === "Transfer" && t.subCategory === "Self") b.self += -amt;
  });
  const monthKeys = MONTHS.slice();
  const incomeByMonth = monthKeys.map((m) => r2(byMonth[m].income)), expenseByMonth = monthKeys.map((m) => r2(byMonth[m].expense));
  const interestByMonth = monthKeys.map((m) => r2(debtSchedules.reduce((sum, d) => sum + (d.entries.find((e) => e.period === m) || { interest: 0 }).interest, 0)));
  const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const median = (a) => { const x = a.slice().sort((p, q) => p - q), k = x.length; return k % 2 ? x[(k - 1) / 2] : (x[k / 2 - 1] + x[k / 2]) / 2; };
  const commitments = [ // what is genuinely a fixed, recurring commitment (name, amount, how often)
    { name: "Home Loan EMI", amount: 55000, frequency: "Monthly" }, { name: "Car Loan EMI", amount: 18000, frequency: "Monthly" }, { name: "SIP", amount: 30000, frequency: "Monthly", investment: true },
    { name: "Netflix", amount: 649, frequency: "Monthly" }, { name: "Spotify", amount: 119, frequency: "Monthly" }, { name: "Gym", amount: 1500, frequency: "Monthly" },
    { name: "Electricity", amount: 4000, frequency: "Monthly" }, { name: "Internet", amount: 1000, frequency: "Monthly" },
    { name: "Advance Tax", amount: 45000, frequency: "Quarterly" }, { name: "School Fee", amount: 60000, frequency: "Semi-Annual" }, { name: "Health Insurance", amount: 38000, frequency: "Annual" },
  ].map((c) => ({ ...c, monthly: c.amount / FREQ_STEP[c.frequency] })).filter((c) => !c.investment); // cover is on expenses: the SIP is saving, not an essential expense (decided 16 Oct)
  const essentialMonthly = Math.round(commitments.reduce((s, c) => s + c.monthly, 0)); // the user's rule: every recurring expense commitment (not income, not an investment), each spread over its months
  const cash = r2(bal.acc_b1 + bal.acc_b2);
  accounts[0].lastKnownBalance = r2(bal.acc_b1); accounts[1].lastKnownBalance = r2(bal.acc_b2); // what the app keeps from the latest statement
  const emergency = o.emergency === "goal" ? last.holdings[1].currentValue : 0;
  // What his investments returned a year over the last 12 months: the money-weighted rate (IRR) of the dated flows (value 12 months ago, the SIP each month, value now), found by bisection.
  const investReturnPct = (() => {
    const v = (k) => holdingSnapshots[k].totalCurrentValue, n = 12, start = holdingSnapshots.length - 1 - n;
    const f = (rm) => { let pv = -v(start); for (let t = 1; t <= n; t++) pv -= 30000 / Math.pow(1 + rm, t - 0.5); pv += v(start + n) / Math.pow(1 + rm, n); return pv; };
    let lo = -0.5, hi = 0.5; for (let q = 0; q < 200; q++) { const mid = (lo + hi) / 2; if (f(mid) > 0) lo = mid; else hi = mid; }
    return Math.round((Math.pow(1 + (lo + hi) / 2, 12) - 1) * 1000) / 10;
  })();
  // Free cash at each of the last six month-ends with perfect foresight: the lowest balance over the next 30 days of the real rows, less the cushion (and the cash set aside for the goal). An upper bound: the app only sees the past.
  const idleTruth = (() => {
    const ends = MONTHS.filter((m) => m < AS_OF.slice(0, 7)).slice(-6).map((m) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10));
    const bankRows = txns.filter((t) => t.accountId === "acc_b1" || t.accountId === "acc_b2");
    const open = { acc_b1: 450000, acc_b2: 600000 }; const cushion = 150000 + (o.emergency === "goal" ? 200000 : 0);
    const vals = ends.map((D) => {
      let bal = open.acc_b1 + open.acc_b2; bankRows.filter((t) => t.date <= D).forEach((t) => { bal += t.direction === "credit" ? t.amount : -t.amount; });
      const end = new Date(new Date(D + "T00:00:00Z").getTime() + 30 * 86400000).toISOString().slice(0, 10);
      let low = bal; bankRows.filter((t) => t.date > D && t.date <= end).sort((x, y) => x.date.localeCompare(y.date)).forEach((t) => { bal += t.direction === "credit" ? t.amount : -t.amount; if (bal < low) low = bal; });
      return { date: D, amount: Math.max(0, Math.floor(low - cushion)) };
    });
    return { series: vals, idle: Math.min(...vals.map((x) => x.amount)) };
  })();
  // L40 truth: spending that is not a recurring commitment, by month, and its typical amount before and in the latest 3 months
  const variableByMonth = MONTHS.map((m) => r2(txns.filter((t) => t.date.slice(0, 7) === m && t.category === "Expense" && t.frequencyClass !== "Recurring").reduce((x, t) => x + (t.direction === "credit" ? -t.amount : t.amount), 0)));
  const doneMonths = MONTHS.filter((m) => m < AS_OF.slice(0, 7)), vDone = doneMonths.map((m) => variableByMonth[MONTHS.indexOf(m)]);
  const variableLate = Math.round(median(vDone.slice(-3)));
  // the usual month: the 12 months before the latest 3, with one-offs (modified Z above 3.5 against the median and MAD of those months) set aside
  const earlier12 = vDone.slice(0, -3).slice(-12), med12 = median(earlier12), mad12 = median(earlier12.map((v) => Math.abs(v - med12)));
  const variableEarly = Math.round(median(earlier12.filter((v) => !(mad12 > 0 && Math.abs(0.6745 * (v - med12) / mad12) > 3.5))));
  // L42 truth: the equity fund's share of the portfolio at the month-ends the app looks at (the last 12 complete months)
  const shareAt = (snap) => 100 * snap.holdings[0].currentValue / (snap.holdings[0].currentValue + snap.holdings[1].currentValue);
  const shareSnaps = holdingSnapshots.filter((x) => x.asOfDate.slice(0, 7) < AS_OF.slice(0, 7)).slice(-12);
  const topShareFirst = shareAt(shareSnaps[0]), topShareLast = shareAt(shareSnaps[shareSnaps.length - 1]);
  const truth = {
    monthKeys, incomeByMonth, expenseByMonth, interestByMonth,
    typical: { incomeAverage: Math.round(mean(incomeByMonth)), incomeMedian: Math.round(median(incomeByMonth)), spendingAverage: Math.round(mean(expenseByMonth)), spendingMedian: Math.round(median(expenseByMonth)) },
    savingsRateByMonth: monthKeys.map((m, k) => (incomeByMonth[k] > 0 ? (incomeByMonth[k] - expenseByMonth[k] - interestByMonth[k]) / incomeByMonth[k] : null)), // income less spending less loan interest (from the debt schedules; principal is not spending); decided 16 Oct
    spareRateByMonth: monthKeys.map((m) => { const b = byMonth[m]; return b.income > 0 ? (b.income - b.expense - b.debtPayments) / b.income : null; }), // income less spending and debt payments; investments and own transfers are not spending
    commitments, essentialMonthly, cash, emergency, coverMonths: Math.round(((cash + emergency) / essentialMonthly) * 10) / 10,
    bankTotal: cash, investmentValue: last.totalCurrentValue, debtOutstanding: r2(debtSchedules.reduce((s, x) => s + x.entries[x.entries.length - 1].closingBalance, 0)),
    emergencyHoldingValue: emergency, liquidFundValue: last.holdings[1].currentValue, emergencyGoalSet: o.emergency === "goal",
    emergencyCash: o.emergency === "goal" ? 200000 : 0, variableByMonth, variableEarly, variableLate, topShareFirst, topShareLast, bankRatePct: 3, investReturnPct, idleTruth,
  };
  return { name: "Rohan (" + (o.emergency === "goal" ? "with an Emergency fund goal" : "no Emergency fund goal") + ")", asOf: AS_OF, data, truth };
}
module.exports = { build, MONTHS, AS_OF };
