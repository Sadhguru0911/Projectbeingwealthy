/** V5.3c.2 and V5.3c.3: Level 1 merchant groups and the combine cards. Run: node src/inference/merchantGroups.test.cjs */
(async () => {
  const assert = require("assert");
  const G = await import("./merchantGroups.js");
  const { callEngine } = require("../../golden/load-engine.cjs");
  let pass = 0; const todo = []; const t = (n, f) => todo.push([n, f]);
  const fmt = { fmtDate: (d) => d, fmtMoney: (n) => "₹" + n };
  const ent = (merchant, patterns) => ({ merchant, patterns, category: "Expense", sub: "Personal", classificationConfidence: "High", sign: "debit" });
  const lib = [ent("Rapido", ["RAPIDO", "ROPPEN TRANSPORT"]), ent("Local/regional grocery, kirana", ["KIRANA", "PROVISION"])];
  const findLibrary = (name) => lib.find((e) => e.patterns.some((p) => String(name).toUpperCase().includes(p))) || null;
  const core = (n) => String(n).toLowerCase().replace(/\b(ltd|limited|pvt|private|technology|technologies)\b/g, "").replace(/\s+/g, " ").trim();
  const deps = { ...fmt, findLibrary, core, title: (c) => c.replace(/\b\w/g, (x) => x.toUpperCase()), accounts: [{ id: "a1", nickname: "Home Loan" }] };
  let n = 0;
  const row = (merchant, date, amount, extra) => ({ id: "t" + ++n, merchant, description: "UPI/" + merchant, date, amount, direction: "debit", category: "Expense", subCategory: "Personal", frequencyClass: "Irregular", ...extra });
  const rows = [row("Rapido", "2026-09-01", 100), row("Rapido", "2026-09-05", 120), row("Roppen Transportation Services", "2026-09-09", 90), row("Swiggy", "2026-09-02", 300),
    row("Local Kirana One", "2026-09-03", 50), row("Local Kirana Two", "2026-09-04", 60)];

  t("two names that reach the same library entry make one card: names with counts, reason, suggested name, sample payments", () => {
    const cards = G.buildCombineCards(rows, G.emptyLinks(), deps);
    assert.strictEqual(cards.length, 1);
    const c = cards[0];
    assert.deepStrictEqual(c.names.map((x) => [x.name, x.rows]), [["Rapido", 2], ["Roppen Transportation Services", 1]]);
    assert.strictEqual(c.trigger, "library"); assert.strictEqual(c.suggestName, "Rapido"); assert.ok(/merchant library/.test(c.why));
    assert.strictEqual(c.ask, "Are these the same merchant or person?"); assert.deepStrictEqual(c.choices, ["Yes, same", "No, different", "Later"]);
    assert.strictEqual(c.samples.length, 3); assert.strictEqual(c.rowCount, 3); assert.deepStrictEqual(c.filingChoices, [], "filed the same way: nothing to choose");
  });
  t("a family entry (generic grocery, kirana) never joins names", () => {
    assert.ok(!G.buildCombineCards(rows, G.emptyLinks(), deps).some((c) => c.memberNames.some((m) => /Kirana/.test(m))));
  });
  t("names linked to the same account make a card; names that look alike make a card; a set found twice is one card with both reasons", () => {
    const r2 = [row("Home Loan EMI", "2026-09-01", 900, { linkedAccountId: "a1" }), row("HL Repayment", "2026-10-01", 900, { linkedAccountId: "a1" })];
    const c = G.buildCombineCards(r2, G.emptyLinks(), deps);
    assert.deepStrictEqual([c.length, c[0].trigger, c[0].suggestName], [1, "account", "Home Loan"]);
    const r3 = [row("Acme Technologies Ltd", "2026-09-01", 10), row("Acme Limited", "2026-09-02", 20)];
    assert.strictEqual(G.buildCombineCards(r3, G.emptyLinks(), deps)[0].trigger, "similar");
    const r4 = [row("Acme Technologies Ltd", "2026-09-01", 10, { linkedAccountId: "a1" }), row("Acme Limited", "2026-09-02", 20, { linkedAccountId: "a1" })];
    const c4 = G.buildCombineCards(r4, G.emptyLinks(), deps); assert.strictEqual(c4.length, 1); assert.ok(/Home Loan/.test(c4[0].why) && /look alike/.test(c4[0].why));
  });
  t("Yes, same: the names become one group; it is not asked again; a new name joins the group when it is combined later", () => {
    let links = G.combineNames(G.emptyLinks(), ["Rapido", "Roppen Transportation Services"], "  Rapido  rides ", "2026-11-16T00:00:00Z");
    assert.deepStrictEqual([links.groups.length, links.groups[0].name, links.groups[0].id], [1, "Rapido rides", "mg_rapido_rides"]);
    assert.strictEqual(G.buildCombineCards(rows, links, deps).length, 0);
    const more = [...rows, row("Rapido Technologies", "2026-09-20", 70)];
    const again = G.buildCombineCards(more, links, deps);
    assert.strictEqual(again.length, 1, "a third name that looks like it is asked about");
    links = G.combineNames(links, again[0].memberNames, "", "x");
    assert.strictEqual(links.groups.length, 1); assert.strictEqual(links.groups[0].members.length, 3); assert.strictEqual(links.groups[0].id, "mg_rapido_rides", "the group is the same one");
  });
  t("No, different: remembered for every pair, never asked again, and a bigger set that holds the pair is not asked either", () => {
    const links = G.keepApart(G.emptyLinks(), ["Rapido", "Roppen Transportation Services"]);
    assert.strictEqual(G.buildCombineCards(rows, links, deps).length, 0);
    assert.deepStrictEqual(links.notSame, [G.pairKey("Rapido", "Roppen Transportation Services")]);
  });
  t("Later: back only when the set has new payments", () => {
    const first = G.buildCombineCards(rows, G.emptyLinks(), deps)[0];
    const links = G.askLater(G.emptyLinks(), first.setKey, first.rowCount);
    assert.strictEqual(G.buildCombineCards(rows, links, deps).length, 0);
    assert.strictEqual(G.buildCombineCards([...rows, row("Rapido", "2026-10-01", 80)], links, deps).length, 1);
  });
  t("names filed differently: the card offers each way with its fields; filing together copies them to every row except one the person filed by hand", () => {
    const r = [row("Zerodha Broking", "2026-09-01", 500, { category: "Investment", subCategory: "Add", frequencyClass: "Recurring", frequency: "Monthly", control: null, matchedRuleId: "r1" }),
      row("Zerodha Broking", "2026-10-01", 500, { category: "Investment", subCategory: "Add", frequencyClass: "Recurring", frequency: "Monthly", matchedRuleId: "r1" }),
      row("Rainmatter Technology", "2026-09-15", 40, { matchedRuleId: "r2" }), row("Rainmatter Technology", "2026-10-15", 40, { handEdited: true })];
    const ch = G.filingChoices(r);
    assert.deepStrictEqual(ch.map((x) => [x.label, x.rows]), [["Investment / Add · Recurring", 2], ["Expense · Irregular", 2]]); // an Expense with no necessity shows no Household / Personal tag (backlog 617)
    const out = G.fileTogether(r, ["Zerodha Broking", "Rainmatter Technology"], ch[0].fields);
    assert.strictEqual(out.changed, 1, "the Rainmatter row that follows a rule changes, the hand-edited one does not");
    assert.deepStrictEqual([out.transactions[2].category, out.transactions[2].subCategory, out.transactions[2].frequencyClass, out.transactions[2].frequency], ["Investment", "Add", "Recurring", "Monthly"]);
    assert.strictEqual(out.transactions[3].category, "Expense"); assert.deepStrictEqual(out.ruleIds.sort(), ["r1", "r2"]);
    assert.strictEqual(G.fileTogether(out.transactions, ["Zerodha Broking", "Rainmatter Technology"], ch[0].fields).transactions, out.transactions, "nothing to change returns the same rows");
    assert.deepStrictEqual(G.ruleFilingFields(ch[0].fields), { category: "Investment", subCategory: "Add", frequencyClass: "Recurring", frequency: "Monthly", control: null });
  });
  t("an Expense is filed Necessary / Lifestyle: shown, told apart and copied by necessity, never by the old Household / Personal tag (backlog 617)", () => {
    const r = [row("Snabbit", "2026-01-01", 100, { subCategory: "Household", necessity: "Necessary", control: "Flexible", frequencyClass: "Irregular", matchedRuleId: "r1" }),
      row("Snabbit", "2026-01-02", 100, { subCategory: "Household", necessity: "Necessary", control: "Flexible", frequencyClass: "Irregular", matchedRuleId: "r1" }),
      row("Maestro Solutions", "2026-01-03", 50, { subCategory: "Household", necessity: "Lifestyle", control: "Flexible", frequencyClass: "Irregular", matchedRuleId: "r2" })];
    const ch = G.filingChoices(r);
    assert.deepStrictEqual(ch.map((x) => [x.label, x.rows]), [["Expense / Necessary · Irregular", 2], ["Expense / Lifestyle · Irregular", 1]], "told apart by necessity, no Household in the words");
    assert.ok(ch.every((x) => !("subCategory" in x.fields)), "the old tag is not copied for an Expense");
    assert.strictEqual(ch[0].fields.necessity, "Necessary");
    const out = G.fileTogether(r, ["Snabbit", "Maestro Solutions"], ch[0].fields);
    assert.deepStrictEqual([out.changed, out.transactions[2].necessity, out.transactions[2].subCategory], [1, "Necessary", "Household"], "necessity is filed; the hidden tag is left as it was");
    assert.deepStrictEqual(G.ruleFilingFields(ch[0].fields), { category: "Expense", necessity: "Necessary", frequencyClass: "Irregular", control: "Flexible" });
    const links = G.combineNames(G.emptyLinks(), ["Snabbit", "Maestro Solutions"], "Snabbit", "x");
    assert.strictEqual(G.groupDrift(r, links).length, 1, "Necessary against Lifestyle is drift");
    assert.deepStrictEqual(G.groupDrift(r.map((x) => ({ ...x, necessity: "Necessary" })), links), [], "the same necessity is not drift");
    assert.deepStrictEqual(G.groupDrift(r.map((x, i) => ({ ...x, necessity: "Necessary", subCategory: i ? "Personal" : "Household" })), links), [], "a different hidden tag alone is not drift");
    const inc = [row("A", "2026-01-01", 10, { category: "Income", direction: "credit", subCategory: "Salary" }), row("B", "2026-01-02", 20, { category: "Income", direction: "credit", subCategory: "Dividend" })];
    const ci = G.filingChoices(inc);
    assert.deepStrictEqual(ci.map((x) => x.label), ["Income / Salary · Irregular", "Income / Dividend · Irregular"].map((x) => x), "Sub Category 1 stays for Income");
    assert.strictEqual(ci[0].fields.subCategory, "Salary"); assert.ok(!("necessity" in ci[0].fields));
  });
  t("the link on the rows: written for a group's names, taken away when a name leaves, no change returns the same rows", () => {
    let links = G.combineNames(G.emptyLinks(), ["Rapido", "Roppen Transportation Services"], "Rapido", "x");
    const h = G.healMerchantGroupLinks(rows, links);
    assert.deepStrictEqual(h.transactions.filter((x) => x.merchantGroupId).map((x) => x.merchant), ["Rapido", "Rapido", "Roppen Transportation Services"]);
    assert.strictEqual(G.healMerchantGroupLinks(h.transactions, links).transactions, h.transactions);
    links = G.removeFromGroup(links, "mg_rapido", "Roppen Transportation Services");
    assert.strictEqual(links.groups.length, 0, "a group with one name is dropped");
    const back = G.healMerchantGroupLinks(h.transactions, links);
    assert.ok(back.transactions.every((x) => !("merchantGroupId" in x)) && back.changed === 3);
  });
  t("drift: a group whose names are filed differently is flagged, with the ways; totals per group", () => {
    const r = [row("A", "2026-01-01", 10), row("B", "2026-01-02", 20, { category: "Income", direction: "credit", subCategory: "Others" }), row("C", "2026-01-03", 5)];
    const links = G.combineNames(G.emptyLinks(), ["A", "B"], "AB", "x");
    const d = G.groupDrift(r, links);
    assert.deepStrictEqual([d.length, d[0].choices.length, d[0].group.name], [1, 2, "AB"]);
    const tot = G.merchantTotals(r, links)[0];
    assert.deepStrictEqual([tot.payments, tot.out, tot.in, tot.first, tot.last], [2, 10, 20, "2026-01-01", "2026-01-02"]);
    assert.deepStrictEqual(G.groupDrift(r.map((x) => ({ ...x, category: "Expense", subCategory: "Personal" })), links), []);
  });
  t("with the real library: Rapido and its legal name are one set", () => {
    const find = (name, dir) => callEngine("findLibraryEntry", [name, dir, true]);
    const cards = G.buildCombineCards([row("Rapido", "2026-09-01", 1, { aiKey: "RAPIDO" }), row("Roppen Transportation Services", "2026-09-02", 1, { aiKey: "ROPPEN TRANSPORTATION SERVICES" })], G.emptyLinks(), { ...deps, findLibrary: find });
    assert.strictEqual(cards.length, 1); assert.strictEqual(cards[0].trigger, "library");
  });
  t("after an import: how many more sets of names may be the same (for the note), never negative", () => {
    const old = [row("Rapido", "2026-09-01", 100)], imported = [row("Roppen Transportation Services", "2026-10-01", 90)];
    assert.strictEqual(G.newCombineSets(old, imported, G.emptyLinks(), deps), 1);
    assert.strictEqual(G.newCombineSets(old, [row("Rapido", "2026-10-02", 80)], G.emptyLinks(), deps), 0, "the same name is not a new set");
    assert.strictEqual(G.newCombineSets([...old, ...imported], [row("Rapido", "2026-10-02", 80)], G.emptyLinks(), deps), 0, "a set that was already asked about is not new");
    assert.strictEqual(G.newCombineSets(old, imported, G.keepApart(G.emptyLinks(), ["Rapido", "Roppen Transportation Services"]), deps), 0, "a pair said to be different is not suggested");
  });
  for (const [nm, f] of todo) { await f(); pass++; console.log("ok -", nm); }
  console.log(pass + " passed");
})().catch((e) => { console.error(e); process.exit(1); });
