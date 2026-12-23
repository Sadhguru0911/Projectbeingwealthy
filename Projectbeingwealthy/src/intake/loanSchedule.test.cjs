/** Tests for the loan schedule reading (backlog 668 and 669). Run: node src/intake/loanSchedule.test.cjs
 *  The data is a real HDFC amortisation page (page 1 of 7, Jan 2022 to Sep 2023, 23 rows, 2 of them disbursements)
 *  as printed, and what Gemini read from a flat scan of it on 3 Dec 2026 (7 cells slightly off, range periods). */
(async () => {
  const L = await import("./loanSchedule.js");
  let pass = 0, fail = 0;
  const check = (l, a, e) => { const ok = JSON.stringify(a) === JSON.stringify(e); ok ? pass++ : (fail++, console.log("FAIL:", l, "\n  expected:", JSON.stringify(e), "\n  actual:  ", JSON.stringify(a))); };

  // from, to, opening, prep/adj/disb, rate, emi, months, emi receivable, interest, principal, closing
  const PAGE = [
  ["2022-01-01","2022-01-31",8758210,0,6.7,77260,1,77260,48900,28360,8729850],
  ["2022-02-01","2022-02-28",8729850,0,6.7,77260,1,77260,48742,28518,8701332],
  ["2022-03-01","2022-03-01",8701332,4379105,0,0,0,0,0,0,13080437],
  ["2022-03-01","2022-03-31",13080437,0,6.7,115388,1,115388,73032,42356,13038081],
  ["2022-04-01","2022-04-30",13038081,0,6.7,115388,1,115388,72796,42592,12995489],
  ["2022-05-01","2022-05-01",12995489,2189552,0,0,0,0,0,0,15185041],
  ["2022-05-01","2022-05-31",15185041,0,6.7,133954,1,133954,84783,49171,15135870],
  ["2022-06-01","2022-06-30",15135870,0,6.7,133954,1,133954,84509,49445,15086425],
  ["2022-07-01","2022-07-31",15086425,0,7.6,133954,1,133954,95547,38407,15048018],
  ["2022-08-01","2022-08-31",15048018,0,7.6,133954,1,133954,95304,38650,15009368],
  ["2022-09-01","2022-09-30",15009368,0,7.6,133954,1,133954,95059,38895,14970473],
  ["2022-10-01","2022-10-31",14970473,0,8.6,133954,1,133954,107288,26666,14943807],
  ["2022-11-01","2022-11-30",14943807,0,8.6,133954,1,133954,107097,26857,14916950],
  ["2022-12-01","2022-12-31",14916950,0,8.6,133954,1,133954,106905,27049,14889901],
  ["2023-01-01","2023-01-31",14889901,0,8.95,133954,1,133954,111054,22900,14867001],
  ["2023-02-01","2023-02-28",14867001,0,8.95,133954,1,133954,110883,23071,14843930],
  ["2023-03-01","2023-03-31",14843930,0,8.95,133954,1,133954,110711,23243,14820687],
  ["2023-04-01","2023-04-30",14820687,0,9.2,133954,1,133954,113625,20329,14800358],
  ["2023-05-01","2023-05-31",14800358,0,9.2,133954,1,133954,113469,20485,14779873],
  ["2023-06-01","2023-06-30",14779873,0,9.2,133954,1,133954,113312,20642,14759231],
  ["2023-07-01","2023-07-31",14759231,0,9.2,133954,1,133954,113154,20800,14738431],
  ["2023-08-01","2023-08-31",14738431,0,9.2,133954,1,133954,112995,20959,14717472],
  ["2023-09-01","2023-09-30",14717472,0,9.2,133954,1,133954,112834,21120,14696352],
  ];
  const asRead = (r) => ({ fromDate: r[0], toDate: r[1], openingBalance: r[2], adjustment: r[3] || null, rate: r[4], emi: r[5], months: r[6], emiReceivable: r[7], interest: r[8], principal: r[9], closingBalance: r[10] });

  // dates
  check("DD-MMM-YY", L.parseLoanDate("31-JAN-22"), "2022-01-31");
  check("DD Mon YYYY", L.parseLoanDate("1 Mar 2022"), "2022-03-01");
  check("ISO", L.parseLoanDate("2022-03-01"), "2022-03-01");
  check("DD/MM/YYYY", L.parseLoanDate("28/02/2023"), "2023-02-28");
  check("not a real day", L.parseLoanDate("31-FEB-22"), "");
  check("not a date", L.parseLoanDate("Installment 4"), "");
  check("range as printed", L.parsePeriodRange("01-JAN-22 to 31-JAN-22"), { from: "2022-01-01", to: "2022-01-31" });
  check("range with a dash", L.parsePeriodRange("01-MAR-22 - 01-MAR-22"), { from: "2022-03-01", to: "2022-03-01" });
  check("a single date gives the from date", L.parsePeriodRange("2022-03-01"), { from: "2022-03-01", to: "" });

  // the page, read perfectly
  const perfect = L.buildLoanRows(PAGE.map(asRead));
  check("21 instalments and 2 disbursements", [perfect.entries.length, perfect.adjustments.length, perfect.skippedCount], [21, 2, 0]);
  check("every instalment keyed by a different month", new Set(perfect.entries.map((e) => e.period)).size, 21);
  check("Jan 2022 and Jan 2023 do not meet", perfect.entries.filter((e) => e.period.endsWith("-01")).map((e) => e.period), ["2022-01", "2023-01"]);
  check("disbursement amounts and kind", perfect.adjustments.map((a) => [a.fromDate, a.kind, a.amount]), [["2022-03-01", "disbursement", 4379105], ["2022-05-01", "disbursement", 2189552]]);
  check("every row reconciles", perfect.entries.filter((e) => !e.reconciled).length + perfect.adjustments.filter((a) => !a.reconciled).length, 0);
  check("every instalment's interest matches its rate", perfect.entries.filter((e) => e.rateOk !== true).length, 0);
  check("the rows connect, disbursements counted", L.checkLoanContinuity(perfect.entries, perfect.adjustments), []);
  check("without the adjustments the same rows show 2 gaps", L.checkLoanContinuity(perfect.entries, []).length, 2);
  check("rate and columns are carried", [perfect.entries[0].rate, perfect.entries[0].months, perfect.entries[0].emiReceivable, perfect.entries[0].toDate], [6.7, 1, 77260, "2022-01-31"]);

  // a prepayment: the balance falls, the sign comes from the balances
  const pre = L.buildLoanRows([{ fromDate: "2024-01-10", toDate: "2024-01-10", openingBalance: 1000000, adjustment: 200000, emi: 0, principal: 0, interest: 0, closingBalance: 800000 }]);
  check("prepayment is negative", [pre.adjustments[0].kind, pre.adjustments[0].amount, pre.adjustments[0].reconciled], ["prepayment", -200000, true]);
  // a row that carries a prepayment and an instalment together
  const both = L.buildLoanRows([{ fromDate: "2024-02-01", toDate: "2024-02-29", openingBalance: 1000000, adjustment: 100000, emi: 10000, principal: 2000, interest: 8000, closingBalance: 898000 }]);
  check("adjustment inside an instalment row reconciles", [both.entries.length, both.adjustments.length, both.entries[0].adjustment, both.entries[0].reconciled], [1, 0, -100000, true]);
  // an old-style row (a plain period, no new fields) is read as it always was
  const old = L.buildLoanRows([{ period: "2026-03", openingBalance: 1000, emi: 120, principal: 100, interest: 20, closingBalance: 900 }]);
  check("old shape: month key and arithmetic unchanged", [old.entries[0].period, old.entries[0].reconciled, old.entries[0].rate, old.entries[0].rateOk], ["2026-03", true, undefined, null]);
  check("a row that is all zero is skipped", L.buildLoanRows([{ period: "2026-03", openingBalance: 0, emi: 0, principal: 0, interest: 0, closingBalance: 0 }]).skippedCount, 1);

  // what Gemini read (range periods, header wrong, 7 cells off)
  const GEMINI = [
  ["01-JAN-22 to 31-JAN-22",8766210,77260,28360,48950,8729850],
  ["01-FEB-22 to 28-FEB-22",8729850,77260,28518,48742,8701332],
  ["01-MAR-22 to 31-MAR-22",8701332,0,0,0,13080437],
  ["01-MAR-22 to 31-MAR-22",13080437,115398,42355,73073,13038081],
  ["01-APR-22 to 30-APR-22",13038081,115398,42592,72796,12995489],
  ["01-MAY-22 to 01-MAY-22",12995489,0,0,0,15185041],
  ["01-MAY-22 to 31-MAY-22",15185041,133954,49171,84783,15135870],
  ["01-JUN-22 to 30-JUN-22",15135870,133954,49445,84509,15086425],
  ["01-JUL-22 to 31-JUL-22",15086425,133954,38407,95547,15048018],
  ["01-AUG-22 to 31-AUG-22",15048018,133954,38650,95304,15009368],
  ["01-SEP-22 to 30-SEP-22",15009368,133954,38895,95059,14970473],
  ["01-OCT-22 to 31-OCT-22",14970473,133954,26666,107288,14943807],
  ["01-NOV-22 to 30-NOV-22",14943807,133954,26857,107097,14916950],
  ["01-DEC-22 to 31-DEC-22",14916950,133954,27049,106905,14889901],
  ["01-JAN-23 to 31-JAN-23",14889901,133954,22900,111054,14867001],
  ["01-FEB-23 to 28-FEB-23",14867001,133954,23071,110883,14843930],
  ["01-MAR-23 to 31-MAR-23",14843930,133954,23243,110711,14820687],
  ["01-APR-23 to 30-APR-23",14820687,133954,20329,113625,14800358],
  ["01-MAY-23 to 31-MAY-23",14800358,133954,20485,113469,14779873],
  ["01-JUN-23 to 30-JUN-23",14779873,133954,20642,113312,14759231],
  ["01-JUL-23 to 31-JUL-23",14759231,133954,20800,113154,14738431],
  ["01-AUG-23 to 31-AUG-23",14738431,133954,20959,112995,14717472],
  ["01-SEP-23 to 30-SEP-23",14717472,133954,21120,112836,14696352],
  ];
  const read = L.buildLoanRows(GEMINI.map((a, i) => ({ period: a[0], openingBalance: a[1], emi: a[2], principal: a[3], interest: a[4], closingBalance: a[5], rate: PAGE[i][4] || undefined })));
  check("range periods are accepted: 21 instalments, 2 disbursements, none skipped", [read.entries.length, read.adjustments.length, read.skippedCount], [21, 2, 0]);
  check("21 different months, not 12", new Set(read.entries.map((e) => e.period)).size, 21);
  check("first row's period and dates", [read.entries[0].period, read.entries[0].fromDate, read.entries[0].toDate], ["2022-01", "2022-01-01", "2022-01-31"]);
  check("disbursement rows are found from the balances alone", read.adjustments.map((a) => a.amount), [4379105, 2189552]);
  const flagged = read.entries.filter((e) => !e.reconciled).map((e) => e.period);
  check("rows whose own arithmetic fails", flagged, ["2022-01", "2022-03", "2022-04"]);
  const rateFlag = read.entries.filter((e) => e.rateOk === false).map((e) => e.period);
  check("rows whose interest does not fit the rate", rateFlag, ["2022-01", "2022-03"]);
  check("continuity: the slips are inside rows, the chain between rows holds", L.checkLoanContinuity(read.entries, read.adjustments), []);

  // loan-level terms
  check("terms: only what was read", L.cleanLoanTerms({ sanctionedAmount: 16900000, currentRate: 9.2, originalTermMonths: 180, currentEmi: 157269, rateType: "floating", productCode: " 576 - RESIDENT PLOT PURCHASE LOAN ", documentDate: "2023-12-08" }),
    { sanctionedAmount: 16900000, currentRate: 9.2, originalTermMonths: 180, currentEmi: 157269, rateType: "floating", productCode: "576 - RESIDENT PLOT PURCHASE LOAN", documentDate: "2023-12-08" });
  check("terms: nulls, zero, blank and a made-up date are left out", L.cleanLoanTerms({ sanctionedAmount: null, currentRate: 0, originalTermMonths: undefined, currentEmi: "157269", rateType: "variable", productCode: "  ", documentDate: "2026-02-30" }), {});

  // a due date the lender prints is kept on the row
  const withDue = L.buildLoanRows([{ ...asRead(PAGE[0]), dueDate: "05-FEB-22" }, { ...asRead(PAGE[1]), dueDate: "not a date" }]);
  check("a printed due date is read; an unreadable one is left out", [withDue.entries[0].dueDate, withDue.entries[1].dueDate], ["2022-02-05", undefined]);



  // what the document says in words, and the first EMI date (3 Dec)
  check("a printed mode is kept with its words; anything else is dropped", [L.cleanLoanTerms({ emiMode: "EMI in advance", emiModeText: " EMI in advance " }), L.cleanLoanTerms({ emiMode: "monthly" }), L.cleanLoanTerms({ emiMode: "Arrears", firstEmiDate: "05-FEB-22" })],
    [{ emiMode: "advance", emiModeText: "EMI in advance" }, {}, { emiMode: "arrears", firstEmiDate: "2022-02-05" }]);

  // rows that print only a due date, a month, or an instalment number (3 Dec, backlog 678)
  check("months are read from the labels lenders print; a bare 01/26 is not read", [L.parseLoanMonth("Jan 2026"), L.parseLoanMonth("JANUARY-26"), L.parseLoanMonth("2026-1"), L.parseLoanMonth("01/2026"), L.parseLoanMonth("01/26"), L.parseLoanMonth("05-Feb-2026")], ["2026-01", "2026-01", "2026-01", "2026-01", "", ""]);
  check("months are added across a year end, both ways", [L.addMonths("2026-01", -1), L.addMonths("2026-12", 1), L.addMonths("2026-03", -14)], ["2025-12", "2027-01", "2025-01"]);
  const amounts = (n, o) => ({ openingBalance: 1000 - n, emi: 120, principal: 100, interest: 20, closingBalance: 900 - n, ...o });
  const mixed = L.buildLoanRows([amounts(0, { dueDate: "05-Feb-2026" }), amounts(1, { instalmentNumber: 2 }), amounts(2, { month: "Jan 2026" }), amounts(3, { period: "05-Mar-2026" }), amounts(4, { period: "not a period" })]);
  check("a due date, a number, a month and a single date in the period text all keep their row; only a row with none is skipped", [mixed.entries.map((e) => [e.period || null, e.dueDate || null, e.instalmentNumber || null]), mixed.skippedCount],
    [[[null, "2026-02-05", null], [null, null, 2], ["2026-01", null, null], [null, "2026-03-05", null]], 1]);
  check("a single date in the period text is a due date, never a From date", L.buildLoanRows([amounts(0, { period: "05-FEB-22" })]).entries.map((e) => [e.period || null, e.fromDate || null, e.dueDate]), [[null, null, "2022-02-05"]]);
  check("a From to To range still gives the From month", L.buildLoanRows([amounts(0, { period: "01-JAN-22 to 31-JAN-22" })]).entries.map((e) => [e.period, e.dueDate || null]), [["2022-01", null]]);
  const dueOnly = L.buildLoanRows([0, 1, 2].map((i) => amounts(i * 100, { dueDate: `2026-0${i + 2}-05` }))).entries;
  const place = (o) => { const r = L.placeLoanRows({ entries: dueOnly, ...o }); return [r.entries.map((e) => e.period || null), r.needs, r.unplaced]; };
  check("731: due dates give the due date's own month, whatever the lender's timing (one rule), and keep the due date", [place({}), L.placeLoanRows({ entries: dueOnly }).entries.map((e) => e.dueDate)], [[["2026-02", "2026-03", "2026-04"], null, 0], ["2026-02-05", "2026-03-05", "2026-04-05"]]);
  const numbered = L.buildLoanRows([2, 3, 4].map((n, i) => amounts(i * 100, { instalmentNumber: n }))).entries;
  const placeN = (o) => { const r = L.placeLoanRows({ entries: numbered, ...o }); return [r.entries.map((e) => e.period || null), r.needs, r.entries.map((e) => e.dueDate || null)]; };
  check("731: instalment numbers with the first EMI on 5 Feb 2026: number 1 is due 5 Feb, so number 2 is due in March", placeN({ firstEmiDate: "2026-02-05" }), [["2026-03", "2026-04", "2026-05"], null, ["2026-03-05", "2026-04-05", "2026-05-05"]]);
  check("instalment numbers with no first EMI date: it is asked for", placeN({}), [[null, null, null], "firstEmiDate", [null, null, null]]);
  check("a first EMI day of 31 is clamped to the month end in the rows after it", L.placeLoanRows({ entries: numbered, firstEmiDate: "2026-01-31" }).entries.map((e) => e.dueDate), ["2026-02-28", "2026-03-31", "2026-04-30"]);
  check("a row that already has its period is never moved", L.placeLoanRows({ entries: [{ ...amounts(0), period: "2026-01", dueDate: "2026-02-05" }] }).entries.map((e) => e.period), ["2026-01"]);
  check("a prepayment printed with only its date sits in that date's own month", L.buildLoanRows([{ dueDate: "2026-03-10", openingBalance: 1000, adjustment: -200, emi: 0, principal: 0, interest: 0, closingBalance: 800 }]).adjustments.map((a) => [a.period, a.kind]), [["2026-03", "prepayment"]]);

  // 731: a row is the month it falls due; a disbursement belongs to the interest period before that, so by date it can sit one row early. The chain is joined by the arithmetic.
  const row = (period, open, close) => ({ period, dueDate: period + "-05", openingBalance: open, closingBalance: close });
  const dueRows = [row("2022-02", 1000, 900), row("2022-03", 900, 800), row("2022-04", 1500, 1400), row("2022-05", 1400, 1300)];
  const disb = { period: "2022-03", openingBalance: 800, closingBalance: 1500 };
  check("731: a disbursement dated before the row it affects joins the chain by its arithmetic, whichever month it is dated in", [L.checkLoanContinuity(dueRows, [disb]), L.checkLoanContinuity(dueRows, [{ ...disb, period: "2022-04" }])], [[], []]);
  check("731: a break that no adjustment closes is still a gap, and an adjustment that joins nothing closes nothing", [L.checkLoanContinuity(dueRows, []).map((g) => g.afterPeriod), L.checkLoanContinuity(dueRows, [{ ...disb, closingBalance: 1600 }]).map((g) => g.afterPeriod)], [["2022-03"], ["2022-03"]]);
  check("731: two adjustments in a row are followed in date order", L.checkLoanContinuity(dueRows, [{ period: "2022-03", openingBalance: 800, closingBalance: 1000 }, { period: "2022-03", openingBalance: 1000, closingBalance: 1500 }]), []);

  console.log(`loanSchedule: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
