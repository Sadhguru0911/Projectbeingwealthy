// Backlog #195: closed accounts. Free-tier counts, reopening, cash, net worth and the forecast.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const bank = (id, extra) => ({ id, type: "bank", nickname: id, institution: id, balanceHistory: [{ asOfDate: "2026-09-30", balance: 100000 }], uploadHistory: [], lastKnownBalance: 100000, ...(extra || {}) });
const open1 = [bank("a")], closed1 = [bank("a", { status: "closed", closedOn: "2026-08-01" })];
// free tier: one open bank account
ok(!E.canCreateAccount(open1, "free", "bank"), "free: second bank account blocked while the first is open");
ok(E.canCreateAccount(closed1, "free", "bank"), "free: a closed account takes no slot");
const two = [bank("a", { status: "closed", closedOn: "2026-08-01" }), bank("b")];
ok(!E.canReopenAccount(two, "free", "a"), "free: cannot reopen while another bank account is open");
ok(E.canReopenAccount(closed1, "free", "a"), "free: can reopen when the slot is free");
ok(E.canReopenAccount(two, "licensed", "a"), "licensed: reopening is always allowed");
ok(!E.canImportIntoAccount(closed1, "licensed", "a") && !E.canImportIntoAccount(closed1, "free", "a"), "no statement can be added to a closed account");
ok(E.canImportIntoAccount(open1, "free", "a"), "an open account still takes statements");
ok(E.getActiveAccountIds(two, "free", "bank").has("b") && !E.getActiveAccountIds(two, "free", "bank").has("a"), "closed account is not in the active set");
// cash today
const accts = [bank("a"), bank("b", { balanceHistory: [{ asOfDate: "2026-09-30", balance: 462000 }], lastKnownBalance: 462000 })];
ok(E.computeAggregateCashBalance(accts, [], "2026-10-12") === 562000, "cash today counts both open accounts");
const acctsClosed = [accts[0], { ...accts[1], status: "closed", closedOn: "2026-08-05" }];
ok(E.computeAggregateCashBalance(acctsClosed, [], "2026-10-12") === 100000, "a closed account holds no cash today");
// net worth
const nw = E.computeNetWorthSummary(acctsClosed, [], [], []);
ok(Math.round(nw.bankTotal) === 100000, "net worth bank total leaves out the closed account (got " + nw.bankTotal + ")");
// forecast: a commitment paid from a closed account is not projected
const c = [{ key: "k", category: "Expense", subCategory: "Rent", frequency: "Monthly", name: "rent", accountId: "b", linkedAccountId: null, lastAmount: 5000, lastSeenDate: "2026-07-01", occurrenceCount: 6, transactionIds: [], pattern: { recurs: true, hasPattern: true, patternType: "dayOfMonth", expectedDay: 1, confidence: 1, confidenceTier: "confirmed", occurrenceCount: 6 } }];
const ab = { k: { amountBehavior: "Fixed", medianAmount: 5000, forecastAmount: 5000, confidence: "High", observationCount: 6 } };
const run = (accounts) => E.computeCashProjection(100000, "2026-10-12", 2, { commitments: c, amountBehaviors: ab, forecastStreams: {}, accounts, cashBuffer: 0 });
ok(run(accts).events.some((e) => e.key === "k"), "open account: the commitment is projected");
ok(!run(acctsClosed).events.some((e) => e.key === "k"), "closed account: the commitment is not projected");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
