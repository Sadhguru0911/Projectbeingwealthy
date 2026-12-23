/** Tests for V5.3b.2: the read-only cutover check of recurring commitments. Run: node src/model/commitmentCheck.test.cjs
 *  BW_REAL_BACKUP adds the 13 Nov backup (never committed). */
(async () => {
  const assert = require("assert"), fs = require("fs");
  const C = await import("./commitmentCheck.js");
  const Mg = await import("./matchMigration.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const row = (id, o) => ({ id, accountId: "a1", date: "2026-01-05", merchant: id, description: id, category: "Expense", frequencyClass: "Recurring", ...o });

  await t("today's key: linked account, then a sameCommitment group, then the rule, then the merchant; category appended", () => {
    const g = [{ id: "g1", type: "sameCommitment", variants: ["Netflix", "Netflix India"] }, { id: "g2", type: "category", variants: ["Zepto"] }];
    assert.strictEqual(C.keyBefore(row("x", { linkedAccountId: "a2", category: "Investment" }), g), "acct:a2:Investment");
    assert.strictEqual(C.keyBefore(row("x", { merchant: "Netflix India" }), g), "group:g1:Expense");
    assert.strictEqual(C.keyBefore(row("x", { merchant: "Zepto", matchedRuleId: "r1" }), g), "rule:r1:Expense", "a category group does not join piles");
    assert.strictEqual(C.keyBefore(row("x", { merchant: "Shop" }), g), "merchant:Shop:Expense");
  });
  await t("after the move a group is found by the match name of the row's rule", () => {
    const rules = [{ id: "r1", pattern: "NETFLIX" }, { id: "r2", pattern: "ZEPTO" }], g = [{ id: "g1", type: "sameCommitment", variants: ["NETFLIX"] }];
    assert.strictEqual(C.keyAfter(row("x", { matchedRuleId: "r1" }), rules, g), "group:g1:Expense");
    assert.strictEqual(C.keyAfter(row("x", { matchedRuleId: "r2" }), rules, g), "rule:r2:Expense");
  });
  await t("only Recurring rows pile, and a card-side transfer is not a second payment", () => {
    const rows = [row("a", { matchedRuleId: "r1" }), row("b", { matchedRuleId: "r1", frequencyClass: "Irregular" }), row("c", { matchedRuleId: "r1", category: "Transfer", accountId: "card" })];
    const p = C.piles(rows, [{ id: "card", type: "creditCard" }], (x) => C.keyBefore(x, []));
    assert.deepStrictEqual(p, { "rule:r1:Expense": ["a"] });
  });
  await t("a name that splits in two is reported as a split; a clean move is reported as same", () => {
    const before = { accounts: [], merchantAliases: [], rules: [], transactions: [row("a", { matchedRuleId: "r1" }), row("b", { matchedRuleId: "r1" }), row("c", { matchedRuleId: "r1" }), row("d", { matchedRuleId: "r9" })] };
    const after = { ...before, rules: [{ id: "n1", pattern: "A" }, { id: "n2", pattern: "B" }, { id: "n9", pattern: "D" }], transactions: [row("a", { matchedRuleId: "n1" }), row("b", { matchedRuleId: "n1" }), row("c", { matchedRuleId: "n2" }), row("d", { matchedRuleId: "n9" })] };
    const r = C.compareCommitments(before, after);
    assert.strictEqual(r.same, 1); assert.strictEqual(r.split.length, 1); assert.strictEqual(r.joins.length, 0);
    assert.deepStrictEqual(r.split[0].landing.map((l) => l.rows).sort(), [1, 2]);
    assert.strictEqual(r.pilesBefore, 2); assert.strictEqual(r.pilesAfter, 3);
  });

  const realPath = process.env.BW_REAL_BACKUP;
  if (realPath && fs.existsSync(realPath)) {
    await t("the 13 Nov backup: 36 piles become 40; three names split (Amazon, Google Play, Sovereign Gold); nothing joins; no row stops being a commitment", () => {
      const d = JSON.parse(fs.readFileSync(realPath, "utf8")).data;
      const after = Mg.applyMigration(d, Mg.migrateRules(d, { promoteTyped: ["rule_958ffy7j"], remarkRules: ["rule_r4sprnwx", "rule_rqvomgct"], ruleEdits: { rule_rqvomgct: { control: "Flexible" } } }));
      const r = C.compareCommitments(d, after);
      assert.strictEqual(r.pilesBefore, 36); assert.strictEqual(r.pilesAfter, 40); assert.strictEqual(r.bigBefore, 23); assert.strictEqual(r.bigAfter, 22);
      assert.strictEqual(r.rowsBefore, r.rowsAfter); assert.strictEqual(r.same, 33); assert.strictEqual(r.joins.length, 0); assert.strictEqual(r.gone.length, 0);
      assert.deepStrictEqual(r.split.map((s) => s.name).sort(), ["Amazon India", "GOOGLE", "U SOVEREIGN GOLD"]);
    });
  } else console.log("skip - real backup (set BW_REAL_BACKUP to a backup file to run it)");
  console.log(`${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
