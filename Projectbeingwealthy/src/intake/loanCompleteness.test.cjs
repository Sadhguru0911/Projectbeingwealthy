/** V5.5 second pass, step 4 (backlog 700): what a loan document gave, what is derived, what is missing, and which document would supply it.
 *  The summary is the recorded answer for the lender's page of 5 Dec (values printed on the screenshot). Run: node src/intake/loanCompleteness.test.cjs */
(async () => {
  const assert = require("assert");
  const R = await import("./loanSummary.js");
  const C = await import("./loanCompleteness.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const printed = {
    lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: null, principalRecovered: 2587255, interestRecovered: 5590662,
    currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-JAN-2027", preEmiDue: 0,
    originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022",
  };
  const summary = R.loanSummaryFields(printed);
  const by = (r, k) => r.anchor.concat(r.identity).find((i) => i.key === k);

  t("the summary alone: the anchor is complete (the outstanding derived), and the identity gap is the loan account number", () => {
    const r = C.loanCompleteness({ summary });
    assert.strictEqual(r.canAnchor, true);
    assert.deepStrictEqual(r.anchor.map((i) => [i.key, i.status]), [["asOfDate", "found"], ["outstanding", "derived"], ["rate", "found"], ["emi", "found"], ["nextEmiDueDate", "found"], ["remainingMonths", "found"]]);
    assert.strictEqual(by(r, "outstanding").value, 13368598); assert.ok(/confirms it/.test(by(r, "outstanding").why));
    assert.deepStrictEqual(r.identity.map((i) => [i.key, i.status]), [["loanAccountNumber", "missing"], ["borrowers", "found"], ["loanType", "found"]]);
    assert.strictEqual(r.identityComplete, false);
    assert.deepStrictEqual(r.missing.map((i) => i.key), ["loanAccountNumber"]);
    assert.strictEqual(by(r, "loanAccountNumber").supplier.kind, "statement");
    assert.deepStrictEqual(r.derived.map((i) => i.key), ["outstanding"]);
  });
  t("the rate is the one as of the summary date, else the current rate", () => {
    assert.strictEqual(by(C.loanCompleteness({ summary }), "rate").value, 7.4);
    assert.strictEqual(by(C.loanCompleteness({ summary: R.loanSummaryFields({ ...printed, rateAsOfSummaryPercent: null }) }), "rate").value, 7.65);
  });
  t("the statement fills the identity gap: the account number and borrowers come from it, and nothing is missing", () => {
    const r = C.loanCompleteness({ summary, statement: { loanAccountNumber: "XXXXXX1234", borrowers: ["MRS. AGRAWAL ANKITA"], loanType: "PLOT PURCHASE LOAN" } });
    assert.strictEqual(r.identityComplete, true); assert.deepStrictEqual(r.missing, []);
    assert.deepStrictEqual([by(r, "loanAccountNumber").value, by(r, "loanAccountNumber").from], ["XXXXXX1234", "statement"]);
    assert.strictEqual(by(r, "borrowers").from, "summary", "the summary is read first where it has the value");
    assert.strictEqual(r.next, null);
  });
  t("what the loan already holds counts: a later summary with no account number is not asked for it again", () => {
    const r = C.loanCompleteness({ summary, onLoan: { loanAccountNumber: "XXXXXX1234" } });
    assert.strictEqual(by(r, "loanAccountNumber").status, "found"); assert.strictEqual(by(r, "loanAccountNumber").from, "the loan");
    assert.strictEqual(r.identityComplete, true);
  });
  t("the next document to ask for: a summary when the anchor is missing something, the statement when only identity is", () => {
    assert.deepStrictEqual(C.loanCompleteness({ summary }).next, { kind: "statement", words: "the lender's loan account statement", forItems: ["loanAccountNumber"] });
    const none = C.loanCompleteness({});
    assert.strictEqual(none.canAnchor, false); assert.strictEqual(none.next.kind, "summary"); assert.deepStrictEqual(none.next.forItems, ["asOfDate", "outstanding", "rate", "emi"]);
    assert.strictEqual(by(none, "outstanding").supplier.kind, "summaryOrStatement"); assert.ok(/summary/.test(by(none, "emi").supplier.words));
  });
  t("a summary with no EMI cannot anchor, and says which document would give it", () => {
    const r = C.loanCompleteness({ summary: R.loanSummaryFields({ ...printed, emiAmount: null }) });
    assert.strictEqual(r.canAnchor, false); assert.strictEqual(by(r, "emi").status, "missing"); assert.strictEqual(r.next.kind, "summary");
  });
  t("a printed outstanding is found, not derived; none and nothing to derive it from is missing", () => {
    const p = C.loanCompleteness({ summary: R.loanSummaryFields({ ...printed, outstandingPrincipal: 13400000 }) });
    assert.strictEqual(by(p, "outstanding").status, "found"); assert.deepStrictEqual(p.derived, []);
    const m = C.loanCompleteness({ summary: R.loanSummaryFields({ ...printed, principalRecovered: null }) });
    assert.strictEqual(by(m, "outstanding").status, "missing"); assert.strictEqual(m.canAnchor, false);
  });
  t("an outstanding on the statement (a lender that prints one) is read when the summary has none", () => {
    const m = C.loanCompleteness({ summary: R.loanSummaryFields({ ...printed, principalRecovered: null }), statement: { outstanding: { value: 13300000, state: "printed" } } });
    assert.deepStrictEqual([by(m, "outstanding").status, by(m, "outstanding").from, by(m, "outstanding").value], ["found", "statement", 13300000]);
  });
  t("months left is counted from the printed end date when the page prints no months, and says derived", () => {
    const r = C.loanCompleteness({ summary: R.loanSummaryFields({ ...printed, remainingMonths: null }) });
    assert.deepStrictEqual([by(r, "remainingMonths").status, by(r, "remainingMonths").value], ["derived", 120]);
    const n = C.loanCompleteness({ summary: R.loanSummaryFields({ ...printed, remainingMonths: null, endDate: null }) });
    assert.strictEqual(by(n, "remainingMonths").status, "missing"); assert.strictEqual(n.canAnchor, true, "months left is useful but does not stop an anchor");
  });
  t("nothing is invented: no source gives no values", () => {
    const r = C.loanCompleteness({});
    assert.ok(r.anchor.concat(r.identity).every((i) => i.status === "missing" && i.value === null && i.from === null));
  });
  console.log(pass + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
