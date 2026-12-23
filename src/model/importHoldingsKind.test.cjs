/** Backlog 639: a holdings import keeps the statement's own kind ("NPS" or "ULIP") on the account as assetSubtype,
 *  so the charges question no longer depends on fund names. Run: node src/model/importHoldingsKind.test.cjs */
(async () => {
  const assert = require("assert"); const fs = require("fs"); const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const H = await import("./importHoldings.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const stripped = clone(fixture); stripped.data.holdingSnapshots = []; for (const a of stripped.data.accounts) a.uploadHistory = (a.uploadHistory || []).filter((u) => !u.snapshotId);
  const open = (p) => importV1Backup(clone(p), { residue: true }).store;
  const src = fixture.data.holdingSnapshots[0];
  const snap = (accountId, over = {}) => ({ ...clone(src), id: "snap_k", accountId, batchId: "b_k", asOfDate: "2026-03-31", importedAt: 5, ...over });
  const run = (store, account, s) => { const r = H.importHoldings(store, { account, snapshot: s }); assert.ok(r.ok, JSON.stringify(r.problems)); return r.store; };
  const find = (store, id) => P.projectAccounts(store).find((a) => a.id === id);

  t("a new NPS account is written with assetSubtype NPS, and the other fields as before", () => {
    const s = run(open(stripped), { id: "acc_nps", institution: "Protean", nickname: "My NPS", type: "mutualFund", assetSubtype: "NPS" }, snap("acc_nps"));
    const a = find(s, "acc_nps");
    assert.strictEqual(a.assetSubtype, "NPS"); assert.strictEqual(a.nickname, "My NPS"); assert.strictEqual(a.type, "mutualFund"); assert.strictEqual(a.uploadHistory.length, 1);
  });
  t("it survives a backup and a reopen", () => {
    const s = run(open(stripped), { id: "acc_u", institution: "Tata AIA", nickname: "My ULIP", type: "mutualFund", assetSubtype: "ULIP" }, snap("acc_u"));
    const back = open({ beingWealthyBackup: true, data: P.projectData(s) });
    assert.strictEqual(find(back, "acc_u").assetSubtype, "ULIP");
  });
  t("an existing account with no subtype gets it", () => {
    const d = fixture.data.accounts.find((a) => a.id === "acc_demat1");
    const s = run(open(stripped), { id: d.id, institution: d.institution, nickname: d.nickname, type: d.type, assetSubtype: "NPS" }, snap(d.id));
    assert.strictEqual(find(s, d.id).assetSubtype, "NPS");
  });
  t("an account that already has a subtype keeps it", () => {
    const p = clone(stripped); p.data.accounts.find((a) => a.id === "acc_demat1").assetSubtype = "ULIP";
    const d = p.data.accounts.find((a) => a.id === "acc_demat1");
    const s = run(open(p), { id: d.id, institution: d.institution, nickname: d.nickname, type: d.type, assetSubtype: "NPS" }, snap(d.id));
    assert.strictEqual(find(s, d.id).assetSubtype, "ULIP");
  });
  t("an ordinary fund or equity statement adds no subtype", () => {
    const d = fixture.data.accounts.find((a) => a.id === "acc_demat1");
    const s = run(open(stripped), { id: d.id, institution: d.institution, nickname: d.nickname, type: d.type }, snap(d.id));
    assert.ok(!("assetSubtype" in find(s, d.id)));
  });
  t("the snapshot and every other account are untouched by the subtype", () => {
    const base = run(open(stripped), { id: "acc_a", institution: "X", nickname: "A", type: "mutualFund" }, snap("acc_a"));
    const withKind = run(open(stripped), { id: "acc_a", institution: "X", nickname: "A", type: "mutualFund", assetSubtype: "NPS" }, snap("acc_a"));
    assert.deepStrictEqual(P.projectSnapshots(withKind), P.projectSnapshots(base));
    assert.deepStrictEqual(P.projectAccounts(withKind).map((a) => (a.id === "acc_a" ? { ...a, assetSubtype: undefined } : a)).map((a) => JSON.stringify(a)), P.projectAccounts(base).map((a) => JSON.stringify({ ...a, assetSubtype: undefined })));
  });
  const REAL = "/tmp/being-wealthy-backup-2026-11-18.migrated.json";
  if (fs.existsSync(REAL)) {
    t("real book: re-importing the Protean snapshot as an NPS statement tags its account and nothing else", () => {
      const d = JSON.parse(fs.readFileSync(REAL, "utf8")).data;
      const protean = d.accounts.find((a) => /protean/i.test(a.institution + " " + a.nickname));
      assert.ok(protean, "a Protean account");
      const snaps = d.holdingSnapshots.filter((s) => s.accountId === protean.id);
      const last = snaps[snaps.length - 1];
      const p = clone({ beingWealthyBackup: true, data: d });
      p.data.holdingSnapshots = d.holdingSnapshots.filter((s) => s.id !== last.id);
      for (const a of p.data.accounts) a.uploadHistory = (a.uploadHistory || []).filter((u) => u.snapshotId !== last.id);
      const s = run(open(p), { id: protean.id, institution: protean.institution, nickname: protean.nickname, type: protean.type, assetSubtype: "NPS" }, clone(last));
      assert.strictEqual(find(s, protean.id).assetSubtype, "NPS");
      assert.strictEqual(P.projectSnapshots(s).length, d.holdingSnapshots.length);
    });
  } else console.log("skip - real book not present");
  console.log("all pass (" + pass + ")");
})().catch((e) => { console.log("FAIL:", e.message); process.exit(1); });
