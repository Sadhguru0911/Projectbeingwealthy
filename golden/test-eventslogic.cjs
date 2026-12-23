// Events page logic: naming order, clubbing, subtotals, month list, forecast-vs-actual totals.
const path = require("path"); const { execFileSync } = require("child_process");
const out = path.join("/tmp", "eventslogic.cjs");
execFileSync("/opt/npm-tools/node_modules/@esbuild/linux-x64/bin/esbuild", [path.join(__dirname, "../src/events/eventsLogic.js"), "--bundle", "--format=cjs", "--outfile=" + out, "--log-level=error"]);
const L = require(out);
let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
const ev = (o) => ({ id: "e" + Math.random(), status: "SCHEDULED", direction: "outflow", amount: 100, date: "2026-11-05", name: "raw", ...o });
const h = (o) => [{ merchant: "", aiMerchant: "", description: "", ...o }];
// naming
let n = L.eventNaming(ev({ merchantGroup: "Internet", historicalTransactions: h({ merchant: "Airtel Fiber" }) }));
ok("merchant group first, the cleaned merchant under it", n.title === "Internet" && n.sub === "Airtel Fiber", n);
n = L.eventNaming(ev({ historicalTransactions: h({ merchant: "Airtel Fiber", aiMerchant: "Bharti Airtel" }) }));
ok("no group: the cleaned merchant is the name, nothing under it", n.title === "Airtel Fiber" && n.sub === null, n);
n = L.eventNaming(ev({ historicalTransactions: h({ merchant: "", aiMerchant: "Bharti Airtel", description: "UPI/123" }) }));
ok("no cleaned merchant: the AI merchant", n.title === "Bharti Airtel", n);
n = L.eventNaming(ev({ historicalTransactions: h({ description: "UPI/123 AIRTEL\nLINE TWO" }) }));
ok("last resort: the first line of the bank description", n.title === "UPI/123 AIRTEL", n);
n = L.eventNaming(ev({ merchantGroup: "Internet", historicalTransactions: h({ merchant: "internet" }) }));
ok("the tidy name is not repeated when it equals the group", n.title === "Internet" && n.sub === null, n);
n = L.eventNaming(ev({ status: "PROJECTED", name: "Grocery", merchantGroup: "X", historicalTransactions: h({ merchant: "Y" }) }));
ok("projected and planned events keep their own name", n.title === "Grocery" && n.sub === null, n);
// clubbing
const day = [ev({ id: "a", merchantGroup: "Insurance", amount: 1000 }), ev({ id: "b", name: "solo" }), ev({ id: "c", merchantGroup: "Insurance", amount: 500 }), ev({ id: "d", merchantGroup: "Insurance", direction: "inflow", amount: 50 })];
let c = L.clubDayEvents(day);
ok("same group, same date, same direction becomes one row with the total", c.length === 3 && c[0].club && c[0].club.amount === 1500 && c[0].club.items.length === 2, c.map((x) => x.club ? x.club.amount : "ev"));
ok("a different direction or no group stays on its own", c[1].event.id === "b" && c[2].event.id === "d");
ok("events without a group are never clubbed", L.clubDayEvents([ev({ name: "x" }), ev({ name: "x" })]).every((x) => x.event));
// sums
const s = L.sumEvents([ev({ direction: "inflow", amount: 300 }), ev({ amount: 120 }), ev({ amount: 30 })]);
ok("in, out and net", s.inflow === 300 && s.outflow === 150 && s.net === 150, s);
ok("trailing months", JSON.stringify(L.trailingMonthKeys("2026-02", 4)) === JSON.stringify(["2025-11", "2025-12", "2026-01", "2026-02"]));
// compare
const roll = (cats) => { const r = { total: 0, byCategory: {} }; Object.entries(cats).forEach(([cat, subs]) => { r.byCategory[cat] = { total: 0, bySub2: {} }; Object.entries(subs).forEach(([l, t]) => { r.byCategory[cat].bySub2[l] = { total: t, events: [] }; r.byCategory[cat].total += t; r.total += t; }); }); return r; };
const perf = { projected: roll({ Income: { Salary: 100000 }, Expense: { Grocery: -20000, Rent: -30000 } }), actual: roll({ Income: { Salary: 100000 }, Expense: { Grocery: -26000, Travel: -9000 } }) };
const cmp = L.buildCompare(perf);
ok("forecast total 50,000; actual total 65,000; difference +15,000", cmp.totals.forecast === 50000 && cmp.totals.actual === 65000 && cmp.totals.diff === 15000, cmp.totals);
ok("Income comes before Expense", cmp.categories[0].category === "Income" && cmp.categories[1].category === "Expense");
const exp = cmp.categories[1];
ok("a group in only one side still shows, with the other side at zero", exp.rows.find((r) => r.label === "Rent").actual === 0 && exp.rows.find((r) => r.label === "Travel").forecast === 0);
ok("category and group figures add up to the totals", cmp.categories.reduce((a, x) => a + x.diff, 0) === cmp.totals.diff && exp.rows.reduce((a, x) => a + x.diff, 0) === exp.diff);
console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
