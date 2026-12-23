/** Tests for the long-term outlook (backlog #184). Run: node src/projection/projection.test.cjs */
(async () => {
  const L = await import("./longTerm.js"), I = await import("./inputs.js"), K = await import("../ask/packs/projection.js"), C = await import("../ask/packs/catalogue.js"), N = await import("../ask/instant.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const zero = { growth: { low: 0, base: 0, high: 0 }, emergency: { low: 0, base: 0, high: 0 }, stress: { growth: 0, emergency: 0 } };
  const P = (o) => L.projectLongTerm({ age: 40, planningAge: 42, inflation: 0, incomeMonthly: 0, spendMonthly: 100, taxMonthly: 0, buckets: [{ id: "g", value: 10000, kind: "growth" }], returns: { growth: { low: 10, base: 10, high: 10 }, emergency: { low: 0, base: 0, high: 0 }, stress: { growth: 10, emergency: 0 } }, ...o });

  // engine, hand-worked
  let r = P({});
  check("two years, 10 percent growth, 1200 a year out: 10000 -> 8800 -> 9680 -> 8480 -> 9328", r.scenarios.base.at_planning_age.year_end_total, 9328);
  check("it lasts", [r.scenarios.base.lasts_to_planning_age, r.scenarios.base.depletion_age], [true, null]);
  r = P({ buckets: [{ id: "g", value: 2000, kind: "growth" }], returns: zero });
  check("runs out in the second year (800 left, 1200 needed)", [r.scenarios.base.lasts_to_planning_age, r.scenarios.base.depletion_age, r.scenarios.base.unfunded_total], [false, 41, 400]);
  r = P({ planningAge: 43, inflation: 10, buckets: [{ id: "g", value: 100000, kind: "growth" }], returns: zero });
  check("inflation: outflow is 1200, 1320, 1452", r.scenarios.base.rows.map((x) => x.outflow_that_year), [1200, 1320, 1452]);
  check("in today's money is the total divided by inflation so far", r.scenarios.base.rows[0].in_todays_money, Math.round((100000 - 1200) / 1.1));
  r = P({ planningAge: 43, incomeMonthly: 100, incomeStopAge: 41, buckets: [{ id: "g", value: 5000, kind: "growth" }], returns: zero });
  check("income covers spending until the stop age, then money is drawn", r.scenarios.base.rows.map((x) => [x.age, x.income_that_year, x.year_end_total]), [[41, 1200, 5000], [42, 0, 3800], [43, 0, 2600]]);
  r = P({ incomeMonthly: 300, buckets: [{ id: "g", value: 1000, kind: "growth" }], returns: zero });
  check("a surplus is added to the growth pot", r.scenarios.base.at_planning_age.year_end_total, 1000 + 2400 * 2);
  r = P({ planningAge: 43, buckets: [{ id: "c", value: 2400, kind: "cash" }, { id: "n", value: 5000, kind: "growth", lockedUntilAge: 42 }], returns: zero });
  check("locked money joins at its unlock age and covers later years", [r.scenarios.base.lasts_to_planning_age, r.scenarios.base.rows.map((x) => x.locked)], [true, [5000, 5000, 0]]);
  r = P({ planningAge: 43, buckets: [{ id: "c", value: 1200, kind: "cash" }, { id: "n", value: 5000, kind: "growth", lockedUntilAge: 42 }], returns: zero });
  check("locked money does not rescue a year before it opens: shortfall at 41 is reported", [r.scenarios.base.lasts_to_planning_age, r.scenarios.base.depletion_age], [false, 41]);
  r = P({ retirementAge: 41, retirementSpendRatio: 0.5, planningAge: 43, buckets: [{ id: "g", value: 5000, kind: "growth" }], returns: zero });
  check("spending can step down from retirement age", r.scenarios.base.rows.map((x) => x.outflow_that_year), [1200, 600, 600]);
  check("wealth at retirement is the year-end total at that age", r.scenarios.base.at_retirement.year_end_total, 3800);
  check("emergency money grows at the emergency rate, growth money at the growth rate", (() => { const x = L.projectLongTerm({ age: 40, planningAge: 41, inflation: 0, spendMonthly: 1, buckets: [{ value: 1000, kind: "growth" }, { value: 1000, kind: "emergency" }], returns: { growth: { low: 12, base: 12, high: 12 }, emergency: { low: 5, base: 5, high: 5 }, stress: { growth: 12, emergency: 5 } } }); return x.scenarios.base.rows[0].year_end_total; })(), Math.round((1000 - 12) * 1.12 + 1000 * 1.05));
  check("a shortfall draws growth money first, emergency last", (() => { const x = L.projectLongTerm({ age: 40, planningAge: 41, inflation: 0, spendMonthly: 100, buckets: [{ value: 500, kind: "growth" }, { value: 5000, kind: "emergency" }], returns: zero }); return [x.scenarios.base.rows[0].spendable]; })(), [4300]);
  check("stress case uses its own lower returns", (() => { const x = P({ returns: { growth: { low: 10, base: 10, high: 10 }, emergency: { low: 0, base: 0, high: 0 }, stress: { growth: 0, emergency: 0 } } }); return [x.scenarios.base.at_planning_age.year_end_total, x.scenarios.stress.at_planning_age.year_end_total]; })(), [9328, 7600]);
  check("missing age is reported, not guessed", L.projectLongTerm({ spendMonthly: 1, buckets: [{ value: 5, kind: "cash" }] }).missing, ["age"]);
  check("no assets", L.projectLongTerm({ age: 40, spendMonthly: 1, buckets: [] }).missing, ["assets"]);
  check("withdrawal rate at the start", (() => { const x = P({ spendMonthly: 1000, buckets: [{ value: 600000, kind: "growth" }] }); return [x.start.yearly_gap_today, x.start.withdrawal_rate_percent]; })(), [12000, 2]);

  // inputs from facts
  let n = 0; const tx = (date, amt, cat, sub, dir, extra) => ({ id: "t" + ++n, date, description: "X", merchant: "M" + n, amount: amt, direction: dir || (cat === "Income" ? "credit" : "debit"), category: cat, subCategory: sub, accountId: "bank", ...(extra || {}) });
  const transactions = [];
  ["2026-07", "2026-08", "2026-09"].forEach((m) => { transactions.push(tx(m + "-01", 100000, "Income", "Salary"), tx(m + "-05", 50000, "Expense", "Household")); });
  transactions.push(tx("2026-08-20", 30000, "Transfer", "External", "debit", { merchant: "IB ETAX TIN", description: "IB ETAX TIN NSDL" }));
  const accounts = [{ id: "bank", type: "bank", nickname: "HDFC" }, { id: "nps", type: "mutualFund", nickname: "Protean", institution: "Protean" }, { id: "ulip", type: "mutualFund", nickname: "Tata AIA", institution: "Tata AIA Life Insurance" }, { id: "mf", type: "mutualFund", nickname: "Groww", institution: "Groww" }];
  const holdings = [{ id: "nps", account: "Protean", institution: "Protean", names: [], current: 1000000 }, { id: "ulip", account: "Tata AIA", institution: "Tata AIA Life Insurance", names: [], current: 2000000 }, { id: "mf", account: "Groww", institution: "Groww", names: ["Parag Parikh Flexi Cap"], current: 5000000 }];
  const qa = (a) => ({ profileQA: { answers: a, state: {} } });
  const ageAns = { P01: { value: { dob: "1985-01-01" }, source: "asked", at: "2026-10-01T00:00:00Z" }, P02: { value: { age: 60 } } };
  const f = (a) => ({ asOf: "2026-10-11", months: 3, firstMonth: "2026-07", lastMonth: "2026-09", cash: 200000, cushion: 0, lastTxnDate: "2026-09-30", aliases: [], accounts, transactions, projection: { dailyStates: [], events: [] }, commitments: [], holdings, netWorth: { bankTotal: 200000, otherInvestmentsValue: 400000 }, profile: qa(a), knowledge: { items: [] } });
  let inp = I.projectionInputs(f(ageAns));
  check("age and retirement age come from the profile", [inp.age, inp.retirementAge], [41, 60]);
  check("income and spending are the monthly averages; tax is learned from the tax payments", [inp.incomeMonthly, inp.spendMonthly, inp.taxMonthly], [100000, 50000, 10000]);
  check("NPS is locked until 60; the ULIP with no lock-in end is counted as available and flagged; the fund is growth money", inp.buckets.map((b) => [b.id, b.kind, b.lockedUntilAge || null]), [["cash", "cash", null], ["nps", "growth", 60], ["ulip", "growth", null], ["mf", "growth", null]]);
  check("the ULIP is flagged for confirmation, other assets are left out and said so", [inp.toConfirm, inp.notes.some((x) => /Left out/.test(x))], [["Tata AIA lock-in end"], true]);
  inp = I.projectionInputs({ ...f({ ...ageAns, "P21:ulip": { value: { untilAge: 45 } } }), emergencyByAccount: { mf: 2500000 } });
  check("a confirmed ULIP lock-in age is used; the part of a fund assigned to the Emergency fund goal is split off as emergency money", inp.buckets.map((b) => [b.id, b.kind, b.value, b.lockedUntilAge || null]).filter((x) => x[0] !== "cash" && x[0] !== "nps"), [["ulip", "growth", 2000000, 45], ["mf:e", "emergency", 2500000, null], ["mf", "growth", 2500000, null]]);
  check("a lock-in given as a date becomes an age", I.projectionInputs(f({ ...ageAns, "P21:ulip": { value: { untilDate: "2031-10-11" } } })).buckets.find((b) => b.id === "ulip").lockedUntilAge, 46);

  // pack
  const pk = K.projectionPack(f({}));
  check("no age: unavailable with the reason", pk.unavailable, "your age is not known yet (answer the age question on Home)");
  const pack = K.projectionPack(f(ageAns));
  check("pack has the four cases and the assumptions", [Object.keys(pack.data).filter((k) => ["base", "low", "high", "stress", "assumptions", "start", "checkpoints_base"].includes(k)).sort(), pack.data.assumptions.inflation_percent], [["assumptions", "base", "checkpoints_base", "high", "low", "start", "stress"], 8]);
  check("start: spendable assets are cash plus what is not locked", [pack.data.start.spendable_assets, pack.data.start.locked_assets], [200000 + 2000000 + 5000000, 1000000]);
  const ins = N.instantAnswer({ component: "projection", lens: "what_is_it" }, pack);
  check("instant text leads with the answer and states the assumptions", [/^On the base case your money (lasts beyond age 90|runs out at age \d+)\./.test(ins.lines[0]), ins.lines.some((l) => /^Assumed: 8% inflation/.test(l))], [true, true]);
  check("trend lists ages", N.instantAnswer({ component: "projection", lens: "trend" }, pack).lines[0].startsWith("Age "), true);
  const cat = C.buildCatalogue(f(ageAns)).components.find((c) => c.id === "projection");
  check("the catalogue lists it as available once age is known", cat && cat.status, "available");
  check("and as empty without age", C.buildCatalogue(f({})).components.find((c) => c.id === "projection").status, "empty");
  console.log(fail ? fail + " FAILED, " + pass + " passed" : "ALL " + pass + " PASSED"); process.exit(fail ? 1 : 0);
})();
