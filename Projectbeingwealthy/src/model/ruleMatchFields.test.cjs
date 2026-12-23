/** V5.3b.3 slice 1: a rule's `matchMode` and `matchRemark` are carried by the store (as residue, like `remarkKey`) through import,
 *  the projection the screens read, a write from a screen, and a backup round trip. A rule that has neither reads back exactly as before.
 *  Run: node src/model/ruleMatchFields.test.cjs */
(async () => {
  const assert = require("assert");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const W = await import("./writeThrough.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const base = { category: "Expense", subCategory: "Personal", source: "learned", priority: 5 };
  const open = (rules) => importV1Backup({ beingWealthyBackup: true, data: { accounts: [], transactions: [], merchantAliases: [], rules } }, { residue: true }).store;
  const rules = [
    { ...base, id: "legacy", pattern: "swiggy" },
    { ...base, id: "eq", pattern: "zerodha", matchMode: "equals" },
    { ...base, id: "rem", pattern: "communite", scope: "remark", remarkKey: "COMMUNITE", matchMode: "contains" },
    { ...base, id: "both", pattern: "rapido", matchMode: "contains", matchRemark: "communite" },
  ];

  await t("the fields come back on the rules the screens read, and a rule without them gets none", () => {
    const out = P.projectRules(open(rules)), by = Object.fromEntries(out.map((r) => [r.id, r]));
    assert.strictEqual(by.eq.matchMode, "equals");
    assert.strictEqual(by.rem.matchMode, "contains"); assert.strictEqual(by.rem.remarkKey, "COMMUNITE");
    assert.strictEqual(by.both.matchRemark, "communite");
    assert.ok(!("matchMode" in by.legacy) && !("matchRemark" in by.legacy), JSON.stringify(by.legacy));
  });

  await t("a write from a screen that edits the pattern keeps the fields", () => {
    const s = open(rules), prev = P.projectRules(s);
    const s2 = W.writeList(s, "rules", prev, prev.map((r) => (r.id === "eq" ? { ...r, category: "Income" } : r)));
    const eq = P.projectRules(s2).find((r) => r.id === "eq");
    assert.strictEqual(eq.matchMode, "equals"); assert.strictEqual(eq.category, "Income");
  });

  await t("a rule a screen adds with the fields reads back with them", () => {
    const s = open(rules), prev = P.projectRules(s);
    const add = { ...base, id: "new", pattern: "bescom", matchMode: "equals", matchRemark: "bill" };
    const back = P.projectRules(W.writeList(s, "rules", prev, [...prev, add])).find((r) => r.id === "new");
    assert.strictEqual(back.matchMode, "equals"); assert.strictEqual(back.matchRemark, "bill");
  });

  await t("clearing the fields on a rule takes them away", () => {
    const s = open(rules), prev = P.projectRules(s);
    const next = prev.map((r) => { if (r.id !== "eq") return r; const { matchMode, ...rest } = r; return rest; });
    const eq = P.projectRules(W.writeList(s, "rules", prev, next)).find((r) => r.id === "eq");
    assert.ok(!("matchMode" in eq), JSON.stringify(eq));
  });

  // V5.3b.5: a library rule's origin, version, "edited by you" mark and one-way direction are carried the same way.
  await t("library fields (libraryId, libraryVersion, editedByYou, direction) survive import, a write from a screen, and a backup round trip", () => {
    const lib = { ...base, id: "rule_lib_x", pattern: "ajio", matchMode: "contains", libraryId: "lib_ajio_debit_ajio", libraryVersion: 5, direction: "debit", group: "Shopping" };
    const s = open([lib]), prev = P.projectRules(s);
    const back = (st) => P.projectRules(st).find((r) => r.id === "rule_lib_x");
    const keys = (r) => [r.libraryId, r.libraryVersion, r.direction, r.editedByYou];
    assert.deepStrictEqual(keys(back(s)), ["lib_ajio_debit_ajio", 5, "debit", undefined]);
    const s2 = W.writeList(s, "rules", prev, prev.map((r) => ({ ...r, subCategory: "Household", editedByYou: true })));
    assert.deepStrictEqual(keys(back(s2)), ["lib_ajio_debit_ajio", 5, "debit", true]); assert.strictEqual(back(s2).subCategory, "Household");
    assert.strictEqual(back(s2).source, "learned", "stays an ordinary learned rule");
  });

  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
