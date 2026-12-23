// Backlog #219: planned spends (Short-term goals) in the projection, funding methods, no double count, shortfall check.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const P = require("../src/projection/plannedSpends.js");
const today = "2026-10-12";
const goal = (o) => ({ id: "g1", name: "Goa trip", type: "shortterm", costToday: 80000, yearsToGoal: 0.2, createdAt: Date.parse("2026-10-01"), targetDate: "2026-12-20", assignedInstrumentKeys: [], ...o });
// 1. spends from goals
let ps = E.computePlannedSpends([goal({ fundingMethod: "reserve", reserveMonthly: 20000, spendGroup: "Travel" })], [], [], []);
ok(ps.length === 1 && ps[0].date === "2026-12-20" && ps[0].outflow === 80000 && ps[0].inflow === 0 && ps[0].method === "reserve", "reserve goal: due on its own date, 80,000 out, nothing sold");
ps = E.computePlannedSpends([goal({})], [], [], []);
ok(ps[0].method === "investments" && ps[0].inflow === 0, "no method set = investments (unchanged), nothing assigned so nothing comes back");
ok(E.computePlannedSpends([goal({ type: "retirement" })], [], [], []).length === 0, "only Short-term goals are planned spends");
// 2. the cash walk: the spend leaves on its date
const plan = [{ goalId: "g1", name: "Goa trip", date: "2026-12-20", outflow: 80000, inflow: 0, method: "account", spendGroup: null }];
const base = E.computeCashProjection(100000, today, 3, {});
const withPlan = E.computeCashProjection(100000, today, 3, { plannedSpends: plan });
const bal = (p, d) => p.dailyStates.find((x) => x.date === d).balance;
ok(bal(base, "2026-12-19") === bal(withPlan, "2026-12-19") && bal(base, "2026-12-20") - bal(withPlan, "2026-12-20") === 80000, "balance is unchanged until the day, then drops 80,000");
// 3. no double count with the group's allowance
const stream = { "Expense|Travel": { forecastAmount: 6000, category: "Expense", subCategory2: "Travel", paymentSplit: { bankRatio: 1, cardRatio: 0, byCardAccountId: {}, bankAmount: 1, cardAmount: 0 } } };
const noPlan = E.computeCashProjection(100000, today, 3, { forecastStreams: stream });
const grouped = E.computeCashProjection(100000, today, 3, { forecastStreams: stream, plannedSpends: [{ ...plan[0], spendGroup: "Travel" }] });
const ungrouped = E.computeCashProjection(100000, today, 3, { forecastStreams: stream, plannedSpends: plan });
const end = "2027-01-10";
ok(Math.round(bal(noPlan, end) - bal(grouped, end)) === 80000 - 6000, "with the group set, December's 6,000 allowance is replaced: only 74,000 more leaves (got " + (bal(noPlan, end) - bal(grouped, end)) + ")");
ok(Math.round(bal(noPlan, end) - bal(ungrouped, end)) === 80000, "without a group the trip is on top: 80,000 more leaves");
// 4. shortfall check
const sf = P.plannedShortfalls(withPlan, plan, 50000, today);
ok(sf.length === 1 && sf[0].level === "below" || sf[0].level === "cannot", "cash after the trip is under the 50,000 cushion: reported");
const low = P.plannedShortfalls(E.computeCashProjection(60000, today, 3, { plannedSpends: plan }), plan, 0, today);
ok(low.length === 1 && low[0].level === "cannot" && low[0].shortBy === 20000 && low[0].balance === -20000, "60,000 cash, 80,000 trip: cannot cover");
const fine = P.plannedShortfalls(E.computeCashProjection(500000, today, 3, { plannedSpends: plan }), plan, 50000, today);
ok(fine.length === 0, "plenty of cash: nothing reported");
const covered = P.plannedShortfalls(E.computeCashProjection(1000, today, 3, { plannedSpends: [{ ...plan[0], inflow: 80000 }] }), [{ ...plan[0], inflow: 80000 }], 0, today);
ok(covered.length === 0, "fully covered by investments sold for it: not a cash shortfall");
ok(sf[0].suggestedMonthly === Math.ceil(sf[0].shortBy / 2), "suggested set-aside = shortfall spread over the 2 monthly deposits left before 20 Dec (Nov and Dec) (got " + sf[0].suggestedMonthly + ")");
// 5. reserve so far; months to farthest
ok(P.reservedSoFar({ method: "reserve", reserveMonthly: 20000, outflow: 80000, createdAt: Date.parse("2026-08-01") }, today) === 60000, "Aug, Sep and Oct (the start month counts as month one) at 20,000 = 60,000");
ok(P.reservedSoFar({ method: "reserve", reserveMonthly: 50000, outflow: 80000, createdAt: Date.parse("2026-06-01") }, today) === 80000, "never more than the cost");
ok(P.monthsToFarthest(plan, today) === 3, "farthest planned spend is 3 months away (Oct to Dec, counted to include it)");
// 6. events list: no redemption leg for a set-aside goal
const ev = E.computeCashFlowEvents({ transactions: [], accounts: [], goals: [goal({ fundingMethod: "reserve", reserveMonthly: 20000 })], holdingSnapshots: [], projection: withPlan, commitments: [], amountBehaviors: {}, forecastStreams: {}, startDateStr: today, endDateStr: "2027-01-31", todayStr: today });
const planned = ev.filter((e) => e.status === "PLANNED");
ok(planned.length === 1 && planned[0].direction === "outflow" && planned[0].amount === 80000, "Events show just the 80,000 expense for a set-aside goal");
// #221: start month counts; already set aside; released on the due date; the reserve path and the squeeze
ok(P.reservedSoFar({ method: "reserve", reserveMonthly: 10000, outflow: 60000, createdAt: Date.parse("2026-10-12") }, today) === 10000, "created today: 10,000 shows straight away");
ok(P.reservedSoFar({ method: "reserve", reserveMonthly: 10000, reserveAlready: 15000, outflow: 60000, createdAt: Date.parse("2026-08-01") }, today) === 45000, "15,000 already set aside + 3 months at 10,000 = 45,000");
ok(P.reservedSoFar({ method: "reserve", reserveMonthly: 10000, reserveAlready: 50000, outflow: 60000, createdAt: Date.parse("2026-08-01") }, today) === 60000, "never more than the cost");
const rp = { goalId: "g1", name: "Trip", date: "2026-12-20", outflow: 60000, inflow: 0, method: "reserve", reserveMonthly: 10000, reserveAlready: 0, createdAt: Date.parse("2026-10-12") };
ok(P.reservedOn(rp, "2026-12-19") === 30000 && P.reservedOn(rp, "2026-12-20") === 0, "Oct, Nov, Dec = 30,000 the day before; released on the due date");
const rproj = E.computeCashProjection(100000, today, 3, { plannedSpends: [rp] });
const day = (d) => rproj.dailyStates.find((x) => x.date === d);
ok(day("2026-10-12").reserved === 10000 && day("2026-11-15").reserved === 20000 && day("2026-12-19").reserved === 30000 && day("2026-12-20").reserved === 0, "the projection carries the reserve beside the balance (10,000, 20,000, 30,000, then released)");
ok(day("2026-12-19").balance === 100000 && day("2026-12-20").balance === 40000, "the balance itself is unchanged until the trip leaves on the due date");
const sq = P.reserveSqueeze(rproj, 80000);
ok(sq && sq.reserved > 0 && sq.free < 80000 && sq.balance >= 80000, "free cash under an 80,000 cushion while 100,000 is in the bank: reported as a squeeze");
ok(P.reserveSqueeze(rproj, 50000) === null, "free cash stays above a 50,000 cushion: no squeeze");
const negBase = P.plannedShortfalls(E.computeCashProjection(-50000, today, 3, { plannedSpends: plan }), plan, 0, today);
ok(low[0].alreadyShort === false && low[0].suggestedMonthly > 0, "cash fine before the trip, short after: the trip is the cause, a monthly amount is suggested");
ok(negBase.length === 1 && negBase[0].alreadyShort === true && negBase[0].suggestedMonthly === null && negBase[0].balanceWithout < 0, "cash already below zero without the trip: not blamed on it, no monthly amount suggested");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
