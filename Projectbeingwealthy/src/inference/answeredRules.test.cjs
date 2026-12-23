// V5.3e (backlog 570): a rule the person edited counts as their answer. Run: node src/inference/answeredRules.test.cjs
(async () => {
  const assert = require("assert");
  const { isAnsweredRule, flagEditedRules } = await import("./answeredRules.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const base = { id: "r1", pattern: "swiggy", category: "Expense", subCategory: "Personal", control: "Flexible", frequencyClass: "Recurring", frequency: "Monthly", source: "learned", priority: 6 };
  t("a typed, taught or edited rule is an answer; a plain learned rule is not", () => {
    assert.strictEqual(isAnsweredRule({ ...base, source: "user" }), true);
    assert.strictEqual(isAnsweredRule({ ...base, priority: 1006 }), true);
    assert.strictEqual(isAnsweredRule({ ...base, editedByYou: true }), true);
    assert.strictEqual(isAnsweredRule(base), false);
    assert.strictEqual(isAnsweredRule(undefined), false);
  });
  t("a change to the match or the classification marks a rule, whether or not it came from the library", () => {
    const next = flagEditedRules([base], [{ ...base, frequencyClass: "Irregular", frequency: null }]);
    assert.strictEqual(next[0].editedByYou, true);
    assert.strictEqual(flagEditedRules([base], [{ ...base, necessity: "Lifestyle" }])[0].editedByYou, true);
    assert.strictEqual(flagEditedRules([base], [{ ...base, pattern: "swiggy limited" }])[0].editedByYou, true);
  });
  t("priority, dates, a new rule and an unchanged list are not edits; the same list comes back", () => {
    const same = [{ ...base }];
    assert.strictEqual(flagEditedRules([base], same.map((x) => ({ ...x }))).every((x) => x.editedByYou === undefined), true);
    assert.strictEqual(flagEditedRules([base], [{ ...base, priority: 1006, updatedAt: "x" }])[0].editedByYou, undefined);
    assert.strictEqual(flagEditedRules([base], [base, { id: "r2", pattern: "zepto", category: "Expense" }])[1].editedByYou, undefined);
    const prev = [base]; assert.strictEqual(flagEditedRules(prev, prev), prev);
    const nxt = [{ ...base }]; assert.strictEqual(flagEditedRules(prev, nxt), nxt);
  });
  t("a rule already marked keeps its object, and blank and null count as the same", () => {
    const marked = { ...base, editedByYou: true }; const nxt = [{ ...marked, frequencyClass: "Irregular" }];
    assert.strictEqual(flagEditedRules([marked], nxt), nxt);
    assert.strictEqual(flagEditedRules([{ ...base, frequency: null }], [{ ...base, frequency: "" }])[0].editedByYou, undefined);
  });
  console.log("answeredRules.test.cjs: " + pass + "/4 ok");
})();
