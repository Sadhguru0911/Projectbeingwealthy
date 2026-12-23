/** The generated plan as a schedule the EMI ties read, under the one due-date rule (backlog 698, reset by 731 steps 2 to 4). Run: node src/inference/loanPlanSchedule.test.cjs */
(async () => {
  const assert = require("assert");
  const M = await import("./loanEmiMatch.js");
  const A = await import("./txnAudit.js");
  const PS = await import("./loanPlanSchedule.js");
  const St = await import("../model/store.js");
  const { importV1Backup } = await import("../model/importV1.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const deb = (id, date, extra) => ({ id, date, amount: 20000, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", accountId: "B", ...(extra || {}) });
  const anchorOf = (terms, asOf) => ({ accountId: "L", asOfDate: asOf || "2026-09-30", outstanding: 1000000, state: "printed", principalRecovered: 100000, interestRecovered: 50000, terms: { currentRate: 9, rateAsOfSummary: 9, currentEmi: 20000, remainingMonths: 70, firstEmiDate: "2024-01-05", originalTermMonths: 84, ...terms } });
  const base = (terms, asOf) => { const s = importV1Backup({ beingWealthyBackup: true, data: { accounts: [{ id: "L", type: "debt", institution: "H", nickname: "Plot", lastKnownBalance: 0 }], transactions: [], debtSchedules: [] } }, { residue: true }).store; const r = St.addLoanAnchor(s, anchorOf(terms, asOf), { documentId: "d" }); assert.deepStrictEqual(r.problems, []); return r.store; };

  t("an anchored loan's plan is offered as a schedule up to next month, from the month after the summary, oldest import, with a due date on each row", () => {
    const ps = PS.planSchedulesOf(base({ nextEmiDueDate: "2026-10-05" }), "2026-12-05");
    assert.strictEqual(ps.length, 1); assert.deepStrictEqual([ps[0].accountId, ps[0].importedAt, ps[0].generated, ps[0].paymentTiming, ps[0].timingBasis], ["L", 0, true, undefined, undefined]);
    assert.deepStrictEqual(ps[0].entries.map((e) => e.period), ["2026-10", "2026-11", "2026-12", "2027-01"]);
    assert.deepStrictEqual(ps[0].entries.map((e) => e.dueDate), ["2026-10-05", "2026-11-05", "2026-12-05", "2027-01-05"]);
    assert.ok(ps[0].entries.every((e) => e.emi === 20000 && e.notBefore === "2026-09-30"));
    assert.deepStrictEqual(PS.planSchedulesOf(St.emptyStore(), "2026-12-05"), []);
  });
  t("no due date printed: the rows carry NO date. The fixed day of 5 that was assumed before is gone (backlog 729)", () => {
    const ps = PS.planSchedulesOf(base({ nextEmiDueDate: null }), "2026-12-05");
    assert.ok(ps[0].entries.every((e) => e.dueDate === null), JSON.stringify(ps[0].entries.map((e) => e.dueDate)));
  });
  t("a printed next due date that is not the first EMI after the as-of date (a summary printed later, or a date before the as-of date) keeps only its DAY: the first row is the next such day after the as-of date (one rule, no day-count threshold)", () => {
    let ps = PS.planSchedulesOf(base({ nextEmiDueDate: "2026-12-05" }), "2026-12-05"); // as of 30 Sep, next due printed 5 Dec: 66 days on
    assert.deepStrictEqual(ps[0].entries.map((e) => e.dueDate), ["2026-10-05", "2026-11-05", "2026-12-05", "2027-01-05"]);
    ps = PS.planSchedulesOf(base({ nextEmiDueDate: "2026-09-05" }), "2026-12-05"); // printed before the as-of date
    assert.deepStrictEqual(ps[0].entries.map((e) => e.dueDate).slice(0, 2), ["2026-10-05", "2026-11-05"]);
    ps = PS.planSchedulesOf(base({ nextEmiDueDate: "2026-11-05" }), "2026-12-05"); // 734 (9 Dec): 36 days after is no longer taken as it is: the 5 Oct EMI is not in the 30 Sep outstanding, so it stays the first row
    assert.strictEqual(ps[0].entries[0].dueDate, "2026-10-05");
  });
  t("a printed due day of 31 is clamped to the month end in the shorter months", () => {
    const ps = PS.planSchedulesOf(base({ nextEmiDueDate: "2026-10-31" }), "2027-02-05");
    assert.deepStrictEqual(ps[0].entries.map((e) => e.dueDate).slice(0, 5), ["2026-10-31", "2026-11-30", "2026-12-31", "2027-01-31", "2027-02-28"]);
  });
  t("EMI debits tie to the generated plan in order; a saved schedule still wins any month it covers", () => {
    const store = base({ nextEmiDueDate: "2026-10-05" }); const plan = PS.planSchedulesOf(store, "2026-12-05");
    const debits = [deb("a", "2026-10-05"), deb("b", "2026-11-05"), deb("x", "2026-11-20", { amount: 55000 })];
    const { matches, unmatched } = M.matchEmiDebits({ transactions: debits, schedules: plan });
    assert.deepStrictEqual(matches.map((m) => [m.txnId, m.period, m.dueDate]), [["a", "2026-10", "2026-10-05"], ["b", "2026-11", "2026-11-05"]]);
    assert.strictEqual(unmatched.find((u) => u.txnId === "x").reason, "extra", "a different-sized debit 15 days after an EMI is not the next instalment");
    const real = { id: "s2", accountId: "L", importedAt: 9, entries: [{ period: "2026-10", emi: 22000, principal: 12000, interest: 10000, openingBalance: 1e6, closingBalance: 9.9e5 }] };
    const both = M.loanSchedule([...plan, real]);
    assert.strictEqual(both.rows["2026-10"].emi, 22000, "the saved schedule's month wins"); assert.strictEqual(both.rows["2026-11"].emi, 20000, "the plan fills what the schedule does not cover");
  });
  t("a debit on or before the summary's as-of date is already in the outstanding: it pays no plan row", () => {
    const plan = PS.planSchedulesOf(base({ nextEmiDueDate: "2026-10-05" }), "2026-12-05");
    const { matches, unmatched } = M.matchEmiDebits({ transactions: [deb("p", "2026-09-15"), deb("q", "2026-09-30")], schedules: plan });
    assert.deepStrictEqual(matches, []); assert.deepStrictEqual(unmatched.map((u) => [u.txnId, u.reason]), [["p", "no row"], ["q", "no row"]]);
  });
  t("the 15th debit against a summary of 30 Sep that prints the next due as 5 Nov (734, 9 Dec): the 5 Oct EMI is not skipped, so the 15 Oct debit pays the 5 Oct row, 15 Nov pays 5 Nov, and the reading says 10 days after", () => {
    const store = base({ nextEmiDueDate: "2026-11-05" }); const plan = PS.planSchedulesOf(store, "2026-12-05");
    const debits = [deb("a", "2026-10-15"), deb("b", "2026-11-15")];
    const { matches } = M.matchEmiDebits({ transactions: debits, schedules: plan });
    assert.deepStrictEqual(matches.map((m) => [m.txnId, m.period, m.dueDate]), [["a", "2026-10", "2026-10-05"], ["b", "2026-11", "2026-11-05"]]);
    const list = A.buildLoanScheduleList({ schedules: plan, transactions: debits.map((d, i) => ({ ...d, emiPeriod: ["2026-10", "2026-11"][i] })), accountId: "L", today: "2026-12-07", coverageOf: () => "covered", anchor: { asOfDate: "2026-09-30", nextEmiDueDate: "2026-11-05" } });
    assert.strictEqual(list.due.leadDays, -10); assert.strictEqual(list.months[0].status, "paid"); assert.strictEqual(list.months[1].status, "paid");
  });
  console.log(`\n${pass} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
