// Free cash for the next 30 days (backlog #206): Home card, Not now snooze, Cash Flow working, no card when cash is short.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const ahead = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  async function run(label, balance, cushion, goals, fn) {
    const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    const acct = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: balance, balanceHistory: [{ date: ago(1), asOfDate: ago(1), balance }] };
    const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
    const S = (id, n) => row(id, ago(n), "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
    const R = (id, n) => row(id, ago(n), "RENT " + id, 30000, { merchant: "RENT", category: "Expense", subCategory: "Rent", frequencyClass: "Recurring", frequency: "Monthly" });
    const data = { accounts: [acct], transactions: [S("s1", 95), S("s2", 65), S("s3", 35), S("s4", 5), R("r1", 95), R("r2", 65), R("r3", 35), R("r4", 5)], goals,
      rules: [], merchantAliases: [], budgets: {}, cashBuffer: cushion, holdingSnapshots: [], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    console.log("--", label); await fn(p); await b.close();
  }
  const text = (p) => p.evaluate(() => document.body.innerText);
  const stored = async (p) => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };

  await run("plenty of cash", 400000, 50000, [], async (p) => {
    await nav.openPane(p, "act"); let t = await text(p);
    ok("Act shows the free-to-park card with an amount", /is free to park in a liquid fund/.test(t) && /₹[\d,]+ is free/.test(t), t.slice(0, 500));
    ok("it says it is based on usual spending, not a worst case", /not a worst case/.test(t));
    await p.click('button:has-text("Why?")').catch(() => {}); t = await text(p);
    ok("it shows its working", /Lowest projected balance/.test(t) && /Your cushion/.test(t));
    await p.click('[data-testid="freecash-notnow"]'); const d = await stored(p);
    ok("Not now stores a snooze of 30 days", d.freeCashSnoozeUntil === ahead(30), d.freeCashSnoozeUntil);
    t = await text(p); ok("and the card is gone", !/is free to park in a liquid fund/.test(t));
    await p.click('button:has-text("Cash Flow")'); await p.waitForTimeout(600); await p.click('button:has-text("Summary")').catch(() => {}); await p.waitForTimeout(600);
    t = await text(p); ok("Cash Flow still shows the free-to-park working", !!(await p.$('[data-testid="free-cash-note"]')) && /Free to park, next 30 days/.test(t) && /your cushion/.test(t), t.slice(0, 300));
  });
  await run("cash under the cushion", 20000, 100000, [], async (p) => {
    await nav.openPane(p, "act"); const t = await text(p);
    ok("no card when cash is under the cushion", !/is free to park in a liquid fund/.test(t));
  });
  const trip = { id: "g1", name: "Travel", type: "shortterm", costToday: 60000, yearsToGoal: 0.5, createdAt: Date.now() - 86400000, targetDate: ahead(60), fundingMethod: "account", payFromAccountId: "main", assignedInstrumentKeys: [], inflationRate: 0, returnRate: 0 };
  await run("cash already negative, trip planned", -300000, 0, [trip], async (p) => {
    await nav.openPane(p, "act"); let t = await text(p);
    ok("a plain card says cash may run out, and no free-to-park card", /Your cash may run out on/.test(t) && !/is free to park in a liquid fund/.test(t), t.slice(0, 600));
    ok("the trip card does not blame the trip or suggest a monthly amount", /not the cause/.test(t) && !/Setting aside about/.test(t), t.slice(0, 900));
  });
  const reserveGoal = { id: "g2", name: "Goa", type: "shortterm", costToday: 60000, yearsToGoal: 0.5, createdAt: Date.now() - 86400000, targetDate: ahead(90), fundingMethod: "reserve", reserveMonthly: 10000, reserveAlready: 0, assignedInstrumentKeys: [], inflationRate: 0, returnRate: 0 };
  await run("money set aside shows on the Home cash figure", 400000, 50000, [reserveGoal], async (p) => {
    await nav.openPane(p, "see"); const t = await text(p);
    ok("Home says how much of the cash is set aside and how much is free", !!(await p.$('[data-testid="cash-set-aside"]')) && /Free to use\s*₹3,90,000/.test(t) && /₹4,00,000 in your bank − ₹10,000 set aside/.test(t), t.slice(0, 600));
  });
  await run("nothing set aside", 400000, 50000, [], async (p) => {
    await nav.openPane(p, "see"); ok("no set-aside line when nothing is set aside", !(await p.$('[data-testid="cash-set-aside"]')));
  });
  console.log(fail ? "\nFAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
