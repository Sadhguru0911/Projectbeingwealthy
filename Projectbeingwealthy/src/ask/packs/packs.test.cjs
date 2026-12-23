/** Tests for periods.js and packs.js. Run: node src/ask/packs/packs.test.cjs */
(async () => {
  const P = await import("./periods.js"); const K = await import("./packs.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  // periods
  check("this month is partial and runs to as-of", (({ months, to, partial }) => [months, to, partial])(P.resolvePeriod("this_month", "2026-10-10")), [["2026-10"], "2026-10-10", true]);
  check("last month", P.resolvePeriod("last_month", "2026-10-10").months, ["2026-09"]);
  check("last month across a year end", P.resolvePeriod("last_month", "2027-01-05").months, ["2026-12"]);
  check("last 3 months are the 3 complete ones", P.resolvePeriod("last_3_months", "2026-10-10").months, ["2026-07", "2026-08", "2026-09"]);
  check("this FY after March runs from April", [P.resolvePeriod("this_fy", "2026-10-10").months[0], P.resolvePeriod("this_fy", "2026-10-10").months.length], ["2026-04", 7]);
  check("this FY in February starts the April before", P.resolvePeriod("this_fy", "2027-02-10").months[0], "2026-04");
  check("last FY is a full April to March", (({ months }) => [months[0], months[months.length - 1], months.length])(P.resolvePeriod("last_fy", "2026-10-10")), ["2025-04", "2026-03", 12]);
  check("FY label", P.resolvePeriod("last_fy", "2026-10-10").label, "FY 2025-26");
  check("since start", P.resolvePeriod("since_start", "2026-10-10", "2026-07").months, ["2026-07", "2026-08", "2026-09", "2026-10"]);
  check("forward periods", (({ from, to, forward }) => [from, to, forward])(P.resolvePeriod("next_30_days", "2026-10-10")), ["2026-10-10", "2026-11-09", true]);
  check("unknown period", P.resolvePeriod("last_decade", "2026-10-10"), null);
  check("coverage lists missing months", P.coverage({ months: ["2026-07", "2026-08", "2026-09"] }, new Set(["2026-08", "2026-09"])), { requested_months: 3, months_with_data: 2, missing_months: ["2026-07"], partial_period: false });

  // fixture: Aug and Sep (no July); one credit card; a card bill paid from the bank; investment
  const tx = (id, date, d, amt, cat, sub, extra) => ({ id, date, description: d, merchant: d, amount: Math.abs(amt), direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, accountId: "bank", ...(cat === "Expense" ? (sub === "Rent" ? { necessity: "Necessary" } : sub === "Food" ? { necessity: "Lifestyle" } : {}) : {}), ...(extra || {}) });
  const f = { asOf: "2026-10-10", months: 2, cash: 50000, cushion: 20000, lastTxnDate: "2026-09-28", aliases: [{ canonical: "Eating Out", type: "category", variants: ["UPI/ZOMATO/1", "UPI/ZOMATO/2"] }],
    accounts: [{ id: "bank", nickname: "HDFC", type: "bank" }, { id: "card", nickname: "Card", type: "creditCard", uploadHistory: [
      { periodStart: "2026-07-20", periodEnd: "2026-08-19", extractedPeriodStart: "2026-07-20", extractedPeriodEnd: "2026-08-19", statementDate: "2026-08-20" },
      { periodStart: "2026-08-20", periodEnd: "2026-09-19", extractedPeriodStart: "2026-08-20", extractedPeriodEnd: "2026-09-19", statementDate: "2026-09-20" }] }],
    transactions: [
      tx("1", "2026-08-03", "UPI/ZOMATO/1", 4000, "Expense", "Food", { control: "Flexible", frequencyClass: "Irregular", tag: "Personal", purpose: "Personal" }), tx("2", "2026-09-03", "UPI/ZOMATO/2", 9000, "Expense", "Food"), tx("3", "2026-09-04", "ATM CASH WDL", 2000, "Expense", "Cash"),
      tx("4", "2026-08-05", "RENT NEFT", 20000, "Expense", "Rent", { control: "Committed", frequencyClass: "Recurring", frequency: "Monthly", tag: "Household", purpose: "Personal" }), tx("5", "2026-09-05", "RENT NEFT", 20000, "Expense", "Rent"),
      tx("6", "2026-08-01", "SALARY", 80000, "Income", "Salary"), tx("7", "2026-09-01", "SALARY", 90000, "Income", "Salary"),
      tx("8", "2026-09-10", "SIP", 10000, "Investment", "Mutual funds"),
      tx("9", "2026-09-12", "CC BILL", 15000, "Transfer", "Card bill", { linkedAccountId: "card" }),
      tx("10", "2026-09-15", "AMAZON", 3000, "Expense", "Shopping", { accountId: "card" })],
    projection: { dailyStates: [{ date: "2026-10-10", balance: 50000 }, { date: "2026-10-20", balance: 15000 }, { date: "2026-12-30", balance: 60000 }], events: [{ date: "2026-10-18", name: "Rent", amount: -20000 }, { date: "2026-10-25", name: "Salary", amount: 90000 }, { date: "2027-02-01", name: "Far", amount: -1 }] } };
  const sp = K.spendingPack(f, "last_3_months");
  check("spending total excludes investment and the card bill", sp.data.total, 9000 + 4000 + 2000 + 40000 + 3000);
  check("missing July is has_data false, not zero", sp.data.monthly[0], { month: "2026-07", has_data: false, total: null });
  check("coverage says 2 of 3", [sp.coverage.months_with_data, sp.coverage.missing_months], [2, ["2026-07"]]);
  check("highest month", sp.data.highest_month, { month: "2026-09", total: 34000 + 0 });
  check("categories sorted, shares add up", [sp.data.by_category[0].category, sp.data.by_category[0].share_pct], ["Necessary", 69]);
  const ctl = Object.fromEntries(sp.data.by_control.map((c) => [c.value, c.total]));
  check("spend by control: committed, flexible, and the rest shown as Not set", [ctl.Committed, ctl.Flexible, ctl["Not set"]], [20000, 4000, 34000]);
  check("by frequency class and cadence", [sp.data.by_frequency_class.map((c) => c.value).sort(), sp.data.by_cadence.find((c) => c.value === "Monthly").total], [["Irregular", "Not set", "Recurring"], 20000]);
  check("by category: Necessary and Lifestyle (V5.3e 5d)", sp.data.by_category.find((c) => c.category === "Necessary").total, 40000);
  const src = Object.fromEntries(sp.data.by_source.map((c) => [c.source, c.total]));
  check("spend by source: bank, card and cash separately", [src.Bank, src["Credit card"], src["Cash withdrawn"]], [53000, 3000, 2000]);
  check("by group: Eating Out holds the two Zomato rows; the rest is ungrouped", [sp.data.by_group, sp.data.ungrouped_share_pct], [[{ group: "Eating Out", type: "category", total: 13000, transactions: 2, share_pct: 22.4 }], 77.6]);
  const grp = K.spendingPack(f, "last_3_months", { group: "eating out" });
  check("group scope filters to the group (case-insensitive)", [grp.data.total, grp.scope], [13000, { group: "eating out" }]);
  const cardOnly = K.spendingPack(f, "last_3_months", { source: "Credit card" });
  check("source scope: card only, with statement period and cycle day", [cardOnly.data.total, cardOnly.data.cards[0].statement_day_of_month, cardOnly.data.cards[0].statements.length, cardOnly.data.cards[0].statements[1]], [3000, 19, 2, { period_start: "2026-08-20", period_end: "2026-09-19", statement_date: "2026-09-20", charges: 3000 }]);
  check("card payments from the bank are listed; due date is stated as not recorded", [cardOnly.data.cards[0].payments_from_bank, cardOnly.data.cards[0].payment_due_date], [[{ date: "2026-09-12", amount: 15000 }], "not recorded by the app"]);
  check("bank-only scope carries no card block", K.spendingPack(f, "last_3_months", { source: "Bank" }).data.cards, undefined);
  const food = K.spendingPack(f, "last_3_months", { category: "lifestyle" });
  check("category scope is case-insensitive and gives share of all", [food.data.total, food.data.share_of_all_spending_pct, food.scope], [13000, 22.4, { category: "lifestyle" }]);
  check("latest vs average (Sep vs Aug)", food.data.latest_vs_average_pct, 125);
  check("tier 1 has no merchant names", [food.tier, food.data.top_merchants], [1, undefined]);
  const fm = K.spendingPack(f, "last_3_months", { category: "Lifestyle", merchants: true });
  check("merchants only when asked: tier 2", [fm.tier, fm.data.top_merchants.length], [2, 2]);
  const inc = K.incomePack(f, "last_3_months");
  check("income total and steadiness", [inc.data.total, inc.data.steadiness_pct], [170000, 88.9]);
  const sv = K.savingsPack(f, "last_3_months");
  check("savings rate per month", [sv.data.monthly[1].savings_rate_pct, sv.data.monthly[2].savings_rate_pct, sv.data.monthly[0].has_data], [70, 62.2, false]);
  check("best and worst month", [sv.data.best_month, sv.data.worst_month], ["2026-08", "2026-09"]);
  const cash = K.cashPack(f);
  check("cash pack", [cash.data.cash_today, cash.data.above_cushion, cash.freshness_days], [50000, 30000, 12]);
  const f3 = { ...f, months: 3 }; const fc = K.forecastPack(f3, "next_30_days");
  check("forecast window ignores later days and events", [fc.data.days_in_window, fc.data.lowest_point, fc.data.biggest_outflows.length, fc.data.biggest_inflows[0].amount], [2, { date: "2026-10-20", balance: 15000 }, 1, 90000]);
  check("below cushion flagged", fc.data.below_cushion, true);
  check("forecast needs 3 months", K.forecastPack(f, "next_30_days").unavailable, "needs 3 months of history");
  const ac = K.accountsPack(f, "last_3_months");
  check("accounts: money in and out", [ac.data.accounts[0].money_in, ac.data.accounts[0].money_out, ac.data.accounts[1].money_out], [170000, 9000 + 4000 + 2000 + 40000 + 10000 + 15000, 3000]);
  check("account scope by nickname", K.accountsPack(f, "last_3_months", { account: "card" }).data.account_count, 1);
  const ch = K.channelsPack(f, "last_3_months");
  const by = Object.fromEntries(ch.data.by_channel.map((c) => [c.channel, c.total]));
  check("channels: UPI, ATM, card account, transfer", [by.UPI, by["ATM cash"], by.Card, by["Bank transfer"]], [13000, 2000, 3000, 40000]);
  check("unclassified share reported", ch.data.unclassified_share_pct, 0);
  check("buildPack dispatches and rejects unknown", [K.buildPack("income", f, "last_3_months").component, K.buildPack("nope", f, "last_3_months")], ["income", null]);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
