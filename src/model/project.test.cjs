/** Tests for V5.1b and V5.1d (backlog 352; V5_SCOPE.md section 7): the importer carries the
 *  new fields and a residue, and the projection gives the old lists back exactly.
 *  Run: node src/model/project.test.cjs
 *  A real backup is checked too when BW_REAL_BACKUP names one; it is never part of the repo. */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const R = await import("./residue.js");
  const St = await import("./store.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const mk = (data) => ({ beingWealthyBackup: true, exportedAt: "2026-10-28T00:00:00.000Z", version: 1, data });
  const roundTrip = (payload) => {
    const { store, report } = importV1Backup(payload, { residue: true });
    return { store, report, out: P.projectData(store) };
  };
  // The one documented difference (backlog 483): a linked account on a row that is not a Transfer or an Investment is taken off at import.
  const withoutImpossibleLinks = (data) => ({ ...data, transactions: (data.transactions || []).map((t) => { if (!(t && t.linkedAccountId && t.category && (!["Transfer", "Investment"].includes(t.category) || (t.category === "Transfer" && t.subCategory === "External")))) return t; const { linkedAccountId, ...rest } = t; return rest; }) });
  /** Every list equal, in order, a false flag and an absent one counting as the same. */
  const sameLists = (orig, out, label) => {
    const keys = new Set([...Object.keys(orig), ...Object.keys(out)]);
    for (const k of keys) {
      const a = orig[k], b = out[k];
      if (Array.isArray(a) || Array.isArray(b)) {
        const A = a || [], B = b || [];
        assert.strictEqual(B.length, A.length, `${label}: ${k} has ${B.length} records, expected ${A.length}`);
        A.forEach((x, i) => assert.ok(R.deepEqualLoose(x, B[i]), `${label}: ${k}[${i}] differs\n  was ${JSON.stringify(x)}\n  got ${JSON.stringify(B[i])}`));
      } else assert.ok(R.deepEqualLoose(a, b), `${label}: ${k} differs`);
    }
  };

  const acct = (o) => ({ id: "a1", institution: "Bank", nickname: "Main", type: "bank", ...o });
  const tx = (o) => ({ id: "t1", accountId: "a1", importBatchId: "b1", date: "2026-01-05", description: "UPI/123/SWIGGY", merchant: "Swiggy", amount: 100, direction: "debit", category: "Expense", subCategory: "Food", frequencyClass: "Variable", purpose: "x", ...o });

  /* ---------------- the fixture and (when present) the real backup ---------------- */

  await t("the masked fixture comes back exactly, record for record and in order", () => {
    const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
    const { out } = roundTrip(payload);
    sameLists(payload.data, out, "fixture");
  });

  const realPath = process.env.BW_REAL_BACKUP;
  if (realPath && fs.existsSync(realPath)) {
    await t("a real backup comes back exactly (named by BW_REAL_BACKUP, never committed)", () => {
      const payload = JSON.parse(fs.readFileSync(realPath, "utf8"));
      const { out, report } = roundTrip(payload);
      assert.deepStrictEqual(report.problems, []);
      sameLists(withoutImpossibleLinks(payload.data), out, "real backup");
    });
  } else console.log("skip - real backup (set BW_REAL_BACKUP to a backup file to run it)");

  /* ---------------- what is carried ---------------- */

  await t("an event carries its parts, channel, reference, counterparty type and the four flags", () => {
    const parts = { mode: "UPI", reference: "9876", counterpartyName: "Swiggy" };
    const p = mk({ accounts: [acct()], transactions: [tx({ parts, counterpartyType: "merchant", merchantLocked: true, noLinkedAccount: true, transferDismissed: true, pendingAccountName: "HDFC Loan", handEdited: true })] });
    const { store, out } = roundTrip(p);
    const e = store.events.t1;
    assert.deepStrictEqual(e.parts, parts);
    assert.strictEqual(e.channel, "UPI");
    assert.strictEqual(e.reference, "9876");
    assert.strictEqual(e.description, "UPI/123/SWIGGY", "the statement wording is a defined attribute");
    assert.strictEqual(e.counterpartyType, "merchant");
    assert.ok(e.merchantLocked && e.noLinkedAccount && e.transferDismissed && e.handEdited);
    assert.strictEqual(e.pendingAccountName, "HDFC Loan");
    sameLists(p.data, out, "event");
  });

  await t("a badly formed value is not carried as a defined field, and is not lost either", () => {
    const p = mk({ accounts: [acct()], transactions: [tx({ counterpartyType: "robot", merchantLocked: "yes", parts: "UPI" })] });
    const { store, out } = roundTrip(p);
    assert.strictEqual(store.events.t1.counterpartyType, undefined);
    assert.strictEqual(store.events.t1.merchantLocked, undefined);
    assert.strictEqual(out.transactions[0].counterpartyType, "robot", "kept in the residue");
    assert.strictEqual(out.transactions[0].merchantLocked, "yes");
    assert.strictEqual(out.transactions[0].parts, "UPI");
  });

  await t("a goal carries its created-on day and its plan, and a target date only if it already had one", () => {
    const g = { id: "g1", name: "Education", type: "Short-term", yearsToGoal: 10, costToday: 500000, createdAt: Date.UTC(2026, 8, 3, 10), sipPlannedMonthly: 10000, sipStartDate: "2026-10-01", reserveMonthly: 0, manualLumpsumAllocation: 0, assignedInstrumentKeys: ["a1"], fundingMethod: "sip" };
    const p = mk({ accounts: [acct()], goals: [g, { ...g, id: "g2", targetDate: "2036-09-03", sipStartDate: null }] });
    const { store, out } = roundTrip(p);
    assert.strictEqual(store.goals.g1.createdOn, "2026-09-03");
    assert.strictEqual(store.goals.g1.targetDate, undefined, "not worked out here");
    assert.strictEqual(store.goals.g2.targetDate, "2036-09-03");
    assert.strictEqual(store.goals.g1.sipPlannedMonthly, 10000);
    assert.strictEqual(store.goals.g1.yearsToGoal, 10);
    assert.deepStrictEqual(out.goals[0].assignedInstrumentKeys, ["a1"]);
    sameLists(p.data, out, "goals");
  });

  await t("an upload keeps the moment of import to the millisecond", () => {
    const p = mk({ accounts: [acct({ uploadHistory: [{ batchId: "b1", importedAt: 1788179262602, periodStart: "2026-01-01", periodEnd: "2026-01-31", transactionCount: 1 }] })], transactions: [tx()] });
    const { store, out } = roundTrip(p);
    assert.strictEqual(store.documents.b1.importedAtMs, 1788179262602);
    assert.strictEqual(store.documents.b1.importedAt, "2026-08-31");
    assert.strictEqual(out.accounts[0].uploadHistory[0].importedAt, 1788179262602);
  });

  /* ---------------- the residue ---------------- */

  await t("a record the model fully describes carries no residue", () => {
    const p = mk({ accounts: [acct()], transactions: [{ id: "t1", accountId: "a1", date: "2026-01-05", merchant: "Swiggy", amount: 100, direction: "debit", category: "Expense", subCategory: "Food", frequencyClass: "Variable", purpose: "x" }] });
    const { store } = roundTrip(p);
    assert.strictEqual(store.events.t1.legacy, undefined);
    assert.strictEqual(store.accounts.a1.legacy, undefined);
  });

  await t("residue is off by default, so the screens' own model is the same size as before", () => {
    const p = mk({ accounts: [acct()], transactions: [tx()] });
    const { store } = importV1Backup(p);
    assert.strictEqual(store.events.t1.legacy, undefined);
    assert.deepStrictEqual(store.held, {});
    assert.deepStrictEqual(store.app, {});
  });

  await t("null stays null and a field the old record never had stays absent", () => {
    const p = mk({ accounts: [acct()], transactions: [tx({ frequency: null, control: null, linkedAccountId: null })], rules: [{ id: "r1", pattern: "swiggy", category: "Expense", subCategory: "Food", frequency: null, source: "learned", priority: 1, keepBoth: ["a"] }] });
    const { out } = roundTrip(p);
    assert.strictEqual(out.transactions[0].frequency, null);
    assert.ok(!("scope" in out.rules[0]), "scope was never on the old rule");
    assert.deepStrictEqual(out.rules[0].keepBoth, ["a"]);
    assert.strictEqual(out.rules[0].frequency, null);
  });

  await t("a false flag and a missing flag are read the same", () => {
    const p = mk({ accounts: [acct()], transactions: [tx({ handEdited: false, merchantLocked: false })] });
    const { store, out } = roundTrip(p);
    assert.strictEqual(store.events.t1.legacy && store.events.t1.legacy.handEdited, undefined);
    assert.ok(!out.transactions[0].handEdited);
  });

  /* ---------------- nothing is dropped ---------------- */

  await t("a bad row is set aside whole and the rest of the list comes through", () => {
    const p = mk({ accounts: [acct()], transactions: [tx({ id: "t1" }), tx({ id: "t2", direction: "sideways" }), tx({ id: "t3", date: "not a day" }), tx({ id: "t4", amount: 5 })] });
    const { store, out, report } = roundTrip(p);
    assert.deepStrictEqual(Object.keys(store.events), ["t1", "t4"]);
    assert.deepStrictEqual(out.transactions.map((x) => x.id), ["t1", "t4", "t2", "t3"], "held rows come back at the end");
    assert.strictEqual(store.held.transactions.length, 2);
    assert.ok(report.problems.some((x) => x.includes("t3")));
    // a version 1 file restored the old way still refuses the whole batch
    const old = importV1Backup(p);
    assert.strictEqual(Object.keys(old.store.events).length, 0);
  });

  await t("two records with one id: the last is in the model and the earlier is held, so both come back", () => {
    const p = mk({ accounts: [acct()], transactions: [tx({ id: "t1", amount: 1 }), tx({ id: "t1", amount: 2 })], rules: [{ id: "r", pattern: "a", category: "Expense", source: "learned", priority: 1 }, { id: "r", pattern: "b", category: "Expense", source: "learned", priority: 2 }] });
    const { out } = roundTrip(p);
    assert.strictEqual(out.transactions.length, 2);
    assert.deepStrictEqual(out.transactions.map((x) => x.amount).sort(), [1, 2]);
    assert.strictEqual(out.rules.length, 2);
  });

  await t("a transaction on an account the backup does not hold is set aside, not dropped", () => {
    const p = mk({ accounts: [acct()], transactions: [tx(), tx({ id: "t9", accountId: "ghost" })] });
    const { out } = roundTrip(p);
    assert.ok(out.transactions.some((x) => x.id === "t9"));
  });

  await t("an account the model refuses is held whole", () => {
    const p = mk({ accounts: [acct(), acct({ id: "a2", type: "spaceship" })], transactions: [tx()] });
    const { out, store } = roundTrip(p);
    assert.deepStrictEqual(out.accounts.map((a) => a.id), ["a1", "a2"]);
    assert.strictEqual(store.held.accounts.length, 1);
  });

  await t("a record with no id is held whole", () => {
    const p = mk({ accounts: [acct()], transactions: [tx(), { ...tx(), id: undefined }], merchantAliases: [{ canonical: "X", variants: ["x"] }] });
    const { out } = roundTrip(p);
    assert.strictEqual(out.transactions.length, 2);
    assert.strictEqual(out.merchantAliases.length, 1);
  });

  await t("two uploads that share an id on one account still come back as two", () => {
    const up = { fileName: "a.pdf", kind: "policy", importedAt: "2026-01-01" };
    const p = mk({ accounts: [acct({ uploadHistory: [up, { ...up }] })] });
    const { out } = roundTrip(p);
    assert.strictEqual(out.accounts[0].uploadHistory.length, 2);
  });

  await t("a balance reading with no date is kept in the account's residue", () => {
    const hist = [{ date: "2026-01-31", balance: 10, importBatchId: "b1" }, { balance: 20, importBatchId: "b1" }];
    const p = mk({ accounts: [acct({ balanceHistory: hist, lastKnownBalance: 20 })], transactions: [tx()] });
    const { out } = roundTrip(p);
    assert.deepStrictEqual(out.accounts[0].balanceHistory, hist);
  });

  await t("a snapshot whose holdings the model cannot reproduce keeps the list whole; one it can does not", () => {
    const snap = (extra) => ({ id: "s1", accountId: "a1", asOfDate: "2026-09-30", importedAt: 1788179262602, batchId: "bs1", instrumentType: "mutual_fund", totalInvestedValue: 100, totalCurrentValue: 120, reconciled: true, holdings: [{ name: "Fund A", isin: "INF1", amc: "AMC", currentValue: 120, investedValue: 100, units: 3, status: "Active", ...extra }, { name: "No value", isin: "INF2" }] });
    const up = [{ batchId: "bs1", snapshotId: "s1", asOfDate: "2026-09-30", importedAt: 1788179262602, holdingCount: 2 }];
    const p = mk({ accounts: [acct({ type: "mutual_fund", uploadHistory: up })], holdingSnapshots: [snap({})] });
    const { store, out } = roundTrip(p);
    sameLists(p.data, out, "snapshot");
    assert.ok(store.documents.bs1.legacySnapshot.holdings, "a holding with no value has no reading, so the list is kept whole");
    const p2 = mk({ accounts: [acct({ type: "mutual_fund", uploadHistory: up })], holdingSnapshots: [{ ...snap({}), holdings: [snap({}).holdings[0]] }] });
    const r2 = roundTrip(p2);
    sameLists(p2.data, r2.out, "snapshot 2");
    assert.strictEqual(r2.store.documents.bs1.legacySnapshot.holdings, undefined, "reproduced from the model's own readings");
  });

  await t("a snapshot with no upload entry, or on an unknown account, is held whole", () => {
    const s = { id: "s1", accountId: "a1", asOfDate: "2026-09-30", batchId: "nope", totalCurrentValue: 5, holdings: [] };
    const p = mk({ accounts: [acct({ type: "mutual_fund" })], holdingSnapshots: [s, { ...s, id: "s2", accountId: "ghost" }, { ...s, id: "s3", asOfDate: "soon" }] });
    const { out } = roundTrip(p);
    assert.strictEqual(out.holdingSnapshots.length, 3);
  });

  await t("snapshots keep their order even though their documents are stored by account", () => {
    const mkSnap = (id, acc, batch) => ({ id, accountId: acc, asOfDate: "2026-09-30", batchId: batch, instrumentType: "mutual_fund", totalInvestedValue: 1, totalCurrentValue: 2, holdings: [] });
    const accounts = [acct({ id: "a1", type: "mutual_fund", uploadHistory: [{ batchId: "b1", snapshotId: "sa", asOfDate: "2026-09-30" }] }), acct({ id: "a2", type: "mutual_fund", uploadHistory: [{ batchId: "b2", snapshotId: "sb", asOfDate: "2026-09-30" }] })];
    const p = mk({ accounts, holdingSnapshots: [mkSnap("sb", "a2", "b2"), mkSnap("sa", "a1", "b1")] });
    const { out } = roundTrip(p);
    assert.deepStrictEqual(out.holdingSnapshots.map((x) => x.id), ["sb", "sa"]);
  });

  /* ---------------- the model stays the source of truth ---------------- */

  await t("a change made in the model shows through the projection; residue never hides it", () => {
    const p = mk({ accounts: [acct()], transactions: [tx({ aiRegime: true })], goals: [{ id: "g1", name: "G", type: "Short-term", costToday: 100, createdAt: 1788179262602 }] });
    const { store } = roundTrip(p);
    const changed = { ...store, events: { ...store.events, t1: { ...store.events.t1, amount: 777, classification: { ...store.events.t1.classification, category: "Income" } } }, goals: { ...store.goals, g1: { ...store.goals.g1, targetAmount: 900 } } };
    const out = P.projectData(changed);
    assert.strictEqual(out.transactions[0].amount, 777);
    assert.strictEqual(out.transactions[0].category, "Income");
    assert.strictEqual(out.transactions[0].aiRegime, true, "a field the model does not describe is still there");
    assert.strictEqual(out.goals[0].costToday, 900);
  });

  await t("a record added to the model by name has no residue and still projects", () => {
    const p = mk({ accounts: [acct()], transactions: [tx()] });
    const { store } = roundTrip(p);
    const added = St.addEvents(store, [{ id: "n1", accountId: "a1", date: "2026-02-01", amount: 5, direction: "in", counterparty: "Refund", sourceType: "typed" }], {}).store;
    const out = P.projectData(added);
    assert.strictEqual(out.transactions.length, 2);
    assert.deepStrictEqual(out.transactions[1], { id: "n1", accountId: "a1", date: "2026-02-01", amount: 5, direction: "credit", merchant: "Refund" });
  });

  await t("what is not an entity yet is kept whole under app, and nothing in it is touched", () => {
    const data = { accounts: [acct()], transactions: [tx()], budgets: { Food: 5000 }, cashBuffer: 150000, chatThreads: [{ id: "c1", messages: [{ role: "user", text: "hi" }] }], profile: { profileQA: { Q1: "a" } }, debtSchedules: [{ id: "d1", accountId: "a1", periods: [{ dueDate: "2026-02-01", emi: 10 }] }], otherInvestments: [{ id: "o1", name: "PPF" }], futureThing: { a: 1 } };
    const { store, out } = roundTrip(mk(data));
    assert.deepStrictEqual(store.app.budgets, { Food: 5000 });
    assert.strictEqual(store.app.futureThing.a, 1);
    sameLists(data, out, "app");
  });

  await t("the inventory names what still lives in residue, and counts it", () => {
    const p = mk({ accounts: [acct({ active: false })], transactions: [tx({ aiRegime: true }), tx({ id: "t2", aiRegime: true })] });
    const { store } = roundTrip(p);
    const inv = P.residueInventory(store);
    assert.strictEqual(inv["transaction.aiRegime"], 2);
    assert.strictEqual(inv["transaction.description"], undefined, "the wording is in the model now, not the residue");
  });

  await t("projecting is fast enough to run on every change: 20,000 transactions in under a second", () => {
    const txs = [];
    for (let i = 0; i < 20000; i++) txs.push(tx({ id: "t" + i, date: "2026-01-" + String(1 + (i % 28)).padStart(2, "0"), amount: i % 500 + 1 }));
    const p = mk({ accounts: [acct()], transactions: txs });
    const t0 = Date.now();
    const { store } = importV1Backup(p, { residue: true });
    const t1 = Date.now();
    const out = P.projectData(store);
    const t2 = Date.now();
    assert.strictEqual(out.transactions.length, 20000);
    console.log(`     import ${t1 - t0} ms, projection ${t2 - t1} ms`);
    assert.ok(t2 - t1 < 1000);
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
