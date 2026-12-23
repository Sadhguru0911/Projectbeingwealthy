/** Backlog 719 narrowed by 731 step 1: arithmetic only, never the annuity formula, for a missing key term. Run: node src/intake/loanDerive.test.cjs */
(async () => {
  const assert = require("assert");
  const { deriveMissingTerms } = await import("./loanDerive.js");
  const { loanCompleteness } = await import("./loanCompleteness.js");
  const { anchorInputFromSummary } = await import("./loanSummaryReview.js");
  const { loanSummaryFields } = await import("./loanSummary.js");
  const P = await import("../model/loanPlan.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const O = 1000000, R = 9, N = 120; const E = Math.ceil(P.emiFor(O, R, N)); // an EMI the lender would print
  const base = (o) => loanSummaryFields({ asOfDate: "2026-09-30", currency: "INR", outstandingPrincipal: O, rateAsOfSummaryPercent: R, currentRatePercent: R, emiAmount: E, remainingMonths: N, loanAmount: 1500000, ...(o || {}) });

  t("nothing is derived when all four terms are printed", () => {
    const d = deriveMissingTerms(base()); assert.deepStrictEqual(d.derived, []); assert.strictEqual(d.cannot, null); assert.strictEqual(d.fields.derivedTerms, undefined);
  });
  t("731 step 1: a missing outstanding, rate or EMI is NOT solved by formula; the figure is named and the reason given", () => {
    let d = deriveMissingTerms(base({ outstandingPrincipal: null, loanAmount: null }));
    assert.deepStrictEqual(d.derived, []); assert.deepStrictEqual(d.cannot.keys, ["outstanding"]); assert.ok(/outstanding principal is not printed/.test(d.cannot.why) && /do not work it out/.test(d.cannot.why));
    d = deriveMissingTerms(base({ rateAsOfSummaryPercent: null, currentRatePercent: null }));
    assert.deepStrictEqual(d.derived, []); assert.deepStrictEqual(d.cannot.keys, ["rate"]); assert.ok(!d.fields.rateAsOfSummary);
    d = deriveMissingTerms(base({ emiAmount: null }));
    assert.deepStrictEqual(d.derived, []); assert.deepStrictEqual(d.cannot.keys, ["emi"]);
  });
  t("a missing EMI line is taken from the next EMI amount the page prints (a printed figure, not a calculation)", () => {
    const d = deriveMissingTerms(base({ emiAmount: null, nextEmiAmount: E }));
    assert.strictEqual(d.cannot, null); assert.strictEqual(d.derived.length, 1); assert.strictEqual(d.derived[0].key, "emi"); assert.strictEqual(d.fields.emi, E); assert.ok(/next EMI amount/.test(d.derived[0].how));
  });
  t("the months left are not required: with no months and no end date nothing is derived and nothing blocks; an end date counts as the months", () => {
    let d = deriveMissingTerms(base({ remainingMonths: null })); assert.deepStrictEqual(d.derived, []); assert.strictEqual(d.cannot, null);
    d = deriveMissingTerms(base({ remainingMonths: null, endDate: "2036-09-30" })); assert.deepStrictEqual(d.derived, []); assert.strictEqual(d.cannot, null);
  });
  t("two or more missing terms: nothing is derived and the reason is given, so the document is asked for", () => {
    const d = deriveMissingTerms(base({ outstandingPrincipal: null, loanAmount: null, emiAmount: null }));
    assert.deepStrictEqual(d.derived, []); assert.ok(d.cannot && d.cannot.keys.length === 2 && /More than one key term is missing/.test(d.cannot.why));
  });
  t("no as-of date: nothing is derived and nothing is claimed", () => {
    const d = deriveMissingTerms(base({ asOfDate: null, emiAmount: null })); assert.deepStrictEqual(d.derived, []); assert.strictEqual(d.cannot, null);
  });
  t("an outstanding the reader worked out as loan amount less principal repaid, which the other three contradict, gets a warning note and no block", () => {
    const f = base({ outstandingPrincipal: null, loanAmount: 1500000, principalRecovered: 100000 }); // 14,00,000 against an EMI that clears about 10,00,000
    assert.strictEqual(f.outstanding.state, "derived");
    const d = deriveMissingTerms(f); assert.deepStrictEqual(d.derived, []); assert.strictEqual(d.cannot, null); assert.ok(d.fields.notes.some((n) => /do not agree/.test(n)));
  });
  t("a derived outstanding that agrees with the other three gets no warning", () => {
    const f = base({ outstandingPrincipal: null, loanAmount: 1500000, principalRecovered: 500000 }); // 10,00,000
    const d = deriveMissingTerms(f); assert.strictEqual(d.cannot, null); assert.ok(!(d.fields.notes || []).some((n) => /do not agree/.test(n)));
  });
  t("a term taken from the next EMI amount shows as derived in the completeness check, still lets the loan anchor, and the confirmed anchor says confirmed", () => {
    const d = deriveMissingTerms(base({ emiAmount: null, nextEmiAmount: E }));
    const c = loanCompleteness({ summary: d.fields });
    const emi = c.anchor.find((i) => i.key === "emi"); assert.strictEqual(emi.status, "derived"); assert.ok(c.canAnchor);
    const a = anchorInputFromSummary(d.fields, "L"); assert.strictEqual(a.state, "confirmed"); assert.strictEqual(a.terms.currentEmi, E);
    assert.strictEqual(anchorInputFromSummary(base(), "L").state, "printed");
  });
  t("the plan from the next-EMI-amount EMI is the same as the printed one", () => {
    const d = deriveMissingTerms(base({ emiAmount: null, nextEmiAmount: E }));
    const mk = (f) => P.generatePlan({ asOfDate: f.asOfDate, outstanding: f.outstanding.value, rate: f.rateAsOfSummary, emi: f.emi, remainingMonths: f.remainingMonths }, {});
    assert.strictEqual(mk(d.fields).endPeriod, mk(base()).endPeriod);
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
