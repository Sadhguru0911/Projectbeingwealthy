/** Tests for library.js. Run: node src/ask/library.test.cjs */
(async () => {
  const K = await import("./packs/index.js"), L = await import("./library.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const tx = (id, date, amt, cat, sub) => ({ id, date, description: "X", merchant: "X", amount: amt, direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, ...(cat === "Expense" ? { necessity: sub === "Rent" ? "Necessary" : "Lifestyle" } : {}), accountId: "bank" });
  const f = { asOf: "2026-10-10", months: 4, cash: 50000, cushion: 0, lastTxnDate: "2026-10-08", aliases: [], accounts: [{ id: "bank", nickname: "HDFC", type: "bank" }],
    transactions: [tx("1", "2026-07-03", 100, "Expense", "Food"), tx("2", "2026-08-03", 100, "Expense", "Food"), tx("3", "2026-09-03", 100, "Expense", "Rent"), tx("4", "2026-10-03", 900, "Income", "Salary")],
    projection: { dailyStates: [{ date: "2026-10-10", balance: 50000 }], events: [] }, commitments: [], profile: { household: null, priorities: [], profileAt: {}, cardAnswers: [] }, knowledge: { items: [] } };
  const cat = K.buildCatalogue(f);
  const lensOf = Object.fromEntries(cat.components.map((c) => [c.id, c.lenses]));
  check("every question names a real component, a lens that component has, and a known period", L.QUESTIONS.filter((q) => !lensOf[q.component] || !lensOf[q.component].includes(q.lens) || (q.period && !cat.periods.find((p) => p.id === q.period))).map((q) => q.id), []);
  check("ids are unique", new Set(L.QUESTIONS.map((q) => q.id)).size, L.QUESTIONS.length);
  const q = (id) => L.QUESTIONS.find((x) => x.id === id);
  check("a category slot must be filled", L.cellOf(q("sp3"), {}, cat), null);
  const c = L.cellOf(q("sp3"), { category: "lifestyle", period: "last_3_months" }, cat);
  check("filled slot becomes a validated cell with the catalogue's spelling", c.cell, { component: "spending", period: "last_3_months", lens: "trend", scope: { category: "Lifestyle" } });
  check("text is filled", L.fillQuestion(q("sp3"), { category: "Lifestyle", period: "last_3_months" }, cat), "How has Lifestyle trended over the last 3 months?");
  check("instant vs AI follows the lens; Decide is AI", [L.questionStatus(q("sp3"), cat).kind, L.questionStatus(q("sp7"), cat).kind, L.questionStatus(q("sp8"), cat).kind], ["instant", "ai", "ai"]);
  check("a component with no data is greyed with the reason", [L.questionStatus(q("gl1"), cat).usable, /Goals/.test(L.questionStatus(q("gl1"), cat).reason)], [false, true]);
  check("a usable one is usable", L.questionStatus(q("in2"), cat).usable, true);
  check("questionsFor groups by component", L.questionsFor("spending").length, 9);
  const R = L.rankQuestions(L.questionsFor("spending"), cat, [{ id: "spend_up", boosts: ["sp7"], reason: "Spending is up 44% on your usual" }]);
  check("ranking: a signalled question comes first with its reason", [R[0].q.id, R[0].reason], ["sp7", "Spending is up 44% on your usual"]);
  check("ranking: without signals, Instant questions come before AI ones", R.slice(1).map((x) => x.q.id).indexOf("sp8") > R.slice(1).map((x) => x.q.id).indexOf("sp1"), true);
  check("ranking: unusable questions go last", L.rankQuestions(L.QUESTIONS, cat, []).slice(-1)[0].q.component === "pr1" ? false : !K.buildCatalogue(f).components.find((c) => c.id === L.rankQuestions(L.QUESTIONS, cat, [])[0].q.component).status.match(/empty/), true);
  const sg = L.signalsOf({ asOf: "2026-10-10", cushion: 0 }, (c) => (c === "spending" ? { data: { latest_vs_average_pct: 44.2 } } : c === "forecast" ? { data: { lowest_point: { balance: -500 } } } : c === "bills" ? { data: { items: [{ next_expected: "2026-10-14" }] } } : null));
  check("signals: spending up, cash tight, bill due", sg.map((x) => x.id), ["spend_up", "cash_tight", "bill_due"]);
  check("signals: a builder that throws gives none", L.signalsOf({ asOf: "2026-10-10" }, () => { throw new Error("x"); }), []);
  check("amount: the question waits for an amount", L.cellOf(q("am1"), {}, cat), null);
  const am = L.cellOf(q("am1"), { amount: "20000" }, cat);
  check("amount: Can I afford is a Decide question on cash plus the forecast", [am.cells.map((x) => x.component + "/" + x.lens), am.voice, L.questionStatus(q("am1"), cat).kind], [["cash/can_i_afford", "forecast/what_is_it"], "decide", "ai"]);
  check("amount: the text carries the rupee amount the person typed", L.fillQuestion(q("am1"), { amount: "20000" }, cat), "Can I afford ₹20,000 now?");
  check("amount: a question whose own component has no data is greyed", [L.cellOf(q("am2"), { amount: 5000 }, cat).cell, L.questionStatus(q("am2"), cat).usable], [null, false]);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
