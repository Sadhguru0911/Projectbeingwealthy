/** Tests for V5.2.2 (backlog 352; V5_SCOPE.md section 8): the duplicate-import gate reads the
 *  store and gives the same answer as the gate the app used on the upload history.
 *  Run: node src/model/duplicateGate.test.cjs   (BW_REAL_BACKUP adds a real file, never committed) */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const S = await import("./importStatement.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const sources = [["fixture", fixture]];
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) sources.push(["real backup", JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8"))]);
  else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");

  /** The gate exactly as the app had it (App.jsx 0.9.14.0: periodKeysFor and findDuplicatePeriodUpload), as the reference. */
  const refKeys = (entry) => { const keys = []; if (entry.periodStart && entry.periodEnd) keys.push(`range:${entry.periodStart}|${entry.periodEnd}`); if (entry.extractedPeriodStart && entry.extractedPeriodEnd) keys.push(`range:${entry.extractedPeriodStart}|${entry.extractedPeriodEnd}`); if (entry.statementDate) keys.push(`date:${entry.statementDate}`); return keys; };
  const refGate = (account, candidate) => { if (!account || !account.uploadHistory) return null; const ck = refKeys(candidate); if (!ck.length) return null; return account.uploadHistory.find((h) => refKeys(h).some((k) => ck.includes(k))) || null; };
  const FIELDS = ["periodStart", "periodEnd", "extractedPeriodStart", "extractedPeriodEnd", "statementDate"];
  const cand = (u) => Object.fromEntries(FIELDS.map((k) => [k, u[k] ?? null]));

  for (const [name, payload] of sources) {
    const st = importV1Backup(payload, { residue: true }).store;
    const accounts = P.projectAccounts(st);
    const uploads = accounts.flatMap((a) => (a.uploadHistory || []).map((u) => [a, u]));

    await t(`${name}: a statement already imported is found, and it is the same one the old gate found (${uploads.length} uploads)`, () => {
      let found = 0;
      for (const [a, u] of uploads) {
        const old = refGate(a, cand(u)), now = S.findDuplicateStatement(st, a.id, cand(u));
        assert.strictEqual(!!now, !!old, `${a.nickname} ${u.batchId}: old ${!!old}, new ${!!now}`);
        if (old) { found++; assert.strictEqual(now.batchId, old.batchId, `${u.batchId}: matched ${now.batchId}, old gate matched ${old.batchId}`); }
      }
      assert.ok(found > 0 || uploads.every(([, u]) => !refKeys(u).length), "at least one statement has period signals and is found");
    });

    await t(`${name}: for every pair of an account and an upload's signals, in every combination of which signals are present, the verdict is the old gate's`, () => {
      let checked = 0;
      for (const [, u] of uploads) {
        // every subset of the five signals: a statement may print a range, a date, both, or neither
        for (let mask = 0; mask < 32; mask++) {
          const c = Object.fromEntries(FIELDS.map((k, i) => [k, mask & (1 << i) ? u[k] ?? null : null]));
          for (const a of accounts) {
            const old = !!refGate(a, c), now = !!S.findDuplicateStatement(st, a.id, c);
            assert.strictEqual(now, old, `account ${a.nickname}, signals ${JSON.stringify(c)}: old ${old}, new ${now}`);
            checked++;
          }
        }
      }
      assert.ok(checked > 0);
    });

    await t(`${name}: a statement for a period nothing covers is not a duplicate, and one with no signals at all is never one`, () => {
      const a = accounts.find((x) => (x.uploadHistory || []).length) || accounts[0];
      assert.strictEqual(S.findDuplicateStatement(st, a.id, { periodStart: "1999-01-01", periodEnd: "1999-01-31" }), null);
      assert.strictEqual(S.findDuplicateStatement(st, a.id, {}), null);
      assert.strictEqual(S.findDuplicateStatement(st, a.id, null), null);
      assert.strictEqual(S.findDuplicateStatement(st, "no_such_account", cand(uploads[0] ? uploads[0][1] : {})), null);
    });

    await t(`${name}: a statement is found in its own account only, and an import then makes the next try a duplicate`, () => {
      const [a, u] = uploads.find(([, x]) => refKeys(x).length) || [];
      if (!a) return;
      const other = accounts.find((x) => x.id !== a.id && !(x.uploadHistory || []).some((h) => refKeys(h).some((k) => refKeys(u).includes(k))));
      if (other) assert.strictEqual(S.findDuplicateStatement(st, other.id, cand(u)), null);
      const target = accounts.find((x) => x.type === "bank") || a;
      const c = { periodStart: "2031-02-02", periodEnd: "2031-02-20", extractedPeriodStart: "2031-02-01", extractedPeriodEnd: "2031-02-28", statementDate: "2031-02-28" };
      assert.strictEqual(S.findDuplicateStatement(st, target.id, c), null);
      const rows = [{ id: "dg1", accountId: target.id, importBatchId: "dgb", date: "2031-02-05", description: "X", merchant: "X", amount: 5, direction: "debit", category: "Expense", subCategory: "Food", purpose: "Personal" }];
      const r = S.importStatement(st, { account: { id: target.id, type: target.type }, rows, statement: { batchId: "dgb", importedAt: 1790000000000, ...c, extractedPeriodStart: c.extractedPeriodStart, transactionCount: 1, parsedBalances: {} } });
      assert.strictEqual(r.ok, true, JSON.stringify(r.problems));
      const again = S.findDuplicateStatement(r.store, target.id, c);
      assert.ok(again && again.batchId === "dgb" && again.transactionCount === 1 && again.importedAt === 1790000000000, JSON.stringify(again));
      // the same statement read a second time, with only its printed date this time
      assert.strictEqual(S.findDuplicateStatement(r.store, target.id, { statementDate: "2031-02-28" }).batchId, "dgb");
    });
  }

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
