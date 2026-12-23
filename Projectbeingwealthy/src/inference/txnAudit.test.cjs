/** Tests for the audit drawer's content and the loan month list (backlog 686). Run: node src/inference/txnAudit.test.cjs */
(async () => {
  const A = await import("./txnAudit.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };

  const row = (period, emi = 40000, o = {}) => ({ period, openingBalance: 1000000, emi, principal: emi - 8000, interest: 8000, closingBalance: 960000, ...o });
  const sched = (o = {}) => ({ id: "s1", accountId: "loan", importedAt: 1, entries: [row("2025-12"), row("2026-01"), row("2026-02"), row("2026-03"), row("2026-04"), row("2026-05")], ...o });
  const debit = (id, date, amount, o = {}) => ({ id, date, amount, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "loan", accountId: "bank", frequencyClass: "Recurring", ...o });
  const accounts = [{ id: "bank", nickname: "HDFC Savings", institution: "HDFC", uploadHistory: [{ batchId: "b1", fileName: "feb.pdf", importedAt: 5, periodStart: "2026-02-01", periodEnd: "2026-02-28" }] }, { id: "loan", nickname: "Home loan", institution: "HDFC" }];

  // ---- the drawer
  const t = debit("a", "2026-02-05", 40000, { description: "NACH/HDFC LTD/EMI", merchant: "HDFC Ltd", aiMerchant: "HDFC Limited", matchKeyId: "mk1", importBatchId: "b1", emiPeriod: "2026-01", necessity: "Necessary" });
  const d = A.buildTxnAudit(t, { accounts, schedules: [sched()], matchKeys: { mk1: { text: "hdfc limited" } }, groupOf: () => "Loans" });
  check("the drawer says what the bank printed, who it was read as, and the match key", [d.printed, d.readAs, d.matchKey, d.account], ["NACH/HDFC LTD/EMI", "HDFC Limited", "hdfc limited", "HDFC Savings"]);
  check("how it was filed, with the group read through the app's group map", d.filed, { category: "Transfer", subCategory: "Debt Payment", necessity: "Necessary", frequencyClass: "Recurring", group: "Loans" });
  check("the loan it is linked to", d.loan, { id: "loan", name: "Home loan" });
  check("a tied debit shows the month it pays for, with that month's split", d.emi, { answered: "tied", period: "2026-01", label: "January 2026", row: { emi: 40000, principal: 32000, interest: 8000, openingBalance: 1000000, closingBalance: 960000, dueDate: null } });
  check("where it came from: the file, when it was imported and the span it covers", d.source, { fileName: "feb.pdf", importedAt: 5, periodStart: "2026-02-01", periodEnd: "2026-02-28" });
  check("a debit the person said is not an EMI says so", A.buildTxnAudit(debit("b", "2026-02-05", 1, { emiPeriod: "" }), { accounts }).emi, { answered: "not an EMI" });
  check("a debit never asked about has no EMI part", A.buildTxnAudit(debit("c", "2026-02-05", 1), { accounts }).emi, null);
  check("a tied month the schedule no longer has is still shown, with no split", A.buildTxnAudit(debit("e", "2026-02-05", 1, { emiPeriod: "2031-01" }), { accounts, schedules: [sched()] }).emi.row, null);
  check("a transaction with no loan, no batch and no key still builds", (() => { const x = A.buildTxnAudit({ id: "z", date: "2026-01-01", amount: 5, direction: "debit", accountId: "bank" }, { accounts }); return [x.loan, x.source, x.matchKey, x.emi, x.filed.group]; })(), [null, null, null, null, null]);
  check("a batch the account no longer lists is shown as a source with no details", A.buildTxnAudit({ id: "z", date: "2026-01-01", amount: 5, direction: "debit", accountId: "bank", importBatchId: "gone" }, { accounts }).source, { fileName: null, importedAt: null, periodStart: null, periodEnd: null });

  // ---- the month list
  const list = (txns, o = {}) => A.buildLoanScheduleList({ schedules: [sched()], transactions: txns, accountId: "loan", today: "2026-04-10", coverageOf: () => "covered", ...o });
  const at = (L, p) => L.months.find((m) => m.period === p);
  const L1 = list([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-01" }), debit("b", "2026-03-05", 40000, { emiPeriod: "2026-02" })]);
  check("a tied month is paid, and names its debit", [at(L1, "2026-01").status, at(L1, "2026-01").txn], ["paid", { id: "a", date: "2026-02-05", amount: 40000 }]);
  check("months come in order with the schedule's own figures", [L1.months.map((m) => m.period), at(L1, "2026-02").emi, at(L1, "2026-02").principal, at(L1, "2026-02").interest], [["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05"], 40000, 32000, 8000]);
  check("a past month with no debit, in a month the statements cover, is 'no debit'", at(L1, "2025-12").status, "no debit");
  check("the same month, where no statement covers the month the debit would be in, is 'not checked', never missed", at(list([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-01" })], { coverageOf: () => "none" }), "2025-12").status, "not checked");
  check("a partly covered month is not enough to say no debit was made", at(list([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-01" })], { coverageOf: () => "partial" }), "2025-12").status, "not checked");
  check("a loan with no linked bank debit at all has nobody to check, so 'not checked', and says why", [at(list([]), "2026-01").status, at(list([]), "2026-01").why], ["not checked", "no bank debit is linked to this loan"]);
  check("not checked because of a missing statement says which month", at(list([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-01" })], { coverageOf: () => "none" }), "2025-12").why, "no statement covers 2026-01");
  check("no printed due date and fewer than two ties that agree: a row is expected the month after its own, so March's row is still due on 10 April", at(L1, "2026-03").status, "due");
  check("April's row is due too", at(L1, "2026-04").status, "due");
  check("a period that has not started is future", at(L1, "2026-05").status, "future");
  const adv = list([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-02" }), debit("b", "2026-03-05", 40000, { emiPeriod: "2026-03" })]);
  check("two ties that left in their own row's month teach the month shift 0: the debit is expected in the row's own month, so April is due and a past row with no debit is flagged", [at(adv, "2026-04").status, at(adv, "2026-04").debitMonth, at(adv, "2026-01").status], ["due", "2026-04", "no debit"]);
  const pend = list([debit("p", "2026-04-02", 40000)]);
  check("a debit that fits but is not confirmed yet is 'to confirm' and opens", [at(pend, "2026-03").status, at(pend, "2026-03").txn.id], ["to confirm", "p"]);
  check("two debits tied to one month: the earlier is the one shown", at(list([debit("a", "2026-02-20", 40000, { emiPeriod: "2026-01" }), debit("z", "2026-02-05", 40000, { emiPeriod: "2026-01" })]), "2026-01").txn.id, "z");
  check("the coverage question is asked of the bank that pays, for the month the debit lands in", (() => { const asked = []; list([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-01" })], { coverageOf: (id, m) => { asked.push(id + ":" + m); return "covered"; } }); return asked.includes("bank:2026-01"); })(), true);
  check("a loan with no schedule gives no list", A.buildLoanScheduleList({ schedules: [], transactions: [], accountId: "loan", today: "2026-04-10" }), null);
  check("another loan's debits are not counted", at(list([debit("x", "2026-02-05", 40000, { emiPeriod: "2026-01", linkedAccountId: "other" })]), "2026-01").status, "not checked");
  check("a credit (refund) tied to a month is not a payment", at(list([debit("x", "2026-02-05", 40000, { emiPeriod: "2026-01", direction: "credit" })]), "2026-01").status, "not checked");
  check("a debit the person said is not an EMI leaves the month unpaid", at(list([debit("x", "2026-02-05", 40000, { emiPeriod: "" })]), "2026-01").status, "no debit");

  // ---- rows with printed due dates (731): one rule, the due date
  const dueRow = (period, o = {}) => row(period, 40000, { dueDate: period + "-05", ...o });
  const dueSched = { id: "p", accountId: "loan", importedAt: 0, generated: true, entries: ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05"].map((p) => dueRow(p, { notBefore: "2025-12-31" })) };
  const DL = A.buildLoanScheduleList({ schedules: [dueSched], transactions: [debit("a", "2026-01-15", 40000, { emiPeriod: "2026-01" }), debit("b", "2026-02-15", 40000, { emiPeriod: "2026-02" })], accountId: "loan", today: "2026-04-10", coverageOf: () => "covered", anchor: { asOfDate: "2025-12-31", nextEmiDueDate: "2026-01-05" } });
  check("a row carries its due date, and the loan's reading says printed, debits on the 15th, and (nothing before the summary showed that habit) a newer summary is asked for", [at(DL, "2026-03").dueDate, DL.due.source, DL.due.debitDay, DL.due.state, DL.due.askNewerSummary], ["2026-03-05", "printed", 15, "changed", true]);
  check("March's debit is expected on the 15th, in March, which has passed: with the statements covering it, it is 'no debit'; April's is still ahead of 10 April", [at(DL, "2026-03").status, at(DL, "2026-04").status, at(DL, "2026-04").debitMonth], ["no debit", "due", "2026-04"]);
  check("the drawer for a tied debit shows the row's due date", A.buildTxnAudit(debit("a", "2026-01-15", 40000, { emiPeriod: "2026-01" }), { accounts, schedules: [dueSched] }).emi.row.dueDate, "2026-01-05");

  console.log(`txnAudit: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
