// Backlog 686 (4 Dec 2026): the audit drawer. A tied EMI debit shows the schedule month it pays for, and opens a read-only drawer over the screen it is on, from Review and from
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
  const txns = [emi("e1", "2026-08-05", 40000, { emiPeriod: "2026-07" }), emi("e2", "2026-09-05", 40000, { emiPeriod: "2026-08" }), emi("e3", "2026-10-05", 40000, { emiPeriod: "2026-09" }),
    emi("e4", "2026-11-05", 41500), row("c1", "2026-11-09", "UPI/COFFEE HOUSE", 250, "debit", { category: "Expense" })];
  const sr = (period, open) => ({ period, openingBalance: open, emi: 40000, principal: 30000, interest: 10000, closingBalance: open - 30000 });
  const sched = { id: "d1", accountId: "loan1", importedAt: 1, paymentTiming: "arrears", timingBasis: "schedule", entries: [sr("2026-07", 1000000), sr("2026-08", 970000), sr("2026-09", 940000), sr("2026-10", 910000), sr("2027-01", 880000)] };
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", fileName: "alpha-aug-nov.pdf", importedAt: 1, periodStart: "2026-08-01", periodEnd: "2026-11-30" }], balanceHistory: [{ asOfDate: "2026-11-30", balance: 80000 }] }, { id: "loan1", institution: "HDFC", nickname: "HDFC Home Loan", type: "debt", loanType: "Home Loan" }],
    transactions: txns, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], debtSchedules: [sched], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home" };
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
  const debt = async (p) => { await p.click('button:has-text("Debt")'); await p.waitForTimeout(800); };

  // ---- from Review
  await session(async (p, store) => {
    await review(p);
    ok("every row has a Details link", (await t(p, "txn-details").count()) === 5, await t(p, "txn-details").count());
    ok("only the three tied debits say which month they pay for", (await t(p, "txn-emi-line").count()) === 3, await t(p, "txn-emi-line").count());
    ok("the line names the month", /Pays for July 2026 on the schedule/.test(await txt(p, "txn-emi-line")), await txt(p, "txn-emi-line"));
    await t(p, "txn-emi-line").first().click(); await p.waitForTimeout(500);
    ok("the drawer opens over Review (the screen did not change)", (await t(p, "audit-drawer").count()) === 1 && (await p.locator('button:has-text("By transaction")').count()) > 0);
    ok("it shows the amount, date and account", /40,000/.test(await txt(p, "audit-amount")) && /2026-08-05/.test(await txt(p, "audit-amount")) && /Alpha Bank/.test(await txt(p, "audit-amount")), await txt(p, "audit-amount"));
    ok("it shows what the bank printed", /NACH DR HDFC LOAN EMI e1/.test(await txt(p, "audit-printed")), await txt(p, "audit-printed"));
    ok("it shows the loan", /HDFC Home Loan/.test(await txt(p, "audit-loan")), await txt(p, "audit-loan"));
    const emiText = await txt(p, "audit-emi");
    ok("it shows the month it pays for with that month's split", /July 2026/.test(emiText) && /40,000/.test(emiText) && /30,000/.test(emiText) && /10,000/.test(emiText) && /9,70,000/.test(emiText), emiText);
    ok("it says the schedule prints no due date and the debit pays the oldest unpaid EMI close to its date, with nothing assumed", /prints no due date for this EMI/.test(emiText) && /oldest unpaid EMI close to its date/.test(emiText) && !/assumed|month after/.test(emiText), emiText);
    ok("it shows the file it came from and the span", /alpha-aug-nov\.pdf/.test(await txt(p, "audit-source")) && /2026-08-01 to 2026-11-30/.test(await txt(p, "audit-source")), await txt(p, "audit-source"));
    ok("it is read-only (no inputs or selects)", (await t(p, "audit-drawer").locator("input, select, textarea").count()) === 0);
    const before = await store();
    await t(p, "audit-close").click(); await p.waitForTimeout(400);
    ok("Close shuts it", (await t(p, "audit-drawer").count()) === 0);
    ok("opening and closing changed no data", JSON.stringify((await store()).transactions) === JSON.stringify(before.transactions));
    // a debit that is not tied: no EMI part
    await p.locator("tr", { hasText: "EMI e4" }).locator('[data-testid="txn-details"]').click(); await p.waitForTimeout(400);
    ok("a debit that is not tied has no EMI part", (await t(p, "audit-emi").count()) === 0 && (await t(p, "audit-drawer").count()) === 1);
    await p.keyboard.press("Escape"); await p.mouse.click(20, 400); await p.waitForTimeout(400);
    ok("clicking outside the panel shuts it", (await t(p, "audit-drawer").count()) === 0);
    // a purchase with no loan
    await p.locator("tr", { hasText: "COFFEE HOUSE" }).locator('[data-testid="txn-details"]').click(); await p.waitForTimeout(400);
    ok("a purchase has no loan and no EMI part", (await t(p, "audit-loan").count()) === 0 && (await t(p, "audit-emi").count()) === 0 && /COFFEE/.test(await txt(p, "audit-printed")), await txt(p, "audit-printed"));
  });

  // ---- from the Debt screen
  await session(async (p) => {
    await debt(p);
    ok("the loan has a month-by-month link saying how many are paid", /Month by month \(3 paid\)/.test(await txt(p, "loanmonths-toggle")), await txt(p, "loanmonths-toggle"));
    ok("the list is hidden until asked for", (await t(p, "loanmonth").count()) === 0);
    await t(p, "loanmonths-toggle").click(); await p.waitForTimeout(400);
    const st = await p.locator('[data-testid="loanmonth"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
    ok("the months up to today show: three paid, then October's EMI, whose debit would be in November", st.length === 4 && st.slice(0, 3).every((x) => x === "paid"), st);
    ok("October's EMI left in November, a month the statement covers, with no debit paying for it: 'no debit', and it is not called missed", st[3] === "no debit" && !/missed/i.test(await t(p, "loanmonths").innerText()), [st, await t(p, "loanmonths").innerText()]);
    ok("later months are not shown until asked for", (await t(p, "loanmonths-all").count()) === 1 && /1 later month/.test(await txt(p, "loanmonths-all")), await txt(p, "loanmonths-all"));
    await t(p, "loanmonths-all").click(); await p.waitForTimeout(300);
    const st2 = await p.locator('[data-testid="loanmonth"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
    ok("then January 2027 shows as not yet", st2.length === 5 && st2[4] === "future", st2);
    await t(p, "loanmonth-open").first().click(); await p.waitForTimeout(500);
    ok("a paid month opens the debit's drawer over the Debt screen", (await t(p, "audit-drawer").count()) === 1 && /2026-08-05/.test(await txt(p, "audit-amount")) && /July 2026/.test(await txt(p, "audit-emi")), await txt(p, "audit-amount"));
    await t(p, "audit-close").click(); await p.waitForTimeout(300);
    ok("closing returns to the same Debt screen with the list still open", (await t(p, "loanmonth").count()) === 5);
  });

  // ---- a month the bank's statements do not cover is never called missed
  await session(async (p) => {
    await debt(p); await t(p, "loanmonths-toggle").click(); await p.waitForTimeout(400);
    const all = await t(p, "loanmonths").innerText();
    ok("a loan whose schedule prints no due date lists its months by name and assumes no timing", /July 2026/.test(all) && !/assumed|month after/.test(all), all);
  }, { debtSchedules: [{ ...sched, paymentTiming: undefined, timingBasis: undefined }], transactions: [] });

  // ---- a loan with debits not yet confirmed (after an Undo of its automatic ties, 749)
  await session(async (p) => {
    await debt(p); await t(p, "loanmonths-toggle").click(); await p.waitForTimeout(400);
    const st = await p.locator('[data-testid="loanmonth"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));
    ok("debits that fit but are not confirmed show as 'to confirm', and open the drawer", st.slice(0, 3).every((x) => x === "to confirm"), st);
    await t(p, "loanmonth-open").first().click(); await p.waitForTimeout(400);
    ok("the drawer for an unconfirmed debit has no EMI part (nothing is tied yet)", (await t(p, "audit-drawer").count()) === 1 && (await t(p, "audit-emi").count()) === 0);
  }, { transactions: [...txns.map((x) => (x.emiPeriod ? { ...x, emiPeriod: undefined } : x)), { ...txns.find((x) => x.emiPeriod), id: "undone1", date: "2026-05-05", emiPeriod: "", emiTieAuto: "undone" }] }); // 749: debits that fit are tied at once, so they wait only on a loan whose automatic ties the person undid

  await b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
