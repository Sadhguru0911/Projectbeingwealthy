/** Tests for V5.3b.2: the matcher for the Match model (matchOf.js). Run: node src/model/matchOf.test.cjs */
(async () => {
  const assert = require("assert");
  const M = await import("./matchOf.js");
  let pass = 0; const t = async (n, f) => { await f(); pass++; console.log("ok -", n); };
  const m = (id, o) => ({ id, mode: "contains", source: "taught", ...o });
  const line = (key, remark = "", description = "") => ({ key, remark, description: description || key });

  await t("contains: whole words in order, one after the other", () => {
    const z = m("z", { text: "ZERODHA" });
    assert.ok(M.matchHits(z, line("ZERODHA BROKING LTD")));
    assert.ok(M.matchHits(z, line("MY ZERODHA ACCOUNT")));
    assert.ok(!M.matchHits(z, line("ZERODHAS")), "inside a word is not a hit");
    assert.ok(!M.matchHits(m("x", { text: "AMAZON INDIA" }), line("INDIA AMAZON")), "order matters");
    assert.ok(!M.matchHits(m("x", { text: "AMAZON INDIA" }), line("AMAZON PAY INDIA")), "one after the other");
  });
  await t("never the other way round: a short key does not hit a longer text", () => {
    assert.ok(!M.matchHits(m("x", { text: "ZERODHA BROKING LTD" }), line("ZERODHA")));
    assert.ok(!M.matchHits(m("x", { text: "AMAZON INDIA", mode: "equals" }), line("AMAZON")));
  });
  await t("equals: the key is exactly the text; a key is needed", () => {
    const e = m("e", { text: "SWIGGY", mode: "equals" });
    assert.ok(M.matchHits(e, line("swiggy")), "case blind");
    assert.ok(!M.matchHits(e, line("SWIGGY INSTAMART")));
    assert.ok(!M.matchHits(e, line("", "", "UPI/SWIGGY")), "a line with no key cannot be equal to a name");
    assert.ok(M.matchHits(m("c", { text: "SWIGGY" }), line("", "", "UPI/123/SWIGGY/x")), "contains reads the description when there is no key");
  });
  await t("remark: contains reads a word in the remark, equals reads the same words in any order", () => {
    const c = m("c", { remark: "COMMUNITE" }), e = m("e", { remark: "RAPIDO COMMUNITE", mode: "equals" });
    assert.ok(M.matchHits(c, line("X", "RAPIDO COMMUNITE")));
    assert.ok(M.matchHits(c, line("X", "Uncle Delivery Communite")));
    assert.ok(!M.matchHits(c, line("X", "COMMUNITES")));
    assert.ok(M.matchHits(e, line("X", "Communite Rapido")));
    assert.ok(!M.matchHits(e, line("X", "RAPIDO")), "RAPIDO alone is a different remark");
    assert.ok(!M.matchHits(e, line("X", "RAPIDO COMMUNITE EXTRA")), "a word added is a difference");
  });
  await t("both texts must hit when a match has both", () => {
    const both = m("b", { text: "ARIJIT PAUL", remark: "COMMUNITE" });
    assert.ok(M.matchHits(both, line("ARIJIT PAUL", "RAPIDO COMMUNITE")));
    assert.ok(!M.matchHits(both, line("ARIJIT PAUL", "LUNCH")));
    assert.ok(!M.matchHits(both, line("SOMEONE ELSE", "COMMUNITE")));
    assert.ok(!M.matchHits({ id: "n", mode: "contains", source: "taught" }, line("X")), "a match with no text never hits");
  });
  await t("precedence: remark beats person-only, even a typed or an exact one", () => {
    const rem = m("rem", { remark: "COMMUNITE" }), person = m("p", { text: "ARIJIT PAUL", mode: "equals", source: "typed" });
    assert.strictEqual(M.matchOf([person, rem], line("ARIJIT PAUL", "RAPIDO COMMUNITE")).id, "rem");
    assert.strictEqual(M.matchOf([person, rem], line("ARIJIT PAUL", "LUNCH")).id, "p");
  });
  await t("precedence: typed beats taught beats library; then equals beats contains; then longer beats shorter", () => {
    const l = line("TRAVEL ON SCAPIA");
    const typed = m("typed", { text: "SCAPIA", source: "typed" }), taught = m("taught", { text: "TRAVEL ON SCAPIA", mode: "equals" });
    assert.strictEqual(M.matchOf([taught, typed], l).id, "typed", "typed outranks taught (the person's typing)");
    const typed2 = m("typed2", { text: "TRAVEL ON SCAPIA", mode: "equals", source: "typed" });
    assert.strictEqual(M.matchOf([typed, typed2], l).id, "typed2", "both typed: equals first");
    const a = m("a", { text: "AMAZON" }), b = m("b", { text: "AMAZON INDIA" }), lib = m("lib", { text: "AMAZON INDIA PAY", source: "library" });
    assert.strictEqual(M.matchOf([a, b], line("AMAZON INDIA")).id, "b", "longer beats shorter");
    assert.strictEqual(M.matchOf([a, lib], line("AMAZON INDIA PAY")).id, "a", "taught beats library");
    const eq = m("eq", { text: "SWIGGY", mode: "equals" }), co = m("co", { text: "SWIGGY" });
    assert.strictEqual(M.matchOf([co, eq], line("SWIGGY")).id, "eq", "equals beats contains at the same tier");
  });
  await t("the answer never depends on the order of the list; a tie goes to the lower id", () => {
    const x = m("m2", { text: "BOSCH" }), y = m("m1", { text: "BOSCH" });
    assert.strictEqual(M.matchOf([x, y], line("BOSCH")).id, "m1"); assert.strictEqual(M.matchOf([y, x], line("BOSCH")).id, "m1");
    assert.strictEqual(M.matchOf({ m2: x, m1: y }, line("BOSCH")).id, "m1", "an object keyed by id works too");
    assert.strictEqual(M.matchOf([x], line("NOBODY")), null);
  });
  await t("a row is read the way the app reads it: key, remark, description", () => {
    const row = { description: "UPI/603748734965/ ARIJIT PAUL /A@OKSBI /IOBA0000050/ 005001000047635/RAPIDO COMMUNITE/ 603748734965/INDIAN OVERSEAS BANK/", aiKey: "ARIJIT PAUL", merchant: "Arijit Paul" };
    const l = M.lineOf(row);
    assert.deepStrictEqual([l.key, l.remark], ["ARIJIT PAUL", "RAPIDO COMMUNITE"]);
    assert.strictEqual(M.keyOfRow({ aiMerchant: "MS ENTERPRISES", aiKey: "ENTERPRISES", description: "UPI/1/MS ENTERPRISES/x" }), "MS ENTERPRISES");
    assert.strictEqual(M.keyOfRow({ merchant: "Some Shop-1", description: "x" }), "SOME SHOP 1");
  });
  await t("ruleOf returns the rule of the winning match", () => {
    const rules = [{ id: "r1", matchId: "a" }, { id: "r2", matchId: "b" }];
    const ms = [m("a", { text: "AMAZON" }), m("b", { text: "AMAZON INDIA" })];
    assert.strictEqual(M.ruleOf(rules, ms, line("AMAZON INDIA")).id, "r2");
    assert.strictEqual(M.ruleOf(rules, ms, line("NOTHING")), null);
  });
  console.log(`${pass} passed`);
})().catch((e) => { console.error(e); process.exit(1); });
