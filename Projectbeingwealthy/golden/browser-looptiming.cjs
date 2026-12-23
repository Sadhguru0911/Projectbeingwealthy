// Backlog 681 (4 Dec 2026), reduced by 731 (8 Dec): the timing setting and its correction are retired (the due date is the one rule); what remains is the drawer's Change control,
// which moves a tie or says a debit is not an EMI. The clock is fixed. Names and amounts are made up.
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

  const timingLine = (p) => txt(p, "loan-timing-line");
  const open = async (p) => { await t(p, "loanmonths-toggle").click(); await p.waitForTimeout(300); };
  const st = (p) => p.locator('[data-testid="loanmonth"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-status")));

  // ---- 731 (8 Dec): there is no timing setting any more. The Debt screen has no timing line, no Change control and no misfit note; it says when the EMI is due and where it leaves
  await session(async (p, store) => {
    await debt(p);
    ok("no timing line, no Change control, no misfit note, no switch", (await t(p, "loan-timing-line").count()) === 0 && (await t(p, "loan-timing-change").count()) === 0 && (await t(p, "loan-timing-notice").count()) === 0 && (await t(p, "loan-timing-switch").count()) === 0);
    const r = await txt(p, "loan-due-reading");
    ok("the Debt screen says what it decided: no due date is printed, so the 5th is taken from the bank debits, and a missing debit is flagged only after the month has passed", /No due date is printed/.test(r) && /leaves your bank on the 5th \(from your bank debits\)/.test(r) && /only after the whole month has passed/.test(r), r);
    const d = (await store()).debtSchedules[0];
    ok("a schedule saved with the old timing fields is left as it was (nothing reads them any more)", d.paymentTiming === "arrears" && d.timingBasis === "schedule", d);
  });

  // ---- changing the month a debit pays for
  await session(async (p, store) => {
    await debt(p); await open(p);
    await t(p, "loanmonth-open").first().click(); await p.waitForTimeout(400); // e1, pays for July
    ok("a tied debit's drawer has a Change control", (await t(p, "audit-emi-change").count()) === 1 && (await t(p, "audit-emi-select").count()) === 0);
    ok("it still shows nothing editable until Change is pressed", (await t(p, "audit-drawer").locator("select, input").count()) === 0);
    await t(p, "audit-emi-change").click(); await p.waitForTimeout(300);
    const opts = await t(p, "audit-emi-select").locator("option").evaluateAll((os) => os.map((o) => [o.value, o.disabled]));
    ok("the choices are 'not an EMI' and the loan's months, with the months other debits pay for switched off", JSON.stringify(opts) === JSON.stringify([["", false], ["2026-07", false], ["2026-08", true], ["2026-09", true], ["2026-10", false], ["2027-01", false]]), opts);
    ok("Save is off until something is chosen", await t(p, "audit-emi-save").isDisabled());
    await t(p, "audit-emi-select").selectOption("2026-10"); await t(p, "audit-emi-save").click(); await p.waitForTimeout(600);
    const s = await store();
    ok("the debit now pays for October, and nothing else on it or any other row changed", s.transactions.find((x) => x.id === "e1").emiPeriod === "2026-10" && JSON.stringify(s.transactions.filter((x) => x.id !== "e1").map((x) => [x.id, x.emiPeriod])) === JSON.stringify(txns.filter((x) => x.id !== "e1").map((x) => [x.id, x.emiPeriod])), s.transactions.map((x) => [x.id, x.emiPeriod]));
    ok("the drawer shows the new month with its split", /October 2026/.test(await txt(p, "audit-emi-month")) && /8,80,000|9,10,000/.test(await txt(p, "audit-emi")), await txt(p, "audit-emi"));
    ok("and the month list moved with it", (await st(p)).join() === "no debit,paid,paid,paid", await st(p));
    await t(p, "audit-emi-change").click(); await t(p, "audit-emi-select").selectOption(""); await t(p, "audit-emi-save").click(); await p.waitForTimeout(600);
    ok("'Not an EMI' writes an empty month", (await store()).transactions.find((x) => x.id === "e1").emiPeriod === "");
    ok("the drawer then says so, and still offers Change", /not an EMI/.test(await txt(p, "audit-emi")) && (await t(p, "audit-emi-change").count()) === 1, await txt(p, "audit-emi"));
    await t(p, "audit-emi-change").click(); await t(p, "audit-emi-select").selectOption("2026-07"); await t(p, "audit-emi-save").click(); await p.waitForTimeout(600);
    ok("and it can be tied again", (await store()).transactions.find((x) => x.id === "e1").emiPeriod === "2026-07");
  });

  // ---- a debit never answered has no Change control (Home asks about it)
  await session(async (p) => {
    await review(p);
    await p.locator("tr", { hasText: "EMI e4" }).locator('[data-testid="txn-details"]').click(); await p.waitForTimeout(400);
    ok("an unanswered debit's drawer has no Change control", (await t(p, "audit-drawer").count()) === 1 && (await t(p, "audit-emi-change").count()) === 0);
  });

  await b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
