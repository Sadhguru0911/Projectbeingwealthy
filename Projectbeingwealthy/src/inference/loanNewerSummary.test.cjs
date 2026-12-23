/** 731 step 6 (8 Dec): when a newer loan summary is asked for. Run: node src/inference/loanNewerSummary.test.cjs */
(async () => {
  const assert = require("assert");
  const N = await import("./loanNewerSummary.js");
  const St = await import("../model/store.js");
  const C = await import("../model/loanStatementCommit.js");
  const { importV1Backup } = await import("../model/importV1.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const acct = (id, type) => ({ id, type: type || "debt", institution: "HDFC Bank", nickname: "Plot loan", lastKnownBalance: 0 });
  const anchor = { accountId: "L", asOfDate: "2026-09-30", outstanding: 13368598, state: "printed", principalRecovered: 2587255, interestRecovered: 5590662,
    terms: { currentRate: 7.4, rateAsOfSummary: 7.4, currentEmi: 157269, remainingMonths: 120, originalTermMonths: 180, nextEmiDueDate: "2026-10-05" } };
  const open = () => importV1Backup({ beingWealthyBackup: true, data: { accounts: [acct("L"), acct("B", "bank")], transactions: [], debtSchedules: [] } }, { residue: true });
  const base = () => { const r = St.addLoanAnchor(open().store, anchor, { documentId: "d" }); assert.deepStrictEqual(r.problems, []); return r.store; };
  const stmt = (s, f) => { const r = C.commitLoanStatement(s, { accountId: "L", fields: { periodFrom: "2026-04-01", periodTo: "2026-12-05", statementDate: "2026-12-08", lines: [], ...f }, fileName: "s.pdf", today: "2026-12-08", nowMs: 1 }); assert.ok(r.ok, r.problems.join()); return r.store; };

  t("a statement printed after the summary with another rate is a disagreement: the plan is not changed, a newer summary is asked for, with the figures", () => {
    const s = stmt(base(), { ratePercent: 7.65, emi: 157269 });
    const x = N.laterDocDisagrees(s, "L");
    assert.deepStrictEqual(x, { docDate: "2026-12-08", asOfDate: "2026-09-30", rateDiffers: { stated: 7.65, summary: 7.4 }, emiDiffers: null });
    const w = N.laterDocWords(x);
    assert.ok(/7\.65%/.test(w) && /showed 7\.4%/.test(w) && /does not change your plan/.test(w) && /share one/.test(w), w);
  });
  t("another EMI is a disagreement too; the same rate and EMI, within the tolerance, are not", () => {
    assert.strictEqual(N.laterDocDisagrees(stmt(base(), { ratePercent: 7.4, emi: 160000 }), "L").emiDiffers.stated, 160000);
    assert.strictEqual(N.laterDocDisagrees(stmt(base(), { ratePercent: 7.403, emi: 157272 }), "L"), null);
    assert.strictEqual(N.laterDocDisagrees(stmt(base(), {}), "L"), null, "a statement that prints neither says nothing");
  });
  t("a statement dated before the summary cannot disagree with it", () => {
    const r = C.commitLoanStatement(base(), { accountId: "L", fields: { periodFrom: "2026-01-01", periodTo: "2026-06-30", statementDate: "2026-07-01", lines: [], ratePercent: 9, emi: 1 }, today: "2026-12-08", nowMs: 1 });
    assert.strictEqual(N.laterDocDisagrees(r.store, "L"), null);
  });
  t("the loans that need a newer summary are listed with a short reason each; a loan that agrees is not", () => {
    const s = stmt(base(), { ratePercent: 7.65 });
    const asks = N.newerSummaryAsks({ store: s, transactions: [], schedules: [], today: "2026-12-08" });
    assert.deepStrictEqual(asks.map((a) => [a.accountId, a.reasons.map((r) => r.id)]), [["L", ["statement"]]]);
    assert.deepStrictEqual(N.newerSummaryAsks({ store: base(), transactions: [], schedules: [], today: "2026-12-08" }), []);
  });
  t("the EMI debits leaving on another day than the due date, and an EMI that looks changed, are reasons too", () => {
    const tx = (id, date, amount, o) => ({ id, accountId: "B", date, amount, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", ...(o || {}) });
    const rows = ["2026-10", "2026-11", "2026-12"].map((p) => ({ period: p, dueDate: p + "-05", notBefore: "2026-09-30", emi: 157269 }));
    const sch = [{ id: "plan:L", accountId: "L", importedAt: 0, entries: rows }];
    const late = [tx("a", "2026-10-15", 157269), tx("b", "2026-11-15", 157269)];
    assert.deepStrictEqual(N.newerSummaryAsks({ store: base(), transactions: late, schedules: sch, today: "2026-12-08" }).map((a) => a.reasons.map((r) => r.id)), [["due-day"]]);
    const ch = [tx("a", "2026-10-05", 200000, { emiPeriod: "2026-10" })];
    assert.deepStrictEqual(N.newerSummaryAsks({ store: base(), transactions: ch, schedules: sch, today: "2026-12-08" }).map((a) => a.reasons.map((r) => r.id)), [["emi"]]);
  });
  console.log(`\n${pass} passed`);
})();
