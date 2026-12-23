// V5.3e (backlog 583): the rules behind a merchant group: which rules cover it, when it is in conflict, and the resolution.
const assert = require("assert");
(async () => {
  const { groupRuleCheck, resolveGroupRules, groupRuleSignature } = await import("./groupRuleCheck.js");
  let fails = 0; const t = (name, f) => { try { f(); console.log("ok  :", name); } catch (e) { fails++; console.log("FAIL:", name, e.message); } };
  const deps = { norm: (s) => String(s).toLowerCase(), test: (tx, r) => tx.includes(String(r.pattern).toLowerCase()) };
  const row = (id, merchant, desc, extra = {}) => ({ id, merchant, description: desc, category: "Expense", subCategory: "Personal", necessity: "Lifestyle", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", amount: 100, ...extra });
  const rule = (id, pattern, extra = {}) => ({ id, pattern, category: "Expense", subCategory: "Personal", necessity: "Lifestyle", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", source: "learned", priority: pattern.length, ...extra });
  const group = { id: "mg1", name: "Excitel", members: ["Excitel Broadband"] };
  const base = [row("a", "Excitel Broadband", "UPI EXCITEL BROADBAND 1", { matchedRuleId: "r2" }), row("b", "Excitel Broadband", "UPI EXCITEL BROADBAND 2", { matchedRuleId: "r2" }), row("c", "Other", "UPI OTHER")];
  t("one rule or rules for different names that agree: no conflict", () => {
    const k = groupRuleCheck({ group, transactions: base, rules: [rule("r2", "excitel broadband")], deps });
    assert.deepStrictEqual([k.clear, k.rules.length, k.rowIds.length], [true, 1, 2]);
    const g2 = { id: "mg2", name: "Rapido", members: ["Rapido", "Roppen"] };
    const rows = [row("p", "Rapido", "UPI RAPIDO"), row("q", "Roppen", "UPI ROPPEN TRANSPORT")];
    assert.strictEqual(groupRuleCheck({ group: g2, transactions: rows, rules: [rule("x", "rapido"), rule("y", "roppen")], deps }).clear, true);
  });
  t("two rules on the same payee (excitel and excitel broadband) overlap, even when they agree", () => {
    const k = groupRuleCheck({ group, transactions: base, rules: [rule("r1", "excitel"), rule("r2", "excitel broadband")], deps });
    assert.deepStrictEqual([k.clear, k.overlaps.length, k.overlaps[0].rows, k.differing], [false, 1, 2, []]);
  });
  t("rules for different names that file them differently disagree", () => {
    const g2 = { id: "mg2", name: "Rapido", members: ["Rapido", "Roppen"] };
    const rows = [row("p", "Rapido", "UPI RAPIDO"), row("q", "Roppen", "UPI ROPPEN TRANSPORT")];
    const k = groupRuleCheck({ group: g2, transactions: rows, rules: [rule("x", "rapido"), rule("y", "roppen", { necessity: "Necessary", control: "Committed", frequencyClass: "Recurring" })], deps });
    assert.deepStrictEqual([k.clear, k.overlaps.length, k.differing], [false, 0, ["necessity", "frequencyClass", "control"]]);
  });
  t("choosing a rule removes the rule it covers, files the rest its way, repoints rows, leaves hand-edited rows", () => {
    const rows = [...base]; rows[1] = { ...rows[1], handEdited: true, necessity: "Necessary" };
    const rules = [rule("r1", "excitel", { necessity: "Necessary", control: "Committed", frequencyClass: "Recurring", frequency: "Monthly" }), rule("r2", "excitel broadband")];
    const k = groupRuleCheck({ group, transactions: rows, rules, deps });
    const pick = (rs) => (x) => { const m = rs.find((r) => deps.test(deps.norm(x.description), r)); return m ? m.id : null; };
    const out = resolveGroupRules({ check: k, keepId: "r1", transactions: rows, rules, pick, now: "2026-11-20" });
    assert.deepStrictEqual([out.removed, out.rules.map((r) => r.id), out.rules[0].editedByYou], [["r2"], ["r1"], undefined]);
    const a = out.transactions.find((x) => x.id === "a"), b = out.transactions.find((x) => x.id === "b");
    assert.deepStrictEqual([a.matchedRuleId, a.necessity, a.control, a.frequency], ["r1", "Necessary", "Committed", "Monthly"]);
    assert.deepStrictEqual([b.matchedRuleId, b.necessity, b.handEdited], ["r1", "Necessary", true]);
    assert.strictEqual(out.transactions.find((x) => x.id === "c"), rows[2]);
    assert.strictEqual(groupRuleCheck({ group, transactions: out.transactions, rules: out.rules, deps }).clear, true);
  });
  t("a rule that reads other names stays and takes the chosen filing", () => {
    const g2 = { id: "mg2", name: "Rapido", members: ["Rapido", "Roppen"] };
    const rows = [row("p", "Rapido", "UPI RAPIDO", { matchedRuleId: "x" }), row("q", "Roppen", "UPI ROPPEN TRANSPORT", { matchedRuleId: "y" })];
    const rules = [rule("x", "rapido"), rule("y", "roppen", { necessity: "Necessary", control: "Committed", frequencyClass: "Recurring" })];
    const k = groupRuleCheck({ group: g2, transactions: rows, rules, deps });
    const out = resolveGroupRules({ check: k, keepId: "x", transactions: rows, rules, pick: () => () => null });
    assert.deepStrictEqual([out.removed, out.rules.map((r) => r.id), out.aligned, out.rules[1].necessity, out.rules[1].editedByYou, out.rules[1].pattern], [[], ["x", "y"], 1, "Lifestyle", true, "roppen"]);
    assert.strictEqual(groupRuleCheck({ group: g2, transactions: out.transactions, rules: out.rules, deps }).clear, true);
  });
  t("the signature changes when a covering rule's filing changes", () => {
    const a = groupRuleCheck({ group, transactions: base, rules: [rule("r1", "excitel"), rule("r2", "excitel broadband")], deps });
    const b = groupRuleCheck({ group, transactions: base, rules: [rule("r1", "excitel", { control: "Committed" }), rule("r2", "excitel broadband")], deps });
    assert.notStrictEqual(groupRuleSignature(a), groupRuleSignature(b));
  });
  console.log(fails ? fails + " FAILED" : "all passed"); process.exit(fails ? 1 : 0);
})();
