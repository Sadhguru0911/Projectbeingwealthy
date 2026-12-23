// Backlog 618 (25 Nov 2026): Review, By merchant (bulk) can list merchants that are already filed, so they can be ticked and joined with "Same merchant".
//  - Off by default: only merchants still to be filed are listed (as before); when none are left the toggle is still there.
//  - On: every merchant is listed, ticking two shows the Same merchant button, pressing it joins them (Rules, Same merchant lists the group).
// Real App in a real browser. Names and amounts are made up for the test.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1500, height: 1400 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const now = new Date(), mk = now.toISOString().slice(0, 7), day = (d) => mk + "-" + String(d).padStart(2, "0");
  const row = (id, d, desc, amount, merchant, extra) => ({ id, date: day(d), description: desc, merchant, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", category: "Expense", necessity: "Necessary", control: "Flexible", frequencyClass: "Irregular", ...(extra || {}) });
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [] }],
    transactions: [row("a1", 2, "UPI/ZZ BLINKIT/1", 300, "ZZ Blinkit", { matchedRuleId: "r1" }), row("a2", 3, "UPI/ZZ BLINK COMMERCE/2", 250, "ZZ Blink Commerce", { matchedRuleId: "r2" }), row("a3", 4, "UPI/ZZ CINEMA/3", 700, "ZZ Cinema", { necessity: "Lifestyle", matchedRuleId: "r3" })],
    rules: [{ id: "r1", pattern: "zz blinkit", category: "Expense", necessity: "Necessary", control: "Flexible", frequencyClass: "Irregular", group: "Grocery", purpose: "Personal", source: "user", priority: 1010 },
      { id: "r2", pattern: "zz blink commerce", category: "Expense", necessity: "Necessary", control: "Flexible", frequencyClass: "Irregular", group: "Quick commerce", purpose: "Personal", source: "user", priority: 1017 },
      { id: "r3", pattern: "zz cinema", category: "Expense", necessity: "Lifestyle", control: "Flexible", frequencyClass: "Irregular", group: "Entertainment", purpose: "Personal", source: "user", priority: 1009 }],
    merchantAliases: [{ id: "g1", canonical: "Grocery", type: "category", variants: ["ZZ Blinkit"] }, { id: "g3", canonical: "Quick commerce", type: "category", variants: ["ZZ Blink Commerce"] }, { id: "g2", canonical: "Entertainment", type: "category", variants: ["ZZ Cinema"] }], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const go = async (name) => { await p.click(`button:has-text("${name}")`); await p.waitForTimeout(900); if (await p.$('[data-testid="explore-tiles"]')) { await p.click(`button:has-text("${name}")`); await p.waitForTimeout(900); } };
  await go("Review");
  await p.click('button:has-text("By merchant")').catch(() => {}); await p.waitForTimeout(600);
  ok("every merchant is already filed, so the list is empty but the toggle is there", !!(await p.$('[data-testid="show-all-merchants"]')) && (await p.$$('tbody tr')).length === 0);
  await p.click('[data-testid="show-all-merchants"]'); await p.waitForTimeout(600);
  const names = await p.$$eval("tbody tr", (trs) => trs.map((t) => t.innerText));
  ok("with Show all merchants on, the three merchants (shown by their spending group) are listed", names.length === 3 && ["Grocery", "Quick commerce", "Entertainment"].every((n) => names.some((t) => t.includes(n))), names);
  ok("a note says tagging files every transaction again", /Tagging here files every transaction/.test(await p.evaluate(() => (document.querySelector('[data-testid="all-merchants-note"]') || {}).innerText || "")));
  await p.evaluate(() => { const rows = [...document.querySelectorAll("tbody tr")].filter((r) => /BLINKIT|BLINK COMMERCE/.test(r.innerText.toUpperCase())); rows.forEach((r) => r.querySelector('input[type="checkbox"]').click()); });
  await p.waitForTimeout(500);
  const same = await p.$('button:has-text("Same merchant")');
  ok("ticking two classified merchants enables the Same merchant button", !!same && await same.isEnabled());
  if (same) { await same.click(); await p.waitForTimeout(700); }
  await go("Rules"); await p.click('button:has-text("Same merchant")').catch(() => {}); await p.waitForTimeout(600);
  const txt = await p.evaluate(() => document.body.innerText);
  ok("Rules, Same merchant lists the joined merchant with both names", /ZZ BLINKIT[^\n]*ZZ BLINK COMMERCE/i.test(txt) && !/ZZ CINEMA[^\n]*Ungroup/i.test(txt), txt.slice(txt.indexOf("Same merchant"), txt.indexOf("Same merchant") + 900));
  await go("Review"); await p.click('button:has-text("By merchant")').catch(() => {}); await p.waitForTimeout(500);
  ok("switching to another screen and back, the toggle is off again and the list is empty", (await p.$$("tbody tr")).length === 0 || !(await p.$eval('[data-testid="show-all-merchants"]', (e) => e.checked)));
  console.log(fail ? `\n${fail} FAILED` : "\nALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
