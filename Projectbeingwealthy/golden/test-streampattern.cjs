// Backlog #202 steps 1-3: pattern (days a month from where the habit starts), every month vs sometimes, 12-month rule.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const cov = (a, b) => [{ periodStart: a + "-01", periodEnd: b + "-28" }];
const mk = (id, date, amt, sub) => ({ id, date, amount: amt, accountId: "b", direction: "debit", category: "Expense", subCategory: sub, frequencyClass: "Irregular", merchant: "Shop", description: "Shop" });
const run = (tx, from, to, key) => E.computeForecastStreams(tx, [{ id: "b", type: "bank", uploadHistory: cov(from, to) }], [], [], "2099-01")[key];
const pad = (n) => String(n).padStart(2, "0");
// 1. habit starts in May: Jan-Apr had 1 day a month, May-Aug about 20
let tx = [], id = 0;
for (let m = 1; m <= 4; m++) tx.push(mk("x" + id++, `2026-${pad(m)}-05`, 100, "Grocery"));
for (let m = 5; m <= 8; m++) for (let d = 1; d <= 20; d++) tx.push(mk("x" + id++, `2026-${pad(m)}-${pad(d)}`, 100, "Grocery"));
let s = run(tx, "2026-01", "2026-08", "Expense|Grocery");
ok(s.pattern.everyMonth, "spend in every month is every-month");
ok(s.pattern.habitStart === "2026-05" && s.pattern.daysPerMonth === 20, "pattern starts in May, 20 days a month (got " + JSON.stringify(s.pattern) + ")");
// 2. sometimes: 2 of 8 months
tx = [mk("a", "2026-02-10", 5000, "Travel"), mk("b", "2026-06-10", 5000, "Travel")];
s = run(tx, "2026-01", "2026-08", "Expense|Travel");
ok(!s.pattern.everyMonth && s.pattern.basis === "allMonths", "2 of 8 months is sometimes, average over months we have");
// 3. 12+ months: last 12 months total / 12, and a big month is flagged
tx = [mk("a", "2025-03-10", 90000, "Travel"), mk("b", "2026-02-10", 60000, "Travel"), mk("c", "2026-06-10", 6000, "Travel")];
s = run(tx, "2025-01", "2026-08", "Expense|Travel");
ok(s.pattern.basis === "last12" && Math.abs(s.forecastAmount - (66000 / 12)) < 1, "last 12 months (Sep 25-Aug 26) = 66,000 / 12 (got " + s.forecastAmount + ")");
ok(s.pattern.biggestMonth && s.pattern.biggestMonth.month === "2026-02", "Feb is the biggest month and most of the year");
// 4. under 12 months: no big-month flag
tx = [mk("a", "2026-02-10", 60000, "Travel"), mk("b", "2026-06-10", 6000, "Travel")];
s = run(tx, "2026-01", "2026-08", "Expense|Travel");
ok(s.pattern.biggestMonth == null && s.pattern.basis === "allMonths", "no one-off check under 12 months");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
