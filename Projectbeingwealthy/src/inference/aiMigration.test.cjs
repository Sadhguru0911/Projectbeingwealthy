const { test } = require("node:test"); const assert = require("node:assert");
let M; const load = async () => (M = M || (await import("./aiMigration.js")));
const dn = (k) => k.split(" ").map((w) => w[0] + w.slice(1).toLowerCase()).join(" ");
const T = (id, description, merchant, extra) => ({ id, description, merchant, ...extra });
test("only description text is asked about, rows already on AI names are skipped", async () => {
  const m = await load();
  const l = m.descriptionsToName([T("1", "UPI/1/RAPIDO/x", "A"), T("2", "UPI/1/RAPIDO/x", "A"), T("3", "NACH X", "B", { aiRegime: true })]);
  assert.deepStrictEqual(l, [{ description: "UPI/1/RAPIDO/x", ids: ["1", "2"] }]);
});
test("batch answer is read by number, bad numbers ignored", async () => {
  const m = await load();
  const r = m.readBatchAnswer(["a", "b"], [{ i: 2, aiMerchant: " Swiggy ", counterpartyType: "merchant" }, { i: 9, aiMerchant: "X" }]);
  assert.deepStrictEqual(r, { b: { aiMerchant: "Swiggy", counterpartyType: "merchant" } });
});
test("a trusted name renames the row and the group follows it; untrusted name keeps the old merchant", async () => {
  const m = await load();
  const tx = [T("1", "UPI/9/SWIGGY LIMITED/a@b", "UPI SWIGGY LIMITED", { category: "Food" }), T("2", "CHQ DEP 1234", "CHQ DEP")];
  const al = [{ id: "g1", canonical: "Eating Out", variants: ["UPI SWIGGY LIMITED"] }];
  const p = m.buildMigrationPlan(tx, al, { "UPI/9/SWIGGY LIMITED/a@b": { aiMerchant: "Swiggy Limited", counterpartyType: "merchant" }, "CHQ DEP 1234": { aiMerchant: "Deposit Guess" } }, { displayName: dn });
  assert.strictEqual(p.patches["1"].aiKey, "SWIGGY"); assert.strictEqual(p.patches["1"].merchant, "Swiggy"); assert.strictEqual(p.patches["1"].category, undefined);
  assert.deepStrictEqual(p.aliasAdds, { g1: ["Swiggy"] });
  assert.strictEqual(p.patches["2"].aiKey, undefined); assert.strictEqual(p.patches["2"].merchant, undefined); assert.strictEqual(p.patches["2"].aiRegime, true);
  assert.strictEqual(p.summary.renamed, 1); assert.strictEqual(p.summary.noName, 1);
});
test("two old merchants in different groups meeting at one new name are left alone and reported", async () => {
  const m = await load();
  const tx = [T("1", "UPI/1/GOOGLE PLAY/a", "UPI GOOGLE PLAY"), T("2", "UPI/2/GOOGLE PLAY STORE/a", "UPI GOOGLE PLAY STORE")];
  const al = [{ id: "g1", canonical: "Apps", variants: ["UPI GOOGLE PLAY"] }, { id: "g2", canonical: "Fun", variants: ["UPI GOOGLE PLAY STORE"] }];
  const p = m.buildMigrationPlan(tx, al, { "UPI/1/GOOGLE PLAY/a": { aiMerchant: "Google Play" }, "UPI/2/GOOGLE PLAY STORE/a": { aiMerchant: "Google Play" } }, { displayName: dn });
  // 'Google Play' is inside the second line too, so both are trusted and would meet in two groups: both left alone
  assert.strictEqual(p.summary.conflicts, 2); assert.strictEqual(p.patches["2"].aiKey, undefined);
});
test("a real conflict: same trusted name, different groups", async () => {
  const m = await load();
  const tx = [T("1", "UPI/1/ZOMATO/a", "UPI ZOMATO"), T("2", "UPI/2/ZOMATO/b", "UPI ZOMATO 2")];
  const al = [{ id: "g1", canonical: "A", variants: ["UPI ZOMATO"] }, { id: "g2", canonical: "B", variants: ["UPI ZOMATO 2"] }];
  const p = m.buildMigrationPlan(tx, al, { "UPI/1/ZOMATO/a": { aiMerchant: "Zomato" }, "UPI/2/ZOMATO/b": { aiMerchant: "Zomato" } }, { displayName: dn });
  assert.strictEqual(p.summary.conflicts, 2); assert.strictEqual(p.patches["1"].aiKey, undefined); assert.deepStrictEqual(p.aliasAdds, {});
});
test("merges and splits are counted", async () => {
  const m = await load();
  const tx = [T("1", "UPI/1/AMAZON PAY/a", "X1"), T("2", "UPI/2/AMAZON PAY/b", "X2"), T("3", "NACH A", "Y"), T("4", "NACH B", "Y")];
  const p = m.buildMigrationPlan(tx, [], { "UPI/1/AMAZON PAY/a": { aiMerchant: "Amazon Pay" }, "UPI/2/AMAZON PAY/b": { aiMerchant: "Amazon Pay" }, "NACH A": { aiMerchant: "NACH A" }, "NACH B": { aiMerchant: "NACH B" } }, { displayName: dn });
  assert.strictEqual(p.summary.merges.length, 1); assert.deepStrictEqual(p.summary.merges[0].from.sort(), ["X1", "X2"]);
});
test("incomeKind and displayName are read when given, left out when not, and carried onto the row as suggestions", async () => {
  const m = await load();
  const d = ["NACH CR IW: 2026MA0001 PRAJ FNL 2025 26", "UPI/9/SWIGGY LIMITED/a@b"];
  const r = m.readBatchAnswer(d, [{ i: 1, aiMerchant: "Praj", counterpartyType: "merchant", incomeKind: "Dividend", displayName: "Praj Industries Limited" }, { i: 2, aiMerchant: "Swiggy Limited", counterpartyType: "merchant", incomeKind: null, displayName: null }]);
  assert.deepStrictEqual(r[d[0]], { aiMerchant: "Praj", counterpartyType: "merchant", incomeKind: "dividend", displayName: "Praj Industries Limited" });
  assert.deepStrictEqual(r[d[1]], { aiMerchant: "Swiggy Limited", counterpartyType: "merchant" }, "no fields when the reader gave none: the old answer shape is unchanged");
  const p = m.buildMigrationPlan([T("1", d[0], "PRAJ FNL")], [], r, { displayName: dn });
  assert.strictEqual(p.patches["1"].aiIncomeKind, "dividend"); assert.strictEqual(p.patches["1"].aiDisplayName, "Praj Industries Limited");
  assert.strictEqual(p.patches["1"].aiKey, "PRAJ", "the key is the printed name; the display name never replaces it");
  assert.ok(m.batchPrompt(["x"]).includes("incomeKind") && m.batchPrompt(["x"]).includes("displayName"));
});
