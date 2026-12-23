/** Tests for plan.js and instant.js. Run: node src/ask/plan.test.cjs */
(async () => {
  const PL = await import("./plan.js"); const IN = await import("./instant.js"); const K = await import("./packs/index.js"); const A = await import("./askPrompts.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const tx = (id, date, d, amt, cat, sub, extra) => ({ id, date, description: d, merchant: d, amount: amt, direction: cat === "Income" ? "credit" : "debit", category: cat, subCategory: sub, accountId: "bank", ...(cat === "Expense" ? { necessity: sub === "Rent" ? "Necessary" : "Lifestyle" } : {}), ...(extra || {}) });
  const f = { asOf: "2026-10-10", months: 4, cash: 50000, cushion: 20000, lastTxnDate: "2026-10-08", goal: null, aliases: [{ canonical: "Eating Out", type: "category", variants: ["ZOM"] }],
    accounts: [{ id: "bank", nickname: "HDFC", type: "bank" }],
    transactions: [tx("1", "2026-07-03", "ZOM", 4000, "Expense", "Food"), tx("2", "2026-08-03", "ZOM", 5000, "Expense", "Food"), tx("3", "2026-09-03", "ZOM", 9000, "Expense", "Food"), tx("4", "2026-09-05", "RENT", 20000, "Expense", "Rent"), tx("5", "2026-09-01", "SAL", 90000, "Income", "Salary"), tx("6", "2026-10-01", "SAL", 90000, "Income", "Salary")],
    projection: { dailyStates: [{ date: "2026-10-10", balance: 50000 }, { date: "2026-10-20", balance: 15000 }], events: [{ date: "2026-10-18", name: "Rent", amount: -20000 }] }, commitments: [] };
  const cat = K.buildCatalogue(f);
  const P = (cells, extra) => PL.validatePlan({ cells, voice: "explain", ...(extra || {}) }, cat);

  let v = P([{ component: "spending", period: "last_3_months", lens: "trend", category: "lifestyle" }]);
  check("valid cell kept; scope canonicalised to the catalogue's spelling", v.cells, [{ component: "spending", period: "last_3_months", lens: "trend", scope: { category: "Lifestyle" } }]);
  v = P([{ component: "spending", period: "last_3_months", lens: "trend", category: "Yachts" }]);
  check("a scope the person does not have is ignored and noted", [v.cells[0].scope, v.notes[0]], [null, "Ignored the category \"Yachts\": not one you have."]);
  v = P([{ component: "invest", period: "last_3_months", lens: "trend" }, { component: "debt", lens: "what_is_it" }]);
  check("a component with no data is not used and is reported with a reason", [v.cells.length, v.unavailable.map((u) => [u.component, u.status])], [0, [["invest", "empty"], ["debt", "empty"]]]);
  v = PL.validatePlan({ cells: [{ component: "cash", lens: "what_is_it" }], voice: "explain" }, K.buildCatalogue({ ...f, cash: null }));
  check("an empty component says how to add it", [v.unavailable[0].status, v.unavailable[0].how_to_add], ["empty", "Upload a bank statement that shows a balance"]);
  v = P([{ component: "nonsense", lens: "x" }]);
  check("an unknown component is ignored", [v.cells.length, v.notes[0]], [0, "Ignored an unknown component: nonsense"]);
  v = P([{ component: "spending", period: "next_30_days", lens: "trend" }]);
  check("a forward period on spending is replaced by a backward default", v.cells[0].period, "last_3_months");
  v = P([{ component: "forecast", period: "last_3_months", lens: "what_is_it" }]);
  check("forecast always gets a forward period", v.cells[0].period, "next_90_days");
  v = P([{ component: "spending", period: "last_3_months", lens: "can_i_afford" }]);
  check("a lens the component does not have is replaced and noted", [v.cells[0].lens, v.notes.length], ["total", 1]);
  v = P([{ component: "spending", lens: "total" }, { component: "spending", lens: "total" }]);
  check("duplicates are dropped", v.cells.length, 1);
  v = P(["spending", "income", "savings", "cash"].map((component) => ({ component, lens: "total" })).map((c) => (c.component === "cash" ? { component: "cash", lens: "what_is_it" } : c)));
  check("at most 3 cells", v.cells.length, 3);
  check("needs_user and voice pass through; unknown voice is explain", [P([], { needs_user: "Say more" }).needsUser, PL.validatePlan({ cells: [], voice: "shout" }, cat).voice, P([], { voice: "decide" }).voice], ["Say more", "explain", "decide"]);

  check("kind: instant lenses only", PL.kindOf([{ lens: "total" }, { lens: "trend" }], "explain", cat), "instant");
  check("kind: an AI lens makes it explain", PL.kindOf([{ lens: "total" }, { lens: "why_changed" }], "explain", cat), "explain");
  check("kind: decide voice is never instant", PL.kindOf([{ lens: "total" }], "decide", cat), "decide");
  check("kind: what-if is decide", PL.kindOf([{ lens: "what_if" }], "explain", cat), "decide");
  check("cell label", PL.cellLabel({ component: "spending", period: "last_3_months", scope: { category: "Lifestyle" } }, cat), "Spending · Lifestyle · Last 3 months");

  const nm = PL.validateNeedMore([{ component: "spending", category: "Lifestyle", lens: "biggest_items", reason: "want merchants" }, { component: "invest", reason: "x" }], cat, [{ component: "spending", period: "last_3_months", lens: "trend", scope: { category: "Lifestyle" } }]);
  check("need_more: only usable cells, with the reason", nm.map((c) => [c.component, c.lens, c.reason]), [["spending", "biggest_items", "want merchants"]]);
  check("need_more: nothing new when already used", PL.validateNeedMore([{ component: "spending", category: "Lifestyle", lens: "trend", period: "last_3_months", reason: "r" }], cat, [{ component: "spending", period: "last_3_months", lens: "trend", scope: { category: "Lifestyle" } }]), []);
  check("need_more: not a list gives nothing", PL.validateNeedMore(null, cat, []), []);

  const prompt = PL.planPrompt("is my income steady?", cat, "2026-10-10");
  check("plan prompt: question, date and catalogue only; no money amounts", [prompt.includes("is my income steady?"), prompt.includes("Today: 2026-10-10"), /\d{4,}/.test(prompt.replace(/20\d\d(-\d\d)?(-\d\d)?/g, ""))], [true, true, false]);
  check("plan schema requires cells and voice", PL.PLAN_SCHEMA.required, ["cells", "voice"]);
  check("withNeedMore adds the field and keeps the rest", [!!PL.withNeedMore({ type: "OBJECT", properties: { a: { type: "STRING" } } }).properties.need_more, !!PL.withNeedMore({ type: "OBJECT", properties: { a: { type: "STRING" } } }).properties.a], [true, true]);
  const ap = A.buildPersonaPrompt("analyst", "Q?", { packs: [] }, null, PL.catalogueForPrompt(cat));
  check("answer prompt carries the catalogue and the need_more rule", [ap.includes("CATALOGUE"), ap.includes("need_more")], [true, true]);
  check("without a catalogue the prompt is unchanged", A.buildPersonaPrompt("analyst", "Q?", { a: 1 }, null).includes("CATALOGUE"), false);

  const ia = (cell, comp) => IN.instantAnswer(cell, K.buildPackFor(comp || cell.component, f, cell.period, cell.scope));
  let r = ia({ component: "spending", period: "last_3_months", lens: "total", scope: { category: "Lifestyle" } });
  check("instant spending total with scope in the title", [r.title, r.lines[0]], ["Spending (Lifestyle), Last 3 months (Jul–Sep 2026)", "Total: ₹18,000"]);
  r = ia({ component: "spending", period: "last_3_months", lens: "trend", scope: { category: "Lifestyle" } });
  check("instant trend lists months, average and change", [r.lines.slice(0, 3), r.lines[3], r.lines[4]], [["Jul 2026: ₹4,000", "Aug 2026: ₹5,000", "Sep 2026: ₹9,000"], "Average per month: ₹6,000", "Latest month vs the earlier average: +100%."]);
  r = ia({ component: "spending", period: "last_6_months", lens: "total" });
  check("a missing month is stated, not zero", r.lines.some((l) => l.startsWith("No data for: Apr 2026")), true);
  r = ia({ component: "spending", period: "last_3_months", lens: "biggest_items" });
  check("biggest items: categories first, then groups and the not-counted and checked lines", [r.lines[0], r.lines.some((l) => /^Checked:/.test(l))], ["By necessity: Necessary ₹20,000 (52.6%), Lifestyle ₹18,000 (47.4%)", true]);
  r = ia({ component: "cash", period: null, lens: "what_is_it" });
  check("instant cash", r.lines.slice(0, 2), ["Cash in the bank: ₹50,000", "Your cushion: ₹20,000 (₹30,000 above)"]);
  r = ia({ component: "forecast", period: "next_30_days", lens: "what_is_it" });
  check("instant forecast", r.lines.slice(0, 2), ["Lowest point: ₹15,000 on 20 Oct 2026", "Balance at the end of the window: ₹15,000"]);
  r = ia({ component: "income", period: "last_3_months", lens: "trend" });
  check("instant income trend", r.lines[0], "Jul 2026: ₹0");
  check("unavailable pack: honest, not explainable", IN.instantAnswer({ lens: "x" }, { unavailable: "needs 3 months", component: "forecast" }).explainable, false);
  console.log(pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
