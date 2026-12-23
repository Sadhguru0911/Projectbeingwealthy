/** Tests for bills.js, profile.js, catalogue.js. Run: node src/ask/packs/catalogue.test.cjs */
(async () => {
  const K = await import("./index.js"); const KS = await import("../../inference/knowledgeStore.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  check("next monthly date: later this month", K.nextMonthlyDate("2026-10-10", 18), "2026-10-18");
  check("next monthly date: already passed, so next month", K.nextMonthlyDate("2026-10-10", 5), "2026-11-05");
  check("next monthly date: on the day itself", K.nextMonthlyDate("2026-10-10", 10), "2026-10-10");
  check("next monthly date: day past month end is clamped", K.nextMonthlyDate("2026-02-10", 31), "2026-02-28");
  check("next monthly date: December rolls the year", K.nextMonthlyDate("2026-12-20", 5), "2027-01-05");

  const tx = (id, date, amt, cat, sub, extra) => ({ id, date, description: "X", merchant: "X", amount: amt, direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, ...(cat === "Expense" ? { necessity: sub === "Rent" ? "Necessary" : "Lifestyle" } : {}), accountId: "bank", ...(extra || {}) });
  const f = { asOf: "2026-10-10", months: 4, cash: 50000, cushion: 0, lastTxnDate: "2026-10-08", goal: null,
    aliases: [{ canonical: "Eating Out", type: "category", variants: ["X"] }],
    accounts: [{ id: "bank", nickname: "HDFC", type: "bank" }, { id: "card", nickname: "SBI Card", type: "creditCard" }],
    transactions: [tx("1", "2026-07-03", 100, "Expense", "Food"), tx("2", "2026-08-03", 100, "Expense", "Food"), tx("3", "2026-09-03", 100, "Expense", "Rent"), tx("4", "2026-10-03", 100, "Income", "Salary")],
    projection: { dailyStates: [{ date: "2026-10-10", balance: 50000 }], events: [] },
    commitments: [
      { key: "rent", name: "Rent", category: "Expense", subCategory2: null, frequency: "Monthly", lastAmount: 20000, lastSeenDate: "2026-10-05", occurrenceCount: 4, pattern: { hasPattern: true, patternType: "dayOfMonth", expectedDay: 5, confidenceTier: "high" } },
      { key: "sbicard", name: "SBI Card", category: "Transfer", frequency: "Monthly", lastAmount: 15000, lastSeenDate: "2026-09-12", occurrenceCount: 3, linkedAccountId: "card", pattern: { hasPattern: true, patternType: "dayOfMonth", expectedDay: 12 } },
      { key: "ins", name: "Insurance", category: "Expense", frequency: "Annual", lastAmount: 12000, lastSeenDate: "2026-03-01", occurrenceCount: 1, pattern: { hasPattern: true, patternType: "dayOfMonth", expectedDay: 1 } },
      { key: "sal", name: "Salary", category: "Income", frequency: "Monthly", lastAmount: 90000, lastSeenDate: "2026-10-01", occurrenceCount: 4, pattern: { hasPattern: false } },
      { key: "sip", name: "SIP", category: "Investment", frequency: "Monthly", lastAmount: 10000, lastSeenDate: "2026-10-02", occurrenceCount: 4, pattern: { hasPattern: true, patternType: "dayOfMonth", expectedDay: 2 } }],
    amountBehaviors: { rent: { amountBehavior: "Fixed", medianAmount: 20000, confidence: "High" }, sbicard: { amountBehavior: "Variable", medianAmount: 14000, confidence: "Medium" }, ins: { amountBehavior: "Not Yet Determined", medianAmount: 12000, confidence: null } },
    profile: { household: { me: true, partner: true, kids: false }, priorities: ["home", "security"], profileAt: { household: Date.UTC(2026, 9, 7) }, householdAnswered: true, cardAnswers: [{ key: "repeat:rent", label: "Yes" }, { key: "swiggy", label: "Food" }] },
    knowledge: null };

  const b = K.billsPack(f), by = Object.fromEntries(b.data.items.map((i) => [i.name, i]));
  check("bills: sorted by monthly equivalent, salary first", b.data.items[0].name, "Salary");
  check("bills: monthly equivalents (annual / 12, card uses the median)", [by.Insurance.monthly_equivalent, by["SBI Card"].monthly_equivalent, by.Rent.monthly_equivalent], [1000, 14000, 20000]);
  check("bills: totals split out, in and investing", [b.data.monthly_out_equivalent, b.data.monthly_income_equivalent, b.data.monthly_investing_equivalent], [35000, 90000, 10000]);
  check("bills: confidence in plain words, and null when unknown", [by.Rent.pattern_confidence, by["SBI Card"].pattern_confidence, by.Insurance.pattern_confidence, by.Insurance.amount_behavior], ["well established", "still learning", null, null]);
  check("bills: next expected only for a monthly item with a day", [by.Rent.next_expected, by["SBI Card"].next_expected, by.Salary.next_expected, by.Insurance.next_expected], ["2026-11-05", "2026-10-12", null, null]);
  check("bills: the card payment is flagged; confirmed_by_you from a repeat answer", [by["SBI Card"].is_card_payment, by.Rent.is_card_payment, by.Rent.confirmed_by_you, by.Insurance.confirmed_by_you], [true, false, true, false]);
  check("bills: the definitions say a card's day is not the due date", /not the bank's due date/.test(b.definitions.is_card_payment), true);
  check("bills: none recognised is stated", K.billsPack({ ...f, commitments: [] }).unavailable, "no repeating items recognised yet");

  const store = KS.emptyStore();
  store.items = { a: { id: "a", type: "credit_card", claim: { title: "Payments to a card with no account" }, evidence: [{ samples: ["SECRET TEXT"] }], inference: { confidence: 0.9 }, resolution: { state: "unresolved" }, priority: { score: 0.9 }, userInteraction: {} },
    b: { id: "b", type: "loan", claim: { title: "x" }, evidence: [], inference: { confidence: 0.4 }, resolution: { state: "dismissed" }, priority: { score: 0.2 }, userInteraction: {} } };
  store.pending = [{ key: "k", name: "Axis Card", rowIds: ["1"] }, { key: "j", name: "Old", declined: true }];
  const pf = K.profilePack({ ...f, knowledge: store });
  check("profile: what the person told the app", pf.data.you_told_me, { household_answered: true, household: ["me", "partner"], priorities: ["home", "security"], age_band: null, retirement_age: null, planning_age: null, earning_until_age: null, income_type: null, tax_filing: null, risk: { if_investments_fall_a_quarter: null, need_money_in: null, style: null, stayed_invested_in_a_fall: null }, explain_style: null, owns_outside_the_app: null, insurance_said: { life: null, health: null }, accounts_marked_locked: 0, accounts_with_emergency_fund_holdings: 0, answered_on: { household: "2026-10-07" } });
  check("profile: review answers counted, repeat answers split out", pf.data.review_answers, { count: 2, repeat_answers: 1 });
  check("profile: open findings counted by kind, dismissed counted, declined pending left out", [pf.data.open_findings.count, pf.data.open_findings.by_kind, pf.data.open_findings.dismissed, pf.data.open_findings.pending_accounts], [1, { credit_card: 1 }, 1, ["Axis Card"]]);
  check("profile: evidence samples are never in the pack", JSON.stringify(pf).includes("SECRET TEXT"), false);
  check("profile: gaps listed (no cushion, no goal)", pf.data.not_known.map((x) => x.what), ["your comfortable cash cushion", "a goal", "your age"]);
  check("profile with nothing stored does not crash", K.profilePack({ ...f, profile: undefined, knowledge: undefined }).data.you_told_me.household, []);

  const cat = K.buildCatalogue(f), st = Object.fromEntries(cat.components.map((c) => [c.id, c.status]));
  check("catalogue: available / empty (no holdings) / available", [st.spending, st.invest, st.profile], ["available", "empty", "available"]);
  check("catalogue: every component is listed with a status", cat.components.length, 14);
  check("catalogue: spending scopes list category names, groups and sources", (({ categories, groups, sources }) => [categories, groups, sources])(cat.components.find((c) => c.id === "spending").scopes), [["Lifestyle", "Necessary"], ["Eating Out"], ["Bank", "Credit card", "Cash withdrawn"]]);
  check("catalogue: thin history is partial with the reason", K.buildCatalogue({ ...f, months: 2 }).components.find((c) => c.id === "spending").why, "only 2 months of history");
  const empty = K.buildCatalogue({ ...f, transactions: [], months: 0, cash: null, projection: null, commitments: [], accounts: [] });
  const es = Object.fromEntries(empty.components.map((c) => [c.id, c]));
  check("catalogue: empty components say why and how to add", [es.spending.status, es.spending.how_to_add, es.cash.status, es.forecast.status, es.bills.status, es.accounts.status], ["empty", "Upload a bank statement", "empty", "empty", "empty", "empty"]);
  check("catalogue: forward periods follow the forecast", [cat.periods.find((p) => p.id === "next_30_days").available, empty.periods.find((p) => p.id === "next_30_days").available], [true, false]);
  check("catalogue: a period with no data says so; a part-covered one says how many months are missing", [cat.periods.find((p) => p.id === "last_12_months").note, empty.periods.find((p) => p.id === "last_3_months").why], ["9 month(s) missing", "no data in this period"]);
  check("catalogue: lenses carry instant / ai", [cat.lenses.find((l) => l.id === "total").kind, cat.lenses.find((l) => l.id === "why_changed").kind, cat.lenses.find((l) => l.id === "can_i_afford").kind], ["instant", "ai", "ai"]);
  check("catalogue holds names and availability only: no amounts", /\d{4,}/.test(JSON.stringify(cat).replace(/20\d\d(-\d\d)?(-\d\d)?/g, "")), false);
  check("buildPackFor reaches the new packs and rejects unknown", [K.buildPackFor("bills", f).component, K.buildPackFor("profile", f).component, K.buildPackFor("nope", f)], ["bills", "profile", null]);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
