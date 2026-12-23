/** V5.3b.3 slice 2: the live matcher for a book with rules on the Match model.
 *  Run: node src/inference/liveMatch.test.cjs     BW_REAL_BACKUP adds a real file (never committed). */
(async () => {
  const assert = require("assert"), fs = require("fs");
  const L = await import("./liveMatch.js");
  const M = await import("../model/matchMigration.js");
  const { importV1Backup } = await import("../model/importV1.js");
  const P = await import("../model/project.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const none = () => false;
  const r = (id, pattern, o) => ({ id, pattern, source: "learned", priority: pattern.length + 1000, category: "Expense", matchMode: "contains", ...o });
  const row = (key, description, extra) => ({ id: "t", description, aiKey: key, merchant: key, ...extra });
  const pick = (rules, line, legacy, newest) => (L.pickMatchRule(rules, line, legacy || none, newest) || {}).id || null;

  await t("a book with no rule on the Match model is not matched here", () => {
    assert.strictEqual(L.bookUsesMatchModel([{ id: "a", pattern: "x" }, { id: "b", pattern: "y", scope: "remark" }]), false);
    assert.strictEqual(L.bookUsesMatchModel([{ id: "a", pattern: "x" }, r("b", "y")]), true);
    assert.strictEqual(L.bookUsesMatchModel([]), false);
  });

  await t("contains reads whole words of the key; equals reads the whole key; a short key never hits a longer text", () => {
    const rules = [r("c", "zerodha"), r("e", "bescom", { matchMode: "equals" }), r("long", "zerodha broking ltd")];
    assert.strictEqual(pick(rules, row("ZERODHA BROKING", "UPI/1/ZERODHA BROKING")), "c");
    assert.strictEqual(pick(rules, row("ZERODHAX", "UPI/1/ZERODHAX")), null, "not inside a word");
    assert.strictEqual(pick(rules, row("BESCOM", "NEFT/BESCOM")), "e");
    assert.strictEqual(pick(rules, row("BESCOM BILL", "NEFT/BESCOM BILL")), null, "equals needs the whole key");
    assert.strictEqual(pick(rules, row("ZERODHA", "UPI/1/ZERODHA")), "c", "the longer text does not hit a shorter key");
  });

  await t("which rule wins: remark first, then typed over taught, equals over contains, longer over shorter, then priority, then id", () => {
    const line = row("ARIJIT PAUL", "UPI/603748734965/ ARIJIT PAUL /ARIJITPAUL6334@OKSBI /IOBA0000050/ 005001000047635/RAPIDO COMMUNITE/ 603748734965/INDIAN OVERSEAS BANK/");
    const remarkRule = r("rem", "communite", { scope: "remark" });
    assert.strictEqual(pick([r("p", "arijit paul"), remarkRule], line), "rem", "remark beats person-only");
    assert.strictEqual(pick([r("taught", "arijit"), r("typed", "arijit", { source: "user", priority: 6 })], line), "typed", "typed beats taught");
    assert.strictEqual(pick([r("c", "arijit paul"), r("e", "arijit paul", { matchMode: "equals" })], line), "e", "equals beats contains");
    assert.strictEqual(pick([r("short", "arijit"), r("long", "arijit paul")], line), "long", "longer beats shorter");
    assert.strictEqual(pick([r("b", "arijit"), r("a", "arijit")], line), "a", "the id decides last, never the list order");
  });

  await t("a rule with a counterparty text and a remark needs both to hit", () => {
    const both = r("both", "rapido", { matchRemark: "communite" });
    assert.strictEqual(pick([both], row("RAPIDO", "UPI/603748734965/ RAPIDO /RAPIDO@OKSBI /IOBA0000050/ 005001000047635/COMMUNITE/ 603748734965/INDIAN OVERSEAS BANK/")), "both");
    assert.strictEqual(pick([both], row("RAPIDO", "UPI/603748734965/ RAPIDO /RAPIDO@OKSBI /IOBA0000050/ 005001000047635/LUNCH/ 603748734965/INDIAN OVERSEAS BANK/")), null);
  });

  await t("an older rule still in the book is read by today's test; a rule on the Match model by the new one", () => {
    const old = { id: "old", pattern: "legacy", source: "learned", priority: 1006 };
    const rules = [old, r("new", "bescom")];
    assert.strictEqual(pick(rules, row("BESCOM", "NEFT/BESCOM"), (x) => x.id === "old"), "new");
    assert.strictEqual(pick(rules, row("OTHER", "NEFT/LEGACY OTHER"), (x) => x.id === "old"), "old");
  });

  await t("a rule made now: nothing in a book not on the Match model; equals when taught, contains when typed, the first mode that reaches its rows; an existing rule keeps its own", () => {
    const legacyBook = [{ id: "a", pattern: "x" }], modelBook = [r("b", "y")];
    const rows = [row("SWIGGY", "UPI/1/SWIGGY")];
    assert.deepStrictEqual(L.matchFieldsFor(legacyBook, null, "swiggy", rows), {}, "a book not on the model is made as before");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, null, "swiggy", rows), { matchMode: "equals" }, "taught from a tagging: the key exactly");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, null, "swiggy", rows, true), { matchMode: "contains" }, "typed: whole words");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, null, "swiggy", [], true, "equals"), { matchMode: "equals" }, "the Rules-tab form: the mode the person chose is used as chosen (backlog 619)");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, null, "swiggy", [], true, "contains"), { matchMode: "contains" });
    assert.deepStrictEqual(L.matchFieldsFor(legacyBook, null, "swiggy", [], true, "equals"), {}, "a book not on the model is still made as before");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, { matchMode: "contains" }, "swiggy", [], true, "equals"), { matchMode: "contains" }, "an existing rule keeps its own");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, null, "swig", rows), {}, "no mode reaches the row: the rule is left on today's test");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, null, "swiggy", [row("SWIGGY INSTAMART", "UPI/1/SWIGGY INSTAMART")]), { matchMode: "contains" }, "the key is longer than the text: contains still reaches it");
    assert.deepStrictEqual(L.matchFieldsFor(modelBook, { matchMode: "equals", matchRemark: "bill" }, "x", []), { matchMode: "equals", matchRemark: "bill" }, "an existing rule keeps its own");
    assert.deepStrictEqual(L.remarkFieldsFor(modelBook, null), { matchMode: "equals" });
    assert.deepStrictEqual(L.remarkFieldsFor(legacyBook, null), {});
    assert.deepStrictEqual(L.remarkFieldsFor(legacyBook, { matchMode: "contains" }), { matchMode: "contains" });
  });

  const realPath = process.env.BW_REAL_BACKUP;
  if (realPath && fs.existsSync(realPath)) {
    await t("the 13 Nov backup, migrated: the live matcher gives every row the rule the migration gave it, also after the model round trip", () => {
      const d = JSON.parse(fs.readFileSync(realPath, "utf8")).data;
      const m = M.migrateRules(d, { promoteTyped: ["rule_958ffy7j"], remarkRules: ["rule_r4sprnwx", "rule_rqvomgct"], ruleEdits: { rule_rqvomgct: { control: "Flexible" } } });
      const applied = M.applyMigration(d, m, { live: true });
      const { store } = importV1Backup({ beingWealthyBackup: true, data: applied }, { residue: true });
      const rules = P.projectRules(store), txs = P.projectTransactions(store);
      assert.ok(rules.every((x) => x.matchMode), "every rule kept its matchMode through the model");
      assert.deepStrictEqual(applied.merchantAliases, d.merchantAliases, "group variants stay as they were");
      const bad = txs.filter((x) => { const w = L.pickMatchRule(rules, x, none); return !w || w.id !== x.matchedRuleId; });
      assert.deepStrictEqual(bad.map((x) => x.id), [], "rows the live matcher gives a different rule");
      assert.strictEqual(txs.length, 834);
    });
  } else console.log("skip - real backup (set BW_REAL_BACKUP to a backup file to run it)");

  console.log(`${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
