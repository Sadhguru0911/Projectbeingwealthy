/** Backlog 750: the Debt screen's card data. Run: node src/loans/debtCard.test.cjs */
(async () => {
  const assert = require("assert");
  const { ordinal, monthYear, keyTermsOf, scheduleWindow, debtTopOf, extendMonths } = await import("./debtCard.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const money = (n) => "Rs " + n;
  const mk = (period, status) => ({ period, status });

  t("ordinal: 1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 31st; anything else is null", () => {
    assert.deepStrictEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal), ["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "31st"]);
    assert.strictEqual(ordinal(0), null); assert.strictEqual(ordinal(32), null); assert.strictEqual(ordinal(null), null); assert.strictEqual(ordinal("x"), null);
  });
  t("monthYear gives a plain month; a non-month comes back as it was, empty as a dash", () => {
    assert.strictEqual(monthYear("2027-01"), "Jan 2027"); assert.strictEqual(monthYear("2026-12-05"), "Dec 2026");
    assert.strictEqual(monthYear("soon"), "soon"); assert.strictEqual(monthYear(null), "—"); assert.strictEqual(monthYear("2026-13"), "2026-13");
  });

  const months = [mk("2026-09", "paid"), mk("2026-10", "paid"), mk("2026-11", "paid"), mk("2026-12", "due"), mk("2027-01", "future"), mk("2027-02", "future")];
  t("key terms: six terms in order, each tagged printed or worked out", () => {
    const k = keyTermsOf({ terms: { sanctionedAmount: 15955853, endDate: "2027-02-05" }, rate: 7.4, emi: 157269, due: { day: 5, source: "printed" }, months, planEnd: "2027-02", money });
    assert.deepStrictEqual(k.map((x) => x.key), ["loanAmount", "rate", "emi", "dueDay", "emisLeft", "lastEmi"]);
    assert.deepStrictEqual(k.map((x) => x.value), ["Rs 15955853", "7.4% a year", "Rs 157269", "5th of each month", 3, "Feb 2027"]);
    assert.deepStrictEqual(k.map((x) => x.tag), ["printed", "printed", "printed", "printed", "worked out", "printed"]);
  });
  t("the due day read from the debits is 'worked out'; the last EMI is 'worked out' when the summary printed no end date or a different one", () => {
    const base = { rate: 7.4, emi: 1, months, planEnd: "2027-02", money };
    assert.strictEqual(keyTermsOf({ ...base, terms: {}, due: { day: 15, source: "debits" } }).find((x) => x.key === "dueDay").tag, "worked out");
    assert.strictEqual(keyTermsOf({ ...base, terms: {}, due: null }).find((x) => x.key === "lastEmi").tag, "worked out");
    assert.strictEqual(keyTermsOf({ ...base, terms: { endDate: "2030-01-01" }, due: null }).find((x) => x.key === "lastEmi").tag, "worked out");
  });
  t("a term that is not known says so; nothing is invented", () => {
    const k = keyTermsOf({ terms: null, rate: null, emi: null, due: null, months: [], planEnd: null, money });
    assert.ok(k.every((x) => x.value === "—" && x.tag === "not known"), JSON.stringify(k));
  });
  t("EMIs left counts the months due, to confirm or ahead; a month with no debit found is not counted as left", () => {
    const m = [mk("2026-10", "no debit"), mk("2026-11", "paid"), mk("2026-12", "to confirm"), mk("2027-01", "future")];
    assert.strictEqual(keyTermsOf({ months: m, money }).find((x) => x.key === "emisLeft").value, 2);
  });
  t("the last EMI falls back to the last month of the schedule when no end is given", () => {
    assert.strictEqual(keyTermsOf({ months, money }).find((x) => x.key === "lastEmi").value, "Feb 2027");
  });

  t("window: three before the next unpaid row and six from it, with the counts left out", () => {
    const m = Array.from({ length: 20 }, (_, i) => mk("p" + String(i).padStart(2, "0"), i < 10 ? "paid" : i === 10 ? "due" : "future"));
    const w = scheduleWindow(m);
    assert.deepStrictEqual(w.behind.map((x) => x.period), ["p07", "p08", "p09"]); assert.deepStrictEqual(w.ahead.map((x) => x.period), ["p10", "p11", "p12", "p13", "p14", "p15"]);
    assert.strictEqual(w.hiddenBefore, 7); assert.strictEqual(w.hiddenAfter, 4); assert.strictEqual(w.total, 20);
  });
  t("window: a month with no debit found sits among the rows before the next one and is shown", () => {
    const m = [mk("a", "paid"), mk("b", "paid"), mk("c", "no debit"), mk("d", "due"), mk("e", "future")];
    const w = scheduleWindow(m);
    assert.deepStrictEqual(w.behind.map((x) => x.status), ["paid", "paid", "no debit"]); assert.deepStrictEqual(w.ahead.map((x) => x.period), ["d", "e"]);
  });
  t("window: a loan with fewer rows than the window shows them all; a finished loan has nothing ahead; no rows gives nothing", () => {
    let w = scheduleWindow([mk("a", "due")]); assert.strictEqual(w.behind.length, 0); assert.strictEqual(w.ahead.length, 1); assert.strictEqual(w.hiddenAfter, 0);
    w = scheduleWindow([mk("a", "paid"), mk("b", "paid"), mk("c", "paid"), mk("d", "paid")]); assert.strictEqual(w.ahead.length, 0); assert.strictEqual(w.behind.length, 3); assert.strictEqual(w.hiddenBefore, 1);
    w = scheduleWindow([]); assert.deepStrictEqual([w.behind.length, w.ahead.length, w.total], [0, 0, 0]); assert.strictEqual(scheduleWindow(null).total, 0);
  });
  t("window: the counts can be changed", () => {
    const m = [mk("a", "paid"), mk("b", "paid"), mk("c", "due"), mk("d", "future"), mk("e", "future")];
    const w = scheduleWindow(m, { behind: 1, ahead: 2 });
    assert.deepStrictEqual(w.behind.map((x) => x.period), ["b"]); assert.deepStrictEqual(w.ahead.map((x) => x.period), ["c", "d"]); assert.strictEqual(w.hiddenAfter, 1); assert.strictEqual(w.hiddenBefore, 1);
  });

  t("the loan amount is read from sanctionedAmount, or loanAmount when that is what a reader gave", () => {
    assert.strictEqual(keyTermsOf({ terms: { loanAmount: 500 }, money }).find((x) => x.key === "loanAmount").value, "Rs 500");
    assert.strictEqual(keyTermsOf({ terms: { sanctionedAmount: 700, loanAmount: 500 }, money }).find((x) => x.key === "loanAmount").value, "Rs 700");
  });
  t("extendMonths adds the plan's later months as future, on the same day of the month", () => {
    const list = [{ period: "2026-11", status: "paid", dueDate: "2026-11-05" }, { period: "2026-12", status: "due", dueDate: "2026-12-05" }];
    const plan = [{ period: "2026-12", emi: 10, principal: 6, interest: 4, closingBalance: 90 }, { period: "2027-01", emi: 10, principal: 6, interest: 4, closingBalance: 84 }, { period: "2027-02", emi: 10, principal: 6, interest: 4, closingBalance: 78 }, { period: "2027-03", emi: 0, principal: 0, interest: 0, closingBalance: 0 }];
    const out = extendMonths(list, plan);
    assert.deepStrictEqual(out.map((m) => m.period), ["2026-11", "2026-12", "2027-01", "2027-02"]);
    assert.deepStrictEqual(out.slice(2).map((m) => [m.status, m.dueDate, m.closingBalance]), [["future", "2027-01-05", 84], ["future", "2027-02-05", 78]]);
    assert.strictEqual(out[0], list[0]);
  });
  t("extendMonths clamps a day past the month's end, and gives month names when no due date is known", () => {
    const out = extendMonths([{ period: "2026-12", status: "due", dueDate: "2026-12-31" }], [{ period: "2027-02", emi: 1, principal: 1, interest: 0, closingBalance: 0 }]);
    assert.strictEqual(out[1].dueDate, "2027-02-28");
    const none = extendMonths([{ period: "2026-12", status: "due", dueDate: null }], [{ period: "2027-01", emi: 1, principal: 1, interest: 0, closingBalance: 0 }]);
    assert.strictEqual(none[1].dueDate, null); assert.strictEqual(none[1].label, "Jan 2027");
  });
  t("extendMonths with no plan, or a plan inside the list, adds nothing; with no list it takes the plan", () => {
    const list = [{ period: "2026-12", status: "due" }];
    assert.deepStrictEqual(extendMonths(list, []), list); assert.deepStrictEqual(extendMonths(list, null), list);
    assert.deepStrictEqual(extendMonths(list, [{ period: "2026-12", emi: 1 }]), list);
    assert.strictEqual(extendMonths(null, [{ period: "2027-01", emi: 1 }]).length, 1);
  });
  t("top tiles: owed adds up, EMIs add up, debt-free by is the latest last EMI", () => {
    const d = debtTopOf([{ owed: 100, emi: 10, lastPeriod: "2030-05" }, { owed: 50, emi: 5, lastPeriod: "2036-10" }, { owed: 20, emi: null, lastPeriod: null }]);
    assert.deepStrictEqual([d.owed, d.emiPerMonth, d.emiCount, d.debtFreeBy, d.debtFreeLoans], [170, 15, 2, "2036-10", 2]);
  });
  t("top tiles: no loans gives zeros and no debt-free date", () => {
    const d = debtTopOf([]); assert.deepStrictEqual([d.owed, d.emiPerMonth, d.debtFreeBy], [0, 0, null]); assert.strictEqual(debtTopOf(null).emiCount, 0);
  });
  console.log("all passed (" + pass + ")");
})().catch((e) => { console.error(e); process.exit(1); });
