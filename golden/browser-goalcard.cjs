// C8 (backlog 772, 430, 761): the goal wizard's plain choices and the card's reading. (Header of the A4 test, reused.) A new long goal stores its own defined fields (state, last looked at, target date, how the amount
// was entered, whether each rate is still the app's suggestion, the return choice), its monthly figure uses the true annual
// rate, and the card says what it assumed and how the figure was worked out.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1100 } }); const p = await ctx.newPage(); const nav = require("./home-nav.cjs"); nav.install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 600)); } else console.log("ok  :", l); };
  const today = new Date().toISOString().slice(0, 10);
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const acct = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 50000, balanceHistory: [{ date: ago(3), asOfDate: ago(3), balance: 50000 }] };
  const data = { accounts: [acct], transactions: [], goals: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 100000, holdingSnapshots: [], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const stored = async () => { await p.waitForTimeout(1000); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const text = () => p.evaluate(() => document.body.innerText);

  async function openWizard(name) {
    await p.click('button:has-text("Goals")'); await p.waitForTimeout(400);
    await p.click('button:has-text("New goal"), button:has-text("Set your first goal")'); await p.waitForTimeout(300);
    await p.selectOption("select", "house"); await p.fill('input[placeholder*="Aanya"]', name);
  }
  await openWizard("Flat");
  ok("the date is shown beside the years", !!(await p.$('[data-testid="goal-date-line"]')) && /That is about/.test(await text()), (await text()).slice(0, 300));
  await p.click('button:has-text("Continue")'); await p.waitForTimeout(200);
  await p.fill('[data-testid="wiz-cost"]', "1000000");
  await p.click('[data-testid="wiz-basis-onDate"]'); await p.waitForTimeout(200);
  const slideW = (sel, v) => p.$eval(sel, (el, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  let t = await text();
  ok("the numbers step says growth is a guess and not guaranteed, with the plain line for the chosen rate", /not guaranteed/i.test(t) && !!(await p.$('[data-testid="wiz-ret"]')), t.slice(0, 600));
  ok("for a price on the date, the step says the price rise is already counted", /already counted the price rise/.test(t), t.slice(0, 600));
  await slideW("#wz-ret", 10); await p.waitForTimeout(200);
  await p.click('[data-testid="wiz-stepup-pick-10"]'); await p.waitForTimeout(200); t = await text();
  ok("with a 10% yearly raise on a price on the date of 10,00,000 over 10 years, the result offers a lower starting amount", !!(await p.$('[data-testid="wiz-fix-step"]')) && /Start at ₹[\d,]+, raise it 10% every year/.test(t) && /goes up 10% every year/.test(t), t.slice(0, 900));
  await p.click('button:has-text("Continue")'); await p.waitForTimeout(300);
  await p.click('button:has-text("Create goal")'); await p.waitForTimeout(500);
  let d = await stored(); let g = d.goals.find((x) => x.name === "Flat");
  ok("the choice, the basis and the yearly raise are stored; a chosen rate is not marked as assumed", g && g.returnChoice === "balanced" && g.returnRate === 10 && g.returnIsSuggested === false && g.inflationIsSuggested === true && g.amountBasis === "onDate" && g.sipStepUpPct === 10, g);

  // The Goals home, then the goal's own page (the v2 look).
  await p.click('button:has-text("Goals")'); await p.waitForTimeout(500); t = await text();
  ok("the home has the affordability bar and a tile for the goal, marked Behind", !!(await p.$('[data-testid="goals-afford"]')) && /Can you afford all of it\?/.test(t) && !!(await p.$('[data-testid="goal-tile"]')) && /Behind/.test(t), t.slice(0, 700));
  ok("the home does not show the four zero portfolio tiles", !/Total invested \(portfolio\)/.test(t) && !(await p.$('[data-testid="goals-investments"]')), t.slice(0, 500));
  await p.click('[data-testid="goal-tile"]'); await p.waitForTimeout(500); t = await text();
  ok("the goal page reads the goal: nothing planned, with the way to start in rupees", /Nothing is planned yet/.test(t) && !!(await p.$('[data-testid="goal-fix-monthly"]')) && /Put in ₹[\d,]+ a month/.test(t), t.slice(0, 1200));
  ok("the page shows the split and a chart with a rupee axis and years, and says the cost is the price on the date", !!(await p.$('[data-testid="goal-split"]')) && !!(await p.$('[data-testid="goal-chart"]')) && /Now/.test(await p.textContent('[data-testid="goal-chart"] svg')) && /\d+ L/.test(await p.textContent('[data-testid="goal-chart"] svg')) && /price on the date/i.test(t), t.slice(0, 400));
  ok("the page says the rates are our suggestions until changed", /suggestions for this kind of goal/.test(t), t.slice(0, 900));
  const slide = (sel, v) => p.$eval(sel, (el, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  // Trying numbers saves nothing until Save
  await slide("#gx-sip", 8000); await p.waitForTimeout(300);
  d = await stored(); g = d.goals.find((x) => x.name === "Flat"); t = await text();
  ok("a changed number shows the Save bar and 'Changed from', and saves nothing", !!(await p.$('[data-testid="goal-savebar"]')) && /Changed from ₹0/.test(t) && !(g.sipPlannedMonthly > 0), [g.sipPlannedMonthly, t.slice(0, 200)]);
  await p.click('[data-testid="goal-savebar-undo"]'); await p.waitForTimeout(300);
  ok("Undo puts it back and the bar goes", !(await p.$('[data-testid="goal-savebar"]')) && (await p.$eval("#gx-sip", (e) => e.value)) === "0");
  // The fix, then Save
  await p.click('[data-testid="goal-fix-monthly"]'); await p.waitForTimeout(300);
  ok("the fix fills the monthly amount and the Save bar appears", !!(await p.$('[data-testid="goal-savebar"]')) && Number(await p.$eval("#gx-sip", (e) => e.value)) > 0);
  await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(500);
  d = await stored(); g = d.goals.find((x) => x.name === "Flat");
  ok("Save keeps the monthly amount, stamps no start date (the goal starts the day it is made), and the bar goes", g.sipPlannedMonthly > 0 && !g.sipStartDate && !(await p.$('[data-testid="goal-savebar"]')), g);
  // Rates: the person's own numbers
  await slide("#gx-infl", 7); await slide("#gx-ret", 12); await p.waitForTimeout(200); await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(500);
  d = await stored(); g = d.goals.find((x) => x.name === "Flat"); t = await text();
  ok("saving the rates stores them as the person's own", g && g.inflationRate === 7 && g.returnRate === 12 && g.returnChoice === "growth" && g.inflationIsSuggested === false && g.returnIsSuggested === false, g);
  // Basis and yearly raise
  await p.click('[data-testid="goal-basis-today"]'); await p.waitForTimeout(200); await p.click('[data-testid="goal-stepup-pick-5"]'); await p.waitForTimeout(200); await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(500);
  d = await stored(); g = d.goals.find((x) => x.name === "Flat");
  ok("the basis and the yearly raise are changed on the page", g && g.amountBasis === "today" && g.sipStepUpPct === 5, g);
  await p.click('[data-testid="goal-stepup-pick-0"]'); await p.waitForTimeout(200); await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(500);
  d = await stored(); g = d.goals.find((x) => x.name === "Flat");
  ok("and the raise is turned off again", g && !g.sipStepUpPct, g);
  // Settings: rename, pause, achieved, delete
  await p.fill('[data-testid="goal-name"]', "Flat deposit"); await p.click('[data-testid="goal-status-paused"]'); await p.waitForTimeout(200); await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(500);
  d = await stored(); g = d.goals.find((x) => x.name === "Flat deposit");
  ok("a goal can be renamed and paused", g && g.state === "paused" && g.reviewedOn === today && /Paused/.test(await p.textContent('[data-testid="goal-pill"]')), g);
  await p.click('[data-testid="goal-status-achieved"]'); await p.waitForTimeout(200); await p.click('[data-testid="goal-savebar-save"]'); await p.waitForTimeout(500);
  d = await stored(); g = d.goals.find((x) => x.name === "Flat deposit");
  ok("and marked as achieved, which stays on the list", g && g.state === "achieved" && /Achieved/.test(await text()), g);
  await p.click('[data-testid="goal-delete"]'); await p.waitForTimeout(200);
  ok("deleting asks first and says money is not touched", !!(await p.$('[data-testid="goal-delete-confirm"]')) && /not touched/.test(await text()));
  await p.click('[data-testid="goal-delete-yes"]'); await p.waitForTimeout(500);
  d = await stored();
  ok("the goal is deleted and the home shows", !d.goals.find((x) => x.name === "Flat deposit") && !!(await p.$('[data-testid="goals-home"]')), d.goals.length);
  console.log(fail ? "\nFAILED" : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
