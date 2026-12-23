// Tests for what the See page shows (backlog 795). Run: node src/home/seeModel.test.cjs
// Made-up months, not one person's data. Each rule has a case: usual month, usual range, below / inside / above, calendar-year trend with gaps, and each insight statement.
(async () => {
  const S = await import("./seeModel.js"), T = await import("./seeTiles.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const mk = (i) => { const t = 2026 * 12 + i; return Math.floor(t / 12) + "-" + String((t % 12) + 1).padStart(2, "0"); }; // i = 0 is Jan 2026
  const month = (i, income, spending, invested) => ({ month: mk(i), income, recurringIncome: 0, oneTimeIncome: 0, spending, invested, groups: {}, incomeBySource: {}, savings: income - spending });

  // usual range: 25th to 75th percentile, linear between neighbours
  check("range of 1..9", S.usualRange([1, 2, 3, 4, 5, 6, 7, 8, 9]), { low: 3, high: 7 });
  check("range of nothing", S.usualRange([]), null);
  check("range ignores non-numbers", S.usualRange([2, null, 4, undefined, 6]), { low: 3, high: 5 });
  check("early: fewer than the minimum months", S.placeInRange(1, [1, 2, 3, 4, 5]), "early");
  const six = [10, 20, 30, 40, 50, 60]; // range 22.5 to 47.5
  check("below", S.placeInRange(5, six), "below"); check("inside", S.placeInRange(30, six), "inside"); check("above", S.placeInRange(90, six), "above");
  check("the edge counts as inside", S.placeInRange(22.5, six), "inside");

  // nine months Jan to Sep, September odd: spending far below, investing far above, savings negative
  const sp = [200, 210, 220, 230, 240, 250, 260, 270, 110], inc = [100, 110, 120, 130, 140, 150, 160, 170, 90], inv = [0, 0, 0, 0, 0, 0, 0, -20, 400];
  const months = sp.map((s, i) => month(i, inc[i], s, inv[i]));
  const cards = S.monthCards(months), by = {}; cards.forEach((c) => { by[c.id] = c; });
  check("four cards in order", cards.map((c) => c.id), ["income", "spending", "savings", "investments"]);
  check("spending card: big, usual, difference", [by.spending.big, by.spending.usual, by.spending.diff], ["\u20B9110", "\u20B9230", "\u20B9120 below"]);
  check("spending below range: chip and tone", [by.spending.chip, by.spending.place], [{ label: "Below your usual month", tone: "good" }, "below"]);
  check("spending sentence is about the usual month, not last month", by.spending.sentence, "You spent about 48% of your usual month.".replace("48%", "half"));
  check("savings: -20 against a usual -100 is better, and a negative month is amber", [by.savings.big, by.savings.diff, by.savings.tone], ["-\u20B920", "\u20B980 better", "ochre"]);
  check("investments: more than the usual month", [by.investments.diff, by.investments.chip.label], ["\u20B9400 more", "More than your usual month"]);
  check("income profile chip when it cannot be known", by.income.chip.label.startsWith("Income profile: "), true);
  // trend: calendar year of the latest month, Jan to Dec, months with no data are null
  check("trend has twelve slots", by.spending.trend.points.length, 12);
  check("months with data are Jan to Sep, the rest null", by.spending.trend.points.map((p) => p.value === null ? "-" : "x").join(""), "xxxxxxxxx---");
  const gap = months.filter((m) => m.month !== mk(3)); // April missing
  check("a missing month stays null, not zero", S.monthCards(gap)[1].trend.points[3].value, null);
  check("usual range travels with the card", by.spending.range !== null && by.spending.range.low < by.spending.range.high, true);
  check("fewer than the minimum months: no range, early chip", [S.monthCards(months.slice(0, 5))[1].range, S.monthCards(months.slice(0, 5))[1].chip.label], [null, "Too early to compare"]);
  check("no months: no cards", S.monthCards([]), []);

  // your money
  check("free to use is cash less set aside", S.yourMoney({ cashToday: 661894, reserved: 60000, cashBuffer: 150000, cover: { cover: { months: 12 }, monthly: 275377, count: 16, variableMonthly: 14714 } }),
    { free: 601894, cash: 661894, setAside: 60000, cushion: 150000, months: 12, emergency: 0, monthly: 275377, count: 16, variableMonthly: 14714 });
  check("set aside can never push free below zero", S.yourMoney({ cashToday: 1000, reserved: 5000, cashBuffer: 0, cover: null }).free, 0);
  check("unknown cash gives no card", S.yourMoney({ cashToday: null, reserved: 0, cashBuffer: 0, cover: null }), null);

  // insights
  const money = S.yourMoney({ cashToday: 661894, reserved: 60000, cashBuffer: 150000, cover: { cover: { months: 12 }, monthly: 275377, count: 16 } });
  const dip = { projectedMinimumCash: 47720, projectedMinimumCashDate: "2027-03-16" }, fine = { projectedMinimumCash: 300000, projectedMinimumCashDate: "2027-03-16" };
  const base = { projection: dip, cashBuffer: 150000, monthsOfHistory: 9, money, cards, coverageSummary: { total: 11, gaps: 5, unknown: 4 }, freshnessDays: 78, plannedSpends: [], actCount: 12 };
  let r = S.moneyInsights(base);
  check("the four statements, in order", r.statements.map((s) => s.id), ["cushion", "investing", "spending", "fresh"]);
  check("one to watch and three worth knowing", [r.headline, r.watchCount, r.rightChip.label], ["One thing to watch, and three things worth knowing.", 1, "1 to watch"]);
  check("the dip names its date and points to Act", [r.statements[0].title, r.statements[0].action.to], ["Your cash dips below your cushion around 16 Mar 2027.", "act"]);
  check("freshness counts accounts and days", r.statements[3].text, "9 of 11 accounts need a newer statement or reading. Cash and net worth are as at those dates, and the latest data is 78 days old.");
  check("investing statement names the month and amount", r.statements[1].text.startsWith("In September you put in \u20B9400. Your Savings figure only counts"), true);
  // base: free cash today is 661,894 - 60,000 = 601,894, above the 150,000 cushion; the forecast's lowest point is 47,720, so 102,280 below it.
  check("the dip says how far below the cushion it goes", r.statements[0].text, "Today you are comfortable: your free cash covers about 12 months of essential spending. At its lowest, \u20B947,720 around 16 Mar 2027, you are \u20B91,02,280 below your cushion.");
  r = S.moneyInsights({ ...base, plannedSpends: [{ date: "2027-03-10", outflow: 5000, name: "Goa trip" }, { date: "2027-03-20", outflow: 100, name: "After the dip" }, { date: "2027-01-01", outflow: 100, name: "Early one" }] });
  check("a planned spend before the dip that is not the whole cause is named as part of it", r.statements[0].text.endsWith("Planned spends (Goa trip and Early one, \u20B95,100) are part of it."), true);
  r = S.moneyInsights({ ...base, projection: { projectedMinimumCash: 139018, projectedMinimumCashDate: "2027-01-31", dailyStates: [{ date: "2026-12-18" }] }, plannedSpends: [{ date: "2027-01-20", outflow: 60000, name: "Goa trip" }] });
  check("a planned spend that takes the cash under the cushion is named as the cause (backlog 821)", r.statements[0].text.endsWith("you are \u20B910,982 below your cushion. The planned spend Goa trip (\u20B960,000) is what takes you under: without it you would stay above your cushion."), true);
  const tight = S.yourMoney({ cashToday: 205000, reserved: 60000, cashBuffer: 150000, cover: null });
  r = S.moneyInsights({ ...base, money: tight, projection: { projectedMinimumCash: 139018, projectedMinimumCashDate: "2027-01-31" }, plannedSpends: [] });
  check("free cash under the cushion today says by how much and why (money set aside)", r.statements[0].text.startsWith("Today your free cash is \u20B95,000 below your cushion, because \u20B960,000 of your \u20B92,05,000 in the bank is set aside for planned spends. At its lowest"), true);
  r = S.moneyInsights({ ...base, projection: fine, coverageSummary: { total: 11, gaps: 0, unknown: 0 }, freshnessDays: 5 });
  check("nothing to watch: says so", [r.headline, r.rightChip.label, r.statements[0].chip.label, r.statements[3].chip.label], ["Nothing needs watching right now, and four things are worth knowing.", "Nothing to watch", "Comfortable", "Up to date"]);
  r = S.moneyInsights({ ...base, cards: S.monthCards(months.slice(0, 5)), projection: null, monthsOfHistory: 2 });
  check("too early: forecast unlocks, no spending statement", [r.statements[0].title, r.statements.some((s) => s.id === "spending")], ["Your cash forecast unlocks with 3 months of history.", false]);
  r = S.moneyInsights({ ...base, cashBuffer: 0 });
  check("no cushion set: says so", r.statements[0].title, "You have not set a cushion yet.");
  const noInvest = S.monthCards(sp.map((s, i) => month(i, inc[i], s, 0)));
  check("investing statement only when the latest month had investing", S.moneyInsights({ ...base, cards: noInvest }).statements.some((s) => s.id === "investing"), false);
  const high = S.monthCards(sp.map((s, i) => month(i, inc[i], i === 8 ? 400 : s, inv[i])));
  check("spending above range", S.moneyInsights({ ...base, cards: high }).statements.find((s) => s.id === "spending").chip, { label: "Above usual", tone: "attn" });
  check("two to watch makes the headline say two", S.moneyInsights({ ...base, cards: high }).headline, "Two things to watch, and two things worth knowing.");

  // net worth picture and sentence
  let nwc = S.netWorthCard({ netWorth: { marketTrackedValue: 70174782, bankTotal: 661894, otherInvestmentsValue: 0 }, assets: [{ name: "Groww", value: 40000000 }, { name: "Zerodha", value: 30000000 }, { name: "Bank", value: 661894 }, { name: "Other", value: 174782 }] });
  check("net worth: segments leave out an empty line", nwc.segments.map((x) => x.label), ["Market-tracked investments", "Bank balances"]);
  check("net worth: two accounts hold almost all", nwc.sentence, "Almost all of what you own is in two accounts, Groww and Zerodha.");
  check("net worth: one account holds almost all", S.netWorthCard({ netWorth: {}, assets: [{ name: "Groww", value: 95 }, { name: "x", value: 5 }] }).sentence, "Almost all of what you own is in Groww.");
  check("net worth: spread out, no sentence", S.netWorthCard({ netWorth: {}, assets: [{ name: "A", value: 40 }, { name: "B", value: 30 }, { name: "C", value: 30 }] }).sentence, null);
  // what the app worked out
  const wo = S.workedOut({ cashBuffer: 150000, months: { count: 9, first: "2026-01", last: "2026-09" }, cover: { monthly: 275377, count: 16, variableMonthly: 14714 } });
  check("worked out: four figures, each says how", wo.map((r) => r.id), ["cushion", "usual", "essential", "future"]);
  check("worked out: usual month names its months", wo[1].text, "The middle value of your latest 9 complete months (Jan to Sep 2026). It ignores one-off spikes.");
  check("worked out: essential spending", [wo[2].title, wo[2].text], ["Essential spending \u00B7 \u20B92,75,377 a month", "Your 16 commitments, such as rent, plus \u20B914,714 a month of spending filed as Necessary."]);
  check("worked out: no cushion, no cushion row", S.workedOut({ cashBuffer: 0, months: null, cover: null }).map((r) => r.id), ["future"]);

  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
