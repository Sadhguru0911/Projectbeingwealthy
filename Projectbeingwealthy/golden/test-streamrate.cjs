// Backlog #204: a stream's monthly rate is worked out per account, over its recent covered months.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const cov = (a, b) => [{ periodStart: a + "-01", periodEnd: b + "-28" }];
const mk = (id, date, amt, acc) => ({ id, date, amount: amt, accountId: acc, direction: "debit", category: "Expense", subCategory: "Grocery", frequencyClass: "Irregular", merchant: "Shop", description: "Shop" });
const run = (accounts, tx) => E.computeForecastStreams(tx, accounts, [], [], "2026-10")["Expense|Grocery"];
// 1. card statements start in May: Jan-Apr are not zeros for the card (and the bank's small spend is its own)
let tx = [mk("a", "2026-01-10", 100, "b"), mk("b", "2026-05-10", 1000, "c"), mk("c", "2026-06-10", 1000, "c"), mk("d", "2026-07-10", 1000, "c"), mk("e", "2026-08-10", 1000, "c")];
let s = run([{ id: "b", type: "bank", uploadHistory: cov("2026-01", "2026-08") }, { id: "c", type: "creditCard", uploadHistory: cov("2026-05", "2026-08") }], tx);
ok(Math.abs(s.forecastAmount - (1000 + 100 / 8)) < 1, "card is 1000 a month (Jan-Apr are not zeros for it); the bank's Jan purchase is over its 8 months, 100/8 = 12.5 more (got " + s.forecastAmount + ")");
// 2. a covered month with no spend is a real zero
tx = [mk("a", "2026-05-10", 1200, "b"), mk("b", "2026-08-10", 1200, "b")];
s = run([{ id: "b", type: "bank", uploadHistory: cov("2026-05", "2026-08") }], tx);
ok(Math.abs(s.forecastAmount - 600) < 1, "4 covered months, 2400 spent = 600 (got " + s.forecastAmount + ")");
// 3. an uncovered month is left out
s = run([{ id: "b", type: "bank", uploadHistory: [{ periodStart: "2026-05-01", periodEnd: "2026-05-28" }, { periodStart: "2026-08-01", periodEnd: "2026-08-28" }] }], tx);
ok(Math.abs(s.forecastAmount - 1200) < 1, "Jun/Jul have no statement so 2 months, 2400 = 1200 (got " + s.forecastAmount + ")");
// 4. every statement month counts (no 6-month cut-off)
tx = []; for (let m = 1; m <= 9; m++) tx.push(mk("m" + m, `2026-0${m}-10`, m <= 3 ? 10000 : 1000, "b"));
s = run([{ id: "b", type: "bank", uploadHistory: cov("2026-01", "2026-09") }], tx);
ok(Math.abs(s.forecastAmount - 4000) < 1, "all 9 months: (30000 + 6000) / 9 = 4000 (got " + s.forecastAmount + ")");
// 5. no recorded statements: behaves as before (first to last month with spend)
tx = [mk("a", "2026-05-10", 1200, "b"), mk("b", "2026-08-10", 1200, "b")];
s = run([{ id: "b", type: "bank" }], tx);
ok(Math.abs(s.forecastAmount - 600) < 1, "no coverage info: 4 months (got " + s.forecastAmount + ")");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
