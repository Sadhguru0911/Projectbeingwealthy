// Backlog #216: the yearly check - answers change the forecast, the calendar shape places spend, questions are chosen sensibly.
const E = require("./inproc-engine.cjs"); let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log("FAIL", m); } };
const Y = require("../src/projection/yearlyCheck.js");
const cov = (a, b) => [{ periodStart: a + "-01", periodEnd: b + "-28" }];
const mk = (id, date, amt, sub) => ({ id, date, amount: amt, accountId: "b", direction: "debit", category: "Expense", subCategory: sub, frequencyClass: "Irregular", merchant: "Shop", description: "Shop" });
const acc = [{ id: "b", type: "bank", uploadHistory: cov("2025-01", "2026-08") }];
const tx = [mk("a", "2025-03-10", 90000, "Travel"), mk("b", "2026-02-10", 60000, "Travel"), mk("c", "2026-06-10", 6000, "Travel")];
const run = (ans) => E.computeForecastStreams(tx, acc, [], [], "2099-01", ans)["Expense|Travel"];
let s = run({});
ok(Math.abs(s.forecastAmount - 5500) < 1 && !s.calendarShape, "no answer: unchanged (66,000 / 12 = 5,500), no calendar shape");
ok(s.yearly && s.yearly.total === 66000 && s.yearly.answer === null, "yearly info is there until answered");
s = run({ "Expense|Travel": { kind: "normal", inflationPct: 10 } });
ok(Math.abs(s.forecastAmount - 5500 * 1.1) < 1, "normal year plus 10% = 6,050 a month (got " + s.forecastAmount + ")");
ok(s.calendarShape && Math.abs(s.calendarShape[1] - 60000 / 66000 * 12) < 0.01 && Math.abs(s.calendarShape[5] - 6000 / 66000 * 12) < 0.01 && s.calendarShape[0] === 0, "February carries 60,000 of 66,000, June 6,000, January nothing");
ok(Math.abs(s.calendarShape.reduce((a, b) => a + b, 0) - 12) < 1e-9, "shape factors add to 12 (a year's total is unchanged by placement)");
s = run({ "Expense|Travel": { kind: "own", yearly: 120000 } });
ok(Math.abs(s.forecastAmount - 10000) < 1, "own yearly number 120,000 = 10,000 a month");
s = run({ "Expense|Travel": { kind: "exclude", excludeMonths: ["2026-02"], inflationPct: 0 } });
ok(Math.abs(s.forecastAmount - 500) < 1, "Feb left out: 6,000 / 12 = 500 a month (got " + s.forecastAmount + ")");
ok(s.calendarShape[1] === 0, "left-out month has no spend placed in it");
s = run({ "Expense|Travel": { kind: "never" } });
ok(Math.abs(s.forecastAmount - 5500) < 1 && !s.calendarShape, "'never' does not change the forecast");
// questions
const streams = E.computeForecastStreams(tx.concat([mk("d", "2026-04-02", 3000, "Shopping"), mk("e", "2025-09-02", 3000, "Shopping")]), acc, [], [], "2099-01", {});
let q = Y.yearlyQuestions(streams, {}, 6, "2026-09-01");
ok(q.length === 2 && q[0].name === "Travel", "both are asked, biggest year first, no size cut-off");
q = Y.yearlyQuestions(streams, { "Expense|Travel": Y.buildYearlyAnswer("normal", { inflationPct: 6 }, "2026-09-01", 66000) }, 6, "2026-09-02");
ok(q.length === 1 && q[0].name === "Shopping", "an answered stream is not asked again");
q = Y.yearlyQuestions(streams, { "Expense|Travel": Y.buildYearlyAnswer("normal", { inflationPct: 6 }, "2026-09-01", 66000) }, 6, "2027-09-02");
ok(q.some((x) => x.name === "Travel"), "asked again a year later");
q = Y.yearlyQuestions(streams, { "Expense|Travel": Y.buildYearlyAnswer("never", {}, "2026-09-01", 1), "Expense|Shopping": Y.buildYearlyAnswer("later", {}, "2026-09-01", 1) }, 6, "2026-09-10");
ok(q.length === 0, "never and 'later' (30 days) both stay quiet");
q = Y.yearlyQuestions(streams, { "Expense|Shopping": Y.buildYearlyAnswer("later", {}, "2026-09-01", 1) }, 6, "2026-10-05");
ok(q.some((x) => x.name === "Shopping"), "'later' comes back after 30 days");
// events: the calendar shape places the spend by month
// the cash walk: with the shape confirmed, February's low point is deeper than a flat month
const flat = E.computeCashProjection(100000, "2026-09-01", 12, { forecastStreams: { t: { ...run({ "Expense|Travel": { kind: "own", yearly: 66000 } }), calendarShape: null } }, accounts: acc, cashBuffer: 0 });
const shaped = E.computeCashProjection(100000, "2026-09-01", 12, { forecastStreams: { t: run({ "Expense|Travel": { kind: "normal", inflationPct: 0 } }) }, accounts: acc, cashBuffer: 0 });
const bal = (p, d) => p.dailyStates.find((x) => x.date === d).balance;
ok(bal(shaped, "2026-12-31") > bal(shaped, "2027-02-28") + 40000, "Dec to Feb: shaped spend takes about 60,000 out in February (got " + (bal(shaped, "2026-12-31") - bal(shaped, "2027-02-28")) + ")");
ok(Math.abs(bal(flat, "2027-08-30") - bal(shaped, "2027-08-30")) < 700, "same total (within the part-days at either end) over the full year, only the placement differs (diff " + (bal(flat, "2027-08-30") - bal(shaped, "2027-08-30")) + ")");
console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
