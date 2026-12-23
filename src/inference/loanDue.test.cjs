/** 731 steps 2 to 4: the due day and where it came from. Run: node src/inference/loanDue.test.cjs */
(async () => {
  const assert = require("assert");
  const D = await import("./loanDue.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const deb = (id, date, amt) => ({ id, date, amount: amt || 100000, category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", direction: "debit" });
  const rowsFrom = (first, n) => D.dueDatesFrom(first, n).map((d) => ({ period: d.slice(0, 7), dueDate: d, emi: 100000, notBefore: "2026-09-30" }));

  t("due dates run on the same day each month and a 29 to 31 is clamped to the month end", () => {
    assert.deepStrictEqual(D.dueDatesFrom("2027-01-31", 4), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
    assert.strictEqual(D.dueDatesFrom("2028-01-30", 2)[1], "2028-02-29");
    assert.deepStrictEqual(D.dueDatesFrom("not a date", 3), []);
  });
  t("day helpers: gap round the month end, ordinals, day arithmetic", () => {
    assert.strictEqual(D.dayGap(5, 15), -10); assert.strictEqual(D.dayGap(15, 5), 10); assert.strictEqual(D.dayGap(1, 29), 2);
    assert.strictEqual(D.ordinal(5), "5th"); assert.strictEqual(D.ordinal(1), "1st"); assert.strictEqual(D.ordinal(22), "22nd"); assert.strictEqual(D.ordinal(11), "11th");
    assert.strictEqual(D.addDays("2026-12-30", 3), "2027-01-02"); assert.strictEqual(D.daysBetween("2026-11-15", "2026-12-05"), 20);
  });
  const rows = rowsFrom("2026-10-05", 12), anchor = { asOfDate: "2026-09-30", nextEmiDueDate: "2026-10-05" };
  t("printed day with debits on or within 3 days of it: they agree", () => {
    const i = D.dueInfo({ rows, transactions: [deb("a", "2026-10-05"), deb("b", "2026-11-06")], accountId: "L", anchor });
    assert.strictEqual(i.source, "printed"); assert.strictEqual(i.day, 5); assert.strictEqual(i.state, "agree"); assert.strictEqual(i.askNewerSummary, false);
  });
  t("a printed day and nothing else: printed-only, no lead", () => {
    const i = D.dueInfo({ rows, transactions: [], accountId: "L", anchor }); assert.strictEqual(i.state, "printed-only"); assert.strictEqual(i.leadDays, null); assert.strictEqual(i.day, 5);
  });
  t("debits on the 15th before AND after the summary against a printed 5th: a standing habit, recorded, no question", () => {
    const tx = [deb("p1", "2026-08-15"), deb("p2", "2026-09-15"), deb("a", "2026-10-15"), deb("b", "2026-11-15")];
    const i = D.dueInfo({ rows, transactions: tx, accountId: "L", anchor });
    assert.strictEqual(i.state, "standing"); assert.strictEqual(i.leadDays, -10, "the first debit after the summary, 15 Oct, against the first row due 5 Oct: 10 days after"); assert.strictEqual(i.debitDay, 15); assert.strictEqual(i.askNewerSummary, false);
  });
  t("debits on the 5th before the summary, two on the 20th after it: the due date has probably changed, a newer summary is asked for", () => {
    const tx = [deb("p1", "2026-08-05"), deb("p2", "2026-09-05"), deb("a", "2026-10-20"), deb("b", "2026-11-20")];
    const i = D.dueInfo({ rows, transactions: tx, accountId: "L", anchor });
    assert.strictEqual(i.state, "changed"); assert.strictEqual(i.askNewerSummary, true); assert.strictEqual(i.debitDay, 20);
  });
  t("the lead follows the printed next due date: a first row due 5 Nov and a first debit on 15 Oct is 21 days BEFORE the due date", () => {
    const r2 = rowsFrom("2026-11-05", 12);
    const i = D.dueInfo({ rows: r2, transactions: [deb("p1", "2026-08-15"), deb("p2", "2026-09-15"), deb("a", "2026-10-15"), deb("b", "2026-11-15")], accountId: "L", anchor: { asOfDate: "2026-10-14", nextEmiDueDate: "2026-11-05" } });
    assert.strictEqual(i.leadDays, 21); assert.strictEqual(i.state, "standing");
    assert.ok(/21 days before the due date/.test(D.dueReading(i)[1].text));
  });
  t("one odd debit does not ask; two in a row do", () => {
    const one = D.dueInfo({ rows, transactions: [deb("p", "2026-09-05"), deb("a", "2026-10-05"), deb("b", "2026-11-20")], accountId: "L", anchor });
    assert.strictEqual(one.askNewerSummary, false);
    const two = D.dueInfo({ rows, transactions: [deb("p", "2026-09-05"), deb("a", "2026-10-20"), deb("b", "2026-11-20")], accountId: "L", anchor });
    assert.strictEqual(two.askNewerSummary, true);
  });
  t("the stop condition: after a newer summary prints the same day, the same pattern is a standing habit and the question stops", () => {
    const tx = [deb("p", "2026-09-05"), deb("a", "2026-10-20"), deb("b", "2026-11-20")];
    const newer = { asOfDate: "2026-11-30", nextEmiDueDate: "2026-12-05" };
    const i = D.dueInfo({ rows: rowsFrom("2026-12-05", 10), transactions: tx, accountId: "L", anchor: newer });
    assert.strictEqual(i.askNewerSummary, false); assert.strictEqual(i.state, "standing"); assert.strictEqual(i.debitDay, 20);
  });
  t("no printed day: the day comes from the debits once two agree; one debit says nothing; nothing is invented", () => {
    const rs = [1, 2, 3].map((n) => ({ period: "2026-1" + n, emi: 100000 }));
    let i = D.dueInfo({ rows: rs, transactions: [deb("a", "2026-10-15"), deb("b", "2026-11-16"), deb("c", "2026-12-15")], accountId: "L", anchor: null });
    assert.strictEqual(i.source, "debits"); assert.strictEqual(i.day, 15); assert.strictEqual(i.state, "debits-only");
    i = D.dueInfo({ rows: rs, transactions: [deb("a", "2026-10-15")], accountId: "L", anchor: null });
    assert.strictEqual(i.source, null); assert.strictEqual(i.day, null); assert.strictEqual(i.state, "none");
    i = D.dueInfo({ rows: rs, transactions: [deb("a", "2026-10-03"), deb("b", "2026-11-17")], accountId: "L", anchor: null });
    assert.strictEqual(i.source, null, "two debits far apart show no day");
  });
  t("only EMI-sized debits count: a part-payment or a one-time payment is not a due-day sign", () => {
    const i = D.dueInfo({ rows: [{ period: "2026-10", emi: 100000 }], transactions: [deb("a", "2026-10-02", 500000), { ...deb("b", "2026-11-02"), frequencyClass: "One-Time" }], accountId: "L", anchor: null });
    assert.strictEqual(i.n, 0); assert.strictEqual(i.source, null);
  });
  t("the expected debit date is the due date moved by the lead; none without a printed due date", () => {
    assert.strictEqual(D.expectedDebitDate({ dueDate: "2026-12-05" }, { leadDays: 0 }), "2026-12-05");
    assert.strictEqual(D.expectedDebitDate({ dueDate: "2026-12-05" }, { leadDays: -10 }), "2026-12-15");
    assert.strictEqual(D.expectedDebitDate({ period: "2026-12" }, { leadDays: 3 }), null);
  });
  t("the month shift between tied debits and rows is learned from two agreeing ties, else null", () => {
    const tie = (id, date, p) => ({ ...deb(id, date), emiPeriod: p });
    assert.strictEqual(D.monthShiftOf([tie("a", "2026-11-02", "2026-10"), tie("b", "2026-12-02", "2026-11")], "L"), 1);
    assert.strictEqual(D.monthShiftOf([tie("a", "2026-11-02", "2026-11")], "L"), null);
    assert.strictEqual(D.monthShiftOf([tie("a", "2026-11-02", "2026-10"), tie("b", "2026-12-02", "2026-12")], "L"), null);
  });
  t("the screen lines say what was decided: printed, from debits, unknown, the pattern, the newer-summary ask, the alerts held back", () => {
    const ids = (i) => D.dueReading(i).map((x) => x.id);
    assert.deepStrictEqual(ids({ source: "printed", state: "printed-only", day: 5 }), ["due-day"]);
    assert.ok(/due on the 5th/.test(D.dueReading({ source: "printed", state: "printed-only", day: 5 })[0].text));
    const st = D.dueReading({ source: "printed", state: "standing", day: 5, printedDay: 5, debitDay: 15, leadDays: -10 });
    assert.ok(/15th, 10 days after the due date/.test(st[1].text)); // a debit on the 15th against a due 5th is AFTER the due date
    const early = D.dueReading({ source: "printed", state: "standing", day: 15, printedDay: 15, debitDay: 5, leadDays: 10 });
    assert.ok(/5th, 10 days before the due date/.test(early[1].text));
    assert.deepStrictEqual(ids({ source: "printed", state: "changed", day: 5, printedDay: 5, debitDay: 20, leadDays: -15, askNewerSummary: true }), ["due-day", "pattern", "newer-summary"]);
    assert.deepStrictEqual(ids({ source: "debits", state: "debits-only", day: 15 }), ["due-day", "alerts-held"]);
    assert.deepStrictEqual(ids({ source: null, state: "none" }), ["due-day"]);
    assert.ok(/oldest unpaid month close to its date/.test(D.dueReading({ source: null, state: "none" })[0].text) && /share a loan summary/.test(D.dueReading({ source: null, state: "none" })[0].text), "732: month-only rows say how the first debit is matched and how to settle it");
  });
  t("a printed next due date that is not the first EMI after the as-of date is re-aligned on its day, and the reading says so", () => {
    assert.deepStrictEqual(D.firstDueAfter("2026-09-30", "2026-10-05"), { date: "2026-10-05", aligned: false });
    assert.deepStrictEqual(D.firstDueAfter("2026-09-30", "2026-11-14"), { date: "2026-10-14", aligned: true }, "734: a printed date a month and a half on no longer skips the October EMI");
    assert.deepStrictEqual(D.firstDueAfter("2026-09-30", "2026-12-05"), { date: "2026-10-05", aligned: true });
    assert.deepStrictEqual(D.firstDueAfter("2026-09-04", "2026-09-05"), { date: "2026-09-05", aligned: false });
    assert.deepStrictEqual(D.firstDueAfter("2026-09-30", "2026-09-05"), { date: "2026-10-05", aligned: true });
    assert.strictEqual(D.firstDueAfter("2026-09-30", null), null);
    const i = D.dueInfo({ rows: rowsFrom("2026-10-05", 6), transactions: [], accountId: "L", anchor: { asOfDate: "2026-09-30", nextEmiDueDate: "2026-12-05" } });
    assert.strictEqual(i.aligned.firstDue, "2026-10-05"); assert.ok(D.dueReading(i).some((l) => l.id === "due-aligned" && /Only the day of the month is used/.test(l.text)));
    assert.strictEqual(D.dueInfo({ rows: rowsFrom("2026-10-05", 6), transactions: [], accountId: "L", anchor }).aligned, null);
  });
  t("an anchor as the selectors return it (terms nested) reads the same as a flat one", () => {
    const nested = { asOfDate: "2026-09-30", outstanding: 1, terms: { nextEmiDueDate: "2026-12-05", currentEmi: 40000 } };
    const i = D.dueInfo({ rows: rowsFrom("2026-10-05", 6), transactions: [], accountId: "L", anchor: nested });
    assert.strictEqual(i.aligned && i.aligned.firstDue, "2026-10-05");
    assert.strictEqual(D.flatAnchor(nested).currentEmi, 40000); assert.strictEqual(D.flatAnchor(null), null);
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
