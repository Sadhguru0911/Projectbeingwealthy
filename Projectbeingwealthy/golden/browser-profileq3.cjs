// #275: the remaining questions that use data already held: money for a goal, other assets, one big holding, loan rate (and end year without a schedule), card dates, how to explain.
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
  const at = "2026-10-01T00:00:00Z", A = (v) => ({ value: v, source: "asked", at });
  const snap = { id: "s1", accountId: "mf1", asOfDate: "2026-09-30", totalCurrentValue: 1000000, totalInvestedValue: 900000, holdings: [{ instrumentKey: "ALPHA", instrumentName: "Alpha Ltd", currentValue: 600000, investedValue: 500000 }, { instrumentKey: "BETA", instrumentName: "Beta Fund", currentValue: 400000, investedValue: 400000 }] };
  const sched = { id: "d1", accountId: "ln1", importedAt: 1, entries: [{ period: "2026-09", emi: 30000, principal: 10000, interest: 20000, openingBalance: 3000000, closingBalance: 2990000 }, { period: "2038-03", emi: 30000, principal: 29000, interest: 1000, openingBalance: 30000, closingBalance: 1000 }] };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }, { id: "mf1", institution: "AMC", nickname: "Index funds", type: "mutualFund", uploadHistory: [] },
      { id: "ln1", institution: "Bank", nickname: "Home loan", type: "debt", uploadHistory: [] }, { id: "ln2", institution: "Bank", nickname: "Car loan", type: "debt", uploadHistory: [] }, { id: "cc1", institution: "HDFC", nickname: "HDFC card", type: "creditCard", uploadHistory: [] }],
    transactions: [E("e1", "2026-06-05"), E("e2", "2026-07-05"), E("e3", "2026-08-05"), E("e4", "2026-09-05"), S("s1", "2026-06-01"), S("s2", "2026-07-01"), S("s3", "2026-08-01"), S("s4", "2026-09-01")],
    rules: [], merchantAliases: [{ id: "g", canonical: "Shops", type: "category", variants: ["SHOP"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [snap], debtSchedules: [sched], otherInvestments: [], chatThreads: [{ id: "t1", title: "x", messages: [] }],
    goals: [{ id: "g1", type: "retirement", name: "Retire", targetAmount: 1, targetDate: "2050-01-01", currentAmount: 0, monthlyContribution: 0 }],
    household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"],
    profileQA: { answers: { P01: A({ age: 40 }), P02: A({ age: 60 }), P03: A({ age: 90 }), P06: A({ age: 70 }), P05: A({ choice: "fixed" }), P45: A({ choice: "new" }), P20: A({}), "P20:mf1": A({ access: "anytime" }), "P22:mf1": A({ emergency: "no" }), P30: A({ choice: "hold" }), P31: A({ choice: "gt10" }), P32: A({ choice: "mix" }), P35: A({ choice: "stayed" }) }, state: {} } };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await nav.openPane(p, "act");
  const cards = () => p.$$eval('[data-testid^="pq-P"]', (els) => els.map((e) => e.getAttribute("data-testid").slice(3)));
  const asked = [], titles = {};
  for (let i = 0; i < 20; i++) {
    const c = await cards(); if (!c.length) break;
    if (c.length > 2) ok("never more than two cards at once", false, c);
    const id = c[0], sel = '[data-testid="pq-' + id + '"] ';
    asked.push(id); titles[id] = await p.evaluate((s) => document.querySelector('[data-testid="' + s + '"]').closest("section,article,div[class]").parentElement.innerText.slice(0, 1200), "pq-" + id);
    if (await p.$(sel + '[data-testid="pq-billday"]')) { await p.fill(sel + '[data-testid="pq-billday"]', "12"); await p.fill(sel + '[data-testid="pq-dueday"]', "28"); await p.click(sel + '[data-testid="pq-save"]'); }
    else if (await p.$(sel + '[data-testid="pq-year"]')) { await p.fill(sel + '[data-testid="pq-year"]', "2040"); await p.click(sel + '[data-testid="pq-save"]'); }
    else if (await p.$(sel + '[data-testid="pq-property"]')) { await p.click(sel + '[data-testid="pq-property"]'); await p.click(sel + '[data-testid="pq-gold"]'); await p.click(sel + '[data-testid="pq-save"]'); }
    else { const first = await p.$(sel + '.hv2-chip'); await first.click(); }
    await p.waitForTimeout(500);
  }
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); const Q = d.profileQA.answers, v = (k) => Q[k] && Q[k].value;
  const all = asked.join(" ");
  ok("the asked list is exactly the new questions, once each", new Set(asked).size === asked.length && ["P23:mf1", "P24", "P34:ALPHA", "P43:ln1", "P43:ln2", "P43e:ln2", "P44:cc1", "P50"].every((k) => asked.includes(k)) && !asked.includes("P43e:ln1"), asked);
  ok("the loan with a schedule quotes its rate and end; the other has none to quote", /about 8\.0% a year and the loan ending Mar 2038/.test(titles["P43:ln1"] || "") && !/Your schedule shows/.test(titles["P43:ln2"] || ""), titles["P43:ln1"]);
  ok("the big holding is named with its share", /Alpha Ltd is 60% of your investments/.test(titles["P34:ALPHA"] || ""), titles["P34:ALPHA"]);
  ok("goal link, other assets, loan end year and card dates are stored in the profile", v("P23:mf1") && v("P23:mf1").goalId === "g1" && v("P24") && v("P24").choices.join() === "property,gold" && v("P43e:ln2") && v("P43e:ln2").year === 2040 && v("P44:cc1") && v("P44:cc1").statementDay === 12 && v("P44:cc1").dueDay === 28, [v("P23:mf1"), v("P24"), v("P43e:ln2"), v("P44:cc1")]);
  ok("choices stored for the holding, loan rates and the explain style", v("P34:ALPHA") && v("P34:ALPHA").choice && v("P43:ln1") && v("P43:ln1").choice && v("P50") && v("P50").choice, [v("P34:ALPHA"), v("P43:ln1"), v("P50")]);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
