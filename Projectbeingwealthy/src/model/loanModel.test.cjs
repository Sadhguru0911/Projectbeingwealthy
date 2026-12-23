/** V5.5: a loan schedule in the model. Each row's closing balance is a Position (source schedule), the terms and timing the schedule printed or was given
 *  are a record of their own, a debit carries the month it pays for, and the model gives the same outstanding the screens have always worked out from the
 *  saved schedules. The twin test at the end runs both on the same schedules, on several days.
 *  Run: node src/model/loanModel.test.cjs */
(async () => {
  const assert = require("assert");
  const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const Q = await import("./selectors.js");
  const S = await import("./schema.js");
  const W = await import("./writeThrough.js");
  const P = await import("./project.js");
  const B = await import("./backupV2.js");
  const { callEngine } = require(path.join(__dirname, "..", "..", "golden", "load-engine.cjs"));
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  /** n monthly instalments starting at `from` (YYYY-MM), a plain reducing loan, every row balancing */
  const schedule = (id, accountId, from, n, o = {}) => {
    const entries = []; let bal = o.opening || 1000000; const emi = o.emi || 20000;
    for (let i = 0; i < n; i++) {
      const y = +from.slice(0, 4), m = +from.slice(5, 7) - 1 + i;
      const period = `${y + Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, "0")}`;
      const interest = Math.round(bal * 0.09 / 12), principal = emi - interest, closing = bal - principal;
      entries.push({ period, dueDate: period + "-05", openingBalance: bal, emi, principal, interest, closingBalance: closing });
      bal = closing;
    }
    return { id, accountId, batchId: o.batchId || id, importedAt: o.importedAt || 1, entries, ...(o.extra || {}) };
  };
  const loanAcct = (id) => ({ id, type: "debt", institution: "HDFC Bank", nickname: "Home loan", lastKnownBalance: 0 });
  const open = (data) => importV1Backup({ beingWealthyBackup: true, data }, { residue: true });

  t("each row writes a Position at the end of its period, from the schedule, with the closing balance", () => {
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [schedule("s1", "L", "2026-01", 3)] }).store;
    const ps = Object.values(s.positions).filter((p) => p.accountId === "L").sort((a, b) => (a.asOf < b.asOf ? -1 : 1));
    assert.deepStrictEqual(ps.map((p) => p.asOf), ["2026-01-31", "2026-02-28", "2026-03-31"]);
    assert.ok(ps.every((p) => p.sourceType === "schedule" && p.state === "derived" && p.id.startsWith("loanpos:") && p.documentId === "s1"));
    const rows = Object.values(s.loanScheduleRows).sort((a, b) => (a.period < b.period ? -1 : 1));
    assert.deepStrictEqual(ps.map((p) => p.value), rows.map((r) => r.closingBalance));
    ps.forEach((p) => assert.deepStrictEqual(S.validatePosition(p), []));
  });

  t("a disbursement row writes its position too, and is not an instalment", () => {
    const sch = schedule("s1", "L", "2026-01", 2);
    sch.adjustments = [{ kind: "disbursement", period: "2026-01", fromDate: "2025-12-15", toDate: "2025-12-15", openingBalance: 500000, amount: 500000, closingBalance: 1000000 }];
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [sch] }).store;
    assert.strictEqual(Object.values(s.positions).filter((p) => p.accountId === "L").length, 3);
    assert.deepStrictEqual(Object.keys(Q.loanInstalments(s, "L")), ["2026-01", "2026-02"]);
  });

  t("the terms and the timing are one record for the document, only what was read", () => {
    const sch = schedule("s1", "L", "2026-01", 2, { importedAt: 1700000000000, extra: { paymentTiming: "advance", timingBasis: "you", terms: { sanctionedAmount: 1650000, currentRate: 9.2, rateType: "floating", productCode: "576 - PLOT", documentDate: "2026-03-01", firstEmiDate: "2026-02-05", emiMode: "arrears", bogus: 1 } } });
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [sch] }).store;
    const rec = Object.values(s.loanTerms)[0];
    assert.strictEqual(rec.accountId, "L"); assert.strictEqual(rec.documentId, "s1");
    assert.deepStrictEqual([rec.sanctionedAmount, rec.currentRate, rec.rateType, rec.paymentTiming, rec.timingBasis, rec.emiMode, rec.firstEmiDate, rec.importedAt], [1650000, 9.2, "floating", "advance", "you", "arrears", "2026-02-05", 1700000000000]);
    assert.strictEqual(rec.bogus, undefined);
    assert.strictEqual(rec.originalTermMonths, undefined, "a term that was not printed is not invented");
    const T = Q.loanTermsOf(s, "L");
    assert.strictEqual(T.paymentTiming, "advance"); assert.strictEqual(T.id, undefined);
  });

  t("a schedule with no terms still records its timing; one with neither writes nothing", () => {
    const a = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [schedule("s1", "L", "2026-01", 1, { extra: { paymentTiming: "arrears", timingBasis: "schedule" } })] }).store;
    assert.strictEqual(Object.values(a.loanTerms)[0].timingBasis, "schedule");
    const b = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [schedule("s1", "L", "2026-01", 1)] }).store;
    assert.strictEqual(Object.keys(b.loanTerms).length, 1, "the record exists but holds only the account and document");
    assert.strictEqual(Q.loanTermsOf(b, "L").paymentTiming, undefined);
  });

  t("loan terms are validated like everything else", () => {
    const has = (r, x) => r.some((p) => p.includes(x));
    assert.ok(has(S.validateLoanTerms({ id: "x", accountId: "L", currentRate: 0 }), "currentRate must be a number above nothing"));
    assert.ok(has(S.validateLoanTerms({ id: "x", accountId: "L", rateType: "variable" }), "rateType must be fixed or floating"));
    assert.ok(has(S.validateLoanTerms({ id: "x", accountId: "L", paymentTiming: "monthly" }), "paymentTiming must be one of"));
    assert.ok(has(S.validateLoanTerms({ id: "x", accountId: "L", timingBasis: "guess" }), "timingBasis must be one of"));
    assert.ok(has(S.validateLoanTerms({ id: "x", accountId: "L", documentDate: "2026-02-30" }), "documentDate must be a real calendar day"));
    assert.deepStrictEqual(S.validateLoanTerms({ id: "x", accountId: "L" }), []);
  });

  t("a debit carries the month it pays for, through the model and back, and 'not an EMI' (empty) is kept", () => {
    const tx = (id, o) => ({ id, accountId: "B", date: "2026-02-05", amount: 20000, direction: "debit", category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "L", ...o });
    const data = { accounts: [{ id: "B", type: "bank", institution: "X", nickname: "Main", lastKnownBalance: 0 }, loanAcct("L")], transactions: [tx("t1", { emiPeriod: "2026-01" }), tx("t2", { emiPeriod: "" }), tx("t3", {})], debtSchedules: [] };
    const s = open(data).store;
    assert.strictEqual(s.events.t1.emiPeriod, "2026-01"); assert.strictEqual(s.events.t2.emiPeriod, ""); assert.strictEqual(s.events.t3.emiPeriod, undefined);
    const back = Object.fromEntries(P.projectTransactions(s).map((r) => [r.id, r]));
    assert.strictEqual(back.t1.emiPeriod, "2026-01"); assert.strictEqual(back.t2.emiPeriod, ""); assert.ok(!("emiPeriod" in back.t3));
    assert.ok(S.validateEvent({ ...s.events.t1, emiPeriod: "Jan" }).some((p) => p.includes("emiPeriod must be a month")));
    const bad = open({ ...data, transactions: [tx("t9", { emiPeriod: "2026-13" })] });
    assert.strictEqual(bad.store.events.t9.emiPeriod, undefined, "a malformed month is not carried");
  });

  t("writing the schedules replaces only the schedule's positions, terms and rows; other positions stay as they are", () => {
    const bankAcct = { id: "B", type: "bank", institution: "X", nickname: "Main", lastKnownBalance: 100, balanceHistory: [{ asOfDate: "2026-01-31", balance: 100, importBatchId: "u1" }], uploadHistory: [{ batchId: "u1", periodStart: "2026-01-01", periodEnd: "2026-01-31", openingBalance: 0, closingBalance: 100, transactionCount: 0 }] };
    const s0 = open({ accounts: [bankAcct, loanAcct("L")], transactions: [], debtSchedules: [schedule("s1", "L", "2026-01", 2)] }).store;
    const bankPos = Object.fromEntries(Object.entries(s0.positions).filter(([k]) => !k.startsWith("loanpos:")));
    const s1 = W.writeDebtSchedules(s0, [schedule("s1", "L", "2026-01", 4)]);
    assert.strictEqual(Object.keys(s1.positions).filter((k) => k.startsWith("loanpos:")).length, 4);
    Object.keys(bankPos).forEach((k) => assert.strictEqual(s1.positions[k], bankPos[k], "another position is the same object"));
    assert.strictEqual(W.writeDebtSchedules(s1, [schedule("s1", "L", "2026-01", 4)]).positions, s1.positions, "the same schedules again change nothing");
    const s2 = W.writeDebtSchedules(s1, []);
    assert.strictEqual(Object.keys(s2.positions).filter((k) => k.startsWith("loanpos:")).length, 0);
    assert.strictEqual(Object.keys(s2.loanTerms).length, 0);
    // an account-side write keeps them
    const s3 = W.writeAccountSide(s1, "accounts", P.projectAccounts(s1).map((a) => (a.id === "B" ? { ...a, nickname: "Renamed" } : a)));
    assert.strictEqual(Object.keys(s3.positions).filter((k) => k.startsWith("loanpos:")).length, 4);
  });

  t("a backup of version 2 carries the terms and the positions", () => {
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [schedule("s1", "L", "2026-01", 2, { extra: { paymentTiming: "arrears", timingBasis: "schedule", terms: { currentRate: 9 } } })] }).store;
    const file = B.buildBackupV2(s, "2026-12-04T00:00:00Z");
    const back = B.readBackup(JSON.parse(JSON.stringify(file)));
    const st = back.store;
    assert.deepStrictEqual(back.report.problems, []);
    assert.ok(Object.keys(st.loanTerms || {}).length === 1, "terms survive the backup");
    assert.strictEqual(Object.keys(st.positions).filter((k) => k.startsWith("loanpos:")).length, 2);
  });

  /* ---- the twin: the model gives what the screens have always worked out ---- */

  const sameSummary = (label, schedules, today) => {
    const old = callEngine("computeDebtSummary", [schedules, today]);
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: schedules }).store;
    const expected = new Set(schedules.flatMap((x) => x.entries.map((e) => e.period))).size;
    const now = Q.loanSummary(s, "L", today, { expectedPeriods: expected });
    assert.deepStrictEqual(now, old, `${label} on ${today}`);
  };
  const DAYS = ["2025-01-01", "2026-01-01", "2026-03-15", "2026-05-31", "2026-06-01", "2026-12-04", "2027-01-31", "2030-01-01"];

  t("twin: one schedule gives the same summary as computeDebtSummary on every day, before, during and after the loan", () => {
    DAYS.forEach((d) => sameSummary("one schedule", [schedule("s1", "L", "2026-01", 12)], d));
  });

  t("twin: two schedules over the same months, the later import wins as it always has", () => {
    const a = schedule("s1", "L", "2026-01", 6, { importedAt: 1, emi: 20000 });
    const b = schedule("s2", "L", "2026-04", 6, { importedAt: 2, emi: 25000, opening: 900000 });
    DAYS.forEach((d) => sameSummary("two schedules", [a, b], d));
    DAYS.forEach((d) => sameSummary("two schedules, listed in the other order", [b, a], d));
  });

  t("twin: a schedule whose rows have no due date (known by period) and one with a disbursement still agree", () => {
    const noDue = schedule("s1", "L", "2026-01", 5); noDue.entries.forEach((e) => { delete e.dueDate; });
    DAYS.forEach((d) => sameSummary("no due dates", [noDue], d));
    const withAdj = schedule("s1", "L", "2026-01", 5);
    withAdj.adjustments = [{ kind: "disbursement", period: "2026-01", fromDate: "2026-01-01", toDate: "2026-01-01", openingBalance: 800000, amount: 200000, closingBalance: 1000000 }];
    DAYS.forEach((d) => sameSummary("with a disbursement", [withAdj], d));
  });

  t("the demo data's loan agrees too", () => {
    const demo = require(path.join(__dirname, "..", "..", "golden", "fixtures.cjs"));
    const f = demo.find((x) => x.fn === "computeDebtSummary");
    sameSummary("fixture", f.args[0].map((x) => ({ ...x, accountId: "L" })), f.args[1]);
  });

  t("if the model holds a different number of months than the saved schedules, it answers null and the caller keeps the old figure", () => {
    const sch = schedule("s1", "L", "2026-01", 6);
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [sch] }).store;
    assert.strictEqual(Q.loanSummary(s, "L", "2026-03-01", { expectedPeriods: 7 }), null);
    assert.strictEqual(Q.loanSummary(s, "L", "2026-03-01").hasData, true);
    assert.deepStrictEqual(Q.loanSummary(s, "none", "2026-03-01"), { hasData: false });
  });

  t("a row the model refuses (the balance does not follow from the principal) is a different count, so the screen would keep the old figure", () => {
    const sch = schedule("s1", "L", "2026-01", 4); sch.entries[1].closingBalance += 8000;
    const r = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [sch] });
    assert.ok(r.report.problems.length >= 1 || Object.keys(r.store.held || {}).length >= 1);
    assert.strictEqual(Q.loanSummary(r.store, "L", "2026-12-01", { expectedPeriods: 4 }), null);
  });

  t("net worth's debt line is the outstanding from the model, and keeps the old figure when the model refused a row", () => {
    const today = new Date().toISOString().slice(0, 10);
    const y = +today.slice(0, 4), m = +today.slice(5, 7);
    const from = `${m > 3 ? y : y - 1}-${String(((m + 8) % 12) + 1).padStart(2, "0")}`; // starts about four months back
    const good = schedule("s1", "L", from, 12);
    const nw = (sch) => callEngine("computeNetWorthSummary", [[loanAcct("L")], [], [], [sch]]);
    const expected = callEngine("computeDebtSummary", [[good], today]).currentOutstanding;
    assert.ok(expected > 0);
    assert.strictEqual(nw(good).totalDebt, expected);
    const bad = schedule("s1", "L", from, 12); bad.entries[1].closingBalance += 8000;   // the model refuses this row
    assert.strictEqual(nw(bad).totalDebt, callEngine("computeDebtSummary", [[bad], today]).currentOutstanding, "the screen keeps the figure worked out from the saved schedule");
  });

  /* ---- the readers moved in 691: Home (all loans together), the net worth trend and the 30-days-ago figure ---- */

  t("Home (every loan together) is each loan's own summary added up, on every day: two loans with a row for the same month both count (backlog 692)", () => {
    const a = schedule("s1", "L", "2026-01", 10, { importedAt: 1 });
    const b = schedule("s2", "M", "2026-04", 8, { importedAt: 2, emi: 15000, opening: 600000 });
    const s = open({ accounts: [loanAcct("L"), loanAcct("M")], transactions: [], debtSchedules: [a, b] }).store;
    DAYS.forEach((d) => {
      const one = callEngine("computeDebtSummary", [[a], d]), two = callEngine("computeDebtSummary", [[b], d]);
      const home = callEngine("debtSummaryOfAll", [s, [a, b], d]);
      assert.strictEqual(home.currentOutstanding, Math.round((one.currentOutstanding + two.currentOutstanding) * 100) / 100, `outstanding on ${d}`);
      assert.strictEqual(home.cumulativePrincipalPaid, Math.round((one.cumulativePrincipalPaid + two.cumulativePrincipalPaid) * 100) / 100, `principal on ${d}`);
      assert.strictEqual(home.cumulativeInterestPaid, Math.round((one.cumulativeInterestPaid + two.cumulativeInterestPaid) * 100) / 100, `interest on ${d}`);
      const nextP = [one.nextEmiPeriod, two.nextEmiPeriod].filter(Boolean).sort()[0] || null;
      assert.strictEqual(home.nextEmiPeriod, nextP, `next period on ${d}`);
      assert.strictEqual(home.nextEmiAmount, nextP ? ([one, two].filter((x) => x.nextEmiPeriod === nextP).reduce((x, y) => x + (y.nextEmiAmount || 0), 0) || null) : null, `next EMI on ${d}`);
      assert.strictEqual(home.loanComplete, one.loanComplete && two.loanComplete, `complete on ${d}`);
      assert.strictEqual(Q.loanSummaryAll(s, d).currentOutstanding, home.currentOutstanding, `the model's own reading on ${d}`);
    });
  });

  t("the case reproduced on 5 Dec: on 15 Jun 2026 Home shows both loans (14,91,843), not one (5,68,263), and the next EMI is both loans' (35,000)", () => {
    const a = schedule("s1", "L", "2026-01", 10, { importedAt: 1 });
    const b = schedule("s2", "M", "2026-04", 8, { importedAt: 2, emi: 15000, opening: 600000 });
    const s = open({ accounts: [loanAcct("L"), loanAcct("M")], transactions: [], debtSchedules: [a, b] }).store;
    const home = callEngine("debtSummaryOfAll", [s, [a, b], "2026-06-15"]);
    assert.strictEqual(home.currentOutstanding, 1491843); assert.strictEqual(home.nextEmiAmount, 35000);
  });

  t("one loan gives exactly the figure computeDebtSummary gives, on every day", () => {
    const a = schedule("s1", "L", "2026-01", 10, { importedAt: 1 });
    const s1 = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [a] }).store;
    DAYS.forEach((d) => assert.deepStrictEqual(callEngine("debtSummaryOfAll", [s1, [a], d]), callEngine("computeDebtSummary", [[a], d]), `one loan on ${d}`));
  });

  t("Home's figure keeps the saved-schedule answer when a schedule has no loan account, because the model does not hold that one", () => {
    const noAcct = schedule("s1", undefined, "2026-01", 6);
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [noAcct] }).store;
    assert.deepStrictEqual(callEngine("debtSummaryOfAll", [s, [noAcct], "2026-03-01"]), callEngine("computeDebtSummary", [[noAcct], "2026-03-01"]));
  });

  t("the net worth trend's debt (as of a date) is the model's figure and matches the saved schedule's on every day", () => {
    const sch = schedule("s1", "L", "2026-01", 12);
    DAYS.forEach((d) => {
      const asOf = callEngine("computeNetWorthAsOfDate", [[loanAcct("L")], [], [], [sch], d]);
      const old = callEngine("computeDebtSummary", [[sch], d]);
      assert.strictEqual(asOf.netWorth, old.hasData ? -old.currentOutstanding : 0, `as of ${d}`);
    });
    const bad = schedule("s1", "L", "2026-01", 12); bad.entries[1].closingBalance += 8000;   // the model refuses this row, so the saved figure is kept
    const asOfBad = callEngine("computeNetWorthAsOfDate", [[loanAcct("L")], [], [], [bad], "2026-12-04"]);
    assert.strictEqual(asOfBad.netWorth, -callEngine("computeDebtSummary", [[bad], "2026-12-04"]).currentOutstanding);
  });

  t("a version 2 backup written before the terms existed still reads, with none", () => {
    const s = open({ accounts: [loanAcct("L")], transactions: [], debtSchedules: [schedule("s1", "L", "2026-01", 2)] }).store;
    const file = JSON.parse(JSON.stringify(B.buildBackupV2(s, "2026-12-04T00:00:00Z")));
    delete file.store.loanTerms;
    const back = B.readBackup(file);
    assert.deepStrictEqual(back.report.problems, []);
    assert.deepStrictEqual(back.store.loanTerms, {});
  });

  console.log(`\nALL ${pass} PASSED`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
