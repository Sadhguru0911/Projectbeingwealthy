/** Tests for months of cover (backlog #281). Run: node src/projection/cover.test.cjs */
(async () => {
  const C = await import("./cover.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const c = (key, amount, frequency, extra) => ({ key, name: key, category: "Expense", accountId: "a1", lastAmount: amount, frequency, pattern: { recurs: true }, ...(extra || {}) });

  check("monthly share by cadence", [C.monthlyShare(1200, "Monthly"), C.monthlyShare(3000, "Quarterly"), C.monthlyShare(6000, "Semi-Annual"), C.monthlyShare(24000, "Annual"), C.monthlyShare(500, undefined)], [1200, 1000, 1000, 2000, 500]);

  const list = [c("rent", 30000, "Monthly"), c("school", 60000, "Semi-Annual"), c("insurance", 24000, "Annual"), c("tax", 9000, "Quarterly")];
  let r = C.essentialMonthly({ commitments: list });
  check("every recurring commitment, smoothed: 30000 + 10000 + 2000 + 3000", [r.monthly, r.count], [45000, 4]);
  check("items carry their monthly share", r.items.map((i) => i.monthly), [30000, 10000, 2000, 3000]);

  check("income is not a commitment to cover", C.essentialMonthly({ commitments: [c("salary", 80000, "Monthly", { category: "Income" }), c("rent", 30000, "Monthly")] }).monthly, 30000);
  check("a commitment that does not recur is left out", C.essentialMonthly({ commitments: [c("once", 5000, "Monthly", { pattern: { recurs: false } }), c("rent", 30000, "Monthly")] }).monthly, 30000);
  check("closed accounts, excluded and rerouted keys are left out like the forecast", C.essentialMonthly({ commitments: [c("a", 1000, "Monthly", { accountId: "gone" }), c("b", 2000, "Monthly"), c("d", 4000, "Monthly"), c("e", 8000, "Monthly")], closedAccountIds: new Set(["gone"]), excludedKeys: new Set(["b"]), reroutedKeys: new Set(["d"]) }).monthly, 8000);
  check("amount: refined card bill, else the forecast amount, else the last", C.essentialMonthly({ commitments: [c("card", 1, "Monthly"), c("elec", 1500, "Monthly"), c("rent", 30000, "Monthly")], refinedAmounts: { card: 20000 }, amountBehaviors: { elec: { forecastAmount: 1800 } } }).items.map((i) => i.amount), [20000, 1800, 30000]);
  check("a SIP (Investment) and a move between your own accounts are not essential spend", C.essentialMonthly({ commitments: [c("sip", 30000, "Monthly", { category: "Investment" }), c("self", 20000, "Monthly", { category: "Transfer", subCategory: "Self" }), c("emi", 55000, "Monthly", { category: "Transfer", subCategory: "Debt Payment" }), c("rent", 30000, "Monthly")] }).monthly, 85000);
  check("no commitments, nothing to cover", C.essentialMonthly({ commitments: [] }), { monthly: 0, count: 0, items: [] });

  // 5d (backlog 560): Necessary recurring bills + average Necessary variable spending; Lifestyle is not counted.
  {
    const row = (id, date, amount, necessity, extra) => ({ id, date, amount, direction: "debit", category: "Expense", accountId: "bank", necessity, frequencyClass: "Irregular", ...(extra || {}) });
    const rent = c("rent", 30000, "Monthly", { transactionIds: ["r1"] }), netflix = c("netflix", 650, "Monthly", { transactionIds: ["n1"] }), unknown = c("gym", 1000, "Monthly", { transactionIds: ["g1"] });
    const rows = [row("r1", "2026-07-01", 30000, "Necessary", { frequencyClass: "Recurring" }), row("n1", "2026-07-02", 650, "Lifestyle", { frequencyClass: "Recurring" }), row("g1", "2026-07-03", 1000, undefined, { frequencyClass: "Recurring" }),
      row("v1", "2026-07-10", 3000, "Necessary"), row("v2", "2026-08-10", 3000, "Necessary"), row("v3", "2026-09-10", 3000, "Necessary"), row("l1", "2026-08-11", 9000, "Lifestyle"), row("o1", "2026-08-12", 50000, "Necessary", { frequencyClass: "One-Time" })];
    const r5 = C.essentialMonthly({ commitments: [rent, netflix, unknown], transactions: rows, cardAccountIds: new Set() });
    check("5d: a Lifestyle commitment is left out, an unknown one stays, Necessary variable spending is averaged over the 3 months the book spans", [r5.monthly, r5.count, r5.variable], [34000, 2, { monthly: 3000, months: 3, rows: 3 }]);
    check("5d: One-Time and Lifestyle rows are not variable spending; counted commitments' rows are not counted twice", r5.items.map((i) => i.key), ["rent", "gym", "necessary-variable"]);
    const bill = c("bill", 90000, "Monthly", { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "card1", transactionIds: ["b1"] });
    const cardRows = [...rows, row("c1", "2026-09-05", 4000, "Necessary", { accountId: "card1" })];
    const withCard = C.essentialMonthly({ commitments: [rent, bill], transactions: cardRows, cardAccountIds: new Set(["card1"]) });
    check("5d: a card bill is left out when the card's own spending is in the book (its Necessary spending is counted directly)", [withCard.count, withCard.variable.rows], [1, 4]);
    const noCardRows = C.essentialMonthly({ commitments: [rent, bill], transactions: rows, cardAccountIds: new Set(["card1"]) });
    check("5d: a card with no spending in the book keeps its bill", noCardRows.count, 2);
    check("5d: without transactions the old rule stands", C.essentialMonthly({ commitments: [rent, netflix, unknown] }).monthly, 31650);
    check("5d: a refund (credit) on a Necessary row lowers the average", C.essentialMonthly({ commitments: [], transactions: [row("a", "2026-07-01", 3000, "Necessary"), row("b", "2026-07-05", 1000, "Necessary", { direction: "credit" })], cardAccountIds: new Set() }).variable.monthly, 2000);
  }

  check("months of cover", C.monthsOfCover({ cash: 100000, emergency: 35000, monthly: 45000 }), { months: 3, cash: 100000, emergency: 35000, total: 135000 });
  check("rounded to one decimal", C.monthsOfCover({ cash: 130000, emergency: 0, monthly: 45000 }).months, 2.9);
  check("no essential spend: no figure", C.monthsOfCover({ cash: 100000, emergency: 0, monthly: 0 }), null);
  check("no bank cash and no emergency money: no figure", C.monthsOfCover({ cash: null, emergency: 0, monthly: 45000 }), null);
  check("emergency money alone counts when there is no bank account", C.monthsOfCover({ cash: null, emergency: 90000, monthly: 45000 }).months, 2);
  check("never below zero", C.monthsOfCover({ cash: -50000, emergency: 0, monthly: 45000 }).months, 0);

  check("cushion choices in months, to the nearest thousand", C.cushionChoices(45123), [{ months: 3, amount: 135000 }, { months: 6, amount: 271000 }, { months: 12, amount: 541000 }]);
  check("no choices without a monthly figure", C.cushionChoices(0), []);

  const idx = [{ instrumentKey: "liq1", accountId: "mf1", currentValue: 200000 }, { instrumentKey: "eq1", accountId: "mf1", currentValue: 900000 }, { instrumentKey: "liq2", accountId: "mf2", currentValue: 50000 }];
  const goals = [{ type: "emergency", assignedInstrumentKeys: ["liq1", "liq2", "gone"] }, { type: "shortterm", assignedInstrumentKeys: ["eq1"] }];
  check("only holdings assigned to the Emergency fund goal count; a holding no longer held adds nothing", C.emergencyFromGoals(goals, idx), { total: 250000, byAccount: { mf1: 200000, mf2: 50000 } });
  check("a holding assigned twice counts once", C.emergencyFromGoals([{ type: "emergency", assignedInstrumentKeys: ["liq1"] }, { type: "emergency", assignedInstrumentKeys: ["liq1"] }], idx).total, 200000);
  check("no Emergency fund goal: nothing counts", C.emergencyFromGoals([{ type: "shortterm", assignedInstrumentKeys: ["liq1"] }], idx), { total: 0, byAccount: {} });
  console.log(fail ? fail + " FAILED, " + pass + " passed" : "all " + pass + " passed"); process.exit(fail ? 1 : 0);
})();
