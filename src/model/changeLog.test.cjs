/** Backlog 432: the change log of a transaction's label. Run: node src/model/changeLog.test.cjs */
(async () => {
  const assert = require("assert"), fs = require("fs"), path = require("path");
  const C = await import("./changeLog.js"), W = await import("./writeThrough.js"), P = await import("./project.js"), { importV1Backup } = await import("./importV1.js");
  const A = await import("./appStore.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const AT = "2026-12-17T10:00:00.000Z";

  await t("a changed label gives one entry per field, with old and new, and who", () => {
    const p = { id: "a", category: "Expense", subCategory: "Food", control: "Flexible" }, n = { ...p, subCategory: "Dining out", handEdited: true };
    const ch = C.labelChanges([p], [n], { at: AT });
    assert.strictEqual(ch.length, 1);
    assert.deepStrictEqual(ch[0], { id: "chg-a-" + AT + "-subCategory", eventId: "a", field: "subCategory", from: "Food", to: "Dining out", at: AT, by: "you" });
  });
  await t("an amount, a date or a description change is never logged, nor an unchanged row", () => {
    const p = { id: "a", category: "Expense", amount: 5, date: "2026-01-01", description: "x" };
    assert.deepStrictEqual(C.labelChanges([p], [{ ...p, amount: 6, date: "2026-01-02", description: "y" }], { at: AT }), []);
    assert.deepStrictEqual(C.labelChanges([p], [p], { at: AT }), []);
  });
  await t("a new row and a row with no clock are not logged", () => {
    assert.deepStrictEqual(C.labelChanges([], [{ id: "n", category: "Expense" }], { at: AT }), []);
    assert.deepStrictEqual(C.labelChanges([{ id: "a", category: "Income" }], [{ id: "a", category: "Expense" }], {}), []);
  });
  await t("empty and missing count as the same, so filling an empty field is a change and null to empty is not", () => {
    assert.deepStrictEqual(C.labelChanges([{ id: "a", purpose: null }], [{ id: "a", purpose: "" }], { at: AT }), []);
    const ch = C.labelChanges([{ id: "a" }], [{ id: "a", category: "Income", handEdited: true }], { at: AT });
    assert.strictEqual(ch[0].from, null); assert.strictEqual(ch[0].to, "Income");
  });
  await t("who changed it: you, a rule (caller says, or the row names a new rule), the engine", () => {
    const base = { id: "a", category: "Expense", subCategory: "Food" };
    assert.strictEqual(C.labelChanges([base], [{ ...base, subCategory: "Fuel", handEdited: true }], { at: AT })[0].by, "you");
    const viaRule = C.labelChanges([base], [{ ...base, subCategory: "Fuel", matchedRuleId: "r1" }], { at: AT })[0];
    assert.strictEqual(viaRule.by, "rule"); assert.strictEqual(viaRule.ruleId, "r1");
    const said = C.labelChanges([base], [{ ...base, subCategory: "Fuel", handEdited: true, matchedRuleId: "r2" }], { at: AT, cause: "rule" })[0];
    assert.strictEqual(said.by, "rule"); assert.strictEqual(said.ruleId, "r2", "the rule is the one the row now names");
    assert.strictEqual(C.labelChanges([base], [{ ...base, subCategory: "Fuel", labelSource: "engine" }], { at: AT })[0].by, "engine");
    assert.strictEqual(C.labelChanges([base], [{ ...base, subCategory: "Fuel" }], { at: AT })[0].by, "engine");
  });
  await t("two changes to one field in the same moment get different ids", () => {
    const a = C.labelChanges([{ id: "a", category: "A" }], [{ id: "a", category: "B", handEdited: true }], { at: AT, taken: (id) => id === "chg-a-" + AT + "-category" });
    assert.strictEqual(a[0].id, "chg-a-" + AT + "-category-2");
  });
  await t("history of one row: newest first, grouped by moment and cause, fields in a fixed order", () => {
    const log = [
      { id: "1", eventId: "a", field: "category", from: "Expense", to: "Income", at: "2026-12-01T00:00:00Z", by: "you" },
      { id: "2", eventId: "a", field: "subCategory", from: "Food", to: "Salary", at: "2026-12-01T00:00:00Z", by: "you" },
      { id: "3", eventId: "a", field: "category", from: "Income", to: "Expense", at: "2026-12-05T00:00:00Z", by: "rule", ruleId: "r1" },
      { id: "4", eventId: "b", field: "category", from: "x", to: "y", at: "2026-12-06T00:00:00Z", by: "you" },
    ];
    const h = C.historyOf(log, "a");
    assert.strictEqual(h.length, 2); assert.strictEqual(h[0].by, "rule"); assert.strictEqual(h[0].ruleId, "r1");
    assert.deepStrictEqual(h[1].lines.map((l) => l.field), ["category", "subCategory"]);
    assert.deepStrictEqual(C.historyOf({}, "a"), []); assert.deepStrictEqual(C.historyOf(undefined, "a"), []);
  });

  // Through the store
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const open = () => importV1Backup(fixture, { residue: true }).store;
  const NOW = () => AT;
  await t("writeList logs a label change into the store's changes, and not without a clock", () => {
    const st = open(); const prev = P.projectTransactions(st);
    const row = prev.find((r) => r.category) || prev[0];
    const next = prev.map((r) => (r === row ? { ...r, category: r.category === "Income" ? "Expense" : "Income", handEdited: true } : r));
    const off = W.writeList(st, "transactions", prev, next);
    assert.strictEqual(Object.keys(off.changes || {}).length, 0, "no clock, no log");
    const on = W.writeList(st, "transactions", prev, next, { now: NOW });
    const ch = Object.values(on.changes);
    assert.strictEqual(ch.length, 1); assert.strictEqual(ch[0].eventId, row.id); assert.strictEqual(ch[0].field, "category"); assert.strictEqual(ch[0].by, "you"); assert.strictEqual(ch[0].from, row.category);
    const again = W.writeList(on, "transactions", P.projectTransactions(on), P.projectTransactions(on), { now: NOW });
    assert.strictEqual(again, on, "writing the same list changes nothing");
  });
  await t("deleting a row drops its history", () => {
    const st = open(); const prev = P.projectTransactions(st); const row = prev.find((r) => r.category) || prev[0];
    const edited = W.writeList(st, "transactions", prev, prev.map((r) => (r === row ? { ...r, category: r.category === "Income" ? "Expense" : "Income", handEdited: true } : r)), { now: NOW });
    assert.strictEqual(Object.keys(edited.changes).length, 1);
    const p2 = P.projectTransactions(edited);
    const gone = W.writeList(edited, "transactions", p2, p2.filter((r) => r.id !== row.id), { now: NOW });
    assert.strictEqual(Object.keys(gone.changes).length, 0);
  });
  await t("the setter logs through makeSetters when given a clock, and takes a cause", () => {
    let st = open();
    const setStore = (f) => { st = typeof f === "function" ? f(st) : f; };
    const S = A.makeSetters(setStore, {}, null, NOW);
    const prev = P.projectTransactions(st); const row = prev.find((r) => r.category) || prev[0];
    S.setTransactions((p) => p.map((r) => (r.id === row.id ? { ...r, category: r.category === "Income" ? "Expense" : "Income", handEdited: true, matchedRuleId: "r9" } : r)), { cause: "rule" });
    const ch = Object.values(st.changes); assert.strictEqual(ch[0].by, "rule"); assert.strictEqual(ch[0].ruleId, "r9");
  });
  await t("the log survives a version 2 backup round trip", async () => {
    const B = await import("./backupV2.js");
    const st = open(); const prev = P.projectTransactions(st);
    const s2 = W.writeList(st, "transactions", prev, prev.map((r, i) => (i === 0 ? { ...r, category: r.category === "Income" ? "Expense" : "Income", handEdited: true } : r)), { now: NOW });
    const out = B.buildBackupV2(s2, AT); const back = B.readBackup(JSON.parse(JSON.stringify(out)));
    assert.strictEqual(back.version, 2); assert.deepStrictEqual(back.report.problems || [], []); assert.strictEqual(Object.keys(back.store.changes).length, 1);
  });
  console.log(`${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
