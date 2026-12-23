/** Tests for moving a policy's people into the profile. Run: node src/insurance/toProfile.test.cjs */
(async () => {
  const T = await import("./toProfile.js"), F = await import("../profile/family.js"), Pe = await import("./people.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const NOW = "2026-10-15T00:00:00.000Z", empty = { answers: {}, state: {} };
  const pol = (id, start, people) => ({ id, type: "insurance", policy: { fields: { start: { value: start } }, lists: { people }, docs: [{ name: "x.pdf", at: "2026-10-14" }], savedAt: "2026-10-14" } });
  const mk = () => pol("a1", "2026-03-31", [
    { name: "Sameer Gupta", role: "policyholder", role_as_printed: "Policyholder Name", relation_as_printed: "Applicant", age: 48 },
    { name: "Shambhavi Gupta", role: "insured", role_as_printed: "Insured Person", relation_as_printed: "Daughter", age: 6 },
    { name: "Ankita Agrawal", role: "insured", role_as_printed: "Insured Person", relation_as_printed: "Spouse", age: 39 },
    { name: "Ankita  Agrawal", role: "nominee", role_as_printed: "Nominee Name", relation_as_printed: "Spouse", relation_to_as_printed: "Policyholder", share_percent: 100 },
    { name: "Asha", role: "nominee", role_as_printed: "Nominee", relation_as_printed: "Spouse", relation_to_as_printed: "Rohan (insured)" },
  ]);
  check("relation is relative to the policyholder; 'of' someone else is other", [Pe.relationOnPolicy({ role: "policyholder" }), Pe.relationOnPolicy({ role: "insured", relation_as_printed: "Spouse" }), Pe.relationOnPolicy({ role: "nominee", relation_as_printed: "Spouse", relation_to_as_printed: "Rohan (insured)" })], ["me", "partner", "other"]);
  const hh = F.syncHousehold(empty, { me: true, partner: true, children: true }, NOW);
  let r = T.movePeopleToProfile([mk(), { id: "bank", type: "bank" }], hh, { householdAnswered: true, now: NOW });
  const A = r.qa.answers;
  check("changed", r.changed, true);
  check("your age is saved in the profile, dated at the policy start, source policy", [A.P01.value, A.P01.at.slice(0, 10), A.P01.source], [{ age: 48 }, "2026-03-31", "policy"]);
  check("your name is kept as a name you appear under", T.namesOf(A), ["Sameer Gupta"]);
  check("spouse and child fill the ticked placeholders", F.records(A).filter((x) => !x.doubt).map((x) => x.relation + ":" + x.name).sort(), ["children:Shambhavi Gupta", "partner:Ankita Agrawal"]);
  check("a spouse of someone else is kept with a doubt, not guessed", F.records(A).filter((x) => x.doubt).map((x) => x.name + ":" + x.relation + ":" + x.doubt), ["Asha:other:not_ticked"]);
  check("the person named twice is one record", F.records(A).filter((x) => x.name && x.name.startsWith("Ankita")).length, 1);
  const people = r.accounts[0].policy.lists.people;
  check("the policy keeps no name, age or relation", people.every((x) => x.name === undefined && x.age === undefined && x.relation_as_printed === undefined), true);
  check("the policy keeps role, share and a reference", [people[0], people[3]], [{ personId: "me", role: "policyholder", role_as_printed: "Policyholder Name" }, { personId: "h-partner", role: "nominee", role_as_printed: "Nominee Name", share_percent: 100 }]);
  check("the bank account is untouched", r.accounts[1], { id: "bank", type: "bank" });
  check("looking a reference up gives the profile's facts", [T.whoIs(A, "me", Pe.RELATION_LABELS), T.whoIs(A, "h-partner", Pe.RELATION_LABELS).name], [{ name: "Sameer Gupta", relationLabel: "You", age: { age: 48, at: "2026-03-31" } }, "Ankita Agrawal"]);
  // running again changes nothing
  const r2 = T.movePeopleToProfile(r.accounts, r.qa, { householdAnswered: true, now: NOW });
  check("second run changes nothing", r2.changed, false);
  // an age the person gave is never replaced
  const asked = { answers: { P01: { value: { age: 50 }, source: "asked", at: "2026-10-01" } }, state: {} };
  check("a given age is kept", T.movePeopleToProfile([mk()], asked, { householdAnswered: false, now: NOW }).qa.answers.P01.value.age, 50);
  // a family member's age is never used as yours
  check("family age is not yours", T.movePeopleToProfile([pol("a2", "2026-01-01", [{ name: "Child", role: "insured", role_as_printed: "Insured", relation_as_printed: "Son", age: 6 }])], empty, { householdAnswered: false, now: NOW }).qa.answers.P01, undefined);
  // the same person on a second policy: nominee who is you is you
  const r3 = T.movePeopleToProfile([pol("a3", "2026-02-01", [{ name: "sameer gupta", role: "nominee", role_as_printed: "Nominee", relation_as_printed: "Self" }])], r.qa, { householdAnswered: true, now: NOW });
  check("a name you appear under maps to you", r3.accounts[0].policy.lists.people[0].personId, "me");
  // deleting the policy keeps the people in the profile
  check("people stay when the policy is gone", F.records(r.qa.answers).length >= 2, true);
  // 22 Oct: placeholder text on a policy (ZZZ) is not a person
  const ph = pol("a2", "2026-03-31", [{ name: "ZZZ", role: "nominee", role_as_printed: "Nominee", relation_as_printed: "ZZZZZZ", placeholder: true }]);
  const rp = T.movePeopleToProfile([ph], hh, { householdAnswered: true, now: NOW });
  check("placeholder: no profile record is made", F.records(rp.qa.answers).length, F.records(hh.answers).length);
  check("placeholder: name is not kept, the flag is", [rp.accounts[0].policy.lists.people[0].name, rp.accounts[0].policy.lists.people[0].placeholder, rp.accounts[0].policy.lists.people[0].role_as_printed], [undefined, true, "Nominee"]);
  check("placeholder: running again changes nothing", T.movePeopleToProfile(rp.accounts, rp.qa, { householdAnswered: true, now: NOW }).changed, false);
  console.log(`toProfile: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
