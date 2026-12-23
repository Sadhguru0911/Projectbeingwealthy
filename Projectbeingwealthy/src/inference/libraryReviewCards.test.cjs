// V5.3e step 5b (backlog 542): the review card for Medium and Low library matches. Run: node src/inference/libraryReviewCards.test.cjs
(async () => {
  const assert = require("assert");
  const { buildLibraryReviewCards, libraryReviewDeckCards, answerLibraryReview, fileMerchantGroup } = await import("./libraryReviewCards.js");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const E = (merchant, patterns, group, necessity, conf, extra) => ({ merchant, patterns, category: "Expense", group, necessity, classificationConfidence: conf, ...(extra || {}) });
  const entries = [E("Uber", ["UBER"], "Transport", "Necessary", "Medium", { frequencyClass: "Irregular" }), E("Delhivery", ["DELHIVERY"], null, "Lifestyle", "Low", { frequencyClass: "Irregular" }), E("Airtel", ["AIRTEL"], "Mobile", "Necessary", "High", { frequencyClass: "Recurring", frequency: "Monthly" }), E("Charges", ["CHRG"], "Bank Charges", "Necessary", "Medium", { frequencyClass: "Recurring", frequency: "Monthly" })];
  let n = 0;
  const row = (name, date, amount, extra) => ({ id: ++n, accountId: "a1", date, description: name, merchant: name, aiKey: name.toUpperCase(), amount, direction: "debit", category: "Expense", labelSource: "engine", ...(extra || {}) });
  const run = (rows, rules = []) => buildLibraryReviewCards({ transactions: rows, accounts: [{ id: "a1", type: "bank" }], rules, entries });

  t("Medium and Low matches get a card; High does not; Medium is applied and marked, Low is held back", () => {
    const r = run([row("Uber", "2026-08-01", 200, { frequencyClass: "Irregular" }), row("Delhivery", "2026-08-02", 90), row("Airtel", "2026-08-03", 499)]);
    assert.deepStrictEqual(r.cards.map((c) => [c.entry, c.confidence, c.status]), [["Uber", "Medium", "applied, to confirm"], ["Delhivery", "Low", "held back until confirmed"]]);
    assert.deepStrictEqual([r.counts.Medium.payees, r.counts.Low.payees, r.counts.Medium.rows], [1, 1, 1]);
  });
  t("the card holds every field the library fills, the library's value beside what the rows hold, and says where they differ", () => {
    const r = run([row("Chrg On", "2026-08-01", 5, { frequencyClass: "Irregular", purpose: "Personal" })], []);
    const c = r.cards[0], f = Object.fromEntries(c.fields.map((x) => [x.field, x]));
    assert.deepStrictEqual(c.fields.map((x) => x.field), ["Category", "Group", "Necessary / Lifestyle", "How often", "Repeats every", "Personal or business"]);
    assert.deepStrictEqual([f["How often"].library, f["How often"].now, f["How often"].differs], ["Recurring", "Irregular", true]);
    assert.deepStrictEqual([f["Repeats every"].library, f["Personal or business"].library, f["Personal or business"].now], ["Monthly", null, "Personal"]);
    assert.deepStrictEqual(c.differs, ["How often"]);
  });
  t("a payee the person answered (a typed or taught rule, or most rows edited by hand) gets no card", () => {
    const rule = { id: "r1", pattern: "uber", source: "learned", priority: 1006 };
    assert.strictEqual(run([row("Uber", "2026-08-01", 200, { matchedRuleId: "r1" })], [rule]).cards.length, 0);
    assert.strictEqual(run([row("Uber", "2026-08-01", 200, { handEdited: true }), row("Uber", "2026-08-09", 150, { handEdited: true }), row("Uber", "2026-08-12", 150)]).cards.length, 0);
    assert.strictEqual(run([row("Uber", "2026-08-01", 200, { matchedRuleId: "r2" })], [{ id: "r2", pattern: "uber", source: "learned", priority: 20 }]).cards.length, 1);
    assert.strictEqual(run([row("Uber", "2026-08-01", 200, { matchedRuleId: "r2" })], [{ id: "r2", pattern: "uber", source: "learned", priority: 20, editedByYou: true }]).cards.length, 0, "a rule the person edited is an answer (backlog 570)");
  });
  t("Income, Investment and a card's own side of a bill payment get no card; the most material card comes first; the input is not changed", () => {
    const rows = [row("Uber", "2026-08-01", 50), row("Delhivery", "2026-08-02", 9000), row("Uber", "2026-08-03", 70, { category: "Income" }), row("Uber", "2026-08-04", 70, { category: "Transfer", accountId: "c1" })];
    const before = JSON.stringify(rows);
    const r = buildLibraryReviewCards({ transactions: rows, accounts: [{ id: "a1", type: "bank" }, { id: "c1", type: "creditCard" }], rules: [], entries });
    assert.deepStrictEqual(r.cards.map((c) => [c.entry, c.rupees]), [["Delhivery", 9000], ["Uber", 50]]);
    assert.strictEqual(JSON.stringify(rows), before);
  });
  const deps = { title: (x) => x.charAt(0) + x.slice(1).toLowerCase(), fmtDate: (d) => d, fmtMoney: (n) => "Rs " + n };
  const deckOf = (rows, rules = []) => libraryReviewDeckCards(run(rows, rules), rows, deps);
  t("the deck card asks to confirm (Medium) or says it is not sure (Low), starts from the library's values and carries the rows", () => {
    const rows = [row("Uber", "2026-08-01", 200), row("Delhivery", "2026-08-02", 90), row("Charges", "2026-08-03", 5)];
    const [d1, d2] = deckOf([row("Uber", "2026-08-01", 200), row("Delhivery", "2026-08-02", 90)]);
    assert.deepStrictEqual([d1.libraryReview, d1.low, d1.fields, d1.txnIds.length, d1.choices], [true, false, { necessity: "Necessary", howOften: "Irregular", repeats: null, group: "Transport" }, 1, ["Confirm", "Not now"]]);
    assert.deepStrictEqual([d2.low, d2.fields.necessity], [true, "Lifestyle"]);
    assert.ok(/not sure/i.test(d2.ask) && !/not sure/i.test(d1.ask));
    assert.strictEqual(deckOf([row("Chrg On", "2026-08-01", 5)])[0].fields.repeats, "Monthly");
    assert.strictEqual(rows.length, 3);
  });
  t("answering marks the rows hand-edited with the answer, makes a taught rule for the payee marked edited by you, and the card is gone", () => {
    const rows = [row("Uber", "2026-08-01", 200, { necessity: "Lifestyle", control: "Flexible", frequencyClass: "Irregular" }), row("Uber", "2026-08-09", 150), row("Netflix", "2026-08-10", 499)];
    const [card] = deckOf(rows);
    const out = answerLibraryReview({ transactions: rows, rules: [], card, fields: { necessity: "Necessary", howOften: "Recurring", repeats: "Quarterly" }, opts: { newId: () => "rule_new", matchFields: () => ({ matchType: "contains" }) } });
    const u = out.transactions.filter((x) => x.merchant === "Uber");
    assert.ok(u.every((x) => x.necessity === "Necessary" && x.frequencyClass === "Recurring" && x.frequency === "Quarterly" && x.control === "Committed" && x.handEdited === true));
    assert.strictEqual(out.transactions.find((x) => x.merchant === "Netflix").handEdited, undefined);
    const r = out.rules[0];
    assert.deepStrictEqual([out.rules.length, r.pattern, r.source, r.priority >= 1000, r.editedByYou, r.necessity, r.frequency, r.control, r.matchType], [1, "uber", "learned", true, true, "Necessary", "Quarterly", "Committed", "contains"]);
    assert.strictEqual(buildLibraryReviewCards({ transactions: out.transactions, accounts: [{ id: "a1", type: "bank" }], rules: out.rules, entries }).cards.length, 0, "answered: no card again");
  });
  t("answering an existing rule changes that rule, not a second one; One-Time carries no control and Irregular Lifestyle is Flexible", () => {
    const rule = { id: "r9", pattern: "uber", source: "learned", priority: 20, category: "Expense", group: "Transport" };
    const rows = [row("Uber", "2026-08-01", 200, { matchedRuleId: "r9" })];
    const [card] = deckOf(rows, [rule]);
    const a = answerLibraryReview({ transactions: rows, rules: [rule], card, fields: { necessity: "Lifestyle", howOften: "One-Time" }, opts: { newId: () => "x" } });
    assert.deepStrictEqual([a.rules.length, a.rules[0].id, a.rules[0].priority, a.rules[0].control, a.rules[0].frequencyClass, a.rules[0].frequency, a.rules[0].editedByYou], [1, "r9", 20, null, "One-Time", null, true]);
    assert.deepStrictEqual([a.transactions[0].control, a.transactions[0].frequency], [null, null]);
    const b = answerLibraryReview({ transactions: rows, rules: [rule], card, fields: { necessity: "Lifestyle", howOften: "Irregular" }, opts: { newId: () => "x" } });
    assert.strictEqual(b.transactions[0].control, "Flexible");
  });
  t("cards of payees in the latest import come first, then the older unanswered ones, most material first inside each (backlog 579)", () => {
    const rows = [row("Delhivery", "2026-07-01", 9000), row("Uber", "2026-07-02", 500), row("Chrg On", "2026-08-01", 5)];
    const plain = deckOf(rows).map((c) => c.name);
    assert.deepStrictEqual(plain, ["Delhivery", "Uber", "Chrg on"]);
    const fresh = libraryReviewDeckCards(run(rows), rows, { ...deps, newIds: [rows[2].id, rows[1].id] });
    assert.deepStrictEqual(fresh.map((c) => [c.name, c.isNew]), [["Uber", true], ["Chrg on", true], ["Delhivery", false]]);
  });
  t("581: rows you filed by hand keep how you filed them when you confirm, and the card says so", () => {
    const rows = [row("Uber", "2026-08-01", 200, { handEdited: true, necessity: "Lifestyle", frequencyClass: "Irregular", control: "Flexible" }), row("Uber", "2026-08-09", 150), row("Uber", "2026-08-12", 90)];
    const [card] = deckOf(rows);
    assert.ok(card.notes.some((x) => /1 of these payments? (is|are) filed by you \(1 differs from the library\)/.test(x)), card.notes.join("|"));
    const out = answerLibraryReview({ transactions: rows, rules: [], card, fields: { necessity: "Necessary", howOften: "Irregular" }, opts: { newId: () => "r1" } });
    assert.deepStrictEqual(out.transactions.map((x) => x.necessity), ["Lifestyle", "Necessary", "Necessary"]);
    assert.strictEqual(out.rules[0].necessity, "Necessary", "the rule takes the answer, so later rows follow it");
  });
  t("581: a rule shorter than the payee that only these rows follow is updated in place", () => {
    const es = [E("Excitel", ["EXCITEL"], "Internet", "Necessary", "Medium", { frequencyClass: "Recurring", frequency: "Monthly" })];
    const rule = { id: "r7", pattern: "excitel", source: "learned", priority: 20, category: "Expense" };
    const rows = [row("Excitel Broadband", "2026-08-01", 700, { aiKey: "EXCITEL BROADBAND", matchedRuleId: "r7" }), row("Excitel Broadband", "2026-09-01", 700, { aiKey: "EXCITEL BROADBAND", matchedRuleId: "r7" })];
    const res = buildLibraryReviewCards({ transactions: rows, accounts: [], rules: [rule], entries: es });
    const [card] = libraryReviewDeckCards(res, rows, deps);
    assert.deepStrictEqual([card.ruleOwn, card.ruleId], [true, "r7"]);
    assert.ok(card.notes.some((x) => /follow your rule .excitel., which covers only this name/.test(x)), card.notes.join("|"));
    const out = answerLibraryReview({ transactions: rows, rules: [rule], card, fields: card.fields, opts: { newId: () => "new" } });
    assert.deepStrictEqual([out.rules.length, out.rules[0].id, out.rules[0].pattern, out.rules[0].editedByYou, out.updatedRuleId, out.createdRuleId], [1, "r7", "excitel", true, "r7", null]);
  });
  t("581: a broader rule that also files other payments is left alone: the card says so and Confirm adds a rule for this name only", () => {
    const es = [E("Excitel", ["EXCITEL"], "Internet", "Necessary", "Medium", { frequencyClass: "Recurring", frequency: "Monthly" })];
    const rule = { id: "r7", pattern: "excitel", source: "learned", priority: 20, category: "Expense" };
    const rows = [row("Excitel Broadband", "2026-08-01", 700, { aiKey: "EXCITEL BROADBAND", matchedRuleId: "r7" }), row("Excitel Fibre", "2026-08-02", 300, { aiKey: "EXCITEL FIBRE", matchedRuleId: "r7" })];
    const res = buildLibraryReviewCards({ transactions: rows, accounts: [], rules: [rule], entries: es });
    const card = libraryReviewDeckCards(res, rows, deps).find((c) => c.name === "Excitel broadband");
    assert.strictEqual(card.ruleOwn, false);
    assert.ok(card.notes.some((x) => /broader rule .excitel., which also files 1 other payment\. Confirm adds a rule for this name only/.test(x)), card.notes.join("|"));
    const out = answerLibraryReview({ transactions: rows, rules: [rule], card, fields: card.fields, opts: { newId: () => "new" } });
    assert.deepStrictEqual([out.rules.length, out.rules.find((r) => r.id === "r7").editedByYou, out.rules.find((r) => r.id === "new").pattern, out.createdRuleId], [2, undefined, "excitel broadband", "new"]);
  });
  t("580: the group on the card starts at the group the payee is in now (else the library's), is written to the payee's rule only when it is not the group already held, and the merchant is filed in it", () => {
    const rows = [row("Uber", "2026-08-01", 200), row("Uber", "2026-08-09", 150)];
    const withNow = libraryReviewDeckCards(run(rows), rows, { ...deps, groupNames: ["Cabs", "Transport"], currentGroup: () => "Cabs" })[0];
    assert.deepStrictEqual([withNow.fields.group, withNow.groupNow, withNow.groupOptions], ["Cabs", "Cabs", ["Cabs", "Transport"]]);
    const same = answerLibraryReview({ transactions: rows, rules: [], card: withNow, fields: withNow.fields, opts: { newId: () => "n1" } });
    assert.strictEqual(same.group, null);
    const moved = answerLibraryReview({ transactions: rows, rules: [], card: withNow, fields: { ...withNow.fields, group: "Rides" }, opts: { newId: () => "n1" } });
    assert.deepStrictEqual([moved.group, moved.rules[0].group], ["Rides", "Rides"]);
    const lib = deckOf(rows)[0];
    assert.strictEqual(lib.fields.group, "Transport", "no group yet: the library's");
    const aliases = [{ id: "g1", canonical: "Cabs", type: "category", variants: ["Uber", "Ola"] }, { id: "g2", canonical: "Same", type: "same", variants: ["Uber"] }];
    const after = fileMerchantGroup(aliases, ["Uber"], "Rides", (p) => p + "_new");
    assert.deepStrictEqual(after.map((g) => [g.canonical, g.variants.join(",")]), [["Cabs", "Ola"], ["Same", "Uber"], ["Rides", "Uber"]]);
    assert.strictEqual(fileMerchantGroup(after, ["Uber"], "rides"), after, "already there: unchanged");
    assert.strictEqual(fileMerchantGroup(after, ["Uber"], "other").find((g) => g.canonical === "Others").variants.join(), "Uber");
  });
  for (const [name, f] of todo) { try { await f(); pass++; } catch (e) { console.error("FAIL: " + name + "\n  " + (e && e.message)); process.exitCode = 1; } }
  console.log("libraryReviewCards.test.cjs: " + pass + "/" + todo.length + " ok");
})();
