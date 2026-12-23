/** Tests for backlog 365 (version 2 step V5.3): a rule that names a group is linked to it by id, and the model keeps the link in step.
 *  Run: node src/model/ruleGroups.test.cjs     BW_REAL_BACKUP adds a real file (never committed). */
(async () => {
  const assert = require("assert");
  const fs = require("fs");
  const path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const P = await import("./project.js");
  const W = await import("./writeThrough.js");
  const R = await import("./residue.js");
  const G = await import("./ruleGroups.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };

  const open = (payload) => importV1Backup(payload, { residue: true }).store;
  const rule = (id, group, extra) => ({ id, pattern: id, category: "Expense", subCategory: "Personal", group, source: "learned", priority: 5, ...extra });
  const small = () => open({ beingWealthyBackup: true, data: {
    accounts: [], transactions: [],
    merchantAliases: [{ id: "g1", canonical: "Tech", type: "category", variants: ["TECHSHOP"] }, { id: "g2", canonical: "Food", variants: ["SWIGGY"] }],
    rules: [rule("r1", "tech"), rule("r2", "Food"), rule("r3", "Nowhere"), rule("r4", undefined)],
  } });
  const cls = (s, id) => s.rules[id].classification;
  const set = (s, name, fn) => { const prev = P[name === "rules" ? "projectRules" : "projectGroups"](s); return W.writeList(s, name, prev, fn(prev)); };

  await t("on import a rule that names a group that exists is linked to it, ignoring case; others are not", () => {
    const s = small();
    assert.strictEqual(cls(s, "r1").groupId, "g1");
    assert.strictEqual(cls(s, "r1").group, "tech", "the name is kept as it was typed");
    assert.strictEqual(cls(s, "r2").groupId, "g2");
    assert.strictEqual(cls(s, "r3").groupId, undefined, "a name no group has is not linked");
    assert.strictEqual(cls(s, "r3").group, "Nowhere");
    assert.strictEqual(cls(s, "r4").groupId, undefined);
    assert.deepStrictEqual(G.ruleGroupProblems(s), []);
  });

  await t("the lists the screens read do not show the id", () => {
    const rules = P.projectRules(small());
    assert.ok(rules.every((r) => !("groupId" in r)), JSON.stringify(rules[0]));
    assert.strictEqual(rules[0].group, "tech");
  });

  await t("renaming a group renames it on the rules linked to it by id, not on the others", () => {
    let s = small();
    const before = P.projectRules(s);
    s = set(s, "merchantAliases", (l) => l.map((g) => (g.id === "g1" ? { ...g, canonical: "Technology" } : g)));
    assert.strictEqual(cls(s, "r1").group, "Technology");
    assert.strictEqual(cls(s, "r1").groupId, "g1");
    const after = P.projectRules(s);
    assert.strictEqual(after.find((r) => r.id === "r1").group, "Technology", "the screens read the new name");
    assert.strictEqual(after.find((r) => r.id === "r2"), before.find((r) => r.id === "r2"), "a rule that did not change is the same object");
    assert.deepStrictEqual(G.ruleGroupProblems(s), []);
  });

  await t("a rename follows even when the rule had been typed in another case", () => {
    let s = small();
    s = set(s, "merchantAliases", (l) => l.map((g) => (g.id === "g2" ? { ...g, canonical: "Eating Out" } : g)));
    assert.strictEqual(cls(s, "r2").group, "Eating Out");
  });

  await t("a group that goes: its rules lose the link and keep the name", () => {
    let s = small();
    s = set(s, "merchantAliases", (l) => l.filter((g) => g.id !== "g1"));
    assert.strictEqual(cls(s, "r1").groupId, undefined);
    assert.strictEqual(cls(s, "r1").group, "tech", "only a person's own delete clears the name");
    assert.deepStrictEqual(G.ruleGroupProblems(s), []);
  });

  await t("a group made later takes the rules that already name it", () => {
    let s = small();
    s = set(s, "merchantAliases", (l) => [...l, { id: "mg_nowhere", canonical: "nowhere", variants: ["X"] }]);
    assert.strictEqual(cls(s, "r3").groupId, "mg_nowhere");
    assert.strictEqual(cls(s, "r3").group, "Nowhere", "the rule's own spelling stays");
  });

  await t("a rule saved naming a group links; edited to another group it moves; edited to none it lets go", () => {
    let s = small();
    s = set(s, "rules", (l) => [...l, rule("r5", "FOOD")]);
    assert.strictEqual(cls(s, "r5").groupId, "g2");
    s = set(s, "rules", (l) => l.map((r) => (r.id === "r5" ? { ...r, group: "Tech" } : r)));
    assert.strictEqual(cls(s, "r5").groupId, "g1");
    s = set(s, "rules", (l) => l.map((r) => { if (r.id !== "r5") return r; const { group, ...rest } = r; return rest; }));
    assert.strictEqual(cls(s, "r5").groupId, undefined);
    assert.strictEqual(cls(s, "r5").group, undefined);
    assert.deepStrictEqual(G.ruleGroupProblems(s), []);
  });

  await t("linking a rule that was saved without its link keeps the rule the screens read as the same object", () => {
    let s = small();
    const old = {};
    for (const id of ["r1", "r2"]) { const { groupId, ...c } = s.rules[id].classification; old[id] = { ...s.rules[id], classification: c }; }
    const bare = { ...s, rules: { ...s.rules, r1: old.r1, r2: old.r2 } };
    assert.ok(G.ruleGroupProblems(bare).length === 2, "the bare store has two unlinked rules");
    const shown = P.projectRules(bare);
    const fixed = G.linkRulesToGroups(bare);
    assert.deepStrictEqual(G.ruleGroupProblems(fixed), []);
    const after = P.projectRules(fixed);
    shown.forEach((r) => assert.strictEqual(after.find((x) => x.id === r.id), r, `${r.id} is the same object`));
    assert.strictEqual(G.linkRulesToGroups(fixed), fixed, "nothing to do the second time");
  });

  await t("the store holds what a fresh import of its own lists would hold, after every kind of change", () => {
    let s = small();
    s = set(s, "merchantAliases", (l) => l.map((g) => (g.id === "g1" ? { ...g, canonical: "Technology" } : g)));
    s = set(s, "merchantAliases", (l) => l.filter((g) => g.id !== "g2"));
    s = set(s, "rules", (l) => [...l, rule("r6", "technology")]);
    s = set(s, "merchantAliases", (l) => [...l, { id: "g9", canonical: "Food", variants: ["Z"] }]);
    const fresh = importV1Backup({ beingWealthyBackup: true, data: P.projectData(s) }, { residue: true }).store;
    assert.deepStrictEqual(Object.keys(s.rules), Object.keys(fresh.rules));
    for (const id of Object.keys(s.rules)) assert.ok(R.deepEqual(s.rules[id], fresh.rules[id]), `rule ${id}: ${JSON.stringify(s.rules[id].classification)} vs ${JSON.stringify(fresh.rules[id].classification)}`);
    assert.deepStrictEqual(G.ruleGroupProblems(s), []);
  });

  await t("the checker names a link to a group that is not there, a name that differs, and a link that is missing", () => {
    const s = small();
    const bad = (id, c) => ({ ...s, rules: { ...s.rules, [id]: { ...s.rules[id], classification: { ...s.rules[id].classification, ...c } } } });
    assert.strictEqual(G.ruleGroupProblems(bad("r1", { groupId: "ghost" })).length, 1);
    assert.strictEqual(G.ruleGroupProblems(bad("r1", { group: "Food" })).length, 1);
    assert.strictEqual(G.ruleGroupProblems(bad("r1", { groupId: undefined })).length, 1);
  });

  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const sources = [["fixture", fixture]];
  if (process.env.BW_REAL_BACKUP && fs.existsSync(process.env.BW_REAL_BACKUP)) sources.push(["real backup", JSON.parse(fs.readFileSync(process.env.BW_REAL_BACKUP, "utf8"))]);
  else console.log("skip - real backup (set BW_REAL_BACKUP to run it)");
  for (const [name, payload] of sources) {
    const d = payload.data || payload;
    await t(name + ": every rule that names a group that exists is linked, and the lists come back as they went in", () => {
      const s = open(payload);
      assert.deepStrictEqual(G.ruleGroupProblems(s), []);
      const names = new Set((d.merchantAliases || []).map((g) => String(g.canonical).toLowerCase()));
      const naming = (d.rules || []).filter((r) => r.group && names.has(String(r.group).toLowerCase()));
      const linked = Object.values(s.rules).filter((r) => r.classification && r.classification.groupId);
      assert.strictEqual(linked.length, naming.length, `${linked.length} linked, ${naming.length} name a group that exists`);
      console.log(`    ${name}: ${(d.rules || []).length} rules, ${naming.length} name a group, ${linked.length} linked`);
      const back = P.projectRules(s);
      assert.strictEqual(back.length, (d.rules || []).length);
      (d.rules || []).forEach((x, i) => assert.ok(R.deepEqualLoose(x, back[i]), `rule ${i} differs`));
    });
    await t(name + ": renaming every group and then removing it leaves no rule pointing at nothing", () => {
      let s = open(payload);
      s = set(s, "merchantAliases", (l) => l.map((g) => ({ ...g, canonical: g.canonical + " X" })));
      assert.deepStrictEqual(G.ruleGroupProblems(s), []);
      const linked = Object.values(s.rules).filter((r) => r.classification && r.classification.groupId);
      linked.forEach((r) => assert.ok(r.classification.group.endsWith(" X"), r.classification.group));
      s = set(s, "merchantAliases", () => []);
      assert.deepStrictEqual(G.ruleGroupProblems(s), []);
      assert.ok(Object.values(s.rules).every((r) => !(r.classification && r.classification.groupId)));
    });
  }
  console.log(`\n${pass} passed`);
})().catch((e) => { console.error("FAIL:", e.message); process.exit(1); });
