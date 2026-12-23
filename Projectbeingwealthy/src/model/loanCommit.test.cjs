/** V5.5 second pass, step 5 (backlog 701): a confirmed summary is written once, together, or not at all. Run: node src/model/loanCommit.test.cjs */
(async () => {
  const assert = require("assert");
  const path = require("path");
  const C = await import("./loanCommit.js");
  const Q = await import("./selectors.js");
  const B = await import("./backupV2.js");
  const { importV1Backup } = await import("./importV1.js");
  const R = await import(path.join(__dirname, "..", "intake", "loanSummary.js"));
  const V = await import(path.join(__dirname, "..", "intake", "loanSummaryReview.js"));
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const printed = { loanType: "PLOT PURCHASE LOAN", borrowers: ["A B"], asOfDate: "30-SEP-2026", loanAmount: 15955853, principalRecovered: 2587255, interestRecovered: 5590662, currentRatePercent: 7.65, rateAsOfSummaryPercent: 7.4, emiAmount: 157269, nextEmiDueDate: "05-JAN-2027", originalTermMonths: 180, remainingMonths: 120, endDate: "30-SEP-2036", firstEmiDate: "01-JAN-2022", rateType: "floating" };
  const store = () => importV1Backup({ beingWealthyBackup: true, data: { accounts: [{ id: "L", type: "debt", institution: "HDFC Bank", nickname: "Plot loan", lastKnownBalance: 0 }], transactions: [], debtSchedules: [] } }, { residue: true }).store;
  const anchor = V.anchorInputFromSummary(R.loanSummaryFields(printed), "L");
  const today = "2026-12-05";

  t("a confirmed summary writes a document, the Position and the terms together; the plan can be read at once", () => {
    const r = C.commitLoanSummary(store(), { anchor, fileName: "summary.pdf", today, nowMs: 1 });
    assert.strictEqual(r.ok, true, r.problems.join("; "));
    assert.strictEqual(r.store.documents[r.documentId].kind, "loanSummary"); assert.strictEqual(r.store.documents[r.documentId].fileName, "summary.pdf");
    assert.strictEqual(r.store.positions["loananchor:L:2026-09-30"].documentId, r.documentId);
    assert.strictEqual(Q.loanAnchor(r.store, "L").outstanding, 13368598); assert.strictEqual(Q.loanPlan(r.store, "L").plan.rows[0].period, "2026-10");
  });
  t("confirming the same page twice changes nothing more", () => {
    const a = C.commitLoanSummary(store(), { anchor, today, nowMs: 1 }), b = C.commitLoanSummary(a.store, { anchor, today, nowMs: 2 });
    assert.strictEqual(Object.keys(b.store.positions).length, 1); assert.strictEqual(Object.keys(b.store.loanTerms).length, 1);
  });
  t("a loan that is not in the app, or none, or a bad figure: nothing is written and the reason is returned", () => {
    const s0 = store();
    const unknown = C.commitLoanSummary(s0, { anchor: { ...anchor, accountId: "NOPE" }, today });
    assert.deepStrictEqual([unknown.ok, unknown.store === s0], [false, true]); assert.ok(/not in the app/.test(unknown.problems[0]));
    assert.strictEqual(C.commitLoanSummary(s0, { anchor: null, today }).ok, false);
    const bad = C.commitLoanSummary(s0, { anchor: { ...anchor, terms: { ...anchor.terms, currentRate: 400 } }, today });
    assert.ok(!bad.ok && bad.store === s0 && Object.keys(bad.store.documents).length === Object.keys(s0.documents).length, "no document is left behind");
  });
  t("it survives the backup", () => {
    const r = C.commitLoanSummary(store(), { anchor, today, nowMs: 1 });
    const back = B.readBackup(JSON.parse(JSON.stringify(B.buildBackupV2(r.store, "x"))));
    assert.deepStrictEqual(back.report.problems, []); assert.strictEqual(Q.loanAnchor(back.store, "L").terms.currentEmi, 157269);
  });
  console.log(pass + " checks passed");
})().catch((e) => { console.error(e); process.exit(1); });
