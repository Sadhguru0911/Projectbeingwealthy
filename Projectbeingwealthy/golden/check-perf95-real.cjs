// Optional: run #95 against a real backup. usage: node golden/check-perf95-real.cjs <backup.json>
const E = require("./inproc-engine.cjs"); const raw = require("fs").readFileSync(process.argv[2], "utf8");
const d = JSON.parse(raw.slice(raw.indexOf("{"))).data || JSON.parse(raw);
const months = process.argv[3] ? process.argv[3].split(",") : ["2026-04","2026-05","2026-06","2026-07","2026-08","2026-09"];
const r = E.computeCashFlowPerformance(d.transactions, d.accounts, d.rules, d.merchantAliases, d.goals, d.holdingSnapshots, months, d.yearlyAnswers || {});
const K = (n) => Math.round(n / 1000);
months.forEach((mk) => { const x = r[mk]; console.log(mk, "Actual", K(x.actual.total), "Forecast", K(x.projected.total), "Diff", K(x.actual.total - x.projected.total), "| from investments", K(x.moved.fromInvestments), "| other moved", K(x.moved.other)); });
