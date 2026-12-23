/** V5.7 step 4a (backlog 649, 650, 658): where a classified document goes. Run: node src/intake/documentRoute.test.cjs */
(async () => {
  const assert = require("assert");
  const R = await import("./documentRoute.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const D = (documentCategory, confidence = "high") => R.decideRoute({ documentCategory, confidence });

  t("every name has a family worked out from the name: market, other, or none", () => {
    for (const c of ["equity_holding", "mutual_fund_holding", "nps_holding", "ulip_holding"]) assert.strictEqual(R.familyOf(c), "market", c);
    for (const c of ["fd_receipt", "sgb_certificate", "pf_passbook", "other_investment_statement"]) assert.strictEqual(R.familyOf(c), "other", c);
    for (const c of ["bank_statement", "credit_card_statement", "insurance_policy", "debt_schedule", "investment_unclear", "unknown", undefined]) assert.strictEqual(R.familyOf(c), null, String(c));
  });
  t("the documents the app already reads go where they went before", () => {
    assert.strictEqual(D("bank_statement").route, "statement"); assert.strictEqual(D("credit_card_statement").route, "statement");
    assert.strictEqual(D("insurance_policy").route, "policy"); assert.strictEqual(D("debt_schedule").route, "loan"); assert.strictEqual(D("loan_account_summary").route, "loanSummary"); assert.strictEqual(D("loan_account_statement").route, "loanStatement"); assert.strictEqual(D("loan_account_summary", "low").route, "loanSummary"); assert.strictEqual(R.familyOf("loan_account_summary"), null);
    for (const c of R.MARKET_CATEGORIES) assert.deepStrictEqual(D(c), { route: "holdings", category: c, documentType: c });
  });
  t("a bank statement or policy is never asked about, even at low confidence (behaviour unchanged)", () => {
    assert.strictEqual(D("bank_statement", "low").route, "statement"); assert.strictEqual(D("insurance_policy", "low").route, "policy"); assert.strictEqual(D("debt_schedule", "low").route, "loan");
  });
  t("an other-investment document goes to its reader, with the category", () => {
    for (const c of R.OTHER_CATEGORIES) assert.deepStrictEqual(D(c), { route: "other", category: c });
  });
  t("not confident about an investment document: ask the three-way question, never guess", () => {
    for (const c of [...R.MARKET_CATEGORIES, ...R.OTHER_CATEGORIES]) assert.strictEqual(D(c, "low").route, "ask", c);
    assert.strictEqual(D("equity_holding", "medium").route, "holdings");
  });
  t("a document that mixes both families asks", () => assert.strictEqual(D("investment_unclear").route, "ask"));
  t("a name the app does not know, or no answer at all, is unknown (the person picks the type, as today)", () => {
    assert.strictEqual(D("unknown").route, "unknown"); assert.strictEqual(D("something_new").route, "unknown");
    assert.strictEqual(R.decideRoute(null).route, "unknown"); assert.strictEqual(R.decideRoute({}).route, "unknown");
  });
  t("answer: market goes to the holdings reader, keeping a holdings type the classifier already knew", () => {
    assert.deepStrictEqual(R.routeForAnswer("market", "mutual_fund_holding"), { route: "holdings", category: "mutual_fund_holding", documentType: "mutual_fund_holding" });
    assert.strictEqual(R.routeForAnswer("market", "investment_unclear").documentType, null);
    assert.strictEqual(R.routeForAnswer("market", "fd_receipt").documentType, null);
  });
  t("answer: another investment takes a second look unless the classifier already named a specific other kind", () => {
    assert.strictEqual(R.routeForAnswer("other", "investment_unclear").needsSecondLook, true);
    assert.strictEqual(R.routeForAnswer("other", "equity_holding").needsSecondLook, true);
    assert.strictEqual(R.routeForAnswer("other", "other_investment_statement").needsSecondLook, true);
    const fd = R.routeForAnswer("other", "fd_receipt"); assert.strictEqual(fd.needsSecondLook, false); assert.strictEqual(fd.category, "fd_receipt");
  });
  t("answer: neither skips the file", () => assert.deepStrictEqual(R.routeForAnswer("neither", "fd_receipt"), { route: "skip" }));
  t("the second look can only answer an other-investment kind", () => assert.deepStrictEqual(R.SECOND_LOOK_CATEGORIES, ["fd_receipt", "sgb_certificate", "pf_passbook", "other_investment_statement"]));
  t("a reader with no reader of its own falls back; one that is registered is used", () => {
    assert.strictEqual(R.readerFor("fd_receipt"), "fallback"); assert.strictEqual(R.readerFor("other_investment_statement", { fd_receipt: "fd" }), "fallback");
    assert.strictEqual(R.readerFor("fd_receipt", { fd_receipt: "fd" }), "fd");
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
