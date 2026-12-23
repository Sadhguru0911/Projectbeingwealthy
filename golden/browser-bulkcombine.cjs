// Version 5 step V5.3d (backlog 521): "Same merchant" on the Review bulk bar. Check two merchants in Review, By merchant, and the bar offers Same merchant:
// the checked names become one merchant group (Level 1), nothing is filed or grouped as a spending group, and the answer is kept after a reload.
//  - In this environment a reload sometimes starts with empty storage and the test seed is written again; a section that meets that is run again (up to four times).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const base = { frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", direction: "debit", accountId: "acc1", importBatchId: "b1", aiRegime: true, category: "Expense" };
  const tx = (id, n, key, name, amount, sub) => ({ id, date: ago(n), description: `UPI/${id}/ ${key} /x@y/1/`, merchant: name, aiKey: key, aiMerchant: key, amount, subCategory: sub, ...base });
  const mk = (rows, links) => ({ accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(60), periodEnd: ago(1), transactionCount: rows.length }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(60) }],
    transactions: rows, rules: [], merchantAliases: [{ id: "mg1", canonical: "Rides", type: "category", variants: ["Rapido", "Roppen Transportation Services"] }, { id: "mg2", canonical: "Food", type: "category", variants: ["Swiggy"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"], ...(links ? { merchantLinks: links } : {}) });
  const bare = (r) => { const { category, subCategory, frequencyClass, control, purpose, labelSource, ...rest } = r; return rest; }; // not filed yet: they wait in Review, By merchant
  const rows = () => [tx("r1", 40, "RAPIDO", "Rapido", 100, "Transport"), tx("r2", 30, "RAPIDO", "Rapido", 120, "Transport"), tx("r3", 20, "ROPPEN TRANSPORTATION SERVICES", "Roppen Transportation Services", 90, "Household"),
    tx("x1", 5, "SWIGGY", "Swiggy", 300, "Eating Out")].map(bare);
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

  await section("bulk", async () => { const { ctx, p } = await open(b, { ...mk(rows()), merchantAliases: [{ id: "mg2", canonical: "Food", type: "category", variants: ["Swiggy"] }] }); try {
    await p.click('button:has-text("Review")'); await p.waitForTimeout(900);
    await p.click('text=Open the full Review table instead').catch(() => {}); await p.waitForTimeout(800);
    await p.click('button:has-text("By merchant")').catch(() => {}); await p.waitForTimeout(500);
    ok("the merchants wait in Review", (await p.$$('[aria-label="Select Rapido"]')).length === 1, (await nav.allText(p)).slice(180, 900));
    await p.check('[aria-label="Select Rapido"]'); await p.waitForTimeout(300);
    ok("with one checked the bar is not offered the combine", (await p.$$('[data-testid="bulk-combine"]')).length === 0 || await p.isDisabled('[data-testid="bulk-combine"]'));
    await p.check('[aria-label="Select Roppen Transportation Services"]'); await p.waitForTimeout(500);
    ok("with two checked, Same merchant is offered", await p.isEnabled('[data-testid="bulk-combine"]'));
    await p.click('[data-testid="bulk-combine"]'); await p.waitForTimeout(1200);
    let s = await store(p); const g = (s.merchantLinks || {}).groups || [];
    ok("the two names are one merchant group", g.length === 1 && g[0].members.length === 2 && g[0].members.includes("Rapido") && g[0].members.includes("Roppen Transportation Services"), s.merchantLinks);
    ok("nothing is filed and no spending group is made", !row(s, "r1").category && s.merchantAliases.length === 1, [row(s, "r1").category, s.merchantAliases.length]);
    ok("the rows carry the group id", ["r1", "r2", "r3"].every((id) => row(s, id).merchantGroupId === g[0].id));
    await reload(p);
    s = await store(p); ok("after a reload the group is still there", ((s.merchantLinks || {}).groups || []).length === 1);
    } finally { await ctx.close(); } });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
