// Version 5.3e step 5b follow-up (backlog 579): the library review cards come up by themselves after every import.
// Checked in a real browser:
//  - a statement with payments to a Medium library entry (Uber) is imported while an older, unanswered Medium payee (Excitel broadband) is already in the book;
//  - the review cards open on their own after the "Imported" line: the card of the new payee (Uber) first, then the older one (Excitel);
//  - "Not now" on both closes the deck (nothing written) and Home still says 2 merchants are to confirm;
//  - closing the deck with Back skips it and the Home note stays;
//  - a statement that brings no library payee, with nothing older unanswered, opens no deck.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const old = (id, n) => ({ id, date: ago(n), description: `UPI/${id}/ EXCITEL BROADBAND /x@y/1/`, merchant: "Excitel Broadband", aiKey: "EXCITEL BROADBAND", aiMerchant: "EXCITEL BROADBAND", amount: 799, subCategory: "Personal", labelSource: "engine", frequencyClass: "Irregular", control: "Flexible", necessity: "Lifestyle", purpose: "Personal", direction: "debit", accountId: "acc1", importBatchId: "b0", aiRegime: true, category: "Expense" });
  const seed = (withOld) => ({ accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], lastKnownBalance: 1000, balanceHistory: [] }],
    transactions: withOld ? [old("e1", 60), old("e2", 30)] : [{ id: "t1", date: "2026-09-01", description: "Salary", merchant: "Salary", amount: 5000, accountId: "acc1", direction: "credit", category: "Income", subCategory: "Salary" }],
    rules: [], merchantAliases: [{ id: "mg2", canonical: "Broadband", type: "category", variants: ["Excitel Broadband"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] });
  async function open(data) {
    const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await ctx.addInitScript((x) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto(file); await p.waitForTimeout(3000);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    return { ctx, p };
  }
  async function importCsv(p, csv) {
    await p.click('button:has-text("Upload")'); await p.waitForTimeout(600);
    await p.selectOption("select >> nth=0", { label: "Alpha Bank (Alpha Institution)" }, { timeout: 4000 });
    await p.setInputFiles('input[accept=".csv"]', path.join(__dirname, csv)); await p.waitForTimeout(900);
    await p.click('button:has-text("Import transactions")');
  }
  const ask = (p) => p.textContent('[data-testid="libreview-ask"]', { timeout: 6000 }).catch(() => null);

  { const { ctx, p } = await open(seed(true)); try {
    await importCsv(p, "fixtures-library-import.csv"); await p.waitForTimeout(3500);
    const a1 = await ask(p);
    ok("the review cards open by themselves after the import", !!a1, (await nav.allText(p)).slice(0, 300));
    ok("the new payee (Uber) is asked first", /Uber/i.test(a1 || ""), a1);
    ok("the count shows two cards", /1 of 2/.test(await p.evaluate(() => document.body.innerText)));
    await p.click('[data-testid="libreview-later"]'); await p.waitForTimeout(700);
    const a2 = await ask(p);
    ok("the older unanswered payee (Excitel) comes next", /Excitel/i.test(a2 || ""), a2);
    await p.click('[data-testid="libreview-later"]'); await p.waitForTimeout(900);
    ok("Not now on both closes the deck", !(await p.$('[data-testid="libreview-ask"]')));
    await p.click('button:has-text("Home")'); await p.waitForTimeout(800);
    const T = await nav.allText(p);
    ok("Home still says two merchants are to confirm", /2 merchants filed from our library to confirm/.test(T), T.slice(0, 400));
  } finally { await ctx.close(); } }

  { const { ctx, p } = await open(seed(true)); try {
    await importCsv(p, "fixtures-library-import.csv"); await p.waitForTimeout(3500);
    ok("the deck opened", !!(await ask(p)));
    await p.click("button.back"); await p.waitForTimeout(800);
    ok("the deck is closed", !(await p.$('[data-testid="libreview-ask"]')));
    await p.click('button:has-text("Home")'); await p.waitForTimeout(800);
    const T = await nav.allText(p);
    ok("skipping with Back leaves the Home note", /2 merchants filed from our library to confirm/.test(T), T.slice(0, 300));
  } finally { await ctx.close(); } }

  { const { ctx, p } = await open(seed(false)); try {
    await importCsv(p, "fixtures-library-import-none.csv"); await p.waitForTimeout(3500);
    ok("a statement with no Medium or Low library payee, and nothing older, opens no deck", !(await p.$('[data-testid="libreview-ask"]')));
    await p.click('button:has-text("Home")'); await p.waitForTimeout(800);
    ok("and Home has no library note", !/filed from our library/.test(await nav.allText(p)));
  } finally { await ctx.close(); } }
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
