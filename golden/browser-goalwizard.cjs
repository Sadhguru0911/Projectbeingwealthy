// Backlog 782 Part 2 (H1): Create goal in the new look. Step 2 "The numbers" has a live result (chart, verdict, ways to close a gap); the last step tags holdings; a created goal stores tags, lumpsum and monthly, and no start date.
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
  const goal = (id, name, type, yrs, cost, k) => ({ id, name, type, costToday: cost, inflationRate: 8, returnRate: 12, yearsToGoal: yrs, createdAt: Date.now() - 86400000 + k, state: "active", amountBasis: "today", inflationIsSuggested: true, returnIsSuggested: true });
  const data = { accounts, transactions: [], goals: [goal("g1", "House", "house", 10, 5000000, 1)], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 100000,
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

  await p.click('button:has-text("Goals")'); await p.waitForTimeout(600);
  await p.screenshot({ path: "/tmp/shots/wiz-home.png" });
  await p.click('[data-testid="goal-new"]'); await p.waitForTimeout(300);
  ok("the wizard is the cream sheet with three step chips", !!(await p.$('[data-testid="goal-wizard"].gx-root')) && (await p.$$('[data-testid="wiz-step"]')).length === 3);
  await p.selectOption("select", "education"); await p.fill('input[placeholder*="Aanya"]', "Aarav college");
  await p.click('[data-testid="wiz-next"]'); await p.waitForTimeout(300);
  let t = await text();
  ok("step 2 shows the form and a result that says what it takes, with a chart", !!(await p.$('[data-testid="wiz-numbers"]')) && !!(await p.$('[data-testid="wiz-result"]')) && /Fill in what it costs/.test(t), t.slice(0, 300));
  await p.fill('[data-testid="wiz-cost"]', "1000000"); await p.waitForTimeout(300);
  ok("with a cost, the result shows the monthly amount needed and a chart", !!(await p.$('[data-testid="wiz-chart"]')) && /to reach it you need/i.test(await text()) && /a month/.test(await p.textContent('[data-testid="wiz-headline"]')), await p.textContent('[data-testid="wiz-result"]'));
  ok("with nothing planned it offers the ways to start", !!(await p.$('[data-testid="wiz-fix-monthly"]')) && !!(await p.$('[data-testid="wiz-fix-lump"]')));
  const need = await p.textContent('[data-testid="wiz-fix-monthly"]');
  await p.click('[data-testid="wiz-fix-monthly"]'); await p.waitForTimeout(300);
  ok("tapping the monthly fix puts the amount in and says the goal is covered", /On this plan the goal is covered/.test(await text()) && !(await p.$('[data-testid="wiz-fix-monthly"]')) && /On track|Goal reached/.test(await p.textContent('[data-testid="wiz-pill"]')), need);
  await slide("#wz-sip", 2000); await p.waitForTimeout(300);
  ok("a smaller monthly amount shows Behind and the gap", /Behind by/.test(await p.textContent('[data-testid="wiz-pill"]')) && !!(await p.$('[data-testid="wiz-fix-step"]')));
  await slide("#wz-lump", 100000); await p.waitForTimeout(200);
  ok("a lumpsum today moves the headline", /₹/.test(await p.textContent('[data-testid="wiz-headline"]')));
  await p.click('[data-testid="wiz-basis-onDate"]'); await p.waitForTimeout(200);
  ok("a price on the date is used as it is", /already counted the price rise/.test(await text()));
  await p.click('[data-testid="wiz-basis-today"]'); await p.waitForTimeout(200);
  await p.click('[data-testid="wiz-stepup-pick-10"]'); await p.waitForTimeout(200);
  ok("a yearly raise is described", /goes up 10% every year/.test(await text()));
  await slide("#wz-ret", 10); await slide("#wz-infl", 6); await p.waitForTimeout(200);
  await p.screenshot({ path: "/tmp/shots/wiz-numbers.png", fullPage: true });
  await p.click('[data-testid="wiz-next"]'); await p.waitForTimeout(400); t = await text();
  ok("step 3 lists what will be saved, says the goal starts today, and shows the tag section and the result", !!(await p.$('[data-testid="goal-tags"]')) && !!(await p.$('[data-testid="wiz-recap"]')) && /starts today/.test(t) && !!(await p.$('[data-testid="wiz-result"]')) && /Prices rise[\s\S]*6% a year/.test(t), t.slice(0, 600));
  ok("the rates were typed, so they are not called suggestions", !/\(our suggestion\)/.test(await p.textContent('[data-testid="wiz-recap"]')));
  await p.click('[data-testid="goal-tag-open"]'); await p.waitForTimeout(200);
  await p.click(`[data-testid="goal-tag-pick"][data-key="${KEY}"]`); await p.waitForTimeout(300);
  ok("tagging a fund counts it in the result", /Counting ₹6,00,000/.test(await text()), await p.textContent('[data-testid="goal-tags"]'));
  await slide('[data-testid="goal-tag-share"] input', 50); await p.waitForTimeout(250);
  ok("half of it counts half", /Counting ₹3,00,000/.test(await text()));
  await p.screenshot({ path: "/tmp/shots/wiz-money.png", fullPage: true });
  let d = await stored(); ok("nothing is stored until Create goal", !d.goals.find((g) => g.name === "Aarav college"));
  await p.click('[data-testid="goal-create"]'); await p.waitForTimeout(600);
  d = await stored(); const g = d.goals.find((x) => x.name === "Aarav college");
  ok("the goal stores its tag with the share, the lumpsum, the monthly amount, the raise, and no start date", g && JSON.stringify(g.assignedInstrumentKeys) === JSON.stringify([KEY]) && g.assignedShares && g.assignedShares[KEY] === 50 && g.lumpsumPlanned === 100000 && g.sipPlannedMonthly === 2000 && g.sipStepUpPct === 10 && !g.sipStartDate && !g.manualLumpsumAllocation, g);
  ok("rates typed are stored and not marked as suggestions", g && g.returnRate === 10 && g.inflationRate === 6 && g.returnIsSuggested === false && g.inflationIsSuggested === false, g);
  ok("back on Goals the new goal has a tile", !!(await p.$('[data-testid="goal-tile"]:has-text("Aarav college")')));

  // A goal made here keeps a stored target date; changing the years on its page must move the date too.
  await p.click('[data-testid="goal-tile"]:has-text("Aarav college")'); await p.waitForTimeout(500);
  const y0 = new Date().getUTCFullYear();
  await slide("#gx-years", 12); await p.waitForTimeout(300);
  ok("changing the years on the goal page moves the date shown", new RegExp(String(y0 + 12)).test(await p.textContent('[data-testid="goal-card"] header')), await p.textContent('[data-testid="goal-card"] header'));
  await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(600);
  d = await stored(); const g2 = d.goals.find((x) => x.name === "Aarav college");
  ok("the stored target date follows the years", g2.yearsToGoal === 12 && g2.targetDate.slice(0, 4) === String(y0 + 12), [g2.yearsToGoal, g2.targetDate]);
  await p.click('[data-testid="goal-back"]'); await p.waitForTimeout(400);

  // A second goal: the first goal already counts half of the Nifty fund, so the wizard offers the other half only.
  await p.click('[data-testid="goal-new"]'); await p.waitForTimeout(300);
  await p.fill('input[placeholder*="Aanya"]', "Second"); await p.click('[data-testid="wiz-next"]'); await p.waitForTimeout(200);
  await p.fill('[data-testid="wiz-cost"]', "500000"); await p.click('[data-testid="wiz-next"]'); await p.waitForTimeout(300);
  await p.click('[data-testid="goal-tag-open"]'); await p.waitForTimeout(200);
  await p.click(`[data-testid="goal-tag-pick"][data-key="${KEY}"]`); await p.waitForTimeout(300);
  ok("a second goal can only take the 50% left of that fund", /Counting ₹3,00,000/.test(await text()), (await text()).slice(0, 400));
  // Back keeps what was typed
  await p.click('[data-testid="wiz-back"]'); await p.waitForTimeout(200);
  ok("going back keeps the cost", (await p.$eval('[data-testid="wiz-cost"]', (e) => e.value)) === "5,00,000");
  await p.click('[data-testid="wiz-cancel"]'); await p.waitForTimeout(300);
  d = await stored(); ok("cancelling creates nothing", !d.goals.find((x) => x.name === "Second"));

  // Retirement: its own steps, then the last step with tags and optional plan, with no result chart (that is the planner's job)
  await p.click('[data-testid="goal-new"]'); await p.waitForTimeout(300);
  await p.selectOption("select", "retirement"); await p.fill('input[placeholder*="Aanya"]', "Retire"); await p.click('[data-testid="wiz-next"]'); await p.waitForTimeout(300);
  t = await text(); ok("retirement asks for its own numbers on step 2", /retire/i.test(t) && !(await p.$('[data-testid="wiz-numbers"]')), t.slice(0, 300));
  console.log(fail ? "FAILED " + fail : "ALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})();
