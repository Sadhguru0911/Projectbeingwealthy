// Version 5 step V5.3c (backlog 489, 476): Level 1 merchant groups. The app asks "Are these the same merchant or person?" for names that read as one.
// Checked in a real browser:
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
  const base = { frequencyClass: "Irregular", control: "Flexible", necessity: "Lifestyle", purpose: "Personal", direction: "debit", accountId: "acc1", importBatchId: "b1", aiRegime: true, category: "Expense" };
  const tx = (id, n, key, name, amount, sub, nec) => ({ id, date: ago(n), description: `UPI/${id}/ ${key} /x@y/1/`, merchant: name, aiKey: key, aiMerchant: key, amount, subCategory: sub, ...base, ...(nec ? { necessity: nec } : {}) }); // the names differ by necessity (backlog 617)
  const mk = (rows, links) => ({ accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", importedAt: Date.now(), periodStart: ago(60), periodEnd: ago(1), transactionCount: rows.length }], lastKnownBalance: 1000, lastKnownBalanceDate: ago(1), openingBalance: 0, openingBalanceDate: ago(60) }],
    transactions: rows, rules: [], merchantAliases: [{ id: "mg1", canonical: "Rides", type: "category", variants: ["Rapido", "Roppen Transportation Services"] }, { id: "mg2", canonical: "Food", type: "category", variants: ["Swiggy"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"], ...(links ? { merchantLinks: links } : {}) });
  const rows = () => [tx("r1", 40, "RAPIDO", "Rapido", 100, "Transport"), tx("r2", 30, "RAPIDO", "Rapido", 120, "Transport"), tx("r3", 20, "ROPPEN TRANSPORTATION SERVICES", "Roppen Transportation Services", 90, "Household", "Necessary"),
    tx("x1", 5, "SWIGGY", "Swiggy", 300, "Eating Out")];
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

  // 1. the card, and "Yes, same" with a filing choice
  await section("yes", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    let T = await nav.allText(p);
    ok("Home says two merchants may be the same", /1 merchant may be the same/.test(T), T.slice(0, 300));
    ok("the merchants to finish are not counted for it", !/Finish sorting/.test(T));
    await p.click('[data-testid="home-combine"] button'); await p.waitForTimeout(900);
    T = await nav.allText(p);
    ok("the card asks whether they are the same merchant or person", /Are these the same merchant or person\?/.test(T), T.slice(0, 400));
    ok("it shows both names with their payments", /Rapido/.test(T) && /Roppen Transportation Services/.test(T) && /2 payments/.test(T) && /1 payment\b/.test(T));
    ok("it says why", /merchant library/.test(await p.textContent('[data-testid="merge-why"]')));
    ok("the suggested name is filled in", (await p.inputValue('[data-testid="merge-name"]')) === "Rapido");
    const opts = await p.$$eval('[data-testid="merge-filing"] option', (o) => o.map((x) => x.textContent));
    ok("the names are filed differently, so a File all as choice is offered", opts.length === 2, opts);
    ok("the three answers are offered", (await p.$$eval(".qcard .chip", (c) => c.map((x) => x.textContent))).join("|") === "Yes, same|No, different|Later");
    await p.fill('[data-testid="merge-name"]', "Rapido rides");
    await p.selectOption('[data-testid="merge-filing"]', "0"); // the larger filing: Transport (2 payments)
    await p.click('.qcard .chip:has-text("Yes, same")'); await p.waitForTimeout(1500);
    let s = await store(p);
    const g = (s.merchantLinks || {}).groups || [];
    ok("one group is made with the typed name and both members", g.length === 1 && g[0].name === "Rapido rides" && g[0].members.length === 2, s.merchantLinks);
    ok("the three rows carry the group id", ["r1", "r2", "r3"].every((id) => row(s, id).merchantGroupId === (g[0] || {}).id) && !row(s, "x1").merchantGroupId, ["r1", "r2", "r3", "x1"].map((id) => row(s, id).merchantGroupId));
    ok("all of them are filed the chosen way, and the keys and names are unchanged", row(s, "r3").necessity === "Lifestyle" && row(s, "r3").aiKey === "ROPPEN TRANSPORTATION SERVICES" && row(s, "r3").merchant === "Roppen Transportation Services", row(s, "r3"));
    ok("the spending groups are not touched", JSON.stringify(s.merchantAliases.map((a) => [a.canonical, a.variants])) === JSON.stringify([["Rides", ["Rapido", "Roppen Transportation Services"]], ["Food", ["Swiggy"]]]), s.merchantAliases);
    await reload(p);
    s = await store(p); T = await nav.allText(p);
    ok("after a reload the group and the links are still there", ((s.merchantLinks || {}).groups || []).length === 1 && row(s, "r3").merchantGroupId === (s.merchantLinks.groups[0] || {}).id);
    ok("and the card is gone", !/may be the same/.test(T));
    } finally { await ctx.close(); } });

  // 2. "No, different" is remembered
  await section("no", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    await p.click('[data-testid="home-combine"] button'); await p.waitForTimeout(900);
    await p.click('.qcard .chip:has-text("No, different")'); await p.waitForTimeout(1200);
    let s = await store(p);
    ok("different is remembered as a pair and nothing is filed or grouped", (s.merchantLinks.notSame || []).length === 1 && (s.merchantLinks.groups || []).length === 0 && !row(s, "r3").merchantGroupId && row(s, "r3").necessity === "Necessary", s.merchantLinks);
    await reload(p);
    const T = await nav.allText(p); ok("the card does not come back after a reload", !/may be the same/.test(T), [T.slice(T.indexOf("may be the same") - 60, T.indexOf("may be the same") + 60), await store(p).then((x) => x.merchantLinks)]);
    } finally { await ctx.close(); } });

  // 3. "Later" hides until there is a new payment
  await section("later", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    await p.click('[data-testid="home-combine"] button'); await p.waitForTimeout(900);
    await p.click('.qcard .chip:has-text("Later")'); await p.waitForTimeout(1200);
    let s = await store(p); ok("later is remembered with the number of payments it was asked at", Object.values(s.merchantLinks.later || {}).join() === "3", s.merchantLinks);
    await reload(p);
    let T = await nav.allText(p); ok("the card is hidden after a reload", !/may be the same/.test(T));
    // (that the card returns when the names get a new payment is checked in merchantGroups.test.cjs)
    } finally { await ctx.close(); } });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
