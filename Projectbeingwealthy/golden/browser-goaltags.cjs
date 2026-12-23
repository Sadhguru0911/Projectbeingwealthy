// Backlog 787: a goal follows real money by tagging holdings (with a share of each), a lumpsum plus monthly plan, and the Archived status.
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
  const data = { accounts, transactions: [], goals: [goal("g1", "House", "house", 10, 5000000, 1), goal("g2", "Car", "car", 5, 1000000, 2), { id: "g3", name: "Safety money", type: "emergency", yearsToGoal: 0, emergencyMonths: 6, createdAt: Date.now() - 86400000 + 3, state: "active", assignedInstrumentKeys: ["name:bond fund|"] }], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 100000,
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

  await open("House"); let t = await text();
  ok("with nothing tagged the goal says so and offers to tag", !!(await p.$('[data-testid="goal-tags-empty"]')) && /Nothing is tagged yet/.test(await p.textContent('[data-testid="goal-money-line"]')), t.slice(0, 300));
  ok("the status choices include Archived", !!(await p.$('[data-testid="goal-status-archived"]')));
  await p.click('[data-testid="goal-tag-open"]'); await p.waitForTimeout(200);
  const picks = await p.$$eval('[data-testid="goal-tag-pick"]', (els) => els.map((e) => e.getAttribute("data-key")));
  ok("the list offers both funds and the PF account", picks.length === 3 && picks.includes(KEY) && picks.includes("acct:pf1"), picks);
  await p.click(`[data-testid="goal-tag-pick"][data-key="${KEY}"]`); await p.waitForTimeout(300);
  ok("tagging a fund counts all of it and the Save bar appears", /Counting ₹6,00,000 from 1 tagged holding/.test(await p.textContent('[data-testid="goal-money-line"]')) && !!(await p.$('[data-testid="goal-savebar"]')));
  let d = await stored(); ok("nothing is stored until Save", !(d.goals.find((g) => g.id === "g1").assignedInstrumentKeys || []).length);
  await save(); d = await stored(); let g1 = d.goals.find((g) => g.id === "g1");
  ok("Save stores the tag, with no share because it is the whole holding", JSON.stringify(g1.assignedInstrumentKeys) === JSON.stringify([KEY]) && !g1.assignedShares, g1);
  ok("no start date is stamped any more", !g1.sipStartDate, g1);
  // a share of it
  await slide('[data-testid="goal-tag-share"] input', 50); await p.waitForTimeout(300);
  ok("counting half of it counts half of its value", /Counting ₹3,00,000/.test(await p.textContent('[data-testid="goal-money-line"]')) && /Changed from 100%/.test(await text()));
  await save(); d = await stored(); g1 = d.goals.find((g) => g.id === "g1");
  ok("the share is stored as a part of the holding", g1.assignedShares && g1.assignedShares[KEY] === 50, g1);

  // the second goal can take the other half, but not more
  await open("Car"); await p.click('[data-testid="goal-tag-open"]'); await p.waitForTimeout(200);
  t = await p.textContent('[data-testid="goal-tag-pick"][data-key="' + KEY + '"]');
  ok("the picker says 50% of the fund is free", /50% free/.test(t), t);
  await p.click(`[data-testid="goal-tag-pick"][data-key="${KEY}"]`); await p.waitForTimeout(300);
  ok("it is offered at the free share and cannot go above it", (await p.$eval('[data-testid="goal-tag-share"] input', (e) => e.value)) === "50" && (await p.$eval('[data-testid="goal-tag-share"] input', (e) => e.max)) === "50");
  await p.click('[data-testid="goal-tag-open"]'); await p.waitForTimeout(200); await p.click('[data-testid="goal-tag-pick"][data-key="acct:pf1"]'); await p.waitForTimeout(300);
  ok("a PF account can be tagged too, and both are counted", /Counting ₹6,00,000 from 2 tagged holdings/.test(await p.textContent('[data-testid="goal-money-line"]')), await p.textContent('[data-testid="goal-money-line"]'));
  await save(); d = await stored(); let g2 = d.goals.find((g) => g.id === "g2");
  ok("both are stored; the PF one is a whole holding", g2.assignedInstrumentKeys.length === 2 && g2.assignedShares[KEY] === 50 && !g2.assignedShares["acct:pf1"], g2);
  await open("House");
  ok("on the first goal the share can no longer go above 50", (await p.$eval('[data-testid="goal-tag-share"] input', (e) => e.max)) === "50");

  // lumpsum plan: House is behind, so a lumpsum fix is offered
  ok("a goal that is behind offers a lumpsum fix", !!(await p.$('[data-testid="goal-fix-lump"]')));
  await p.click('[data-testid="goal-fix-lump"]'); await p.waitForTimeout(300);
  ok("the lumpsum fix sets today's amount and clears the monthly one", Number(await p.$eval('[data-testid="goal-lump"] input', (e) => e.value)) > 0 && Number(await p.$eval('[data-testid="goal-sip"] input', (e) => e.value)) === 0 && /you plan to put in today/.test(await p.textContent('[data-testid="goal-money-line"]')));
  await slide('[data-testid="goal-sip"] input', 5000); await p.waitForTimeout(300);
  await save(); d = await stored(); g1 = d.goals.find((g) => g.id === "g1");
  ok("a lumpsum and a monthly amount can be mixed, and both are stored", g1.lumpsumPlanned > 0 && g1.sipPlannedMonthly === 5000, g1);

  // Achieved lets go
  await open("Car"); await p.click('[data-testid="goal-status-achieved"]'); await p.waitForTimeout(250);
  ok("choosing Achieved says the tagged holdings will be freed", /frees the 2 tagged holdings/.test(await p.textContent('[data-testid="goal-release-note"]')));
  await save(); d = await stored(); g2 = d.goals.find((g) => g.id === "g2");
  ok("saving Achieved releases the tags", g2.state === "achieved" && !(g2.assignedInstrumentKeys || []).length && !g2.assignedShares, g2);
  await open("House");
  ok("the freed share is available again for the first goal", (await p.$eval('[data-testid="goal-tag-share"] input', (e) => e.max)) === "100");

  // Archive
  await open("Car"); await p.click('[data-testid="goal-status-archived"]'); await p.waitForTimeout(200); await save();
  d = await stored(); ok("Archived is stored as the goal's state", d.goals.find((g) => g.id === "g2").state === "archived");
  await p.click('[data-testid="goal-back"]'); await p.waitForTimeout(300);
  ok("an archived goal is not among the goals on the home", (await p.$$('[data-testid="goal-tile"]')).length === 2);
  await p.click('[data-testid="goals-archived-toggle"]'); await p.waitForTimeout(250);
  ok("it is under Archived, and opens like any other goal", (await p.$$('[data-testid="goal-tile"]')).length === 3 && /Archived/.test(await text()));
  // An emergency (near-term) goal can be archived too, and lets go of its holding
  await p.click('[data-testid="goals-archived-toggle"]').catch(() => {});
  await open("Safety money"); await p.click('[data-testid="goal-archive"]'); await p.waitForTimeout(400);
  d = await stored(); const g3 = d.goals.find((g) => g.id === "g3");
  ok("an emergency goal can be archived and lets go of its holding", g3.state === "archived" && !(g3.assignedInstrumentKeys || []).length, g3);
  console.log(fail ? "\nFAILED" : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
