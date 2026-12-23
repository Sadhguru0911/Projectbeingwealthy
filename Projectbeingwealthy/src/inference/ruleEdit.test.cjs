/** V5.3b.4: the rule editor's match fields and the count of rows a save would change.
 *  Run: node src/inference/ruleEdit.test.cjs */
(async () => {
  const assert = require("assert");
  const E = await import("./ruleEdit.js");
  const L = await import("./liveMatch.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  // The app's matcher in miniature: a rule on the Match model by the model, any other rule as a plain substring of the line.
  const matchRule = (description, rules, newestWins, row) => L.pickMatchRule(rules, row || { description }, (r) => r.scope !== "remark" && String(description).toLowerCase().includes(String(r.pattern).toLowerCase()), newestWins);
  const r = (id, pattern, o) => ({ id, pattern, source: "learned", priority: pattern.length + 1000, category: "Expense", matchMode: "contains", ...o });
  const row = (id, key, description, extra) => ({ id, description, aiKey: key, merchant: key, ...extra });

  await t("a counterparty rule and a remark rule are one form in the editor", () => {
    assert.deepStrictEqual(E.editorMatchOf(r("a", "swiggy")), { text: "swiggy", remark: "", mode: "contains" });
    assert.deepStrictEqual(E.editorMatchOf(r("b", "rapido communite", { scope: "remark", matchMode: "equals" })), { text: "", remark: "rapido communite", mode: "equals" });
    assert.deepStrictEqual(E.editorMatchOf(r("c", "arijit paul", { matchRemark: "communite" })), { text: "arijit paul", remark: "communite", mode: "contains" });
    const old = { id: "d", pattern: "x", scope: "remark", remarkKey: "X" };
    assert.strictEqual(E.editorMatchOf(old).mode, "equals", "an old remark rule read the same words in any order");
    assert.strictEqual(E.editorMatchOf({ id: "e", pattern: "x" }).mode, "contains", "an old text rule read a substring");
  });

  await t("filling in the fields moves a rule between the two forms", () => {
    const text = r("a", "arijit paul");
    const withRemark = E.withMatchFields(text, { text: "arijit paul", remark: "Communite", mode: "contains" });
    assert.strictEqual(withRemark.pattern, "arijit paul"); assert.strictEqual(withRemark.matchRemark, "communite"); assert.strictEqual(withRemark.scope, undefined);
    const remarkOnly = E.withMatchFields(withRemark, { text: "", remark: "Rapido Communite", mode: "equals" });
    assert.strictEqual(remarkOnly.scope, "remark"); assert.strictEqual(remarkOnly.pattern, "rapido communite"); assert.strictEqual(remarkOnly.remarkKey, "COMMUNITE RAPIDO");
    assert.strictEqual(remarkOnly.matchRemark, undefined); assert.strictEqual(remarkOnly.matchMode, "equals");
    const back = E.withMatchFields(remarkOnly, { text: "rapido", remark: "", mode: "contains" });
    assert.strictEqual(back.scope, undefined); assert.strictEqual(back.remarkKey, undefined); assert.strictEqual(back.pattern, "rapido");
    assert.strictEqual(back.id, "a", "only the match fields move");
  });

  await t("what counts as a change to the match, and what is a valid match", () => {
    const rule = r("a", "swiggy");
    assert.strictEqual(E.matchChanged(rule, { text: " Swiggy ", remark: "", mode: "contains" }), false, "case and end spaces do not count");
    assert.strictEqual(E.matchChanged(rule, { text: "swiggy", remark: "", mode: "equals" }), true);
    assert.strictEqual(E.matchChanged(rule, { text: "swiggy", remark: "instamart", mode: "contains" }), true);
    assert.strictEqual(E.matchChanged({ id: "o", pattern: "swiggy" }, { text: "swiggy", remark: "", mode: "contains" }), false, "a rule with no mode yet is unchanged when shown with its default");
    assert.strictEqual(E.matchIsValid({ text: "", remark: "", mode: "contains" }), false);
    assert.strictEqual(E.matchIsValid({ text: "", remark: "x", mode: "contains" }), true);
  });

  await t("the count of rows a save would change: keep, gained, moved, unmatched", () => {
    const rules = [r("sw", "swiggy"), r("swi", "swiggy instamart", { category: "Grocery" }), r("zo", "zomato")];
    const tx = [
      row("1", "SWIGGY", "UPI/1/SWIGGY", { matchedRuleId: "sw", category: "Expense" }),
      row("2", "SWIGGY INSTAMART", "UPI/2/SWIGGY INSTAMART", { matchedRuleId: "swi", category: "Grocery" }),
      row("3", "SWIGGY", "UPI/3/SWIGGY", { matchedRuleId: "sw", category: "Expense", handEdited: true }),
      row("4", "ZOMATO", "UPI/4/ZOMATO", { matchedRuleId: "zo", category: "Expense" }),
    ];
    // Narrowing swiggy to equals: row 1 still hits, row 2 (key SWIGGY INSTAMART) is no longer reached by it; it already followed the longer rule.
    const same = E.withMatchFields(rules[0], { text: "swiggy", remark: "", mode: "equals" });
    const a = E.ruleEditImpact(tx, rules, rules[0], same, matchRule);
    assert.deepStrictEqual([a.keep, a.gained, a.moved, a.unmatched], [1, 0, 0, 0]);
    assert.strictEqual(a.changes, 0, "nothing needs re-labelling: row 1 is already filed as this rule says");
    // Pointing it at zomato: row 1 loses it and has nowhere to go; row 4 is hit by the edited rule and by zomato, and the edited rule is typed over taught.
    const away = E.withMatchFields({ ...rules[0], source: "user" }, { text: "zomato", remark: "", mode: "contains" });
    const b = E.ruleEditImpact(tx, rules, rules[0], away, matchRule);
    assert.deepStrictEqual([b.keep, b.gained, b.moved, b.unmatched], [0, 1, 0, 1]);
    assert.strictEqual(b.rows, 3, "the hand-edited row 3 is never counted");
    // Changing the classification alone: same rows, but they are re-filed.
    const reclass = { ...rules[0], category: "Income" };
    const c = E.ruleEditImpact(tx, rules, rules[0], reclass, matchRule);
    assert.deepStrictEqual([c.keep, c.gained, c.moved, c.unmatched], [1, 0, 0, 0]);
    assert.strictEqual(c.changes, 1);
    // A remark that nobody has leaves the rule with no rows.
    const nothing = E.withMatchFields(rules[2], { text: "zomato", remark: "no such remark", mode: "contains" });
    const d = E.ruleEditImpact(tx, rules, rules[2], nothing, matchRule);
    assert.deepStrictEqual([d.keep, d.unmatched], [0, 1]);
  });

  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
