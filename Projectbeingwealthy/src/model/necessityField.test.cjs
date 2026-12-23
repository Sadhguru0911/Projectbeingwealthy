// V5.3e step 4 (backlog 534): the stored `necessity` field travels with every other classification field and nothing reads it yet. Run: node src/model/necessityField.test.cjs
(async () => {
  const assert = require("assert"), fs = require("fs"), path = require("path");
  const { importV1Backup } = await import("./importV1.js");
  const { oldTransaction, oldRule } = await import("./project.js");
  const { validateClassification } = await import("./schema.js");
  const { healTransactions } = await import("../inference/healRows.js");
  const { libraryRuleFor, flagEditedLibraryRules, libraryEntryId } = await import("../inference/libraryRules.js");
  const { callEngine } = require("../../golden/load-engine.cjs");
  let pass = 0; const t = (n, f) => { f(); pass++; console.log("ok -", n); };

  const payload = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "backup_v1_masked.json"), "utf8"));
  const tx = payload.data.transactions.find((x) => x.id === "t2"), rule = payload.data.rules.find((r) => r.id === "rule_1");
  tx.necessity = "Lifestyle"; rule.necessity = "Necessary";
  const { store, report } = importV1Backup(payload);

  t("a backup's row and rule keep their necessity through the model and back out", () => {
    assert.deepStrictEqual(report.problems, []);
    assert.strictEqual(store.events.t2.classification.necessity, "Lifestyle");
    assert.strictEqual(oldTransaction(store.events.t2).necessity, "Lifestyle");
    const r = Object.values(store.rules).find((x) => x.id === "rule_1");
    assert.strictEqual(r.classification.necessity, "Necessary");
    assert.strictEqual(oldRule(r).necessity, "Necessary");
  });
  t("a row with no necessity gives none back (the field is absent, not null)", () => {
    assert.ok(!("necessity" in oldTransaction(store.events.t1)));
  });
  t("the model refuses a necessity that is not Necessary or Lifestyle, and accepts the two and none", () => {
    assert.strictEqual(validateClassification({ category: "Expense", necessity: "Essential" }).length, 1);
    assert.deepStrictEqual(validateClassification({ category: "Expense", necessity: "Necessary" }), []);
    assert.deepStrictEqual(validateClassification({ category: "Expense", necessity: "Lifestyle" }), []);
    assert.deepStrictEqual(validateClassification({ category: "Expense" }), []);
  });
  const matchRule = (d, r) => callEngine("matchRule", [d, r]);
  const rules = [{ id: "r1", pattern: "mamata adak", category: "Expense", necessity: "Necessary", source: "learned", priority: 10 }];
  const D = "UPI/624637571604/ MAMATA ADAK /MAMATHAADHOK@OKHDFCBANK /PUNB0059820/ 6928000100037376/COOK/ 624637571604/PUNBKAKDWIP/";
  t("healing copies a rule's necessity onto a row that has none, and leaves a hand-edited row alone", () => {
    const r = healTransactions([{ id: 1, description: D, category: "Expense", matchedRuleId: "r1" }, { id: 2, description: D, category: "Expense", handEdited: true, necessity: "Lifestyle" }], rules, matchRule);
    assert.strictEqual(r.transactions[0].necessity, "Necessary");
    assert.strictEqual(r.transactions[1].necessity, "Lifestyle");
  });
  t("a row a rule turns into a Transfer loses its necessity, as it loses its control", () => {
    const r = healTransactions([{ id: 1, description: D, category: "Expense", necessity: "Lifestyle", matchedRuleId: "r1" }], [{ id: "r1", pattern: "mamata adak", category: "Transfer", source: "learned", priority: 10 }], matchRule);
    assert.strictEqual(r.transactions[0].category, "Transfer");
    assert.strictEqual(r.transactions[0].necessity, null);
  });
  const entry = { merchant: "Netflix", patterns: ["NETFLIX"], category: "Expense", sub: "Personal", group: "Streaming", necessity: "Lifestyle", classificationConfidence: "High" };
  t("a library rule carries the entry's necessity; an edit by the person is flagged", () => {
    const made = libraryRuleFor(entry, { description: "NETFLIX COM", merchant: "Netflix Com" }, 4);
    assert.strictEqual(made.necessity, "Lifestyle");
    const edited = flagEditedLibraryRules([made], [{ ...made, necessity: "Necessary" }]);
    assert.strictEqual(edited[0].editedByYou, true);
  });
  t("an entry with no necessity (Transfer, Income) puts none on its rule", () => {
    const e = { merchant: "Home loan EMI", patterns: ["HOME LOAN EMI"], category: "Transfer", sub: "Debt Payment", classificationConfidence: "Medium" };
    assert.ok(!("necessity" in libraryRuleFor(e, { description: "HOME LOAN EMI", merchant: "Home loan emi" }, 5)));
  });
  console.log("necessityField.test.cjs: " + pass + " ok");
})();
