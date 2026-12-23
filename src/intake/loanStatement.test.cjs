/** V5.5 second pass, step 9 (backlog 697): the loan account statement as optional evidence. The sample is the HDFC statement for 1 Apr to 5 Dec 2026.
 *  Run: node src/intake/loanStatement.test.cjs */
(async () => {
  const assert = require("assert");
  const S = await import("./loanStatement.js");
  const R = await import("./loanStatementRead.js");
  const Tie = await import("../inference/loanStatementTie.js");
  const PS = await import("../inference/loanPlanSchedule.js");
  const M = await import("../inference/loanEmiMatch.js");
  const C = await import("../model/loanStatementCommit.js");
  const St = await import("../model/store.js");
  const Sel = await import("../model/selectors.js");
  const Rev = await import("./loanSummaryReview.js");
  const { importV1Backup } = await import("../model/importV1.js");
  let pass = 0; const t = (n, f) => Promise.resolve().then(f).then(() => { pass++; console.log("ok -", n); });

  const printed = { lender: "HDFC Bank", loanType: "RESIDENT PLOT PURCHASE LOAN-VARIABLE RATE-MONTHLY REST", loanAccountNumber: "669423827", borrowers: ["AGRAWAL ANKITA", "GUPTA SAMEER"],
    statementDate: "05-DEC-2026", periodFrom: "01-APR-26", periodTo: "05-DEC-26", loanAmount: 15955853, disbursedToDate: 15955853, ratePercent: 7.65, emiAmount: 157269,
    openingEmi: -157269, receivableEmi: 1415421, receivedEmi: 1258152, otherReceived: 0, currency: "INR", evidence: "STATEMENT OF ACCOUNT FOR THE PERIOD",
    lines: [["16-APR-2026", "15-APR-2026", "3430417583"], ["16-MAY-2026", "15-MAY-2026", "3623767283"], ["16-JUN-2026", "15-JUN-2026", "3816404686"], ["16-JUL-2026", "15-JUL-2026", "3010849079"],
      ["17-AUG-2026", "15-AUG-2026", "3205888758"], ["16-SEP-2026", "15-SEP-2026", "3400741226"], ["16-OCT-2026", "15-OCT-2026", "3604824300"], ["16-NOV-2026", "15-NOV-2026", "3797081374"]]
      .map(([a, e, d]) => ({ accountedOn: a, effectiveOn: e, docNo: d, mode: "A", description: "E M I", amount: 157269, bounceReason: null })) };

  await t("the sample reads into fields: number, both borrowers, a real span, eight EMI receipts, and the checks hold", () => {
    const f = S.loanStatementFields(printed);
    assert.deepStrictEqual([f.loanAccountNumber, f.borrowers, f.periodFrom, f.periodTo, f.statementDate], ["669423827", ["AGRAWAL ANKITA", "GUPTA SAMEER"], "2026-04-01", "2026-12-05", "2026-12-05"]);
    assert.strictEqual(f.lines.length, 8); assert.ok(f.lines.every((l) => l.kind === "emi" && l.amount === 157269 && !l.bounced));
    assert.deepStrictEqual([f.lines[0].accountedOn, f.lines[0].effectiveOn, f.lines[5].effectiveOn], ["2026-04-16", "2026-04-15", "2026-09-15"]);
    assert.deepStrictEqual([f.checks.emiLinesTotal, f.checks.receivedMatches, f.checks.receivableEmis, f.checks.receivableWhole], [1258152, true, 9, true]);
    assert.deepStrictEqual(f.notes, []);
    assert.strictEqual(f.openingEmi, -157269);
    assert.strictEqual(JSON.stringify(f).match(/BENGALURU|VAISHNAVI|CKYC/), null, "no address or identification number is kept");
  });
  await t("a missing row or a cut-off page is said, not hidden: the rows no longer add up to what the statement says it received", () => {
    const f = S.loanStatementFields({ ...printed, lines: printed.lines.slice(0, 7) });
    assert.strictEqual(f.checks.receivedMatches, false); assert.ok(f.notes.some((n) => /rows add up to ₹11,00,883 but the statement says ₹12,58,152/.test(n)), f.notes);
  });
  await t("a bounced row is kept but not counted as received; a row with no amount or date is left out and counted; another currency yields no amounts", () => {
    const f = S.loanStatementFields({ ...printed, lines: [...printed.lines.slice(0, 7), { ...printed.lines[7], bounceReason: "FUNDS" }, { accountedOn: null, effectiveOn: null, amount: 5 }] });
    assert.strictEqual(f.lines.length, 8); assert.strictEqual(f.lines[7].bounced, true); assert.strictEqual(f.dropped, 1);
    assert.ok(f.notes.some((n) => /bounce reason/.test(n)) && f.notes.some((n) => /could not be read/.test(n)));
    const usd = S.loanStatementFields({ ...printed, currency: "USD" });
    assert.deepStrictEqual([usd.lines.length, usd.loanAmount, usd.emi], [0, null, null]); assert.ok(usd.notes[0].startsWith("This statement is in USD"));
  });
  await t("a receipt other than an EMI is named on the review and never becomes a plan change; pre-EMI and EMI are told apart", () => {
    const f = S.loanStatementFields({ ...printed, lines: [...printed.lines, { accountedOn: "2026-10-21", effectiveOn: "2026-10-20", amount: 500000, description: "PART PAYMENT", mode: "N" }, { accountedOn: "2026-03-02", effectiveOn: "2026-03-01", amount: 90000, description: "P E M I" }] });
    assert.deepStrictEqual(f.lines.slice(-2).map((l) => l.kind), ["other", "pemi"]); assert.ok(f.notes.some((n) => /1 receipt other than an EMI \(₹5,00,000 on 2026-10-20\)/.test(n) && /not used to change the plan/.test(n)), f.notes);
    assert.deepStrictEqual(["E M I", "EMI", "Instalment", "PRE-EMI", "Part payment", "", null].map(S.lineKind), ["emi", "emi", "emi", "pemi", "other", "other", "other"]);
  });
  await t("an unreadable period is not recorded as coverage", () => {
    const f = S.loanStatementFields({ ...printed, periodFrom: null });
    assert.deepStrictEqual([f.periodFrom, f.periodTo], [null, null]); assert.ok(f.notes.some((n) => /cannot be recorded as coverage|was not read/.test(n)));
    assert.strictEqual(S.loanStatementFields({ ...printed, periodFrom: "2026-12-05", periodTo: "2026-04-01" }).periodFrom, null);
  });
  await t("the reader sends the page and the schema, and cleans the answer", async () => {
    let sent = null;
    const f = await R.readLoanStatement([{ mimeType: "image/png", data: "AAA" }], { apiKey: "k", fetchImpl: async (url, init) => { sent = JSON.parse(init.body); return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(printed) }] } }] }) }; } });
    assert.strictEqual(f.lines.length, 8); assert.ok(sent.generationConfig.responseSchema.properties.lines); assert.ok(/never add a row that is not printed/.test(sent.contents[0].parts[1].text));
    await assert.rejects(() => R.readLoanStatement([], { apiKey: "k" })); await assert.rejects(() => R.readLoanStatement([{ data: "x" }], {}));
  });

  const anchor = { accountId: "L", asOfDate: "2026-09-30", outstanding: 13368598, state: "printed", principalRecovered: 2587255, interestRecovered: 5590662, terms: { currentRate: 7.4, rateAsOfSummary: 7.4, currentEmi: 157269, remainingMonths: 120, nextEmiDueDate: "2026-12-05", firstEmiDate: "2022-01-01", originalTermMonths: 180 } };
  const base = () => { const s = importV1Backup({ beingWealthyBackup: true, data: { accounts: [{ id: "L", type: "debt", institution: "HDFC Bank", nickname: "Plot loan", lastKnownBalance: 0 }, { id: "B", type: "bank", institution: "Alpha", nickname: "Alpha" }], transactions: [], debtSchedules: [] } }, { residue: true }).store; const r = St.addLoanAnchor(s, anchor, { documentId: "d" }); assert.deepStrictEqual(r.problems, []); return r.store; };
  const f = S.loanStatementFields(printed);
  const dbt = (id, date, extra) => ({ id, date, amount: 157269, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", accountId: "B", ...(extra || {}) });
  const own = ["04-15", "05-15", "06-15", "07-15", "08-15", "09-15", "10-15", "11-15"].map((d, i) => dbt("d" + (i + 1), "2026-" + d));

  await t("each statement line finds its bank debit (the effective date, one to one), and the debits filed elsewhere are reported, not changed", () => {
    const m = Tie.matchStatementLines({ lines: f.lines, transactions: own, accountId: "L" });
    assert.strictEqual(m.matched.length, 8); assert.deepStrictEqual(m.matched.map((x) => x.txnId), ["d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8"]); assert.ok(m.matched.every((x) => x.linked && x.gap === 0));
    assert.deepStrictEqual(m.unmatched, []); assert.deepStrictEqual(m.unlinked, []);
    const loose = own.map((x) => (x.id === "d3" ? { ...x, linkedAccountId: undefined, category: "Transfer", subCategory: "Debt Payment" } : x.id === "d4" ? { ...x, date: "2026-07-17" } : x.id === "d5" ? { ...x, date: "2026-08-20" } : x));
    const m2 = Tie.matchStatementLines({ lines: f.lines, transactions: loose, accountId: "L" });
    assert.deepStrictEqual(m2.matched.map((x) => x.txnId), ["d1", "d2", "d3", "d4", "d6", "d7", "d8"]); assert.deepStrictEqual(m2.unlinked, ["d3"]); assert.deepStrictEqual(m2.unmatched.map((l) => l.effectiveOn), ["2026-08-15"]);
    assert.strictEqual(m2.matched.find((x) => x.txnId === "d4").gap, 1);
    const twin = Tie.matchStatementLines({ lines: f.lines.slice(0, 1), transactions: [dbt("a", "2026-04-15"), dbt("b", "2026-04-15", { linkedAccountId: undefined })], accountId: "L" });
    assert.deepStrictEqual(twin.matched.map((x) => x.txnId), ["a"], "the debit already filed against the loan wins a tie");
    assert.deepStrictEqual(Tie.matchStatementLines({ lines: f.lines.map((l) => ({ ...l, bounced: true })), transactions: own, accountId: "L" }).matched, []);
    assert.deepStrictEqual(Tie.matchStatementLines({ lines: f.lines, transactions: own.map((x) => ({ ...x, amount: 157300 })), accountId: "L" }).matched, []);
  });
  await t("the debits tie to the plan's months the statement shares; the earlier ones, before the first summary, stay untied and are counted: the 15 Sep type of debit", async () => {
    const store = base(); const schedules = PS.planSchedulesOf(store, "2026-12-05");
    const m = Tie.matchStatementLines({ lines: f.lines, transactions: own, accountId: "L" });
    const r = Tie.statementTies({ matched: m.matched, transactions: own, schedules, accountId: "L" });
    assert.deepStrictEqual(r.tied.map((x) => [x.txnId, x.period]), [["d7", "2026-10"], ["d8", "2026-11"]]);
    assert.deepStrictEqual(r.noMonth.map((x) => x.txnId), ["d1", "d2", "d3", "d4", "d5", "d6"]);
    const after = Tie.applyStatementTies(own, r.tied);
    assert.deepStrictEqual(after.filter((x) => x.emiPeriod).map((x) => [x.id, x.emiPeriod]), [["d7", "2026-10"], ["d8", "2026-11"]]);
    assert.strictEqual(after.find((x) => x.id === "d1").emiPeriod, undefined, "an untied debit is not changed"); assert.strictEqual(Tie.applyStatementTies(own, []), own);
    const DUE = await import("../inference/loanDue.js");
    const info = DUE.dueInfo({ rows: schedules[0].entries, transactions: after, accountId: "L", anchor: { asOfDate: "2026-09-30", nextEmiDueDate: "2026-12-05" } });
    assert.deepStrictEqual([info.source, info.day, info.debitDay, info.state], ["printed", 5, 15, "standing"], "the 15th debits against a printed 5th, and the same habit before the summary too: a standing habit, recorded, no question");
  });
  await t("a debit the person answered 'not an EMI' is never changed: it is reported as a disagreement; one already tied is left alone; a one-time label does not keep a debit from tying", () => {
    const store = base(); const schedules = PS.planSchedulesOf(store, "2026-12-05");
    const rows = own.map((x) => (x.id === "d7" ? { ...x, emiPeriod: "" } : x.id === "d8" ? { ...x, emiPeriod: "2026-11" } : x.id === "d6" ? { ...x, frequencyClass: "One-Time" } : x));
    const m = Tie.matchStatementLines({ lines: f.lines, transactions: rows, accountId: "L" });
    const r = Tie.statementTies({ matched: m.matched, transactions: rows, schedules, accountId: "L" });
    assert.deepStrictEqual(r.disagree.map((x) => x.txnId), ["d7"]); assert.deepStrictEqual(r.already, ["d8"]); assert.deepStrictEqual(r.tied, []);
    assert.ok(r.noMonth.some((x) => x.txnId === "d6"), "d6 has no month on the plan, but was not refused for being one-time");
    const rows2 = own.slice(5, 7).map((x) => (x.id === "d6" ? { ...x, date: "2026-10-15", frequencyClass: "One-Time" } : { ...x, date: "2026-11-15" }));
    const m2 = Tie.matchStatementLines({ lines: [f.lines[6], f.lines[7]], transactions: rows2, accountId: "L" });
    assert.deepStrictEqual(Tie.statementTies({ matched: m2.matched, transactions: rows2, schedules, accountId: "L" }).tied.map((x) => [x.txnId, x.period]), [["d6", "2026-10"], ["d7", "2026-11"]]);
  });
  await t("the statement is kept as a document with its span as coverage, and changes no outstanding, plan or adjustment", () => {
    const store = base();
    const before = [Object.keys(store.positions).length, Object.keys(store.loanAdjustments || {}).length, Sel.loanSummary(store, "L", "2026-12-05").outstanding];
    const r = C.commitLoanStatement(store, { accountId: "L", fields: f, fileName: "stmt.pdf", today: "2026-12-05", nowMs: 5, matchedCount: 8 });
    assert.deepStrictEqual(r.problems, []); assert.ok(r.ok && r.coverage); assert.strictEqual(r.documentId, "loanstatement:L:2026-12-05");
    const docs = C.loanStatementsOf(r.store, "L"); assert.strictEqual(docs.length, 1);
    assert.deepStrictEqual([docs[0].periodFrom, docs[0].periodTo, docs[0].borrowers, docs[0].loanAccountNumber, docs[0].receiptCount, docs[0].matchedCount], ["2026-04-01", "2026-12-05", ["AGRAWAL ANKITA", "GUPTA SAMEER"], "669423827", 8, 8]);
    assert.deepStrictEqual(Sel.coveredSpansOf(r.store, "L"), [{ from: "2026-04-01", to: "2026-12-05" }]);
    assert.deepStrictEqual([Object.keys(r.store.positions).length, Object.keys(r.store.loanAdjustments || {}).length, Sel.loanSummary(r.store, "L", "2026-12-05").outstanding], before);
    assert.strictEqual(C.commitLoanStatement(store, { accountId: "nope", fields: f, today: "2026-12-05" }).ok, false);
    const noSpan = C.commitLoanStatement(store, { accountId: "L", fields: S.loanStatementFields({ ...printed, periodFrom: null }), today: "2026-12-05", nowMs: 6 });
    assert.ok(noSpan.ok && noSpan.coverage === false && Sel.coveredSpansOf(noSpan.store, "L").length === 0);
  });
  await t("the statement finds its loan by the number it prints, with the same rules as a summary", () => {
    const loans = [{ id: "L", loanAccountNumber: "669423827" }, { id: "X", loanAccountNumber: "11112222" }];
    assert.deepStrictEqual(Rev.matchLoanForSummary(f, loans).accountId, "L");
    assert.strictEqual(Rev.matchLoanForSummary(f, [{ id: "X", loanAccountNumber: "11112222" }]).accountId, null);
    assert.strictEqual(Rev.matchLoanForSummary(f, [{ id: "N" }]).candidates[0], "N");
  });
  await t("721: printed principal and interest totals are read as printed, never computed, kept on the document, and shown in the Debt screen's words; none printed, nothing shown", () => {
    const g = S.loanStatementFields({ ...printed, principalPaid: 1250000, interestPaid: 0, totalsFrom: "01-APR-26", totalsTo: "05-DEC-26" });
    assert.deepStrictEqual([g.principalPaid, g.interestPaid, g.totalsFrom, g.totalsTo], [1250000, 0, "2026-04-01", "2026-12-05"], "a printed 0 is a real figure");
    const bad = S.loanStatementFields({ ...printed, principalPaid: -5, interestPaid: "12", totalsFrom: "05-DEC-26", totalsTo: "01-APR-26" });
    assert.deepStrictEqual([bad.principalPaid, bad.interestPaid, bad.totalsFrom, bad.totalsTo], [null, null, null, null]);
    assert.deepStrictEqual([f.principalPaid, f.interestPaid], [null, null], "the sample prints none");
    const r = C.commitLoanStatement(base(), { accountId: "L", fields: g, fileName: "stmt.pdf", today: "2026-12-05", nowMs: 7, matchedCount: 8 });
    assert.ok(r.ok); const tt = C.printedTotalsOf(r.store, "L");
    assert.deepStrictEqual(tt, { principalPaid: 1250000, interestPaid: 0, from: "2026-04-01", to: "2026-12-05", docDate: "2026-12-05" });
    assert.ok(/₹12,50,000 of principal repaid and ₹0 of interest paid from 2026-04-01 to 2026-12-05\./.test(C.printedTotalsWords(tt)) && /the plan going forward does not use them/.test(C.printedTotalsWords(tt)));
    const plain = C.commitLoanStatement(base(), { accountId: "L", fields: f, today: "2026-12-05", nowMs: 8 });
    assert.strictEqual(C.printedTotalsOf(plain.store, "L"), null); assert.strictEqual(C.printedTotalsWords(null), "");
    const noDates = C.commitLoanStatement(base(), { accountId: "L", fields: S.loanStatementFields({ ...printed, principalPaid: 500 }), today: "2026-12-05", nowMs: 9 });
    assert.deepStrictEqual([C.printedTotalsOf(noDates.store, "L").from, C.printedTotalsOf(noDates.store, "L").to], ["2026-04-01", "2026-12-05"], "undated totals are taken as covering the statement's own period");
    assert.deepStrictEqual(Sel.loanSummary(r.store, "L", "2026-12-05").outstanding, Sel.loanSummary(base(), "L", "2026-12-05").outstanding, "no figure of the plan moves");
  });
  console.log(`\n${pass} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
