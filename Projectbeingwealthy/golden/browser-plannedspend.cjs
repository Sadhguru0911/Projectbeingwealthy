// Planned spends (backlog #219): a Short-term goal funded from set-aside / an account; Home warns when cash may not cover it.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const ahead = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const acct = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 50000, balanceHistory: [{ date: ago(3), asOfDate: ago(3), balance: 50000 }] };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const S = (id, n) => row(id, ago(n), "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const R = (id, n) => row(id, ago(n), "RENT " + id, 80000, { merchant: "RENT", category: "Expense", subCategory: "Rent", frequencyClass: "Recurring", frequency: "Monthly" });
  const goal = { id: "g1", name: "Goa trip", type: "shortterm", costToday: 80000, yearsToGoal: 0.2, createdAt: Date.now() - 5 * 86400000, targetDate: ahead(60), fundingMethod: "account", payFromAccountId: "main", assignedInstrumentKeys: [], inflationRate: 0, returnRate: 0 };
  const goal2 = { id: "g2", name: "Later trip", type: "shortterm", costToday: 90000, yearsToGoal: 0.6, createdAt: Date.now() - 2 * 86400000, targetDate: ahead(200), fundingMethod: "reserve", reserveMonthly: 10000, assignedInstrumentKeys: [], inflationRate: 0, returnRate: 0 };
  const data = { accounts: [acct], transactions: [S("s1", 95), S("s2", 65), S("s3", 35), S("s4", 5), R("r1", 95), R("r2", 65), R("r3", 35), R("r4", 5)], goals: [goal, goal2],
    rules: [], merchantAliases: [], budgets: {}, cashBuffer: 100000, holdingSnapshots: [],
    household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const stored = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  const text = () => p.evaluate(() => document.body.innerText);

  await nav.openPane(p, "act"); let t = await text();
  ok("Act warns that cash may not cover the Goa trip on its date", /Goa trip: cash may (not cover it|run low) on/.test(t), t.slice(0, 500));
  ok("it says what leaves, what is left and what to set aside", /80,000 leaves on that day/.test(t) && /Setting aside about .* a month/.test(t), t.slice(0, 700));

  // the goal card: funding controls; switch to set-aside
  await nav.openTile ? null : null;
  await p.click('button:has-text("Open goal")').catch(async () => { await p.click('button:has-text("Goals")'); });
  await p.waitForTimeout(600);
  await p.click('[data-testid="goal-tile"]').catch(() => {}); await p.waitForTimeout(500);
  ok("the Goals screen shows how the trip is paid for", !!(await p.$('[data-testid="goal-card-funding"]')));
  ok("the card is a summary with an Edit action and no inline funding fields", !!(await p.$('[data-testid="goal-edit"]')) && !(await p.$('[data-testid="card-funding"]')) && !(await p.$('[data-testid="card-already"]')) && !(await p.$('[data-testid="card-reserve"]')));
  const edit = async () => { await p.click('[data-testid="goal-edit"]'); await p.waitForTimeout(300); await p.click('button:has-text("Continue")'); await p.waitForTimeout(200); await p.click('button:has-text("Continue")'); await p.waitForTimeout(300); };
  await edit();
  ok("Edit reopens the wizard with the goal's own answers (account method, paid from Main Bank)", (await p.$eval('[data-testid="funding-account"]', (e) => e.checked)) && (await p.$eval('[data-testid="goal-account"]', (e) => e.value)) === "main");
  await p.click('[data-testid="funding-reserve"]'); await p.waitForTimeout(150);
  await p.fill('[data-testid="goal-reserve"]', "10000"); await p.fill('[data-testid="goal-already"]', "15000"); await p.waitForTimeout(150);
  ok("'already set aside' asks where it is", !!(await p.$('[data-testid="goal-already-where"]')));
  await p.click('[data-testid="goal-create"]');
  let d = await stored(); let g = d.goals.find((x) => x.id === "g1");
  ok("saving from the wizard changes the same goal: set aside, 10,000 a month, 15,000 already in the bank, due date kept", g.fundingMethod === "reserve" && g.reserveMonthly === 10000 && g.reserveAlready === 15000 && g.targetDate === ahead(60) && d.goals.length === 2, g);
  t = await text();
  ok("the card says how much is reserved so far, and day one is not zero (the start month counts)", /reserved so far/.test(t) && !/About ₹0 reserved so far/.test(t), t.slice(0, 600));
  ok("a set-aside goal shows reserved and monthly figures, not 'Invested so far' or 'Growth so far' or a holdings list", !!(await p.$('[data-testid="goal-card-stats"]')) && /Reserved so far/i.test(t) && /Set aside each month/i.test(t) && !/Invested so far/i.test(t) && !/Growth so far/i.test(t) && !/Assign holdings/i.test(t));
  // money already set aside in investments: the wizard opens the holdings picker and the goal becomes investments-funded
  await edit();
  await p.selectOption('[data-testid="goal-already-where"]', "investments"); await p.waitForTimeout(150);
  ok("'in investments' opens the holdings assignment", !!(await p.$('[data-testid="goal-holdings-pick"]')) && !!(await p.$('[data-testid="goal-already-note"]')));
  await p.click('[data-testid="goal-create"]'); d = await stored(); g = d.goals.find((x) => x.id === "g1");
  ok("it is stored as one place only: investments, with no bank reserve", g.fundingMethod === "investments" && !(g.reserveAlready > 0) && !(g.reserveMonthly > 0), g);
  await edit();
  await p.click('[data-testid="funding-account"]'); await p.selectOption('[data-testid="goal-account"]', "main"); await p.click('[data-testid="goal-create"]');
  d = await stored(); ok("and it can go back to paying from an account", d.goals.find((x) => x.id === "g1").fundingMethod === "account");

  // wizard: a new Short-term goal offers the three ways
  await p.click('[data-testid="goal-back"]').catch(() => {}); await p.waitForTimeout(300);
  await p.click('button:has-text("New goal")'); await p.waitForTimeout(300);
  await p.selectOption("select", "shortterm"); await p.fill('input[placeholder*="Aanya"]', "Fee");
  await p.fill('[data-testid="goal-due-date"]', ahead(90));
  await p.click('button:has-text("Continue")'); await p.waitForTimeout(200);
  await p.fill('input[placeholder="e.g. 2000000"]', "60000");
  await p.click('button:has-text("Continue")'); await p.waitForTimeout(300);
  ok("the funding step offers all three ways", !!(await p.$('[data-testid="funding-investments"]')) && !!(await p.$('[data-testid="funding-reserve"]')) && !!(await p.$('[data-testid="funding-account"]')));
  await p.click('[data-testid="funding-reserve"]'); await p.waitForTimeout(150);
  await p.fill('[data-testid="goal-already"]', "15000"); await p.waitForTimeout(150);
  ok("'already set aside' asks where it is", !!(await p.$('[data-testid="goal-already-where"]')));
  await p.selectOption('[data-testid="goal-already-where"]', "investments"); await p.waitForTimeout(150);
  ok("money in investments is not counted as a cash reserve, with a note saying so", !!(await p.$('[data-testid="goal-already-note"]')));
  await p.selectOption('[data-testid="goal-already-where"]', "bank");
  await p.click('[data-testid="funding-account"]'); await p.waitForTimeout(150);
  await p.selectOption('[data-testid="goal-account"]', "main");
  await p.click('button:has-text("Create goal")'); d = await stored();
  const f = d.goals.find((x) => x.name === "Fee");
  ok("the new goal keeps its due date, method and account", f && f.targetDate === ahead(90) && f.fundingMethod === "account" && f.payFromAccountId === "main", f);
  // Cash Flow summary: the set-aside inside the 3 months, and the trip beyond the horizon
  await p.click('button:has-text("Cash Flow")'); await p.waitForTimeout(600);
  await p.click('button:has-text("Summary")').catch(() => {}); await p.waitForTimeout(600);
  t = await text();
  ok("Cash Flow shows what is set aside for planned spends inside the horizon", !!(await p.$('[data-testid="planned-reserved"]')) && /Set aside for planned spends by the end of these 3 months/.test(t), t.slice(0, 300));
  ok("and the trip due beyond the horizon, by name and date", !!(await p.$('[data-testid="planned-beyond"]')) && /Beyond this horizon: Later trip/.test(t));
  console.log(fail ? "\nFAILED" : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
