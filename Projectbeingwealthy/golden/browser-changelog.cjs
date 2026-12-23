// Backlog 432 / 425 (17 Dec 2026): the change log and the audit drawer's "Who filed it" and "History". Names and amounts are made up.
// the Debt screen's month list. The clock is fixed so the month statuses do not move. Names and amounts are made up.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 900)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const row = (id, date, desc, amt, dir, extra) => ({ id, date, description: desc, merchant: desc, amount: amt, accountId: "acc1", direction: dir, purpose: "Personal", category: dir === "credit" ? "Income" : "Expense", subCategory: "Other", frequencyClass: "Recurring", frequency: "Monthly", importBatchId: "b1", ...(extra || {}) });
  const emi = (id, date, amt, extra) => row(id, date, "NACH DR HDFC LOAN EMI " + id, amt, "debit", { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "loan1", ...(extra || {}) });
  const txns = [row("k1", "2026-11-03", "UPI/BIG BAZAAR 1", 1200, "debit", { category: "Expense", subCategory: "Groceries", handEdited: true }),
    row("k2", "2026-11-04", "UPI/SWIGGY ORDER 2", 450, "debit", { category: "Expense", subCategory: "Dining out", matchedRuleId: "rule1" }),
    row("k3", "2026-11-05", "UPI/CORNER SHOP 3", 300, "debit", { category: "Expense", subCategory: "Other", labelSource: "engine" }),
    row("k4", "2026-11-06", "UPI/ZOMATO 4", 380, "debit", { category: "Expense", subCategory: "Dining out", matchedRuleId: "gone-rule" })];
  const sr = (period, open) => ({ period, openingBalance: open, emi: 40000, principal: 30000, interest: 10000, closingBalance: open - 30000 });
  const sched = { id: "d1", accountId: "loan1", importedAt: 1, paymentTiming: "arrears", timingBasis: "schedule", entries: [sr("2026-07", 1000000), sr("2026-08", 970000), sr("2026-09", 940000), sr("2026-10", 910000), sr("2027-01", 880000)] };
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", fileName: "alpha-aug-nov.pdf", importedAt: 1, periodStart: "2026-08-01", periodEnd: "2026-11-30" }], balanceHistory: [{ asOfDate: "2026-11-30", balance: 80000 }] }, { id: "loan1", institution: "HDFC", nickname: "HDFC Home Loan", type: "debt", loanType: "Home Loan" }],
    transactions: txns, rules: [{ id: "rule1", pattern: "swiggy", source: "learned", priority: 1006, category: "Expense", subCategory: "Dining out", frequencyClass: "Recurring", frequency: "Monthly", control: "Flexible" }], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home" };
  const t = (p, id) => p.locator('[data-testid="' + id + '"]');
  const txt = (p, id) => t(p, id).first().innerText({ timeout: 1500 }).catch(() => "");
  async function session(steps, extraSeed) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1100 } });
    await ctx.clock.setFixedTime(new Date("2026-12-04T10:00:00"));
    const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.goto(file); await p.waitForTimeout(800);
    await p.evaluate((x) => { localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, { ...seed, ...(extraSeed || {}) });
    await p.reload(); await p.waitForTimeout(2800); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    const store = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
    const r = await steps(p, store); await ctx.close(); return r;
  }
  const review = async (p) => { await p.click('button:has-text("Review")'); await p.waitForTimeout(1200); await p.click('button:has-text("Open the full Review table instead")', { timeout: 3000 }).catch(() => {}); await p.waitForTimeout(600); await p.click('button:has-text("By transaction")'); await p.waitForTimeout(500); await p.click("text=Show all transactions"); await p.waitForTimeout(500); };

  await session(async (p, store) => {
    await review(p);
    const open = async (name) => { await p.locator("table tbody tr", { hasText: name }).first().locator('[data-testid="txn-details"]').click(); await p.waitForTimeout(400); };
    const close = async () => { await t(p, "audit-close").click(); await p.waitForTimeout(300); };
    await open("BIG BAZAAR"); ok("a row you filed says so", /You filed it/.test(await txt(p, "audit-how")), await txt(p, "audit-how"));
    ok("with no history, it says nothing is recorded and that it will be from now on", /No change recorded/.test(await txt(p, "audit-history")), await txt(p, "audit-history")); await close();
    await open("SWIGGY"); ok("a row a rule filed names the rule", /Your rule .swiggy./.test(await txt(p, "audit-how")), await txt(p, "audit-how")); await close();
    await open("CORNER SHOP"); ok("a row the app read says so", /The app's own reading/.test(await txt(p, "audit-how")), await txt(p, "audit-how")); await close();
    await open("ZOMATO"); ok("a row whose rule is gone is filed under you (the app has always read it as a hand choice)", /You filed it/.test(await txt(p, "audit-how")), await txt(p, "audit-how")); await close();

    // change a row's category by hand: the history records it, with old and new, and says it was you
    const rowOf = (name) => p.locator("table tbody tr", { hasText: name }).first();
    await (await rowOf("CORNER SHOP").locator("select").first().elementHandle()).selectOption("Income"); await p.waitForTimeout(600);
    await open("CORNER SHOP");
    const h1 = await txt(p, "audit-history");
    ok("the drawer shows the change: what it was, what it became, by you", /Category: Expense/.test(h1) && /Income/.test(h1) && /by you/.test(h1) && (await t(p, "audit-history-entry").count()) === 1, h1);
    ok("who filed it now says you", /You filed it/.test(await txt(p, "audit-how")), await txt(p, "audit-how")); await close();
    // change it again, a little later: two entries, newest first
    await p.context().clock.setFixedTime(new Date("2026-12-04T10:05:00"));
    await (await rowOf("CORNER SHOP").locator("select").first().elementHandle()).selectOption("Expense"); await p.waitForTimeout(600);
    await open("CORNER SHOP");
    const entries = t(p, "audit-history-entry");
    ok("a second change makes a second entry, newest first", (await entries.count()) === 2 && /Income/.test((await entries.nth(0).innerText()).split("\n")[1] || "") && /Expense/.test((await entries.nth(0).innerText()).split("\n")[1] || ""), await txt(p, "audit-history")); await close();
    // another row has no history: changes are kept per row
    await open("BIG BAZAAR"); ok("another row's history is its own", /No change recorded/.test(await txt(p, "audit-history")), await txt(p, "audit-history")); await close();
    await p.screenshot({ path: "/tmp/shots/changelog-review.png", fullPage: true });
    await open("CORNER SHOP"); await p.screenshot({ path: "/tmp/shots/changelog-drawer.png" }); await close();
  });
  console.log(fail ? "FAILED " + fail : "ALL OK"); await b.close(); process.exit(fail ? 1 : 0);
})();
