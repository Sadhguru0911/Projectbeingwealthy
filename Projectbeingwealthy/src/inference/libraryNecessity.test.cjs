/** V5.3e step 2: the necessity, How often and Repeats every on the library entries, and the 17 Nov confidence review (backlog 534, 541). Run: node src/inference/libraryNecessity.test.cjs */
(async () => {
  const assert = require("assert");
  const { callEngine } = require("../../golden/load-engine.cjs");
  const N = await import("./libraryNecessity.js");
  const { MERCHANT_LIBRARY_V4 } = await import("./merchantLibrary.v4.js");
  const { MERCHANT_LIBRARY_ADDITIONS } = await import("./merchantLibrary.additions.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const lib = [...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
  const expense = lib.filter((e) => e.category === "Expense");
  // the hardcoded list the new fields replace (onboardingResult.js COMMITTED_GROUPS as of 17 Nov); kept here so the comparison stays a fact about that day
  const OLD = new Set(["Electricity", "Broadband/Internet", "Insurance Premium", "Education", "EMI & Debt Repayment", "Housing & Maintenance", "Water", "Gas", "DTH/Cable TV"]);

  t("every Expense entry has a necessity; How often and Repeats every use Review's words and may be absent; nothing else has them; no ask-once or usual-pattern field remains", () => {
    assert.strictEqual(expense.length, 166);
    for (const e of expense) {
      assert.ok(N.NECESSITY.includes(e.necessity), e.merchant + " necessity");
      assert.ok(e.frequencyClass === undefined || N.FREQUENCY_CLASSES.includes(e.frequencyClass), e.merchant + " frequencyClass");
      assert.ok(e.frequency === undefined || (e.frequencyClass === "Recurring" && N.FREQUENCIES.includes(e.frequency)), e.merchant + " frequency");
    }
    for (const e of lib) assert.ok(e.usualPattern === undefined && e.askOnce === undefined, e.merchant + " old field");
    for (const e of lib.filter((x) => x.category !== "Expense")) assert.ok(e.necessity === undefined && e.frequencyClass === undefined && e.frequency === undefined, e.merchant);
  });
  t("the counts after the 17 Nov review: 88 Necessary, 78 Lifestyle; 40 Recurring Monthly (plus the extra entries), the rest Recurring with the interval from the dates, Irregular, or nothing expected", () => {
    assert.strictEqual(expense.filter((e) => e.necessity === "Necessary").length, 88);
    assert.strictEqual(expense.filter((e) => e.necessity === "Lifestyle").length, 78);
    const none = expense.filter((e) => e.frequencyClass === undefined).map((e) => e.merchant).sort();
    assert.deepStrictEqual(none, ["BBDaily / DailyNinja", "BYJU'S", "Country Delight", "Coursera", "Physics Wallah", "Unacademy", "Vedantu", "upGrad"]);
  });
  t("control from the entries against the hardcoded list: 10 become Committed, 7 become Flexible, four coaching apps and two daily-delivery wallets depend on the dates", () => {
    const rows = expense.map((e) => ({ e, today: OLD.has(e.group) ? "Committed" : "Flexible", now: N.expectedControl(e) }));
    const n = (a, b) => rows.filter((r) => r.today === a && r.now === b).map((r) => r.e.merchant).sort();
    assert.deepStrictEqual(n("Flexible", "Committed"), ["Airtel (mobile)", "BSNL", "Bank Charges", "Domestic help / maid / cook", "Jio (mobile)", "Piped gas - GAIL", "Piped gas - Indraprastha Gas", "Piped gas - Mahanagar Gas", "Rent", "Vi (Vodafone Idea)"]);
    assert.deepStrictEqual(n("Committed", "Flexible"), ["Coursera", "DTH - Airtel Digital TV", "DTH - Dish TV", "DTH - Sun Direct", "DTH - Tata Play", "Udemy", "upGrad"]);
    assert.deepStrictEqual(n("Flexible", "Depends"), ["BBDaily / DailyNinja", "Country Delight"]);
    assert.deepStrictEqual(n("Committed", "Depends"), ["BYJU'S", "Physics Wallah", "Unacademy", "Vedantu"]);
  });
  t("expectedControl: Necessary and Recurring = Committed, Necessary with nothing expected = Depends, everything else Flexible, a non-Expense or an entry with no necessity = null", () => {
    const e = (necessity, frequencyClass) => ({ category: "Expense", necessity, frequencyClass });
    assert.strictEqual(N.expectedControl(e("Necessary", "Recurring")), "Committed");
    assert.strictEqual(N.expectedControl({ ...e("Necessary", "Recurring"), frequency: "Monthly" }), "Committed");
    assert.strictEqual(N.expectedControl(e("Necessary", undefined)), "Depends");
    assert.strictEqual(N.expectedControl(e("Necessary", "Irregular")), "Flexible");
    assert.strictEqual(N.expectedControl(e("Lifestyle", "Recurring")), "Flexible");
    assert.strictEqual(N.expectedControl({ category: "Transfer", necessity: "Necessary", frequencyClass: "Recurring" }), null);
    assert.strictEqual(N.expectedControl({ category: "Expense" }), null);
    assert.strictEqual(N.expectedControl(null), null);
  });
  t("the entries the matcher reads first (the nine kept in App.jsx) carry the same answers as the reviewed entry beside them, including its confidence", () => {
    const get = (name) => callEngine("findLibraryEntry", [name, "debit", true]);
    const R = ["Recurring", "Monthly"], I = ["Irregular", undefined];
    const want = { "SPENCERS RETAIL": ["Necessary", I, "High"], "TATA POWER": ["Necessary", R, "High"], "EXCITEL": ["Necessary", R, "Medium"], "OLACABS": ["Necessary", I, "Medium"], "NYKAA": ["Lifestyle", I, "High"], "TATA MG": ["Necessary", I, "High"], "CULTFIT": ["Lifestyle", R, "High"], "VISTARA": ["Lifestyle", I, "High"], "BOOKING COM": ["Lifestyle", I, "High"] };
    for (const [name, [nec, [cls, fq], conf]] of Object.entries(want)) { const e = get(name); assert.ok(e, name); assert.deepStrictEqual([e.necessity, e.frequencyClass, e.frequency, e.classificationConfidence], [nec, cls, fq, conf], name); }
  });
  t("spot checks from the review: Netflix Lifestyle and monthly, school fees and insurance Recurring with the interval left to the dates, Swiggy food delivery Lifestyle and Medium, Snabbit Irregular", () => {
    const by = (m) => lib.find((e) => e.merchant === m);
    assert.deepStrictEqual([by("Netflix").necessity, by("Netflix").frequencyClass, by("Netflix").frequency], ["Lifestyle", "Recurring", "Monthly"]);
    assert.deepStrictEqual([by("School fees").necessity, by("School fees").frequencyClass, by("School fees").frequency], ["Necessary", "Recurring", undefined]);
    assert.deepStrictEqual([by("HDFC Life").frequencyClass, by("HDFC Life").frequency], ["Recurring", undefined]);
    assert.deepStrictEqual([by("Swiggy (food delivery)").necessity, by("Swiggy (food delivery)").classificationConfidence], ["Lifestyle", "Medium"]);
    assert.deepStrictEqual([by("Snabbit").frequencyClass, by("Snabbit").frequency], ["Irregular", undefined]);
  });
  t("the 17 Nov confidence review: the doubtful ones are Medium or Low, the sure ones High", () => {
    const c = (m) => lib.find((e) => e.merchant === m).classificationConfidence;
    for (const m of ["LIC", "HDFC Life", "ICICI Prudential Life", "Max Life Insurance", "Indian Oil (IOCL)", "Amazon (general shopping)", "Uber", "Rapido", "InDrive", "Park+", "Swiggy (food delivery)", "NoBroker / NoBrokerhood", "BYJU'S", "Unacademy", "Vedantu", "Home loan EMI", "Self / own-account transfer (generic)", "CRED (Credit Card Payment)"]) assert.strictEqual(c(m), "Medium", m); assert.strictEqual(c("Anytime Fitness"), "Low", "Anytime Fitness"); // set Low by you on 18 Nov (backlog 566)
    assert.strictEqual(c("Rent"), "Low");
    for (const m of ["Electricity - BESCOM (Bangalore)", "Piped gas - GAIL", "DTH - Sun Direct", "Apple Music", "Croma", "Gold's Gym", "Snabbit", "Lenskart", "Urban Company / UrbanClap", "Vishal Mega Mart", "Google One / Google Storage/ Google Play"]) assert.strictEqual(c(m), "High", m);
  });
  t("duplicates retired and merged: one CRED entry, one OneCard entry with Cheq, one coffee entry with 3RD WAVE, no Dunzo-named Rapido row; the generic card entry no longer reads CRED; Home loan EMI has no group", () => {
    const has = (m) => lib.some((e) => e.merchant === m);
    assert.ok(!has("CRED (bill payment app)") && !has("Cheq / OneCard Bill Payment") && !has("Third Wave Coffee / Blue Tokai"));
    assert.strictEqual(lib.filter((e) => e.merchant === "Rapido").length, 1);
    assert.ok(lib.find((e) => e.merchant === "OneCard / Slice / Uni Card Repayment").patterns.includes("CHEQ"));
    assert.ok(lib.find((e) => e.merchant === "CRED (Credit Card Payment)").patterns.includes("CRED CLUB"));
    assert.ok(lib.find((e) => e.merchant.startsWith("Starbucks / Third Wave")).patterns.includes("3RD WAVE"));
    assert.ok(!lib.find((e) => e.merchant === "Credit card bill payment (generic)").patterns.some((p) => p === "CRED" || p === "DREAMPLUG"));
    const h = lib.find((e) => e.merchant === "Home loan EMI"); assert.deepStrictEqual([h.category, h.sub, h.group], ["Transfer", "Debt Payment", null]);
    assert.strictEqual(lib.find((e) => e.merchant === "Adyar Ananda Bhavan").sub, "Personal");
  });

  for (const [n, f] of todo) { await f(); pass++; }
  console.log("libraryNecessity.test.cjs: " + pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
