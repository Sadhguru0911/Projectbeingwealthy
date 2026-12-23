/** V5.5 second pass, step 5 (backlog 701, 705): the review step's rules, pure. Run: node src/intake/loanSummaryReview.test.cjs */
(async () => {
  const assert = require("assert");
  const R = await import("./loanSummary.js");
  const V = await import("./loanSummaryReview.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const printed = {
    lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: null, principalRecovered: 2587255, interestRecovered: 5590662,
    currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-JAN-2027", preEmiDue: 0,
    originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022",
  };
  const f = R.loanSummaryFields(printed);

  t("a wrong figure is read again, twice, and then another version of the document is asked for with the reason", () => {
    assert.deepStrictEqual(V.afterReject("figureWrong", 0), { action: "reread", rereadsLeft: 1 });
    assert.deepStrictEqual(V.afterReject("figureWrong", 1), { action: "reread", rereadsLeft: 0 });
    const third = V.afterReject("figureWrong", 2);
    assert.strictEqual(third.action, "anotherVersion"); assert.ok(/still looks wrong/.test(third.words) && /PDF/.test(third.words) && /3 times/.test(third.words), third.words);
    assert.strictEqual(V.MAX_REREADS, 2);
  });
  t("a different loan is not read again: the person picks the loan again", () => assert.deepStrictEqual(V.afterReject("wrongLoan", 0), { action: "pickLoan" }));
  t("a cut-off or an old page cannot be fixed by reading it again: another version is asked for at once, in words that name the reason", () => {
    const c = V.afterReject("cutOff", 0), o = V.afterReject("old", 0);
    assert.strictEqual(c.action, "anotherVersion"); assert.ok(/cut off/.test(c.words) && /whole page/.test(c.words));
    assert.strictEqual(o.action, "anotherVersion"); assert.ok(/old/.test(o.words) && /latest/.test(o.words));
  });
  t("an unknown reason is treated as a wrong figure's last stop, never as a silent accept", () => assert.strictEqual(V.afterReject("whatever", 0).action, "anotherVersion"));
  t("the re-read note names what the person said; no other reason adds a note", () => {
    assert.ok(/at least one figure was wrong/.test(V.rereadNote("figureWrong")) && /null/.test(V.rereadNote("figureWrong")));
    assert.strictEqual(V.rereadNote("old"), "");
  });
  t("four reasons, each with words for the screen", () => assert.deepStrictEqual(V.REJECT_REASONS.map((r) => r.key), ["figureWrong", "wrongLoan", "cutOff", "old"]));

  t("a printed loan account number matches the loan that holds it, masked or not", () => {
    const loans = [{ id: "A", loanAccountNumber: "XXXXXXXX1234" }, { id: "B", loanAccountNumber: "50100777788889999" }];
    assert.deepStrictEqual(V.matchLoanForSummary({ ...f, loanAccountNumber: "50100123451234" }, loans), { accountId: "A", how: "number", candidates: ["A"] });
    assert.strictEqual(V.matchLoanForSummary({ ...f, loanAccountNumber: "XXXXXX9999" }, loans).accountId, "B");
  });
  t("a printed number that matches no loan is another loan: only loans with no number are offered", () => {
    const m = V.matchLoanForSummary({ ...f, loanAccountNumber: "11112222333344" }, [{ id: "A", loanAccountNumber: "50100777788889999" }, { id: "C" }]);
    assert.deepStrictEqual(m, { accountId: null, how: null, candidates: ["C"] });
  });
  t("no number printed: matched by loan type, a borrower and the loan amount only when exactly one loan fits; otherwise the person picks", () => {
    const loans = [{ id: "A", loanType: "Plot Purchase Loan", sanctionedAmount: 15955853, borrowers: ["AGRAWAL ANKITA", "X"] }, { id: "B", loanType: "Home Loan", sanctionedAmount: 5000000, borrowers: ["Y"] }];
    assert.deepStrictEqual(V.matchLoanForSummary(f, loans), { accountId: "A", how: "details", candidates: ["A"] });
    const two = V.matchLoanForSummary(f, loans.concat([{ id: "C", loanType: "PLOT PURCHASE LOAN", sanctionedAmount: 15955853, borrowers: ["ankita agrawal", "AGRAWAL ANKITA"] }]));
    assert.deepStrictEqual(two, { accountId: null, how: null, candidates: ["A", "B", "C"] }, "two fit: ask");
    assert.deepStrictEqual(V.matchLoanForSummary(f, [{ id: "B", loanType: "Home Loan", sanctionedAmount: 5000000, borrowers: ["Y"] }]), { accountId: null, how: null, candidates: ["B"] });
    assert.deepStrictEqual(V.matchLoanForSummary(f, []), { accountId: null, how: null, candidates: [] });
  });
  t("the anchor input is the reader's fields untouched: printed stays printed, a derived outstanding the person confirmed becomes confirmed", () => {
    const a = V.anchorInputFromSummary(f, "L");
    assert.strictEqual(a.state, "confirmed"); assert.strictEqual(a.outstanding, 13368598); assert.strictEqual(a.asOfDate, "2026-09-30");
    assert.strictEqual(a.terms.currentEmi, 157269); assert.strictEqual(a.terms.rateAsOfSummary, 7.4); assert.strictEqual(a.terms.currentRate, 7.65); assert.strictEqual(a.terms.sanctionedAmount, 15955853);
    assert.strictEqual(a.principalRecovered, 2587255); assert.ok(!("loanAccountNumber" in a.terms)); assert.deepStrictEqual(a.terms.borrowers, ["MRS. AGRAWAL ANKITA"]);
    assert.strictEqual(V.anchorInputFromSummary(R.loanSummaryFields({ ...printed, outstandingPrincipal: 13400000 }), "L").state, "printed");
    assert.strictEqual(V.anchorInputFromSummary(R.loanSummaryFields({ ...printed, loanAccountNumber: "XXXX1234" }), "L").terms.loanAccountNumber, "XXXX1234");
  });
  t("a page that cannot anchor gives nothing to commit", () => {
    assert.strictEqual(V.anchorInputFromSummary(R.loanSummaryFields({ ...printed, principalRecovered: null }), "L"), null);
    assert.strictEqual(V.anchorInputFromSummary(R.loanSummaryFields({ ...printed, asOfDate: null }), "L"), null);
    assert.strictEqual(V.anchorInputFromSummary(f, null), null);
  });
  console.log(pass + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
