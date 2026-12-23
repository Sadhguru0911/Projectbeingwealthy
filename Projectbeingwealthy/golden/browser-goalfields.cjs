// A4 (backlog 761, 764, 765): a new long goal stores its own defined fields (state, last looked at, target date, how the amount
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

  async function makeGoal(name, typeRates) {
    await p.click('button:has-text("Goals")'); await p.waitForTimeout(400);
    await p.click('button:has-text("New goal"), button:has-text("Set your first goal")'); await p.waitForTimeout(300);
    await p.selectOption("select", "house"); await p.fill('input[placeholder*="Aanya"]', name);
    await p.click('button:has-text("Continue")'); await p.waitForTimeout(200);
    await p.fill('[data-testid="wiz-cost"]', "1000000"); await p.waitForTimeout(200);
    // The numbers step: the two assumptions are sliders beside the live result
    const slide = (sel, v) => p.$eval(sel, (el, v) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, String(v)); el.dispatchEvent(new Event("input", { bubbles: true })); }, v);
    if (typeRates) { if (typeRates.inflation) await slide("#wz-infl", typeRates.inflation); if (typeRates.ret) await slide("#wz-ret", typeRates.ret); await p.waitForTimeout(200); }
  }

  // 1. rates left as suggested
  await makeGoal("House");
  let t = await text();
  ok("the numbers step says how the figure is worked out", /true yearly rate/.test(t) && !!(await p.$('[data-testid="wiz-result"]')), t.slice(0, 500));
  ok("with prices +10% and growth 12% over 10 years the monthly amount is 11,687 (true annual rate), not the old 11,164", /11,68[78]/.test(t) && !/11,164/.test(t), t.slice(0, 800));
  await p.click('button:has-text("Continue")'); await p.waitForTimeout(300);
  await p.click('button:has-text("Create goal")'); await p.waitForTimeout(500);
  let d = await stored(); let g = d.goals.find((x) => x.name === "House");
  ok("the goal is stored as active, reviewed today, in today's money", g && g.state === "active" && g.reviewedOn === today && g.amountBasis === "today", g);
  ok("both rates are marked as the app's suggestion, and the return is the Growth choice", g && g.inflationIsSuggested === true && g.returnIsSuggested === true && g.returnChoice === "growth", g);
  const y = new Date().getFullYear() + 10; ok("the target date is worked out and stored (ten years on)", g && new RegExp("^" + y + "-").test(g.targetDate || ""), g && g.targetDate);
  await p.click('button:has-text("Goals")'); await p.waitForTimeout(500); await p.click('[data-testid="goal-tile"]'); await p.waitForTimeout(500); t = await text();
  ok("the goal page shows both rates as 10 and 12, says they are our suggestions, and says how the figure is worked out", (await p.$eval("#gx-infl", (e) => e.value)) === "10" && (await p.$eval("#gx-ret", (e) => e.value)) === "12" && /suggestions for this kind of goal/.test(t) && /true yearly rate/.test(t), t.slice(0, 900));
  await p.click('[data-testid="goal-back"]'); await p.waitForTimeout(300);

  // 2. rates the person typed
  await makeGoal("Plot", { inflation: 8, ret: 10 });
  await p.click('button:has-text("Continue")'); await p.waitForTimeout(300);
  await p.click('button:has-text("Create goal")'); await p.waitForTimeout(500);
  d = await stored(); g = d.goals.find((x) => x.name === "Plot");
  ok("typed rates are marked as the person's own; 10 is the Balanced choice", g && g.inflationIsSuggested === false && g.returnIsSuggested === false && g.returnChoice === "balanced" && g.inflationRate === 8 && g.returnRate === 10, g);
  await p.click('button:has-text("Goals")'); await p.waitForTimeout(500); await p.click('[data-testid="goal-tile"][data-goal-id] >> nth=1').catch(async () => { await p.click('[data-testid="goal-tile"]'); }); await p.waitForTimeout(500); t = await text();
  ok("the page for it shows 8 and 10 and does not say they are suggestions", (await p.$eval("#gx-infl", (e) => e.value)) === "8" && (await p.$eval("#gx-ret", (e) => e.value)) === "10" && !/suggestions for this kind of goal/.test(t), t.slice(0, 900));

  // 3. the store holds them as defined fields, not leftovers
  const idbGet = (p, key) => p.evaluate((k) => new Promise((res) => { const r = indexedDB.open("being-wealthy-model"); r.onerror = () => res(null); r.onsuccess = () => { const d = r.result; if (!d.objectStoreNames.contains("collections")) { d.close(); return res(null); } const q = d.transaction("collections").objectStore("collections").get(k); q.onsuccess = () => { d.close(); res(q.result === undefined ? null : q.result); }; q.onerror = () => { d.close(); res(null); }; }; }), key);
  const goals = await idbGet(p, "goals");
  const sg = goals && Object.values(goals).find((x) => x.name === "House");
  ok("in the store the House goal holds the new fields as its own, with an owner, and none of them left in the leftovers",
    sg && sg.ownerId === "self" && sg.state === "active" && sg.returnChoice === "growth" && sg.amountBasis === "today" && sg.inflationIsSuggested === true && !(sg.legacy && (sg.legacy.state || sg.legacy.returnChoice || sg.legacy.amountBasis)), sg);
  console.log(fail ? "\nFAILED" : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
