/** V5.5 second pass, step 1 (backlog 694): what the loan account summary reader's answer becomes. Run: node src/intake/loanSummary.test.cjs
 *  The recorded answer below is written from the lender's portal screenshot of 5 Dec (the values printed on it); no live read was run. */
(async () => {
  const assert = require("assert");
  const R = await import("./loanSummary.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const printed = {
    lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: null, principalRecovered: 2587255, interestRecovered: 5590662,
    currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-JAN-2027", preEmiDue: 0,
    originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022",
    currency: null, evidence: "Account Summary, Loan Summary (as of 30-SEP-2026)",
  };

  t("the page's printed values come through, dates as YYYY-MM-DD", () => {
    const f = R.loanSummaryFields(printed);
    assert.strictEqual(f.asOfDate, "2026-09-30"); assert.strictEqual(f.nextEmiDueDate, "2027-01-05"); assert.strictEqual(f.endDate, "2036-09-30");
    assert.strictEqual(f.firstDisbursementDate, "2021-12-30"); assert.strictEqual(f.firstEmiDate, "2022-01-01");
    assert.strictEqual(f.emi, 157269); assert.strictEqual(f.nextEmiAmount, 157269); assert.strictEqual(f.originalTermMonths, 180); assert.strictEqual(f.remainingMonths, 120);
    assert.strictEqual(f.principalRecovered, 2587255); assert.strictEqual(f.interestRecovered, 5590662); assert.strictEqual(f.preEmiDue, 0);
    assert.strictEqual(f.rateType, "floating"); assert.strictEqual(f.loanType, "PLOT PURCHASE LOAN"); assert.deepStrictEqual(f.borrowers, ["MRS. AGRAWAL ANKITA"]);
  });
  t("no outstanding printed: derived as the loan amount less the principal recovered, marked derived, with a note to confirm", () => {
    const f = R.loanSummaryFields(printed);
    assert.deepStrictEqual(f.outstanding, { value: 13368598, state: "derived" });
    assert.ok(f.notes.some((n) => /confirm it or type/.test(n)));
  });
  t("a printed outstanding is taken as printed and is not derived", () => {
    const f = R.loanSummaryFields({ ...printed, outstandingPrincipal: 13400000 });
    assert.deepStrictEqual(f.outstanding, { value: 13400000, state: "printed" }); assert.ok(!f.notes.some((n) => /worked out/.test(n)));
  });
  t("no outstanding and no principal recovered: nothing is worked out", () => {
    assert.deepStrictEqual(R.loanSummaryFields({ ...printed, principalRecovered: null }).outstanding, { value: null, state: null });
    assert.deepStrictEqual(R.loanSummaryFields({ ...printed, loanAmount: null }).outstanding, { value: null, state: null });
  });
  t("principal recovered at or above the loan amount is not turned into an outstanding", () => {
    assert.deepStrictEqual(R.loanSummaryFields({ ...printed, principalRecovered: 15955853 }).outstanding, { value: null, state: null });
    assert.deepStrictEqual(R.loanSummaryFields({ ...printed, principalRecovered: 20000000 }).outstanding, { value: null, state: null });
  });
  t("two rates stay apart, with a note when they differ; the APR is a third figure and is never a rate", () => {
    const f = R.loanSummaryFields(printed);
    assert.strictEqual(f.currentRate, 7.65); assert.strictEqual(f.rateAsOfSummary, 7.4); assert.strictEqual(f.apr, 7.97);
    assert.ok(f.notes.some((n) => /7\.65% now and 7\.4%/.test(n)));
    const g = R.loanSummaryFields({ ...printed, rateAsOfSummaryPercent: null, aprPercent: 7.97 });
    assert.strictEqual(g.rateAsOfSummary, null); assert.strictEqual(g.currentRate, 7.65); assert.ok(!g.notes.some((n) => /Two rates/.test(n)));
    const h = R.loanSummaryFields({ ...printed, rateAsOfSummaryPercent: 7.65 }); assert.ok(!h.notes.some((n) => /Two rates/.test(n)));
  });
  t("the loan account number is read where printed and left null where not; never made up", () => {
    assert.strictEqual(R.loanSummaryFields(printed).loanAccountNumber, null);
    assert.strictEqual(R.loanSummaryFields({ ...printed, loanAccountNumber: " 12345678901 " }).loanAccountNumber, "12345678901");
    assert.strictEqual(R.loanSummaryFields({ ...printed, loanAccountNumber: "   " }).loanAccountNumber, null);
  });
  t("a missing as-of date is not guessed and says so", () => {
    const f = R.loanSummaryFields({ ...printed, asOfDate: null }); assert.strictEqual(f.asOfDate, null); assert.ok(f.notes.some((n) => /as of was not read/.test(n)));
    assert.strictEqual(R.loanSummaryFields({ ...printed, asOfDate: "last month" }).asOfDate, null);
  });
  t("a summary in another currency enters no amount", () => {
    const f = R.loanSummaryFields({ ...printed, currency: "USD" });
    assert.strictEqual(f.loanAmount, null); assert.strictEqual(f.emi, null); assert.strictEqual(f.principalRecovered, null); assert.deepStrictEqual(f.outstanding, { value: null, state: null }); assert.ok(f.notes.some((n) => /USD/.test(n)));
    assert.strictEqual(R.loanSummaryFields({ ...printed, currency: "₹" }).emi, 157269);
  });
  t("out-of-range or odd values are dropped, not repaired", () => {
    const f = R.loanSummaryFields({ ...printed, currentRatePercent: 765, rateAsOfSummaryPercent: -1, emiAmount: -5, remainingMonths: 119.5, rateType: "variable", aprPercent: 0 });
    assert.strictEqual(f.currentRate, null); assert.strictEqual(f.rateAsOfSummary, null); assert.strictEqual(f.emi, null); assert.strictEqual(f.remainingMonths, null); assert.strictEqual(f.rateType, null); assert.strictEqual(f.apr, null);
  });
  t("an empty or missing answer gives nothing filled and no crash", () => {
    for (const x of [null, undefined, {}]) {
      const f = R.loanSummaryFields(x); assert.strictEqual(f.asOfDate, null); assert.deepStrictEqual(f.outstanding, { value: null, state: null }); assert.deepStrictEqual(f.borrowers, []);
    }
  });
  t("the result has no field for an email, a mobile number or an address", () => {
    const f = R.loanSummaryFields({ ...printed, email: "a@b.in", mobile: "9742408134", address: "x" });
    for (const k of ["email", "mobile", "address", "emailAddress", "mobileNumber"]) assert.ok(!(k in f), k);
    assert.ok(!/@|9742408134/.test(JSON.stringify(f)));
  });
  t("the prompt asks for what is printed, keeps the two rates and the APR apart, and refuses contact details; the schema has no contact field", () => {
    assert.ok(/never compute/i.test(R.LOAN_SUMMARY_PROMPT)); assert.ok(/never merge them/.test(R.LOAN_SUMMARY_PROMPT)); assert.ok(/not an interest rate/.test(R.LOAN_SUMMARY_PROMPT));
    assert.ok(/Do not return an email address, a mobile number or a postal address/.test(R.LOAN_SUMMARY_PROMPT));
    for (const k of ["email", "mobile", "address"]) assert.ok(!(k in R.LOAN_SUMMARY_SCHEMA.properties), k);
    assert.ok(!/HDFC|hdfc/.test(R.LOAN_SUMMARY_PROMPT + JSON.stringify(R.LOAN_SUMMARY_SCHEMA)), "no lender named in the prompt or schema");
  });
  console.log(pass + " checks passed");
})();
