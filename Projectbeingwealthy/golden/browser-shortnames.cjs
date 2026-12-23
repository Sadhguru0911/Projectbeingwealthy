// Version 5 step V5.3d.1 (backlog 513): the two-letter name card. A payment the library files by a bare two-letter name (VI) makes no rule until the person confirms it.
// Checked in a real browser:
//  - two VI payments make one card "Is VI Vi (Vodafone Idea)?" (Home says "1 short merchant name to confirm"); a longer name does not;
//  - Yes makes the library rule for that exact name (contains, learned, library id, not edited by you), the rows follow it, the answer is kept, the card does not return after a reload;
//  - No makes no rule, keeps the library's label on the rows, and the card does not return after a reload.
//  - In this environment a reload sometimes starts with empty storage and the test seed is written again; a section that meets that is run again (up to four times).
// (the lines below are the shared set-up of browser-mergecards.cjs)
// Checked in a real browser (merge cards):
//  - two names that read as one entry of the merchant library make one card in the review deck; Home says so, and it is not counted as something to finish;
//  - the card shows both names with their payments, the reason, a name to check, and, because the two are filed differently, a "File all as" choice;
//  - "Yes, same" makes one group (rows carry its id), files all the rows the chosen way, and is kept after a reload; the card is gone;
//  - "No, different" is remembered (the card does not return after a reload); "Later" hides the card (until the names get a new payment: unit test).
//  - In this environment a reload sometimes starts with empty storage and the test seed is written again; a section that meets that is run again (up to four times).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const base = { labelSource: "engine", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", necessity: "Lifestyle", direction: "debit", accountId: "acc1", importBatchId: "b1", aiRegime: true, category: "Expense" };
  const tx = (id, n, key, name, amount, sub) => ({ id, date: ago(n), description: `UPI/${id}/ ${key} /x@y/1/`, merchant: name, aiKey: key, aiMerchant: key, amount, subCategory: sub, ...base });
  const mk = (rows, links) => ({ accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(60), periodEnd: ago(1), transactionCount: rows.length }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(60) }],
    transactions: rows, rules: [], merchantAliases: [{ id: "mg1", canonical: "Mobile", type: "category", variants: ["Vi"] }, { id: "mg2", canonical: "Food", type: "category", variants: ["Bhojan House"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"], ...(links ? { merchantLinks: links } : {}) });
  // The ordinary-length merchant is one the library does not know. Swiggy is in it, and since the library cards (backlog 579) a library card comes before the short-name card (backlog 676).
  const rows = () => [tx("v1", 40, "VI", "Vi", 299, "Personal"), tx("v2", 10, "VI", "Vi", 299, "Personal"), tx("x1", 5, "BHOJAN HOUSE", "Bhojan House", 300, "Eating Out")];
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

  const ruleOf = (s) => (s.rules || []).filter((r) => r.pattern === "vi");
  // 1. yes
  await section("yes", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    let T = await nav.allText(p);
    ok("Home says one short name is to be confirmed", /1 short merchant name to confirm/.test(T), T.slice(0, 300));
    ok("and the merchants to finish are not counted for it", !/Finish sorting/.test(T));
    ok("no rule exists for it yet", ruleOf(await store(p)).length === 0);
    await p.click('[data-testid="home-short"] button'); await p.waitForTimeout(900);
    ok("the card asks whether VI is Vodafone Idea", /Is .VI. Vi \(Vodafone Idea\)\?/.test(await p.textContent('[data-testid="short-ask"]')), await p.textContent('[data-testid="short-ask"]'));
    T = await nav.allText(p); ok("it says why and shows the two payments", /easy to hit by accident/.test(T) && /2 payments/.test(T));
    await p.click('[data-testid="short-yes"]'); await p.waitForTimeout(1500);
    let s = await store(p); const r = ruleOf(s)[0];
    ok("the library rule is made for that exact name", !!r && r.matchMode === "equals" && r.source === "learned" && /^lib_vi/.test(r.libraryId || "") && r.category === "Expense" && r.subCategory === "Personal" && !r.editedByYou, s.rules);
    ok("the rows follow it and keep their filing", ["v1", "v2"].every((id) => row(s, id).matchedRuleId === (r || {}).id && row(s, id).subCategory === "Personal"), ["v1", "v2"].map((id) => [row(s, id).matchedRuleId, row(s, id).subCategory]));
    ok("the answer is kept", (s.merchantLinks.shortNames || {})[Object.keys(s.merchantLinks.shortNames || {})[0]] === "yes", s.merchantLinks);
    await reload(p);
    s = await store(p); T = await nav.allText(p);
    ok("after a reload the rule is still there and one", ruleOf(s).length === 1);
    ok("and the card does not come back", !/short merchant name/.test(T));
    } finally { await ctx.close(); } });
  // 2. no
  await section("no", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    await p.click('[data-testid="home-short"] button'); await p.waitForTimeout(900);
    await p.click('[data-testid="short-no"]'); await p.waitForTimeout(1500);
    let s = await store(p);
    ok("no makes no rule, keeps the library's label, and is kept", ruleOf(s).length === 0 && row(s, "v1").subCategory === "Personal" && Object.values(s.merchantLinks.shortNames || {}).join() === "no", s.merchantLinks);
    await reload(p);
    const T = await nav.allText(p); ok("the card does not come back after a reload", !/short merchant name/.test(T));
    s = await store(p); ok("and still no rule", ruleOf(s).length === 0);
    } finally { await ctx.close(); } });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
