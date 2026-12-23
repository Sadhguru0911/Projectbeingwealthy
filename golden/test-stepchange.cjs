// Backlog #205: a payment that stepped up and held for 3+ payments is Fixed at the new amount.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const accounts = [{ id: "b", type: "bank" }];
const mk = (id, date, amt, m) => ({ id, date, amount: amt, accountId: "b", direction: "debit", category: "Expense", subCategory: "Household", frequencyClass: "Recurring", frequency: "Monthly", merchant: m, description: m });
const run = (rows) => { const b = E.computeAmountBehaviors(rows, [], accounts); return b[Object.keys(b)[0]]; };
const amounts = (m, a) => a.map((x, i) => mk(m + i, `2026-${String(i + 1).padStart(2, "0")}-05`, x, m));
let b = run(amounts("A", [4000, 4000, 4000, 5500, 7500, 7500, 7500, 7500]));
ok(b.amountBehavior === "Fixed" && b.medianAmount === 7500 && b.forecastAmount === 7500, "4,000 to 7,500 held 4 payments is Fixed at 7,500");
ok(b.stepChange && b.stepChange.from === 5500 && b.stepChange.to === 7500, "step change recorded");
b = run(amounts("B", [700, 700, 700, 700, 700, 700, 1200, 1200, 1200]));
ok(b.amountBehavior === "Fixed" && b.forecastAmount === 1200, "700 to 1,200 held 3 payments is Fixed at 1,200");
b = run(amounts("C", [4000, 4000, 4000, 7500, 7500]));
ok(b.amountBehavior === "Variable", "only 2 payments at the new amount: not yet a step");
b = run(amounts("D", [6000, 6000, 8200, 6000, 6000, 6000, 6000, 6000]));
ok(b.amountBehavior === "Fixed" && !b.stepChange, "one odd month in a fixed payment is not a raise");
b = run(amounts("E", [3100, 5200, 2800, 6100, 4400, 3900, 5800]));
ok(b.amountBehavior === "Variable" && !b.stepChange, "a genuinely variable bill stays Variable");
// order: rows given newest first must give the same answer
const rev = amounts("F", [4000, 4000, 4000, 7500, 7500, 7500]).reverse();
b = run(rev); ok(b.amountBehavior === "Fixed" && b.forecastAmount === 7500, "order of input does not matter");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
