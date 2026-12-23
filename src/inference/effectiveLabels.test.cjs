// V5.3e step 5a (backlog 534, 550, 556): the labels the screens would read. Run: node src/inference/effectiveLabels.test.cjs
(async () => {
  const assert = require("assert");
  const { effectiveLabels, libraryPrior } = await import("./effectiveLabels.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const E = (merchant, patterns, group, necessity, extra) => ({ merchant, patterns, category: "Expense", group, necessity, ...(extra || {}) });
  const entries = [E("Netflix", ["NETFLIX"], "Streaming", "Lifestyle", { frequencyClass: "Recurring", frequency: "Monthly" }), E("Swiggy", ["SWIGGY"], "Eating out", "Lifestyle", { frequencyClass: "Irregular" }), E("Airtel", ["AIRTEL"], "Mobile", "Necessary", { frequencyClass: "Recurring" }), E("Zepto", ["ZEPTO"], "Grocery", "Necessary", { frequencyClass: "Irregular" })];
  let n = 0;
  const row = (merchant, date, amount, extra) => ({ id: ++n, accountId: "a1", date, description: merchant, merchant, amount, direction: "debit", category: "Expense", labelSource: "engine", ...(extra || {}) });
  const monthly = (merchant, extra, amount = 499) => ["2026-04-10", "2026-05-10", "2026-06-10", "2026-07-10", "2026-08-10"].map((d) => row(merchant, d, amount, extra));
  const run = (rows, rules = []) => effectiveLabels({ transactions: rows, accounts: [{ id: "a1", type: "bank" }], rules, merchantAliases: [], entries, asOf: "2026-08-31" });

  t("dates that repeat make the pile Recurring and Monthly, and a Necessary one Committed", () => {
    const r = run(monthly("Airtel", { frequencyClass: "Irregular", control: "Flexible" }));
    assert.ok(r.transactions.every((x) => x.frequencyClass === "Recurring" && x.frequency === "Monthly" && x.control === "Committed" && x.necessity === "Necessary"));
  });
  t("a Lifestyle subscription is Recurring but Flexible", () => {
    const r = run(monthly("Netflix", { frequencyClass: "Recurring", frequency: "Monthly", control: "Committed" }));
    assert.ok(r.transactions.every((x) => x.frequencyClass === "Recurring" && x.control === "Flexible" && x.necessity === "Lifestyle"));
  });
  t("a pile with no period is Irregular, which clears a stored Recurring (the Swiggy case), and a Necessary Irregular is Flexible", () => {
    const rows = ["2026-04-03", "2026-04-20", "2026-05-02", "2026-05-29", "2026-06-11", "2026-07-02", "2026-07-26"].map((d, i) => row("Zepto", d, 200 + i * 37, { frequencyClass: "Recurring", frequency: "Monthly", control: "Committed" }));
    const r = run(rows);
    assert.ok(r.transactions.every((x) => x.frequencyClass === "Irregular" && x.frequency === undefined && x.control === "Flexible"));
  });
  t("what the person declared is kept: a taught rule (priority 1000 or more), a typed rule, or most rows edited by hand", () => {
    const rule = { id: "r1", pattern: "airtel", source: "learned", priority: 1006 };
    const r = run(monthly("Airtel", { frequencyClass: "Irregular", control: "Flexible", matchedRuleId: "r1" }), [rule]);
    assert.ok(r.transactions.every((x) => x.frequencyClass === "Irregular" && x.control === "Flexible"));
    const h = run(monthly("Airtel", { frequencyClass: "Irregular", control: "Flexible", handEdited: true }));
    assert.ok(h.transactions.every((x) => x.frequencyClass === "Irregular" && x.control === "Flexible"));
  });
  t("a rule the person edited (marked editedByYou) is an answer too, whatever its priority (backlog 570)", () => {
    const rule = { id: "r1", pattern: "airtel", source: "learned", priority: 6, editedByYou: true };
    const r = run(monthly("Airtel", { frequencyClass: "Irregular", control: "Flexible", matchedRuleId: "r1" }), [rule]);
    assert.ok(r.transactions.every((x) => x.frequencyClass === "Irregular" && x.control === "Flexible"));
    const plain = run(monthly("Airtel", { frequencyClass: "Irregular", control: "Flexible", matchedRuleId: "r1" }), [{ ...rule, editedByYou: undefined }]);
    assert.ok(plain.transactions.every((x) => x.frequencyClass === "Recurring"), "an unmarked learned rule is not an answer: the dates decide");
  });
  t("no necessity: the stored control stays (backlog 550) while the dates still decide How often", () => {
    const r = run(monthly("Nasreen Mirza", { frequencyClass: "Irregular", control: "Committed" }, 70000));
    assert.ok(r.transactions.every((x) => x.control === "Committed" && x.necessity === undefined && x.frequencyClass === "Recurring"));
  });
  t("not enough history: the library entry's How often is the expectation, else what is stored", () => {
    const one = run([row("Netflix", "2026-08-10", 499, { frequencyClass: "Irregular" })]).transactions[0];
    assert.deepStrictEqual([one.frequencyClass, one.frequency], ["Recurring", "Monthly"]);
    const none = run([row("Some Shop", "2026-08-10", 499, { frequencyClass: "Irregular" })]).transactions[0];
    assert.strictEqual(none.frequencyClass, "Irregular");
  });
  t("One-Time rows keep their How often and control (and take a necessity); Income, Investment and a card's own side of a bill payment are left as they are", () => {
    const rows = [row("Netflix", "2026-08-10", 5000, { frequencyClass: "One-Time", control: null }), row("Employer", "2026-08-01", 9e4, { category: "Income" }), row("SIP", "2026-08-05", 5000, { category: "Investment", frequencyClass: "Recurring", frequency: "Monthly" }),
      row("Card bill", "2026-08-12", 8000, { category: "Transfer", accountId: "c1", frequencyClass: "Irregular" })];
    const r = effectiveLabels({ transactions: rows, accounts: [{ id: "a1", type: "bank" }, { id: "c1", type: "creditCard" }], rules: [], merchantAliases: [], entries, asOf: "2026-08-31" });
    r.transactions.forEach((x, i) => assert.deepStrictEqual(x, i === 0 ? { ...rows[0], necessity: "Lifestyle" } : rows[i], "row " + i)); // a One-Time row gets its necessity, nothing else
  });
  t("a One-Time row does not vote on its pile's rhythm: one Semi-Annual school payment stays Semi-Annual beside two One-Time payments to the same school (backlog 565)", () => {
    const rows = [row("Some School", "2026-05-14", 430500, { frequencyClass: "Recurring", frequency: "Semi-Annual", control: "Committed" }), row("Some School", "2026-05-27", 45000, { frequencyClass: "One-Time", control: null }), row("Some School", "2026-07-30", 25580, { frequencyClass: "One-Time", control: null })];
    const r = run(rows).transactions;
    assert.deepStrictEqual([r[0].frequencyClass, r[0].frequency, r[0].control], ["Recurring", "Semi-Annual", "Committed"]);
    assert.deepStrictEqual([r[1].frequencyClass, r[2].frequencyClass, r[1].control, r[2].control], ["One-Time", "One-Time", null, null]);
  });
  t("two payments six months apart do not override what is stored (a Low reading), unless the library expects a repeat (backlog 568)", () => {
    const two = (m, extra) => [row(m, "2026-02-10", 1623, extra), row(m, "2026-08-29", 88, extra)];
    const stored = run(two("Delhivery", { frequencyClass: "Irregular", control: "Flexible" })).transactions;
    assert.ok(stored.every((x) => x.frequencyClass === "Irregular" && x.frequency === undefined));
    const kept = run(two("Delhivery", { frequencyClass: "Recurring", frequency: "Annual", control: "Committed" })).transactions;
    assert.ok(kept.every((x) => x.frequencyClass === "Recurring" && x.frequency === "Annual"));
    const lib = run(two("Netflix", { frequencyClass: "Irregular", control: "Flexible" })).transactions;
    assert.ok(lib.every((x) => x.frequencyClass === "Recurring" && x.frequency === "Semi-Annual"));
    const three = run(["2026-02-10", "2026-08-12", "2027-02-08"].map((d) => row("Delhivery", d, 500, { frequencyClass: "Irregular", control: "Flexible" })), []).transactions;
    assert.ok(three.every((x) => x.frequencyClass === "Recurring" && x.frequency === "Semi-Annual"), "three payments are enough");
  });
  t("the input rows are never changed, and the report counts what changed", () => {
    const rows = monthly("Airtel", { frequencyClass: "Irregular", control: "Flexible" }), before = JSON.stringify(rows);
    const r = run(rows);
    assert.strictEqual(JSON.stringify(rows), before);
    assert.deepStrictEqual(r.report.changed, { frequencyClass: 5, frequency: 5, control: 5, necessity: 5 });
  });
  t("the library is read by the AI counterparty, not the display name that carries the bank's words", () => {
    const r = run([row("Payment Gateway Netflix", "2026-08-10", 499, { aiKey: "NETFLIX", aiMerchant: "NETFLIX" })]).transactions[0];
    assert.deepStrictEqual([r.necessity, r.frequencyClass], ["Lifestyle", "Recurring"]);
    const plain = run([row("Payment Gateway Netflix", "2026-08-10", 499)]).transactions[0]; // no AI name: the display name is read, as before
    assert.strictEqual(plain.necessity, "Lifestyle");
    const other = run([row("Netflix Store", "2026-08-10", 499, { aiKey: "SOME SCHOOL TRUST", aiMerchant: "SOME SCHOOL TRUST" })]).transactions[0];
    assert.strictEqual(other.necessity, undefined);
  });
  t("a pile of payments under Rs 100 is never a commitment, however regular (bank charges)", () => {
    const r = run(monthly("Bank Charge", { frequencyClass: "Recurring", frequency: "Monthly" }, 5));
    assert.ok(r.transactions.every((x) => x.frequencyClass === "Irregular"));
    const big = run(monthly("Bank Charge", {}, 100));
    assert.ok(big.transactions.every((x) => x.frequencyClass === "Recurring"));
  });
  t("library prior: the entry that reads the name, the group when 60% agree, else none", () => {
    assert.strictEqual(libraryPrior(entries, "Netflix Com", null).frequencyClass, "Recurring");
    assert.strictEqual(libraryPrior(entries, "Unknown", "Streaming").frequencyClass, "Recurring");
    assert.strictEqual(libraryPrior(entries, "Unknown", "Nothing"), null);
  });
  for (const [name, f] of todo) { try { await f(); pass++; } catch (e) { console.error("FAIL: " + name + "\n  " + (e && e.message)); process.exitCode = 1; } }
  console.log("effectiveLabels.test.cjs: " + pass + "/" + todo.length + " ok");
})();
