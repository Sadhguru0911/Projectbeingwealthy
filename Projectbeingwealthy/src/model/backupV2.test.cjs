/** Tests for V5.1c (backlog 352; V5_SCOPE.md section 7): the version 2 backup.
 *  Run: node src/model/backupV2.test.cjs   (BW_REAL_BACKUP adds a real file; never committed) */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const B = await import("./backupV2.js");
  const P = await import("./project.js");
  const R = await import("./residue.js");
  const St = await import("./store.js");
  const { importV1Backup } = await import("./importV1.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const files = [["the masked fixture", fixture]];
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) files.push(["a real backup", JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8"))]);
  else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");

  // The one documented difference (backlog 483): a linked account on a row that is not a Transfer or an Investment is taken off at import.
  const withoutImpossibleLinks = (data) => ({ ...data, transactions: (data.transactions || []).map((t) => { if (!(t && t.linkedAccountId && t.category && (!["Transfer", "Investment"].includes(t.category) || (t.category === "Transfer" && t.subCategory === "External")))) return t; const { linkedAccountId, ...rest } = t; return rest; }) });
  const sameLists = (orig, out, label) => {
    for (const k of new Set([...Object.keys(orig), ...Object.keys(out)])) {
      const a = orig[k], b = out[k];
      if (Array.isArray(a) || Array.isArray(b)) {
        assert.strictEqual((b || []).length, (a || []).length, `${label}: ${k} length`);
        (a || []).forEach((x, i) => assert.ok(R.deepEqualLoose(x, b[i]), `${label}: ${k}[${i}] differs`));
      } else assert.ok(R.deepEqualLoose(a, b), `${label}: ${k} differs`);
    }
  };

  for (const [name, payload] of files) {
    await t(`${name}: version 1 in, version 2 out, version 2 back in, and the lists are exactly what went in`, () => {
      const first = B.readBackup(payload);
      assert.strictEqual(first.version, 1);
      assert.deepStrictEqual(first.report.problems, []);
      // through the file: JSON drops keys whose value is undefined, as a real file would
      const file = JSON.parse(JSON.stringify(B.buildBackupV2(first.store, "2026-10-28T00:00:00.000Z")));
      assert.strictEqual(file.version, 2);
      const second = B.readBackup(file);
      assert.strictEqual(second.version, 2);
      assert.deepStrictEqual(second.report.problems, []);
      assert.ok(R.deepEqual(second.store, first.store), "the store came back the same");
      sameLists(withoutImpossibleLinks(payload.data), P.projectData(second.store), name);
    });
  }

  await t("a version 2 file with nothing in it is accepted and empty", () => {
    const r = B.readBackup(B.buildBackupV2(St.emptyStore(), "x"));
    assert.deepStrictEqual(r.report.problems, []);
    assert.deepStrictEqual(r.store.events, {});
  });

  await t("a version 2 file missing some collections is filled in rather than refused", () => {
    const s = St.emptyStore(); delete s.held; delete s.changes;
    const r = B.readBackup({ beingWealthyBackup: true, version: 2, store: s });
    assert.deepStrictEqual(r.report.problems, []);
    assert.deepStrictEqual(r.store.held, {});
  });

  await t("what is not an entity yet, and what the model refused, travel in the file", () => {
    const payload = { beingWealthyBackup: true, version: 1, data: { accounts: [{ id: "a1", type: "bank", nickname: "M", institution: "B" }], transactions: [{ id: "t1", accountId: "a1", date: "2026-01-01", amount: 1, direction: "sideways", category: "Expense", merchant: "x" }], budgets: { Food: 100 }, cashBuffer: 5 } };
    const first = B.readBackup(payload);
    const second = B.readBackup(JSON.parse(JSON.stringify(B.buildBackupV2(first.store, "x"))));
    assert.deepStrictEqual(second.store.app, { budgets: { Food: 100 }, cashBuffer: 5 });
    assert.strictEqual(second.store.held.transactions.length, 1);
    sameLists(payload.data, P.projectData(second.store), "held and app");
  });

  await t("a change-log entry travels in the file", () => {
    const s = St.addChange(St.emptyStore(), { id: "c1", eventId: "e1", field: "category", from: "Expense", to: "Income", at: "2026-10-28T10:00:00.000Z", by: "you" }).store;
    const r = B.readBackup(JSON.parse(JSON.stringify(B.buildBackupV2(s, "x"))));
    assert.deepStrictEqual(r.report.problems, []);
    assert.strictEqual(r.store.changes.c1.by, "you");
  });

  const refused = (payload, text) => {
    const r = B.readBackup(payload);
    assert.ok(r.report.problems.length, "should be refused");
    assert.ok(r.report.problems.join(" | ").includes(text), `expected "${text}" in: ${r.report.problems.join(" | ")}`);
    assert.deepStrictEqual(r.store.events, {}, "a refused file gives an empty store, never half of one");
  };

  await t("a file that is not a backup, or has no store, or is a version this app does not read, is refused with the reason", () => {
    refused(null, "not a backup file");
    refused({ version: 2 }, "does not say it is a Being Wealthy backup");
    refused({ beingWealthyBackup: true, version: 2 }, "no store");
    refused({ beingWealthyBackup: true, version: 3, store: {} }, "version 3");
  });

  await t("a version 2 file from a newer data format is refused, saying it came from a newer version of the app", () => {
    refused({ beingWealthyBackup: true, version: 2, store: { ...St.emptyStore(), schemaVersion: 9 } }, "newer version of the app (data format 9)");
  });

  await t("a version 2 file from an older data format is brought up to date, not refused", () => {
    const s = St.emptyStore(); s.schemaVersion = 0;
    const r = B.readBackup({ beingWealthyBackup: true, version: 2, store: s });
    assert.deepStrictEqual(r.report.problems, []);
    assert.strictEqual(r.store.schemaVersion, St.emptyStore().schemaVersion, "the store read is at the version this app reads");
  });

  await t("a version 2 file with a collection this app does not know is refused, not trimmed", () => {
    refused({ beingWealthyBackup: true, version: 2, store: { ...St.emptyStore(), spaceships: {} } }, '"spaceships"');
  });

  await t("a version 2 file with one bad record is refused and names it", () => {
    const s = St.emptyStore();
    s.events = { e1: { id: "e1", accountId: "a", date: "2026-01-01", amount: 5, direction: "sideways", sourceType: "typed" } };
    refused({ beingWealthyBackup: true, version: 2, store: s }, "events e1");
    const s2 = St.emptyStore();
    s2.accounts = { a: { id: "b", type: "bank" } };
    refused({ beingWealthyBackup: true, version: 2, store: s2 }, "the record's own id");
    const s3 = St.emptyStore();
    s3.rules = [];
    refused({ beingWealthyBackup: true, version: 2, store: s3 }, "rules is not a collection");
  });

  await t("many problems are listed up to twenty, with the count of the rest", () => {
    const s = St.emptyStore();
    for (let i = 0; i < 30; i++) s.events["e" + i] = { id: "e" + i, accountId: "a", date: "bad", amount: 1, direction: "in", sourceType: "typed" };
    const r = B.readBackup({ beingWealthyBackup: true, version: 2, store: s });
    assert.strictEqual(r.report.problems.length, 21);
    assert.ok(r.report.problems[20].includes("and 10 more"));
  });

  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
