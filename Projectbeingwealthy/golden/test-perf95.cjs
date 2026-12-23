// #95 - Cash Flow Performance counts only money that went through the bank accounts, and keeps money-moved out of the Difference.
const E = require("./inproc-engine.cjs");
let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
const accounts = [
  { id: "bA", type: "bank", nickname: "Bank A", institution: "A" }, { id: "bB", type: "bank", nickname: "Bank B", institution: "B" },
  { id: "cc", type: "creditCard", nickname: "Card", institution: "C" }, { id: "mf", type: "mutualFund", nickname: "MF", institution: "M" },
];
let n = 0;
const tx = (date, accountId, direction, amount, category, subCategory, extra = {}) => ({ id: "t" + (++n), accountId, date, description: "x" + n, merchant: "m" + n, amount, direction, category, subCategory: subCategory || null, frequency: null, purpose: "Personal", frequencyClass: "Irregular", ...extra });
const transactions = [
  tx("2026-08-05", "bA", "credit", 90000, "Income", "Salary"), tx("2026-08-06", "bA", "debit", 20000, "Expense", "Household"),
  // September: the month under test
  tx("2026-09-01", "bA", "credit", 100000, "Income", "Salary"),
  tx("2026-09-02", "bA", "debit", 20000, "Expense", "Household"),
  tx("2026-09-03", "bA", "debit", 50000, "Transfer", "Self", { linkedAccountId: "bB" }), tx("2026-09-03", "bB", "credit", 50000, "Transfer", "Self", { linkedAccountId: "bA" }),
  tx("2026-09-04", "bA", "debit", 30000, "Transfer", "Debt Payment", { linkedAccountId: "bB" }),   // linked to another bank: still a Debt Payment, still counted
  tx("2026-09-05", "bA", "debit", 7000, "Transfer", "Debt Payment", { linkedAccountId: "cc" }),    // card bill, counted once
  tx("2026-09-05", "cc", "credit", 7000, "Transfer", "Debt Payment", { linkedAccountId: "cc" }),  // card account side, skipped
  tx("2026-09-06", "cc", "debit", 9000, "Expense", "Household"),                                  // card purchase, skipped
  tx("2026-09-07", "bA", "credit", 40000, "Investment", "Redemption"),
  tx("2026-09-08", "bA", "debit", 15000, "Investment", "Add"),
  tx("2026-09-09", "bA", "debit", 5000, "Transfer", "External"),
  tx("2026-09-10", "bA", "debit", 12000, "Expense", "Medical", { frequencyClass: "One-Time", merchant: "Clinic" }),
];
const P = E.computeCashFlowPerformance(transactions, accounts, [], [], [], [], ["2026-08", "2026-09"], {});
const sep = P["2026-09"];
ok("Actual counts income, spending and every Debt Payment: 100000 - 20000 - 30000 - 7000", Math.round(sep.actual.total) === 43000, sep.actual.total);
ok("Self, investing and External are not in Actual", !sep.actual.byCategory.Investment && !(sep.actual.byCategory.Transfer && sep.actual.byCategory.Transfer.bySub2["Self"]), Object.keys(sep.actual.byCategory));
ok("the card purchase and the card-account entry are skipped, both Debt Payments counted", Math.round(sep.actual.byCategory.Expense.total) === -20000 && Math.round(sep.actual.byCategory.Transfer.total) === -37000, sep.actual.byCategory);
ok("a One-Time item is out of Actual and listed on its own with its name", Math.round(sep.oneOff.total) === -12000 && sep.oneOff.items.length === 1 && sep.oneOff.items[0].label === "Clinic", sep.oneOff);
ok("Actual (income, spending, Debt Payments) is unchanged by the One-Time item", Math.round(sep.actual.total) === 43000, sep.actual.total);
ok("redemptions are shown as taken out of investments, not income", sep.moved.fromInvestments === 40000, sep.moved);
ok("other money moved nets: Self +50000 -50000, invested -15000, external -5000", Math.round(sep.moved.other) === -20000, sep.moved);
ok("a month with nothing before it has no forecast to compare", P["2026-08"].hasHistory === false && sep.hasHistory === true);
ok("no redemption is forecast", !sep.projected.byCategory.Investment, Object.keys(sep.projected.byCategory));
console.log(fail ? `\n${fail} FAILED` : "\nall passed"); process.exit(fail ? 1 : 0);
