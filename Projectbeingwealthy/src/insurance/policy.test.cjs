/** Tests for the policy reader (#247). Run: node src/insurance/policy.test.cjs */
(async () => {
  const P = await import("./policy.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };
  const f = (value, quote, page) => ({ value, quote, page: page === undefined ? 1 : page });
  const answer = {
    document_type: "insurance_policy", pages_with_policy_schedule: [3],
    identity: { insurer: f("Niva Bupa", "Niva Bupa Health Insurance"), product_name: f("ReAssure 2.0", "Product: ReAssure 2.0"), policy_number: f("30944751202604", "Policy No 30944751202604"), insurance_group: f("health", "Health"), insurance_type: f("family_floater", "Plan Opted: Family Floater"), status_as_printed: f("In force", "") },
    cover: { sum_assured_or_insured: f("5000000", "Sum Insured: 5000000"), riders_and_add_ons: [{ name: "Hospital Cash", opted: true, premium: 1200, quote: "Hospital Cash Opted", page: 3 }, { name: "No quote rider", opted: true }], co_payment_percent: f(null, null, null) },
    premium: { total_premium: f("59,679", "Total premium 59,679"), next_due_date: f("21/03/2027", "Due 21/03/2027"), premium_paying_term: { value: { value: 10, unit: "years" }, quote: "Premium Paying Term 10", page: 2 }, payment_method_as_printed: f("Salary Saving scheme", "Mode: Salary Saving scheme") },
    term: { start_date: f("2026-03-22", "Start 22-03-2026"), end_date_or_renewal_date: f("2027-03-21", "Expiry 21-03-2027"), policy_term: { value: { value: 20, unit: "years" }, quote: "Policy Term 20 years", page: 2 } },
    people: [{ name: "A", role_as_printed: "Applicant", relation_as_printed: "Self", age: 40, age_basis: "at_entry", quote: "Applicant A Self 40", page: 1 }, { name: "B", role_as_printed: "Life Assured", relation_as_printed: "Daughter", quote: "B Daughter", page: 1 }, { name: "C", role_as_printed: "Nominee", relation_as_printed: "Uncle", quote: "C Uncle", page: 1 }],
    contradictions: [{ what: "cover in grace period", place_1: "p4", place_2: "p9" }],
  };
  const r = P.readPolicy(answer, { name: "p.pdf", at: "2026-10-14" });
  check("value with a quote is kept", r.fields.insurer.value, "Niva Bupa");
  check("a value with no quote is kept and marked unquoted", [r.fields.statusPrinted.value, r.fields.statusPrinted.unquoted], ["In force", true]);
  check("unquoted values are listed apart from dropped ones", [r.unquoted, r.dropped], [["Status as printed"], ["Next due date"]]);
  check("the policy number is kept in full", r.fields.policyNumber.value, "30944751202604");
  check("its own quote is kept as printed (other quotes are masked)", r.fields.policyNumber.quote, "Policy No 30944751202604");
  check("last 4 comes from the full number", P.last4Of({ fields: r.fields }), "2604");
  check("an older answer with only the last 4 still works", P.readPolicy({ identity: { policy_number_last4: f("2604", "Policy No XXXX2604") } }).fields.policyNumberLast4.value, "2604");
  check("the number is hidden except the last 4", P.hiddenNumber("30944751202604").endsWith("2604") && !/3094/.test(P.hiddenNumber("30944751202604")), true);
  check("group and type are kept even when the reader gives no printed words, and are marked", P.readPolicy({ identity: { insurance_type: { value: "term", quote: "", page: null } } }).fields.type, { value: "term", quote: "", page: null, source: "read", doc: null, classified: true });
  check("riders read as plain lines", P.listLine("riders", { name: "Hospital Cash", opted: true, premium: 3260 }), "Hospital Cash \u00B7 opted \u00B7 premium \u20B93,260");
  check("people read as plain lines", P.listLine("people", { name: "Ankita", role_as_printed: "Nominee", relation_as_printed: "Spouse", relation_to_as_printed: "Policyholder" }), "Ankita \u00B7 Nominee \u00B7 Spouse of Policyholder");
  check("dates read plainly", P.fmtDate("2027-03-30"), "30 Mar 2027");
  check("money with commas becomes a number", r.fields.totalPremium.value, 59679);
  check("a date not in YYYY-MM-DD is dropped, not repaired", r.fields.nextDue, undefined);
  check("group and type are kept only from the known lists", [r.fields.group.value, r.fields.type.value], ["health", "family_floater"]);
  check("durations keep value and unit", r.fields.payingTerm.value, { value: 10, unit: "years" });
  check("payment method is kept as printed", r.fields.paymentMethod.value, "Salary Saving scheme");
  check("a null field is absent", r.fields.coPayPercent, undefined);
  check("a named list item with no quote is kept and marked", [r.lists.riders.length, r.lists.riders[1].unquoted], [2, true]);
  check("a list item with neither name nor quote is dropped", P.readPolicy({ cover: { riders_and_add_ons: [{ opted: true }] } }).lists.riders, undefined);
  check("roles: Applicant is the policyholder, Life Assured is insured, Nominee is nominee", r.lists.people.map((p) => p.role), ["policyholder", "insured", "nominee"]);
  check("relations map to household groups; unplaceable is 'other'", r.lists.people.map((p) => p.relationGroup), ["me", "children", "other"]);
  check("paying term longer than policy term is flagged only when so", r.checks.length, 1); // the contradiction only
  check("contradictions are kept as a visible note", /disagrees with itself/.test(r.checks[0]), true);
  const bad = P.readPolicy({ premium: { premium_paying_term: { value: { value: 25, unit: "years" }, quote: "x", page: 1 } }, term: { policy_term: { value: { value: 20, unit: "years" }, quote: "y", page: 1 } } });
  check("paying term longer than policy term gives a check", /longer than the policy term/.test(bad.checks[0]), true);
  check("nothing readable gives no fields", Object.keys(P.readPolicy({}).fields).length, 0);
  check("garbage input does not throw", Object.keys(P.readPolicy(null).fields).length, 0);
  check("dates and amounts in a quote are not masked", P.maskLongNumbers("on 2026-03-21 sum 5000000"), "on 2026-03-21 sum 5000000");
  check("a 14 digit number is masked", P.maskLongNumbers("No 30944751202604"), "No XXXX2604");
  const pol = P.buildPolicy(r, { removed: { insurer: true }, values: { frequency: "Annual" } }, { name: "p.pdf", at: "2026-10-14" });
  check("a removed line is not saved", pol.fields.insurer, undefined);
  check("an entered line is marked entered", [pol.fields.frequency.source, pol.fields.frequency.value], ["entered", "Annual"]);
  const acc = P.accountFromPolicy(pol, "acc9");
  check("the account is an insurance account named from the product", [acc.type, acc.nickname, acc.id], ["insurance", "ReAssure 2.0", "acc9"]);
  check("household groups", ["Wife", "Son", "Father", "Brother", "", "Self"].map(P.relationGroup), ["partner", "children", "parents", "other", null, "me"]);
  // --- 22 Oct: the real reply that came back flat (bare values, no quotes), masked
  const fx = JSON.parse(require("fs").readFileSync(__dirname + "/fixtures/national_mediclaim_reply.json", "utf8"));
  const fr = P.readPolicy(fx, { name: "p.pdf", at: "2026-10-22" });
  check("flat reply: sum insured is kept", fr.fields.sumInsured.value, 500000);
  check("flat reply: single fields are marked unquoted, not dropped", [fr.fields.sumInsured.unquoted, fr.dropped], [true, []]);
  check("flat reply: lists with quotes survive", [fr.lists.waiting.length, fr.lists.limits.length, fr.lists.people.length], [6, 7, 3]);
  check("flat reply: placeholder nominee is marked", fr.lists.people[2].placeholder, true);
  const wr = P.readPolicy({ cover: { sum_assured_or_insured: f(500000, "Sum Insured 5,00,000") } });
  check("wrapped: kept with its quote, not unquoted", [wr.fields.sumInsured.value, wr.fields.sumInsured.unquoted], [500000, undefined]);
  const calc = P.readPolicy({ cover: { total_cover_printed: f(725000, "Sum Insured 500000 CB Amount 225000") } });
  check("a total whose digits are not in the quote is marked", [calc.fields.totalCover.quoteMismatch, calc.numberNotInQuote], [true, ["Total cover printed"]]);
  const na = P.readPolicy({ cover: { deductible: f("Not applicable", "Deductible: Not applicable") } });
  check("Not applicable is kept as printed", [na.fields.deductible.value, na.fields.deductible.na, P.fmtValue("money", "Not applicable")], ["Not applicable", true, "Not applicable"]);
  const ie = P.readPolicy({ cover: { inclusions: [{ name: "Room rent", covered: true, limit_percent_of_sum_insured: 1, limit_max_amount: 10000, limit_period: "per day", quote: "Room rent 1% of SI max 10,000 per day", page: 6 }, { name: "Ambulance", limit_as_printed: "1% of SI, max INR 2,000 in a policy period", quote: "Ambulance 1%", page: 6 }], exclusions: [{ name: "Cosmetic surgery", kind: "permanent", quote: "Cosmetic surgery", page: 7 }, { name: "Piles", kind: "weird", duration: 2, unit: "years", quote: "Piles 2 years", page: 6 }] } });
  check("inclusions are kept with sub-limits", ie.lists.inclusions.length, 2);
  check("sub-limit reads in plain words", [P.limitText(ie.lists.inclusions[0]), P.limitText(ie.lists.inclusions[1])], ["up to 1% of the sum insured, maximum \u20B910,000, per day", "1% of SI, max INR 2,000 in a policy period"]);
  check("exclusion kind outside the list becomes other", ie.lists.exclusions.map((x) => x.kind), ["permanent", "other"]);
  check("exclusion line carries the duration", P.listLine("exclusions", ie.lists.exclusions[1]), "Piles \u00B7 2 years");
  check("placeholder words", [P.looksPlaceholder("ZZZ"), P.looksPlaceholder("ZZZZZZ"), P.looksPlaceholder("NA"), P.looksPlaceholder("Asha")], [true, true, true, false]);
  const sm = P.protectionSummary(P.buildPolicy(fr, {}, { name: "p.pdf", at: "2026-10-22" }));
  check("summary: sum insured without the unchecked total cover", sm[0], "Sum insured \u20B95,00,000.");
  check("summary: counts of covered items, waiting periods", sm.filter((x) => /waiting periods are listed/.test(x)), ["6 waiting periods are listed."]);
  const sm2 = P.protectionSummary(P.buildPolicy(ie, {}, null));
  check("summary: inclusions with sub-limit and exclusions by kind", sm2, ["2 items are listed as covered, 2 with a sub-limit.", "2 exclusions are listed (1 not covered, 1 other exclusions)."]);
  check("summary: empty policy gives no lines", P.protectionSummary({ fields: {}, lists: {} }), []);
  console.log(fail ? "FAILED " + fail : "ALL PASSED (" + pass + ")"); process.exit(fail ? 1 : 0);
})();
