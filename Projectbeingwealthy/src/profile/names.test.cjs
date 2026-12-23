/** Tests for names the person appears under. Run: node src/profile/names.test.cjs */
(async () => {
  const N = await import("./names.js"), F = await import("./family.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const NOW = "2026-10-15T00:00:00.000Z", empty = { answers: {}, state: {} };
  let q = N.addNameCandidate(empty, "SAMEER  GUPTA", "HDFC Bank", NOW);
  check("a statement name is a candidate, not yet the person's", [N.namesOf(q.answers), N.pendingName(q.answers)], [[], { name: "SAMEER GUPTA", from: "HDFC Bank" }]);
  check("the same name is not added twice (case and spacing)", N.addNameCandidate(q, "Sameer Gupta", "ICICI", NOW), q);
  check("too short or empty is ignored", [N.addNameCandidate(empty, "", "x", NOW), N.addNameCandidate(empty, "Mr", "x", NOW)], [empty, empty]);
  const yes = N.confirmName(q, "sameer gupta", NOW);
  check("yes makes it the person's name", [N.namesOf(yes.answers), N.pendingName(yes.answers)], [["SAMEER GUPTA"], null]);
  const no = N.rejectName(q, "SAMEER GUPTA", NOW);
  check("no keeps it out, and it is not asked again", [N.namesOf(no.answers), N.pendingName(no.answers), N.pendingName(N.addNameCandidate(no, "Sameer Gupta", "x", NOW).answers)], [[], null, null]);
  // a confirmed name is the person: a family record with that name is not asked about and does not count
  let r = F.addPerson(F.syncHousehold(empty, { me: true }, NOW), { name: "Sameer Gupta", relation: "other" }, { householdAnswered: false, now: NOW });
  check("before: the record is waiting for an answer", F.pendingPeople(r.qa.answers).length, 1);
  const r2 = N.confirmName(N.addNameCandidate(r.qa, "SAMEER GUPTA", "HDFC", NOW), "SAMEER GUPTA", NOW);
  check("after the name is confirmed it is not asked about as a family member", [F.pendingPeople(r2.answers).length, F.confirmedGroups(r2.answers)], [0, {}]);
  // A5: a name the person owns up to at upload, without having waited as a candidate; one said earlier not to be theirs is taken back
  const own = N.acceptName(empty, "Miss Shambhavi Agrawal Gupta", NOW);
  check("acceptName makes a name the person's", N.namesOf(own.answers), ["Miss Shambhavi Agrawal Gupta"]);
  const back = N.acceptName(N.rejectName(N.addNameCandidate(empty, "Sameer Rao", "x", NOW), "Sameer Rao", NOW), "sameer  rao", NOW);
  check("acceptName takes back a 'no', once and without doubling", [N.namesOf(back.answers).length, back.answers["N:names"].value.rejected, N.namesOf(N.acceptName(back, "Sameer Rao", NOW).answers).length], [1, [], 1]);
  console.log(`names: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
