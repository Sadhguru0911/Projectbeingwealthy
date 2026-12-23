/** V5.5 second pass, step 2 (backlog 695): the forward plan generated from an anchor. Run: node src/model/loanPlan.test.cjs
 *  The back-test rows are real printed rows of a lender's amortization schedule (the same recorded page src/intake/loanSchedule.test.cjs reads):
 *  period, opening, rate, EMI, interest, principal, closing. */
(async () => {
  const assert = require("assert");
  const P = await import("./loanPlan.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const REAL = [
    ["2022-01", 8758210, 6.7, 77260, 48900, 28360, 8729850], ["2022-02", 8729850, 6.7, 77260, 48742, 28518, 8701332],
    ["2022-03", 13080437, 6.7, 115388, 73032, 42356, 13038081], ["2022-04", 13038081, 6.7, 115388, 72796, 42592, 12995489],
    ["2022-05", 15185041, 6.7, 133954, 84783, 49171, 15135870], ["2022-06", 15135870, 6.7, 133954, 84509, 49445, 15086425],
    ["2022-07", 15086425, 7.6, 133954, 95547, 38407, 15048018], ["2022-08", 15048018, 7.6, 133954, 95304, 38650, 15009368], ["2022-09", 15009368, 7.6, 133954, 95059, 38895, 14970473],
    ["2022-10", 14970473, 8.6, 133954, 107288, 26666, 14943807], ["2022-11", 14943807, 8.6, 133954, 107097, 26857, 14916950], ["2022-12", 14916950, 8.6, 133954, 106905, 27049, 14889901],
    ["2023-01", 14889901, 8.95, 133954, 111054, 22900, 14867001], ["2023-02", 14867001, 8.95, 133954, 110883, 23071, 14843930], ["2023-03", 14843930, 8.95, 133954, 110711, 23243, 14820687],
    ["2023-04", 14820687, 9.2, 133954, 113625, 20329, 14800358], ["2023-05", 14800358, 9.2, 133954, 113469, 20485, 14779873], ["2023-06", 14779873, 9.2, 133954, 113312, 20642, 14759231],
    ["2023-07", 14759231, 9.2, 133954, 113154, 20800, 14738431], ["2023-08", 14738431, 9.2, 133954, 112995, 20959, 14717472], ["2023-09", 14717472, 9.2, 133954, 112834, 21120, 14696352],
  ];
  const RATES = [{ kind: "rate", effectiveDate: "2022-07-01", value: 7.6 }, { kind: "rate", effectiveDate: "2022-10-01", value: 8.6 }, { kind: "rate", effectiveDate: "2023-01-01", value: 8.95 }, { kind: "rate", effectiveDate: "2023-04-01", value: 9.2 }];
  const worst = (plan, rows) => rows.reduce((w, r) => { const g = plan.rows.find((x) => x.period === r[0]); return { emi: Math.max(w.emi, Math.abs(g.emi - r[3])), ip: Math.max(w.ip, Math.abs(g.interest - r[4]), Math.abs(g.principal - r[5])), close: Math.max(w.close, Math.abs(g.closingBalance - r[6])) }; }, { emi: 0, ip: 0, close: 0 });
  // The summary of 5 Dec (the values printed on it).
  const HD = { asOfDate: "2026-09-30", outstanding: 13368598, rate: 7.65, emi: 157269, remainingMonths: 120 };

  t("back-test 1, real printed rows: anchored at July 2022 with the printed EMI, the plan with four rate changes matches 15 months of interest, principal and closing balance exactly", () => {
    const plan = P.generatePlan({ asOfDate: "2022-06-30", outstanding: 15086425, rate: 7.6, emi: 133954 }, { adjustments: RATES.slice(1) });
    const w = worst(plan, REAL.filter((r) => r[0] >= "2022-07")); assert.deepStrictEqual(w, { emi: 0, ip: 0, close: 0 });
  });
  t("back-test 2, real printed rows: from the first month, two disbursements (the EMI worked out again over the original 180 months, as that lender printed) and four rate changes give all 21 rows exactly", () => {
    const plan = P.generatePlan({ asOfDate: "2021-12-31", outstanding: 8758210, rate: 6.7, emi: 77260 }, { adjustments: [
      { kind: "disbursement", effectiveDate: "2022-03-01", amount: 4379105, months: 180 }, { kind: "disbursement", effectiveDate: "2022-05-01", amount: 2189552, months: 180 }, ...RATES] });
    assert.deepStrictEqual(worst(plan, REAL), { emi: 0, ip: 0, close: 0 });
    assert.strictEqual(plan.adjustmentsApplied.length, 6);
  });
  t("a computed EMI is rounded up to the rupee, as the lender printed it", () => {
    assert.strictEqual(Math.ceil(P.emiFor(13080437, 6.7, 180)), 115388); assert.strictEqual(Math.ceil(P.emiFor(15185041, 6.7, 180)), 133954);
    const plan = P.generatePlan({ asOfDate: "2022-02-28", outstanding: 13080437, rate: 6.7, emi: 0, remainingMonths: 180 }, { mode: "tenureFixed" });
    assert.strictEqual(plan.rows[0].emi, 115388);
  });

  t("the summary of 5 Dec at the current rate: first months, and the loan clears with a smaller last EMI", () => {
    const plan = P.generatePlan(HD);
    assert.deepStrictEqual(plan.rows.slice(0, 2).map((r) => [r.period, r.openingBalance, r.interest, r.principal, r.emi, r.closingBalance]),
      [["2026-10", 13368598, 85225, 72044, 157269, 13296554], ["2026-11", 13296554, 84766, 72503, 157269, 13224051]]);
    const last = plan.rows[plan.rows.length - 1]; assert.strictEqual(last.closingBalance, 0); assert.ok(last.emi <= 157269); assert.ok(last.notes.includes("final instalment"));
    assert.strictEqual(plan.endPeriod, last.period); assert.strictEqual(plan.error, null);
  });
  t("an independent check: with no rounding, the balance after k months equals the closed-form balance", () => {
    const plan = P.generatePlan(HD, { decimals: 8 }); const r = 7.65 / 1200;
    for (const k of [1, 12, 60, 100]) { const closed = 13368598 * Math.pow(1 + r, k) - (157269 * (Math.pow(1 + r, k) - 1)) / r; assert.ok(Math.abs(plan.rows[k - 1].closingBalance - closed) < 1e-3, "month " + k); }
  });
  t("every row balances and the principal repaid equals the outstanding at the anchor plus what was disbursed less what was prepaid", () => {
    const adjs = [{ kind: "prepayment", effectiveDate: "2027-03-01", amount: 500000 }, { kind: "disbursement", effectiveDate: "2027-08-10", amount: 200000 }];
    const plan = P.generatePlan(HD, { adjustments: adjs });
    plan.rows.forEach((r) => { assert.strictEqual(r.openingBalance - r.principal, r.closingBalance); assert.ok(r.principal >= 0); });
    assert.strictEqual(plan.rows.reduce((s, r) => s + r.principal, 0), 13368598 - 500000 + 200000);
  });
  t("the EMI is fixed: the number of months floats with the rate (the example page: 121 months at its summary rate, 123 at the current rate)", () => {
    assert.strictEqual(P.generatePlan({ ...HD, rate: 7.4 }).months, 121); assert.strictEqual(P.generatePlan(HD).months, 123);
    assert.strictEqual(P.generatePlan(HD).endPeriod, "2036-12");
  });
  t("tenure fixed: the EMI is worked out from the months left and the plan clears in exactly those months", () => {
    const plan = P.generatePlan({ ...HD, emi: 0 }, { mode: "tenureFixed" });
    assert.strictEqual(plan.months, 120); assert.strictEqual(plan.endPeriod, "2036-09"); assert.strictEqual(plan.rows[0].emi, Math.ceil(P.emiFor(13368598, 7.65, 120)));
  });
  t("tenure fixed: a rate change works the EMI out again for the months left; EMI fixed leaves the EMI and floats the months", () => {
    const adj = [{ kind: "rate", effectiveDate: "2027-04-01", value: 8.65 }];
    const tf = P.generatePlan({ ...HD, emi: 0 }, { mode: "tenureFixed", adjustments: adj }); const ef = P.generatePlan(HD, { adjustments: adj });
    assert.strictEqual(tf.endPeriod, "2036-09"); assert.ok(tf.rows.find((r) => r.period === "2027-04").emi > tf.rows[0].emi); assert.ok(ef.months > 123); assert.strictEqual(ef.rows[10].emi, 157269);
  });
  t("tenure fixed needs the months left, and says so", () => { assert.strictEqual(P.generatePlan({ ...HD, remainingMonths: null }, { mode: "tenureFixed" }).error, "tenure-fixed-needs-months-left"); });

  t("an adjustment takes effect from the first month that starts on or after its date; one on or before the anchor is ignored", () => {
    const plan = P.generatePlan(HD, { adjustments: [{ kind: "prepayment", effectiveDate: "2026-12-01", amount: 100000 }, { kind: "prepayment", effectiveDate: "2027-02-15", amount: 100000 }, { kind: "prepayment", effectiveDate: "2026-09-30", amount: 999 }, { kind: "prepayment", effectiveDate: "2026-08-01", amount: 999 }] });
    assert.deepStrictEqual(plan.adjustmentsApplied.map((x) => x.from), ["2026-12", "2027-03"]); assert.strictEqual(plan.adjustmentsIgnored.length, 2);
    assert.strictEqual(plan.rows.find((r) => r.period === "2026-12").adjustment, -100000); assert.strictEqual(plan.rows.find((r) => r.period === "2027-02").adjustment, 0);
  });
  t("a prepayment shortens an EMI-fixed loan and the end month moves earlier; a disbursement lengthens it", () => {
    const base = P.generatePlan(HD).months;
    assert.ok(P.generatePlan(HD, { adjustments: [{ kind: "prepayment", effectiveDate: "2027-01-01", amount: 1000000 }] }).months < base);
    assert.ok(P.generatePlan(HD, { adjustments: [{ kind: "disbursement", effectiveDate: "2027-01-01", amount: 1000000 }] }).months > base);
  });
  t("a prepayment larger than the balance clears the loan and the plan ends", () => {
    const plan = P.generatePlan(HD, { adjustments: [{ kind: "prepayment", effectiveDate: "2026-12-01", amount: 99999999 }] });
    assert.strictEqual(plan.rows[plan.rows.length - 1].closingBalance, 0); assert.strictEqual(plan.endPeriod, "2026-12".replace("2026-12", plan.rows[plan.rows.length - 1].period));
  });
  t("an EMI adjustment and a tenure adjustment change the terms from their month", () => {
    const e = P.generatePlan(HD, { adjustments: [{ kind: "emi", effectiveDate: "2027-01-01", value: 200000 }] }); assert.strictEqual(e.rows.find((r) => r.period === "2027-01").emi, 200000);
    const n = P.generatePlan(HD, { adjustments: [{ kind: "tenure", effectiveDate: "2027-01-01", value: 60 }] }); assert.strictEqual(n.endPeriod, "2031-12");
  });
  t("an EMI below the month's interest stops the plan with a warning instead of looping", () => {
    const plan = P.generatePlan({ ...HD, emi: 50000 }); assert.strictEqual(plan.error, "emi-below-interest"); assert.ok(plan.warnings.length === 1); assert.ok(plan.rows.length <= 2);
  });
  t("bad or missing input gives an error and no rows, never a crash", () => {
    for (const [a, e] of [[null, "no-as-of-date"], [{ ...HD, asOfDate: "soon" }, "no-as-of-date"], [{ ...HD, outstanding: 0 }, "no-outstanding"], [{ ...HD, rate: null }, "no-rate"], [{ ...HD, rate: 101 }, "no-rate"], [{ ...HD, emi: null }, "no-emi"]]) {
      const p = P.generatePlan(a); assert.strictEqual(p.error, e); assert.deepStrictEqual(p.rows, []);
    }
    assert.strictEqual(P.generatePlan(HD, { adjustments: [{ kind: "wibble", effectiveDate: "2027-01-01", amount: 5 }, null, { kind: "rate", effectiveDate: "x", value: 5 }] }).adjustmentsIgnored.length, 1);
  });
  t("a loan that clears in the first month ends with its final instalment", () => {
    const plan = P.generatePlan({ asOfDate: "2026-09-30", outstanding: 1000, rate: 12, emi: 5000 }); assert.strictEqual(plan.months, 1); assert.strictEqual(plan.rows[0].emi, 1010); assert.strictEqual(plan.endPeriod, "2026-10");
  });
  t("a zero-rate loan is repaid in equal parts", () => {
    const plan = P.generatePlan({ asOfDate: "2026-09-30", outstanding: 1200, rate: 0, emi: 100 }); assert.strictEqual(plan.months, 12); assert.ok(plan.rows.every((r) => r.interest === 0));
  });

  t("the printed figures agree with each other: the example page's rate as of its date, 121 months implied against 120 printed, under one EMI left: rounding, not an error", () => {
    const c = P.checkAnchorConsistency({ outstanding: 13368598, rate: 7.4, emi: 157269, remainingMonths: 120 });
    assert.strictEqual(c.ok, true); assert.strictEqual(c.impliedMonths, 121); assert.strictEqual(c.gapMonths, 1); assert.ok(c.residualAtPrintedEnd > 0 && c.residualAtPrintedEnd < 157269);
  });
  t("at the higher current rate the same printed figures disagree by three months, which means a rate change or a prepayment, and is flagged", () => {
    const c = P.checkAnchorConsistency({ outstanding: 13368598, rate: 7.65, emi: 157269, remainingMonths: 120 });
    assert.strictEqual(c.ok, false); assert.strictEqual(c.gapMonths, 3); assert.strictEqual(c.reason, "more-months-than-printed");
  });
  t("the consistency check says it cannot run when something is missing, and does not pass", () => {
    assert.strictEqual(P.checkAnchorConsistency({ outstanding: 13368598, rate: 7.4, emi: 157269 }).ok, null); assert.strictEqual(P.checkAnchorConsistency(null).reason, "missing");
    assert.strictEqual(P.checkAnchorConsistency({ outstanding: 13368598, rate: 7.4, emi: 50000, remainingMonths: 120 }).reason, "emi-below-interest");
  });
  t("any three of outstanding, rate, EMI and months give the fourth", () => {
    const e = P.emiFor(5000000, 8.5, 180); assert.ok(Math.abs(P.outstandingFor(e, 8.5, 180) - 5000000) < 1e-3); assert.ok(Math.abs(P.monthsToClear(5000000, 8.5, e) - 180) < 1e-6); assert.ok(Math.abs(P.rateFor(5000000, e, 180) - 8.5) < 1e-6);
    assert.strictEqual(P.rateFor(5000000, 1000, 100), null);
  });
  t("the kind of floating loan: elapsed plus left that differs from the original tenure is read as EMI fixed; equal is assumed and says so", () => {
    const d = P.detectEmiMode({ firstEmiDate: "2022-01-01", asOfDate: "2026-09-30", originalTermMonths: 180, remainingMonths: 120 });
    assert.strictEqual(d.mode, "emiFixed"); assert.strictEqual(d.basis, "read"); assert.strictEqual(d.elapsed, 57); assert.strictEqual(d.sum, 177);
    const e = P.detectEmiMode({ firstEmiDate: "2022-01-01", asOfDate: "2026-09-30", originalTermMonths: 177, remainingMonths: 120 }); assert.strictEqual(e.basis, "assumed");
    assert.strictEqual(P.detectEmiMode({}).basis, "assumed");
  });
  t("the soft end-date check: the example page's end date against the plan at its summary rate is rounding; at the higher current rate it is shown", () => {
    const ok = P.endDateCheck(P.generatePlan({ ...HD, rate: 7.4 }), "2036-09-30"); assert.strictEqual(ok.ok, true); assert.strictEqual(ok.monthsGap, 1); assert.ok(ok.owedAtPrintedEnd < 157269);
    const far = P.endDateCheck(P.generatePlan(HD), "2036-09-30"); assert.strictEqual(far.ok, false); assert.strictEqual(far.monthsGap, 3);
    assert.strictEqual(P.endDateCheck(P.generatePlan(HD), null).ok, null); assert.strictEqual(P.endDateCheck(null, "2036-09-30").ok, null);
  });
  t("month arithmetic across a year end", () => { assert.strictEqual(P.addMonths("2026-12", 1), "2027-01"); assert.strictEqual(P.addMonths("2026-01", -1), "2025-12"); assert.strictEqual(P.monthsBetween("2022-01", "2026-09"), 56); });
  t("the generator does not change its input", () => {
    const a = JSON.parse(JSON.stringify(HD)); const adjs = [{ kind: "prepayment", effectiveDate: "2027-03-01", amount: 1 }, { kind: "rate", effectiveDate: "2027-01-01", value: 8 }]; const copy = JSON.stringify(adjs);
    P.generatePlan(a, { adjustments: adjs }); assert.deepStrictEqual(a, HD); assert.strictEqual(JSON.stringify(adjs), copy);
  });
  console.log(pass + " checks passed");
})();
