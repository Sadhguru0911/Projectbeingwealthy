// Version 5.3e (backlog 580 and 581): the library review card shows what already decides the rows, and Confirm does not make a second rule.
// Checked in a real browser:
//  - payments you filed by hand keep how you filed them when you Confirm; the card says how many;
//  - rows that follow a rule covering only this payee ("excitel" for "Excitel Broadband"): the card says so and Confirm changes that rule, no second rule;
//  - rows that follow a broader rule that also files another payee: the card says so, Confirm adds a rule for this name only and leaves the broader rule alone;
//  - Group is on the card (starting at the group the payee is in now); choosing a new group files the merchant there and writes it on the payee's rule.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const base = { labelSource: "engine", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", direction: "debit", accountId: "acc1", importBatchId: "b1", aiRegime: true, category: "Expense" };
  const tx = (id, n, key, name, amount, sub) => ({ id, date: ago(n), description: `UPI/${id}/ ${key} /x@y/1/`, merchant: name, aiKey: key, aiMerchant: key, amount, subCategory: sub, ...base });
  const mk = (rows, links) => ({ accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(60), periodEnd: ago(1), transactionCount: rows.length }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(60) }],
    transactions: rows, rules: [], merchantAliases: [{ id: "mg1", canonical: "Mobile", type: "category", variants: ["Vi"] }, { id: "mg2", canonical: "Broadband", type: "category", variants: ["Excitel Broadband"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"], ...(links ? { merchantLinks: links } : {}) });
  
  async function open(browser, data) {
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    p._seed = JSON.stringify(data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p.waitForTimeout(1000);
    return { ctx, p };
  }
  const store = (p) => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData") || "null"));
  const row = (s, id) => s.transactions.find((t) => t.id === id) || {};
  const LOST = "reload lost storage";
  // In this test environment a page reload sometimes starts with empty storage and the test seed is written again (seen on other reload tests too); that says nothing about the app, so the section is run again.
  const reload = async (p) => { const before = await p.evaluate(() => localStorage.getItem("being-wealthy:appData")); await p.reload(); const after = await p.evaluate(() => localStorage.getItem("being-wealthy:appData")); if (before !== after && after === p._seed) throw new Error(LOST); await p.waitForTimeout(3000); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {}); await p.waitForTimeout(800); };
  async function section(name, fn) {
    for (let k = 1; k <= 4; k++) {
      const failBefore = fail;
      try { await fn(); return; } catch (e) { if (e.message !== LOST) throw e; fail = failBefore; console.log("NOTE: " + name + ": the reload lost storage in this environment, run again (" + k + ")"); }
    }
    fail++; console.log("FAIL: " + name + ": the reload lost storage on every try");
  }

  const rows = () => [tx("e1", 40, "EXCITEL BROADBAND", "Excitel Broadband", 799, "Personal"), tx("e2", 10, "EXCITEL BROADBAND", "Excitel Broadband", 799, "Personal")].map((t) => ({ ...t, necessity: "Lifestyle", frequencyClass: "Irregular", control: "Flexible" }));

  const ruleOf = (s) => (s.rules || []).filter((r) => r.pattern === "excitel broadband");
  const rule1 = { id: "r1", pattern: "excitel", matchType: "contains", category: "Expense", subCategory: "Personal", necessity: "Lifestyle", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", source: "learned", priority: 20 };
  const fit = (t) => ({ ...t, necessity: "Lifestyle", frequencyClass: "Irregular", control: "Flexible", matchedRuleId: "r1" });
  const rowsA = () => [{ ...fit(tx("e1", 40, "EXCITEL BROADBAND", "Excitel Broadband", 799, "Personal")), handEdited: true }, fit(tx("e2", 10, "EXCITEL BROADBAND", "Excitel Broadband", 799, "Personal"))];
  const withRules = (d, rls) => ({ ...d, rules: rls });
  await section("own rule and hand-edited row", async () => { const { ctx, p } = await open(b, withRules(mk(rowsA()), [rule1])); try {
    await p.click('[data-testid="home-libreview"] button'); await p.waitForTimeout(900);
    const notes = await p.$$eval('[data-testid="libreview-note"]', (els) => els.map((e) => e.textContent));
    ok("the card says one payment is filed by you and stays as filed", notes.some((x) => /1 of these payment is filed by you .*Confirm leaves it as you filed/.test(x)), notes);
    ok("it says the rows follow your rule covering only this name", notes.some((x) => /follow your rule .excitel., which covers only this name/.test(x)), notes);
    ok("Group starts at the group the payee is in now", (await p.inputValue('[data-testid="libreview-group"]')) === "Broadband");
    await p.click('[data-testid="libreview-confirm"]'); await p.waitForTimeout(1500);
    const s = await store(p);
    ok("the hand-filed row keeps its filing", row(s, "e1").necessity === "Lifestyle" && row(s, "e1").frequencyClass === "Irregular", row(s, "e1"));
    ok("the other row takes the answer", row(s, "e2").necessity === "Necessary" && row(s, "e2").frequencyClass === "Recurring", row(s, "e2"));
    const rs = (s.rules || []).filter((r) => /excitel/.test(r.pattern));
    ok("one rule only: the existing one, now edited by you", rs.length === 1 && rs[0].id === "r1" && rs[0].editedByYou === true && rs[0].necessity === "Necessary", s.rules);
    ok("the group is unchanged", JSON.stringify(s.merchantAliases.find((g) => g.canonical === "Broadband").variants) === JSON.stringify(["Excitel Broadband"]) && !rs[0].group, rs[0]);
    } finally { await ctx.close(); } });
  const rowsB = () => [fit(tx("e1", 40, "EXCITEL BROADBAND", "Excitel Broadband", 799, "Personal")), fit(tx("e2", 10, "EXCITEL BROADBAND", "Excitel Broadband", 799, "Personal")), fit(tx("e3", 5, "EXCITEL FIBRE", "Excitel Fibre", 100, "Personal"))];
  await section("broader rule", async () => { const { ctx, p } = await open(b, withRules(mk(rowsB()), [rule1])); try {
    await p.click('[data-testid="home-libreview"] button'); await p.waitForTimeout(900);
    ok("the first card is Excitel broadband", /Excitel broadband/i.test(await p.textContent('[data-testid="libreview-ask"]')), await p.textContent('[data-testid="libreview-ask"]'));
    const notes = await p.$$eval('[data-testid="libreview-note"]', (els) => els.map((e) => e.textContent));
    ok("it says the broader rule also files another payment and Confirm adds a rule for this name only", notes.some((x) => /broader rule .excitel., which also files 1 other payment\. Confirm adds a rule for this name only/.test(x)), notes);
    await p.click('[data-testid="libreview-confirm"]'); await p.waitForTimeout(1500);
    const s = await store(p), old = (s.rules || []).find((r) => r.id === "r1"), mine = (s.rules || []).filter((r) => r.pattern === "excitel broadband");
    ok("the broader rule is untouched", !!old && !old.editedByYou && old.necessity === "Lifestyle", old);
    ok("a rule for this name only was added, yours", mine.length === 1 && mine[0].editedByYou === true && mine[0].priority >= 1000, s.rules);
    ok("the other payee's row is not changed", row(s, "e3").necessity === "Lifestyle" && !row(s, "e3").handEdited, row(s, "e3"));
    } finally { await ctx.close(); } });
  await section("group", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    await p.click('[data-testid="home-libreview"] button'); await p.waitForTimeout(900);
    ok("Group starts at Broadband", (await p.inputValue('[data-testid="libreview-group"]')) === "Broadband");
    await p.selectOption('[data-testid="libreview-group"]', "__new__");
    await p.fill('[data-testid="libreview-group-new"]', "Internet bills");
    await p.click('[data-testid="libreview-confirm"]'); await p.waitForTimeout(1500);
    const s = await store(p), g = (n) => (s.merchantAliases.find((x) => x.canonical === n) || { variants: [] }).variants;
    ok("the merchant is filed in the new group and left the old one", g("Internet bills").includes("Excitel Broadband") && !g("Broadband").includes("Excitel Broadband"), s.merchantAliases);
    ok("the payee's rule holds the group", ruleOf(s).length === 1 && ruleOf(s)[0].group === "Internet bills", s.rules);
    } finally { await ctx.close(); } });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
