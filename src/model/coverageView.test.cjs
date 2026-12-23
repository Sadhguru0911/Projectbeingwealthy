/** V5.7 coverage view C1 (backlog 662): one view of every component and its gap. Run: node src/model/coverageView.test.cjs */
(async () => {
  const assert = require("assert"), fs = require("fs"), path = require("path");
  const V = await import("./coverageView.js");
  const S = await import("../accounts/status.js");
  const { importV1Backup } = await import("./importV1.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const TODAY = "2026-12-01";
  const rowOf = (res, id) => res.rows.find((r) => r.accountId === id);

  const accounts = [
    { id: "bank1", type: "bank", nickname: "Salary", balanceHistory: [{ date: "2026-11-20", asOfDate: "2026-11-20", balance: 100 }] },
    { id: "bank2", type: "bank", nickname: "Old bank", uploadHistory: [{ periodEnd: "2026-09-30" }] },
    { id: "card1", type: "creditCard", nickname: "Card" },
    { id: "dem1", type: "demat", nickname: "Demat" },
    { id: "dem2", type: "demat", nickname: "Demat fresh" },
    { id: "oi1", type: "otherInvestment", nickname: "Gold", assetSubtype: "Gold" },
    { id: "oi2", type: "otherInvestment", nickname: "Flat", assetSubtype: "Property" },
    { id: "oi3", type: "otherInvestment", nickname: "Lent", assetSubtype: "MoneyLent", checkEveryDays: 400 },
    { id: "fd1", type: "otherInvestment", nickname: "Bank FD", assetSubtype: "FD", maturityDate: "2026-11-15" },
    { id: "fd2", type: "otherInvestment", nickname: "Bank FD 2", assetSubtype: "FD", maturityDate: "2027-05-01" },
    { id: "loan1", type: "debt", nickname: "Car loan" },
    { id: "loan2", type: "debt", nickname: "Home loan" },
    { id: "loan3", type: "debt", nickname: "No schedule" },
    { id: "pol1", type: "insurance", nickname: "Health", policy: { fields: { endOrRenewal: { value: "2027-02-21" } } } },
    { id: "pol2", type: "insurance", nickname: "Old policy", policy: { fields: { endOrRenewal: { value: "2026-03-21" } } } },
    { id: "gone", type: "bank", nickname: "Closed", status: "closed", closedOn: "2026-01-01" },
    { id: "snz", type: "bank", nickname: "Snoozed", uploadHistory: [{ periodEnd: "2026-08-01" }], staleSnoozeUntil: "2027-01-01" },
  ];
  const data = {
    accounts,
    transactions: [{ id: "t1", accountId: "card1", date: "2026-10-01" }],
    holdingSnapshots: [{ accountId: "dem1", asOfDate: "2026-08-15" }, { accountId: "dem2", asOfDate: "2026-10-20" }],
    otherInvestments: [
      { accountId: "oi1", asOfDate: "2026-04-01", currentValue: 1 }, { accountId: "oi1", asOfDate: "2026-02-01", currentValue: 1 },
      { accountId: "oi2", asOfDate: "2026-03-01", currentValue: 1 }, { accountId: "oi3", asOfDate: "2025-12-15", currentValue: 1 },
      { accountId: "fd1", asOfDate: "2026-01-01", currentValue: 1 }, { accountId: "fd2", asOfDate: "2026-01-01", currentValue: 1 },
    ],
    debtSchedules: [
      { accountId: "loan1", entries: [{ period: "2026-10" }, { period: "2027-05" }] },
      { accountId: "loan2", entries: [{ period: "2025-01" }, { period: "2026-06" }] },
    ],
  };
  const res = V.coverageView(data, TODAY);

  t("a closed account is not in the view", () => assert.strictEqual(rowOf(res, "gone"), undefined));
  t("every other component has one row", () => assert.strictEqual(res.rows.length, accounts.length - 1));
  t("bank and card: 30 days from the last word, the day itself is not yet late", () => {
    const b1 = rowOf(res, "bank1"); assert.strictEqual(b1.status, "current"); assert.strictEqual(b1.lastUpdated, "2026-11-20"); assert.strictEqual(b1.nextCheck, "2026-12-20");
    const b2 = rowOf(res, "bank2"); assert.strictEqual(b2.status, "gap"); assert.strictEqual(b2.ageDays, 62);
    assert.strictEqual(V.coverageView({ accounts: [{ id: "x", type: "bank", uploadHistory: [{ periodEnd: "2026-11-01" }] }] }, TODAY).rows[0].status, "current"); // exactly 30 days
    assert.strictEqual(V.coverageView({ accounts: [{ id: "x", type: "bank", uploadHistory: [{ periodEnd: "2026-10-31" }] }] }, TODAY).rows[0].status, "gap"); // 31 days
  });
  t("a card with only a transaction reads that transaction as its last word", () => assert.strictEqual(rowOf(res, "card1").lastUpdated, "2026-10-01"));
  t("a snoozed account in a gap is shown as snoozed, not as a gap", () => assert.strictEqual(rowOf(res, "snz").status, "snoozed"));
  t("holdings: a reading is good for 90 days", () => {
    assert.strictEqual(rowOf(res, "dem1").status, "gap"); assert.strictEqual(rowOf(res, "dem1").ageDays, 108);
    assert.strictEqual(rowOf(res, "dem2").status, "current"); assert.strictEqual(rowOf(res, "dem2").nextCheck, "2027-01-18");
  });
  t("other investments: each kind has its own shelf life and the newest entry counts", () => {
    const g = rowOf(res, "oi1"); assert.strictEqual(g.lastUpdated, "2026-04-01"); assert.strictEqual(g.limitDays, 180); assert.strictEqual(g.status, "gap"); // 244 days
    const f = rowOf(res, "oi2"); assert.strictEqual(f.limitDays, 365); assert.strictEqual(f.status, "current");
  });
  t("the person's own number for one account wins over the kind's", () => {
    const l = rowOf(res, "oi3"); assert.strictEqual(l.limitDays, 400); assert.strictEqual(l.limitIsOwn, true); assert.strictEqual(l.status, "current");
  });
  t("an FD is due at its maturity date, not after a number of days", () => {
    assert.strictEqual(rowOf(res, "fd1").status, "gap"); assert.ok(/^Matured 2026-11-15/.test(rowOf(res, "fd1").gapText));
    assert.strictEqual(rowOf(res, "fd2").status, "current"); assert.strictEqual(rowOf(res, "fd2").nextCheck, "2027-05-01");
  });
  t("an FD with no maturity date falls back to a year from its last value", () => {
    const r = V.coverageView({ accounts: [{ id: "f", type: "otherInvestment", assetSubtype: "FD" }], otherInvestments: [{ accountId: "f", asOfDate: "2025-10-01" }] }, TODAY).rows[0];
    assert.strictEqual(r.limitDays, 365); assert.strictEqual(r.status, "gap");
  });
  t("loans: covered to the end of the last month on the schedule; none on file is unknown", () => {
    assert.strictEqual(rowOf(res, "loan1").coveredThrough, "2027-05-31"); assert.strictEqual(rowOf(res, "loan1").status, "current");
    assert.strictEqual(rowOf(res, "loan2").coveredThrough, "2026-06-30"); assert.strictEqual(rowOf(res, "loan2").status, "gap");
    assert.strictEqual(rowOf(res, "loan3").status, "unknown");
  });
  t("policies: covered to the end or renewal date", () => {
    assert.strictEqual(rowOf(res, "pol1").status, "current"); assert.strictEqual(rowOf(res, "pol2").status, "gap");
  });
  t("a component with nothing on file is unknown, not a gap", () => {
    assert.strictEqual(rowOf(res, "dem1").status, "gap"); // has a reading
    const r = V.coverageView({ accounts: [{ id: "d", type: "demat" }] }, TODAY).rows[0];
    assert.strictEqual(r.status, "unknown"); assert.strictEqual(r.gapText, "Nothing on file yet");
  });
  t("the summary counts add up and gaps sort first, oldest first", () => {
    const s = res.summary; assert.strictEqual(s.current + s.gaps + s.snoozed + s.unknown, s.total);
    const first = res.rows.filter((r) => r.status === "gap"); for (let i = 1; i < first.length; i++) assert.ok((first[i - 1].ageDays || 0) >= (first[i].ageDays || 0));
    assert.strictEqual(res.rows[0].status, "gap");
  });
  t("the actions offered match the group", () => {
    assert.deepStrictEqual(rowOf(res, "bank2").actions, ["upload", "unchanged", "closed", "later"]);
    assert.deepStrictEqual(rowOf(res, "card1").actions, ["upload", "closed", "later"]);
    assert.ok(rowOf(res, "oi1").actions.includes("updateValue")); assert.ok(!rowOf(res, "dem1").actions.includes("unchanged"));
  });
  t("it changes nothing it was given", () => {
    const before = JSON.stringify(data); V.coverageView(data, TODAY); assert.strictEqual(JSON.stringify(data), before);
  });
  t("same input, same output (no clock is read)", () => assert.deepStrictEqual(V.coverageView(data, TODAY), V.coverageView(data, TODAY)));

  // The old stale-statement functions (accounts/status.js staleAccounts, oldestBalance) were run on the masked fixture and on the real book on 1 Dec 2026, before they
  // were removed (backlog 662, C3). Their answers are kept here, so the view is held to exactly what they said.
  const stale = (d, today) => V.coverageView(d, today).rows.filter((r) => r.group === "statements" && r.pastLimit && r.status !== "snoozed").sort((a, b) => b.ageDays - a.ageDays).map((r) => r.nickname + ":" + r.ageDays);
  const oldest = (d, today) => { const r = V.coverageView(d, today).rows.filter((x) => x.type === "bank" && x.ageDays !== null).sort((a, b) => b.ageDays - a.ageDays)[0]; return r ? r.nickname + ":" + r.ageDays : null; };
  const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const fxd = fx.data || fx;
  const FROZEN_FIXTURE = { "2026-01-31": [[], "Example Bank:-58"], "2026-03-15": [[], "Example Bank:-15"], "2026-12-01": [["Example Card:280", "Example Bank:246"], "Example Bank:246"] };
  for (const [today, [st, ol]] of Object.entries(FROZEN_FIXTURE)) t("same as the old stale card on the masked fixture, " + today, () => { assert.deepStrictEqual(stale(fxd, today), st); assert.strictEqual(oldest(fxd, today), ol); });
  const real = "/tmp/being-wealthy-backup-2026-11-18.migrated.json";
  const FROZEN_REAL = {
    "2026-11-18": [["AU Small Finance Bank:110", "Scapia:87", "Kotak Mahindra Bank:82", "Standard Chartered Bank:49"], "AU Small Finance Bank:110"],
    "2026-12-01": [["AU Small Finance Bank:123", "Scapia:100", "Kotak Mahindra Bank:95", "Standard Chartered Bank:62"], "AU Small Finance Bank:123"],
    "2027-03-01": [["AU Small Finance Bank:213", "Scapia:190", "Kotak Mahindra Bank:185", "Standard Chartered Bank:152"], "AU Small Finance Bank:213"],
  };
  if (fs.existsSync(real)) {
    const rd = JSON.parse(fs.readFileSync(real, "utf8")).data;
    for (const [today, [st, ol]] of Object.entries(FROZEN_REAL)) t("same as the old stale card on the real book, " + today, () => { assert.deepStrictEqual(stale(rd, today), st); assert.strictEqual(oldest(rd, today), ol); });
    t("the real book gives one row per open account, none left unexplained", () => {
      const v = V.coverageView(rd, "2026-12-01");
      assert.strictEqual(v.rows.length, rd.accounts.filter((a) => S.isOpen(a)).length);
      for (const r of v.rows) assert.ok(["current", "gap", "snoozed", "unknown"].includes(r.status), r.nickname);
      console.log("     real book:", JSON.stringify(v.summary), v.rows.map((r) => r.nickname + ":" + r.status).join(" | "));
    });
  } else console.log("skip - real book not found");

  t("the month grid comes from the Coverage records when the store is given", () => {
    const { store } = importV1Backup(JSON.parse(JSON.stringify(fx)), { residue: true });
    const v = V.coverageView({ ...fxd, store }, "2026-02-15");
    const withMonths = v.rows.filter((r) => r.months.length);
    assert.ok(withMonths.length >= 1);
    for (const r of withMonths) for (const m of r.months) assert.ok(["covered", "partial", "none", "unknown"].includes(m.state));
  });
  t("a hole between two statements is a gap; a history that starts mid-month, or ends early, is not", () => {
    const mk = (spans) => { const coverage = {}; spans.forEach(([a, b], i) => { coverage["c" + i] = { id: "c" + i, accountId: "a", claimedFrom: a, claimedTo: b, basis: "observed" }; }); return { coverage }; };
    const acct = [{ id: "a", type: "bank", nickname: "A", uploadHistory: [{ periodEnd: "2026-11-25" }] }];
    const one = V.coverageView({ accounts: acct, store: mk([["2026-10-22", "2026-11-25"]]) }, TODAY).rows[0];
    assert.deepStrictEqual(one.gaps, []); assert.strictEqual(one.status, "current");
    const two = V.coverageView({ accounts: acct, store: mk([["2026-06-01", "2026-07-31"], ["2026-10-01", "2026-11-25"]]) }, TODAY).rows[0];
    assert.deepStrictEqual(two.gaps.map((g) => g.month), ["2026-08", "2026-09"]); assert.strictEqual(two.status, "gap"); assert.ok(/Missing: Aug, Sep/.test(two.gapText));
  });
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
