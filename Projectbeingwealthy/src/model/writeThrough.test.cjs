/** Tests for V5.1e (backlog 352; V5_SCOPE.md section 7): a screen's change to a list is
 *  written into the store as the records that changed, and the list comes back as it
 *  was handed over. Run: node src/model/writeThrough.test.cjs
 *  BW_REAL_BACKUP adds a real file (never committed). */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const W = await import("./writeThrough.js");
  const R = await import("./residue.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const sources = [["fixture", fixture]];
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) sources.push(["real backup", JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8"))]);
  else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");

  const open = (payload) => importV1Backup(payload, { residue: true }).store;
  const sameList = (a, b, label) => {
    assert.strictEqual(b.length, a.length, `${label}: ${b.length} records, expected ${a.length}`);
    a.forEach((x, i) => assert.ok(R.deepEqualLoose(x, b[i]), `${label}[${i}] differs\n was ${JSON.stringify(x).slice(0, 300)}\n got ${JSON.stringify(b[i]).slice(0, 300)}`));
  };
  /** Records the model refuses are kept at the end of their list, so the list a screen gets
   *  back is its own list with those moved to the end. */
  const settled = (list, next, store) => { const held = (store.held || {})[list] || []; return [...next.filter((r) => !held.includes(r)), ...held]; };
  const ACC_SIDE = ["institutions", "accounts", "documents", "coverage", "positions", "instruments", "holdings", "policies"];
  /** the store holds what a fresh import of its own lists would hold */
  const consistent = (store, label) => {
    const fresh = importV1Backup({ beingWealthyBackup: true, data: P.projectData(store) }, { residue: true }).store;
    for (const c of [...ACC_SIDE, "events", "rules", "groups", "goals", "allocations", "loanScheduleRows", "loanTerms"]) {
      assert.deepStrictEqual(Object.keys(store[c] || {}), Object.keys(fresh[c] || {}), `${label}: ${c} has different records`);
      for (const k of Object.keys(store[c] || {})) assert.ok(R.deepEqual(store[c][k], fresh[c][k]), `${label}: ${c} ${k} differs from a fresh import of the lists`);
    }
  };
  const same = (objs, label) => objs.forEach(([a, b], i) => assert.strictEqual(a, b, `${label}: record ${i} is not the same object`));

  for (const [name, payload] of sources) {
    const base = () => open(payload);
    const TX = () => P.projectTransactions(base());
    const L = (list, store) => W.PROJECT[list](store);

    await t(`${name}: handing back the same list changes nothing`, () => {
      const s = base(); const l = L("transactions", s);
      assert.strictEqual(W.writeList(s, "transactions", l, l), s);
    });

    await t(`${name}: a copied and changed transaction is the only record written, and the others are the same objects`, () => {
      const s = base(); const l = L("transactions", s);
      const i = Math.floor(l.length / 2);
      const next = l.map((r, j) => (j === i ? { ...r, amount: r.amount + 1, note: "edited", handEdited: true } : r));
      const s2 = W.writeList(s, "transactions", l, next);
      const out = L("transactions", s2);
      sameList(settled("transactions", next, s2), out, "after edit");
      same(out.map((r, j) => [r, j === i ? next[i] : l[j]]), "edit");
      assert.strictEqual(s2.events[l[i].id].amount, l[i].amount + 1);
      assert.strictEqual(s2.events[l[i].id].handEdited, true);
      assert.strictEqual(s2.rules, s.rules, "other collections are untouched");
    });

    await t(`${name}: a new transaction at the front, at the end, and a deletion, all come back in the order handed over`, () => {
      const s = base(); const l = L("transactions", s);
      const acct = l[0].accountId;
      const add = (id) => ({ ...l[0], id, description: "NEW " + id, merchant: "New", amount: 5 });
      let cur = [add("n1"), ...l];
      let s2 = W.writeList(s, "transactions", l, cur);
      sameList(settled("transactions", cur, s2), L("transactions", s2), "front");
      const prev = L("transactions", s2);
      cur = [...prev, add("n2")];
      s2 = W.writeList(s2, "transactions", prev, cur);
      sameList(settled("transactions", cur, s2), L("transactions", s2), "end");
      const p3 = L("transactions", s2);
      cur = p3.filter((r) => r.id !== l[1].id && r.id !== "n1");
      s2 = W.writeList(s2, "transactions", p3, cur);
      sameList(settled("transactions", cur, s2), L("transactions", s2), "delete");
      assert.ok(!(l[1].id in s2.events));
      assert.strictEqual(acct, l[0].accountId);
    });

    await t(`${name}: reversing and sorting a list is kept`, () => {
      const s = base(); const l = L("transactions", s);
      const rev = [...l].reverse();
      const s2 = W.writeList(s, "transactions", l, rev);
      sameList(settled("transactions", rev, s2), L("transactions", s2), "reversed");
    });

    await t(`${name}: a bulk change of 200 rows is written in one go`, () => {
      const s = base(); const l = L("transactions", s);
      const n = Math.min(200, l.length);
      const next = l.map((r, j) => (j < n ? { ...r, amount: r.amount + 1 } : r));
      const s2 = W.writeList(s, "transactions", l, next);
      sameList(settled("transactions", next, s2), L("transactions", s2), "bulk");
    });

    await t(`${name}: a row the model refuses is kept whole and comes out of the list; fixing it brings it in`, () => {
      const s = base(); const l = L("transactions", s);
      const bad = { ...l[0], id: "bad1", direction: "sideways" };
      const s2 = W.writeList(s, "transactions", l, [...l, bad]);
      const out = L("transactions", s2);
      assert.strictEqual(out[out.length - 1], bad);
      assert.ok(!("bad1" in s2.events));
      const l2 = L("transactions", s2);
      const fixed = { ...bad, direction: "debit" };
      const s3 = W.writeList(s2, "transactions", l2, l2.map((r) => (r === bad ? fixed : r)));
      assert.ok("bad1" in s3.events);
      assert.ok(!((s3.held || {}).transactions || []).includes(bad));
      sameList(L("transactions", s3).filter((r) => r.id === "bad1"), [fixed], "fixed");
      const s4 = W.writeList(s3, "transactions", L("transactions", s3), L("transactions", s3).filter((r) => r.id !== "bad1"));
      assert.ok(!("bad1" in s4.events));
    });

    await t(`${name}: rules and groups are written the same way`, () => {
      const s = base();
      for (const [list, kind] of [["rules", "pattern"], ["merchantAliases", "canonical"]]) {
        const l = L(list, s);
        if (!l.length) continue;
        const next = [{ ...l[0], [kind]: l[0][kind] + " x" }, ...l.slice(1, -1)];
        const s2 = W.writeList(s, list, l, next);
        sameList(settled(list, next, s2), L(list, s2), list);
      }
    });

    await t(`${name}: a goal, its allocations, and removing it`, () => {
      const s = base(); const l = L("goals", s);
      const accountId = Object.keys(s.accounts)[0];
      const g = { id: "gnew", name: "New goal", type: "Short-term", yearsToGoal: 3, costToday: 1000, createdAt: 1788179262602, assignedInstrumentKeys: [accountId] };
      const s2 = W.writeList(s, "goals", l, [...l, g]);
      sameList(settled("goals", [...l, g], s2), L("goals", s2), "added goal");
      assert.ok(Object.values(s2.allocations).some((a) => a.goalId === "gnew"));
      const l2 = L("goals", s2);
      const s3 = W.writeList(s2, "goals", l2, l2.filter((x) => x.id !== "gnew"));
      assert.ok(!Object.values(s3.allocations).some((a) => a.goalId === "gnew"));
      sameList(settled("goals", l, s3), L("goals", s3), "removed goal");
      const edited = l2.map((x) => (x.id === "gnew" ? { ...x, assignedInstrumentKeys: [] } : x));
      const s4 = W.writeList(s2, "goals", l2, edited);
      assert.ok(!Object.values(s4.allocations).some((a) => a.goalId === "gnew"), "clearing the keys clears the allocations");
    });

    await t(`${name}: accounts: rename, add, add a reading and an upload, delete; the store matches a fresh import of the lists`, () => {
      const s = base(); const l = L("accounts", s);
      const renamed = l.map((a, i) => (i === 0 ? { ...a, nickname: a.nickname + " (renamed)" } : a));
      let s2 = W.writeAccountSide(s, "accounts", renamed);
      sameList(settled("accounts", renamed, s2), L("accounts", s2), "rename");
      consistent(s2, "after rename");
      const added = { id: "acc_new", institution: "New Bank", nickname: "New", type: "bank", uploadHistory: [{ batchId: "bnew", importedAt: 1788179262602, periodStart: "2026-01-01", periodEnd: "2026-01-31", transactionCount: 0 }], balanceHistory: [{ date: "2026-01-31", balance: 50, importBatchId: "bnew" }], lastKnownBalance: 50 };
      const l2 = L("accounts", s2);
      s2 = W.writeAccountSide(s2, "accounts", [...l2, added]);
      sameList(settled("accounts", [...l2, added], s2), L("accounts", s2), "add");
      consistent(s2, "after add");
      const l3 = L("accounts", s2);
      const withReading = l3.map((a) => (a.id === "acc_new" ? { ...a, balanceHistory: [...a.balanceHistory, { date: "2026-02-28", balance: 70, importBatchId: "bnew" }], uploadHistory: [...a.uploadHistory, { batchId: "bnew2", importedAt: 1788179262999, periodStart: "2026-02-01", periodEnd: "2026-02-28", transactionCount: 2 }] } : a));
      s2 = W.writeAccountSide(s2, "accounts", withReading);
      sameList(settled("accounts", withReading, s2), L("accounts", s2), "reading");
      consistent(s2, "after reading");
      const l4 = L("accounts", s2);
      s2 = W.writeAccountSide(s2, "accounts", l4.filter((a) => a.id !== "acc_new"));
      sameList(settled("accounts", l4.filter((a) => a.id !== "acc_new"), s2), L("accounts", s2), "delete");
      consistent(s2, "after delete");
    });

    await t(`${name}: a change to one account leaves the other lists' records as the same objects`, () => {
      const s = base(); const before = L("transactions", s);
      const l = L("accounts", s);
      const s2 = W.writeAccountSide(s, "accounts", l.map((a, i) => (i === 0 ? { ...a, nickname: "x" } : a)));
      same(L("transactions", s2).map((r, i) => [r, before[i]]), "transactions");
      assert.strictEqual(s2.events, s.events);
    });

    await t(`${name}: holding snapshots: remove one, put it back`, () => {
      const s = base(); const l = L("holdingSnapshots", s);
      if (!l.length) return;
      const s2 = W.writeAccountSide(s, "holdingSnapshots", l.slice(1));
      sameList(settled("holdingSnapshots", l.slice(1), s2), L("holdingSnapshots", s2), "removed");
      consistent(s2, "snapshots removed");
      const s3 = W.writeAccountSide(s2, "holdingSnapshots", [...L("holdingSnapshots", s2), l[0]]);
      sameList(settled("holdingSnapshots", [...l.slice(1), l[0]], s3), L("holdingSnapshots", s3), "put back");
    });

    await t(`${name}: a transaction waiting for an account is let in when the account arrives`, () => {
      const s = base(); const l = L("transactions", s);
      const orphan = { ...l[0], id: "orph", accountId: "acc_late" };
      let s2 = W.writeList(s, "transactions", l, [...l, orphan]);
      assert.ok(!("orph" in s2.events));
      const acc = L("accounts", s2);
      s2 = W.writeAccountSide(s2, "accounts", [...acc, { id: "acc_late", institution: "Late", nickname: "Late", type: "bank" }]);
      assert.ok("orph" in s2.events, "now an event");
      assert.ok(!(((s2.held || {}).transactions) || []).length || !s2.held.transactions.some((r) => r.id === "orph"));
      assert.strictEqual(L("transactions", s2).filter((r) => r.id === "orph").length, 1, "once, not twice");
    });
  }

  await t("loan schedules and settings are kept in app, and handing back the same one changes nothing", () => {
    const s = open(fixture);
    const sch = [{ id: "d1", accountId: Object.keys(s.accounts)[0], batchId: "bd", periods: [{ dueDate: "2026-02-01", emi: 10, principal: 6, interest: 4, openingBalance: 100, closingBalance: 94 }] }];
    const s2 = W.writeDebtSchedules(s, sch);
    assert.strictEqual(s2.app.debtSchedules, sch);
    assert.strictEqual(Object.keys(s2.loanScheduleRows).length, 1);
    assert.strictEqual(W.writeDebtSchedules(s2, sch), s2);
    assert.strictEqual(W.writeApp(s2, "cashBuffer", 5).app.cashBuffer, 5);
    const s3 = W.writeApp(s2, "cashBuffer", 5);
    assert.strictEqual(W.writeApp(s3, "cashBuffer", 5), s3);
    assert.strictEqual(W.writeDebtSchedules(s3, []).app.debtSchedules.length, 0);
    assert.strictEqual(Object.keys(W.writeDebtSchedules(s3, []).loanScheduleRows).length, 0);
  });

  await t("a long run of mixed edits keeps the lists exactly as the screens handed them over", () => {
    let seed = 12345; const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
    let s = open(fixture);
    for (let step = 0; step < 60; step++) {
      const which = ["transactions", "rules", "merchantAliases", "goals"][rnd(4)];
      const l = W.PROJECT[which](s);
      let next;
      const op = rnd(5);
      if (op === 0 && l.length) next = l.map((r, i) => (i === rnd(l.length) ? { ...r, note: "n" + step } : r));
      else if (op === 1 && l.length) next = l.filter((_, i) => i !== rnd(l.length));
      else if (op === 2 && l.length) next = [{ ...l[rnd(l.length)], id: "gen" + step }, ...l];
      else if (op === 3) next = [...l].reverse();
      else next = l;
      s = W.writeList(s, which, l, next);
      sameList(settled(which, next, s), W.PROJECT[which](s), `step ${step} ${which}`);
    }
    consistent(s, "after the run");
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
