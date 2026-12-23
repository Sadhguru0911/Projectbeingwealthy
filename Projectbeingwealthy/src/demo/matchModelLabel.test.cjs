// V5.3b.3: the labeller reads a row against rules on the Match model with the row's key and remark (not the description alone), so a taught "equals" rule is found at import.
(async () => {
  const assert = require("assert");
  const { callEngine } = require("../../golden/load-engine.cjs");
  const { labelStatementFull } = await import("./labelStatement.js");
  const seed = callEngine("seedRules", []);
  const rule = (id, pattern, o) => ({ id, pattern, category: "Expense", subCategory: "Family", frequencyClass: "Irregular", frequency: null, control: "Flexible", purpose: "Personal", source: "learned", priority: pattern.length + 1000, ...o });
  const rules = [...seed, rule("eq", "arijit paul", { matchMode: "equals" })];
  const upi = (name) => `UPI/603748734965/ ${name} /X@OKSBI /IOBA0000050/ 005001000047635/LUNCH/ 603748734965/INDIAN OVERSEAS BANK/`;
  const rows = [
    { id: "a", accountId: "b", date: "2026-09-28", description: upi("ARIJIT PAUL"), amount: 200, direction: "debit", aiKey: "ARIJIT PAUL" },
    { id: "b", accountId: "b", date: "2026-09-29", description: upi("ARIJIT PAUL STORES"), amount: 300, direction: "debit", aiKey: "ARIJIT PAUL STORES" },
  ];
  const engine = { matchRule: (d, r, nw, row) => callEngine("matchRule", [d, r, nw, row]), seedRules: () => rules, findLibraryEntry: (...a) => callEngine("findLibraryEntry", a), normalizeMerchant: (...a) => callEngine("normalizeMerchant", a) };
  const lab = labelStatementFull(rows, engine, [], { linked: {} }).transactions, by = (id) => lab.find((x) => x.id === id);
  assert.strictEqual(by("a").subCategory, "Family", "the taught equals rule is found from the row's key");
  assert.notStrictEqual(by("b").subCategory, "Family", "a longer key is not equal to the rule's text");
  console.log("ok - the labeller reads rules on the Match model with the row's key\n1 passed");
})().catch((e) => { console.error(e); process.exit(1); });
