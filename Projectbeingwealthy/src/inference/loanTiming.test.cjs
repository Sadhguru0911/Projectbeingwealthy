/** Tests for moving the row a debit pays for (backlog 681; the timing setting was retired by 731). Run: node src/inference/loanTiming.test.cjs */
(async () => {
  const T = await import("./loanTiming.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };

  const row = (period, emi = 40000) => ({ period, emi, principal: emi - 8000, interest: 8000, openingBalance: 1000000, closingBalance: 960000 });
  const sched = (o = {}) => ({ id: "s1", accountId: "loan", importedAt: 1, entries: ["2026-01", "2026-02", "2026-03", "2026-04"].map((p) => row(p)), ...o });
  const debit = (id, date, o = {}) => ({ id, date, amount: 40000, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "loan", accountId: "bank", ...o });

  // ---- tieChoices / retieDebit
  const dated = sched({ entries: ["2026-01", "2026-02"].map((p) => ({ ...row(p), dueDate: p + "-05" })) });
  check("731: the choices carry each row's due date when there is one", T.tieChoices({ schedules: [dated], transactions: [], txn: debit("z", "2026-02-03") }).map((c) => [c.period, c.dueDate]), [["2026-01", "2026-01-05"], ["2026-02", "2026-02-05"]]);
  const tx = [debit("a", "2026-02-03", { emiPeriod: "2026-01" }), debit("b", "2026-03-03", { emiPeriod: "2026-02" }), debit("c", "2026-04-03", { emiPeriod: "" })];
  const ch = T.tieChoices({ schedules: [sched()], transactions: tx, txn: tx[0] });
  check("the choices are the loan's months, oldest first, with who already pays for each", ch.map((c) => [c.period, c.takenBy, c.isCurrent]), [["2026-01", null, true], ["2026-02", "b", false], ["2026-03", null, false], ["2026-04", null, false]]);
  check("a debit not linked to a loan has no choices", T.tieChoices({ schedules: [sched()], transactions: tx, txn: { id: "z" } }), []);
  const moved = T.retieDebit(tx, [sched()], "a", "2026-03");
  check("moving a debit to a free month writes that month on it and nothing else", moved.map((t) => t.emiPeriod), ["2026-03", "2026-02", ""]);
  check("the input is not touched", tx[0].emiPeriod, "2026-01");
  check("a month another debit pays for is refused", T.retieDebit(tx, [sched()], "a", "2026-02") === tx, true);
  check("a month the schedule does not have is refused", T.retieDebit(tx, [sched()], "a", "2031-01") === tx, true);
  check("'not an EMI' is written as an empty month", T.retieDebit(tx, [sched()], "a", "").map((t) => t.emiPeriod), ["", "2026-02", ""]);
  check("a debit answered 'not an EMI' can be tied to a month", T.retieDebit(tx, [sched()], "c", "2026-04").map((t) => t.emiPeriod), ["2026-01", "2026-02", "2026-04"]);
  check("the same answer changes nothing (the same array)", T.retieDebit(tx, [sched()], "a", "2026-01") === tx, true);
  check("a row that is not a linked debit payment is refused", T.retieDebit([{ id: "x", category: "Expense" }], [sched()], "x", "2026-01")[0].emiPeriod, undefined);
  check("an unknown id changes nothing", T.retieDebit(tx, [sched()], "nope", "2026-01") === tx, true);

  console.log(fail ? `FAILED ${fail}, passed ${pass}` : `ALL ${pass} PASSED`); process.exit(fail ? 1 : 0);
})();
