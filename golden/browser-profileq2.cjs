// #272 step 5: the rest of the profile questions (planning age, earning age, income type, education offer, risk, cover, tax filing): shown two at a time, each answer stored in the profile, none asked twice.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); const nav = require("./home-nav.cjs"); nav.install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "acc1", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const E = (id, date) => row(id, date, "UPI/1/SHOP " + id + "/x", 500, { merchant: "SHOP", category: "Expense", subCategory: "Personal", control: "Flexible" });
  const S = (id, date) => row(id, date, "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const snap = (acc, v, name) => ({ id: "s" + acc, accountId: acc, asOfDate: "2026-09-30", totalCurrentValue: v, totalInvestedValue: v, holdings: [{ instrumentKey: name, instrumentName: name, currentValue: v, investedValue: v }] });
  const at = "2026-10-01T00:00:00Z";
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }, { id: "mf1", institution: "AMC", nickname: "Index funds", type: "mutualFund", uploadHistory: [] }],
    transactions: [E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05"), S("s1", "2026-06-01"), S("s2", "2026-07-01"), S("s3", "2026-08-01"), S("s4", "2026-09-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [snap("mf1", 400000, "Nifty 50 Index Fund")], goals: [{ id: "g1", type: "retirement", name: "Retire", targetAmount: 1, targetDate: "2050-01-01", currentAmount: 0, monthlyContribution: 0 }], debtSchedules: [], otherInvestments: [],
    household: { me: true, partner: true, children: true }, householdAnswered: true, priority: "home", priorities: ["home"],
    profileQA: { answers: { P01: { value: { age: 40 }, source: "asked", at }, P02: { value: { age: 60 }, source: "asked", at }, P22: { value: { emergency: "no" }, source: "asked", at }, "P20:mf1": { value: { access: "anytime" }, source: "asked", at } }, state: {} } };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await nav.openPane(p, "act");
  const cards = () => p.$$eval('[data-testid^="pq-P"]', (els) => els.map((e) => e.getAttribute("data-testid").slice(3)));
  const asked = [];
  for (let i = 0; i < 25; i++) {
    const c = await cards(); if (!c.length) break;
    if (c.length > 2) ok("never more than two cards at once", false, c);
    const id = c[0], sel = '[data-testid="pq-' + id + '"] ';
    asked.push(id);
    if (await p.$(sel + '[data-testid="pq-age"]')) { await p.fill(sel + '[data-testid="pq-age"]', "70"); await p.click(sel + '[data-testid="pq-save"]'); }
    else if (await p.$(sel + '[data-testid="pq-property"]')) { await p.click(sel + '[data-testid="pq-none"]'); await p.click(sel + '[data-testid="pq-save"]'); }
    else if (id === "P14") await p.click(sel + '[data-testid="pq-no"]');
    else if (id === "P03") await p.click(sel + '[data-testid="pq-90"]');
    else if (await p.$(sel + '[data-testid="pq-yes"]')) await p.click(sel + '[data-testid="pq-yes"]');
    else { const first = await p.$(sel + '.hv2-chip'); await first.click(); }
    await p.waitForTimeout(500);
  }
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); const A = d.profileQA.answers, v = (k) => A[k] && A[k].value;
  ok("each question was asked once", new Set(asked).size === asked.length, asked);
  ok("all the new questions came up for this person", ["P03", "P06", "P05", "P14", "P30", "P31", "P32", "P35", "P41", "P42", "P45"].every((k) => asked.includes(k)), asked);
  ok("planning age is stored as an age; earning age as an age", v("P03") && v("P03").age === 90 && v("P06") && v("P06").age === 70, [v("P03"), v("P06")]);
  ok("choices are stored with the option the person picked", v("P05") && v("P05").choice && v("P30") && v("P30").choice && v("P45") && v("P45").choice, [v("P05"), v("P30"), v("P45")]);
  ok("the education offer 'no thanks' is final and stores nothing as an answer", !A.P14, A.P14);
  ok("answers carry the source asked", Object.keys(A).filter((k) => /^P(03|05|06|30|31|32|35|41|42|45)$/.test(k)).every((k) => A[k].source === "asked"));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
