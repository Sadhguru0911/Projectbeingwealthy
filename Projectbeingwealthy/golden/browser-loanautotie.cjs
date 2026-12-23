// 749 (10 Dec): a debit linked to a loan that fits a schedule month is tied at once, with no confirmed history and no question. Debt Control says so, why, and offers the Undo; a debit that
// does not fit is listed there with the reason, and the person may tie it anyway. The Debt card keeps only a pointer. The clock is fixed. Names and amounts are made up.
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
  const sr = (period, open) => ({ period, dueDate: period + "-05", openingBalance: open, emi: 40000, principal: 30000, interest: 10000, closingBalance: open - 30000 });
  const sched = { id: "d1", accountId: "loan1", importedAt: 1, entries: ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"].map((p, k) => sr(p, 1000000 - 30000 * k)) };
  const txns = [emi("n1", "2026-02-05", 40000), emi("n2", "2026-03-05", 40000), emi("n3", "2026-04-05", 40000), emi("n4", "2026-05-05", 40000), emi("n5", "2026-06-05", 40000), emi("odd", "2026-07-05", 47000)];
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [{ batchId: "b1", fileName: "alpha.pdf", importedAt: 1, periodStart: "2026-02-01", periodEnd: "2026-07-31" }], balanceHistory: [{ asOfDate: "2026-07-31", balance: 80000 }] }, { id: "loan1", institution: "HDFC", nickname: "HDFC Home Loan", type: "debt" }],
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
  const debt = async (p) => { await p.click('button:has-text("Debt")'); await p.waitForTimeout(800); };

  const IDS = ["n1", "n2", "n3", "n4", "n5"];
  await session(async (p, store) => {
    await debt(p);
    let s = await store();
    const by = (id) => s.transactions.find((x) => x.id === id);
    ok("every debit that fits a month was tied at once, marked automatic, with nothing confirmed before", IDS.every((id, k) => by(id).emiPeriod === "2026-0" + (k + 2) && by(id).emiTieAuto === "auto"), IDS.map((id) => [by(id).emiPeriod, by(id).emiTieAuto]));
    ok("the one that is not the EMI is left alone", by("odd").emiPeriod === undefined && by("odd").emiTieAuto === undefined, [by("odd").emiPeriod]);
    const chip = await txt(p, "loan-autotie-loan1");
    ok("the Debt card keeps a pointer only: how many, and where to see them", /5 EMI debits were tied to the schedule automatically/.test(chip) && /See them in Debt Control/.test(chip) && !/Undo/.test(chip), chip);
    ok("the card has no Undo any more", (await t(p, "loan-autotie-undo-loan1").count()) === 0);
    await t(p, "loan-autotie-open-loan1").click(); await p.waitForTimeout(900);
    ok("the pointer opens Debt Control, which lists the loan though it has only a saved schedule", (await t(p, "debtctl-recon-loan1").count()) === 1);
    const w = await txt(p, "debtctl-autotie-loan1");
    ok("Debt Control says what was decided, why, and how to change it", /5 EMI debits were tied to their months automatically/.test(w) && /within Rs 5 of the EMI/.test(w) && /Anything that does not fit is listed below/.test(w) && /Undo/.test(w), w);
    const sum = await txt(p, "debtctl-recon-summary-loan1");
    ok("the summary counts what agrees and what needs a look", /Needs a look/.test(sum) && /5 months tied/.test(sum) && /1 debit that fit no month/.test(sum), sum);
    const flags = await p.locator('[data-testid^="debtctl-recon-row-loan1-"]').evaluateAll((els) => els.map((e) => e.getAttribute("data-testid").slice(-7) + ":" + e.getAttribute("data-flag")));
    ok("each month shows ok or its difference; July has no debit that pays it", flags.join() === "2026-02:ok,2026-03:ok,2026-04:ok,2026-05:ok,2026-06:ok,2026-07:missing", flags);
    const ex = await txt(p, "debtctl-recon-extra-loan1-odd");
    ok("the debit that fits no month says why", /47,000/.test(ex) && /is not the July 2026 EMI of/.test(ex) && /40,000/.test(ex), ex);
    await t(p, "debtctl-tie-odd").click(); await p.waitForTimeout(900);
    s = await store();
    ok("tying it anyway is the person's choice and is not marked automatic", by("odd").emiPeriod === "2026-07" && by("odd").emiTieAuto === undefined, [by("odd").emiPeriod, by("odd").emiTieAuto]);
    const jul = await p.locator('[data-testid="debtctl-recon-row-loan1-2026-07"]').innerText();
    ok("July now shows the amount that differs, in words", /differs/.test(await p.locator('[data-testid="debtctl-recon-row-loan1-2026-07"]').getAttribute("data-flag")) && /7,000 more than the/.test(jul), jul);
    await t(p, "debtctl-autotie-undo-loan1").click(); await p.waitForTimeout(900);
    s = await store();
    ok("Undo marks the automatic ones not an EMI and stops automatic ties on the loan; the one the person tied stays", IDS.every((id) => by(id).emiPeriod === "" && by(id).emiTieAuto === "undone") && by("odd").emiPeriod === "2026-07", IDS.map((id) => [by(id).emiPeriod, by(id).emiTieAuto]));
    ok("Debt Control no longer shows the automatic-tie note and lists them as marked not an EMI", (await t(p, "debtctl-autotie-loan1").count()) === 0 && (await t(p, "debtctl-recon-notemi-loan1").count()) === 1);
    await p.click('button:has-text("Home")'); await p.waitForTimeout(900); await p.click('button:has-text("Debt")'); await p.waitForTimeout(900);
    s = await store();
    ok("and nothing re-ties them", IDS.every((id) => by(id).emiPeriod === ""));
    ok("Home and Review have no Loan EMIs line or tab", (await t(p, "home-loanemi").count()) === 0 && (await t(p, "review-tab-loanemis").count()) === 0);
  });

  // after an Undo a new debit that fits waits to be tied: the person ties it or says it is not an EMI, and a second one never ties itself
  await session(async (p, store) => {
    await debt(p);
    let s = await store();
    const by = (id) => s.transactions.find((x) => x.id === id);
    ok("a loan with an undone tie ties nothing by itself", s.transactions.filter((x) => x.emiTieAuto === "auto").length === 0 && by("n5").emiPeriod === undefined, [by("n5").emiPeriod]);
    await p.click('button:has-text("Review")'); await p.waitForTimeout(1200);
    await p.click('button:has-text("Debt Control")'); await p.waitForTimeout(900);
    const row = await p.locator('[data-testid="debtctl-recon-row-loan1-2026-06"]').innerText();
    ok("the waiting debit is flagged with Tie and Not an EMI", await p.locator('[data-testid="debtctl-recon-row-loan1-2026-06"]').getAttribute("data-flag") === "pending" && /not tied yet/.test(row), row);
    await t(p, "debtctl-tie-n5").click(); await p.waitForTimeout(900);
    s = await store();
    ok("Tie records the month and is not marked automatic", by("n5").emiPeriod === "2026-06" && by("n5").emiTieAuto === undefined);
  }, { transactions: [{ ...txns[0], emiPeriod: "", emiTieAuto: "undone" }, { ...txns[1], emiPeriod: "", emiTieAuto: "undone" }, { ...txns[2], emiPeriod: "2026-04" }, { ...txns[3], emiPeriod: "2026-05" }, txns[4]] });

  await b.close(); console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
