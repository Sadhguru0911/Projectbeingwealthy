/** Tests for the one spending rule, control totals, and the trimmed core facts (backlog #179, #180, #181). Run: node src/ask/spendRule.test.cjs */
(async () => {
  const R = await import("./spendRule.js"), K = await import("./packs/index.js"), C = await import("./corePack.js"), A = await import("./askPrompts.js"), E = await import("./askEngine.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  let n = 0;
  const tx = (date, amt, cat, sub, dir, extra) => ({ id: "t" + ++n, date, description: "X", merchant: "M" + sub, amount: amt, direction: dir || (cat === "Income" || cat === "Refund" ? "credit" : "debit"), category: cat === "Refund" ? "Expense" : cat, subCategory: sub, ...(sub === "Household" ? { necessity: "Necessary" } : sub === "Personal" ? { necessity: "Lifestyle" } : {}), accountId: "bank", ...(extra || {}) });
  const transactions = [
    tx("2026-07-03", 1000, "Expense", "Household"), tx("2026-07-04", 500, "Expense", "Personal"), tx("2026-07-05", 200, "Refund", "Household"),
    tx("2026-07-06", 9000, "Transfer", "Self"), tx("2026-07-07", 7000, "Transfer", "External"), tx("2026-07-08", 3000, "Transfer", "Debt Payment"),
    tx("2026-07-09", 4000, "Transfer", "Credit card payment", "debit", { linkedAccountId: "card" }), tx("2026-07-10", 2500, "Investment", "Add"), tx("2026-07-11", 50000, "Income", "Salary"),
    tx("2026-08-03", 800, "Expense", "Household"), tx("2026-09-03", 600, "Expense", "Personal"),
  ];
  const f = { asOf: "2026-10-11", months: 3, firstMonth: "2026-07", lastMonth: "2026-09", cash: 1000, cushion: 0, lastTxnDate: "2026-09-03", aliases: [{ canonical: "Eating Out", type: "category", variants: ["MHousehold"] }],
    accounts: [{ id: "bank", nickname: "HDFC", type: "bank" }, { id: "card", nickname: "Card", type: "creditCard" }], transactions, projection: { dailyStates: [], events: [] }, commitments: [], profile: {}, knowledge: { items: [] } };

  check("spending is Expense rows only, refund subtracted, per month", R.expenseByMonth(transactions), { "2026-07": 1300, "2026-08": 800, "2026-09": 600 });
  check("transfers, debt payments, card bills, investments and income are not spending", transactions.filter((t) => R.isSpend(t)).every((t) => t.category === "Expense"), true);
  const mo = R.moneyOut(transactions, "2026-07-01", "2026-09-30");
  check("money out is split so the parts tie to all debits", [mo.all_debits, mo.spending_purchases, mo.investments, mo.debt_payments, mo.card_bills_paid_from_bank, mo.transfers_to_yourself, mo.transfers_to_others, mo.other, mo.ties], [28400, 2900, 2500, 3000, 4000, 9000, 7000, 0, true].map((x, i) => (i === 0 ? 2900 + 2500 + 3000 + 4000 + 9000 + 7000 : x)));
  check("refunds are shown on their own line", mo.refunds_reducing_spending, 200);

  const pk = K.buildPackFor("spending", f, "last_3_months", null);
  check("pack total = Cash Flow rule: 1300 + 800 + 600", [pk.data.total, pk.data.monthly.map((m) => m.total)], [2700, [1300, 800, 600]]);
  check("pack categories are Necessary and Lifestyle only (V5.3e 5d)", pk.data.by_category.map((c) => c.category), ["Necessary", "Lifestyle"]);
  check("control totals all pass and are listed", [pk.control.ok, pk.control.checks.length >= 6], [true, true]);
  check("what was not spending is shown, never mixed in", [pk.data.not_counted_as_spending.transfers_to_yourself, pk.data.not_counted_as_spending.transfers_to_others, pk.data.not_counted_as_spending.debt_payments, pk.data.not_counted_as_spending.card_bills_paid_from_bank, pk.data.not_counted_as_spending.investments], [9000, 7000, 3000, 4000, 2500]);
  check("groups and not-in-a-group add up to the total", pk.data.by_group.reduce((s, g) => s + g.total, 0) + (pk.data.by_group_other ? pk.data.by_group_other.total : 0) + pk.data.not_in_any_group.total, 2700);
  const cash = (pk.data.by_group[0] || {}).group;
  check("a merchant group is reported by name", cash, "Eating Out");

  const e = E.normalMonth(f);
  check("the Home/core 'normal month' spending uses the same rule: (1300+800+600)/3", e.spending, 900);

  const core = C.buildCorePack({ ...f, invested: 100, goal: { name: "G", target: 5, monthsLeft: 12, sipPlannedMonthly: 0 } }, { netWorth: 10, totalAssets: 11, totalLiabilities: 1 }, []);
  const ids = (b) => Object.keys(C.trimCorePack(core, b).metrics);
  check("a spending question does not carry net worth, goals or cash forecast", ids(["spending"]).filter((i) => /net_worth|goal|lowest|invested|owned/.test(i)), []);
  check("a goals question carries goal facts and the basics", [ids(["goals"]).includes("goal_target"), ids(["goals"]).includes("as_of"), ids(["goals"]).includes("net_worth")], [true, true, false]);
  check("no component list keeps the whole pack (older question kinds)", Object.keys(C.trimCorePack(core, []).metrics).length, Object.keys(core.metrics).length);
  const prompt = A.buildPersonaPrompt("analyst", "q", { packs: [pk] }, core, null);
  check("the prompt for a spending question has no net worth and forbids arithmetic", [/net_worth/.test(prompt), /Do not add, subtract, average or combine/.test(prompt)], [false, true]);
  check("catalogue for an answer call carries no scope names", /"scopes"/.test(JSON.stringify((await import("./plan.js")).catalogueForPrompt(K.buildCatalogue(f), { scopes: false }))), false);
  const tm = E.typicalMonths(f);
  check("average, median and recent-3 spending: 1300, 800, 600", [tm.months, tm.spending.average, tm.spending.median, tm.spending.recent3], [3, 900, 800, 900]);
  check("lumpy income: the average and the median differ a lot", [tm.income.average, tm.income.median], [16667, 0]);
  const core2 = C.buildCorePack({ ...f, invested: 100 }, { netWorth: 10, totalAssets: 11, totalLiabilities: 1, bankTotal: 3, marketTrackedValue: 5, otherInvestmentsValue: 3 }, []);
  check("core facts carry both the average and the median, named as such", [core2.metrics.normal_spend.label, core2.metrics.median_spend.value, core2.metrics.recent3_spend.value], ["Average month: spending", 800, 900]);
  check("core facts split spendable assets from provident fund, gold and property", [core2.metrics.liquid_assets.value, core2.metrics.other_assets.value], [8, 3]);
  check("a net worth question gets that split; a spending question does not", [Object.keys(C.trimCorePack(core2, ["networth"]).metrics).includes("liquid_assets"), Object.keys(C.trimCorePack(core2, ["spending"]).metrics).includes("liquid_assets")], [true, false]);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
