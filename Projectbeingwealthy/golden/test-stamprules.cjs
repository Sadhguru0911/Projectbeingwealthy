(async () => {
  const assert = require("assert");
  const { stampRules } = await import("../src/inference/stampRules.js");
  const N = "2026-10-13T10:00:00.000Z", L = "2026-10-20T10:00:00.000Z";
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };
  const a = { id: "a", pattern: "x", category: "Expense" }, b = { id: "b", pattern: "y", category: "Income", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-02T00:00:00.000Z" };
  t("a new rule gets created and updated dates", () => { const r = stampRules([], [a], N); assert.strictEqual(r[0].createdAt, N); assert.strictEqual(r[0].updatedAt, N); });
  t("an unchanged rule keeps the same object and no date", () => { const r = stampRules([a], [a], N); assert.strictEqual(r[0], a); assert.strictEqual(r[0].updatedAt, undefined); });
  t("an edited rule gets a new updated date and keeps created", () => { const r = stampRules([b], [{ ...b, category: "Expense" }], L); assert.strictEqual(r[0].createdAt, b.createdAt); assert.strictEqual(r[0].updatedAt, L); });
  t("an edited old rule with no dates only gets an updated date", () => { const r = stampRules([a], [{ ...a, category: "Income" }], L); assert.strictEqual(r[0].createdAt, undefined); assert.strictEqual(r[0].updatedAt, L); });
  t("a rule rebuilt with the same content is not re-dated", () => { const r = stampRules([b], [{ ...b }], L); assert.strictEqual(r[0].updatedAt, b.updatedAt); });
  t("a rebuilt rule that lost its dates gets them back from the old one", () => { const { createdAt, updatedAt, ...bare } = b; const r = stampRules([b], [bare], L); assert.strictEqual(r[0].createdAt, b.createdAt); assert.strictEqual(r[0].updatedAt, b.updatedAt); });
  console.log(pass + " passed");
})();
