/** Backlog 620 step 5 / 622: library corrections as cards (the rule is the person's; accept or skip). Run: node src/inference/libraryChanges.test.cjs */
(async () => {
  const assert = require("assert");
  const L = await import("./libraryRules.js");
  const C = await import("./libraryChanges.js");
  const { MERCHANT_LIBRARY_V4 } = await import("./merchantLibrary.v4.js");
  const { MERCHANT_LIBRARY_ADDITIONS } = await import("./merchantLibrary.additions.js");
  const lib = [...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
  const deps = { fmtDate: (d) => d, fmtMoney: (n) => String(n) };
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const ajio = lib.find((e) => e.merchant === "Ajio");
  const row = (key, extra) => ({ id: "t1", description: "UPI/1/ " + key + " /x@y/1/", aiKey: key, merchant: key, direction: "debit", date: "2026-11-01", amount: 500, ...extra });
  const made = () => ({ ...L.libraryRuleFor(ajio, row("AJIO")), libraryVersion: 3 });   // made under an older library
  const NEW = L.LIBRARY_VERSION;
  const corrected = (over) => lib.map((e) => (e === ajio ? { ...e, ...over } : e));   // the library, with Ajio corrected

  t("nothing changed in the entry: the rule only takes the new version, silently, and no card is made", () => {
    const rules = [made()];
    const out = C.quietBump(rules, lib, NEW);
    assert.strictEqual(out[0].libraryVersion, NEW); assert.strictEqual(out[0].editedByYou, undefined);
    assert.deepStrictEqual(C.libraryChangeCards(rules, lib, [], NEW, deps), []);
  });
  t("the entry now files differently: one card says what changes, how many payments follow the rule; the rule is left alone until the person answers", () => {
    const rules = [made()], entries = corrected({ sub: "Fashion" });
    const txns = [row("AJIO", { id: "a", matchedRuleId: rules[0].id }), row("AJIO", { id: "b", date: "2026-10-01", matchedRuleId: rules[0].id }), row("AJIO", { id: "c", matchedRuleId: rules[0].id, handEdited: true })];
    assert.strictEqual(C.quietBump(rules, entries, NEW), rules, "a changed entry is not bumped silently");
    const cards = C.libraryChangeCards(rules, entries, txns, NEW, deps);
    assert.strictEqual(cards.length, 1); const c = cards[0];
    assert.ok(c.libraryChange && c.key.startsWith("libchange:") && c.ruleId === rules[0].id);
    assert.deepStrictEqual(c.diffs.map((d) => d.field), ["subCategory"]); assert.ok(/Sub Category 1: .* → Fashion/.test(c.why), c.why);
    assert.strictEqual(c.rowCount, 2, "a hand-edited payment does not follow the rule"); assert.deepStrictEqual(c.choices, ["Yes, use the new filing", "No, keep mine"]);
    assert.strictEqual(rules[0].libraryVersion, 3, "nothing written yet");
  });
  t("Yes: the rule takes the entry's filing and the new version, and is not marked as edited by you", () => {
    const rules = [made()], entries = corrected({ sub: "Fashion" });
    const card = C.libraryChangeCards(rules, entries, [], NEW, deps)[0];
    const out = C.answerLibraryChange(rules, entries, card, "Yes, use the new filing", NEW);
    assert.strictEqual(out[0].subCategory, "Fashion"); assert.strictEqual(out[0].libraryVersion, NEW); assert.strictEqual(out[0].editedByYou, undefined);
    assert.strictEqual(out[0].pattern, rules[0].pattern); assert.strictEqual(out[0].matchMode, "equals");
    assert.deepStrictEqual(C.libraryChangeCards(out, entries, [], NEW, deps), [], "nothing left to ask");
  });
  t("No: the rule keeps its filing, takes the version, and the same correction is not offered again", () => {
    const rules = [made()], entries = corrected({ sub: "Fashion" });
    const card = C.libraryChangeCards(rules, entries, [], NEW, deps)[0];
    const out = C.answerLibraryChange(rules, entries, card, "No, keep mine", NEW);
    assert.strictEqual(out[0].subCategory, rules[0].subCategory); assert.strictEqual(out[0].libraryVersion, NEW);
    assert.deepStrictEqual(C.libraryChangeCards(out, entries, [], NEW, deps), []);
    assert.strictEqual(C.answerLibraryChange(rules, entries, card, "Not now", NEW), rules, "any other answer changes nothing");
  });
  t("a rule you edited, a retired entry, or an entry that no longer reads the rule's text is never offered anything", () => {
    const e = corrected({ sub: "Fashion" });
    assert.deepStrictEqual(C.libraryChangeCards([{ ...made(), editedByYou: true }], e, [], NEW, deps), []);
    assert.deepStrictEqual(C.libraryChangeCards([made()], corrected({ classificationConfidence: "Low" }), [], NEW, deps), []);
    assert.deepStrictEqual(C.libraryChangeCards([made()], corrected({ patterns: ["SOMETHING ELSE"] }), [], NEW, deps), []);
    const plain = { id: "r1", pattern: "ajio", matchMode: "equals", category: "Expense" };
    assert.deepStrictEqual(C.libraryChangeCards([plain], e, [], NEW, deps), [], "a rule you typed is not the library's");
    assert.strictEqual(C.quietBump([{ ...made(), editedByYou: true }], lib, NEW)[0].libraryVersion, 3, "an edited rule is left alone, even silently");
  });
  t("a rule already on the current version is not looked at", () => {
    const r = { ...made(), libraryVersion: NEW };
    assert.deepStrictEqual(C.libraryChangeCards([r], corrected({ sub: "Fashion" }), [], NEW, deps), []);
  });

  for (const [n, f] of todo) { await f(); pass++; console.log("ok -", n); }
  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
