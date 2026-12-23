// Backlog #202: a group with several purchases a month (groceries/deliveries) is a spending stream, not one monthly bill.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const accounts = [{ id: "b1", type: "bank", nickname: "Bank" }];
const mk = (id, date, amt, merchant, extra = {}) => ({ id, date, amount: amt, accountId: "b1", direction: "debit", category: "Expense", subCategory: "Household", frequencyClass: "Recurring", frequency: "Monthly", merchant, description: merchant, ...extra });
const tx = []; let n = 0;
for (const m of ["2026-05", "2026-06", "2026-07"]) for (const d of ["03", "08", "14", "21", "27"]) tx.push(mk("g" + n++, `${m}-${d}`, 500, "Blinkit"));          // 5 a month, no fixed day
for (const m of ["2026-05", "2026-06", "2026-07"]) tx.push(mk("n" + n++, `${m}-10`, 649, "Netflix"));                                          // one a month, fixed day
const c = E.computeRecurringCommitments(tx, accounts, [], []);
const g = c.find((x) => x.rawMerchant === "Blinkit"), nf = c.find((x) => x.rawMerchant === "Netflix");
ok(g.activeMonths === 3 && nf.activeMonths === 3, "activeMonths");
const s = E.computeForecastStreams(tx, accounts, c, [], "2026-08");
const p = E.computeCashProjection(100000, "2026-08-15", 2, { commitments: c, amountBehaviors: E.computeAmountBehaviors(tx, [], accounts), forecastStreams: s, accounts, cashBuffer: 0 });
ok(!p.events.some((e) => e.key === g.key), "grocery group has no event of its own (it is in the stream)");
ok(p.events.some((e) => e.key === nf.key), "a once-a-month bill stays a dated commitment");
const total = Object.values(s).filter((x) => x.category === "Expense").reduce((a, x) => a + x.forecastAmount, 0);
ok(Math.abs(total - 2500) < 1, "stream carries the month's total 2500 (got " + total + ")");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
