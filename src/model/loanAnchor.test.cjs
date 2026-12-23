/** V5.5 second pass, step 3 (backlog 699, 703): the loan anchor, the adjustments and the plan read from them, in the model.
 *  An anchor is a Position plus a dated terms record; an adjustment is its own record; the plan is derived on read and reads only adjustments that are not pending.
 *  The anchor below is the lender's page of 5 Dec as the summary reader returns it (values printed on the screenshot); nothing here reads a live document.
 *  Run: node src/model/loanAnchor.test.cjs */
(async () => {
  const assert = require("assert");
  const path = require("path");
  const S = await import("./schema.js");
  const St = await import("./store.js");
  const Q = await import("./selectors.js");
  const B = await import("./backupV2.js");
  const W = await import("./writeThrough.js");
  const P = await import("./project.js");
  const I = await import("./storageInterface.js");
  const { importV1Backup } = await import("./importV1.js");
  const R = await import(path.join(__dirname, "..", "intake", "loanSummary.js"));
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const has = (r, x) => r.some((p) => p.includes(x));

  const printed = {
    lender: "HDFC Bank", loanType: "PLOT PURCHASE LOAN", loanAccountNumber: null, borrowers: ["MRS. AGRAWAL ANKITA"], asOfDate: "30-SEP-2026",
    loanAmount: 15955853, outstandingPrincipal: null, principalRecovered: 2587255, interestRecovered: 5590662,
    currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, aprPercent: 7.97, rateType: "floating",
    emiAmount: 157269, nextEmiAmount: 157269, nextEmiDueDate: "05-JAN-2027", preEmiDue: 0,
    originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstDisbursementDate: "30-DEC-2021", firstEmiDate: "01-JAN-2022",
  };
  /** what the review step will do with the reader's answer once the person confirms it: the mapping is by name, nothing is typed */
  const anchorOf = (accountId, f, state) => ({
    accountId, asOfDate: f.asOfDate, outstanding: f.outstanding.value, state: state || f.outstanding.state,
    principalRecovered: f.principalRecovered, interestRecovered: f.interestRecovered,
    terms: {
      sanctionedAmount: f.loanAmount, currentRate: f.currentRate, rateAsOfSummary: f.rateAsOfSummary, apr: f.apr, rateType: f.rateType || undefined,
      currentEmi: f.emi, nextEmiAmount: f.nextEmiAmount, nextEmiDueDate: f.nextEmiDueDate, preEmiDue: f.preEmiDue,
      originalTermMonths: f.originalTermMonths, remainingMonths: f.remainingMonths, endDate: f.endDate,
      firstDisbursementDate: f.firstDisbursementDate, firstEmiDate: f.firstEmiDate, loanType: f.loanType, borrowers: f.borrowers, loanAccountNumber: f.loanAccountNumber || undefined,
    },
  });
  const f1 = R.loanSummaryFields(printed);
  const loanAcct = (id) => ({ id, type: "debt", institution: "HDFC Bank", nickname: "Plot loan", lastKnownBalance: 0 });
  const open = (data) => importV1Backup({ beingWealthyBackup: true, data }, { residue: true });
  const base = () => open({ accounts: [loanAcct("L"), { id: "B", type: "bank", institution: "X", nickname: "Main", lastKnownBalance: 0 }], transactions: [], debtSchedules: [] }).store;
  const add = (store, anchor, doc) => { const r = St.addLoanAnchor(store, anchor, { documentId: doc || "doc1" }); assert.deepStrictEqual(r.problems, [], r.problems.join("; ")); return r.store; };
  const adj = (store, a) => { const r = St.addLoanAdjustment(store, { accountId: "L", ...a }); assert.deepStrictEqual(r.problems, [], r.problems.join("; ")); return r.store; };

  /* ---------------------------------------------------------------- the anchor */

  t("an anchor is a Position (with principal and interest recovered as its breakdown) and a dated terms record, both valid", () => {
    const s = add(base(), anchorOf("L", f1));
    const pos = s.positions["loananchor:L:2026-09-30"], terms = s.loanTerms["loananchor:L:2026-09-30"];
    assert.strictEqual(pos.value, 13368598); assert.strictEqual(pos.state, "derived"); assert.strictEqual(pos.asOf, "2026-09-30"); assert.strictEqual(pos.sourceType, "document");
    assert.deepStrictEqual(pos.breakdown, { principalRecovered: 2587255, interestRecovered: 5590662 });
    assert.strictEqual(terms.currentRate, 7.65); assert.strictEqual(terms.rateAsOfSummary, 7.4); assert.strictEqual(terms.currentEmi, 157269); assert.strictEqual(terms.asOfDate, "2026-09-30");
    assert.deepStrictEqual(terms.borrowers, ["MRS. AGRAWAL ANKITA"]); assert.strictEqual(terms.endDate, "2036-09-30");
    assert.deepStrictEqual(S.validatePosition(pos), []); assert.deepStrictEqual(S.validateLoanTerms(terms), []);
  });
  t("printed, derived and confirmed are the three states of an anchor; unconfirmed or none is refused and nothing is written", () => {
    const s0 = base();
    ["printed", "derived", "confirmed"].forEach((st) => assert.deepStrictEqual(St.addLoanAnchor(s0, anchorOf("L", f1, st), { documentId: "d" }).problems, []));
    const bad = St.addLoanAnchor(s0, anchorOf("L", f1, "unconfirmed"), { documentId: "d" });
    assert.ok(has(bad.problems, "never unconfirmed")); assert.strictEqual(bad.store, s0);
    const none = St.addLoanAnchor(s0, { ...anchorOf("L", f1), state: undefined }, { documentId: "d" });
    assert.ok(has(none.problems, "needs its state")); assert.strictEqual(none.store, s0);
  });
  t("both records or neither: a bad term leaves the store as it was, with no lone Position", () => {
    const s0 = base();
    const a = anchorOf("L", f1); a.terms.currentRate = 250;
    const r = St.addLoanAnchor(s0, a, { documentId: "d" });
    assert.ok(has(r.problems, "currentRate")); assert.strictEqual(r.store, s0); assert.strictEqual(Object.keys(r.store.positions).length, 0);
  });
  t("the same summary read twice lands on the same two records; a later summary adds one and the earlier stays", () => {
    const s1 = add(base(), anchorOf("L", f1));
    const s2 = add(s1, anchorOf("L", f1));
    assert.strictEqual(Object.keys(s2.positions).length, 1); assert.strictEqual(Object.keys(s2.loanTerms).length, 1);
    const later = R.loanSummaryFields({ ...printed, asOfDate: "05-DEC-2026", outstandingPrincipal: 13300000, remainingMonths: 118 });
    const s3 = add(s2, anchorOf("L", later), "doc2");
    assert.deepStrictEqual(Q.loanAnchors(s3, "L").map((a) => [a.asOfDate, a.outstanding, a.state]), [["2026-09-30", 13368598, "derived"], ["2026-12-05", 13300000, "printed"]]);
    assert.strictEqual(Q.loanAnchor(s3, "L").asOfDate, "2026-12-05");
    assert.strictEqual(Q.loanAnchor(s3, "L", "2026-10-31").asOfDate, "2026-09-30", "the latest on or before a day");
    assert.strictEqual(Q.loanAnchor(s3, "L", "2026-01-01"), null);
    assert.strictEqual(Q.loanAnchor(s3, "B"), null);
  });
  t("an anchor's terms are not read as the schedule's own terms", () => {
    const sch = { id: "s1", accountId: "L", batchId: "s1", importedAt: 5, entries: [{ period: "2026-01", dueDate: "2026-01-05", openingBalance: 1000, emi: 100, principal: 90, interest: 10, closingBalance: 910 }], currentRate: 9, sanctionedAmount: 5000 };
    const s0 = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [sch] }).store;
    const before = Q.loanTermsOf(s0, "L");
    const s = add(s0, anchorOf("L", f1));
    assert.deepStrictEqual(Q.loanTermsOf(s, "L"), before);
  });
  t("terms accept what a summary adds and refuse what is not a day, a percentage or a count", () => {
    assert.deepStrictEqual(S.validateLoanTerms({ id: "x", accountId: "L", asOfDate: "2026-09-30", rateAsOfSummary: 7.4, apr: 7.97, nextEmiAmount: 1, remainingMonths: 120, borrowers: ["A"], loanType: "Home", loanAccountNumber: "123" }), []);
    const p = (o) => S.validateLoanTerms({ id: "x", accountId: "L", ...o });
    assert.ok(has(p({ asOfDate: "2026-02-30" }), "asOfDate must be a real calendar day"));
    assert.ok(has(p({ rateAsOfSummary: 101 }), "rateAsOfSummary must be a yearly percentage"));
    assert.ok(has(p({ apr: -1 }), "apr must be a yearly percentage"));
    assert.ok(has(p({ remainingMonths: 1.5 }), "remainingMonths must be a whole number"));
    assert.ok(has(p({ borrowers: ["A", ""] }), "borrowers must be a list of names"));
    assert.ok(has(p({ nextEmiAmount: -5 }), "nextEmiAmount must be a number and never negative"));
  });

  /* ---------------------------------------------------------------- the adjustment record */

  t("an adjustment is one record keyed on the fact: kind, date, source, state; a bank-found prepayment is pending", () => {
    const s = adj(base(), { kind: "prepayment", effectiveDate: "2026-11-10", amount: 500000, source: "bankDebit", sourceRef: "t77", state: "pending" });
    const [a] = Object.values(s.loanAdjustments);
    assert.ok(a.id.startsWith("loanadj_") || a.id.length > 8); assert.deepStrictEqual(S.validateLoanAdjustment(a), []);
    const again = adj(s, { kind: "prepayment", effectiveDate: "2026-11-10", amount: 500000, source: "bankDebit", sourceRef: "t77", state: "pending" });
    assert.strictEqual(Object.keys(again.loanAdjustments).length, 1, "found again, it is the same record");
    const other = adj(s, { kind: "prepayment", effectiveDate: "2026-11-10", amount: 500000, source: "bankDebit", sourceRef: "t78", state: "pending" });
    assert.strictEqual(Object.keys(other.loanAdjustments).length, 2, "another debit of the same amount on the same day is another fact");
  });
  t("an adjustment is refused when it is typed, undated, double-dated, empty of an amount or a value, or its range is backwards", () => {
    const ok = { id: "a", accountId: "L", kind: "prepayment", effectiveDate: "2026-11-10", amount: 1, source: "bankDebit", state: "pending" };
    assert.deepStrictEqual(S.validateLoanAdjustment(ok), []);
    assert.ok(has(S.validateLoanAdjustment({ ...ok, source: "typed" }), "never typed by the person"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, source: undefined }), "source must be one of"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, state: "typed" }), "state must be one of"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, kind: "refund" }), "kind must be one of"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, effectiveDate: undefined }), "needs an effectiveDate or a range"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, effectiveDate: "2026-02-30" }), "real calendar day"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, effectiveFrom: "2026-10-01", effectiveTo: "2026-11-01" }), "not both"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, effectiveDate: undefined, effectiveFrom: "2026-11-01", effectiveTo: "2026-10-01" }), "cannot fall before"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, effectiveDate: undefined, effectiveFrom: "2026-10-01" }), "needs effectiveFrom and effectiveTo"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, amount: 0 }), "amount above nothing"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, kind: "rate", amount: undefined }), "new value above nothing"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, kind: "rate", amount: undefined, value: 120 }), "between 0 and 100"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, kind: "tenure", amount: undefined, value: 12.5 }), "whole number of months"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, kind: "emi", amount: undefined, value: 100, emi: 90 }), "ride on a disbursement or prepayment only"));
    assert.ok(has(S.validateLoanAdjustment({ ...ok, months: 0 }), "months must be a whole number above nothing"));
    assert.deepStrictEqual(S.validateLoanAdjustment({ id: "r", accountId: "L", kind: "rate", value: 7.65, effectiveFrom: "2026-10-01", effectiveTo: "2026-12-05", source: "drift", state: "derived" }), []);
    const bad = St.addLoanAdjustment(base(), { accountId: "L", kind: "prepayment", effectiveDate: "2026-11-10", amount: 1, source: "typed", state: "confirmed" });
    assert.ok(bad.problems.length && Object.keys(bad.store.loanAdjustments).length === 0);
  });
  t("a bank debit carries adjustmentId through the model and back; an empty one is not carried", () => {
    const tx = (id, o) => ({ id, accountId: "B", date: "2026-11-10", amount: 500000, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", ...o });
    const s = open({ accounts: [{ id: "B", type: "bank", institution: "X", nickname: "Main", lastKnownBalance: 0 }, loanAcct("L")], transactions: [tx("t1", { adjustmentId: "adj1" }), tx("t2", {}), tx("t3", { adjustmentId: "  " })], debtSchedules: [] }).store;
    assert.strictEqual(s.events.t1.adjustmentId, "adj1"); assert.strictEqual(s.events.t2.adjustmentId, undefined); assert.strictEqual(s.events.t3.adjustmentId, undefined);
    const back = Object.fromEntries(P.projectTransactions(s).map((r) => [r.id, r]));
    assert.strictEqual(back.t1.adjustmentId, "adj1"); assert.strictEqual(P.oldTransaction({ ...s.events.t1 }).adjustmentId, "adj1", "the model's own field gives it back, with no residue to lean on"); assert.ok(!("adjustmentId" in back.t2)); assert.strictEqual(back.t3.adjustmentId, "  ", "a malformed value is not read as an adjustment but the row comes back exactly as it was (residue)");
    assert.ok(has(S.validateEvent({ ...s.events.t1, adjustmentId: 5 }), "adjustmentId must be the id"));
  });

  /* ---------------------------------------------------------------- the plan read from the anchor */

  const withAnchor = () => add(base(), anchorOf("L", f1));
  const periodsOf = (r) => r.plan.rows.map((x) => [x.period, x.closingBalance]);

  t("no anchor, no plan", () => assert.strictEqual(Q.loanPlan(base(), "L"), null));
  t("the plan runs from the anchor on the rate as of the summary, the printed EMI and the mode read from the summary; the other rate is shown, not applied", () => {
    const r = Q.loanPlan(withAnchor(), "L");
    assert.strictEqual(r.rate, 7.4); assert.strictEqual(r.emi, 157269); assert.strictEqual(r.mode, "emiFixed"); assert.strictEqual(r.modeBasis, "read");
    assert.deepStrictEqual(r.rateDiffers, { current: 7.65, asOfSummary: 7.4 });
    assert.strictEqual(r.plan.rows[0].period, "2026-10"); assert.strictEqual(r.plan.rows[0].openingBalance, 13368598);
    assert.strictEqual(r.plan.rows[0].interest, Math.round((13368598 * 7.4) / 1200));
    assert.strictEqual(r.plan.endPeriod, "2036-10", "121 months at 7.40%: one month over the printed 120, which is rounding");
    assert.strictEqual(r.consistency.ok, true); assert.ok(r.endCheck && r.endCheck.ok !== false);
    assert.deepStrictEqual(r.pending, []); assert.deepStrictEqual(r.notApplied, []);
  });
  t("with one rate printed, that is the rate and nothing differs", () => {
    const f = R.loanSummaryFields({ ...printed, rateAsOfSummaryPercent: null });
    const r = Q.loanPlan(add(base(), anchorOf("L", f)), "L");
    assert.strictEqual(r.rate, 7.65); assert.strictEqual(r.rateDiffers, null);
  });
  t("731: a part-payment from the bank that the person confirmed (pending) applies PROVISIONALLY: the plan restarts from the lower balance, and it is listed as provisional, not pending", () => {
    const s0 = withAnchor();
    const s1 = adj(s0, { kind: "prepayment", effectiveDate: "2026-11-10", amount: 500000, source: "bankDebit", sourceRef: "t77", state: "pending" });
    const a = Q.loanPlan(s0, "L"), b = Q.loanPlan(s1, "L");
    assert.strictEqual(b.plan.adjustmentsApplied.length, 1); assert.notStrictEqual(b.plan.endPeriod, a.plan.endPeriod, "the loan ends sooner");
    assert.strictEqual(b.provisional.length, 1); assert.strictEqual(b.provisional[0].amount, 500000); assert.strictEqual(b.provisional[0].source, "bankDebit");
    assert.deepStrictEqual(b.pending, []);
    const bare = Q.loanPlan(s1, "L", { provisional: false });
    assert.deepStrictEqual(periodsOf(bare), periodsOf(a)); assert.strictEqual(bare.pending.length, 1); assert.deepStrictEqual(bare.provisional, [], "the drift check reads the bare plan");
  });
  t("740: a pending disbursement the person confirmed from a lender credit applies PROVISIONALLY: the plan restarts from the higher balance, listed as provisional, and the drift check reads the bare plan", () => {
    const s0 = withAnchor();
    const s1 = adj(s0, { kind: "disbursement", effectiveDate: "2026-11-10", amount: 500000, source: "bankCredit", sourceRef: "t78", state: "pending" });
    const a = Q.loanPlan(s0, "L"), b = Q.loanPlan(s1, "L");
    assert.notDeepStrictEqual(periodsOf(b), periodsOf(a)); assert.strictEqual(b.plan.adjustmentsApplied.length, 1);
    assert.strictEqual(b.provisional.length, 1); assert.strictEqual(b.provisional[0].kind, "disbursement"); assert.deepStrictEqual(b.pending, []);
    const bare = Q.loanPlan(s1, "L", { provisional: false });
    assert.deepStrictEqual(periodsOf(bare), periodsOf(a)); assert.strictEqual(bare.pending.length, 1); assert.deepStrictEqual(bare.provisional, []);
  });
  t("a pending credit that is not a lender disbursement from the bank (another source) stays a note", () => {
    const s0 = withAnchor();
    const s1 = adj(s0, { kind: "disbursement", effectiveDate: "2026-11-10", amount: 500000, source: "scheduleRow", sourceRef: "r9", state: "pending" });
    const a = Q.loanPlan(s0, "L"), b = Q.loanPlan(s1, "L");
    assert.deepStrictEqual(periodsOf(b), periodsOf(a)); assert.strictEqual(b.pending.length, 1); assert.deepStrictEqual(b.provisional, []);
  });
  t("once a summary confirms it, the same adjustment (state confirmed) restarts the plan from the lower balance and the loan ends sooner", () => {
    const s0 = withAnchor();
    const s1 = adj(s0, { kind: "prepayment", effectiveDate: "2026-11-10", amount: 500000, source: "statementLine", sourceRef: "L1", state: "confirmed" });
    const a = Q.loanPlan(s0, "L"), b = Q.loanPlan(s1, "L");
    assert.strictEqual(b.plan.adjustmentsApplied.length, 1); assert.strictEqual(b.plan.adjustmentsApplied[0].from, "2026-12");
    assert.ok(b.plan.endPeriod < a.plan.endPeriod, b.plan.endPeriod + " should be earlier than " + a.plan.endPeriod);
    const dec = b.plan.rows.find((x) => x.period === "2026-12"); assert.strictEqual(dec.adjustment, -500000);
    assert.deepStrictEqual(b.plan.rows.slice(0, 2).map((x) => x.closingBalance), a.plan.rows.slice(0, 2).map((x) => x.closingBalance), "months before it are untouched");
  });
  t("a printed adjustment (a schedule row) and a derived one are read; a ranged one is not guessed and is returned as not applied", () => {
    let s = withAnchor();
    s = adj(s, { kind: "disbursement", effectiveDate: "2027-02-01", amount: 1000000, emi: 170000, source: "scheduleRow", sourceRef: "r1", state: "printed" });
    s = adj(s, { kind: "rate", value: 7.9, effectiveFrom: "2026-10-01", effectiveTo: "2026-12-05", source: "drift", state: "derived" });
    const r = Q.loanPlan(s, "L");
    assert.strictEqual(r.plan.adjustmentsApplied.length, 1); assert.strictEqual(r.plan.adjustmentsApplied[0].kind, "disbursement");
    const feb = r.plan.rows.find((x) => x.period === "2027-02"); assert.strictEqual(feb.emi, 170000); assert.strictEqual(feb.adjustment, 1000000);
    assert.strictEqual(r.notApplied.length, 1); assert.ok(/range/.test(r.notApplied[0].why));
  });
  t("a disbursement or prepayment row on a saved schedule feeds the same list as a printed adjustment, without being stored twice", () => {
    const sch = { id: "s1", accountId: "L", batchId: "s1", importedAt: 5, entries: [{ period: "2027-02", dueDate: "2027-02-05", openingBalance: 1000, emi: 100, principal: 90, interest: 10, closingBalance: 910 }],
      adjustments: [{ kind: "disbursement", period: "2027-03", fromDate: "2027-03-10", amount: 250000, openingBalance: 910, closingBalance: 250910 }, { kind: "prepayment", period: "2027-04", fromDate: "2027-04-15", amount: -100000, openingBalance: 250910, closingBalance: 150910 }] };
    const s0 = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [sch] }).store;
    const rows = Object.values(s0.loanScheduleRows).filter((r) => r.kind && r.kind !== "instalment");
    assert.strictEqual(rows.length, 2, "both rows were written");
    {
      const s = add(s0, anchorOf("L", f1));
      const list = Q.loanAdjustmentsOf(s, "L");
      assert.deepStrictEqual(list.map((a) => [a.kind, a.effectiveDate, a.amount, a.source, a.state]), [["disbursement", "2027-03-10", 250000, "scheduleRow", "printed"], ["prepayment", "2027-04-15", 100000, "scheduleRow", "printed"]]);
      const plan = Q.loanPlan(s, "L"); assert.strictEqual(plan.plan.adjustmentsApplied.length, 2, "a schedule row's adjustment reaches the plan");
      assert.strictEqual(Object.keys(s.loanAdjustments).length, 0, "nothing is stored for them");
      const stored = adj(s, { kind: rows[0].kind, effectiveDate: rows[0].periodFrom, amount: Math.abs(rows[0].adjustment), source: "scheduleRow", sourceRef: rows[0].id, state: "confirmed" });
      assert.strictEqual(Q.loanAdjustmentsOf(stored, "L").length, rows.length, "a stored record for the same row replaces the read one");
    }
  });
  t("an adjustment dated on or before the anchor is already in it", () => {
    const s = adj(withAnchor(), { kind: "prepayment", effectiveDate: "2026-09-15", amount: 100000, source: "scheduleRow", sourceRef: "r0", state: "printed" });
    const r = Q.loanPlan(s, "L"), plain = Q.loanPlan(withAnchor(), "L");
    assert.deepStrictEqual(periodsOf(r), periodsOf(plain)); assert.strictEqual(r.pending.length + r.plan.adjustmentsApplied.length, 0);
  });
  t("a revised summary re-anchors: the plan runs from the new anchor and an older confirmed adjustment no longer applies", () => {
    let s = adj(withAnchor(), { kind: "prepayment", effectiveDate: "2026-11-10", amount: 500000, source: "bankDebit", sourceRef: "t77", state: "pending" });
    const later = R.loanSummaryFields({ ...printed, asOfDate: "05-DEC-2026", outstandingPrincipal: 12868000, remainingMonths: 108, rateAsOfSummaryPercent: 7.65 });
    s = add(s, anchorOf("L", later), "doc2");
    const r = Q.loanPlan(s, "L");
    assert.strictEqual(r.anchor.asOfDate, "2026-12-05"); assert.strictEqual(r.plan.rows[0].period, "2027-01", "the month after the as-of date"); assert.strictEqual(r.plan.rows[0].openingBalance, 12868000);
    assert.strictEqual(r.pending.length, 0, "a bank debit dated before the new anchor is already in it (the summary confirms it)");
    assert.strictEqual(Q.loanPlan(s, "L", { onOrBefore: "2026-10-31" }).anchor.asOfDate, "2026-09-30", "the earlier anchor can still be read");
  });
  t("an anchor with nothing to run on (no EMI) gives an error, not a number", () => {
    const f = R.loanSummaryFields({ ...printed, emiAmount: null });
    const r = Q.loanPlan(add(base(), anchorOf("L", f)), "L");
    assert.strictEqual(r.plan.error, "no-emi"); assert.deepStrictEqual(r.plan.rows, []);
  });

  /* ---------------------------------------------------------------- it travels: backup, storage, the screens' writes */

  t("the backup carries anchors and adjustments exactly, and an older version 2 file without the collection still opens", () => {
    let s = withAnchor();
    s = adj(s, { kind: "prepayment", effectiveDate: "2026-11-10", amount: 500000, source: "bankDebit", sourceRef: "t77", state: "pending" });
    const file = JSON.parse(JSON.stringify(B.buildBackupV2(s, "2026-12-05T00:00:00.000Z")));
    const back = B.readBackup(file);
    assert.deepStrictEqual(back.report.problems, []);
    assert.deepStrictEqual(back.store.loanAdjustments, s.loanAdjustments); assert.deepStrictEqual(back.store.positions, s.positions); assert.deepStrictEqual(back.store.loanTerms, s.loanTerms);
    assert.strictEqual(back.report.imported.loanAdjustments, 1);
    assert.deepStrictEqual(Q.loanPlan(back.store, "L", { decimals: 0 }).plan.rows, Q.loanPlan(s, "L").plan.rows);
    const old = JSON.parse(JSON.stringify(file)); delete old.store.loanAdjustments;
    const o = B.readBackup(old); assert.deepStrictEqual(o.report.problems, []); assert.deepStrictEqual(o.store.loanAdjustments, {});
    const broken = JSON.parse(JSON.stringify(file)); broken.store.loanAdjustments[Object.keys(broken.store.loanAdjustments)[0]].source = "typed";
    assert.ok(B.readBackup(broken).report.problems.some((p) => p.includes("loanAdjustments") && p.includes("never typed")));
  });
  t("storage keeps the collection on its own key", () => assert.ok(I.COLLECTION_NAMES.includes("loanAdjustments") && St.RECORD_COLLECTIONS.includes("loanAdjustments") && "loanAdjustments" in St.emptyStore()));
  t("saving the schedules again, or editing the account lists, leaves an anchor's Position and terms where they were", () => {
    const sch = { id: "s1", accountId: "L", batchId: "s1", importedAt: 5, entries: [{ period: "2026-01", dueDate: "2026-01-05", openingBalance: 1000, emi: 100, principal: 90, interest: 10, closingBalance: 910 }] };
    let s = add(open({ accounts: [loanAcct("L"), { id: "B", type: "bank", institution: "X", nickname: "Main", lastKnownBalance: 0 }], transactions: [], debtSchedules: [sch] }).store, anchorOf("L", f1));
    const key = "loananchor:L:2026-09-30"; const pos = s.positions[key], terms = s.loanTerms[key];
    const sch2 = { ...sch, id: "s2", batchId: "s2", importedAt: 9, entries: [{ ...sch.entries[0], period: "2026-02", dueDate: "2026-02-05" }] };
    const s2 = W.writeDebtSchedules(s, [sch, sch2]);
    assert.ok(Object.keys(s2.loanScheduleRows).length > Object.keys(s.loanScheduleRows).length, "the schedule write did happen");
    assert.deepStrictEqual(s2.positions[key], pos); assert.deepStrictEqual(s2.loanTerms[key], terms);
    const s3 = W.writeDebtSchedules(s2, [sch2]);
    assert.deepStrictEqual(s3.positions[key], pos); assert.deepStrictEqual(s3.loanTerms[key], terms);
    const s4 = W.writeAccountSide(s3, "accounts", P.projectAccounts(s3).map((a) => (a.id === "B" ? { ...a, nickname: "Renamed" } : a)));
    assert.strictEqual(s4.accounts.B.nickname, "Renamed");
    assert.deepStrictEqual(s4.positions[key], pos); assert.deepStrictEqual(s4.loanTerms[key], terms);
    assert.deepStrictEqual(Q.loanAnchor(s4, "L").terms, terms);
  });

  console.log(pass + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
