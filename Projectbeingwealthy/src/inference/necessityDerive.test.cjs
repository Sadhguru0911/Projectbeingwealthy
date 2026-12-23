// V5.3e step 4 (backlog 534): necessity derivation. Run: node src/inference/necessityDerive.test.cjs
(async () => {
  const assert = require("assert");
  const D = await import("./necessityDerive.js");
  const N = await import("./libraryNecessity.js");
  const { MERCHANT_LIBRARY_V4 } = await import("./merchantLibrary.v4.js");
  const { MERCHANT_LIBRARY_ADDITIONS } = await import("./merchantLibrary.additions.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const E = (merchant, patterns, group, necessity, extra) => ({ merchant, patterns, category: "Expense", group, necessity, ...(extra || {}) });
  const idx = D.buildNecessityIndex([
    E("Netflix", ["NETFLIX"], "Streaming", "Lifestyle", { frequencyClass: "Recurring", frequency: "Monthly" }),
    E("Airtel", ["AIRTEL"], "Mobile", "Necessary", { frequencyClass: "Recurring" }),
    E("Zomato", ["ZOMATO"], "Eating out", "Lifestyle"), E("Swiggy", ["SWIGGY"], "Eating out", "Lifestyle"), E("Dominos", ["DOMINOS"], "Eating out", "Lifestyle"), E("Cafe", ["CAFE"], "Eating out", "Necessary"),
    E("Mixed A", ["MIXA"], "Mixed", "Necessary"), E("Mixed B", ["MIXB"], "Mixed", "Lifestyle"),
    E("Refund shop", ["REFUNDSHOP"], "Shopping", "Lifestyle", { sign: "debit" }),
    { merchant: "Salary", patterns: ["SALARY"], category: "Income", group: "Salary" },
  ]);
  t("a library entry that reads the name gives its necessity, with the entry named", () => {
    const x = D.deriveNecessity({ name: "Netflix Com", direction: "debit", frequencyClass: "Recurring" }, idx);
    assert.deepStrictEqual([x.necessity, x.source, x.entry.merchant, x.derivedControl], ["Lifestyle", "library entry", "Netflix", "Flexible"]);
  });
  t("Necessary with the row's stored How often Recurring gives Committed; Necessary with nothing stored gives Depends; Irregular gives Flexible", () => {
    const g = (fc) => D.deriveNecessity({ name: "Airtel Mobile", frequencyClass: fc }, idx).derivedControl;
    assert.deepStrictEqual([g("Recurring"), g(undefined), g("Irregular")], ["Committed", "Depends", "Flexible"]);
  });
  t("a stored necessity is kept over the library", () => {
    const x = D.deriveNecessity({ name: "Netflix", necessity: "Necessary" }, idx);
    assert.deepStrictEqual([x.necessity, x.source], ["Necessary", "stored"]);
  });
  t("no entry: the group the row's rule carries decides when the library's entries in it agree (75%), and does not when they split", () => {
    assert.deepStrictEqual(["Lifestyle", "library group"], (({ necessity, source }) => [necessity, source])(D.deriveNecessity({ name: "Some New Place", group: "Eating out" }, idx))); // 3 of 4
    assert.strictEqual(D.deriveNecessity({ name: "Some New Place", group: "Mixed" }, idx).necessity, null);
  });
  t("nothing to go on: none, and no control", () => {
    const x = D.deriveNecessity({ name: "Nasreen Mirza" }, idx);
    assert.deepStrictEqual([x.necessity, x.source, x.derivedControl], [null, "none", null]);
  });
  t("the old Household / Personal tag is a hint only, never a source", () => {
    const x = D.deriveNecessity({ name: "Nasreen Mirza", subCategory: "Household" }, idx);
    assert.deepStrictEqual([x.necessity, x.hint], [null, "Household"]);
    assert.strictEqual(D.deriveNecessity({ name: "Netflix", subCategory: "Household" }, idx).necessity, "Lifestyle");
  });
  t("an entry with a sign reads only that direction; Income entries are not in the index", () => {
    assert.strictEqual(D.deriveNecessity({ name: "Refundshop", direction: "credit" }, idx).necessity, null);
    assert.strictEqual(D.deriveNecessity({ name: "Refundshop", direction: "debit" }, idx).necessity, "Lifestyle");
    assert.strictEqual(D.deriveNecessity({ name: "Salary" }, idx).necessity, null);
  });
  t("controlFor agrees with expectedControl on every real Expense entry", () => {
    for (const e of [...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS]) assert.strictEqual(N.expectedControl(e), e.category === "Expense" ? N.controlFor(e.necessity, e.frequencyClass) : null, e.merchant);
    assert.strictEqual(N.controlFor("Other", "Recurring"), null);
  });
  t("on the real library: Netflix Lifestyle, Airtel Necessary, every Expense group with entries has a default or is split", () => {
    const real = D.buildNecessityIndex([...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS]);
    assert.strictEqual(D.deriveNecessity({ name: "NETFLIX COM", direction: "debit" }, real).necessity, "Lifestyle");
    assert.strictEqual(D.deriveNecessity({ name: "Airtel", direction: "debit" }, real).necessity, "Necessary");
    for (const [g, v] of real.groupDefault) assert.ok(v.necessity === null || ["Necessary", "Lifestyle"].includes(v.necessity), g);
  });
  for (const [n, f] of todo) { try { await f(); pass++; } catch (e) { console.error("FAIL: " + n + "\n  " + (e && e.message)); process.exitCode = 1; } }
  console.log("necessityDerive.test.cjs: " + pass + "/" + todo.length + " ok");
})();
