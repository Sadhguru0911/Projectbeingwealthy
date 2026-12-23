/** Tests for the rule order (backlog 358; V5_SCOPE.md section 11). Run: node src/inference/ruleOrder.test.cjs   (BW_REAL_BACKUP adds a real file, never committed) */
(async () => {
  const assert = require("assert"); const fs = require("fs");
  const R = await import("./ruleOrder.js");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const typed = (p, extra) => ({ id: "t_" + p, pattern: p, source: "user", priority: p.length + 1000, ...extra });
  const taught = (p, extra) => ({ id: "k_" + p, pattern: p, source: "learned", priority: p.length + 1000, ...extra });
  const auto = (p, extra) => ({ id: "a_" + p, pattern: p, source: "learned", priority: p.length, ...extra });
  const order = (rules, newest) => [...rules].sort((a, b) => R.compareRules(a, b, newest)).map((r) => r.id);

  t("tiers: a typed rule is 3, one taught by tagging is 2, a learned one with no boost is 1", () => {
    assert.strictEqual(R.ruleTier(typed("x")), 3); assert.strictEqual(R.ruleTier(taught("x")), 2); assert.strictEqual(R.ruleTier(auto("x")), 1);
    assert.strictEqual(R.ruleTier(null), 1); assert.strictEqual(R.ruleTier({ source: "learned" }), 1);
  });
  t("a typed rule beats a taught one however long the taught pattern is", () => {
    assert.deepStrictEqual(order([taught("a long pattern here"), typed("food")]), ["t_food", "k_a long pattern here"]);
  });
  t("a taught rule beats an automatic one however long the automatic pattern is (the shyamalamma case)", () => {
    assert.deepStrictEqual(order([auto("upi shyamalamma karb"), taught("shyamalamma")]), ["k_shyamalamma", "a_upi shyamalamma karb"]);
  });
  t("inside a tier the longer pattern wins, as before", () => {
    assert.deepStrictEqual(order([auto("ab"), auto("abcd"), auto("abc")]), ["a_abcd", "a_abc", "a_ab"]);
    assert.deepStrictEqual(order([taught("ab"), taught("abcd")]), ["k_abcd", "k_ab"]);
  });
  t("an explicit higher number still wins inside its tier", () => {
    assert.deepStrictEqual(order([taught("abcd"), taught("ab", { priority: 1500 })]), ["k_ab", "k_abcd"]);
  });
  t("a tie goes to the newest only on a new import, and is a tie otherwise", () => {
    const o = taught("same", { id: "o", createdAt: "2026-10-01T00:00:00Z" }), n = taught("same", { id: "n", createdAt: "2026-10-09T00:00:00Z" });
    assert.deepStrictEqual(order([o, n], true), ["n", "o"]);
    assert.deepStrictEqual(order([o, n], false), ["o", "n"]);
    assert.strictEqual(R.compareRules(o, n, false), 0);
  });
  t("a rule saved before dates were kept stays after a dated one on a tie", () => {
    const d = auto("same", { id: "d", createdAt: "2026-10-01T00:00:00Z" }), u = auto("same", { id: "u" });
    assert.deepStrictEqual(order([u, d], true), ["d", "u"]);
  });
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) {
    const b = JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8")); const d = b.data || b;
    const rules = (d.rules || []).filter((r) => r.source !== "system");
    t("your rules: 4 typed, 147 taught, 315 automatic (the counts the decision was based on)", () => {
      const n = { 1: 0, 2: 0, 3: 0 }; rules.forEach((r) => n[R.ruleTier(r)]++);
      assert.deepStrictEqual(n, { 1: 315, 2: 147, 3: 4 });
    });
    t("your rules: the order is total (no rule compares as before and after another)", () => {
      const sorted = [...rules].sort((a, b) => R.compareRules(a, b, true));
      for (let i = 1; i < sorted.length; i++) assert.ok(R.compareRules(sorted[i - 1], sorted[i], true) <= 0);
    });
  } else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAILED:", e.message); process.exit(1); });
