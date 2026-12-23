/** Tests for family records in the profile store. Run: node src/profile/family.test.cjs */
(async () => {
  const F = await import("./family.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const NOW = "2026-10-15T00:00:00.000Z", empty = { answers: {}, state: {} };
  // ticks become placeholders; an unticked unnamed one goes
  let qa = F.syncHousehold(empty, { me: true, partner: true, children: true }, NOW);
  check("placeholders", F.records(qa.answers).map((r) => r.relation + ":" + r.placeholder), ["partner:true", "children:true"]);
  qa = F.syncHousehold(qa, { me: true, partner: true }, NOW);
  check("untick removes unnamed placeholder", F.records(qa.answers).map((r) => r.relation), ["partner"]);
  qa = F.syncHousehold(qa, { me: true, partner: true, children: true }, NOW);
  // first named child fills the placeholder; count is not concluded
  let r = F.addPerson(qa, { name: "Aarav S", relation: "children", age: { age: 6, at: "2026-03-31" } }, { accountId: "a1", householdAnswered: true, now: NOW });
  check("fills placeholder", F.records(r.qa.answers).filter((x) => x.relation === "children").map((x) => [x.name, x.placeholder, x.confirmed, x.source]), [["Aarav S", false, false, "policy"]]);
  check("no doubt", r.doubt, null);
  // second child adds a record; same child again does not duplicate and brings the age forward
  r = F.addPerson(r.qa, { name: "Mia S", relation: "children", age: { age: 3, at: "2026-03-31" } }, { accountId: "a1", householdAnswered: true, now: NOW });
  check("second child", F.records(r.qa.answers).filter((x) => x.relation === "children").length, 2);
  r = F.addPerson(r.qa, { name: "aarav  s", relation: "children", age: { age: 7, at: "2026-09-30" } }, { accountId: "a2", householdAnswered: true, now: NOW });
  check("no duplicate", F.records(r.qa.answers).filter((x) => x.relation === "children").length, 2);
  check("age brought forward", F.records(r.qa.answers).find((x) => x.name === "Aarav S").age, { age: 7, at: "2026-09-30" });
  // a second, different partner is recorded with a doubt, not guessed
  r = F.addPerson(r.qa, { name: "Someone Else", relation: "partner" }, { householdAnswered: true, now: NOW });
  check("first named partner fills the placeholder", [r.doubt, F.records(r.qa.answers).filter((x) => x.relation === "partner").length], [null, 1]);
  r = F.addPerson(r.qa, { name: "Priya", relation: "partner" }, { householdAnswered: true, now: NOW });
  check("second partner kept with a doubt", [r.doubt, F.records(r.qa.answers).filter((x) => x.relation === "partner").length], ["second_partner", 2]);
  const q2 = F.syncHousehold(empty, { me: true }, NOW);
  check("not ticked: kept with a doubt", F.addPerson(q2, { name: "Ravi", relation: "parents" }, { householdAnswered: true, now: NOW }).doubt, "not_ticked");
  check("unanswered household: no doubt", F.addPerson(q2, { name: "Ravi", relation: "parents" }, { householdAnswered: false, now: NOW }).doubt, null);
  const u = F.addPerson(q2, { name: "Zed", relation: null }, { now: NOW });
  check("unknown relation: kept as other with a doubt", [u.doubt, F.records(u.qa.answers)[0].relation], ["relation_unknown", "other"]);
  // a named person is not removed by unticking
  check("named stays", F.records(F.syncHousehold(r.qa, { me: true }, NOW).answers).some((x) => x.name === "Aarav S"), true);
  // household view comes from the records
  check("view", F.householdView(qa.answers), { me: true, partner: true, children: true });
  // confirming and relating
  let c = F.addPerson(F.syncHousehold(empty, { me: true }, NOW), { name: "Aarav", relation: "children", printed: "Son" }, { householdAnswered: true, now: NOW });
  check("pending until confirmed", F.pendingPeople(c.qa.answers).map((x) => x.name + ":" + x.doubt + ":" + x.printed), ["Aarav:not_ticked:Son"]);
  check("not counted in the household until confirmed", F.confirmedGroups(c.qa.answers), {});
  const conf = F.confirmPerson(c.qa, c.id, NOW);
  check("confirm clears the doubt and counts", [F.pendingPeople(conf.answers).length, F.confirmedGroups(conf.answers), conf.answers["F:" + c.id].source], [0, { children: true }, "confirmed"]);
  const rel = F.setRelation(c.qa, c.id, "parents", NOW);
  check("a given relation replaces the guess and counts", [F.records(rel.answers)[0].relation, F.pendingPeople(rel.answers).length, F.confirmedGroups(rel.answers)], ["parents", 0, { parents: true }]);
  const ph = F.addPerson(F.syncHousehold(empty, { me: true, parents: true }, NOW), { name: "Ravi", relation: "other", printed: "Uncle" }, { householdAnswered: true, now: NOW });
  const ph2 = F.setRelation(ph.qa, ph.id, "parents", NOW);
  check("naming the relation drops the now-unneeded unnamed placeholder", F.records(ph2.answers).map((x) => x.name + ":" + x.relation), ["Ravi:parents"]);
  check("the Children tick saved as kids by the household question makes the children placeholder", F.records(F.syncHousehold(empty, { me: true, kids: true }, NOW).answers).map((x) => x.relation), ["children"]);
  console.log(`family: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
