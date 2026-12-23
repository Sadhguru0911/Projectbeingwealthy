/**
 * Runs the app's REAL functions on a test life and returns the measures the learners will use. Nothing here is re-implemented:
 *  - golden/inproc-engine.cjs bundles the shipped src/App.jsx and gives access to its engine functions;
 *  - the pure modules (src/projection/cover.js, src/ask/askEngine.js, src/ask/spendRule.js) are imported as they are.
 * The steps for months of cover are the same steps coverForHome takes on the Home screen (src/App.jsx).
 */
const path = require("path");
const { pathToFileURL } = require("url");
const E = require("../inproc-engine.cjs");
const imp = (rel) => import(pathToFileURL(path.join(__dirname, "../../src", rel)).href);

let mods = null;
async function load() { if (!mods) mods = { cover: await imp("projection/cover.js"), ask: await imp("ask/askEngine.js"), spend: await imp("ask/spendRule.js") }; return mods; }

async function measure(life) {
  const { cover, ask, spend } = await load();
  const d = life.data, txns = d.transactions, accounts = d.accounts, asOf = life.asOf, rules = d.rules || [], aliases = d.merchantAliases || [];
  const bank = accounts.filter((a) => a.type === "bank");
  const keys = [...new Set(txns.map((t) => t.date.slice(0, 7)))].sort();
  const cash = E.computeAggregateCashBalance(bank, txns, asOf);
  const nw = E.computeNetWorthSummary(accounts, d.holdingSnapshots, d.otherInvestments || [], d.debtSchedules || []);
  const tm = ask.typicalMonths({ transactions: txns, accounts, firstMonth: keys[0], lastMonth: keys[keys.length - 1], months: keys.length, asOf });
  const loanInterest = (await imp("projection/loanInterest.js")).loanInterestByMonth(d.debtSchedules);
  const bundle = E.buildMonthlySummaryBundle(txns, aliases, loanInterest);
  const commitments = E.computeRecurringCommitments(txns, accounts, rules, aliases);
  const behaviors = E.computeAmountBehaviors(txns, aliases, accounts);
  const streams = E.computeForecastStreams(txns, accounts, commitments, aliases, asOf.slice(0, 7), {});
  const refinement = E.computeCardPaymentRefinement(commitments, behaviors, streams, accounts);
  const ess = cover.essentialMonthly({ commitments, amountBehaviors: behaviors, excludedKeys: refinement.excludedRecurringKeys, reroutedKeys: E.computeRerouteEligibleKeys(commitments), refinedAmounts: refinement.refinedDebtPaymentAmounts, closedAccountIds: new Set(), transactions: txns, cardAccountIds: new Set(accounts.filter((a) => a.type === "creditCard").map((a) => a.id)) });
  const index = E.buildHoldingsIndex(accounts, d.holdingSnapshots);
  const em = cover.emergencyFromGoals(d.goals, index);
  const cv = cover.monthsOfCover({ cash, emergency: em.total, monthly: ess.monthly });
  const gaps = E.computeGoalFundingGaps(d.goals, d.holdingSnapshots, accounts, txns);
  const byMonthRaw = spend.expenseByMonth(txns), byMonth = {}; Object.keys(byMonthRaw).sort().forEach((k) => { byMonth[k] = byMonthRaw[k]; }); // sorted, so row order cannot change the result's shape
  return {
    months: keys.length, cash,
    netWorth: { bankTotal: nw.bankTotal, marketTrackedValue: nw.marketTrackedValue, debtTotal: nw.debtTotal !== undefined ? nw.debtTotal : nw.totalDebt, netWorth: nw.netWorth, raw: nw },
    typical: { incomeAverage: tm.income.average, incomeMedian: tm.income.median, spendingAverage: tm.spending.average, spendingMedian: tm.spending.median },
    savingsRate: bundle.hasData ? { current: bundle.savingsRate.current, previous: bundle.savingsRate.previous, trailingAverage: bundle.savingsRate.trailingAverage, month: bundle.currentMonth } : null,
    commitments: ess.items.map((i) => ({ name: i.name, amount: Math.round(i.amount), frequency: i.frequency, monthly: Math.round(i.monthly) })).sort((a, b) => a.name.localeCompare(b.name)),
    essentialMonthly: ess.monthly, commitmentCount: ess.count,
    emergency: em.total, emergencyByAccount: em.byAccount, cover: cv ? cv.months : null,
    emergencyCash: Math.min(cash || 0, (d.goals || []).filter((g) => g.type === "emergency").reduce((s, g) => s + (g.emergencyCash || 0), 0)),
    idleSeries: E.deployableAtMonthEnds(txns, accounts, rules, aliases, {}, (d.cashBuffer || 0) + Math.min(cash || 0, (d.goals || []).filter((g) => g.type === "emergency").reduce((s, g) => s + (g.emergencyCash || 0), 0)), asOf, 6, { goals: d.goals, holdingSnapshots: d.holdingSnapshots }),
    idleFinding: null, emergencyCashFinding: null,
    threats: null,
    noEmergencyGoal: (await imp("learners/emergencyGoal.js")).findNoEmergencyGoal({ goals: d.goals, cover: { cover: cv, monthly: ess.monthly }, monthsOfHistory: keys.length }),
    goalGaps: gaps,
    expenseByMonth: byMonth,
    avgMonthlyExpense: E.computeAverageMonthlyExpense(txns),
  };
}
async function measureWithFindings(life) {
  const m = await measure(life), im = await imp("learners/idleMoney.js");
  m.idleFinding = im.findIdleMoney({ series: m.idleSeries });
  m.emergencyCashFinding = im.findEmergencyCash({ cashSetAside: m.emergencyCash });
  const commitments = E.computeRecurringCommitments(life.data.transactions, life.data.accounts, life.data.rules || [], life.data.merchantAliases || []);
  m.threats = E.computeThreats({ transactions: life.data.transactions, todayStr: life.asOf, idleSeries: m.idleSeries, holdingSnapshots: life.data.holdingSnapshots, commitments });
  return m;
}
module.exports = { measure: measureWithFindings, load, E };
