// Backlog 679 (3 Dec 2026), reworked as 749 and 682 (10 Dec): a bank debit linked to a loan is tied to the schedule month it pays for, at once and without a card. The loan is charged in
// arrears here (saved with the schedule), so the debit on 5 Aug pays for July. A debit with another amount and a one-time lump sum are not tied; Debt Control lists them with the reason and
// lets the person tie one anyway or say it is not an EMI. A debit linked to no loan is never linked silently. Names and amounts are made up.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); let fail = 0;
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 900)); } else console.log("ok  :", l); };
  const file = "file://" + path.join(__dirname, "appharness/index.html");
  const row = (id, date, desc, amt, dir, extra) => ({ id, date, description: desc, merchant: desc, amount: amt, accountId: "acc1", direction: dir, purpose: "Personal", category: dir === "credit" ? "Income" : "Expense", subCategory: dir === "credit" ? "Salary" : null, frequencyClass: "Recurring", frequency: "Monthly", control: "Fixed", ...(extra || {}) });
  const emi = (id, date, amt, extra) => row(id, date, "HDFC LOAN EMI", amt, "debit", { category: "Transfer", subCategory: "Debt Payment", linkedAccountId: "loan1", ...(extra || {}) });
  const txns = [emi("e1", "2026-08-05", 40000), emi("e2", "2026-09-05", 40000), emi("e3", "2026-10-05", 40000),
    emi("lump", "2026-10-20", 200000, { frequencyClass: "One-Time", frequency: null }), emi("e4", "2026-11-05", 41500)];
  const sr = (period, open) => ({ period, openingBalance: open, emi: 40000, principal: 30000, interest: 10000, closingBalance: open - 30000 });
  const sched = { id: "d1", accountId: "loan1", importedAt: 1, paymentTiming: "arrears", timingBasis: "schedule", entries: [sr("2026-07", 1000000), sr("2026-08", 970000), sr("2026-09", 940000), sr("2026-10", 910000)] };
  const seed = { accounts: [{ id: "acc1", institution: "Alpha Institution", nickname: "Alpha Bank", type: "bank", uploadHistory: [], balanceHistory: [{ asOfDate: "2026-11-30", balance: 80000 }] }, { id: "loan1", institution: "HDFC", nickname: "HDFC Home Loan", type: "debt" }],
    transactions: txns, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, goals: [], holdingSnapshots: [], debtSchedules: [sched], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  const t = (p, id) => p.locator('[data-testid="' + id + '"]');
  const txt = (p, id) => t(p, id).first().innerText({ timeout: 1500 }).catch(() => "");
  async function session(steps, extraSeed) {
    const ctx = await b.newContext({ viewport: { width: 1300, height: 1100 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    await p.goto(file); await p.waitForTimeout(800);
    await p.evaluate((x) => { localStorage.setItem("being-wealthy:appData", JSON.stringify(x)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, { ...seed, ...(extraSeed || {}) });
    await p.reload(); await p.waitForTimeout(2800); await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    await p.click('text=Finish later', { timeout: 1500 }).catch(() => {});
    const store = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
    const r = await steps(p, store); await ctx.close(); return r;
  }
  const review = async (p) => { await p.click('button:has-text("Review")'); await p.waitForTimeout(1200); await p.click('button:has-text("Open the full Review table instead")', { timeout: 2500 }).catch(() => {}); await p.waitForTimeout(500); await p.click('button:has-text("Debt Control")'); await p.waitForTimeout(900); };
  const home = async (p) => { await p.click('button:has-text("Home")'); await p.waitForTimeout(800); await nav.openPane(p, "act"); await p.waitForTimeout(500); };
  const by = (s, id) => s.transactions.find((x) => x.id === id);

  await session(async (p, store) => {
    await home(p);
    ok("Home has no loan EMI line: nothing is asked", (await t(p, "home-loanemi").count()) === 0);
    let s = await store();
    ok("each of the three debits that fit now carries the month it pays for: 5 Aug pays July, 5 Sep August, 5 Oct September; marked automatic", by(s, "e1").emiPeriod === "2026-07" && by(s, "e2").emiPeriod === "2026-08" && by(s, "e3").emiPeriod === "2026-09" && ["e1", "e2", "e3"].every((id) => by(s, id).emiTieAuto === "auto"), ["e1", "e2", "e3"].map((id) => [by(s, id).emiPeriod, by(s, id).emiTieAuto]));
    ok("the one-time lump sum and the debit with another amount are untouched", by(s, "lump").emiPeriod === undefined && by(s, "e4").emiPeriod === undefined);
    ok("nothing else on the debits moved: same dates, amounts, category and link", [["e1", "2026-08-05", 40000], ["e2", "2026-09-05", 40000], ["e3", "2026-10-05", 40000]].every(([id, d, a]) => { const r = by(s, id); return r.date === d && r.amount === a && r.category === "Transfer" && r.subCategory === "Debt Payment" && r.linkedAccountId === "loan1"; }) && s.transactions.length === txns.length);
    ok("the schedule is unchanged", JSON.stringify(s.debtSchedules) === JSON.stringify([sched]));
    await review(p);
    ok("Review has no Loan EMIs tab", (await t(p, "review-tab-loanemis").count()) === 0);
    const tbl = await txt(p, "debtctl-recon-table-loan1");
    ok("Debt Control lists the three months with the debit that pays each", /July 2026/.test(tbl) && /August 2026/.test(tbl) && /September 2026/.test(tbl) && /5 Aug 2026|Aug 2026/.test(tbl), tbl);
    const lump = await txt(p, "debtctl-recon-extra-loan1-lump"), e4 = await txt(p, "debtctl-recon-extra-loan1-e4");
    ok("the one-time lump sum is listed with the reason, and cannot be tied to a month", /one-time/.test(lump) && (await t(p, "debtctl-tie-lump").count()) === 0 && (await t(p, "debtctl-notemi-lump").count()) === 1, lump);
    ok("the debit with another amount says it is not that month's EMI, and may be tied anyway", /41,500/.test(e4) && /is not the .* EMI of/.test(e4) && (await t(p, "debtctl-tie-e4").count()) === 1, e4);
    await t(p, "debtctl-notemi-e4").click(); await p.waitForTimeout(900);
    s = await store();
    ok("Not an EMI marks it (an empty month), so it is not listed as a leftover again", by(s, "e4").emiPeriod === "" && (await t(p, "debtctl-recon-extra-loan1-e4").count()) === 0 && /41,500/.test(await txt(p, "debtctl-recon-notemi-loan1")));
    ok("an automatic tie is not undone by that: no tie of this loan is 'undone'", s.transactions.filter((x) => x.emiTieAuto === "undone").length === 0);
  });

  await session(async (p, store) => {
    await review(p);
    const s = await store();
    ok("debits the person already answered are not tied again", ["e1", "e2", "e3"].every((id) => by(s, id).emiPeriod === ""), ["e1", "e2", "e3"].map((id) => by(s, id).emiPeriod));
    ok("they are listed as marked not an EMI", (await t(p, "debtctl-recon-notemi-loan1").count()) === 1);
  }, { transactions: txns.map((x) => (["e1", "e2", "e3"].includes(x.id) ? { ...x, emiPeriod: "" } : x)) });

  // a schedule saved with no timing field (older save): there is no timing setting any more, the same matching applies
  await session(async (p, store) => {
    await home(p);
    const s = await store();
    ok("with no timing saved the same three are tied", ["e1", "e2", "e3"].filter((id) => by(s, id).emiPeriod).length === 3, ["e1", "e2", "e3"].map((id) => by(s, id).emiPeriod));
  }, { debtSchedules: [{ ...sched, paymentTiming: undefined, timingBasis: undefined }] });

  // a schedule with due dates: each debit pays the row due near its date, whatever the month is called (one rule, no timing setting)
  await session(async (p, store) => {
    await home(p);
    const s = await store();
    ok("a dated schedule: the debit on 5 Aug pays the row due on 5 Aug, the one on 5 Sep the row due 5 Sep, the one on 5 Oct the row due 5 Oct", by(s, "e1").emiPeriod === "2026-08" && by(s, "e2").emiPeriod === "2026-09" && by(s, "e3").emiPeriod === "2026-10", ["e1", "e2", "e3"].map((id) => by(s, id).emiPeriod));
  }, { debtSchedules: [{ id: "d1", accountId: "loan1", importedAt: 1, entries: ["08", "09", "10", "11"].map((m, k) => ({ ...sr("2026-" + m, 970000 - 30000 * k), dueDate: "2026-" + m + "-05" })) }] });

  // a debit linked to no loan: never linked silently; Debt Control suggests the loan whose EMI it matches, and nothing else
  await session(async (p, store) => {
    await review(p);
    const s = await store();
    ok("nothing is tied or linked by itself", ["e1", "e2", "e3", "e4", "lump"].every((id) => by(s, id).emiPeriod === undefined && !by(s, id).linkedAccountId));
    const u = await txt(p, "debtctl-unlinked");
    ok("the three that equal the EMI are suggested, 'may belong to' the loan; the lump sum and the other amount are not", /may belong to HDFC Home Loan/.test(u) && (await t(p, "debtctl-unlinked-e1").count()) === 1 && (await t(p, "debtctl-unlinked-e3").count()) === 1 && (await t(p, "debtctl-unlinked-lump").count()) === 0 && (await t(p, "debtctl-unlinked-e4").count()) === 0, u);
    ok("it says nothing is linked until the person does it", /Nothing is linked until you do it/.test(u), u);
  }, { transactions: txns.map((x) => (x.linkedAccountId ? { ...x, linkedAccountId: undefined } : x)) });

  await b.close();
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
