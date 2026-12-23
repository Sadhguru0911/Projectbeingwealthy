// Version 5 step V5.3d (backlog 519, 520, 521): the "Same merchant" tab on the Rules screen.
// Checked in a real browser:
//  - a merchant group is listed with its names, payments, money out and dates;
//  - a group whose names are filed differently shows the drift line; "File all this way" files every name the chosen way (the drift line goes away);
//  - Ungroup removes the group, remembers the names as different, and they are not suggested together again;
//  - names that may be the same show "N sets of names may be the same - review" on the tab, and the button opens the review card.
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
  const grouped = { groups: [{ id: "mg_rapido_rides", name: "Rapido rides", members: ["Rapido", "Roppen Transportation Services"], createdAt: "2026-11-01T00:00:00Z" }], notSame: [], later: {}, shortNames: {} };
  const openSame = async (p) => { await p.click('button:has-text("Rules")'); await p.waitForTimeout(700); await p.click('[data-testid="tab-same-merchant"]'); await p.waitForTimeout(500); };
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

  // 1. a group, its totals, its drift, and ungroup
  await section("group", async () => { const { ctx, p } = await open(b, mk(rows(), grouped)); try {
    await openSame(p);
    let T = await p.textContent('[data-testid="same-merchant-panel"]');
    ok("the group is listed with its names, payments and money out", /Rapido rides/.test(T) && /Rapido, Roppen Transportation Services/.test(T) && (await p.textContent('[data-testid="same-row"]')).includes("3") && /310/.test(await p.textContent('[data-testid="same-row"]')), await p.textContent('[data-testid="same-row"]'));
    ok("it shows that the names are filed two ways", /Filed 2 different ways/.test(await p.textContent('[data-testid="same-drift"]')));
    await p.click('[data-testid="same-file-all"]'); await p.waitForTimeout(1200);
    let s = await store(p);
    ok("file all this way files every name as Lifestyle", ["r1", "r2", "r3"].every((id) => row(s, id).necessity === "Lifestyle"), ["r1", "r2", "r3"].map((id) => row(s, id).necessity));
    ok("and the drift line is gone", (await p.$$('[data-testid="same-drift"]')).length === 0);
    ok("spending groups are untouched", JSON.stringify(s.merchantAliases.map((a) => a.canonical)) === JSON.stringify(["Rides", "Food"]), s.merchantAliases);
    await p.click('[data-testid="same-ungroup"]'); await p.waitForTimeout(1200);
    s = await store(p);
    ok("ungroup removes the group and remembers the names as different", s.merchantLinks.groups.length === 0 && s.merchantLinks.notSame.length === 1 && !row(s, "r1").merchantGroupId, s.merchantLinks);
    ok("the panel says nothing is combined", /No merchants combined yet/.test(await p.textContent('[data-testid="same-merchant-panel"]')));
    ok("and the two names are not suggested again", (await p.$$('[data-testid="same-suggestions"]')).length === 0);
    } finally { await ctx.close(); } });
  // 2. suggestions
  await section("suggestions", async () => { const { ctx, p } = await open(b, mk(rows())); try {
    await openSame(p);
    ok("the tab says one set of names may be the same", /1 set of names may be the same/.test(await p.textContent('[data-testid="same-suggestions"]')));
    await p.click('[data-testid="same-suggestions"] button'); await p.waitForTimeout(900);
    ok("the button opens the review card", /Are these the same merchant or person\?/.test(await nav.allText(p)));
    } finally { await ctx.close(); } });
  await b.close();
  console.log(fail ? fail + " FAILED" : "all passed"); process.exit(fail ? 1 : 0);
})();
