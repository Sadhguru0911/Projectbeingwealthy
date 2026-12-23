// Forecast audit tool (backlog #185): runs the app's real 92-day forecast on a backup file and lists what drives it.
// Usage: node golden/audit-forecast.cjs <backup.json> [YYYY-MM-DD]
const fs = require("fs"); const E = require("./inproc-engine.cjs");
const raw = fs.readFileSync(process.argv[2], "utf8"); const d0 = JSON.parse(raw.slice(raw.indexOf("{"))); const d = d0.data || d0;
const today = process.argv[3] || new Date().toISOString().slice(0, 10);
const banks = d.accounts.filter((a) => a.type === "bank");
const cash = E.computeAggregateCashBalance(banks, d.transactions, today);
const commitments = E.computeRecurringCommitments(d.transactions, d.accounts, d.rules, d.merchantAliases);
const streams = E.computeForecastStreams(d.transactions, d.accounts, commitments, d.merchantAliases, today.slice(0, 7));
const behaviors = E.computeAmountBehaviors(d.transactions, d.merchantAliases, d.accounts);
const proj = E.computeCashProjection(cash, today, 3, { commitments, amountBehaviors: behaviors, forecastStreams: streams, accounts: d.accounts, cashBuffer: d.cashBuffer });
module.exports = { d, today, cash, commitments, streams, behaviors, proj, E };
if (require.main === module) {
  console.log("cash today", cash, "cushion", d.cashBuffer);
  console.log("keys", Object.keys(proj));
  console.log("min", proj.projectedMinimumCash, proj.projectedMinimumCashDate, "drawdown", proj.cashDrawdown);
  console.log("commitments", commitments.length, "streams", Object.keys(streams));
}
