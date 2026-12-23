/** V5.3d.1: the two-letter name card (backlog 513). Run: node src/inference/shortNames.test.cjs */
(async () => {
  const assert = require("assert");
  const S = await import("./shortNames.js");
  const L = await import("./libraryRules.js");
  const G = await import("./merchantGroups.js");
  const { callEngine } = require("../../golden/load-engine.cjs");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const deps = { fmtDate: (d) => d, fmtMoney: (n) => "₹" + n, findLibrary: (name, dir) => callEngine("findLibraryEntry", [name, dir, true]) };
  let n = 0;
  const row = (key, date, amount, extra) => ({ id: "t" + ++n, merchant: key, aiKey: key, description: "UPI/1/ " + key + " /x@y/1/", date, amount, direction: "debit", category: "Expense", subCategory: "Personal", frequencyClass: "Irregular", ...extra });
  const vi = [row("VI", "2026-09-01", 299), row("VI", "2026-10-01", 299)];

  t("a payment the library files by a bare two-letter name makes a card, with the entry's name, the payments and the rule that would be made", () => {
    const e = deps.findLibrary("VI", "debit"); assert.ok(e && /Vodafone/i.test(e.merchant), "the library knows VI");
    assert.strictEqual(L.libraryRuleFor(e, vi[0]), null, "no rule on its own");
    const cards = S.buildShortNameCards([...vi, row("SWIGGY", "2026-09-02", 300, { subCategory: "Eating Out" })], [], G.emptyLinks(), deps);
    assert.strictEqual(cards.length, 1); const c = cards[0];
    assert.ok(c.short && /VI/.test(c.ask) && /Vodafone/i.test(c.ask), c.ask);
    assert.strictEqual(c.rowCount, 2); assert.strictEqual(c.rule.pattern, "vi"); assert.strictEqual(c.rule.matchMode, "equals"); assert.ok(c.rule.libraryId);
    assert.deepStrictEqual(c.choices, ["Yes, that is it", "No, not this"]);
  });
  t("not asked when the rule exists, the row was filed by hand, or the row is not filed the way the library files it", () => {
    const rule = L.libraryRuleFor(deps.findLibrary("VI", "debit"), vi[0], undefined, { allowShort: true });
    assert.strictEqual(S.buildShortNameCards(vi, [rule], G.emptyLinks(), deps).length, 0, "its rule exists");
    assert.strictEqual(S.buildShortNameCards(vi.map((r) => ({ ...r, handEdited: true })), [], G.emptyLinks(), deps).length, 0);
    assert.strictEqual(S.buildShortNameCards(vi.map((r) => ({ ...r, subCategory: "Household" })), [], G.emptyLinks(), deps).length, 0);
  });
  t("an answer is remembered per name, yes or no, and the card never returns", () => {
    const c = S.buildShortNameCards(vi, [], G.emptyLinks(), deps)[0];
    const yes = S.rememberShortName(G.emptyLinks(), c, "Yes, that is it"), no = S.rememberShortName(G.emptyLinks(), c, "No, not this");
    assert.strictEqual(yes.shortNames[c.shortKey], "yes"); assert.strictEqual(no.shortNames[c.shortKey], "no");
    assert.strictEqual(S.buildShortNameCards(vi, [], yes, deps).length, 0); assert.strictEqual(S.buildShortNameCards(vi, [], no, deps).length, 0);
    assert.strictEqual(S.rememberShortName(G.emptyLinks(), c, "Later").shortNames[c.shortKey], undefined, "any other answer is nothing");
  });
  t("the rule made on yes reads like any library rule and is not an edit by the person", () => {
    const c = S.buildShortNameCards(vi, [], G.emptyLinks(), deps)[0];
    assert.ok(L.isLibraryRule(c.rule)); assert.strictEqual(c.rule.editedByYou, undefined); assert.strictEqual(c.rule.source, "learned");
    assert.deepStrictEqual([c.rule.category, c.rule.subCategory], ["Expense", "Personal"]);
  });
  t("the answers survive normalising the links, and older links without them read as none", () => {
    const l = { groups: [], notSame: [], later: {}, shortNames: { "a|b": "no" } };
    assert.deepStrictEqual(G.normalizeLinks(l).shortNames, { "a|b": "no" });
    assert.deepStrictEqual(G.normalizeLinks({ groups: [] }).shortNames, {});
  });
  for (const [nm, f] of todo) { await f(); pass++; console.log("ok -", nm); }
  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
