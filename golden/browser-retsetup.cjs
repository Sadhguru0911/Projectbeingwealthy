// 16 Dec (backlog 792): a retirement goal made with only a cost and a date opens the retirement layout and asks for ages and spending. (Retirement planner page, earlier:  Money by age, the pot each cushion needs, the ways to close a gap (monthly, raise yearly, retire later), the saved-plan line, tagging, Save/Undo, Achieved releases tags.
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

  await open("Retirement"); let t = await text();
  ok("a retirement goal made with only a cost and a date opens the retirement layout", !!(await p.$('[data-testid="retirement-page"]')) && !!(await p.$('[data-testid="ret-setup"]')) && !!(await p.$('[data-testid="ret-plan"]')), t.slice(0, 300));
  ok("it asks for ages and spending, shows its earlier figure, and draws no chart yet", /Turn this into a retirement plan/.test(t) && /Your earlier figure: ₹11\.45 crore/.test(t) && !(await p.$('[data-testid="ret-chart"]')) && !(await p.$('[data-testid="ret-cushions"]')) && /Not planned yet/.test(await p.textContent('[data-testid="ret-pill"]')), t.slice(0, 500));
  ok("the set-aside amount it holds is editable here", !!(await p.$('[data-testid="ret-setaside"]')));
  ok("nothing is saved and there is no Save bar yet", !(await p.$('[data-testid="goal-savebar"]')));
  await p.screenshot({ path: "/tmp/shots/ret-setup.png", fullPage: true });
  await p.$eval("#rp-sp", (el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "60000"); el.dispatchEvent(new Event("input", { bubbles: true })); }); await p.waitForTimeout(400);
  ok("once spending is entered the plan appears: pot, chart and cushions, with the Save bar", !!(await p.$('[data-testid="ret-chart"]')) && !!(await p.$('[data-testid="ret-cushions"]')) && !(await p.$('[data-testid="ret-setup"]')) && !!(await p.$('[data-testid="goal-savebar"]')) && /crore/.test(await p.textContent('[data-testid="ret-pot"]')));
  let d = await stored(); ok("nothing is stored until Save", d.goals.find((g) => g.id === "r1").costToday === 114500000 && !d.goals.find((g) => g.id === "r1").retirement);
  await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(700);
  d = await stored(); const g = d.goals.find((x) => x.id === "r1");
  ok("Save stores the plan details, replaces the amount by the worked-out pot, and moves the date to the retirement age", g.retirement && g.retirement.retireAge === 60 && g.retirement.ageAtStart === 35 && g.retirement.monthlySpendToday === 60000 && g.costToday !== 114500000 && g.costToday > 5e7 && g.yearsToGoal === 25 && g.targetDate.slice(0, 4) === String(new Date().getUTCFullYear() + 25) && g.manualLumpsumAllocation === 200000, g);
  await p.click('[data-testid="goal-back"]'); await p.waitForTimeout(500);
  ok("the goal still opens the same page afterwards, now as a plan", (await p.click('[data-testid="goal-tile"]:has-text("Retirement")'), await p.waitForTimeout(500), !!(await p.$('[data-testid="ret-chart"]'))));
  console.log(fail ? "FAILED " + fail : "ALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})();
