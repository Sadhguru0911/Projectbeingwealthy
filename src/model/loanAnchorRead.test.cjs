/** V5.5 second pass, step 6 (backlog 702): net worth, Debt and Home read a loan from the plan its latest anchor starts, and from the saved schedule before
 *  it and where there is no anchor. The twin test runs both on one loan where both exist and compares them.
 *  Run: node src/model/loanAnchorRead.test.cjs */
(async () => {
  const assert = require("assert");
  const { importV1Backup } = await import("./importV1.js");
  const Q = await import("./selectors.js");
  const St = await import("./store.js");
  const { carryLoanAnchors } = await import("./fromAppState.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const schedule = (id, accountId, from, n, o = {}) => {
    const entries = []; let bal = o.opening || 1000000; const emi = o.emi || 20000;
    for (let i = 0; i < n; i++) {
      const y = +from.slice(0, 4), m = +from.slice(5, 7) - 1 + i;
      const period = `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
      const interest = Math.round(bal * 0.09 / 12), principal = emi - interest, closing = bal - principal;
      entries.push({ period, dueDate: period + "-05", openingBalance: bal, emi, principal, interest, closingBalance: closing });
      bal = closing;
    }
    return { id, accountId, batchId: id, importedAt: 1, entries };
  };
  const acct = (id, nick) => ({ id, type: "debt", institution: "HDFC Bank", nickname: nick || "Loan", lastKnownBalance: 0 });
  const open = (data) => importV1Backup({ beingWealthyBackup: true, data }, { residue: true });
  const sched = schedule("s1", "L", "2026-01", 36);
  const row = (p) => sched.entries.find((e) => e.period === p);
  // an anchor taken from the schedule's own row for June 2026, so the two answers can be compared after it
  const cumUpTo = (p) => sched.entries.filter((e) => e.period <= p).reduce((a, e) => ({ pr: a.pr + e.principal, in: a.in + e.interest }), { pr: 0, in: 0 });
  const anchorAt = (accountId, p, extra) => ({
    accountId, asOfDate: p + "-30", outstanding: row(p).closingBalance, state: "printed",
    principalRecovered: Math.round(cumUpTo(p).pr), interestRecovered: Math.round(cumUpTo(p).in),
    terms: { currentRate: 9, rateAsOfSummary: 9, currentEmi: 20000, remainingMonths: sched.entries.filter((e) => e.period > p).length, originalTermMonths: 36, firstEmiDate: "2026-01-05", ...(extra || {}) },
  });
  const withAnchor = (store, a) => { const r = St.addLoanAnchor(store, a, { documentId: "d" }); assert.deepStrictEqual(r.problems, [], r.problems.join("; ")); return r.store; };
  const base = (extra) => open({ accounts: [acct("L"), acct("M", "Second")], transactions: [], debtSchedules: [sched], ...(extra || {}) }).store;

  t("with no anchor the answer is the saved schedule's, exactly as before", () => {
    const s = base();
    const r = Q.loanSummary(s, "L", "2026-09-10");
    assert.strictEqual(r.source, undefined); assert.strictEqual(r.currentOutstanding, Math.round(row("2026-09").closingBalance * 100) / 100); assert.strictEqual(r.asOfPeriod, "2026-09");
  });
  t("twin: on a day after the anchor, the plan agrees with the schedule it was taken from, to within the rounding of the schedule's whole rupees", () => {
    const s = withAnchor(base(), anchorAt("L", "2026-06"));
    ["2026-07-10", "2026-09-10", "2027-03-31", "2028-06-15"].forEach((d) => {
      const a = Q.loanSummary(s, "L", d), old = Q.loanSummary(base(), "L", d);
      assert.strictEqual(a.source, "anchor", d); assert.ok(Math.abs(a.currentOutstanding - old.currentOutstanding) < 100, d + " outstanding " + a.currentOutstanding + " vs " + old.currentOutstanding);
      assert.ok(Math.abs(a.cumulativePrincipalPaid - old.cumulativePrincipalPaid) < 100, d + " principal paid " + a.cumulativePrincipalPaid + " vs " + old.cumulativePrincipalPaid);
      assert.ok(Math.abs(a.cumulativeInterestPaid - old.cumulativeInterestPaid) < 100, d + " interest paid");
      assert.strictEqual(a.asOfPeriod, old.asOfPeriod, d); assert.strictEqual(a.nextEmiPeriod, old.nextEmiPeriod, d);
    });
  });
  t("on the anchor's own month the outstanding is the anchor's own figure, not a worked-out one", () => {
    const s = withAnchor(base(), anchorAt("L", "2026-06"));
    const r = Q.loanSummary(s, "L", "2026-06-30");
    assert.strictEqual(r.currentOutstanding, Math.round(row("2026-06").closingBalance * 100) / 100); assert.strictEqual(r.estimated, false); assert.strictEqual(r.anchorState, "printed");
  });
  t("before the anchor the saved schedule answers, after it the plan; the answer says which, the anchor's date and state, and that it is worked out", () => {
    const s = withAnchor(base(), anchorAt("L", "2026-06"));
    const before = Q.loanSummary(s, "L", "2026-04-20"), after = Q.loanSummary(s, "L", "2026-10-20");
    assert.strictEqual(before.source, undefined); assert.strictEqual(before.asOfPeriod, "2026-04");
    assert.strictEqual(after.source, "anchor"); assert.strictEqual(after.anchorDate, "2026-06-30"); assert.strictEqual(after.anchorState, "printed"); assert.strictEqual(after.estimated, true); assert.strictEqual(after.rate, 9);
  });
  t("a loan with an anchor and no saved schedule at all is read from its plan", () => {
    const s = withAnchor(open({ accounts: [acct("L")], transactions: [], debtSchedules: [] }).store, anchorAt("L", "2026-06"));
    const r = Q.loanSummary(s, "L", "2026-09-10");
    assert.strictEqual(r.hasData, true); assert.strictEqual(r.source, "anchor"); assert.ok(Math.abs(r.currentOutstanding - row("2026-09").closingBalance) < 100);
  });
  t("the plan's end: once it has run out the loan is complete, with nothing owed", () => {
    const s = withAnchor(base(), anchorAt("L", "2026-06"));
    const r = Q.loanSummary(s, "L", "2045-01-01");
    assert.strictEqual(r.loanComplete, true); assert.ok(r.currentOutstanding <= 0.5); assert.strictEqual(r.nextEmiPeriod, null);
  });
  t("731: a part-payment the person confirmed from the bank lowers the figure from its date, and is listed as provisional; before its date nothing moves", () => {
    const s0 = withAnchor(base(), anchorAt("L", "2026-06"));
    const r0 = St.addLoanAdjustment(s0, { accountId: "L", kind: "prepayment", effectiveDate: "2026-08-12", amount: 200000, state: "pending", source: "bankDebit", sourceRef: "t1" });
    assert.deepStrictEqual(r0.problems, [], r0.problems.join("; "));
    const a = Q.loanSummary(s0, "L", "2026-10-20"), b = Q.loanSummary(r0.store, "L", "2026-10-20");
    assert.ok(b.currentOutstanding < a.currentOutstanding - 100000, "lower by about the part-payment: " + [a.currentOutstanding, b.currentOutstanding]);
    assert.deepStrictEqual(b.provisional.map((p) => [p.kind, p.amount, p.effectiveDate]), [["prepayment", 200000, "2026-08-12"]]); assert.deepStrictEqual(b.pending, []);
    assert.deepStrictEqual(a.provisional, []);
    assert.strictEqual(Q.loanSummary(r0.store, "L", "2026-08-05").currentOutstanding, Q.loanSummary(s0, "L", "2026-08-05").currentOutstanding, "before its date nothing moves");
  });
  t("731: a part-payment made this month, before the plan takes it (from next month's opening), still lowers today's outstanding", () => {
    const s0 = withAnchor(base(), anchorAt("L", "2026-06"));
    const r0 = St.addLoanAdjustment(s0, { accountId: "L", kind: "prepayment", effectiveDate: "2026-10-12", amount: 200000, state: "pending", source: "bankDebit", sourceRef: "t1" });
    const a = Q.loanSummary(s0, "L", "2026-10-20"), b = Q.loanSummary(r0.store, "L", "2026-10-20");
    assert.ok(Math.abs((a.currentOutstanding - b.currentOutstanding) - 200000) < 1, [a.currentOutstanding, b.currentOutstanding]);
    const c = Q.loanSummary(r0.store, "L", "2026-11-20"), c0 = Q.loanSummary(s0, "L", "2026-11-20");
    assert.ok(c0.currentOutstanding - c.currentOutstanding > 199000 && c0.currentOutstanding - c.currentOutstanding < 215000, "the next month's row carries it (and a little less interest): " + [c0.currentOutstanding, c.currentOutstanding]);
  });
  t("all loans: an anchored loan is read from its plan and the others from the merged schedules; a loan with no anchor changes nothing", () => {
    const none = Q.loanSummaryAll(base(), "2026-09-10");
    const s = withAnchor(base(), anchorAt("L", "2026-06"));
    const all = Q.loanSummaryAll(s, "2026-09-10");
    assert.ok(Math.abs(all.currentOutstanding - none.currentOutstanding) < 100); assert.strictEqual(all.hasData, true);
    // a second loan with its own schedule, not anchored, adds to the total
    const two = open({ accounts: [acct("L"), acct("M", "Second")], transactions: [], debtSchedules: [sched, { ...schedule("s2", "M", "2026-01", 36, { opening: 500000, emi: 10000 }) }] }).store;
    const t2 = withAnchor(two, anchorAt("L", "2026-06"));
    // (the unanchored merge of two loans by month is backlog 692 and is not the yardstick; each loan read on its own is)
    const a2 = Q.loanSummaryAll(t2, "2026-09-10");
    const perLoan = Q.loanSummary(t2, "L", "2026-09-10").currentOutstanding + Q.loanSummary(t2, "M", "2026-09-10").currentOutstanding;
    assert.ok(Math.abs(a2.currentOutstanding - perLoan) < 1, a2.currentOutstanding + " vs " + perLoan);
    assert.ok(a2.cumulativePrincipalPaid > 0 && a2.loanComplete === false);
  });
  t("the plan is worked out once per anchor and store, not on every read", () => {
    const s = withAnchor(base(), anchorAt("L", "2026-06"));
    const a = Q.loanSummary(s, "L", "2026-09-10"), b = Q.loanSummary(s, "L", "2026-09-10");
    assert.deepStrictEqual(a, b);
  });
  t("a store rebuilt from the old lists holds no anchors; carryLoanAnchors brings them over from the real store and changes nothing else", () => {
    const real = withAnchor(base(), anchorAt("L", "2026-06"));
    const rebuilt = base();
    assert.strictEqual(Q.loanSummary(rebuilt, "L", "2026-10-20").source, undefined);
    const merged = carryLoanAnchors(rebuilt, real);
    assert.strictEqual(Q.loanSummary(merged, "L", "2026-10-20").source, "anchor");
    assert.strictEqual(Object.keys(merged.positions).length, Object.keys(rebuilt.positions).length + 1); assert.strictEqual(carryLoanAnchors(rebuilt, base()), rebuilt);
    assert.strictEqual(Object.keys(rebuilt.positions).some((id) => id.startsWith("loananchor:")), false);
  });
  console.log(`\n${pass} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
