/** Tests for V5.4 (backlog 352; V5_SCOPE.md V5.4): a holdings snapshot is checked whole and
 *  written in one step, and the seventh identity is checked at import.
 *  Run: node src/model/importHoldings.test.cjs
 *  BW_REAL_BACKUP adds a real file (never committed). */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const H = await import("./importHoldings.js");
  const W = await import("./writeThrough.js");
  const R = await import("./reconcile.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const sources = [["fixture", fixture]];
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) sources.push(["real backup", JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8"))]);
  else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const open = (payload) => importV1Backup(payload, { residue: true }).store;
  const byId = (list) => Object.fromEntries(list.map((r) => [r.id, r]));

  /** A payload with every holdings snapshot, and its upload entry on the account, taken out. */
  function without(payload) {
    const p = clone(payload); const d = p.data || p;
    const snaps = d.holdingSnapshots || [];
    d.holdingSnapshots = [];
    const ids = new Set(snaps.map((s) => s.id));
    for (const a of d.accounts || []) a.uploadHistory = (a.uploadHistory || []).filter((u) => !(u.snapshotId && ids.has(u.snapshotId)));
    return { payload: p, snaps };
  }

  /** What the app did before V5.4 (App.jsx commitImport, 0.9.18.1): the account if new, the snapshot, then the upload entry. */
  function referenceOldPath(store, account, snapshot, identifiers) {
    let s = store;
    const accts = P.projectAccounts(s);
    if (!accts.some((a) => a.id === account.id)) s = W.writeAccountSide(s, "accounts", [...accts, { id: account.id, institution: account.institution, nickname: account.nickname, type: account.type, uploadHistory: [] }]);
    s = W.writeAccountSide(s, "holdingSnapshots", [...P.projectSnapshots(s), snapshot]);
    const next = P.projectAccounts(s).map((a) => {
      if (a.id !== account.id) return a;
      let ids = a.identifiers;
      for (const [k, v] of Object.entries(identifiers || {})) if (v && !(ids && ids[k])) ids = { ...ids, [k]: v };
      return { ...a, ...(ids ? { identifiers: ids } : {}), uploadHistory: [...(a.uploadHistory || []), { batchId: snapshot.batchId, snapshotId: snapshot.id, asOfDate: snapshot.asOfDate, importedAt: snapshot.importedAt, holdingCount: snapshot.holdings.length }] };
    });
    return W.writeAccountSide(s, "accounts", next);
  }

  for (const [label, payload] of sources) {
    const { payload: stripped, snaps } = without(payload);
    const d = stripped.data || stripped;
    const acctOf = (id) => (d.accounts || []).find((a) => a.id === id);

    await t(`${label}: every snapshot, imported one at a time, gives back the snapshots and accounts it was read from`, () => {
      let s = open(stripped);
      for (const snap of snaps) {
        const a = acctOf(snap.accountId);
        const r = H.importHoldings(s, { account: { id: a.id, institution: a.institution, nickname: a.nickname, type: a.type }, snapshot: clone(snap) });
        assert.ok(r.ok, JSON.stringify(r.problems));
        assert.strictEqual(r.count, snap.holdings.length);
        s = r.store;
      }
      const got = byId(P.projectSnapshots(s));
      for (const snap of snaps) assert.deepStrictEqual(got[snap.id], snap, `snapshot ${snap.id}`);
      assert.strictEqual(Object.keys(got).length, snaps.length);
      // The app writes the snapshot's own import time on its upload entry; a hand-made fixture may differ, so the reference is put that way.
      const stamp = Object.fromEntries(snaps.map((x) => [x.id, x.importedAt]));
      const origAccounts = byId(P.projectAccounts(open(payload)).map((a) => ({ ...a, uploadHistory: (a.uploadHistory || []).map((u) => (u.snapshotId && stamp[u.snapshotId] !== undefined ? { ...u, importedAt: stamp[u.snapshotId] } : u)) })));
      const nowAccounts = byId(P.projectAccounts(s));
      for (const id of Object.keys(origAccounts)) assert.deepStrictEqual(nowAccounts[id], origAccounts[id], `account ${id}`);
    });

    await t(`${label}: the new path leaves the same lists as the old path (account, snapshot, upload entry)`, () => {
      let sNew = open(stripped), sOld = open(stripped);
      for (const snap of snaps) {
        const a = acctOf(snap.accountId);
        const acc = { id: a.id, institution: a.institution, nickname: a.nickname, type: a.type };
        const ids = { dpId: "12345678", clientId: "87654321" };
        const r = H.importHoldings(sNew, { account: acc, snapshot: clone(snap), identifiers: ids });
        assert.ok(r.ok, JSON.stringify(r.problems));
        sNew = r.store;
        sOld = referenceOldPath(sOld, acc, clone(snap), ids);
      }
      assert.deepStrictEqual(P.projectSnapshots(sNew), P.projectSnapshots(sOld));
      assert.deepStrictEqual(P.projectAccounts(sNew), P.projectAccounts(sOld));
      for (const c of ["documents", "positions", "instruments", "holdings", "coverage", "accounts"]) assert.deepStrictEqual(sNew[c], sOld[c], c);
    });

    await t(`${label}: the seventh identity passes on every snapshot after import`, () => {
      let s = open(stripped);
      for (const snap of snaps) {
        const a = acctOf(snap.accountId);
        const r = H.importHoldings(s, { account: { id: a.id, institution: a.institution, nickname: a.nickname, type: a.type }, snapshot: clone(snap) });
        assert.ok(r.ok && r.identity.ran && r.identity.ok, `${snap.id}: ${JSON.stringify(r.identity || r.problems)}`);
        s = r.store;
        const again = R.reconcileHoldings(s, snap.accountId, snap.asOfDate.slice(0, 10));
        assert.ok(again.ran && again.ok, `${snap.id} on the store`);
      }
    });
  }

  // ---- behaviour on the masked fixture ----
  const base = () => open(clone(without(fixture).payload));
  const demat = fixture.data.accounts.find((a) => a.id === "acc_demat1");
  const acc = { id: demat.id, institution: demat.institution, nickname: demat.nickname, type: demat.type };
  const snapOf = (over = {}) => ({ ...clone(fixture.data.holdingSnapshots[0]), id: "snap_new", batchId: "b_new", asOfDate: "2026-03-31", importedAt: 5, ...over });
  const holdings = (n) => Array.from({ length: n }, (_, i) => ({ instrumentKey: `name:x${i}`, isin: "", name: `Fund ${i}`, folioNumber: `F${i}`, amc: "AMC", units: 1, avgCost: 10, currentPrice: 10, investedValue: 10, currentValue: 100 + i, status: "Active" }));

  await t("a new account is made in the same step as its snapshot and upload entry", () => {
    const s0 = base();
    const r = H.importHoldings(s0, { account: { id: "acc_new", institution: "New Broker", nickname: "New Broker", type: "demat" }, snapshot: snapOf({ accountId: "acc_new", holdings: holdings(2), totalCurrentValue: 201, totalInvestedValue: 20 }) });
    assert.ok(r.ok, JSON.stringify(r.problems));
    const a = P.projectAccounts(r.store).find((x) => x.id === "acc_new");
    assert.ok(a && a.type === "demat" && a.uploadHistory.length === 1 && a.uploadHistory[0].snapshotId === "snap_new" && a.uploadHistory[0].holdingCount === 2);
    assert.strictEqual(P.projectSnapshots(r.store).filter((x) => x.accountId === "acc_new").length, 1);
    assert.strictEqual(P.projectAccounts(s0).some((x) => x.id === "acc_new"), false, "the store given is not changed");
  });

  await t("numbers the statement printed fill only where the account holds none of that kind", () => {
    const s0 = open(clone(without({ ...fixture, data: { ...fixture.data, accounts: fixture.data.accounts.map((a) => (a.id === "acc_demat1" ? { ...a, identifiers: { dpId: "OLD-DP" } } : a)) } }).payload));
    const r = H.importHoldings(s0, { account: acc, snapshot: snapOf({ holdings: holdings(2), totalCurrentValue: 201, totalInvestedValue: 20 }), identifiers: { dpId: "NEW-DP", clientId: "C-1" } });
    assert.ok(r.ok, JSON.stringify(r.problems));
    const a = P.projectAccounts(r.store).find((x) => x.id === "acc_demat1");
    assert.strictEqual(a.identifiers.dpId, "OLD-DP");
    assert.strictEqual(a.identifiers.clientId, "C-1");
  });

  const refused = async (name, input, expect) => t(`refused, store untouched: ${name}`, () => {
    const s0 = base();
    const r = H.importHoldings(s0, input(s0));
    assert.strictEqual(r.ok, false);
    assert.strictEqual(r.store, s0, "the very same store comes back");
    assert.ok(r.problems.some((p) => p.includes(expect)), JSON.stringify(r.problems));
  });
  await refused("no date", () => ({ account: acc, snapshot: snapOf({ asOfDate: "" }) }), "usable date");
  await refused("a snapshot for a different account", () => ({ account: acc, snapshot: snapOf({ accountId: "someone_else" }) }), "different account");
  await refused("no holdings", () => ({ account: acc, snapshot: snapOf({ holdings: [] }) }), "no holdings");
  await refused("no total", () => ({ account: acc, snapshot: snapOf({ totalCurrentValue: null }) }), "total current value");
  await refused("no account", () => ({ snapshot: snapOf() }), "no account");
  await t("a snapshot id that is already in the store is refused", () => {
    const s0 = base();
    const one = H.importHoldings(s0, { account: acc, snapshot: snapOf({ holdings: holdings(2), totalCurrentValue: 201, totalInvestedValue: 20 }) });
    assert.ok(one.ok);
    const two = H.importHoldings(one.store, { account: acc, snapshot: snapOf({ holdings: holdings(2), totalCurrentValue: 201, totalInvestedValue: 20 }) });
    assert.strictEqual(two.ok, false);
    assert.strictEqual(two.store, one.store);
    assert.ok(two.problems[0].includes("already in the store"));
  });

  await t("a second snapshot of the same account on the same date is refused with a plain reason, store untouched", () => {
    const s0 = base();
    const one = H.importHoldings(s0, { account: acc, snapshot: snapOf({ holdings: holdings(2), totalCurrentValue: 201, totalInvestedValue: 20 }) });
    assert.ok(one.ok);
    const two = H.importHoldings(one.store, { account: acc, snapshot: snapOf({ id: "snap_other", batchId: "b_other", holdings: holdings(3), totalCurrentValue: 303, totalInvestedValue: 30 }) });
    assert.strictEqual(two.ok, false);
    assert.strictEqual(two.store, one.store);
    assert.ok(two.problems[0].includes("already imported") && two.problems[0].includes("holdings as of 2026-03-31"), two.problems[0]);
    const later = H.importHoldings(one.store, { account: acc, snapshot: snapOf({ id: "snap_later", batchId: "b_later", asOfDate: "2026-04-30", holdings: holdings(3), totalCurrentValue: 303, totalInvestedValue: 30 }) });
    assert.ok(later.ok, "another date is fine");
  });

  await t("the identity: a total within Rs 1 of the sum is kept and reported, more than Rs 1 refuses", () => {
    const s0 = base();
    const hs = holdings(3); // 100 + 101 + 102 = 303
    const near = H.importHoldings(s0, { account: acc, snapshot: snapOf({ holdings: hs, totalCurrentValue: 303.6, totalInvestedValue: 30 }) });
    assert.ok(near.ok, JSON.stringify(near.problems));
    assert.strictEqual(near.identity.ok, false);
    assert.strictEqual(near.identity.withinTolerance, true);
    const exact = H.importHoldings(s0, { account: acc, snapshot: snapOf({ holdings: hs, totalCurrentValue: 303, totalInvestedValue: 30 }) });
    assert.ok(exact.ok && exact.identity.ok && exact.identity.withinTolerance);
    const far = H.importHoldings(s0, { account: acc, snapshot: snapOf({ holdings: hs, totalCurrentValue: 310, totalInvestedValue: 30 }) });
    assert.strictEqual(far.ok, false);
    assert.strictEqual(far.store, s0);
    assert.ok(far.problems[0].includes("add up to 303"), far.problems[0]);
  });

  await t("the account total carries the invested value, and each line its units and invested value", () => {
    const s0 = base();
    const r = H.importHoldings(s0, { account: acc, snapshot: snapOf({ holdings: holdings(2), totalCurrentValue: 201, totalInvestedValue: 20 }) });
    assert.ok(r.ok);
    const total = Object.values(r.store.positions).find((p) => p.accountId === "acc_demat1" && !p.holdingId && p.asOf === "2026-03-31");
    assert.ok(total && total.value === 201 && total.investedValue === 20);
    const lines = Object.values(r.store.positions).filter((p) => p.accountId === "acc_demat1" && p.holdingId && p.asOf === "2026-03-31");
    assert.strictEqual(lines.length, 2);
    assert.ok(lines.every((p) => p.units === 1 && p.investedValue === 10 && p.state === "printed"));
  });

  console.log(`\n${pass} checks passed`);
})().catch((e) => { console.error(e); process.exit(1); });
