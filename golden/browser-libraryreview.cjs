// Version 5.3e step 5b (backlog 542): the library review card. A payee the library filed with Medium confidence, which the person has not answered, gets a card on Home (and in the review deck).
// Checked in a real browser:
//  - two payments to a Medium library entry (Excitel broadband, filed here as Lifestyle / Irregular) make one card; Home says "1 merchant filed from our library to confirm"; it is not counted as something to finish;
//  - the card starts from the library's values (Necessary, Repeats on a schedule, Monthly), shows the payments, and the person can change them;
//  - Confirm (changed to Quarterly) writes the answer on the rows (hand-edited) and on a taught rule marked edited by you; the card does not come back after a reload;
//  - "Not now" writes nothing and the card is still there after a reload.
//  - In this environment a reload sometimes starts with empty storage and the test seed is written again; a section that meets that is run again (up to four times).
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
  await section("confirm", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    let T = await nav.allText(p);
    ok("Home says one merchant is filed from the library, to confirm", /1 merchant filed from our library to confirm/.test(T), T.slice(0, 300));
    ok("and the merchants to finish are not counted for it", !/Finish sorting/.test(T));
    await p.click('[data-testid="home-libreview"] button'); await p.waitForTimeout(900);
    ok("the card asks about Excitel", /Excitel/i.test(await p.textContent('[data-testid="libreview-ask"]')), await p.textContent('[data-testid="libreview-ask"]'));
    ok("it starts from the library's values", (await p.inputValue('[data-testid="libreview-necessity"]')) === "Necessary" && (await p.inputValue('[data-testid="libreview-how"]')) === "Recurring" && (await p.inputValue('[data-testid="libreview-repeats"]')) === "Monthly");
    T = await nav.allText(p); ok("it shows the two payments", /2 payments/.test(T));
    await p.selectOption('[data-testid="libreview-repeats"]', "Quarterly");
    await p.click('[data-testid="libreview-confirm"]'); await p.waitForTimeout(1500);
    let s = await store(p); const r = ruleOf(s)[0];
    ok("the rows hold the answer and are hand-edited", ["e1", "e2"].every((id) => { const t = row(s, id); return t.necessity === "Necessary" && t.frequencyClass === "Recurring" && t.frequency === "Quarterly" && t.control === "Committed" && t.handEdited === true; }), ["e1", "e2"].map((id) => row(s, id)));
    ok("a taught rule holds it, marked edited by you", !!r && r.source === "learned" && r.priority >= 1000 && r.editedByYou === true && r.necessity === "Necessary" && r.frequency === "Quarterly", s.rules);
    await reload(p);
    s = await store(p); T = await nav.allText(p);
    ok("after a reload the answer and the one rule are still there", ruleOf(s).length === 1 && row(s, "e1").frequency === "Quarterly", ruleOf(s));
    ok("and the card does not come back", !/filed from our library/.test(T));
    } finally { await ctx.close(); } });
  await section("not now", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    await p.click('[data-testid="home-libreview"] button'); await p.waitForTimeout(900);
    await p.click('[data-testid="libreview-later"]'); await p.waitForTimeout(1200);
    let s = await store(p);
    ok("Not now writes nothing", ruleOf(s).length === 0 && row(s, "e1").necessity === "Lifestyle" && !row(s, "e1").handEdited, row(s, "e1"));
    await reload(p);
    const T = await nav.allText(p); ok("the card is still there after a reload", /1 merchant filed from our library to confirm/.test(T), T.slice(0, 300));
    } finally { await ctx.close(); } });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
