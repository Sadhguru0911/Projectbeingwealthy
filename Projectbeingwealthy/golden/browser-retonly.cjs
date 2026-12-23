// 16 Dec (backlog 793): one retirement goal. While a non-archived retirement goal exists, Create goal greys out the Retirement type and links to it; archived or deleted ones free it.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1200 } }); const p = await ctx.newPage(); const nav = require("./home-nav.cjs"); nav.install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 700)); } else console.log("ok  :", l); };
  const today = new Date().toISOString().slice(0, 10), ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const H = (name, cur, inv) => ({ name, instrumentName: name, units: 100, currentValue: cur, investedValue: inv, instrumentKey: "name:" + name.toLowerCase() + "|", keyReliable: false });
  const accounts = [
    { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 50000, balanceHistory: [{ date: ago(3), asOfDate: ago(3), balance: 50000 }] },
    { id: "dm1", institution: "Zerodha", nickname: "Zerodha MF", type: "mutualFund", uploadHistory: [] },
    { id: "pf1", nickname: "EPF", type: "otherInvestment", assetSubtype: "PF" },
  ];
  const snap = { id: "s1", accountId: "dm1", asOfDate: ago(5), totalCurrentValue: 800000, totalInvestedValue: 690000, holdings: [H("Nifty Fund", 600000, 500000), H("Bond Fund", 200000, 190000)] };
  const ret = { id: "r1", name: "Retirement", type: "retirement", costToday: 114500000, inflationRate: 8, returnRate: 12, yearsToGoal: 1, createdAt: Date.now() - 86400000, state: "active", amountBasis: "today", inflationIsSuggested: true, returnIsSuggested: true, manualLumpsumAllocation: 200000, targetDate: (new Date().getUTCFullYear() + 1) + today.slice(4) };
  const data = { accounts, transactions: [], goals: [ret], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 100000,
    holdingSnapshots: [snap], otherInvestments: [{ id: "oi1", accountId: "pf1", asOfDate: ago(20), importedAt: 1, units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null, investedValue: 250000, currentValue: 300000, location: null, derived: null }],
    debtSchedules: [], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const stored = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const text = () => p.evaluate(() => document.body.innerText);
  const slide = (sel, v) => p.$eval(sel, (el, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  const open = async (name) => { await p.click('button:has-text("Goals")'); await p.waitForTimeout(400); await p.click(`[data-testid="goal-tile"]:has-text("${name}")`); await p.waitForTimeout(500); };
  const save = async () => { await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(500); };
  const KEY = "name:nifty fund|";

  await p.click('button:has-text("Goals")'); await p.waitForTimeout(500);
  await p.click('[data-testid="goal-new"]'); await p.waitForTimeout(300);
  const optDisabled = () => p.$eval('select option[value="retirement"]', (o) => o.disabled);
  ok("with a retirement goal, the Retirement type is greyed out and says why", (await optDisabled()) === true && /Retirement \(you already have one\)/.test(await p.$eval('select option[value="retirement"]', (o) => o.textContent)));
  ok("a line says you have one and how to get a new one", /You already have a retirement goal \(Retirement\)/.test(await text()) && /archive or delete it, you can start a new one/i.test(await text()));
  ok("other types stay open", (await p.$eval('select option[value="house"]', (o) => o.disabled)) === false);
  await p.screenshot({ path: "/tmp/shots/ret-only.png" });
  await p.click('[data-testid="wiz-ret-open"]'); await p.waitForTimeout(500);
  ok("the link opens the retirement goal", !!(await p.$('[data-testid="retirement-page"]')) && !(await p.$('[data-testid="goal-wizard"]')));
  // archive it: the type is free again
  await p.click('[data-testid="goal-status-archived"]'); await p.waitForTimeout(300); await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(700);
  await p.click('[data-testid="goal-back"]').catch(() => {}); await p.waitForTimeout(400);
  await p.click('button:has-text("Goals")'); await p.waitForTimeout(400);
  await p.click('[data-testid="goal-new"]'); await p.waitForTimeout(300);
  ok("once archived, Retirement can be chosen again and no line is shown", (await optDisabled()) === false && !(await p.$('[data-testid="wiz-ret-taken"]')));
  console.log(fail ? "FAILED " + fail : "ALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})();
