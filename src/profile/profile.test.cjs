/** Tests for profile questions and pacing (backlog #189, #190). Run: node src/profile/profile.test.cjs */
(async () => {
  const Q = await import("./questions.js"), P = await import("./pacing.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const acc = (id, type, nickname, extra) => ({ id, type, nickname, ...(extra || {}) });
  const base = { asOf: "2026-10-11", months: 3, answers: {}, goals: [], accounts: [], holdingNames: {}, accountValue: {} };
  const withAns = (a, c) => ({ ...base, ...(c || {}), answers: a });
  const dob = (d) => ({ P01: { value: { dob: d }, source: "asked", at: "2026-10-01T00:00:00Z" } });

  // age
  check("age from date of birth, birthday not yet reached", Q.ageOf(withAns(dob("1985-12-01"))), 40);
  check("age from date of birth, birthday passed", Q.ageOf(withAns(dob("1985-10-11"))), 41);
  check("age given as a number is moved forward by the years since", Q.ageOf(withAns({ P01: { value: { age: 40 }, at: "2024-10-10T00:00:00Z" } })), 42);
  check("no answer, no age", Q.ageOf(base), null);

  // P01 / P02
  check("P01 is not asked before a first result exists", Q.isDue("P01", { ...base, months: 0 }, null), false);
  check("P01 due with a month of data", Q.isDue("P01", base, null), true);
  check("P01 not due once answered", Q.isDue("P01", withAns(dob("1985-01-01")), null), false);
  check("P02 waits for age", Q.isDue("P02", base, null), false);
  check("P02 due once age is known", Q.isDue("P02", withAns(dob("1985-01-01")), null), true);
  check("P02 suggests 60 but does not fill it", Q.learn("P02", base, null).input.suggestion, 60);

  // P13
  const noGoal = (d, extra) => withAns({ ...dob(d), ...(extra || {}) });
  check("P13 at 41 with no retirement goal", Q.isDue("P13", noGoal("1985-01-01"), null), true);
  check("P13 not at 30 with retirement 30 years away", Q.isDue("P13", noGoal("1996-01-01", { P02: { value: { age: 60 } } }), null), false);
  check("P13 at 36 with retirement at 60 (24 years away): whichever comes first", Q.isDue("P13", noGoal("1990-01-01", { P02: { value: { age: 60 } } }), null), true);
  check("P13 not when a retirement goal exists", Q.isDue("P13", { ...noGoal("1985-01-01"), goals: [{ type: "retirement" }] }, null), false);
  check("P13 not at 41 if age unknown", Q.isDue("P13", base, null), false);

  // account kinds
  check("NPS by holding name", Q.lockKind(acc("a", "mutualFund", "Pension"), ["HDFC Pension Fund NPS Tier I"]), "nps");
  check("ULIP by nickname", Q.lockKind(acc("a", "mutualFund", "Max Life ULIP"), []), "ulip");
  check("Protean is the NPS record keeper", Q.lockKind(acc("a", "mutualFund", "Protean"), []), "nps");
  check("an insurer's holdings are a ULIP", Q.lockKind(acc("a", "mutualFund", "Tata AIA"), []), "ulip");
  check("a mutual fund house with 'Sun Life' in its name is not a ULIP", Q.lockKind(acc("a", "mutualFund", "Aditya Birla Sun Life AMC"), ["ABSL Flexi Cap"]), "regular");
  check("an arbitrage fund is treated as emergency-style money", Q.lockKind(acc("a", "mutualFund", "Axis"), ["Axis Arbitrage Fund"]), "liquid");
  check("PPF by nickname", Q.lockKind(acc("a", "otherInvestment", "SBI PPF"), []), "ppf");
  check("liquid funds only", Q.lockKind(acc("a", "mutualFund", "Zerodha"), ["Axis Liquid Fund", "HDFC Overnight Fund"]), "liquid");
  check("ordinary mutual fund account", Q.lockKind(acc("a", "mutualFund", "Zerodha"), ["Axis Liquid Fund", "Parag Parikh Flexi Cap"]), "regular");
  check("demat is regular", Q.lockKind(acc("a", "demat", "Zerodha"), ["INFY"]), "regular");
  check("gold or property is other", Q.lockKind(acc("a", "otherInvestment", "Gold"), []), "other");

  // P20 / P21
  const accts = [acc("nps", "mutualFund", "NPS Tier I"), acc("ulip", "mutualFund", "Max Life ULIP"), acc("ppf", "otherInvestment", "SBI PPF"), acc("mf", "mutualFund", "Zerodha"), acc("liq", "mutualFund", "Liquid", {}), acc("gold", "otherInvestment", "Gold coins")];
  const hold = { liq: ["Axis Liquid Fund"] };
  const c = { ...base, accounts: accts, holdingNames: hold };
  check("P20 for NPS is known: locked, no card", [Q.effective("P20", c, "nps").value.access, Q.learn("P20", c, "nps").form], ["locked", "known"]);
  check("P20 for ordinary funds is known: any time", Q.effective("P20", c, "mf").value.access, "anytime");
  check("P20 is asked for gold", [Q.isDue("P20", c, "gold"), Q.learn("P20", c, "gold").form], [true, "ask"]);
  check("P20 is not asked for NPS", Q.isDue("P20", c, "nps"), false);
  check("P21 NPS is a confirmation of age 60", [Q.isDue("P21", c, "nps"), Q.learn("P21", c, "nps").form, Q.learn("P21", c, "nps").suggestion], [true, "confirm", { untilAge: 60 }]);
  check("P21 ULIP asks for a date or age", [Q.isDue("P21", c, "ulip"), Q.learn("P21", c, "ulip").input.type], [true, "dateOrAge"]);
  check("P21 PPF asks for the year opened", Q.learn("P21", c, "ppf").input.type, "year");
  check("P21 not asked for ordinary funds", Q.isDue("P21", c, "mf"), false);
  check("P21 is asked for gold once the person says it is locked", Q.isDue("P21", withAns({ "P20:gold": { value: { access: "locked" } } }, { accounts: accts, holdingNames: hold }), "gold"), true);
  check("P22 was retired: not in the question order, not asked, nothing to learn", [Q.ORDER.includes("P22"), Q.isDue("P22", c, "liq"), Q.learn("P22", c, "liq").form], [false, false, "known"]);

  // pacing
  const ids = (r) => r.map((x) => x.k);
  let qa = P.emptyProfileStore();
  check("nothing before a first result", ids(P.pickQuestions({ ...c, months: 0 }, qa)), []);
  check("two at a time: age first (blocked-by), then the next", ids(P.pickQuestions(c, qa)).slice(0, 1), ["P01"]);
  check("at most two", P.pickQuestions(c, qa).length <= 2, true);
  check("no slots, no questions", P.pickQuestions(c, qa, { slots: 0 }), []);
  check("one slot left gives one", P.pickQuestions(c, qa, { slots: 1 }).length, 1);
  qa = P.recordAnswer(qa, "P01", { dob: "1985-01-01" }, "asked", "2026-10-11T08:00:00Z");
  let pick = P.pickQuestions(c, qa);
  check("after age: tier A (retirement age) before tier B", ids(pick)[0], "P02");
  check("scores follow the tiers", pick.map((x) => x.score), [0.7, 0.55]);
  check("answered questions never return", ids(P.pickQuestions(c, qa, { slots: 20 })).includes("P01"), false);
  // skip cooldowns
  let s = P.skip(qa, "P02", "2026-10-11T08:00:00Z");
  check("a skipped question is gone for now", ids(P.pickQuestions(c, s, { slots: 20 })).includes("P02"), false);
  check("still gone after 13 days", ids(P.pickQuestions({ ...c, asOf: "2026-10-24" }, s, { slots: 20 })).includes("P02"), false);
  check("back after 14 days", ids(P.pickQuestions({ ...c, asOf: "2026-10-26" }, s, { slots: 20 })).includes("P02"), true);
  let s2 = P.skip(s, "P02", "2026-10-26T08:00:00Z");
  check("second skip waits 45 days", [ids(P.pickQuestions({ ...c, asOf: "2026-12-05" }, s2, { slots: 20 })).includes("P02"), ids(P.pickQuestions({ ...c, asOf: "2026-12-11" }, s2, { slots: 20 })).includes("P02")], [false, true]);
  let s3 = P.skip(s2, "P02", "2026-12-11T08:00:00Z");
  check("third skip does not park it: it returns after another 45 days (0.9.12.0)", [ids(P.pickQuestions({ ...c, asOf: "2027-01-20" }, s3, { slots: 20 })).includes("P02"), ids(P.pickQuestions({ ...c, asOf: "2027-01-30" }, s3, { slots: 20 })).includes("P02")], [false, true]);
  check("never is final", ids(P.pickQuestions({ ...c, asOf: "2030-01-01" }, P.never(qa, "P02"), { slots: 20 })).includes("P02"), false);
  check("a short pause does not count as a skip", [P.snooze(qa, "P13", "2026-10-11T08:00:00Z", 3).state.P13.skips, ids(P.pickQuestions({ ...c, asOf: "2026-10-13" }, P.snooze(qa, "P13", "2026-10-11T08:00:00Z", 3), { slots: 20 })).includes("P13"), ids(P.pickQuestions({ ...c, asOf: "2026-10-15" }, P.snooze(qa, "P13", "2026-10-11T08:00:00Z", 3), { slots: 20 })).includes("P13")], [undefined, false, true]);
  // within a tier the bigger account comes first
  const c2 = { ...c, accountValue: { ulip: 100, ppf: 900 } };
  const t = P.pickQuestions(c2, qa, { slots: 20 }).filter((x) => x.id === "P21").map((x) => x.subject);
  check("bigger account first within a tier", t.indexOf("ppf") < t.indexOf("ulip"), true);
  check("an answer for one account does not remove the other", ids(P.pickQuestions(c2, P.recordAnswer(qa, "P21:ppf", { openedYear: 2018 }, "asked", "2026-10-11T08:00:00Z"), { slots: 20 })).filter((k) => k.startsWith("P21")).sort(), ["P21:nps", "P21:ulip"]);
  check("recording an answer clears its pause", P.recordAnswer(s, "P02", { age: 60 }, "asked", "2026-10-12T00:00:00Z").state.P02, undefined);

  // #253: a policy that prints the person's age writes it to the profile as P01 (source policy) when saved; ageOf reads only the profile
  const fromPol = (age, at, extra) => ({ ...base, asOf: "2026-10-15", answers: { P01: { value: { age }, source: "policy", at: at + "T00:00:00.000Z" }, ...(extra || {}) } });
  check("age saved from a policy: 48 on 31 Mar 2026 is 48 on 15 Oct 2026", Q.ageOf(fromPol(48, "2026-03-31")), 48);
  check("it moves forward by whole years since that date", Q.ageOf({ ...fromPol(48, "2026-03-31"), asOf: "2028-04-01" }), 50);
  check("an account with a policy and no saved age gives no age (nothing is read through)", Q.ageOf({ ...base, accounts: [{ id: "i", type: "insurance", policy: { lists: { people: [{ personId: "me", role: "policyholder" }] } } }] }), null);
  check("the age question is not asked once the policy has given the age", Q.isDue("P01", { ...fromPol(48, "2026-03-31") }), false);
  check("the retirement question follows once the age is known", Q.isDue("P02", fromPol(48, "2026-03-31")), true);
  check("what the person said comes first", Q.ageOf({ ...base, asOf: "2026-10-15", answers: { P01: { value: { dob: "1990-01-01" }, source: "asked", at: "2026-10-01T00:00:00Z" } } }), 36);


  // 15 Oct 2026: the rest of the questionnaire that needs no new reading of statements (PROFILE_QUESTIONS.md v3/v4)
  const ans = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { value: v, source: "asked", at: "2026-10-01T00:00:00Z" }]));
  const ctx2 = (o) => ({ ...base, asOf: "2026-10-15", months: 3, ...o });
  const hh = (rel, extra) => ({ ["F:h-" + rel]: { value: { relation: rel, name: null, age: null, placeholder: true, from: null, confirmed: true }, source: "asked", at: "2026-10-01T00:00:00Z" }, ...(extra || {}) });
  check("planning age and earning age follow the retirement age", [Q.isDue("P03", ctx2({ answers: ans({ P01: { age: 40 } }) })), Q.isDue("P03", ctx2({ answers: ans({ P01: { age: 40 }, P02: { age: 60 } }) })), Q.isDue("P06", ctx2({ answers: ans({ P01: { age: 40 }, P02: { age: 60 } }) }))], [false, true, true]);
  check("income type and tax filing wait for two months of data", [Q.isDue("P05", ctx2({ months: 1 })), Q.isDue("P05", ctx2({ months: 2 })), Q.isDue("P45", ctx2({ months: 2 }))], [false, true, true]);
  check("the education offer needs children in the household and no education goal", [Q.isDue("P14", ctx2({})), Q.isDue("P14", ctx2({ answers: hh("children") })), Q.isDue("P14", ctx2({ answers: hh("children"), goals: [{ type: "education" }] }))], [false, true, false]);
  const inv = [{ id: "mf1", type: "mutualFund", nickname: "Funds" }];
  check("the risk questions wait for an investment account; the past-fall question for two months", [Q.isDue("P30", ctx2({})), Q.isDue("P30", ctx2({ accounts: inv })), Q.isDue("P31", ctx2({ accounts: inv })), Q.isDue("P32", ctx2({ accounts: inv })), Q.isDue("P35", ctx2({ accounts: inv, months: 1 })), Q.isDue("P35", ctx2({ accounts: inv }))], [false, true, true, true, false, true]);
  const pol = (group) => ({ id: "ins", type: "insurance", policy: { fields: { group: { value: group } } } });
  check("cover questions need dependants and are not asked when a saved policy answers them", [Q.isDue("P41", ctx2({})), Q.isDue("P41", ctx2({ answers: hh("partner") })), Q.isDue("P41", ctx2({ answers: hh("partner"), accounts: [pol("life")] })), Q.isDue("P42", ctx2({ answers: hh("partner"), accounts: [pol("life")] })), Q.isDue("P42", ctx2({ answers: hh("partner"), accounts: [pol("health")] }))], [false, true, false, true, false]);
  check("every new question has a plain title, a why line, and at most five options (six for income type)", ["P03", "P05", "P06", "P14", "P30", "P31", "P32", "P35", "P41", "P42", "P45"].every((id) => { const f = Q.learn(id, ctx2({}), null); return f.form === "ask" && f.title && f.why && (!f.input.options || f.input.options.length <= (id === "P05" ? 6 : 5)); }), true); // P05 has six options in the agreed wording (v3 change 6)
  check("a person who has answered is not asked again", Q.isDue("P05", ctx2({ answers: ans({ P05: { choice: "fixed" } }) })), false);


  // P23, P24, P34, P43, P43e, P44, P50 (data we already hold; v3 wording)
  const debt = [{ id: "ln1", type: "debt", nickname: "Home loan" }], card = [{ id: "cc1", type: "creditCard", nickname: "HDFC card" }];
  const goals1 = [{ id: "g1", type: "education", name: "Education" }];
  check("money-for-a-goal is asked per investment account with value, only when a goal exists, and lists the goals", [Q.isDue("P23", ctx2({ accounts: inv, accountValue: { mf1: 5 } }), "mf1"), Q.isDue("P23", ctx2({ accounts: inv, accountValue: { mf1: 5 }, goals: goals1 }), "mf1"), Q.learn("P23", ctx2({ accounts: inv, goals: goals1 }), "mf1").input.options.map((o) => o.label)], [false, true, ["Education", "Nothing in particular"]]);
  check("other assets: asked after two months when the app has no other-assets account", [Q.isDue("P24", ctx2({ months: 1 })), Q.isDue("P24", ctx2({})), Q.isDue("P24", ctx2({ accounts: [{ id: "x", type: "otherInvestment" }] }))], [false, true, false]);
  check("one big holding: only above a quarter of market assets, and asked for that holding", [Q.isDue("P34", ctx2({ topHolding: { key: "A", name: "A", pct: 25 } }), "A"), Q.isDue("P34", ctx2({ topHolding: { key: "A", name: "A", pct: 31 } }), "A"), Q.learn("P34", ctx2({ topHolding: { key: "A", name: "Alpha Ltd", pct: 31.4 } }), "A").title], [false, true, "Alpha Ltd is 31% of your investments. How do you feel about that?"]);
  check("loan: the rate question is asked per loan and quotes the schedule; the end year is asked only without a schedule", [Q.isDue("P43", ctx2({ accounts: debt }), "ln1"), Q.isDue("P43e", ctx2({ accounts: debt }), "ln1"), Q.isDue("P43e", ctx2({ accounts: debt, debtInfo: { ln1: { end: "Mar 2038", rate: 8.6 } } }), "ln1"), Q.learn("P43", ctx2({ accounts: debt, debtInfo: { ln1: { end: "Mar 2038", rate: 8.6 } } }), "ln1").because], [true, true, false, "Your schedule shows about 8.6% a year and the loan ending Mar 2038."]);
  check("card dates are asked per card", [Q.isDue("P44", ctx2({ accounts: card }), "cc1"), Q.isDue("P44", ctx2({ accounts: card, answers: ans({ "P44:cc1": { statementDay: 12, dueDay: 28 } }) }), "cc1")], [true, false]);
  check("how to explain is asked once Ask has been used", [Q.isDue("P50", ctx2({})), Q.isDue("P50", ctx2({ askUsed: true }))], [false, true]);

  console.log(fail ? fail + " FAILED, " + pass + " passed" : "ALL " + pass + " PASSED");
  process.exit(fail ? 1 : 0);
})();
