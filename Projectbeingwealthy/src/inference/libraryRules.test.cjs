/** V5.3b.5: the library as rules: lazy creation, the library version, "edited by you" (RULE_MATCH_MODEL.md 7 and 12, backlog 506).
 *  Run: node src/inference/libraryRules.test.cjs */
(async () => {
  const assert = require("assert");
  const L = await import("./libraryRules.js");
  const { MERCHANT_LIBRARY_V4 } = await import("./merchantLibrary.v4.js");
  const { MERCHANT_LIBRARY_ADDITIONS } = await import("./merchantLibrary.additions.js");
  const M = await import("../model/matchOf.js");
  const LV = await import("./liveMatch.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const lib = [...MERCHANT_LIBRARY_V4, ...MERCHANT_LIBRARY_ADDITIONS];
  const entry = (name) => lib.find((e) => e.merchant === name);
  const row = (key, description, extra) => ({ id: "t", description: description || "UPI/1/ " + key + " /x@y/1/", aiKey: key, merchant: key, direction: "debit", ...extra });

  t("every library entry has its own id, and an id does not move when the entry is reordered", () => {
    assert.deepStrictEqual(L.duplicateLibraryIds(lib), []);
    const z = entry("Zerodha"); assert.strictEqual(L.libraryEntryId(z), "lib_zerodha_credit_zerodha_low"); assert.notStrictEqual(L.libraryEntryId(z), L.libraryEntryId(lib.find((e) => e.merchant === "Zerodha" && e.sign === "debit")), "the credit and the debit entries are two");
    assert.strictEqual(L.libraryEntryId({ patterns: ["TATA POWER"], category: "Expense" }), "lib_entry_any_tata_power");
    assert.strictEqual(L.libraryEntryId(lib[5]), L.libraryEntryId({ ...lib[5] }));
  });
  t("the first payment an entry files makes the rule: an equals rule on the row's key, with what the entry says and where it came from", () => {
    const e = entry("Reliance Fresh / Reliance Smart");
    const r = L.libraryRuleFor(e, row("RELIANCE SMART"));
    assert.ok(r); assert.strictEqual(r.pattern, "reliance smart"); assert.strictEqual(r.matchMode, "equals");
    assert.deepStrictEqual([r.category, r.subCategory, r.group, r.direction, r.purpose], ["Expense", "Household", "Grocery", "debit", "Personal"]);
    assert.deepStrictEqual([r.libraryId, r.libraryVersion, r.source, r.priority], [L.libraryEntryId(e), L.LIBRARY_VERSION, "learned", "reliance smart".length]);
    assert.strictEqual(L.libraryRuleFor(e, row("RELIANCE SMART")).id, r.id, "the same payment makes the same rule: a second import adds nothing");
  });
  t("the legal name RELIANCE RETAIL no longer files anything (decided 16 Nov)", () => {
    assert.strictEqual(L.libraryRuleFor(entry("Reliance Fresh / Reliance Smart"), row("RELIANCE RETAIL")), null);
    assert.strictEqual(L.libraryRuleFor(entry("Ajio"), row("RELIANCE RETAIL")), null);
    assert.ok(L.libraryRuleFor(entry("Ajio"), row("AJIO")));
  });
  t("no rule for an entry that cannot file a payment, a pattern the rule would not read, or a bare two-letter name", () => {
    const low = lib.find((e) => e.classificationConfidence === "Low"), noCat = lib.find((e) => e.category == null);
    assert.strictEqual(L.libraryRuleFor(low, row(low.patterns[0])), null); assert.strictEqual(L.libraryRuleFor(noCat, row(noCat.patterns[0])), null);
    assert.strictEqual(L.libraryRuleFor(entry("Ajio"), row("SOMEONE ELSE")), null, "no pattern reads this row");
    const vi = lib.find((e) => e.patterns.includes("VI")); assert.ok(vi && vi.category);
    assert.strictEqual(L.libraryRuleFor(vi, row("VI")), null, "VI is asked, not taken");
    assert.strictEqual(L.libraryRuleFor(vi, row("VIVEK")), null);
    assert.ok(L.libraryRuleFor(lib.find((e) => e.patterns.includes("1MG")), row("1MG")), "three characters is enough");
  });
  t("a rule is made from the name where the rule will read it: the key, else the whole line", () => {
    const e = entry("Ajio");
    assert.ok(L.libraryRuleFor(e, row("AJIO", "NEFT/AJIO")), "key");
    assert.ok(L.libraryRuleFor(e, { id: "t", description: "NEFT AJIO RETAIL" }), "no key: the line, whole words");
    assert.strictEqual(L.libraryRuleFor(e, row("AJIOX")), null, "not inside a longer word");
  });
  t("the rule's text is the row's Match key, not the library's spelling; a row with no key keeps the spelling and contains (backlog 620, step 3)", () => {
    const e = entry("Ajio");
    const longer = L.libraryRuleFor(e, row("AJIO FASHION ONLINE"));
    assert.ok(longer, "the spelling AJIO is read inside the longer key"); assert.strictEqual(longer.pattern, "ajio fashion online"); assert.strictEqual(longer.matchMode, "equals"); assert.strictEqual(longer.priority, "ajio fashion online".length);
    assert.notStrictEqual(longer.id, L.libraryRuleFor(e, row("AJIO")).id, "another key is another rule");
    const noKey = L.libraryRuleFor(e, { id: "t", description: "NEFT AJIO RETAIL", direction: "debit" });
    assert.ok(noKey); assert.strictEqual(noKey.pattern, "ajio"); assert.strictEqual(noKey.matchMode, "contains");
    assert.strictEqual(LV.pickMatchRule([longer], row("AJIO FASHION ONLINE"), () => false).id, longer.id, "it reads its own key");
    assert.strictEqual(LV.pickMatchRule([longer], row("AJIO"), () => false), null, "equals: another key is not read by it (the library still files that row by name)");
  });
  t("a spending group is carried only for Expense and Income", () => {
    const usableRule = (e) => L.libraryRuleFor(e, row(e.patterns[0].toUpperCase()));
    // no library entry is a Transfer or Investment with a group any more (the Home loan EMI entry lost its group on 17 Nov), so the case is built here
    const tr = { merchant: "Loan lender", patterns: ["LOAN LENDER"], category: "Transfer", sub: "Debt Payment", group: "EMI & Debt Repayment", groupType: "category", identityConfidence: "High", classificationConfidence: "Medium" };
    assert.ok(usableRule(tr), "a usable entry of another category that has a group"); assert.strictEqual("group" in usableRule(tr), false);
    assert.strictEqual(L.libraryRuleFor(entry("Reliance Fresh / Reliance Smart"), row("RELIANCE SMART")).group, "Grocery");
  });
  t("a library rule reads like any rule on the Match model, one way only when the entry says so, and ranks below a rule the person made", () => {
    const e = entry("Ajio"), r = L.libraryRuleFor(e, row("AJIO"));
    const typed = { id: "u", pattern: "ajio", matchMode: "contains", source: "user", priority: 1004, category: "Expense", subCategory: "Household" };
    assert.strictEqual(LV.pickMatchRule([r, typed], row("AJIO"), () => false).id, "u");
    assert.strictEqual(L.directionOk(r, { direction: "debit" }), true); assert.strictEqual(L.directionOk(r, { direction: "credit" }), false); assert.strictEqual(L.directionOk(r, {}), true); assert.strictEqual(L.directionOk({ id: "x" }, { direction: "credit" }), true);
    assert.strictEqual(M.matchHits(LV.ruleAsMatch(r), M.lineOf(row("AJIO"))), true);
    assert.strictEqual(LV.pickMatchRule([r], row("AJIO", null, { direction: "credit" }), () => false), null, "the matcher does not let a debit-only library rule read a credit");
    assert.strictEqual(LV.pickMatchRule([r], row("AJIO"), () => false).id, r.id);
    const plain = { id: "p", pattern: "ajio", matchMode: "contains", direction: "debit", source: "user", priority: 1004, category: "Expense" };
    assert.strictEqual(LV.pickMatchRule([plain], row("AJIO", null, { direction: "credit" }), () => false).id, "p", "a rule that is not from the library reads as before");
  });
  t("a change by the person marks the rule edited by you; nothing else does", () => {
    const r = L.libraryRuleFor(entry("Ajio"), row("AJIO")), other = { id: "o", pattern: "swiggy", category: "Expense", subCategory: "Personal" };
    const prev = [r, other];
        const same = prev.map((x) => ({ ...x })); assert.strictEqual(L.flagEditedLibraryRules(prev, same), same, "the same list comes back");
    const reclass = L.flagEditedLibraryRules(prev, [{ ...r, subCategory: "Household" }, { ...other, subCategory: "Household" }]);
    assert.strictEqual(reclass[0].editedByYou, true); assert.strictEqual(reclass[1].editedByYou, undefined, "a rule that is not from the library is never marked");
    assert.strictEqual(L.flagEditedLibraryRules(prev, [{ ...r, pattern: "ajio fashion" }, other])[0].editedByYou, true, "the match counts");
    assert.strictEqual(L.flagEditedLibraryRules(prev, [{ ...r, priority: 1010, updatedAt: "x" }, other])[0].editedByYou, undefined, "priority and dates are not an edit");
  });
  t("over the whole library: a row named by any usable pattern makes a rule that reads that row and files it as the entry says", () => {
    let made = 0, skipped = 0;
    lib.forEach((e) => e.patterns.forEach((p) => {
      const r = L.libraryRuleFor(e, row(p.toUpperCase()));
      if (!r) { skipped++; return; }
      made++;
      assert.ok(M.matchHits(LV.ruleAsMatch(r), M.lineOf(row(p.toUpperCase()))), p);
      assert.strictEqual(r.category, e.category); assert.strictEqual(r.subCategory, e.sub || undefined);
    }));
    assert.ok(made > 350, "made " + made + ", skipped " + skipped);
    console.log("     over the library:", made, "rules would be made from patterns, ", skipped, "skipped (cannot file, Low, or too short)");
  });

  for (const [n, f] of todo) { await f(); pass++; console.log("ok -", n); }
  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
