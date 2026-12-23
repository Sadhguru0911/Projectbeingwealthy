/** Tests for the Profile screen's data (backlog #278). Run: node src/profile/view.test.cjs */
(async () => {
  const V = await import("./view.js"), P = await import("./pacing.js"), F = await import("./family.js"), N = await import("./names.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const ctx = { asOf: "2026-10-11", months: 3, goals: [], accounts: [], holdingNames: {}, accountValue: {} };
  const rowOf = (v, k) => { let r = null; v.sections.forEach((s) => s.rows.forEach((x) => { if (x.k === k) r = x; })); return r; };
  const empty = P.emptyProfileStore();

  let v = V.profileView(ctx, empty, {});
  check("six sections", v.sections.map((s) => s.id), ["about", "goals", "assets", "risk", "debt", "talk"]);
  check("P01 is waiting with a month of data", rowOf(v, "P01").status, "waiting");
  check("P02 is not asked yet (needs age)", rowOf(v, "P02").status, "not_yet");
  check("no per-account rows without accounts", rowOf(v, "P20:a1"), null);
  check("older questions are listed unanswered", [rowOf(v, "household").status, rowOf(v, "priorities").status, rowOf(v, "cashBuffer").status], ["waiting", "waiting", "waiting"]);

  // answers
  let qa = P.recordAnswer(empty, "P01", { dob: "1985-03-02" }, "asked", "2026-10-01T00:00:00Z");
  qa = P.recordAnswer(qa, "P02", { age: 60 }, "asked", "2026-10-02T00:00:00Z");
  qa = P.recordAnswer(qa, "P03", { choice: "notsure" }, "asked", "2026-10-03T00:00:00Z");
  qa = P.recordAnswer(qa, "P30", { choice: "hold" }, "asked", "2026-10-03T00:00:00Z");
  const acc = [{ id: "a1", type: "demat", nickname: "Zerodha" }, { id: "a2", type: "mutualFund", nickname: "Liquid fund account" }, { id: "n1", type: "mutualFund", nickname: "NPS Tier 1", institution: "Protean" }];
  const c2 = { ...ctx, accounts: acc, holdingNames: { a1: ["Infosys"], a2: ["Parag Parikh Liquid Fund"] } };
  v = V.profileView(c2, qa, { household: { me: true, partner: true, children: true }, householdAnswered: true, priorities: ["retire", "home"], cashBuffer: 100000, profileAt: { household: "2026-10-04T00:00:00Z" } });
  check("P01 shows the date of birth with source and date", [rowOf(v, "P01").answer, rowOf(v, "P01").sourceText, rowOf(v, "P01").status], ["Born 2 Mar 1985", "You answered", "answered"]);
  check("P02 answer", rowOf(v, "P02").answer, "Age 60");
  check("every row carries its question number", [rowOf(v, "P01").num, rowOf(v, "P30").num, rowOf(v, "P20:a1").num, rowOf(v, "household").num, rowOf(v, "priorities").num, rowOf(v, "cashBuffer").num], ["P01", "P30", "P20", "P04", "P10", "P15"]);
  check("P03 not sure", rowOf(v, "P03").answer, "Not sure");
  check("choice answer shows its label", rowOf(v, "P30").answer, "Do nothing and wait");
  check("household ticks", rowOf(v, "household").answer, "Partner or spouse, Children");
  check("priorities in order", rowOf(v, "priorities").answer, "1. Retirement  2. Buying a home");
  check("cushion", rowOf(v, "cashBuffer").answer, "₹1,00,000");
  check("P20 for stocks is worked out, with the reason", [rowOf(v, "P20:a1").status, rowOf(v, "P20:a1").answer, rowOf(v, "P20:a1").because], ["worked_out", "Yes, any time", "stocks and mutual funds can be sold any time"]);
  check("there is no emergency question per account any more", [rowOf(v, "P22:a2"), rowOf(v, "P22:a1")], [null, null]);
  check("P21 for NPS waits for confirmation of the age", [rowOf(v, "P21:n1").status, rowOf(v, "P21:n1").answer], ["waiting_confirm", "Until age 60"]);
  check("an answered question can be edited as an ask form", rowOf(v, "P30").item.form.form, "ask");
  check("a worked-out P20 is editable as an ask form", rowOf(v, "P20:a1").item.form.form, "ask");
  check("a worked-out value cannot be removed", rowOf(v, "P20:a1").canRemove, false);
  check("an answer can be removed", rowOf(v, "P30").canRemove, true);

  // confirming a worked-out/waiting one changes the status
  qa = P.recordAnswer(qa, "P21:n1", { untilAge: 60 }, "confirmed", "2026-10-05T00:00:00Z");
  v = V.profileView(c2, qa, {});
  check("a confirmed suggestion shows as confirmed", [rowOf(v, "P21:n1").status, rowOf(v, "P21:n1").sourceText, rowOf(v, "P21:n1").answer], ["confirmed", "You confirmed", "Until age 60"]);

  // snooze and stop
  let q2 = P.skip(empty, "P01", "2026-10-11T08:00:00Z");
  check("skipped question shows when it returns", [rowOf(V.profileView(ctx, q2, {}), "P01").status, V.fmtDate(rowOf(V.profileView(ctx, q2, {}), "P01").at)], ["snoozed", "25 Oct 2026"]);
  q2 = P.never(empty, "P01");
  check("stopped question stays listed and can be answered", [rowOf(V.profileView(ctx, q2, {}), "P01").status, rowOf(V.profileView(ctx, q2, {}), "P01").item.form.id], ["stopped", "P01"]);
  q2 = P.removeAnswer(P.recordAnswer(P.never(empty, "P02"), "P02", { age: 58 }, "asked", "2026-10-06T00:00:00Z"), "P02");
  check("removing an answer clears its pauses", [q2.answers.P02, q2.state.P02], [undefined, undefined]);
  q2 = P.recordAnswer(P.never(empty, "P01"), "P01", { age: 40 }, "asked", "2026-10-06T00:00:00Z");
  check("answering a stopped question clears the stop", q2.state.P01, undefined);

  // goals
  check("retirement goal counts as the answer to P13", [rowOf(V.profileView({ ...ctx, goals: [{ type: "retirement", id: "g" }] }, qa, {}), "P13").status, rowOf(V.profileView({ ...ctx, goals: [{ type: "retirement", id: "g" }] }, qa, {}), "P13").answer], ["answered", "Retirement goal set"]);

  // people and names
  let fq = F.addPerson(empty, { name: "Ankita Rao", relation: "partner", printed: "Spouse" }, { accountId: "i1", householdAnswered: false, now: "2026-10-07T00:00:00Z" }).qa;
  fq = N.addNameCandidate(fq, "Rohit Rao", "a1", "2026-10-08T00:00:00Z");
  v = V.profileView(ctx, fq, {});
  check("a person from a policy waits for confirmation", [rowOf(v, "F:p-ankita-rao").status, rowOf(v, "F:p-ankita-rao").sourceText, rowOf(v, "F:p-ankita-rao").answer], ["waiting_confirm", "From your policy", "Partner or spouse"]);
  check("a name candidate waits for confirmation", [rowOf(v, "N:names").status, rowOf(v, "N:names").candidates], ["waiting_confirm", ["Rohit Rao"]]);
  fq = F.confirmPerson(N.confirmName(fq, "Rohit Rao", "2026-10-09T00:00:00Z"), "p-ankita-rao", "2026-10-09T00:00:00Z");
  v = V.profileView(ctx, fq, {});
  check("confirmed person and name", [rowOf(v, "F:p-ankita-rao").status, rowOf(v, "N:names").answer, rowOf(v, "N:names").status], ["confirmed", "Rohit Rao", "confirmed"]);

  // pacing: no parking, a third skip still returns after 45 days; the stop link is offered from the third ask
  const base = { asOf: "2026-10-11", months: 3, answers: {}, goals: [], accounts: [], holdingNames: {}, accountValue: {} };
  const ids = (x) => x.map((i) => i.id);
  let s = P.skip(empty, "P01", "2026-10-11T08:00:00Z"); s = P.skip(s, "P01", "2026-10-26T08:00:00Z"); s = P.skip(s, "P01", "2026-12-11T08:00:00Z");
  check("a third skip is not parked: waits 45 days again", [s.state.P01.parked, ids(P.pickQuestions({ ...base, asOf: "2027-01-20" }, s, { slots: 20 })).includes("P01"), ids(P.pickQuestions({ ...base, asOf: "2027-01-30" }, s, { slots: 20 })).includes("P01")], [undefined, false, true]);
  check("skips are carried on the item", P.pickQuestions({ ...base, asOf: "2027-01-30" }, s, { slots: 20 }).find((i) => i.id === "P01").skips, 3);
  check("a question parked by the old rule is asked again", ids(P.pickQuestions({ ...base, asOf: "2027-01-30" }, { answers: {}, state: { P01: { skips: 3, parked: true, snoozeUntil: null } } }, { slots: 20 })).includes("P01"), true);


  // P33 months of cover: a worked-out figure, never asked
  const cov = { monthly: 45000, count: 4, cover: { months: 3, cash: 100000, emergency: 35000, total: 135000 }, choices: [] };
  v = V.profileView(ctx, empty, { cover: cov });
  check("P33 is shown as worked out, with where it came from", [rowOf(v, "P33").status, rowOf(v, "P33").answer, rowOf(v, "P33").because], ["worked_out", "About 3 months", "from 4 recurring commitments (\u20B945,000 a month), \u20B91,00,000 in bank cash and \u20B935,000 in your Emergency fund goal"]);
  check("P33 says when no Emergency fund goal is set", /No Emergency fund goal is set, so none of your holdings count as emergency money/.test(rowOf(V.profileView(ctx, empty, { cover: { ...cov, cover: { months: 3, cash: 100000, emergency: 0, total: 100000 }, emergencyGoalSet: false } }), "P33").because), true);
  check("P33 does not say it when a goal is set", /No Emergency fund goal/.test(rowOf(V.profileView(ctx, empty, { cover: { ...cov, emergencyGoalSet: true } }), "P33").because), false);
  check("P33 with too little data", [rowOf(V.profileView(ctx, empty, { cover: { monthly: 0, count: 0, cover: null, choices: [] } }), "P33").status, rowOf(V.profileView(ctx, empty, { cover: { monthly: 0, count: 0, cover: null, choices: [] } }), "P33").answer], ["not_enough", "Not enough data yet"]);
  check("no cover input, no P33 row", rowOf(V.profileView(ctx, empty, {}), "P33"), null);

  console.log(fail ? fail + " FAILED, " + pass + " passed" : "all " + pass + " passed");
  process.exit(fail ? 1 : 0);
})();
