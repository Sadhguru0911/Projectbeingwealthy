/** Tests for corePack.js and numberCheck.js. Run: node src/ask/corePack.test.cjs */
(async () => {
  const P = await import("./corePack.js"); const N = await import("./numberCheck.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const days = []; const bal = [100, 100, 90, 90, 40, 40, 40, 140, 140, 130].map((x) => x * 1000);
  for (let i = 0; i < 10; i++) days.push({ date: "2026-10-" + String(i + 1).padStart(2, "0"), balance: bal[i], events: [] });
  const tx = (id, date, merchant, amount, extra = {}) => ({ id, accountId: "acc_bank", date, merchant, description: merchant, amount: Math.abs(amount), direction: amount < 0 ? "debit" : "credit", category: amount < 0 ? "Expense" : "Income", ...extra });
  const transactions = [tx("1", "2026-07-02", "Zomato", -1000), tx("2", "2026-08-02", "Zomato", -2000), tx("3", "2026-09-02", "Zomato", -3000), tx("4", "2026-09-04", "Salary", 100000)];
  const f = { asOf: "2026-09-28", cash: 641792, cushion: 0, months: 3, firstMonth: "2026-07", lastMonth: "2026-09", lastTxnDate: "2026-09-06",
    projection: { dailyStates: days, projectedMinimumCash: 40000, projectedMinimumCashDate: "2026-10-05", events: [], cashDrawdown: 100000 },
    commitments: [{ name: "Rent", category: "Expense", lastAmount: 10000, frequency: "Monthly" }, { name: "Salary", category: "Income", lastAmount: 100000 }],
    transactions, accounts: [{ id: "acc_bank", type: "bank" }], goal: null, invested: 0 };
  const nw = { netWorth: 70744473, totalAssets: 70816574, totalLiabilities: 72101 };
  const pack = P.buildCorePack(f, nw);

  check("cash and lowest point are metrics", [pack.metrics.cash_today.value, pack.metrics.lowest_point.value, pack.metrics.lowest_date.value], [641792, 40000, "2026-10-05"]);
  check("no cushion set: left out and listed as missing with the reason", [!!pack.metrics.cushion, pack.missing.find((x) => x.id === "cushion").why], [false, "the person has not set a cushion"]);
  check("a normal month is worked out", [pack.metrics.normal_income.value, pack.metrics.normal_spend.value], [33333, 2000]);
  check("committed monthly counts only non-income monthly items", pack.metrics.committed_monthly.value, 10000);
  check("forecast length in months", pack.metrics.forecast_horizon_months.value, 0);
  const p1 = P.buildCorePack({ ...f, months: 1 }, nw);
  check("one month of history: no forecast numbers, no normal month, and it says why", [!!p1.metrics.lowest_point, !!p1.metrics.normal_income, p1.missing.find((x) => x.id === "lowest_point").why], [false, false, "needs 3 months of history"]);
  check("unverified cash is missing, not zero", [!!P.buildCorePack({ ...f, cash: null }, nw).metrics.cash_today], [false]);
  check("stale when the newest data is over 35 days old", [pack.stale, P.buildCorePack({ ...f, lastTxnDate: "2026-08-01" }, nw).stale], [false, true]);
  check("what is sent carries metric definitions and the not-available list", [typeof P.packForPrompt(pack).metrics.cash_today.definition, P.packForPrompt(pack).not_available.length > 0], ["string", true]);

  // references
  const r = N.renderRefs("Cash is {{cash_today}}, lowest {{lowest_point}} on {{lowest_date}}; {{made_up}}.", pack);
  check("references are filled from the pack (Indian grouping, minus sign, short date)", r.text, "Cash is ₹6,41,792, lowest ₹40,000 on 5 Oct; {{made_up}}.");
  check("an unknown reference is reported", r.unknown, ["made_up"]);
  const nwp = N.renderRefs("{{net_worth}} and {{owed}}", pack).text; check("big numbers group the Indian way", nwp, "₹7,07,44,473 and ₹72,101");

  // literals
  const ok = (t, q) => N.checkNumbers(t, pack, q ? N.numbersIn(q) : []).ok;
  check("a literal that matches the pack passes in plain form", ok("You have ₹6,41,792 today."), true);
  check("... in lakh form", ok("About ₹6.42L today."), true);
  check("... in thousand form", ok("Lowest is about ₹40K."), true);
  check("a wrong number is caught", N.checkNumbers("You have ₹7,41,792 today.", pack).unknown, ["₹7,41,792"]);
  check("a wrong lakh figure is caught", ok("About ₹7.4L today."), false);
  check("a date the pack holds passes (day and month, and with the year)", [ok("It dips on 5 Oct."), ok("It dips on 5 Oct 2026.")], [true, true]);
  check("a date the pack does not hold is caught", ok("It dips on 9 Oct."), false);
  check("the year of today passes, another year does not", [ok("In 2026 it is fine."), ok("In 2031 it is fine.")], [true, false]);
  check("list numbering is ignored", ok("1. First point\n2. Second point"), true);
  check("a number from the person's own question is allowed back", [ok("Spending ₹50,000 would leave ₹" + (641792 - 50000).toLocaleString("en-IN") + ".", "Can I afford ₹50,000?"), ok("Spending ₹50,000 would be fine.")], [false, false]);
  check("... the typed amount alone is allowed", [ok("Spending ₹50,000 is a lot.", "Can I afford ₹50,000?"), ok("Spending ₹50,000 is a lot.")], [true, false]);
  check("a percentage not in the pack is caught", ok("That is 12% of your cash."), false);
  const fin = N.finalizeAnswer("Your cash is {{cash_today}}, which is ₹9,99,999 more than usual.", pack, "");
  check("finalize: fills references and flags the invented figure", [fin.text.startsWith("Your cash is ₹6,41,792"), fin.ok, fin.problems.unknownNumbers], [true, false, ["₹9,99,999"]]);
  const good = N.finalizeAnswer("It stays above zero; the lowest is {{lowest_point}} on {{lowest_date}}, about {{forecast_horizon_months}} months out.", pack, "");
  check("finalize: a clean answer passes", [good.ok, good.problems], [true, { unknownRefs: [], unknownNumbers: [] }]);
  console.log(fail ? fail + " FAILED, " + pass + " passed" : "all " + pass + " passed"); process.exit(fail ? 1 : 0);
})();
