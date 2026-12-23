// Backlog 782 Part 2 (H2): the retirement planner page. Money by age, the pot each cushion needs, the ways to close a gap (monthly, raise yearly, retire later), the saved-plan line, tagging, Save/Undo, Achieved releases tags.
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
  const ret = { id: "r1", name: "Retire early", type: "retirement", costToday: 88289912, inflationRate: 6, returnRate: 10, yearsToGoal: 25, createdAt: Date.now() - 86400000, state: "active", amountBasis: "onDate", inflationIsSuggested: true, returnIsSuggested: true, targetDate: (new Date().getUTCFullYear() + 25) + today.slice(4),
    retirement: { monthlySpendToday: 60000, excludeEndingPayments: false, endingPaymentsMonthly: 0, lifestyleChangePct: 0, withdrawalRatePct: 3.5, returnBeforePct: 10, returnAfterPct: 8, otherIncome: [], oneTimeExpenses: [], cushion: "medium", retireAge: 60, planAge: 90, ageAtStart: 35, inflationPct: 6, savedToday: 0 } };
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

  await open("Retire early"); let t = await text();
  ok("the retirement goal opens as the planner page, with its chart, cushions and plan", !!(await p.$('[data-testid="retirement-page"]')) && !!(await p.$('[data-testid="ret-chart"]')) && !!(await p.$('[data-testid="ret-cushions"]')) && !!(await p.$('[data-testid="ret-plan"]')), t.slice(0, 300));
  ok("it names the pot needed and says how much is short", /crore/.test(await p.textContent('[data-testid="ret-pot"]')) && /Short by/.test(await p.textContent('[data-testid="ret-pill"]')) && /Not enough/.test(await p.textContent('[data-testid="ret-lasts"]')), await p.textContent('[data-testid="ret-verdict"]'));
  ok("with nothing counted it says so and offers to tag", /Nothing is counted yet/.test(await p.textContent('[data-testid="ret-money-line"]')));
  ok("it shows no 'saved plan' line while nothing is changed", !(await p.$('[data-testid="goal-savebar"]')) && !/Your saved plan/.test(await text()));
  await p.screenshot({ path: "/tmp/shots/ret-short.png", fullPage: true });
  // the three ways to close the gap
  ok("the fixes are offered: save a monthly amount, raise yearly", !!(await p.$('[data-testid="ret-fix-monthly"]')) && /Save ₹71,587 a month/.test(await p.textContent('[data-testid="ret-fix-monthly"]')) && !!(await p.$('[data-testid="ret-fix-step"]')));
  await p.click('[data-testid="ret-fix-monthly"]'); await p.waitForTimeout(300); t = await text();
  ok("saving the needed monthly amount covers it and the money lasts past 90", !!(await p.$('[data-testid="ret-ok-note"]')) && /On track/.test(await p.textContent('[data-testid="ret-pill"]')) && !(await p.$('[data-testid="ret-fix-monthly"]')), await p.textContent('[data-testid="ret-verdict"]'));
  ok("the Save bar is up and the chart now shows the saved plan as a second line", !!(await p.$('[data-testid="goal-savebar"]')) && /Your saved plan/.test(t) && /Changed from ₹0/.test(t));
  let d = await stored(); ok("nothing is stored until Save", !(d.goals.find((g) => g.id === "r1").sipPlannedMonthly > 0));
  await p.click('[data-testid="goal-savebar-undo"]'); await p.waitForTimeout(300);
  ok("Undo puts the monthly amount back", (await p.$eval("#rp-mo", (e) => e.value)) === "0" && !(await p.$('[data-testid="goal-savebar"]')));
  // retire later
  await slide("#rp-mo", 50000); await p.waitForTimeout(300);
  ok("with 50,000 a month it offers to retire at 69 instead", /Keep ₹50,000, retire at 69 instead/.test(await p.textContent('[data-testid="ret-fix-later"]')), await p.textContent('[data-testid="ret-verdict"]'));
  await p.click('[data-testid="ret-fix-later"]'); await p.waitForTimeout(300); t = await text();
  ok("tapping it moves the retire age to 69 and the page says on track", (await p.$eval("#rp-a2", (e) => e.value)) === "69" && /On track/.test(await p.textContent('[data-testid="ret-pill"]')) && /Retire at 69/.test(await p.textContent('[data-testid="ret-chart"]')), t.slice(0, 300));
  await p.screenshot({ path: "/tmp/shots/ret-later.png", fullPage: true });
  await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(700);
  d = await stored(); let r1 = d.goals.find((g) => g.id === "r1");
  ok("Save stores the later age, the monthly amount, and a new date and years to go", r1.retirement.retireAge === 69 && r1.sipPlannedMonthly === 50000 && r1.yearsToGoal === 34 && r1.targetDate.slice(0, 4) === String(new Date().getUTCFullYear() + 34) && r1.retirement.planMadeOn === today && r1.retirement.ageAtStart === 35, r1);
  ok("the pot is worked out again for the new age and stored as the goal's amount", Math.abs(r1.costToday - 88289912) > 1000 && r1.amountBasis === "onDate", r1.costToday);
  // a cushion shows its pot and how long it lasts
  const cs = await p.textContent('[data-testid="ret-cushions"]');
  ok("each cushion shows its pot and how long it lasts", /Big cushion/.test(cs) && /Medium cushion/.test(cs) && /Small cushion/.test(cs) && /Lasts until about age/.test(cs), cs);
  // tagging counts as the money held
  await p.click('[data-testid="goal-tag-open"]'); await p.waitForTimeout(200);
  await p.click(`[data-testid="goal-tag-pick"][data-key="${KEY}"]`); await p.waitForTimeout(300);
  ok("tagging a fund counts it as money already set aside", /Counting ₹6,00,000 from 1 tagged holding/.test(await p.textContent('[data-testid="ret-money-line"]')) && !!(await p.$('[data-testid="goal-savebar"]')));
  ok("the typed amount is switched off while holdings are tagged", await p.$eval("#rp-sv", (e) => e.disabled));
  await save(); d = await stored(); r1 = d.goals.find((g) => g.id === "r1");
  ok("the tag is stored", JSON.stringify(r1.assignedInstrumentKeys) === JSON.stringify([KEY]), r1);
  // Achieved frees the tag
  await p.click('[data-testid="goal-status-achieved"]'); await p.waitForTimeout(300);
  ok("choosing Achieved says it frees the tagged holding", /Saving this frees the 1 holding/.test(await p.textContent('[data-testid="goal-release-note"]')));
  await save(); d = await stored(); r1 = d.goals.find((g) => g.id === "r1");
  ok("saving Achieved releases the tag", r1.state === "achieved" && !(r1.assignedInstrumentKeys || []).length, r1);
  // the page keeps working for an archived retirement goal
  await p.click('[data-testid="goal-status-archived"]'); await p.waitForTimeout(300); await save(); d = await stored();
  ok("Archived is stored", d.goals.find((g) => g.id === "r1").state === "archived");
  await p.click('[data-testid="goal-back"]'); await p.waitForTimeout(500);
  ok("an archived retirement goal sits under Archived on Goals", !!(await p.$('[data-testid="goals-archived"]')));
  console.log(fail ? "FAILED " + fail : "ALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})();
