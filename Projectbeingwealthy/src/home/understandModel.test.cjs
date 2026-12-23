// Tests for what the Understand page shows (backlog 799). Run: node src/home/understandModel.test.cjs
// Made-up transactions, not one person's data. Each rule has a case: the two splits add up to Spending, loan interest, not filed yet, usual month and shares, place against the usual range,
// top groups, unsure lines, sureness, forecast month with a debt line, savings, income by source, month by month.
(async () => {
  const U = await import("./understandModel.js"), T = await import("./seeTiles.js"), SM = await import("./seeModel.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  let n = 0;
  const tx = (date, amount, extra) => ({ id: "t" + ++n, date, amount, direction: "debit", category: "Expense", ...extra });
  const rows = [];
  for (let i = 1; i <= 9; i++) {
    const m = "2026-" + String(i).padStart(2, "0");
    rows.push(tx(m + "-01", 70000, { necessity: "Necessary", frequencyClass: "Recurring", subCategory2: "Rent" }));
    rows.push(tx(m + "-05", i === 9 ? 5000 : 20000, { necessity: "Lifestyle", frequencyClass: "Irregular", subCategory2: "Eating Out" }));
    rows.push(tx(m + "-09", 1000, { frequencyClass: "One-Time", subCategory2: "Gifts" })); // no necessity
    rows.push({ id: "i" + i, date: m + "-02", amount: 100000, direction: "credit", category: "Income", frequencyClass: i < 5 ? "Recurring" : "Irregular" });
  }
  rows.push(tx("2026-09-20", 500, { direction: "credit", necessity: "Lifestyle", frequencyClass: "Irregular", subCategory2: "Eating Out" })); // a refund
  const months = T.monthlyFigures(rows, { loanInterest: { "2026-09": 3000 }, todayKey: "2026-10" });
  const parts = U.spendParts(rows, months, { loanInterest: { "2026-09": 3000 } });
  const sep = parts[parts.length - 1];
  check("nine months", parts.length, 9);
  check("September Necessary = rent + loan interest", sep.necessary, 73000);
  check("September Lifestyle = eating out less the refund", sep.lifestyle, 4500);
  check("not filed yet is its own part", sep.noNecessity, 1000);
  check("Necessary, Lifestyle and not filed add up to Spending", sep.necessary + sep.lifestyle + sep.noNecessity, sep.spending);
  check("Recurring includes loan interest", sep.recurring, 73000);
  check("Recurring, Irregular, One-time add up to Spending", sep.recurring + sep.irregular + sep.oneTime + sep.noFrequency, sep.spending);
  check("groups carry loan interest", sep.groups["Loan interest"].total, 3000);

  // period
  const per = U.periodLine(months, "2026-10-05");
  check("period ends at the last day of the last complete month", per.through, "2026-09-30");
  check("usual month rests on nine months", per.usualText, "Your usual month: latest 9 complete months");

  // structure
  const st = U.structure(parts);
  check("usual month is the middle of the nine Spendings", st.usual, 91000);
  check("Necessary share is the biggest part", st.necessity[0].id === "necessary" && st.necessity[0].pct > 70, true);
  check("a mostly Necessary split says so", st.chip, "Mostly Necessary");
  check("not filed yet shows as a part", st.necessity.some((x) => x.id === "noNecessity"), true);

  // where the money goes
  const w = U.whereTheMoneyGoes(parts, months);
  const byId = Object.fromEntries([...w.necessity, ...w.how].map((r) => [r.id, r]));
  check("Lifestyle in September is below its usual range", byId.lifestyle.place, "below");
  check("Necessary in September is above its usual range (loan interest added)", byId.necessary.place, "above"); // 73,000 against 70,000 x 8 and 73,000
  check("an above chip is amber", byId.necessary.chip, { label: "Above", tone: "attn" });
  check("a below chip is green", byId.lifestyle.chip, { label: "Below", tone: "good" });
  check("not filed yet is shown because it is not zero", w.necessity.some((r) => r.id === "noNecessity"), true);
  check("investing is apart and not spending", typeof w.investing.now, "number");
  const wEarly = U.whereTheMoneyGoes(parts.slice(0, 4), months.slice(0, 4));
  check("fewer than six months: too early to say", wEarly.necessity[0].chip.label, "Too early to say");

  // top groups: the calendar year to date
  const tg = U.topGroups(parts, 6);
  check("Rent is the largest group", tg.rows[0].name, "Rent");
  check("Rent is Necessary, Eating Out is Lifestyle", [tg.rows[0].kind, tg.rows.find((r) => r.name === "Eating Out").kind], ["Necessary", "Lifestyle"]);
  check("the span reads January to September 2026", tg.span, "January to September 2026");
  check("the sentence names the three largest", /^Rent, Eating Out and (Loan interest|Gifts) are the three largest merchant groups, January to September 2026\.$/.test(tg.sentence), true);
  check("limit is respected", U.topGroups(parts, 2).rows.length, 2);

  // unsure
  const un = U.unsureLines({ notKnown: [{ name: "Scapia" }], incomplete: 41, conflicts: 9, combines: 10 });
  check("three unsure lines, in the sketch's order", un.map((x) => x.id), ["debt", "incomplete", "conflicts"]);
  check("conflicts line carries both counts", un[2].title, "9 conflicts, 10 merchants that may be the same");
  check("nothing unsure, nothing shown", U.unsureLines({ notKnown: [], incomplete: 0, conflicts: 0, combines: 0 }), []);
  check("only merchants that may be the same go to the deck", U.unsureLines({ notKnown: [], incomplete: 0, conflicts: 0, combines: 2 })[0].go, "deck");

  // sureness
  const sr = U.sureness([
    { nickname: "Bank A", group: "statements", lastUpdated: "2026-07-31", ageDays: 139, limitDays: 30, status: "gap" },
    { nickname: "Policy", group: "valued", lastUpdated: "2026-12-10", ageDays: 7, limitDays: 90, status: "current" },
    { nickname: "No date", group: "statements", lastUpdated: null, ageDays: null, limitDays: 30, status: "unknown" }]);
  check("accounts with no known date are left to Coverage", sr.rows.length, 2);
  check("the one needing a look comes first", sr.rows[0].name, "Bank A");
  check("a statement is a Statement, a policy a Reading", [sr.rows[0].kind, sr.rows[1].kind], ["Statement", "Reading"]);
  check("headline names the oldest", sr.headline, "Figures are as at the dates below, not today. The oldest is from 31 Jul, 139 days old.");

  // forecast
  const dayStates = [];
  for (let d = 17; d <= 31; d++) dayStates.push({ date: "2026-12-" + d, balance: 1000 - (d - 17) * 10, events: d === 20 ? [{ amount: -300, name: "Rent", key: "rent" }, { amount: -200, name: "Loan EMI", key: "emi" }, { amount: 150, name: "Salary", key: "sal" }] : [] });
  const f = U.forecastWorked({ projection: { actualCashState: 1000, dailyStates: dayStates }, today: "2026-12-17", patterns: [{ name: "Rent", occurrenceCount: 9, lastAmount: 70000 }], monthsOfHistory: 9, cashBuffer: 500, debtKeys: ["emi"] });
  check("forecast month is the rest of December", [f.month.key, f.month.partial], ["2026-12", true]);
  check("debt payment is split out of Expense", [f.month.income, f.month.debt, f.month.expense], [150, -200, -90]);
  check("the largest expense is Rent, not the debt payment", f.month.largest.name, "Rent");
  check("patterns carry counts", f.patterns[0], { name: "Rent", text: "9\u00D7", amount: 70000 });
  check("no forecast under three months", U.forecastWorked({ projection: null, today: "2026-12-17", patterns: [], monthsOfHistory: 2 }).hasForecast, false);

  // dip walk (backlog 824): today's cash plus the rows is the lowest point, to the rupee
  const walkDays = []; { let bal = 100000; const ev = { "2026-12-20": [{ amount: -3000, name: "Rent", key: "rent" }, { amount: -500, name: "Netflix", key: "nf" }], "2026-12-25": [{ amount: -2000, name: "Loan EMI", key: "emi" }], "2027-01-01": [{ amount: 50000, name: "Salary", key: "sal" }] };
    for (let i = 0; i < 20; i++) { const date = new Date(Date.UTC(2026, 11, 17 + i)).toISOString().slice(0, 10), events = ev[date] || [], planned = date === "2026-12-28" ? -10000 : 0, allowance = i === 0 ? 0 : -400.4;
      bal += events.reduce((t, e) => t + e.amount, 0) + planned + allowance; walkDays.push({ date, balance: Math.round(bal * 100) / 100, events, plannedDelta: planned, allowanceApplied: allowance }); } }
  const lowDay = walkDays.reduce((a, b) => (b.balance < a.balance ? b : a));
  const proj = { actualCashState: 100000, dailyStates: walkDays, projectedMinimumCash: lowDay.balance, projectedMinimumCashDate: lowDay.date };
  const dw = U.dipWorked({ projection: proj, cashBuffer: 90000, plannedSpends: [{ name: "Goa trip", date: "2026-12-28" }], debtKeys: ["emi"] });
  check("the low point is 31 Dec, before the January salary", dw.lowDate, "2026-12-31");
  check("today's cash plus the rows is the lowest point", dw.start + dw.rows.reduce((t, r) => t + r.amount, 0), Math.round(lowDay.balance));
  check("rows are income-free before the dip, debt split out, planned named", dw.rows.map((r) => [r.id, r.amount]), [["debt", -2000], ["planned", -10000], ["bills", -3500], ["everyday", -5606]]);
  check("labels name the biggest item and its day", [dw.rows[0].label, dw.rows[1].label, dw.rows[2].label], ["Debt payment: Loan EMI on 25 Dec", "Planned spend: Goa trip on 28 Dec", "Bills that repeat (2 payments)"]);
  check("the everyday row is within a rupee of the daily allowance", Math.abs(dw.rows[3].amount - Math.round(-400.4 * 14)) <= 1, true);
  check("gap under the cushion and the next income", [dw.gap, dw.nextIn], [Math.round(90000 - lowDay.balance), { name: "Salary", date: "2027-01-01" }]);
  check("the text says what comes in and goes out and when salary comes", dw.text, "Between today and 31 Dec 2026, nothing comes in and " + SM.inr(dw.outflow) + " goes out, so your cash ends " + SM.inr(100000 - lowDay.balance) + " lower. Your next income, Salary, comes on 1 Jan 2027, after the lowest point.");
  const dw2 = U.dipWorked({ projection: proj, cashBuffer: 50000, plannedSpends: [], debtKeys: [] });
  check("a cushion that is not breached shows what is to spare", [dw2.gap, dw2.spare], [0, Math.round(lowDay.balance - 50000)]);
  check("no planned names still gives a planned row", dw2.rows.find((r) => r.id === "planned").label, "Planned spends");
  check("no cushion set: no cushion lines, the lowest point is still explained", [U.dipWorked({ projection: proj, cashBuffer: 0, plannedSpends: [], debtKeys: [] }).cushion, U.dipWorked({ projection: proj, cashBuffer: 0 }).headline.startsWith("Your cash is lowest around 31 Dec 2026")], [0, true]);
  check("no walk when cash never falls below today's", U.dipWorked({ projection: { actualCashState: 1, dailyStates: [{ date: "2026-12-17" }, { date: "2026-12-18" }], projectedMinimumCash: 1, projectedMinimumCashDate: "2026-12-17" }, cashBuffer: 0 }), null);
  check("no projection, no walk", U.dipWorked({ projection: null }), null);

  // savings
  const sv = U.savingsWorked(months, parts);
  check("savings lines", sv.lines.map((l) => l[0]), ["Income", "less Necessary spending", "less Lifestyle spending", "less spending not filed yet"]);
  check("left after spending is Income less Spending", sv.left, 100000 - sep.spending);

  // income
  const inc = U.incomeWorked(months);
  check("income share is a percentage for each of the latest six months", inc.share.length, 6);
  check("no repeating income in September", inc.repeating, 0);

  // month by month
  const mm = U.monthByMonth(months);
  check("calendar year of the latest month, months that have data", mm.labels, ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep"]);
  check("four rows", mm.rows.map((r) => r.id), ["income", "spending", "savings", "investments"]);
  check("span", mm.span, "January to September 2026");

  // cash math
  const cm = U.cashMath({ cashToday: 661894, cover: { monthly: 275377, count: 16, variableMonthly: 14714, cover: { months: 12, cash: 661894, emergency: 2640000, total: 3301894 } }, setAside: 60000 });
  check("cash math carries the real sum", [cm.cash, cm.emergency, cm.total, cm.monthly], [661894, 2640000, 3301894, 275377]);
  const cmi = U.cashMath({ cashToday: 205000, cover: { monthly: 51798, count: 3, variableMonthly: 20500, items: [{ name: "Society", monthly: 4500, frequency: "Monthly" }, { name: "Home loan EMI", monthly: 25000, frequency: "Monthly" }, { name: "Insurance", monthly: 1798, frequency: "Yearly" }, { name: "Necessary variable spending", monthly: 20500, variable: true }], cover: { months: 2.3, cash: 205000, emergency: 0, total: 205000 } }, setAside: 60000 });
  check("the essential spending list is largest first and leaves out the everyday line", cmi.items.map((x) => [x.name, x.monthly]), [["Home loan EMI", 25000], ["Society", 4500], ["Insurance", 1798]]);
  check("the list adds up to the figure with the everyday spending", cmi.items.reduce((t, x) => t + x.monthly, 0) + cmi.variableMonthly, cmi.monthly);
  check("no cover, no cash math", U.cashMath({ cashToday: 1, cover: null }), null);

  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
