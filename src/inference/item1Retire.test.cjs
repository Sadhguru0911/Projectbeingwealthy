/** V5.3e steps 5e and 6 (backlog 536, 553, 522, 587): library version 6, the hardcoded commitment list is gone, no Household / Personal card.
 *  Run: node src/inference/item1Retire.test.cjs */
(async () => {
  const assert = require("assert");
  const fs = require("fs"), path = require("path");
  const L = await import("./libraryRules.js");
  const O = await import("./onboardingResult.js");
  const { MERCHANT_LIBRARY_V4 } = await import("./merchantLibrary.v4.js");
  const { MERCHANT_LIBRARY_ADDITIONS } = await import("./merchantLibrary.additions.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const lib = [...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
  const entry = (name) => lib.find((e) => e.merchant === name);

  t("the library version is 6", () => assert.strictEqual(L.LIBRARY_VERSION, 6));
  t("COMMITTED_GROUPS is gone from the engine and the app", () => {
    assert.strictEqual(O.COMMITTED_GROUPS, undefined);
    for (const f of ["../App.jsx", "./onboardingResult.js", "../demo/labelStatement.js"]) assert.ok(!/COMMITTED_GROUPS/.test(fs.readFileSync(path.join(__dirname, f), "utf8")), f);
  });
  t("libraryControl: Necessary and Recurring = Committed; Lifestyle, Necessary-irregular and 'depends on the dates' = Flexible", () => {
    assert.strictEqual(O.libraryControl(entry("Rent")), "Committed");
    assert.strictEqual(O.libraryControl(entry("Jio (mobile)")), "Committed");
    assert.strictEqual(O.libraryControl(entry("Udemy")), "Flexible");
    assert.strictEqual(O.libraryControl(entry("BYJU'S")), "Flexible");
    assert.strictEqual(O.libraryControl(entry("Country Delight")), "Flexible");
  });
  t("a library rule made earlier is offered the library's necessity at version 6 as a card (the rule is not rewritten), and a rule the person edited is not offered one", async () => {
    const C = await import("./libraryChanges.js");
    const e = entry("Electricity - BESCOM (Bangalore)"), id = L.libraryEntryId(e), pattern = e.patterns[0];
    const old = { id: "r1", pattern, matchMode: "contains", libraryId: id, libraryVersion: 5, category: "Expense", subCategory: "Household", group: e.group };
    const edited = { ...old, id: "r2", editedByYou: true };
    const cards = C.libraryChangeCards([old, edited], lib, [], 6, { fmtDate: (d) => d, fmtMoney: (n) => String(n) });
    assert.strictEqual(cards.length, 1); assert.strictEqual(cards[0].ruleId, "r1"); assert.ok(cards[0].diffs.some((d) => d.field === "necessity"));
    const after = C.answerLibraryChange([old, edited], lib, cards[0], "Yes, use the new filing", 6);
    assert.strictEqual(after[0].necessity, e.necessity); assert.strictEqual(after[0].libraryVersion, 6);
    assert.strictEqual(after[1].necessity, undefined); assert.strictEqual(after[1].libraryVersion, 5);
  });
  t("Household / Personal is not asked: Expense has no Sub Category 1 options, the other categories keep theirs", () => {
    const app = fs.readFileSync(path.join(__dirname, "../App.jsx"), "utf8");
    assert.ok(/if \(category === "Expense"\) return \[\];/.test(app));
    assert.ok(!/const TAGS = /.test(app));
    assert.ok(/INCOME_SUB_CATEGORIES/.test(app) && /TRANSFER_SUB_CATEGORIES/.test(app));
  });
  t("the group-type question is gone from the app, and groups already saved as sameCommitment are still read by the pile key", () => {
    const app = fs.readFileSync(path.join(__dirname, "../App.jsx"), "utf8");
    for (const w of ["MerchantGroupTypeSelector", "changeGroupType", "groupTypeInput", "Same recurring bill"]) assert.ok(!app.includes(w), w);
    assert.ok(/g\.type === "sameCommitment" && g\.variants\.includes\(raw\)/.test(app));
  });
  for (const [n, f] of todo) { try { await f(); pass++; } catch (e) { console.error("FAIL " + n + "\n  " + e.message); process.exitCode = 1; } }
  console.log(pass + "/" + todo.length + " item1Retire checks pass");
})();
