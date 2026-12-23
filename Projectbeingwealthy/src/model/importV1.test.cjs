/** Tests for the version 1 backup importer (backlog 352, step V3).
 *  Run: node src/model/importV1.test.cjs
 *
 *  The fixture is a masked backup holding one of every shape the real file has —
 *  a statement that states its span, one that states only its date, one that
 *  states neither, a holdings snapshot, a policy, a closed account, a transfer
 *  with no account on the other side, and two rows the importer must refuse. */
(async () => {
  const assert = require("assert"), fs = require("fs"), path = require("path");
  const { importV1Backup, resolveSpan } = await import("./importV1.js");
  const Q = await import("./selectors.js");
  const R = await import("./reconcile.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const { store, report } = importV1Backup(payload);
  const found = (list, text) => list.some((x) => JSON.stringify(x).includes(text));

  t("a file that is not a backup is refused, and says why", () => {
    assert.ok(importV1Backup(null).report.problems[0].includes("not a backup"));
    assert.ok(importV1Backup({}).report.problems[0].includes("does not say it is a Being Wealthy backup"));
    assert.ok(importV1Backup({ beingWealthyBackup: true }).report.problems[0].includes("no data section"));
  });

  t("the whole fixture imports with no problems at all", () => {
    assert.deepStrictEqual(report.problems, []);
  });

  /* ---------------- the span rule ---------------- */

  t("the claimed span wins where the statement prints one", () => {
    const s = resolveSpan({ extractedPeriodStart: "2026-01-01", extractedPeriodEnd: "2026-01-31", periodStart: "2026-01-02", periodEnd: "2026-01-29" }, null);
    assert.deepStrictEqual(s, { claimedFrom: "2026-01-01", claimedTo: "2026-01-31", spanSource: "claimed" });
  });

  t("without a claimed span the statement date ends it, and the previous span starts it", () => {
    const s = resolveSpan({ statementDate: "2026-02-28", periodStart: "2026-02-02", periodEnd: "2026-02-25" }, "2026-01-31");
    assert.deepStrictEqual(s, { claimedFrom: "2026-02-01", claimedTo: "2026-02-28", spanSource: "statementDate" });
    // With no previous statement it starts at the first row instead.
    assert.strictEqual(resolveSpan({ statementDate: "2026-02-28", periodStart: "2026-02-02" }, null).claimedFrom, "2026-02-02");
  });

  t("with neither, the rows are used and the span is marked as inferred", () => {
    const s = resolveSpan({ periodStart: "2026-03-02", periodEnd: "2026-03-30" }, "2026-02-28");
    assert.strictEqual(s.spanSource, "inferredFromRows");
    assert.strictEqual(s.claimedFrom, null);
    assert.strictEqual(s.observedFrom, "2026-03-02");
  });

  t("an upload with no span at all is reported, not guessed at", () => {
    assert.strictEqual(resolveSpan({}, null), null);
  });

  t("all three routes are exercised by the fixture and recorded on each record", () => {
    const by = {};
    report.coverage.forEach((c) => { by[c.spanSource] = (by[c.spanSource] || 0) + 1; });
    assert.deepStrictEqual(by, { claimed: 2, statementDate: 1, inferredFromRows: 1 });
    const spans = Object.values(store.coverage).filter((c) => c.accountId === "acc_bank1").map((c) => c.spanSource).sort();
    assert.deepStrictEqual(spans, ["claimed", "inferredFromRows", "statementDate"]);
  });

  /* ---------------- accounts ---------------- */

  t("the free-plan 'active' flag is not mistaken for open or closed", () => {
    // Five of eleven accounts in the real backup are active:false, including the
    // main bank account. Only `status` closes an account.
    assert.strictEqual(store.accounts.acc_bank1.status, "open");
    assert.strictEqual(store.accounts.acc_card1.status, "open");
    assert.strictEqual(store.accounts.acc_closed1.status, "closed");
    assert.strictEqual(store.accounts.acc_bank1.class, "asset");
    assert.strictEqual(store.accounts.acc_card1.class, "liability");
    assert.strictEqual(store.accounts.acc_ins1.class, "none");
  });

  t("institutions are made once per name, and carry no guessed type", () => {
    // Example Bank is on two accounts, so there is one record for it.
    assert.strictEqual(Object.keys(store.institutions).length, 4);
    const inst = store.institutions[store.accounts.acc_bank1.institutionId];
    assert.strictEqual(inst.name, "Example Bank");
    assert.strictEqual(inst.type, undefined);
  });

  /* ---------------- events ---------------- */

  t("debit and credit become out and in", () => {
    assert.strictEqual(store.events.t1.direction, "in");
    assert.strictEqual(store.events.t2.direction, "out");
  });

  t("a transfer with no account on the other side is imported, and the gap is reported", () => {
    assert.ok(store.events.t3, "the transfer should be in the store");
    assert.strictEqual(store.events.t3.classification.category, "Transfer");
    assert.strictEqual(store.events.t3.classification.linkedAccountId, undefined);
    // Reported as what it is: a movement pointing at an account not yet added,
    // which is the missing-object detector's input, not a fault in the data.
    assert.ok(found(report.gaps, "accounts not yet added"));
    const g = report.gaps.find((x) => x.what.includes("not yet added"));
    // External expects no link, so it is not counted: one, not two.
    assert.strictEqual(g.count, 1);
    assert.deepStrictEqual(g.byClassification, [{ classification: "Transfer / Debt Payment", count: 1 }]);
  });

  t("a row pointing at an account the backup does not contain is left out and named", () => {
    assert.strictEqual(store.events.t5, undefined);
    assert.ok(found(report.notImported, "an account the backup does not contain"));
  });

  t("a row whose direction is neither debit nor credit is left out and named", () => {
    assert.strictEqual(store.events.t6, undefined);
    assert.ok(found(report.notImported, "neither debit nor credit"));
  });

  t("the rule that classified a row is kept, and so is the document it came from", () => {
    assert.strictEqual(store.events.t2.ruleId, "rule_1");
    assert.strictEqual(store.events.t2.documentId, "b1");
    assert.strictEqual(store.events.t2.sourceType, "document");
  });

  /* ---------------- readings ---------------- */

  t("balance readings are read under either key the app has used", () => {
    // Some rows carry asOfDate, some date, some both.
    const dates = Q.positionsOf(store, "acc_bank1").map((p) => p.asOf);
    assert.deepStrictEqual(dates, ["2025-12-31", "2026-01-31", "2026-02-28"]);
  });

  t("a reading's state is left absent, because the backup does not say which it was", () => {
    assert.strictEqual(Q.positionsOf(store, "acc_bank1")[0].state, undefined);
  });

  /* ---------------- holdings ---------------- */

  t("a snapshot becomes instruments, holdings and one dated reading each", () => {
    assert.strictEqual(Object.keys(store.instruments).length, 2);
    assert.strictEqual(Object.keys(store.holdings).length, 2);
    const held = Object.values(store.holdings);
    assert.ok(held.some((h) => h.folio === "F-123"), "the folio belongs to the holding");
    const lines = Object.values(store.positions).filter((p) => p.holdingId && p.asOf === "2026-02-28");
    assert.strictEqual(lines.length, 2);
    assert.ok(lines.every((p) => p.state === "printed"));
    assert.deepStrictEqual(lines.map((p) => p.units).sort((a, b) => a - b), [10, 50]);
  });

  t("the snapshot's own total becomes the account's reading, and the two agree", () => {
    const r = R.reconcileHoldings(store, "acc_demat1", "2026-02-28");
    assert.strictEqual(r.ran, true);
    assert.strictEqual(r.ok, true);
    assert.strictEqual(r.printed, 3000);
    assert.strictEqual(r.sum, 3000);
  });

  /* ---------------- the rest ---------------- */

  t("a loan schedule becomes rows, each with its own position-worthy closing balance", () => {
    const rows = Object.values(store.loanScheduleRows);
    assert.strictEqual(rows.length, 2);
    assert.strictEqual(rows[0].instalment, 10000);
    assert.strictEqual(rows[0].status, "due");
    assert.strictEqual(rows[0].documentId, "sch1");
  });

  t("a rule the person typed keeps that provenance under the model's own word", () => {
    assert.strictEqual(store.rules.rule_1.source, "learned");
    assert.strictEqual(store.rules.rule_2.source, "typed"); // the app writes "user"
  });

  t("a policy on an account becomes a policy record", () => {
    const p = Object.values(store.policies)[0];
    assert.strictEqual(p.accountId, "acc_ins1");
    assert.strictEqual(p.number, "POL-0001");
  });

  t("a goal's assigned account becomes an allocation; a lump sum with no account is reported", () => {
    assert.strictEqual(Object.keys(store.allocations).length, 1);
    assert.strictEqual(Object.values(store.allocations)[0].goalId, "goal_2");
    assert.ok(found(report.gaps, "sets aside a lump sum but names no account"));
  });

  t("the goal's own assumed rates are carried across rather than quietly dropped", () => {
    assert.strictEqual(store.goals.goal_1.inflationRate, 10);
    assert.strictEqual(store.goals.goal_1.returnRate, 12);
  });

  t("everything the backup holds is either imported or listed with a reason", () => {
    ["cashBuffer", "budgets", "chatThreads", "knowledgeStore", "cardAnswers", "profile"]
      .forEach((k) => assert.ok(found(report.notImported, k), k + " is not accounted for"));
  });

  /* ---------------- the figures ---------------- */

  t("the imported model reads back the figures the backup states", () => {
    // Bank: a 28 Feb reading of 1800, and March is covered only by its own rows.
    assert.strictEqual(Q.balanceOn(store, "acc_bank1", "2026-02-28").value, 1800);
    // Card: the reading is 24 Feb and coverage ends there, so a later date is
    // answered with that figure, dated, and the uncovered stretch named.
    const card = Q.balanceOn(store, "acc_card1", "2026-03-31");
    assert.strictEqual(card.value, 5000);
    assert.strictEqual(card.asOf, "2026-02-24");
    assert.strictEqual(card.complete, false);
    assert.ok(card.uncovered.length);
    // Net worth on a date every account has a reading for.
    const n = Q.netWorthOn(store, "2026-02-28");
    assert.strictEqual(n.assets, 1800 + 3000);
    assert.strictEqual(n.liabilities, 5000);
    assert.strictEqual(n.value, -200);
  });

  console.log(pass + " passed");
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
