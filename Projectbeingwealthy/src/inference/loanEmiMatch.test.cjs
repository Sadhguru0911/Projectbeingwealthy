/** Tests for matching a bank EMI debit to a loan schedule month (backlog 679). Run: node src/inference/loanEmiMatch.test.cjs */
(async () => {
  const M = await import("./loanEmiMatch.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };

  const row = (period, emi, o = {}) => ({ period, openingBalance: 1000000, emi, principal: emi - 8000, interest: 8000, closingBalance: 1000000 - (emi - 8000), ...o });
  const sched = (o = {}) => ({ id: "s1", accountId: "loan", importedAt: 1, entries: [row("2025-12", 40000), row("2026-01", 40000), row("2026-02", 40000), row("2026-03", 41000)], ...o });
  const debit = (id, date, amount, o = {}) => ({ id, date, amount, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "loan", accountId: "bank", frequencyClass: "Recurring", ...o });
  const run = (txns, schedules = [sched()]) => { const r = M.matchEmiDebits({ transactions: txns, schedules }); return [r.matches.map((m) => `${m.txnId}:${m.period}`), r.unmatched.map((u) => `${u.txnId}:${u.reason}`)]; };

  // 731: one rule. No printed due date on these rows: a debit pays the OLDEST unpaid row in its month or the month either side.
  check("a debit on 5 Feb pays the oldest unpaid row near it, January", run([debit("a", "2026-02-05", 40000)]), [["a:2026-01"], []]);
  check("the debits that follow take the rows that follow, one row each (the sequence, not a setting, decides)", run([debit("a", "2026-02-01", 40000), debit("b", "2026-03-01", 40000)]), [["a:2026-01", "b:2026-02"], []]);
  check("across a year end: a debit on 3 Jan 2026 pays the December row", run([debit("a", "2026-01-03", 40000)]), [["a:2025-12"], []]);
  check("an amount that is not the EMI is not matched, and says so", run([debit("a", "2026-02-05", 52000)]), [[], ["a:amount"]]);
  check("Rs 5 either way still fits (rounding)", run([debit("a", "2026-02-05", 40005), debit("b", "2026-03-05", 40006)]), [["a:2026-01"], ["b:amount"]]);
  check("the EMI receivable the row prints also counts", run([debit("a", "2026-02-05", 39500)], [sched({ entries: [row("2026-01", 40000, { emiReceivable: 39500 })] })]), [["a:2026-01"], []]);
  check("a one-time payment is a lump sum, not an instalment", run([debit("a", "2026-02-05", 40000, { frequencyClass: "One-Time" })]), [[], ["a:one-time"]]);
  check("a debit far from every row is not matched", run([debit("a", "2026-01-05", 40000), debit("b", "2026-09-05", 40000)]), [["a:2025-12"], ["b:no row"]]);
  check("a close second debit (within 20 days of an EMI already paid) is not the next instalment: it is extra", run([debit("a", "2026-02-05", 40000), debit("b", "2026-02-20", 40000)]), [["a:2026-01"], ["b:extra"]]);
  check("a debit the person already tied still holds its row, and the close one is extra", run([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-01" }), debit("b", "2026-02-20", 40000)]), [[], ["b:extra"]]);
  check("a debit the person already tied holds its row: the next debit a month on takes the next row", run([debit("a", "2026-02-05", 40000, { emiPeriod: "2026-01" }), debit("b", "2026-03-05", 40000)]), [["b:2026-02"], []]);
  check("every row near a debit already paid: taken", run([debit("a", "2026-01-05", 40000, { emiPeriod: "2025-12" }), debit("b", "2026-01-25", 40000, { emiPeriod: "2026-01" }), debit("c", "2026-02-25", 40000, { emiPeriod: "2026-02" }), debit("d", "2026-03-25", 41000, { emiPeriod: "2026-03" }), debit("e", "2026-04-25", 41000)]), [[], ["e:taken"]]);
  check("a debit the person said was not an EMI is left alone", run([debit("a", "2026-02-05", 40000, { emiPeriod: "" })]), [[], []]);
  check("a payment linked to something other than a loan with a schedule is never touched", run([debit("a", "2026-02-05", 40000, { linkedAccountId: "card" }), debit("b", "2026-02-05", 40000, { linkedAccountId: undefined }), debit("c", "2026-02-05", 40000, { category: "Expense" })]), [[], []]);
  check("a credit (a refund of an EMI) is not an EMI", run([debit("a", "2026-02-05", 40000, { direction: "credit" })]), [[], []]);
  check("the newest schedule wins for a row both cover (a restructured EMI)", run([debit("a", "2026-04-05", 41000)], [sched(), sched({ id: "s2", importedAt: 2, entries: [row("2026-03", 41000)] })]), [["a:2026-03"], []]);
  check("a loan with no rows is not matched", run([debit("a", "2026-02-05", 40000)], [sched({ entries: [] })]), [[], []]);

  // rows with a printed due date (a saved schedule with a due date, or a plan from a summary that prints the next due date): a debit within 31 days of the due date
  const dated = (first, notBefore) => ({ id: "p", accountId: "loan", importedAt: 0, generated: !!notBefore, entries: [0, 1, 2, 3].map((i) => { const [y, m] = first.split("-").map(Number); const mm = m + i, yy = y + Math.floor((mm - 1) / 12), m2 = ((mm - 1) % 12) + 1, ym = `${yy}-${String(m2).padStart(2, "0")}`; return row(ym, 40000, { dueDate: ym + "-05", ...(notBefore ? { notBefore } : {}) }); }) });
  check("a plan row is never paid by a debit on or before the summary's as-of date: it is already in the outstanding", run([debit("a", "2026-09-15", 40000)], [dated("2026-10", "2026-09-30")]), [[], ["a:no row"]]);
  check("a debit 10 days after the due date and the ones after it pay the rows in order", run([debit("a", "2026-10-15", 40000), debit("b", "2026-11-15", 40000)], [dated("2026-10", "2026-09-30")]), [["a:2026-10", "b:2026-11"], []]);
  const early = M.matchEmiDebits({ transactions: [debit("a", "2026-10-15", 40000)], schedules: [{ ...dated("2026-10", "2026-09-30"), entries: dated("2026-10", "2026-09-30").entries.map((e, i) => ({ ...e, dueDate: ["2026-11-05", "2026-12-05", "2027-01-05", "2027-02-05"][i] })) }] });
  check("a debit 21 days BEFORE the first due date pays the first row (the first unpaid EMI), and the match carries the due date", [early.matches[0].period, early.matches[0].dueDate], ["2026-10", "2026-11-05"]);
  check("a debit more than 31 days from every due date is not matched", run([debit("a", "2026-12-20", 40000)], [{ ...dated("2026-10", "2026-09-30"), entries: dated("2026-10", "2026-09-30").entries.slice(0, 1) }]), [[], ["a:no row"]]);
  check("a close second debit is extra even with printed due dates", run([debit("a", "2026-10-15", 40000), debit("b", "2026-10-28", 40000)], [dated("2026-10", "2026-09-30")]), [["a:2026-10"], ["b:extra"]]);

  // the card
  const d = { accounts: [{ id: "loan", nickname: "HDFC Home Loan" }], fmtDate: (x) => x, fmtMoney: (n) => "Rs " + n };
  const txns = [debit("a", "2026-02-05", 40000), debit("b", "2026-03-05", 40000), debit("c", "2026-04-05", 41000)];
  const cards = M.buildLoanEmiCards(txns, [sched()], d);
  check("one card for the loan, with every debit that fits and the month each pays for", [cards.length, cards[0].ask, cards[0].periods, cards[0].txnIds, cards[0].choices], [1, "Are these your HDFC Home Loan EMIs?", ["2026-01", "2026-02", "2026-03"], ["a", "b", "c"], [M.EMI_YES, M.EMI_NO]]);
  check("a card for one debit asks about one", M.buildLoanEmiCards([txns[0]], [sched()], d)[0].ask, "Is this your HDFC Home Loan EMI?");
  check("each row says which month it pays for and the schedule's EMI", cards[0].emiRows[0], { label: "2026-02-05 · Rs 40000", text: "pays for January 2026 (the schedule's EMI is Rs 40000)" });
  const dueCards = M.buildLoanEmiCards([debit("a", "2026-10-15", 40000)], [dated("2026-10", "2026-09-30")], d);
  check("a row with a printed due date says the EMI due on that date", dueCards[0].emiRows[0].text, "pays the EMI due on 2026-10-05 (the schedule's EMI is Rs 40000)");
  check("the card explains the rule in plain words, no arrears or advance", [/oldest EMI/.test(cards[0].why), /arrears|advance/.test(cards[0].why)], [true, false]);
  check("no card when nothing fits", M.buildLoanEmiCards([debit("a", "2026-02-05", 99)], [sched()], d), []);
  const yes = M.answerLoanEmiCard(txns, cards[0], M.EMI_YES);
  check("Yes writes the month on each debit and nothing else", [yes.map((t) => t.emiPeriod), yes[0].date, yes[0].amount, yes[0].category], [["2026-01", "2026-02", "2026-03"], "2026-02-05", 40000, "Transfer"]);
  check("after Yes the card is gone", M.buildLoanEmiCards(yes, [sched()], d), []);
  const no = M.answerLoanEmiCard(txns, cards[0], M.EMI_NO);
  check("No writes an empty month, so they are not offered again", [no.map((t) => t.emiPeriod), M.buildLoanEmiCards(no, [sched()], d).length], [["", "", ""], 0]);
  check("any other answer (Not now) changes nothing, not even the array", M.answerLoanEmiCard(txns, cards[0], "Not now") === txns, true);
  check("a debit that arrives later gets its own card", M.buildLoanEmiCards([...yes, debit("d", "2026-05-05", 41000)], [sched({ paymentTiming: "arrears", entries: [...sched().entries, row("2026-04", 41000)] })], d).map((c) => c.periods), [["2026-04"]]);

  // 731: a debit that lands on a row's due date pays that row, even when an older unpaid row is also in its 31-day window (5 Nov is 31 days after 5 Oct)
  const datedOct = () => sched({ entries: ["2026-10", "2026-11", "2026-12"].map((p) => row(p, 40000, { dueDate: p + "-05" })) });
  check("731: debits on 5 Nov and 5 Dec pay the rows due on 5 Nov and 5 Dec, leaving October unpaid", run([debit("a", "2026-11-05", 40000), debit("b", "2026-12-05", 40000)], [datedOct()]), [["a:2026-11", "b:2026-12"], []]);
  check("731: a debit on the 15th, 10 days late, is no due date, so it pays the oldest unpaid row it is near", run([debit("a", "2026-10-15", 40000), debit("b", "2026-11-15", 40000)], [datedOct()]), [["a:2026-10", "b:2026-11"], []]);
  check("731: a debit within 3 days of a due date pays that row, before or after it", run([debit("a", "2026-11-02", 40000), debit("b", "2026-12-08", 40000)], [datedOct()]), [["a:2026-11", "b:2026-12"], []]);

  // 731 step 5: an EMI the person confirmed as changed is expected in the months after (the second month at the new amount is an ordinary EMI)
  check("731: a larger debit is not an EMI until the person says it is; once a debit of that amount is tied to its month, the next one at that amount is matched", [
    run([debit("a", "2026-11-05", 45000)], [datedOct()]),
    run([debit("a", "2026-11-05", 45000, { emiPeriod: "2026-11" }), debit("b", "2026-12-05", 45000)], [datedOct()]),
  ], [[[], ["a:amount"]], [["b:2026-12"], []]]);

  console.log(`loanEmiMatch: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
