/** Tests for V5.2.1 (backlog 352; V5_SCOPE.md section 8): one statement is checked whole and
 *  written in one step. Run: node src/model/importStatement.test.cjs
 *  BW_REAL_BACKUP adds a real file (never committed). */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const R = await import("./residue.js");
  const S = await import("./importStatement.js");
  const Sel = await import("./selectors.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const sources = [["fixture", fixture]];
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) sources.push(["real backup", JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8"))]);
  else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");
  const open = (payload) => importV1Backup(payload, { residue: true }).store;

  /** The account update exactly as the app wrote it before V5.2 (App.jsx, 0.9.14.0), kept here as the reference. */
  function referenceAccountUpdate(a, { batchId, importedAt, periodStart, periodEnd, imported, closingBalanceOverride, openingBalanceOverride, extractedPeriodStart, extractedPeriodEnd, statementDate, parsedBalances }) {
    const hasClosing = typeof closingBalanceOverride === "number" && !Number.isNaN(closingBalanceOverride);
    const hasOpening = typeof openingBalanceOverride === "number" && !Number.isNaN(openingBalanceOverride);
    const dayBeforeEarliest = (() => { const d = new Date(periodStart); d.setDate(d.getDate() - 1); return d.toISOString().slice(0, 10); })();
    let balanceHistory = (a.balanceHistory || []).map((h) => (h.asOfDate ? h : { ...h, asOfDate: h.date }));
    if (hasOpening) { balanceHistory = balanceHistory.filter((h) => h.asOfDate !== dayBeforeEarliest); balanceHistory.push({ asOfDate: dayBeforeEarliest, balance: openingBalanceOverride, importBatchId: batchId }); }
    if (hasClosing) { balanceHistory = balanceHistory.filter((h) => h.asOfDate !== periodEnd); balanceHistory.push({ asOfDate: periodEnd, balance: closingBalanceOverride, importBatchId: batchId }); }
    balanceHistory.sort((x, y) => x.asOfDate.localeCompare(y.asOfDate));
    const uploadHistory = [...(a.uploadHistory || []), {
      batchId, importedAt, periodStart, periodEnd, transactionCount: imported.length, extractedPeriodStart, extractedPeriodEnd, statementDate,
      parsedOpeningBalance: parsedBalances?.opening ?? null, parsedClosingBalance: parsedBalances?.closing ?? null, parsedOpeningTrusted: hasOpening, parsedClosingTrusted: hasClosing,
    }];
    return { ...a, lastKnownBalance: hasClosing ? closingBalanceOverride : a.lastKnownBalance, balanceHistory, uploadHistory };
  }

  const rowsFor = (accountId, batchId, specs) => specs.map(([id, date, description, amount, direction, extra]) => ({
    id, accountId, importBatchId: batchId, date, description, merchant: description, amount, direction,
    category: "Expense", subCategory: "Food", purpose: "Personal", ...(extra || {}),
  }));
  const asInput = (account, rows, o) => ({
    account, rows,
    statement: {
      batchId: o.batchId, importedAt: o.importedAt || 1790000000000, fileName: o.fileName,
      periodStart: o.periodStart, periodEnd: o.periodEnd, transactionCount: rows.length,
      extractedPeriodStart: o.extractedPeriodStart ?? null, extractedPeriodEnd: o.extractedPeriodEnd ?? null, statementDate: o.statementDate ?? null,
      parsedBalances: o.parsedBalances || { opening: null, closing: null },
      opening: o.opening, closing: o.closing, openingState: o.openingState, closingState: o.closingState,
      identifiers: o.identifiers,
    },
    learned: o.learned,
  });
  const stripState = (acc) => ({ ...acc, balanceHistory: (acc.balanceHistory || []).map(({ state, ...r }) => r), uploadHistory: (acc.uploadHistory || []).map(({ fileName, ...r }) => r) });

  for (const [name, payload] of sources) {
    const base = () => open(payload);
    const bankOf = (st) => P.projectAccounts(st).find((a) => a.type === "bank" && (a.uploadHistory || []).length) || P.projectAccounts(st).find((a) => a.type === "bank");
    const lastEnd = (a) => (a.uploadHistory || []).reduce((m, u) => (u.periodEnd && u.periodEnd > m ? u.periodEnd : m), "2000-01-01");
    const after = (d, n) => new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) + n * 86400000).toISOString().slice(0, 10);

    await t(`${name}: a statement into an existing account gives the account the old code gave it, and the new rows`, () => {
      const st = base(); const acc = bankOf(st);
      const from = after(lastEnd(acc), 1), to = after(lastEnd(acc), 20);
      const rows = rowsFor(acc.id, "bn1", [["n1", after(from, 2), "Swiggy", 250, "debit"], ["n2", after(from, 4), "Salary", 900, "credit", { category: "Income", subCategory: "Salary" }]]);
      const opt = { batchId: "bn1", periodStart: after(from, 2), periodEnd: after(from, 4), extractedPeriodStart: from, extractedPeriodEnd: to, statementDate: to, parsedBalances: { opening: 100, closing: 750 }, opening: 100, closing: 750 };
      const r = S.importStatement(st, asInput({ id: acc.id, institution: acc.institution, nickname: acc.nickname, type: acc.type }, rows, opt));
      assert.deepStrictEqual(r.problems, undefined);
      assert.strictEqual(r.ok, true); assert.strictEqual(r.count, 2);
      const want = referenceAccountUpdate(acc, { batchId: "bn1", importedAt: 1790000000000, periodStart: opt.periodStart, periodEnd: opt.periodEnd, imported: rows, closingBalanceOverride: 750, openingBalanceOverride: 100, extractedPeriodStart: from, extractedPeriodEnd: to, statementDate: to, parsedBalances: { opening: 100, closing: 750 } });
      const got = P.projectAccounts(r.store).find((a) => a.id === acc.id);
      assert.ok(R.deepEqualLoose(stripState(got), want), `account differs\n want ${JSON.stringify(want).slice(0, 500)}\n got  ${JSON.stringify(got).slice(0, 500)}`);
      const tx = P.projectTransactions(r.store);
      // a record the model refused earlier is kept at the very end of the list, so the new rows are found by id
      assert.deepStrictEqual(["n1", "n2"].map((id) => tx.find((x) => x.id === id)).map((x) => [x.id, x.amount, x.direction, x.importBatchId]), [["n1", 250, "debit", "bn1"], ["n2", 900, "credit", "bn1"]]);
      assert.strictEqual(tx.length, P.projectTransactions(st).length + 2);
    });

    await t(`${name}: everything the statement made is in the store as model records: document, coverage by the span rule, events, balance readings`, () => {
      const st = base(); const acc = bankOf(st);
      const from = after(lastEnd(acc), 1), to = after(lastEnd(acc), 20);
      const rows = rowsFor(acc.id, "bn2", [["m1", after(from, 3), "Zomato", 300, "debit"]]);
      const r = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, rows, { batchId: "bn2", fileName: "march.pdf", periodStart: after(from, 3), periodEnd: after(from, 3), extractedPeriodStart: from, extractedPeriodEnd: to, opening: 50, closing: 350, openingState: "printed", closingState: "derived" }));
      assert.strictEqual(r.ok, true);
      const doc = r.store.documents.bn2;
      assert.ok(doc && doc.accountId === acc.id && doc.fileName === "march.pdf" && doc.importedAtMs === 1790000000000, JSON.stringify(doc));
      const cov = Object.values(r.store.coverage).find((c) => c.documentId === "bn2");
      assert.ok(cov && cov.claimedFrom === from && cov.claimedTo === to && cov.spanSource === "claimed" && cov.transactionCount === 1, JSON.stringify(cov));
      assert.strictEqual(r.store.events.m1.documentId, "bn2");
      const pos = Object.values(r.store.positions).filter((p) => p.documentId === "bn2");
      assert.deepStrictEqual(pos.map((p) => [p.asOf, p.value, p.state]).sort(), [[after(after(from, 3), -1), 50, "printed"], [after(from, 3), 350, "derived"]].sort());
      assert.strictEqual(Sel.balanceOn(r.store, acc.id, after(from, 3)).value, 350);
    });

    await t(`${name}: when the statement prints no period, the span comes from its date, then from the rows, and the model says which`, () => {
      const st = base(); const acc = bankOf(st);
      const d0 = after(lastEnd(acc), 1);
      const a = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, rowsFor(acc.id, "sd1", [["s1", after(d0, 5), "X", 10, "debit"]]), { batchId: "sd1", periodStart: after(d0, 5), periodEnd: after(d0, 5), statementDate: after(d0, 27) }));
      assert.strictEqual(a.ok, true);
      const cov = Object.values(a.store.coverage).find((c) => c.documentId === "sd1");
      assert.strictEqual(cov.spanSource, "statementDate");
      assert.strictEqual(cov.claimedTo, after(d0, 27));
      const b = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, rowsFor(acc.id, "sd2", [["s2", after(d0, 5), "Y", 10, "debit"]]), { batchId: "sd2", periodStart: after(d0, 5), periodEnd: after(d0, 9) }));
      assert.strictEqual(Object.values(b.store.coverage).find((c) => c.documentId === "sd2").spanSource, "inferredFromRows");
    });

    await t(`${name}: a statement for a new account creates the account, and its figures come back through the projection`, () => {
      const st = base();
      const rows = rowsFor("acc_new", "nb1", [["z1", "2026-11-03", "Shop", 40, "debit"]]);
      const r = S.importStatement(st, asInput({ id: "acc_new", institution: "Brand New Bank", nickname: "Brand New Bank", type: "bank" }, rows, { batchId: "nb1", periodStart: "2026-11-03", periodEnd: "2026-11-03", opening: 100, closing: 60 }));
      assert.strictEqual(r.ok, true, JSON.stringify(r.problems));
      const a = P.projectAccounts(r.store).find((x) => x.id === "acc_new");
      assert.ok(a && a.institution === "Brand New Bank" && a.lastKnownBalance === 60 && a.uploadHistory.length === 1 && a.balanceHistory.length === 2, JSON.stringify(a));
      assert.strictEqual(P.projectAccounts(r.store).length, P.projectAccounts(st).length + 1);
    });

    await t(`${name}: a statement the model refuses in any part leaves the store exactly as it was, and says why`, () => {
      const st = base(); const acc = bankOf(st);
      const from = after(lastEnd(acc), 1);
      const bad = [
        rowsFor(acc.id, "bx", [["b1", after(from, 1), "Fine", 10, "debit"]])[0],
        { ...rowsFor(acc.id, "bx", [["b2", after(from, 2), "Odd", 10, "debit"]])[0], category: "Income", subCategory: "External" },
      ];
      const r = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, bad, { batchId: "bx", periodStart: after(from, 1), periodEnd: after(from, 2), opening: 1, closing: 2 }));
      assert.strictEqual(r.ok, false);
      assert.strictEqual(r.store, st, "the very same store comes back");
      assert.ok(r.problems.length >= 1 && r.problems.some((p) => /b2/.test(p)), JSON.stringify(r.problems));
      assert.ok(!("b1" in st.events) && !("bx" in st.documents));
    });

    await t(`${name}: bad input is refused before anything is read: no rows, a repeated id, another account's row, a row from another batch`, () => {
      const st = base(); const acc = bankOf(st); const from = after(lastEnd(acc), 1);
      const ok = rowsFor(acc.id, "bi", [["i1", from, "A", 5, "debit"]]);
      const o = { batchId: "bi", periodStart: from, periodEnd: from };
      const a = { id: acc.id, type: acc.type };
      assert.strictEqual(S.importStatement(st, asInput(a, [], o)).ok, false);
      assert.strictEqual(S.importStatement(st, asInput(a, [...ok, ...ok], o)).ok, false);
      assert.strictEqual(S.importStatement(st, asInput(a, rowsFor("elsewhere", "bi", [["i2", from, "A", 5, "debit"]]), o)).ok, false);
      assert.strictEqual(S.importStatement(st, asInput(a, rowsFor(acc.id, "other", [["i3", from, "A", 5, "debit"]]), o)).ok, false);
      const used = Object.keys(st.events)[0];
      assert.strictEqual(S.importStatement(st, asInput(a, rowsFor(acc.id, "bi", [[used, from, "A", 5, "debit"]]), o)).ok, false);
      assert.strictEqual(S.importStatement(st, null).ok, false);
    });

    await t(`${name}: the groups and rules the labeller learned are written in the same step, and are refused with it`, () => {
      const st = base(); const acc = bankOf(st); const from = after(lastEnd(acc), 1);
      const learned = [
        { list: "merchantAliases", update: (prev) => [...prev, { id: "g_new", canonical: "Swiggy", variants: ["SWIGGY", "SWIGGY ORDER"], type: "merchant" }] },
        { list: "rules", update: (prev) => [...prev, { id: "r_new", pattern: "swiggy", category: "Expense", subCategory: "Food", source: "learned", priority: 1 }] },
      ];
      const o = { batchId: "bl", periodStart: from, periodEnd: from, learned };
      const good = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, rowsFor(acc.id, "bl", [["l1", from, "Swiggy", 5, "debit"]]), o));
      assert.strictEqual(good.ok, true, JSON.stringify(good.problems));
      assert.ok(P.projectGroups(good.store).some((g) => g.id === "g_new") && P.projectRules(good.store).some((x) => x.id === "r_new"));
      const bad = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, [{ ...rowsFor(acc.id, "bl", [["l2", from, "Swiggy", 5, "debit"]])[0], direction: "sideways" }], o));
      assert.strictEqual(bad.ok, false);
      assert.ok(!P.projectGroups(bad.store).some((g) => g.id === "g_new"), "a refused statement leaves no learned group behind");
    });

    await t(`${name}: what was already there is untouched: the same objects, in the same order`, () => {
      const st = base(); const acc = bankOf(st); const from = after(lastEnd(acc), 1);
      const before = P.projectTransactions(st);
      const r = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, rowsFor(acc.id, "bu", [["u1", from, "A", 5, "debit"]]), { batchId: "bu", periodStart: from, periodEnd: from }));
      const now = P.projectTransactions(r.store);
      // records the model refused are kept at the end of the list, behind the new row, so they are checked as a set
      const held = (st.held || {}).transactions || [];
      before.filter((x) => !held.includes(x)).forEach((x, i) => assert.strictEqual(now[i], x, `transaction ${i} is not the same object`));
      held.forEach((x) => assert.ok(now.includes(x), "a record the model refused is still listed, as the same object"));
      assert.strictEqual(r.store.rules, st.rules); assert.strictEqual(r.store.goals, st.goals);
    });

    await t(`${name}: the same store comes out as importing every list again from scratch`, () => {
      const st = base(); const acc = bankOf(st); const from = after(lastEnd(acc), 1);
      const r = S.importStatement(st, asInput({ id: acc.id, type: acc.type }, rowsFor(acc.id, "bf", [["f1", from, "A", 5, "debit"]]), { batchId: "bf", fileName: "f.pdf", periodStart: from, periodEnd: from, extractedPeriodStart: from, extractedPeriodEnd: after(from, 9), opening: 10, closing: 5, openingState: "derived", closingState: "printed" }));
      const fresh = importV1Backup({ beingWealthyBackup: true, data: P.projectData(r.store) }, { residue: true }).store;
      for (const c of ["accounts", "documents", "coverage", "positions", "events", "institutions"]) {
        assert.deepStrictEqual(Object.keys(r.store[c]).sort(), Object.keys(fresh[c]).sort(), `${c} has different records`);
        for (const k of Object.keys(fresh[c])) assert.ok(R.deepEqual(r.store[c][k], fresh[c][k]), `${c} ${k} differs from a fresh import of the lists`);
      }
    });
  }

  await t("the number a statement printed is kept on the account when it has none of that kind, and never replaces one it has", () => {
    const st = open(fixture);
    const rows = rowsFor("acc_idn", "id1", [["d1", "2026-12-03", "Shop", 40, "debit"]]);
    const o = { batchId: "id1", periodStart: "2026-12-03", periodEnd: "2026-12-03", opening: 100, closing: 60, identifiers: { accountNumber: "XXXX 4321" } };
    const first = S.importStatement(st, asInput({ id: "acc_idn", institution: "Num Bank", nickname: "Num Bank", type: "bank" }, rows, o));
    assert.strictEqual(first.ok, true, JSON.stringify(first.problems));
    assert.deepStrictEqual(P.projectAccounts(first.store).find((a) => a.id === "acc_idn").identifiers, { accountNumber: "XXXX 4321" });
    assert.deepStrictEqual(first.store.accounts.acc_idn.identifiers, { accountNumber: "XXXX 4321" }, "it is on the model's account, not only in the old shape");
    // a second statement printing a different number does not replace it; a kind it lacks is added
    const rows2 = rowsFor("acc_idn", "id2", [["d2", "2026-12-20", "Shop", 5, "debit"]]);
    const second = S.importStatement(first.store, asInput({ id: "acc_idn", type: "bank" }, rows2, { batchId: "id2", periodStart: "2026-12-20", periodEnd: "2026-12-20", identifiers: { accountNumber: "XXXX 9999", ifsc: "HDFC0001234" } }));
    assert.strictEqual(second.ok, true, JSON.stringify(second.problems));
    assert.deepStrictEqual(second.store.accounts.acc_idn.identifiers, { accountNumber: "XXXX 4321", ifsc: "HDFC0001234" });
    // no number on the statement: nothing is added, and an account with none shows none
    const third = S.importStatement(st, asInput({ id: "acc_idn2", institution: "Plain", nickname: "Plain", type: "bank" }, rowsFor("acc_idn2", "id3", [["d3", "2026-12-03", "S", 1, "debit"]]), { batchId: "id3", periodStart: "2026-12-03", periodEnd: "2026-12-03" }));
    assert.ok(!("identifiers" in P.projectAccounts(third.store).find((a) => a.id === "acc_idn2")));
    assert.strictEqual(third.store.accounts.acc_idn2.identifiers, undefined);
    // and the store equals a fresh import of its own lists
    const fresh = importV1Backup({ beingWealthyBackup: true, data: P.projectData(second.store) }, { residue: true }).store;
    assert.ok(R.deepEqual(second.store.accounts.acc_idn, fresh.accounts.acc_idn));
  });

  await t("the account update is today's code: a second reading on the same day replaces the first, and an untrusted figure is only recorded", () => {
    const a = { id: "a", institution: "B", nickname: "B", type: "bank", lastKnownBalance: 5, balanceHistory: [{ asOfDate: "2026-02-01", balance: 1, importBatchId: "old" }], uploadHistory: [] };
    const imp = { batchId: "n", importedAt: 1, periodStart: "2026-02-02", periodEnd: "2026-02-28", transactionCount: 3, parsedBalances: { opening: 9, closing: 8 }, opening: 7, closing: undefined };
    const out = S.accountAfterImport(a, imp);
    const want = referenceAccountUpdate(a, { batchId: "n", importedAt: 1, periodStart: "2026-02-02", periodEnd: "2026-02-28", imported: [1, 2, 3], closingBalanceOverride: undefined, openingBalanceOverride: 7, extractedPeriodStart: null, extractedPeriodEnd: null, statementDate: null, parsedBalances: { opening: 9, closing: 8 } });
    assert.deepStrictEqual(out, want);
    assert.strictEqual(out.lastKnownBalance, 5, "no trusted closing: the last known balance is kept");
    assert.deepStrictEqual(out.balanceHistory.map((h) => h.asOfDate), ["2026-02-01"], "the opening sits on the day before 2 Feb, which already had a reading from the earlier import, so it replaces it");
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
