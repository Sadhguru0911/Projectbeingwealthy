// V5.3b.6: a rule the labeller makes from a card answer carries its Match (matchMode) in a book on the Match model, and is made as before otherwise.
(async () => {
  const assert = require("assert");
  const { callEngine } = require("../../golden/load-engine.cjs");
  const { labelStatementFull } = await import("./labelStatement.js");
  const { matchFieldsFor } = await import("../inference/liveMatch.js");
  const engine = { matchRule: (d, r, nw, row) => callEngine("matchRule", [d, r, nw, row]), seedRules: () => [], findLibraryEntry: (...a) => callEngine("findLibraryEntry", a), normalizeMerchant: (...a) => callEngine("normalizeMerchant", a) };
  const upi = (name, n) => `UPI/6037487349${n}/ ${name} /X@OKSBI /IOBA0000050/ 005001000047635/LUNCH/ 603748734965/INDIAN OVERSEAS BANK/`;
  const rows = [
    { id: "a", accountId: "b", date: "2026-09-28", description: upi("TOIT BREWPUB", 11), amount: 900, direction: "debit", aiKey: "TOIT BREWPUB" },
    { id: "b", accountId: "b", date: "2026-10-08", description: upi("TOIT BREWPUB", 12), amount: 700, direction: "debit", aiKey: "TOIT BREWPUB" },
  ];
  const answers = [{ key: "toit brewpub", label: "Eating out", patch: { category: "Expense", sub1: "Personal", control: "Flexible" } }];
  const book = [{ id: "x", pattern: "swiggy", matchMode: "contains" }];
  const run = (opts) => labelStatementFull(rows, engine, answers, { linked: {}, ...opts }).rules.find((r) => /^rule_ans_/.test(r.id));
  const on = run({ ruleMatchFields: (p, rs) => matchFieldsFor(book, null, p, rs) });
  assert.ok(on, "an answer makes a rule");
  assert.strictEqual(on.pattern, "toit brewpub"); assert.strictEqual(on.matchMode, "equals", "read from the key, exactly, as a taught rule is");
  const off = run({ ruleMatchFields: (p, rs) => matchFieldsFor([{ id: "y", pattern: "swiggy" }], null, p, rs) });
  assert.ok(off && !("matchMode" in off), "a book not on the model gets the rule made as before");
  const none = run({});
  assert.ok(none && !("matchMode" in none), "no hook: the rule is made as before");
  const lib = run({ ruleMatchFields: (p, rs, made) => matchFieldsFor(made ? [{ matchMode: "contains" }] : [], null, p, rs), libraryRule: () => null });
  assert.ok(lib && !("matchMode" in lib), "no library rule was made in this run, so the book is not on the model");
  console.log("ok - rules made from answers carry the Match in a book on the model\n1 passed");
})().catch((e) => { console.error(e); process.exit(1); });
