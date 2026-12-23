/** Tests for the bridge that builds a model store from the app's live state
 *  (backlog 352, 404; version 2 step V4).
 *  Run: node src/model/fromAppState.test.cjs
 *
 *  These cover the two answers the screens now take from the model instead of
 *  computing for themselves: net worth by line, and cash across the banks. What is
 *  being checked is not only the total but the dates it stands on, because a total
 *  that cannot say how current it is was the whole problem. */
(async () => {
  const assert = require("assert");
  const { modelFromAppState, netWorthByType, netWorthByTypePrevious, cashOn, investmentsOn } = await import("./fromAppState.js");
  const Q = await import("./selectors.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const upload = (id, from, to, open, close) => ({
    batchId: id, periodStart: from, periodEnd: to,
    extractedPeriodStart: from, extractedPeriodEnd: to,
    openingBalance: open, closingBalance: close, transactionCount: 1,
  });
  const bank = (id, nickname, asOf, balance, extra) => ({
    id, nickname, institution: nickname, type: "bank", lastKnownBalance: balance,
    balanceHistory: [{ asOfDate: asOf, balance, importBatchId: id + "-u" }],
    uploadHistory: [upload(id + "-u", asOf.slice(0, 8) + "01", asOf, balance, balance)],
    ...extra,
  });

  const base = {
    accounts: [bank("a1", "Current", "2026-09-30", 10000), bank("a2", "Quiet", "2026-07-31", 50000)],
    transactions: [], holdingSnapshots: [], otherInvestments: [], debtSchedules: [],
    rules: [], goals: [],
  };
  const build = (data) => modelFromAppState(data).store;

  t("cash adds the bank readings and nothing else", () => {
    const store = build({ ...base, accounts: [...base.accounts, { id: "c1", nickname: "Card", institution: "Card", type: "creditCard", lastKnownBalance: 7000, balanceHistory: [{ asOfDate: "2026-09-30", balance: 7000 }] }] });
    const c = cashOn(store, Q, "2026-09-30");
    assert.strictEqual(c.value, 60000);
    assert.strictEqual(c.dated.length, 2);
  });

  t("the answer names the oldest reading behind it, and how old it is", () => {
    const c = cashOn(build(base), Q, "2026-09-30");
    assert.strictEqual(c.oldestAsOf, "2026-07-31");
    assert.strictEqual(c.oldestAccountId, "a2");
    assert.strictEqual(c.oldestAgeDays, 61);
  });

  t("each account carries its own date, not the date that was asked for", () => {
    const c = cashOn(build(base), Q, "2026-09-30");
    const byId = Object.fromEntries(c.dated.map((r) => [r.accountId, r]));
    assert.strictEqual(byId.a1.asOf, "2026-09-30");
    assert.strictEqual(byId.a1.ageDays, 0);
    assert.strictEqual(byId.a2.asOf, "2026-07-31");
    assert.strictEqual(byId.a2.ageDays, 61);
  });

  t("a closed account holds no cash from the day it closed, but did before it", () => {
    const data = { ...base, accounts: [base.accounts[0], { ...base.accounts[1], status: "closed", closedOn: "2026-08-15" }] };
    const store = build(data);
    assert.strictEqual(cashOn(store, Q, "2026-09-30").value, 10000);
    // Asked for a date before it closed, it counts again.
    assert.strictEqual(cashOn(store, Q, "2026-08-01").dated.some((r) => r.accountId === "a2"), true);
  });

  t("a bank account with no figure at all makes the total unreportable, not understated", () => {
    const data = { ...base, accounts: [...base.accounts, { id: "a3", nickname: "Unknown", institution: "Unknown", type: "bank" }] };
    const c = cashOn(build(data), Q, "2026-09-30");
    assert.strictEqual(c.value, null);
    assert.strictEqual(c.dated.length, 2);
  });

  t("cash takes no hand-typed balance, even though net worth does", () => {
    // Net worth has always leaned on lastKnownBalance, so counting it there keeps the
    // figure as it was. Cash never has, and cash drives advice - so an account whose
    // balance cannot be dated makes the total unreportable rather than quietly
    // standing in for a statement. A browser test caught this the hard way: the
    // fallback made a "free to park" card appear where the screen should have said
    // it could not tell.
    const typed = { id: "a3", nickname: "Typed", institution: "Typed", type: "bank", lastKnownBalance: 2500 };
    const data = { ...base, accounts: [...base.accounts, typed] };
    const store = build(data);
    assert.strictEqual(cashOn(store, Q, "2026-09-30").value, null);
    assert.strictEqual(netWorthByType(store, Q, "2026-09-30", data.accounts).bankTotal, 62500);
  });

  t("an overdrawn bank account is money owed, not money held", () => {
    // Found by a browser test: a balance of -3,00,000 was being read as 3,00,000
    // of cash, and the screen offered to park it in a liquid fund. A position's
    // value is signed, read in the account's own direction.
    const over = { id: "a3", nickname: "Overdrawn", institution: "Overdrawn", type: "bank",
      lastKnownBalance: -300000, balanceHistory: [{ asOfDate: "2026-09-30", balance: -300000 }] };
    const store = build({ ...base, accounts: [...base.accounts, over] });
    const c = cashOn(store, Q, "2026-09-30");
    assert.strictEqual(c.value, -240000);           // 10,000 + 50,000 - 3,00,000
    assert.strictEqual(c.dated.find((r) => r.accountId === "a3").value, -300000);
    assert.strictEqual(netWorthByType(store, Q, "2026-09-30", null).bankTotal, -240000);
  });

  t("'previous' steps each account back one reading, not back to a shared date", () => {
    const twice = { id: "a3", nickname: "Twice read", institution: "Twice read", type: "bank",
      lastKnownBalance: 9000,
      balanceHistory: [{ asOfDate: "2026-06-30", balance: 4000 }, { asOfDate: "2026-09-30", balance: 9000 }] };
    const store = build({ ...base, accounts: [...base.accounts, twice] });
    const prev = netWorthByTypePrevious(store, Q, null);
    // a1 and a2 have one reading each, so they stand still; a3 steps back to June.
    assert.strictEqual(prev.bankTotal, 10000 + 50000 + 4000);
    assert.deepStrictEqual(prev.rolledBack, [{ accountId: "a3", asOf: "2026-06-30" }]);
    assert.strictEqual(prev.single.length, 2);
  });

  t("an account read once shows no change rather than an invented past", () => {
    const store = build(base);
    const now = netWorthByType(store, Q, "2026-09-30", null);
    const prev = netWorthByTypePrevious(store, Q, null);
    assert.strictEqual(prev.bankTotal, now.bankTotal);
  });

  t("other investments are left at zero for 'previous', not filled from today's balance", () => {
    // The importer does not carry otherInvestments yet. Reporting today's stored
    // balance as the previous figure would say "no change" on an account that moved.
    const other = { id: "o1", nickname: "PPF", institution: "PPF", type: "otherInvestment", lastKnownBalance: 500000 };
    const data = { ...base, accounts: [...base.accounts, other] };
    const prev = netWorthByTypePrevious(build(data), Q, data.accounts);
    assert.strictEqual(prev.otherInvestmentsValue, 0);
    assert.deepStrictEqual(prev.notCarried, [{ accountId: "o1" }]);
  });

  t("portfolio totals are each account's own printed invested and current figures", () => {
    const demat = { id: "d1", nickname: "Demat", institution: "Broker", type: "demat" };
    const snap = (id, day, inv, cur) => ({ id, accountId: "d1", asOfDate: day, totalInvestedValue: inv, totalCurrentValue: cur, holdings: [] });
    const store = build({ ...base, accounts: [...base.accounts, demat],
      holdingSnapshots: [snap("s1", "2026-08-31", 100000, 120000), snap("s2", "2026-09-30", 110000, 150000)] });
    const m = investmentsOn(store, Q, "2026-10-05");
    assert.strictEqual(m.invested, 110000);          // the latest reading, not a sum of both
    assert.strictEqual(m.current, 150000);
    assert.deepStrictEqual(m.dated, [{ accountId: "d1", asOf: "2026-09-30", ageDays: 5 }]);
    // asked for an earlier date, the earlier reading answers
    assert.strictEqual(investmentsOn(store, Q, "2026-09-01").current, 120000);
  });

  t("an investment account with no reading is listed as missing, not counted as nothing held", () => {
    const demat = { id: "d1", nickname: "Demat", institution: "Broker", type: "demat" };
    const m = investmentsOn(build({ ...base, accounts: [...base.accounts, demat] }), Q, "2026-10-05");
    assert.strictEqual(m.current, 0);
    assert.deepStrictEqual(m.missing, [{ accountId: "d1" }]);
  });

  t("net worth by line splits the same readings the way the screens show them", () => {
    const data = {
      ...base,
      accounts: [...base.accounts,
        { id: "c1", nickname: "Card", institution: "Card", type: "creditCard", lastKnownBalance: 7000, balanceHistory: [{ asOfDate: "2026-09-30", balance: 7000 }] }],
    };
    const m = netWorthByType(build(data), Q, "2026-09-30", data.accounts);
    assert.strictEqual(m.bankTotal, 60000);
    assert.strictEqual(m.creditCardOwed, 7000);
    assert.strictEqual(m.netWorth, 53000);
  });

  t("cash and net worth agree on the bank line, because they read the same store", () => {
    const store = build(base);
    assert.strictEqual(cashOn(store, Q, "2026-09-30").value,
      netWorthByType(store, Q, "2026-09-30", null).bankTotal);
  });

  t("other investment entries are carried as confirmed positions and counted in net worth (backlog 663)", () => {
    const gold = { id: "g1", nickname: "Gold", institution: "Gold", type: "otherInvestment", assetSubtype: "Gold" };
    const data = { ...base, accounts: [...base.accounts, gold], otherInvestments: [
      { id: "e1", accountId: "g1", asOfDate: "2026-06-01", investedValue: 1000, currentValue: 4000 },
      { id: "e2", accountId: "g1", asOfDate: "2026-09-01", investedValue: 1000, currentValue: 5000 } ] };
    const r = modelFromAppState(data);
    const m = netWorthByType(r.store, Q, "2026-09-30", data.accounts);
    assert.strictEqual(m.otherInvestmentsValue, 5000);                       // the newest entry on or before the date, not a sum
    assert.strictEqual(netWorthByType(r.store, Q, "2026-07-01", data.accounts).otherInvestmentsValue, 4000); // what was known then
    const p = Object.values(r.store.positions).filter((x) => x.accountId === "g1");
    assert.strictEqual(p.length, 2); assert.ok(p.every((x) => x.state === "confirmed" && x.sourceType === "typed"));
    assert.strictEqual(m.dated.filter((d) => d.accountId === "g1").length, 1); assert.strictEqual(m.undated.length, 0);
  });
  t("an entry with no account, no date or no value is reported, not dropped silently", () => {
    const gold = { id: "g1", nickname: "Gold", institution: "Gold", type: "otherInvestment", assetSubtype: "Gold" };
    const r = modelFromAppState({ ...base, accounts: [...base.accounts, gold], otherInvestments: [
      { id: "x1", accountId: "nope", asOfDate: "2026-09-01", currentValue: 1 }, { id: "x2", accountId: "g1", asOfDate: "soon", currentValue: 1 }, { id: "x3", accountId: "g1", asOfDate: "2026-09-01" } ] });
    assert.strictEqual(r.report.notImported.filter((n) => n.what === "other investment entry").length, 3);
  });
  t("a closed other-investment account takes no part", () => {
    const gold = { id: "g1", nickname: "Gold", institution: "Gold", type: "otherInvestment", assetSubtype: "Gold", status: "closed", closedOn: "2026-08-01" };
    const data = { ...base, accounts: [...base.accounts, gold], otherInvestments: [{ id: "e1", accountId: "g1", asOfDate: "2026-06-01", currentValue: 4000 }] };
    assert.strictEqual(netWorthByType(modelFromAppState(data).store, Q, "2026-09-30", data.accounts).otherInvestmentsValue, 0);
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
