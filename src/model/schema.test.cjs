/** Tests for the model's shapes and validators (backlog 352, step V1).
 *  Run: node src/model/schema.test.cjs */
(async () => {
  const assert = require("assert");
  const S = await import("./schema.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const has = (problems, text) => problems.some((p) => p.includes(text));

  t("a calendar day is checked, not just parsed: 31 February is not a day", () => {
    assert.strictEqual(S.isDay("2026-02-28"), true);
    assert.strictEqual(S.isDay("2026-02-31"), false);
    assert.strictEqual(S.isDay("2026-13-01"), false);
    assert.strictEqual(S.isDay("2026-2-1"), false);
    assert.strictEqual(S.isDay(""), false);
    assert.strictEqual(S.isDay(20260201), false);
  });

  t("money is a finite number and never negative; zero is a real reading", () => {
    assert.strictEqual(S.isMoney(0), true);
    assert.strictEqual(S.isMoney(1234.56), true);
    assert.strictEqual(S.isMoney(-1), false);
    assert.strictEqual(S.isMoney(NaN), false);
    assert.strictEqual(S.isMoney(Infinity), false);
    assert.strictEqual(S.isMoney("100"), false);
  });

  t("money comparison allows float noise below half a paisa and nothing more", () => {
    assert.strictEqual(S.sameMoney(0.1 + 0.2, 0.3), true);
    assert.strictEqual(S.sameMoney(100, 100.004), true);
    assert.strictEqual(S.sameMoney(100, 100.01), false);
    assert.strictEqual(S.sameMoney(100, NaN), false);
  });

  t("every account type has a class, and insurance holds no balance of its own", () => {
    S.ACCOUNT_TYPES.forEach((ty) => assert.ok(S.ACCOUNT_CLASS[ty], `${ty} has no class`));
    assert.strictEqual(S.ACCOUNT_CLASS.insurance, "none");
    assert.strictEqual(S.ACCOUNT_CLASS.creditCard, "liability");
    assert.strictEqual(S.ACCOUNT_CLASS.debt, "liability");
    assert.strictEqual(S.ACCOUNT_CLASS.bank, "asset");
    assert.ok(!S.ACCOUNT_TYPES.includes("statementAsset"), "the migrated-away type must not come back");
  });

  t("an account's class may not disagree with its type", () => {
    assert.deepStrictEqual(S.validateAccount({ id: "a1", type: "bank", class: "asset" }), []);
    assert.ok(has(S.validateAccount({ id: "a1", type: "bank", class: "liability" }), "is asset, not liability"));
    assert.ok(has(S.validateAccount({ id: "a1", type: "savings" }), "account type must be one of"));
    assert.ok(has(S.validateAccount({ type: "bank" }), "needs an id"));
  });

  t("a valid event passes; the id, account, date, amount, direction and source are all required", () => {
    const ok = { id: "e1", accountId: "a1", date: "2026-04-01", amount: 100, direction: "in", sourceType: "typed" };
    assert.deepStrictEqual(S.validateEvent(ok), []);
    assert.ok(has(S.validateEvent({ ...ok, amount: -100 }), "never negative"));
    assert.ok(has(S.validateEvent({ ...ok, direction: "credit" }), "direction must be one of"));
    assert.ok(has(S.validateEvent({ ...ok, date: "2026-06-31" }), "real calendar day"));
    assert.ok(has(S.validateEvent({ ...ok, sourceType: "guess" }), "sourceType must be one of"));
  });

  t("an event read from a document must name the document", () => {
    const e = { id: "e1", accountId: "a1", date: "2026-04-01", amount: 100, direction: "in", sourceType: "document" };
    assert.ok(has(S.validateEvent(e), "needs its documentId"));
    assert.deepStrictEqual(S.validateEvent({ ...e, documentId: "d1" }), []);
  });

  t("an event with no classification is valid: it is classified in Review, not on import", () => {
    assert.deepStrictEqual(S.validateEvent({ id: "e1", accountId: "a1", date: "2026-04-01", amount: 100, direction: "in", sourceType: "typed" }), []);
  });

  t("a classification must use the app's own taxonomy", () => {
    assert.deepStrictEqual(S.validateClassification({ category: "Expense", subCategory: "Anything" }), []);
    assert.ok(has(S.validateClassification({ category: "Spending" }), "category must be one of"));
    assert.ok(has(S.validateClassification({ category: "Investment", subCategory: "Buy", linkedAccountId: "a2" }), "sub-category must be one of"));
    assert.deepStrictEqual(S.validateClassification({ category: "Investment", subCategory: "Add", linkedAccountId: "a2" }), []);
  });

  t("a missing link to the other account is reported, not refused", () => {
    // Requiring it was wrong: in a real backup 46 of 79 confirmed transfers have no
    // link - debt payments to a loan the app does not hold, self transfers never
    // matched, and External ones that have no account on this side at all.
    assert.deepStrictEqual(S.validateClassification({ category: "Transfer", subCategory: "Debt Payment" }), []);
    assert.deepStrictEqual(S.validateClassification({ category: "Investment", subCategory: "Add" }), []);
    assert.strictEqual(S.missingLink({ category: "Transfer", subCategory: "Debt Payment" }), true);
    assert.strictEqual(S.missingLink({ category: "Investment", subCategory: "Add" }), true);
    assert.strictEqual(S.missingLink({ category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "loan1" }), false);
  });

  t("External transfers and ordinary income or expense expect no link at all", () => {
    assert.strictEqual(S.linkExpected({ category: "Transfer", subCategory: "External" }), false);
    assert.strictEqual(S.linkExpected({ category: "Transfer", subCategory: "Self" }), true);
    assert.strictEqual(S.linkExpected({ category: "Income", subCategory: "Interest" }), false);
    assert.strictEqual(S.linkExpected({ category: "Expense" }), false);
    assert.strictEqual(S.missingLink({ category: "Transfer", subCategory: "External" }), false);
    assert.deepStrictEqual(S.validateClassification({ category: "Income", subCategory: "Interest" }), []);
  });

  t("a position needs an as-of date, a value and a source; a breakdown must be an object", () => {
    const ok = { id: "p1", accountId: "a1", asOf: "2026-03-31", value: 500, sourceType: "document", documentId: "d1" };
    assert.deepStrictEqual(S.validatePosition(ok), []);
    // A position's value is signed, read in the account's own direction: an asset
    // can be overdrawn and a liability can be in credit. Only a value that is not
    // a number at all is refused.
    assert.deepStrictEqual(S.validatePosition({ ...ok, value: -300000 }), []);
    assert.ok(has(S.validatePosition({ ...ok, value: "500" }), "must be a number"));
    assert.ok(has(S.validatePosition({ ...ok, value: null }), "must be a number"));
    assert.ok(has(S.validatePosition({ ...ok, asOf: "not a date" }), "real calendar day"));
    assert.ok(has(S.validatePosition({ ...ok, breakdown: "employee 100" }), "breakdown must be an object"));
    assert.deepStrictEqual(S.validatePosition({ ...ok, breakdown: { employee: 100, employer: 50, pension: 20 } }), []);
  });

  t("an institution carries a type, and an insurer is one of them rather than its own entity", () => {
    assert.deepStrictEqual(S.validateInstitution({ id: "i1", name: "Some Bank", type: "bank" }), []);
    assert.deepStrictEqual(S.validateInstitution({ id: "i2", name: "Some Insurer", type: "insurer" }), []);
    assert.ok(has(S.validateInstitution({ id: "i3", name: "X", type: "lender" }), "institution type must be one of"));
  });

  t("a holder links a person to an account with a role", () => {
    assert.deepStrictEqual(S.validateHolder({ personId: "p1", accountId: "a1", role: "joint" }), []);
    assert.ok(has(S.validateHolder({ personId: "p1", accountId: "a1", role: "owner" }), "holder role must be one of"));
  });

  t("an allocation points at an account or a holding, never both, and carries its own amount", () => {
    assert.deepStrictEqual(S.validateAllocation({ id: "al1", goalId: "g1", accountId: "a1", amount: 50000 }), []);
    assert.deepStrictEqual(S.validateAllocation({ id: "al2", goalId: "g1", holdingId: "h1" }), []);
    assert.ok(has(S.validateAllocation({ id: "al3", goalId: "g1" }), "needs an accountId or a holdingId"));
    assert.ok(has(S.validateAllocation({ id: "al4", goalId: "g1", accountId: "a1", holdingId: "h1" }), "not both"));
  });

  t("an instrument with no asset class is valid: it is read where printed, or asked, never guessed", () => {
    assert.deepStrictEqual(S.validateInstrument({ id: "in1", name: "Some Fund" }), []);
  });

  t("the same record gives the same fingerprint, and different records do not", () => {
    assert.strictEqual(S.fingerprint("event", "a1", "2026-04-01", 100), S.fingerprint("event", "a1", "2026-04-01", 100));
    assert.notStrictEqual(S.fingerprint("event", "a1", "2026-04-01", 100), S.fingerprint("event", "a1", "2026-04-01", 101));
  });

  t("A5: an account's other holders are a list of names; a person's identifiers are text as printed", () => {
    const base = { id: "a1", type: "bank", class: "asset" };
    assert.deepStrictEqual(S.validateAccount({ ...base, coHolderNames: ["ANKITA AGRAWAL"] }), []);
    assert.ok(has(S.validateAccount({ ...base, coHolderNames: "ANKITA" }), "coHolderNames must be a list"));
    assert.ok(has(S.validateAccount({ ...base, coHolderNames: ["  "] }), "must be a name as printed"));
    const me = { id: "p1", name: "Sameer Gupta" };
    assert.deepStrictEqual(S.validatePerson({ ...me, identifiers: { pan: "ABCDE1234F", uan: "1012345" } }), []);
    assert.ok(S.validatePerson({ ...me, identifiers: [] }).length > 0, "a list is not an object");
    assert.ok(S.validatePerson({ ...me, identifiers: { bloodGroup: "O+" } }).length > 0, "only the known identifiers");
    assert.ok(S.validatePerson({ ...me, identifiers: { dateOfBirth: "1980-01-01" } }).length > 0, "the date of birth is the person's own field");
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
