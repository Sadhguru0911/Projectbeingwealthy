// Backlog 817, 820 and 831 (the Coverage wording of 830 is covered by the unit test): the Investments tile counts a flat but not a car, and its sub-line compares like with like; "Can you afford all of it?" takes loan payments
// and the monthly set-aside for planned spends off the free money, and says how it was worked out (a card bill payment is not a loan payment).
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage();
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs"); nav.install(p);
  const now = new Date(); const mk = (back, day) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, day)).toISOString().slice(0, 10);
  const today = now.toISOString().slice(0, 10), ahead = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  let n = 0; const row = (date, d, amount, extra) => ({ id: "t" + ++n, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Recurring", frequency: "Monthly", ...extra });
  const tx = []; for (let back = 5; back >= 1; back--) {
    tx.push(row(mk(back, 1), "SALARY ACME", 100000, { direction: "credit", category: "Income", subCategory: "Salary", merchant: "ACME" }));
    tx.push(row(mk(back, 12), "RENT OWNER", 40000, { category: "Expense", subCategory: "Housing", subCategory2: "Rent", merchant: "OWNER", necessity: "Necessary" }));
    tx.push(row(mk(back, 20), "UPI/GROCER/" + back, 10000, { category: "Expense", subCategory: "Household", subCategory2: "Groceries", merchant: "GROCER", necessity: "Necessary", frequencyClass: "Irregular", frequency: undefined }));
    tx.push(row(mk(back, 5), "HOME LOAN EMI", 25000, { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "loan", merchant: "LENDER" }));
    tx.push(row(mk(back, 8), "CARD BILL PAYMENT", 15000, { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "card", merchant: "CARD" }));
  }
  const oi = (id, acc, v) => ({ id, accountId: acc, asOfDate: mk(0, 1), importedAt: 1, units: null, unitOfMeasure: null, costPerUnit: null, currentPerUnit: null, investedValue: null, currentValue: v, location: null, derived: null });
  const data = { accounts: [
      { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 500000, balanceHistory: [{ date: today, asOfDate: today, balance: 500000 }] },
      { id: "loan", institution: "Lender", nickname: "Home loan", type: "debt", uploadHistory: [] }, { id: "card", institution: "Card", nickname: "Card", type: "creditCard", uploadHistory: [], balanceHistory: [] },
      { id: "flat", type: "otherInvestment", assetSubtype: "Property", nickname: "Flat", institution: "Own", uploadHistory: [] }, { id: "car", type: "otherInvestment", assetSubtype: "Vehicle", nickname: "Car", institution: "Own", uploadHistory: [] }],
    otherInvestments: [oi("o1", "flat", 4000000), oi("o2", "car", 460000)],
    goals: [{ id: "g1", type: "house", name: "Bigger flat", costToday: 5000000, inflationRate: 6, returnRate: 10, yearsToGoal: 10, createdAt: Date.now() - 86400000, sipPlannedMonthly: 5000, state: "active", assignedInstrumentKeys: [] },
      { id: "g2", name: "Goa", type: "shortterm", costToday: 60000, yearsToGoal: 0.5, createdAt: Date.now() - 86400000, targetDate: ahead(90), fundingMethod: "reserve", reserveMonthly: 10000, reserveAlready: 0, assignedInstrumentKeys: [], inflationRate: 0, returnRate: 0 },
      { id: "eg", type: "emergency", name: "Emergency fund", emergencyMonths: 6, yearsToGoal: 0.5, createdAt: Date.now() - 86400000, assignedInstrumentKeys: [] }],
    transactions: tx, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 150000, holdingSnapshots: [], debtSchedules: [], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const text = () => p.evaluate(() => document.body.innerText);
  const txt = async (id) => (await p.locator('[data-testid="' + id + '"]').first().textContent({ timeout: 2000 }).catch(() => "")) || "";

  await p.click('button:has-text("Goals")'); await p.waitForTimeout(700);
  const card = await txt("goals-afford"), working = await txt("goals-afford-working");
  // 100,000 in, less 50,000 spending, less 25,000 loan (not the 15,000 card bill), less 10,000 set aside for Goa = 15,000
  ok("free money is income less spending, loan payments and the set-aside: 15,000", /Your free money each month[^\u20B9]*\u20B915,000/.test(card), card.slice(0, 400));
  ok("it says how it was worked out, with each deduction named", /income \u20B91,00,000, less usual spending \u20B950,000, less loan payments \u20B925,000, less \u20B910,000 a month you set aside for planned spends/.test(working), working);
  ok("a card bill payment is not counted as a loan payment", !/40,000/.test(working), working);

  await p.click('button:has-text("Home")'); await p.waitForTimeout(600); await nav.openPane(p, "see"); await p.waitForTimeout(700);
  const tile = (await p.locator('[data-testid="tile-go-t2"]').first().textContent({ timeout: 3000 }).catch(() => "")) || "";
  ok("the Investments tile counts the flat (40,00,000) and leaves out the car (4,60,000)", /40,00,000/.test(tile) && !/44,60,000/.test(tile) && !/4,60,000/.test(tile) && /Worth|worth/.test(tile), tile.slice(0, 300));
  const goalsTile = (await p.locator('[data-testid="tile-go-t4"]').first().textContent({ timeout: 3000 }).catch(() => "")) || "";
  ok("backlog 831: the Goals tile says the Emergency fund is short, with how far funded", /Short: Emergency fund, \d+% funded/.test(goalsTile), goalsTile.slice(0, 300));
  console.log(fail ? "FAILED " + fail : "all passed"); await b.close(); process.exit(fail ? 1 : 0);
})();
