/** Tests for the loan schedule row additions (backlog 668, 3 Dec): a row that covers a period, carries the rate that
 *  applied and an amount in Prep / Adj / Disb, and a disbursement as a row of its own.
 *  The figures are real: an HDFC amortisation page, March 2022, where a disbursement of 4,379,105 lands on 1 March
 *  and the instalment for the month starts the same day.
 *  Run: node src/model/loanScheduleRows.test.cjs */
(async () => {
  const assert = require("assert");
  const S = await import("./schema.js");
  const St = await import("./store.js");
  const { importV1Backup } = await import("./importV1.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const has = (problems, text) => problems.some((p) => p.includes(text));

  const instalment = (o) => ({ accountId: "hdfc", dueDate: "2022-03-01", periodFrom: "2022-03-01", periodTo: "2022-03-31", rate: 6.7, months: 1, instalmentReceivable: 115388,
    openingBalance: 13080437, instalment: 115388, principal: 42356, interest: 73032, closingBalance: 13038081, ...o });
  const disbursement = (o) => ({ accountId: "hdfc", dueDate: "2022-03-01", kind: "disbursement", periodFrom: "2022-03-01", periodTo: "2022-03-01",
    openingBalance: 8701332, instalment: 0, principal: 0, interest: 0, adjustment: 4379105, closingBalance: 13080437, ...o });

  t("the real March 2022 instalment row is valid with its period, rate, months and receivable", () => {
    assert.deepStrictEqual(S.validateLoanScheduleRow({ id: "a", ...instalment() }), []);
  });

  t("the real disbursement row is valid: opening plus adjustment equals closing", () => {
    assert.deepStrictEqual(S.validateLoanScheduleRow({ id: "d", ...disbursement() }), []);
  });

  t("the same disbursement without its adjustment is refused, as it was before", () => {
    const r = S.validateLoanScheduleRow({ id: "d", ...disbursement({ adjustment: undefined }) });
    assert.ok(has(r, "opening balance less principal must equal the closing balance"));
  });

  t("a wrong adjustment is refused and the message names the adjustment", () => {
    assert.ok(has(S.validateLoanScheduleRow({ id: "d", ...disbursement({ adjustment: 4379106 }) }), "plus the adjustment"));
  });

  t("a prepayment is negative and reduces the closing balance", () => {
    const r = { id: "p", accountId: "hdfc", dueDate: "2024-01-10", kind: "prepayment", openingBalance: 1000000, instalment: 0, principal: 0, interest: 0, adjustment: -200000, closingBalance: 800000 };
    assert.deepStrictEqual(S.validateLoanScheduleRow(r), []);
    assert.ok(has(S.validateLoanScheduleRow({ ...r, adjustment: 200000, closingBalance: 1200000 }), "a prepayment reduces what is owed"));
    assert.ok(has(S.validateLoanScheduleRow({ ...r, kind: "disbursement" }), "a disbursement adds to what is owed"));
  });

  t("an instalment row may carry a prepayment in the same row", () => {
    const r = { id: "x", accountId: "a", dueDate: "2024-02-01", openingBalance: 1000000, instalment: 10000, principal: 2000, interest: 8000, adjustment: -100000, closingBalance: 898000 };
    assert.deepStrictEqual(S.validateLoanScheduleRow(r), []);
  });

  t("kind, period, rate, months and receivable are checked when present", () => {
    assert.ok(has(S.validateLoanScheduleRow({ id: "a", ...instalment({ kind: "refund" }) }), "kind must be one of"));
    assert.ok(has(S.validateLoanScheduleRow({ id: "a", ...instalment({ periodFrom: "2022-02-30" }) }), "periodFrom must be a real calendar day"));
    assert.ok(has(S.validateLoanScheduleRow({ id: "a", ...instalment({ periodTo: "2022-02-28" }) }), "periodTo cannot fall before periodFrom"));
    assert.ok(has(S.validateLoanScheduleRow({ id: "a", ...instalment({ rate: 670 }) }), "rate must be a yearly percentage"));
    assert.ok(has(S.validateLoanScheduleRow({ id: "a", ...instalment({ months: 1.5 }) }), "months must be a whole number"));
    assert.ok(has(S.validateLoanScheduleRow({ id: "a", ...instalment({ instalmentReceivable: -1 }) }), "instalmentReceivable"));
  });

  t("a row written before these fields existed is read exactly as it was", () => {
    const old = { id: "r1", accountId: "loan1", dueDate: "2026-04-05", openingBalance: 100000, instalment: 10000, principal: 3000, interest: 7000, closingBalance: 97000 };
    assert.deepStrictEqual(S.validateLoanScheduleRow(old), []);
    assert.ok(has(S.validateLoanScheduleRow({ ...old, closingBalance: 90000 }), "interest does not reduce what is owed"));
    assert.strictEqual(St.addLoanScheduleRow(St.emptyStore(), { accountId: "loan1", dueDate: "2026-04-05", openingBalance: 100000, instalment: 10000, principal: 3000, interest: 7000, closingBalance: 97000 }).added[0].id, "loanrow:loan1:2026-04-05");
  });

  t("a disbursement and the instalment that starts the same day are two rows", () => {
    let s = St.emptyStore();
    const a = St.addLoanScheduleRow(s, disbursement()); s = a.store;
    const b = St.addLoanScheduleRow(s, instalment()); s = b.store;
    assert.deepStrictEqual(a.problems, []); assert.deepStrictEqual(b.problems, []);
    assert.strictEqual(Object.keys(s.loanScheduleRows).length, 2);
    assert.strictEqual(a.added[0].id, "loanrow:hdfc:2022-03-01:disbursement");
    assert.strictEqual(b.added[0].id, "loanrow:hdfc:2022-03-01");
    // the same pair imported again is still two rows
    s = St.addLoanScheduleRow(St.addLoanScheduleRow(s, disbursement()).store, instalment()).store;
    assert.strictEqual(Object.keys(s.loanScheduleRows).length, 2);
  });

  t("the importer carries the period, rate, months and receivable, and reads disbursements as rows of their own", () => {
    const payload = { beingWealthyBackup: true, data: { accounts: [{ id: "hdfc", type: "debt", institution: "HDFC Bank", nickname: "Plot loan" }], transactions: [],
      debtSchedules: [{ id: "s1", accountId: "hdfc", importedAt: 1,
        periods: [{ dueDate: "2022-03-01", fromDate: "2022-03-01", toDate: "2022-03-31", rate: 6.7, months: 1, emiReceivable: 115388, openingBalance: 13080437, emi: 115388, principal: 42356, interest: 73032, closingBalance: 13038081 }],
        adjustments: [{ fromDate: "2022-03-01", toDate: "2022-03-01", kind: "disbursement", amount: 4379105, openingBalance: 8701332, closingBalance: 13080437 }] }] } };
    const { store, report } = importV1Backup(payload);
    const rows = Object.values(store.loanScheduleRows || {});
    assert.strictEqual(rows.length, 2, JSON.stringify(report.problems));
    const inst = rows.find((r) => !r.kind), dis = rows.find((r) => r.kind === "disbursement");
    assert.deepStrictEqual([inst.periodFrom, inst.periodTo, inst.rate, inst.months, inst.instalmentReceivable], ["2022-03-01", "2022-03-31", 6.7, 1, 115388]);
    assert.deepStrictEqual([dis.adjustment, dis.instalment, dis.closingBalance], [4379105, 0, 13080437]);
  });


  // ---- backlog 670 (3 Dec): the app saves `entries`, one per month, with no due date
  const L = await import("../intake/loanSchedule.js");
  const PAGE = [
    ["2022-01-01","2022-01-31",8758210,0,6.7,77260,1,77260,48900,28360,8729850], ["2022-02-01","2022-02-28",8729850,0,6.7,77260,1,77260,48742,28518,8701332],
    ["2022-03-01","2022-03-01",8701332,4379105,0,0,0,0,0,0,13080437], ["2022-03-01","2022-03-31",13080437,0,6.7,115388,1,115388,73032,42356,13038081],
    ["2022-04-01","2022-04-30",13038081,0,6.7,115388,1,115388,72796,42592,12995489], ["2022-05-01","2022-05-01",12995489,2189552,0,0,0,0,0,0,15185041],
    ["2022-05-01","2022-05-31",15185041,0,6.7,133954,1,133954,84783,49171,15135870],
  ];
  const built = L.buildLoanRows(PAGE.map((r) => ({ fromDate: r[0], toDate: r[1], openingBalance: r[2], adjustment: r[3] || null, rate: r[4], emi: r[5], months: r[6], emiReceivable: r[7], interest: r[8], principal: r[9], closingBalance: r[10] })));
  const appSchedule = (extra) => ({ id: "s9", accountId: "hdfc", importedAt: 1,
    entries: built.entries.map(({ include, reconciled, emiCheck, balanceCheck, rateOk, ...e }) => e),
    adjustments: built.adjustments.map(({ include, reconciled, ...a }) => a), ...extra });
  const backup = (sch) => ({ beingWealthyBackup: true, data: { accounts: [{ id: "hdfc", type: "debt", institution: "HDFC Bank", nickname: "Plot loan" }], transactions: [], debtSchedules: [sch] } });

  t("a schedule as the app saves it (entries by month, no due date) now reaches the model's rows", () => {
    const { store, report } = importV1Backup(backup(appSchedule()));
    const rows = Object.values(store.loanScheduleRows || {});
    assert.strictEqual(rows.length, 7, JSON.stringify(report.problems));   // 5 instalments + 2 disbursements
    assert.strictEqual(rows.filter((r) => r.kind === "disbursement").length, 2);
    const mar = rows.filter((r) => r.period === "2022-03");
    assert.strictEqual(mar.length, 2);                                       // the disbursement and the instalment of March are two rows
    assert.deepStrictEqual(mar.map((r) => r.kind || "instalment").sort(), ["disbursement", "instalment"]);
    assert.ok(rows.every((r) => r.dueDate === undefined), "no due date was printed, so none is invented from the From date");
    assert.deepStrictEqual(rows.find((r) => r.period === "2022-01").periodFrom, "2022-01-01");
  });

  t("a row's id follows its period and kind, and importing the same schedule twice does not double the rows", () => {
    const { store } = importV1Backup(backup(appSchedule()));
    assert.ok(store.loanScheduleRows["loanrow:hdfc:2022-03:disbursement"] && store.loanScheduleRows["loanrow:hdfc:2022-03"]);
    const twice = importV1Backup(backup(appSchedule())).store;
    assert.strictEqual(Object.keys(twice.loanScheduleRows).length, Object.keys(store.loanScheduleRows).length);
  });

  t("a row that prints a due date keeps it, and keeps the id it would always have had", () => {
    const sch = appSchedule(); sch.entries[0] = { ...sch.entries[0], dueDate: "2022-02-05" };
    const row = Object.values(importV1Backup(backup(sch)).store.loanScheduleRows).find((r) => r.period === "2022-01");
    assert.strictEqual(row.dueDate, "2022-02-05");
    assert.strictEqual(row.id, "loanrow:hdfc:2022-02-05");
  });

  t("a row needs a due date or a period, and a period must be a calendar month", () => {
    const base = { id: "a", accountId: "hdfc", openingBalance: 100000, instalment: 10000, principal: 3000, interest: 7000, closingBalance: 97000 };
    assert.deepStrictEqual(S.validateLoanScheduleRow({ ...base, period: "2022-03" }), []);
    assert.ok(has(S.validateLoanScheduleRow(base), "needs a dueDate"));
    assert.ok(has(S.validateLoanScheduleRow({ ...base, period: "2022-13" }), "period must be a calendar month"));
    assert.ok(has(S.validateLoanScheduleRow({ ...base, period: "March 2022" }), "period must be a calendar month"));
    assert.ok(has(S.validateLoanScheduleRow({ ...base, dueDate: "2022-02-30" }), "dueDate must be a real calendar day"));
    assert.strictEqual(St.addLoanScheduleRow(St.emptyStore(), { ...base, id: undefined, period: "2022-03" }).added[0].id, "loanrow:hdfc:2022-03");
  });

  console.log(`loanScheduleRows: ${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
