/** Tests for V5.3b.1 (RULE_MATCH_MODEL.md sections 13 to 17): the Match record and the move to the Match model.
 *  Run: node src/model/matchMigration.test.cjs
 *  BW_REAL_BACKUP adds a real file (never committed): the 13 Nov backup, with the decisions made on it. */
(async () => {
  const assert = require("assert"), fs = require("fs");
  const S = await import("./schema.js");
  const St = await import("./store.js");
  const M = await import("./matchMigration.js");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const B = await import("./backupV2.js");
  const I = await import("./storageInterface.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const mk = (data) => ({ beingWealthyBackup: true, exportedAt: "2026-11-13T00:00:00.000Z", version: 1, data });
  const tx = (id, o) => ({ id, accountId: "a1", importBatchId: "b1", date: "2026-01-05", description: "UPI/123456789/" + id, merchant: id, amount: 100, direction: "debit", category: "Expense", subCategory: "Personal", control: "Flexible", purpose: "Personal", frequencyClass: "Irregular", ...o });
  const rule = (id, pattern, o) => ({ id, pattern, source: "learned", priority: pattern.length + 1000, category: "Expense", subCategory: "Personal", ...o });
  const run = (transactions, rules, groups, opts) => M.migrateRules({ transactions, rules: rules || [], merchantAliases: groups || [] }, opts);

  await t("validateMatch: a match needs an id, a text or a remark, a mode and a source", () => {
    assert.deepStrictEqual(S.validateMatch({ id: "m1", text: "ZERODHA", mode: "contains", source: "library" }), []);
    assert.deepStrictEqual(S.validateMatch({ id: "m2", remark: "COMMUNITE", mode: "contains", source: "taught" }), []);
    assert.strictEqual(S.validateMatch({ id: "m3", mode: "contains", source: "typed" }).length, 1);
    assert.ok(S.validateMatch({ id: "m4", text: "X", mode: "starts", source: "typed" }).length);
    assert.ok(S.validateMatch({ id: "m5", text: "X", mode: "equals", source: "labeller" }).length);
    assert.ok(S.validateMatch(null).length);
  });

  await t("the store holds matches, validated, and a backup carries them", () => {
    const m = { id: "match:x", text: "X", mode: "equals", source: "taught" };
    assert.deepStrictEqual(St.addMatch(St.emptyStore(), { id: "bad" }).added, []);
    const s = St.addMatch(St.emptyStore(), m).store;
    assert.deepStrictEqual(s.matches["match:x"], m);
    assert.ok(I.COLLECTION_NAMES.includes("matches"));
    const back = B.readBackup(B.buildBackupV2(s, "2026-11-13T00:00:00.000Z"));
    assert.deepStrictEqual(back.report.problems, []);
    assert.deepStrictEqual(back.store.matches, s.matches);
  });

  await t("a key already covered by a kept rule follows it; a new key gets one taught rule with its rows' labels", () => {
    const r = run([tx("t1", { aiKey: "SWIGGY", description: "UPI/1/SWIGGY BANGALORE" }), tx("t2", { aiKey: "ZEPTO", description: "UPI/2/ZEPTO", subCategory: "Grocery" })], [rule("r1", "swiggy")]);
    assert.strictEqual(r.report.newRules, 1);
    const z = r.rules.find((x) => x.pattern === "ZEPTO");
    assert.strictEqual(z.subCategory, "Grocery"); assert.ok(z.priority >= 1000, "taught is at 1000 or more"); assert.strictEqual(z.source, "learned");
    assert.deepStrictEqual(r.matches.find((m) => m.id === z.matchId), { id: z.matchId, text: "ZEPTO", mode: "equals", source: "taught" });
    assert.strictEqual(r.rowChanges.find((c) => c.id === "t2").matchedRuleId, z.id);
    assert.strictEqual(r.rowChanges.find((c) => c.id === "t1").matchedRuleId, "r1", "t1 had no rule; it follows the kept rule that covers its key");
  });

  await t("the labeller's own rules are cleared; a kept rule no transaction follows is dropped; a promoted one stays", () => {
    const r = run([tx("t1", { aiKey: "A", matchedRuleId: "auto" })], [rule("auto", "a", { priority: 1 }), rule("dead", "nobody"), rule("promo", "scapia thing")], [], { promoteTyped: ["promo"] });
    assert.deepStrictEqual(r.cleared, ["auto"]);
    assert.deepStrictEqual(r.dropped.map((x) => x.id), ["dead"]);
    const promo = r.rules.find((x) => x.id === "promo");
    assert.strictEqual(promo.source, "user", "promoted to typed");
    assert.strictEqual(r.matches.find((m) => m.id === promo.matchId).source, "typed");
    assert.ok(!r.rules.some((x) => x.id === "auto" || x.id === "dead"));
  });

  await t("a rule whose rows now follow a remark match is kept: it still serves the next payment", () => {
    const rows = [tx("t1", { aiKey: "ESHA BANSAL", description: "UPI/123456/ESHA BANSAL/x/y/FOOD/123456/", matchedRuleId: "esha" })];
    const r = run(rows, [rule("esha", "esha bansal"), rule("food", "food", { source: "user", subCategory: "Household" })], [], { remarkRules: ["food"] });
    assert.strictEqual(r.rowChanges[0].matchedRuleId, "food");
    assert.ok(r.rules.some((x) => x.id === "esha"), "esha bansal is still there");
  });

  await t("a remark match reads the remark and beats a counterparty match; the food rule edit is applied", () => {
    const rows = [tx("t1", { aiKey: "ARIJIT PAUL", description: "UPI/603748734965/ ARIJIT PAUL /A@OKSBI /IOBA0000050/ 005001000047635/RAPIDO COMMUNITE/ 603748734965/INDIAN OVERSEAS BANK/", category: "Expense", subCategory: "Personal" }), tx("t2", { aiKey: "BOB", description: "UPI/777777/BOB/x/y/z/FOOD/777777/" })];
    const r = run(rows, [rule("com", "communite", { source: "user", control: "Committed" }), rule("food", "food", { source: "user", subCategory: "Household" })], [], { remarkRules: ["com", "food"], ruleEdits: { food: { control: "Flexible" } } });
    assert.deepStrictEqual(r.rowChanges.map((c) => [c.id, c.matchedRuleId]), [["t1", "com"], ["t2", "food"]]);
    const com = r.matches.find((m) => m.id === r.rules.find((x) => x.id === "com").matchId);
    assert.deepStrictEqual(com, { id: com.id, remark: "communite", mode: "contains", source: "typed" });
    assert.strictEqual(r.rules.find((x) => x.id === "food").control, "Flexible");
    assert.ok(r.report.checks.every((c) => c.ok), JSON.stringify(r.report.checks.filter((c) => !c.ok)));
  });

  await t("an old remark rule (scope remark) becomes a remark match with mode equals", () => {
    const key = [...new Set("RAPIDO COMMUNITE".split(" "))].sort().join(" ");
    const rows = [tx("t1", { aiKey: "A", description: "UPI/123456/ A /x/y/z/COMMUNITE RAPIDO/123456/" }), tx("t2", { aiKey: "B", description: "UPI/654321/ B /x/y/z/RAPIDO/654321/" })];
    const r = run(rows, [rule("rk", "rapido communite", { scope: "remark", remarkKey: key, source: "user" })]);
    assert.strictEqual(r.rowChanges.find((c) => c.id === "t1").matchedRuleId, "rk", "the same words in any order");
    assert.notStrictEqual((r.rowChanges.find((c) => c.id === "t2") || {}).matchedRuleId, "rk", "RAPIDO alone is a different remark");
    assert.strictEqual(r.matches.find((m) => m.remark).mode, "equals");
  });

  await t("a spending group exists for Expense and Income only; a linked account only on a Transfer (not External) or an Investment", () => {
    const rows = [tx("e", { aiKey: "SHOP", merchant: "Shop" }), tx("i", { aiKey: "MF", category: "Investment", subCategory: "Add", linkedAccountId: "a2", merchant: "Mf" }), tx("x", { aiKey: "FRIEND", category: "Transfer", subCategory: "External", linkedAccountId: "a2", merchant: "Friend" }), tx("s", { aiKey: "SELF", category: "Transfer", subCategory: "Self", linkedAccountId: "a2", merchant: "Self" })];
    const groups = ["Shop", "Mf", "Friend", "Self"].map((n) => ({ id: "g" + n, canonical: "G " + n, variants: [n], type: "category" }));
    const r = run(rows, [], groups);
    const by = (p) => r.rules.find((x) => x.pattern === p);
    assert.strictEqual(by("SHOP").group, "G Shop");
    assert.strictEqual(by("MF").group, undefined); assert.strictEqual(by("SELF").group, undefined); assert.strictEqual(by("FRIEND").group, undefined);
    assert.strictEqual(by("MF").linkedAccountId, "a2"); assert.strictEqual(by("SELF").linkedAccountId, "a2"); assert.strictEqual(by("FRIEND").linkedAccountId, undefined);
    assert.deepStrictEqual(r.groups.find((g) => g.canonical === "G Shop").variants, ["SHOP"]);
    assert.deepStrictEqual(r.groups.find((g) => g.canonical === "G Mf").variants, [], "an Investment match is in no spending group");
  });

  await t("MS ENTERPRISES keeps its MS when the key is re-derived", () => {
    const r = run([tx("t1", { aiKey: "ENTERPRISES", aiMerchant: "MS ENTERPRISES", description: "UPI/1/MS ENTERPRISES/x" })]);
    assert.strictEqual(r.rules[0].pattern, "MS ENTERPRISES");
    assert.strictEqual(r.rowChanges.find((c) => c.id === "t1").aiKey, "MS ENTERPRISES");
  });

  await t("rows keep every label; only the rule they follow (and a re-derived key) changes", () => {
    const data = { transactions: [tx("t1", { aiKey: "ZEPTO", subCategory: "Grocery", handEdited: true })], rules: [], merchantAliases: [] };
    const out = M.applyMigration(data, M.migrateRules(data));
    const { matchedRuleId, ...rest } = out.transactions[0];
    assert.deepStrictEqual(rest, data.transactions[0]); assert.ok(matchedRuleId);
  });

  await t("the migrated lists import into the model and come back exactly, matches included", () => {
    const rows = [tx("t1", { aiKey: "SWIGGY", merchant: "Swiggy" }), tx("t2", { aiKey: "ZEPTO", merchant: "Zepto" })];
    const data = { accounts: [{ id: "a1", institution: "Bank", nickname: "Main", type: "bank" }], transactions: rows, rules: [rule("r1", "swiggy")], merchantAliases: [{ id: "g1", canonical: "Food", variants: ["Swiggy", "Zepto"], type: "category" }] };
    const m = M.migrateRules(data), applied = M.applyMigration(data, m);
    const { store, report } = importV1Backup(mk(applied), { residue: true });
    assert.deepStrictEqual(report.problems || [], []);
    const withM = M.withMatches(store, m.matches);
    const out = P.projectData(withM);
    assert.deepStrictEqual(out.rules, applied.rules); assert.deepStrictEqual(out.merchantAliases, applied.merchantAliases);
    assert.deepStrictEqual(out.transactions, applied.transactions);
    const back = B.readBackup(B.buildBackupV2(withM, "2026-11-13T00:00:00.000Z"));
    assert.deepStrictEqual(back.report.problems, []); assert.deepStrictEqual(back.store, withM);
  });

  const realPath = process.env.BW_REAL_BACKUP;
  if (realPath && fs.existsSync(realPath)) {
    await t("the 13 Nov backup: the migration's checks pass and the numbers are the dry run's (v6)", () => {
      const d = JSON.parse(fs.readFileSync(realPath, "utf8")).data;
      const r = M.migrateRules(d, { promoteTyped: ["rule_958ffy7j"], remarkRules: ["rule_r4sprnwx", "rule_rqvomgct"], ruleEdits: { rule_rqvomgct: { control: "Flexible" } } });
      const rep = r.report;
      assert.deepStrictEqual(rep.checks.filter((c) => !c.ok), []);
      assert.strictEqual(rep.transactions, 834); assert.strictEqual(rep.keys, 363); assert.strictEqual(rep.legacyRules, 315);
      assert.strictEqual(rep.newRules, 173); assert.strictEqual(rep.conflicts.length, 5); assert.strictEqual(rep.disagree.length, 3);
      assert.strictEqual(rep.droppedKept.length, 33); assert.strictEqual(rep.remarkRows, 108);
      assert.strictEqual(r.rules.length, r.matches.length); assert.strictEqual(r.rules.length, 295);
      assert.ok(r.dropped.every((x) => !d.transactions.some((t) => t.matchedRuleId === x.id)), "no dropped rule had a transaction");
      assert.strictEqual(rep.healDriftToday.rows, 0, "today no row differs from the rule it follows");
      assert.strictEqual(rep.healDriftNew.rows, 27, "27 rows would take a field from their new rule on opening: 17 link, 5 swiggy, 3 scapia, ib etax tin, bill payment");
      assert.deepStrictEqual(rep.healDriftNew.by, { linkedAccountId: 17, category: 4, subCategory: 4, frequencyClass: 9, control: 3, frequency: 6 });
      assert.ok(r.dropped.every((x) => x.id !== "rule_958ffy7j"), "travel on scapia stays");
    });
    await t("the 13 Nov backup: every row keeps every label and the migrated book round trips through the model", () => {
      const d = JSON.parse(fs.readFileSync(realPath, "utf8")).data;
      const m = M.migrateRules(d, { promoteTyped: ["rule_958ffy7j"], remarkRules: ["rule_r4sprnwx", "rule_rqvomgct"], ruleEdits: { rule_rqvomgct: { control: "Flexible" } } });
      const applied = M.applyMigration(d, m);
      d.transactions.forEach((o, i) => { const n = applied.transactions[i]; for (const k of Object.keys(o)) if (k !== "matchedRuleId" && k !== "aiKey") assert.deepStrictEqual(n[k], o[k], o.id + " " + k); });
      assert.strictEqual(applied.transactions.filter((x, i) => x.aiKey !== d.transactions[i].aiKey).length, 1, "one key re-derived: MS ENTERPRISES");
      const { store, report } = importV1Backup(mk(applied), { residue: true });
      assert.deepStrictEqual(report.problems || [], []);
      const out = P.projectData(M.withMatches(store, m.matches));
      assert.deepStrictEqual(out.rules, applied.rules);
      assert.deepStrictEqual(out.merchantAliases, applied.merchantAliases);
      assert.strictEqual(out.transactions.length, applied.transactions.length);
    });
  } else console.log("skip - real backup (set BW_REAL_BACKUP to a backup file to run it)");

  console.log(`${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
