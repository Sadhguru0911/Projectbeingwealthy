/** V5.5 second pass, step 7 (backlog 696): the drift report and the bridge between two loan anchors. The "lender's" next summary is made here by running the
 *  generator with a known change and reading its totals; the report must find the change, its size and the month, from the two anchors alone.
 *  Run: node src/model/loanDrift.test.cjs */
(async () => {
  const assert = require("assert");
  const { importV1Backup } = await import("./importV1.js");
  const St = await import("./store.js");
  const Q = await import("./selectors.js");
  const D = await import("./loanDrift.js");
  const { generatePlan } = await import("./loanPlan.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const prevAnchor = { accountId: "L", asOfDate: "2026-09-30", outstanding: 13368598, state: "printed", principalRecovered: 2587255, interestRecovered: 5590662,
    terms: { currentRate: 7.4, rateAsOfSummary: 7.4, currentEmi: 157269, remainingMonths: 120, originalTermMonths: 180, firstEmiDate: "2022-01-01", sanctionedAmount: 15955853 } };
  const base = () => { const s = importV1Backup({ beingWealthyBackup: true, data: { accounts: [{ id: "L", type: "debt", institution: "HDFC", nickname: "Plot", lastKnownBalance: 0 }], transactions: [], debtSchedules: [] } }, { residue: true }).store;
    const r = St.addLoanAnchor(s, prevAnchor, { documentId: "d0" }); assert.deepStrictEqual(r.problems, []); return r.store; };
  /** what the lender would print on `asOf` if `adjs` happened: totals from the generator, recovered added to the previous anchor's */
  const truth = (asOf, adjs, o) => {
    const opts = o || {}; const plan = generatePlan({ asOfDate: "2026-09-30", outstanding: 13368598, rate: 7.4, emi: 157269, remainingMonths: 120 }, { adjustments: adjs, maxMonths: 40 });
    const per = asOf.slice(0, 7); let rows = plan.rows.filter((r) => r.period <= per); if (opts.unposted) rows = rows.slice(0, -1);
    const pre = (adjs || []).filter((a) => a.kind === "prepayment").reduce((s, a) => s + a.amount, 0);
    const disb = (adjs || []).filter((a) => a.kind === "disbursement").reduce((s, a) => s + a.amount, 0);
    const last = rows[rows.length - 1];
    const lastApplied = plan.adjustmentsApplied.filter((x) => rows.some((r) => r.period >= x.from));
    const notYet = (adjs || []).filter((a) => !lastApplied.some((x) => x.effectiveDate === a.effectiveDate && x.kind === a.kind) && a.effectiveDate <= asOf);
    let out = last.closingBalance; notYet.forEach((a) => { if (a.kind === "prepayment") out -= a.amount; if (a.kind === "disbursement") out += a.amount; });
    const lastRate = last.rate;
    return { accountId: "L", asOfDate: asOf, outstanding: Math.round(out), state: "printed",
      principalRecovered: prevAnchor.principalRecovered + Math.round(rows.reduce((s, r) => s + r.principal, 0)) + pre, interestRecovered: prevAnchor.interestRecovered + Math.round(rows.reduce((s, r) => s + r.interest, 0)),
      terms: { ...prevAnchor.terms, currentRate: lastRate, rateAsOfSummary: lastRate, currentEmi: (adjs || []).filter((a) => a.kind === "emi").length ? adjs.filter((a) => a.kind === "emi")[0].value : 157269, sanctionedAmount: prevAnchor.terms.sanctionedAmount + disb, remainingMonths: 110 } };
  };
  const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || "") + " " + a + " vs " + b);
  const kinds = (r) => r.items.map((i) => i.kind).sort();

  t("a summary that agrees with the plan shows no drift, and the first summary has nothing to compare with", () => {
    const s = base();
    const r = D.driftReport(s, "L", truth("2027-01-31", []));
    assert.strictEqual(r.hasPrev, true); assert.deepStrictEqual(r.items, []); assert.strictEqual(r.ok, true); assert.strictEqual(r.months, 4);
    assert.deepStrictEqual(D.driftReport(St.addLoanAnchor(importV1Backup({ beingWealthyBackup: true, data: { accounts: [{ id: "L", type: "debt", institution: "H", nickname: "P", lastKnownBalance: 0 }], transactions: [], debtSchedules: [] } }, { residue: true }).store, { ...prevAnchor, asOfDate: "2026-09-30" }, { documentId: "d" }).store, "L", { ...prevAnchor, asOfDate: "2026-09-30" }).hasPrev, false);
  });
  t("a prepayment is found, its size close to what was paid and its month solved from the two anchors", () => {
    const r = D.driftReport(base(), "L", truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000 }]));
    assert.deepStrictEqual(kinds(r), ["prepayment"]); const it = r.items[0];
    near(it.amount, 500000, 600, "amount"); assert.strictEqual(it.estimated, true); assert.strictEqual(it.when.solved, true); assert.strictEqual(it.when.month, "2026-11");
  });
  t("the month is solved for an earlier and a later payment too, and kept as a range when the totals cannot tell two months apart", () => {
    ["2026-10-20", "2026-12-18"].forEach((d) => { const r = D.driftReport(base(), "L", truth("2027-01-31", [{ kind: "prepayment", effectiveDate: d, amount: 300000 }])); assert.strictEqual(r.items[0].when.month, d.slice(0, 7), d); });
    // a tiny payment: two neighbouring months differ by less than the rounding, so a range is returned, never a made-up month
    const r = D.driftReport(base(), "L", truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 800 }]), { threshold: 300 });
    assert.strictEqual(r.items[0].when.solved, false); assert.ok(r.items[0].when.from && r.items[0].when.to);
  });
  t("a rate change is found with both rates and its month; an EMI change likewise", () => {
    const r = D.driftReport(base(), "L", truth("2027-01-31", [{ kind: "rate", effectiveDate: "2026-12-01", value: 8.2 }]));
    assert.deepStrictEqual(kinds(r), ["rate"]); assert.strictEqual(r.items[0].from, 7.4); assert.strictEqual(r.items[0].to, 8.2); assert.ok(r.items[0].when.month || r.items[0].when.from);
    const e = D.driftReport(base(), "L", truth("2027-01-31", [{ kind: "emi", effectiveDate: "2026-12-01", value: 165000 }]));
    assert.ok(kinds(e).includes("emi")); assert.strictEqual(e.items.find((i) => i.kind === "emi").to, 165000);
  });
  t("a further disbursement is read from the amount disbursed to date and dated by the totals", () => {
    const r = D.driftReport(base(), "L", truth("2027-01-31", [{ kind: "disbursement", effectiveDate: "2026-11-05", amount: 400000 }]));
    const d = r.items.find((i) => i.kind === "disbursement"); assert.ok(d); assert.strictEqual(d.amount, 400000); assert.ok(d.when);
  });
  t("two changes together: a prepayment and a rate change are both found", () => {
    const r = D.driftReport(base(), "L", truth("2027-01-31", [{ kind: "rate", effectiveDate: "2026-11-01", value: 8 }, { kind: "prepayment", effectiveDate: "2026-12-10", amount: 250000 }]));
    assert.deepStrictEqual(kinds(r), ["prepayment", "rate"]); near(r.items.find((i) => i.kind === "prepayment").amount, 250000, 1500);
  });
  t("an instalment the lender has not posted yet is not mistaken for a prepayment", () => {
    const r = D.driftReport(base(), "L", truth("2027-01-31", [], { unposted: true }));
    assert.deepStrictEqual(r.items, []); assert.strictEqual(r.monthsIncluded, 3);
  });
  t("what the plan cannot explain is returned as unexplained, never made into a payment", () => {
    const inc = truth("2027-01-31", []); inc.outstanding += 80000;
    const r = D.driftReport(base(), "L", inc);
    assert.deepStrictEqual(kinds(r), ["unexplained"]); near(r.items[0].amount, 80000, 5);
  });
  t("the totals over the interval are exact (from the two anchors) and the month split is marked estimated; principal plus interest recovered equals instalments plus payments", () => {
    const inc = truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000 }]);
    const r = D.driftReport(base(), "L", inc);
    assert.strictEqual(r.totals.exact, true); assert.strictEqual(r.totals.principal, inc.principalRecovered - prevAnchor.principalRecovered); assert.strictEqual(r.totals.interest, inc.interestRecovered - prevAnchor.interestRecovered);
    assert.ok(r.rows.length === r.monthsIncluded && r.rows.every((x) => x.estimated === true));
    assert.strictEqual(r.recoveredCheck.ok, true, JSON.stringify(r.recoveredCheck)); near(r.recoveredCheck.gap, 0, 700);
  });
  t("a pending prepayment the summary agrees with is confirmed (its date from the bank), and nothing else is reported", () => {
    const s0 = base(); const a = St.addLoanAdjustment(s0, { accountId: "L", kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000, state: "pending", source: "bankDebit", sourceRef: "tx1" }).store;
    const r = D.driftReport(a, "L", truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000 }]));
    assert.deepStrictEqual(r.pendingStatus.map((p) => p.status), ["confirmed"]); assert.strictEqual(r.items.length, 1); assert.strictEqual(r.items[0].source, "pending"); assert.strictEqual(r.items[0].when.fromBank, true); assert.strictEqual(r.ok, true);
    assert.strictEqual(Q.loanSummary(a, "L", "2027-01-31").provisional.length, 1, "until the summary is committed it is applied provisionally (731), and the drift check itself reads the bare plan");
  });
  t("a pending payment for another amount than the summary implies is a difference to resolve, with what the summary implies", () => {
    const a = St.addLoanAdjustment(base(), { accountId: "L", kind: "prepayment", effectiveDate: "2026-11-12", amount: 300000, state: "pending", source: "bankDebit", sourceRef: "tx1" }).store;
    const r = D.driftReport(a, "L", truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000 }]));
    assert.strictEqual(r.pendingStatus[0].status, "difference"); near(r.pendingStatus[0].impliedAmount, 500000, 1500); assert.strictEqual(r.ok, false);
  });
  t("a pending payment after the new summary's date is left alone", () => {
    const a = St.addLoanAdjustment(base(), { accountId: "L", kind: "prepayment", effectiveDate: "2027-02-12", amount: 500000, state: "pending", source: "bankDebit", sourceRef: "tx1" }).store;
    const r = D.driftReport(a, "L", truth("2027-01-31", []));
    assert.deepStrictEqual(r.pendingStatus, []); assert.deepStrictEqual(r.items, []);
  });
  t("the bridge between two stored anchors: with the change recorded the plan lands on the next summary; the recorded change is listed", () => {
    let s = base();
    const inc = truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000 }]);
    const rep = D.driftReport(s, "L", inc);
    // the person confirms the review: the drift item is recorded (derived, dated to the month it was solved to) and the new anchor is written
    const it = rep.items[0];
    s = St.addLoanAdjustment(s, { accountId: "L", kind: "prepayment", amount: it.amount, state: "derived", source: "drift", sourceRef: "loananchor:L:2027-01-31", effectiveDate: it.when.month + "-15" }).store;
    s = St.addLoanAnchor(s, inc, { documentId: "d1" }).store;
    const b = D.loanBridges(s, "L");
    assert.strictEqual(b.length, 1); assert.strictEqual(b[0].from, "2026-09-30"); assert.strictEqual(b[0].to, "2027-01-31");
    assert.deepStrictEqual(b[0].report.items, [], "with the change recorded, the plan from the first anchor lands on the second: " + JSON.stringify(b[0].report.items));
    assert.strictEqual(b[0].recorded.length, 1); assert.strictEqual(b[0].recorded[0].source, "drift");
  });
  const C = await import("./loanCommit.js");
  t("committing a revised summary: a matching pending payment is confirmed (by the document) and the new outstanding stands", () => {
    const a = St.addLoanAdjustment(base(), { accountId: "L", kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000, state: "pending", source: "bankDebit", sourceRef: "tx1" }).store;
    const inc = truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000 }]);
    const r = C.commitLoanSummary(a, { anchor: inc, fileName: "s.pdf", today: "2027-02-01", nowMs: 1, documentId: "loansummary:L:2027-01-31" });
    assert.strictEqual(r.ok, true, r.problems.join("; ")); assert.strictEqual(r.confirmed.length, 1); assert.strictEqual(r.recorded.length, 0);
    const adj = Q.loanAdjustmentsOf(r.store, "L"); assert.deepStrictEqual(adj.map((x) => [x.state, x.documentId]), [["confirmed", "loansummary:L:2027-01-31"]]);
    const sm = Q.loanSummary(r.store, "L", "2027-02-10"); assert.strictEqual(sm.anchorDate, "2027-01-31"); assert.deepStrictEqual(sm.pending, []);
    assert.deepStrictEqual(D.loanBridges(r.store, "L")[0].report.items, [], "the bridge now lands on the new summary with the confirmed payment applied");
  });
  t("committing a revised summary that shows a change nothing recorded: it is kept as a derived adjustment, dated to the month it was solved to", () => {
    const inc = truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 500000 }]);
    const r = C.commitLoanSummary(base(), { anchor: inc, fileName: "s.pdf", today: "2027-02-01", nowMs: 1, documentId: "loansummary:L:2027-01-31" });
    assert.strictEqual(r.ok, true, r.problems.join("; ")); assert.strictEqual(r.recorded.length, 1);
    const adj = Q.loanAdjustmentsOf(r.store, "L")[0]; assert.deepStrictEqual([adj.kind, adj.state, adj.source, adj.effectiveDate], ["prepayment", "derived", "drift", "2026-11-15"]); near(adj.amount, 500000, 600);
    assert.deepStrictEqual(D.loanBridges(r.store, "L")[0].report.items, []);
    const again = C.commitLoanSummary(r.store, { anchor: inc, fileName: "s.pdf", today: "2027-02-01", nowMs: 1, documentId: "loansummary:L:2027-01-31" });
    assert.strictEqual(Object.keys(again.store.loanAdjustments).length, 1, "the same summary read twice records the same change once");
  });
  t("a range is recorded as a range, and an unexplained difference is not recorded at all", () => {
    const small = truth("2027-01-31", [{ kind: "prepayment", effectiveDate: "2026-11-12", amount: 800 }]);
    const r1 = C.commitLoanSummary(base(), { anchor: small, fileName: "s.pdf", today: "2027-02-01", nowMs: 1, documentId: "d1" });
    assert.strictEqual(r1.ok, true, r1.problems.join("; "));
    const un = truth("2027-01-31", []); un.outstanding += 80000;
    const r2 = C.commitLoanSummary(base(), { anchor: un, fileName: "s.pdf", today: "2027-02-01", nowMs: 1, documentId: "d2" });
    assert.strictEqual(r2.ok, true); assert.strictEqual(Object.keys(r2.store.loanAdjustments).length, 0); assert.strictEqual(r2.report.items[0].kind, "unexplained");
  });
  t("a ranged adjustment that ended before the newest anchor is history: it is not a note on the plan", () => {
    const s = St.addLoanAdjustment(base(), { accountId: "L", kind: "prepayment", amount: 1000, effectiveFrom: "2026-10-01", effectiveTo: "2026-11-30", state: "derived", source: "drift", sourceRef: "x" }).store;
    assert.strictEqual(Q.loanPlan(s, "L").notApplied.length, 1);
    const s2 = St.addLoanAnchor(s, truth("2027-01-31", []), { documentId: "d" }).store;
    assert.strictEqual(Q.loanPlan(s2, "L").notApplied.length, 0);
  });
  console.log(`\n${pass} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
