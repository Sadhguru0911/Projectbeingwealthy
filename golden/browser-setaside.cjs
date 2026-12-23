// 16 Dec (backlog 791): a goal that still counts an amount set aside the earlier way can edit it on its page (ordinary and retirement), the over-allocation banner links to those goals, and the tile and page agree.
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
  const mk = (id, name, type, yrs, cost, k, manual) => ({ id, name, type, costToday: cost, inflationRate: 8, returnRate: 12, yearsToGoal: yrs, createdAt: Date.now() - 86400000 + k, state: "active", amountBasis: "today", inflationIsSuggested: true, returnIsSuggested: true, manualLumpsumAllocation: manual });
  const ret = { ...mk("g3", "Retire", "retirement", 25, 88289912, 3, 200000), amountBasis: "onDate", targetDate: (new Date().getUTCFullYear() + 25) + today.slice(4),
    retirement: { monthlySpendToday: 60000, excludeEndingPayments: false, endingPaymentsMonthly: 0, lifestyleChangePct: 0, withdrawalRatePct: 3.5, returnBeforePct: 10, returnAfterPct: 8, otherIncome: [], oneTimeExpenses: [], cushion: "medium", retireAge: 60, planAge: 90, ageAtStart: 35, inflationPct: 6, savedToday: 0 } };
  const data = { accounts, transactions: [], goals: [mk("g1", "House", "house", 10, 5000000, 1, 400000), mk("g2", "Car", "car", 5, 1000000, 2, 400000), ret], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 100000,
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
  let t = await text();
  ok("the banner says the goals are over-allocated and lists the three goals as links", /Goals are allocated/.test(t) && (await p.$$('[data-testid="goals-over-link"]')).length === 3, t.slice(0, 500));
  await p.click('[data-testid="goals-over-link"]:has-text("House")'); await p.waitForTimeout(500);
  ok("a link opens that goal's page with the editable amount", !!(await p.$('[data-testid="goal-setaside"]')) && (await p.$eval("#gx-setaside", (e) => e.value)) === "4,00,000");
  ok("the field explains what it is, how it is counted, and that tagging replaces it", /growing as they grow/.test(await p.textContent('[data-testid="goal-setaside"]')) && /no longer used/.test(await p.textContent('[data-testid="goal-setaside"]')) && /counted as ₹[\d,]+ today/.test(await p.textContent('[data-testid="goal-setaside"]')));
  const before = await p.textContent('[data-testid="goal-setaside"]');
  await p.$eval("#gx-setaside", (el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "50000"); el.dispatchEvent(new Event("input", { bubbles: true })); }); await p.waitForTimeout(300);
  ok("typing a smaller amount shows it at once, with 'Changed from' and the Save bar", /Changed from ₹4,00,000/.test(await p.textContent('[data-testid="goal-setaside"]')) && !!(await p.$('[data-testid="goal-savebar"]')) && (await p.textContent('[data-testid="goal-setaside"]')) !== before);
  let d = await stored(); ok("nothing is stored until Save", d.goals.find((g) => g.id === "g1").manualLumpsumAllocation === 400000);
  await save(); d = await stored(); ok("Save stores the new amount", d.goals.find((g) => g.id === "g1").manualLumpsumAllocation === 50000);
  await p.screenshot({ path: "/tmp/shots/setaside-goal.png", fullPage: true });
  await p.click('[data-testid="goal-back"]'); await p.waitForTimeout(500);
  ok("with the amounts lowered the banner is gone", !(await p.$('[data-testid="goals-over-links"]')));
  // tagging replaces it
  await p.click('[data-testid="goal-tile"]:has-text("House")'); await p.waitForTimeout(400);
  await p.click('[data-testid="goal-tag-open"]'); await p.waitForTimeout(200); await p.click(`[data-testid="goal-tag-pick"][data-key="${KEY}"]`); await p.waitForTimeout(300);
  ok("once a holding is tagged the field is gone", !(await p.$('[data-testid="goal-setaside"]')));
  await p.click('[data-testid="goal-savebar-undo"]'); await p.waitForTimeout(300);
  await p.click('[data-testid="goal-back"]'); await p.waitForTimeout(400);
  // retirement
  const tile = await p.textContent('[data-testid="goal-tile"]:has-text("Retire")');
  await p.click('[data-testid="goal-tile"]:has-text("Retire")'); await p.waitForTimeout(500);
  ok("the retirement page has the same editable amount", !!(await p.$('[data-testid="ret-setaside"]')) && (await p.$eval("#rp-man", (e) => e.value)) === "2,00,000");
  const line = await p.textContent('[data-testid="ret-money-line"]'); const m = /Counting ₹([\d,]+)/.exec(line);
  const num = m ? Number(m[1].replace(/,/g, "")) : 0;
  const words = num >= 1e7 ? (num / 1e7).toFixed(2) + " crore" : (num / 1e5).toFixed(2) + " lakh";
  ok("the retirement page counts the same figure as its tile", num > 200000 && tile.replace(/\s/g, " ").includes(words.replace(/\.?0+ /, " ")) || tile.includes(words), [line, tile, words]);
  await p.$eval("#rp-man", (el) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, "100000"); el.dispatchEvent(new Event("input", { bubbles: true })); }); await p.waitForTimeout(300);
  const line2 = await p.textContent('[data-testid="ret-money-line"]');
  ok("editing it moves the money counted and the verdict", line2 !== line && /Changed from ₹2,00,000/.test(await p.textContent('[data-testid="ret-setaside"]')), line2);
  await p.screenshot({ path: "/tmp/shots/setaside-ret.png", fullPage: true });
  await save(); d = await stored(); ok("the retirement amount is stored", d.goals.find((g) => g.id === "g3").manualLumpsumAllocation === 100000);
  console.log(fail ? "FAILED " + fail : "ALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})();
