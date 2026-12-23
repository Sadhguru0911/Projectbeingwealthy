// Version 2 step V5.3b.5 (backlog 506): the merchant library as rules, in a real browser on a fresh book.
//  - the first payment a library entry files makes one rule (library id, library version, one-way direction), and filing itself does not change;
//  - nothing is made for the legal name RELIANCE RETAIL, a bare two-letter name (VI), or a credit at a broker (the library marks it Low);
//  - the Rules tab says "library"; changing a library rule marks it "edited by you" and the editor says a library correction is only offered as a card;
//  - a second statement adds no second rule and does not overwrite the one the person changed;
//  - an older library version's rule is never rewritten on open: the library's correction is a card (accept or skip); a rule the person changed is not offered one.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 900)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], lastKnownBalance: 1000, balanceHistory: [] }],
    transactions: [{ id: "t1", date: "2026-09-01", description: "Swiggy", merchant: "Swiggy", amount: 250, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Food" }], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, seed);
  const store = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
  await p.goto(file); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  async function importCsv(csv) {
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(600);
    await p.selectOption("select >> nth=0", { label: "Alpha Bank (Alpha Institution)" }, { timeout: 4000 });
    await p.setInputFiles('input[accept=".csv"]', path.join(__dirname, csv)); await p.waitForTimeout(900);
    await p.click('button:has-text("Import transactions")'); await p.waitForTimeout(1800);
  }
  await importCsv("fixtures-library-statement.csv");
  let s = await store(); const libRules = () => (s.rules || []).filter((r) => r.libraryId);
  const rowOf = (needle) => (s.transactions || []).find((t) => t.description.includes(needle)) || {};
  ok("the statement is in", (s.transactions || []).length === 7, (s.transactions || []).length);
  const ajio = libRules().find((r) => r.pattern === "ajio"), smart = libRules().find((r) => r.pattern === "reliance smart");
  ok("Ajio made one library rule: contains, from the library, version 6, one way (debit), learned tier", !!ajio && ajio.matchMode === "contains" && ajio.source === "learned" && ajio.libraryVersion === 6 && ajio.direction === "debit" && /^lib_ajio/.test(ajio.libraryId), s.rules);
  ok("two Ajio payments made one rule, not two", libRules().filter((r) => r.pattern === "ajio").length === 1);
  ok("Reliance Smart made one", !!smart && smart.group === "Grocery", smart);
  ok("RELIANCE RETAIL made no rule, a bare two-letter name (VI) made none, a credit at a broker made none", !libRules().some((r) => /retail|^vi$|zerodha/.test(r.pattern)) && libRules().length === 2, libRules().map((r) => r.pattern));
  ok("the rows are filed as the library says, as before", rowOf("AJIO").category === "Expense" && rowOf("RELIANCE SMART").category === "Expense" && rowOf("ZERODHA").category === "Income", [rowOf("AJIO").category, rowOf("RELIANCE SMART").category, rowOf("ZERODHA").category]);

  await p.click('button:has-text("Rules")'); await p.waitForTimeout(700);
  { const T = await nav.allText(p); ok("the Rules tab shows where the rule comes from: library", /ajio/i.test(T) && (await p.$$eval('[data-testid="rule-source"]', (x) => x.map((e) => e.textContent.trim()))).filter((x) => /^library$/i.test(x)).length === 2, T.slice(0, 300)); }
  ok("nothing is marked edited yet", (await p.$$('[data-testid="rule-edited"]')).length === 0);

  // change the Ajio rule: a different group from what the library says (Household / Personal is no longer asked, backlog 587)
  const row = p.locator("tr", { hasText: "ajio" }).first(); await row.locator('[data-testid="edit-rule"]').click(); await p.waitForTimeout(500);
  ok("the editor says it is a library rule, now the person's, and a library correction is only offered as a card", /From the merchant library\. It is your rule now; a library correction is only offered as a card\./.test(await p.locator('[data-testid="rule-library-note"]').innerText().catch(() => "")));
  // 1. saving without a change does not make it the person's
  await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(800);
  s = await store(); { const a = libRules().find((r) => r.pattern === "ajio"); ok("saving a library rule without changing anything leaves it a library rule: not edited, same rank", a && !a.editedByYou && a.priority === ajio.priority, a); }
  await p.locator("tr", { hasText: "ajio" }).first().locator('[data-testid="edit-rule"]').click(); await p.waitForTimeout(500);
  const other = ajio.group === "Gifts" ? "Shopping" : "Gifts";
  await p.fill('[aria-label="Group"]', other); await p.waitForTimeout(400);
  await p.click('[data-testid="rule-save"]'); await p.waitForTimeout(900);
  s = await store(); const ajio2 = libRules().find((r) => r.pattern === "ajio");
  ok("the changed library rule is marked edited by you, and keeps its library id and version", !!ajio2 && ajio2.editedByYou === true && ajio2.group === other && ajio2.libraryId === ajio.libraryId && ajio2.libraryVersion === 6, ajio2);
  ok("the Rules tab shows edited by you", (await p.$$('[data-testid="rule-edited"]')).length === 1);
  await p.locator("tr", { hasText: "ajio" }).first().locator('[data-testid="edit-rule"]').click(); await p.waitForTimeout(500);
  ok("a changed library rule's editor note says library corrections are not offered for it", /changed by you: library corrections are not offered for it\./.test(await p.locator('[data-testid="rule-library-note"]').innerText().catch(() => "")));
  await p.click('button:has-text("Cancel")'); await p.waitForTimeout(400);

  await importCsv("fixtures-library-statement2.csv");
  await p.waitForTimeout(600); s = await store();
  ok("a second statement adds no second rule for the same entries", libRules().length === 2, libRules().map((r) => r.id));
  const ajio3 = libRules().find((r) => r.pattern === "ajio");
  ok("and the rule the person changed is exactly as they left it", ajio3.editedByYou === true && ajio3.group === other, ajio3);

  await ctx.close();

  // an older library version, on a book that already holds the rules (backlog 620 step 5, 622): a library rule is the person's, so the library's correction is a card they accept or skip; nothing is rewritten on open
  const base = { source: "learned", matchMode: "contains", purpose: "Personal", libraryVersion: 4, direction: "debit", category: "Expense", priority: 15, frequencyClass: null, frequency: null, control: null };
  const aged = { ...seed, transactions: [{ id: "a1", date: "2026-10-02", description: "UPI-RELIANCE SMART-relsmart@icici-1", merchant: "Reliance Smart", aiKey: "RELIANCE SMART", amount: 300, accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Household" }],
    rules: [{ ...base, id: "rule_lib_smart", pattern: "reliance smart", subCategory: "Personal", group: "Other", libraryId: smart.libraryId },
            { ...base, id: "rule_lib_ajio", pattern: "ajio", subCategory: "Household", group: "Other", libraryId: ajio.libraryId, editedByYou: true }] };
  async function agedBook(answerTestId, label) {
    const ctx2 = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const q = await ctx2.newPage(); nav.install(q);
    q.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx2.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, aged);
    await q.goto(file); await q.waitForTimeout(2500); await q.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    const st = () => q.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null")); const by = (s2, id) => (s2.rules || []).find((r) => r.id === id) || {};
    let s2 = await st();
    ok(label + ": on open nothing is rewritten: the rule stays on its old version and filing, and no toast says the library was updated", by(s2, "rule_lib_smart").libraryVersion === 4 && by(s2, "rule_lib_smart").group === "Other" && !/merchant library was updated/.test(await q.innerText("body")), by(s2, "rule_lib_smart"));
    await q.click("text=Act", { timeout: 2000 }).catch(() => {}); await q.waitForTimeout(600); // the Sorting card is on Home's Act tab
    ok(label + ": Home says one library correction is waiting (the rule you changed is not offered one)", (await q.locator('[data-testid="home-libchange"]').innerText().catch(() => "")).startsWith("1 library correction"), await q.locator('[data-testid="home-libchange"]').count());
    await q.click('[data-testid="home-libchange"] button'); await q.waitForTimeout(700);
    const ask = await q.locator('[data-testid="libchange-ask"]').innerText().catch(() => ""), why = await q.locator('[data-testid="libchange-why"]').innerText().catch(() => "");
    ok(label + ": the card names the merchant and says what changes, from and to, and that the rule is yours", /files .* differently/.test(ask) && /\u2192/.test(why) && /Spending group: Other/.test(why) && /yours/.test(why), [ask, why]);
    await q.click('[data-testid="' + answerTestId + '"]'); await q.waitForTimeout(1200);
    s2 = await st();
    ok(label + ": the person who changed the other rule has it exactly as they left it", by(s2, "rule_lib_ajio").libraryVersion === 4 && by(s2, "rule_lib_ajio").group === "Other" && by(s2, "rule_lib_ajio").editedByYou === true, by(s2, "rule_lib_ajio"));
    const out = by(s2, "rule_lib_smart"); await ctx2.close(); return out;
  }
  { const r = await agedBook("libchange-yes", "Yes");
    ok("Yes: the rule takes what the library says now, and the new version, and is not marked edited by you", r.libraryVersion === 6 && r.group === smart.group && r.subCategory === smart.subCategory && !r.editedByYou, r); }
  { const r = await agedBook("libchange-no", "No");
    ok("No: the rule keeps its filing, takes the new version (so it is not asked again), and is not marked edited", r.libraryVersion === 6 && r.group === "Other" && !r.editedByYou, r); }
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
