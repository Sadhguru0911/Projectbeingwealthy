// #281 (P33; 16 Oct: the emergency money is the holdings assigned to the Emergency fund goal): months of cover on Home and on the Profile screen; the cash cushion question offers months; counted from every recurring commitment, spread by cadence.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1200 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const acct = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 400000, balanceHistory: [{ date: ago(1), asOfDate: ago(1), balance: 400000 }] };
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const S = (id, n) => row(id, ago(n), "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const R = (id, n) => row(id, ago(n), "RENT " + id, 30000, { merchant: "RENT", category: "Expense", subCategory: "Rent", frequencyClass: "Recurring", frequency: "Monthly" });
  const Y = (id, n) => row(id, ago(n), "HDFC LIFE PREMIUM", 24000, { merchant: "HDFC Life", category: "Expense", subCategory: "Insurance", frequencyClass: "Recurring", frequency: "Annual" });
  const H = (id, n) => row(id, ago(n), "SCHOOL FEES", 60000, { merchant: "School", category: "Expense", subCategory: "Education", frequencyClass: "Recurring", frequency: "Semi-Annual" });
  const snap = { id: "s1", accountId: "mf1", asOfDate: ago(2), totalCurrentValue: 100000, totalInvestedValue: 90000, holdings: [{ instrumentKey: "LIQ", instrumentName: "Some Liquid Fund", currentValue: 100000, investedValue: 90000 }] };
  const at = new Date().toISOString();
  const data = { accounts: [acct, { id: "mf1", institution: "AMC", nickname: "Liquid funds", type: "mutualFund", uploadHistory: [] }],
    transactions: [S("s1", 95), S("s2", 65), S("s3", 35), S("s4", 5), R("r1", 95), R("r2", 65), R("r3", 35), R("r4", 5), Y("y1", 370), Y("y2", 5), H("h1", 185), H("h2", 4)],
    goals: [{ id: "eg", type: "emergency", name: "Emergency fund", emergencyMonths: 6, yearsToGoal: 1, createdAt: new Date().toISOString(), assignedInstrumentKeys: ["LIQ"] }], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [snap], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"],
    profileQA: { answers: {}, state: {} } };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const T = (id) => '[data-testid="' + id + '"]';
  await nav.openPane(p, "see");
  const line = (await p.innerText(T("cover-line")).catch(() => "")) + " " + (await p.textContent(T("cover-detail")).catch(() => "")); // the headline plus the detail inside "What do these mean?" (backlog 795)
  // 30000 + 60000/6 + 24000/12 = 42000 a month; cash 4,00,000 + 1,00,000 confirmed emergency money = 5,00,000; 500000 / 42000 = 11.9
  ok("Home says how many months the cash covers", /about 11\.9 months/.test(line) && /₹42,000 a month/.test(line) && /from 3 commitments/.test(line) && /emergency money/.test(line), line);
  await nav.openPane(p, "act");
  const chips = await p.$$eval('button[data-testid^="cushion-m"]', (e) => e.map((x) => x.innerText));
  ok("the cushion question offers 3, 6 and 12 months, next to the rupee amounts", chips.length === 3 && /3 months/.test(chips[0]) && /1,26,000/.test(chips[0]) && /2,52,000/.test(chips[1]) && /5,04,000/.test(chips[2]) && !!(await p.$("text=₹50,000")), chips);
  ok("with an Emergency fund goal the Home card is not shown", !/No Emergency fund goal is set/.test(await p.innerText("body")));
  await p.click(T("cushion-m6")); await p.waitForTimeout(1500);
  const d = await p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  ok("choosing 6 months sets the cushion in rupees", d.cashBuffer === 252000, d.cashBuffer);
  await p.click(T("settings-btn")); await p.click(T("profile-open")); await p.waitForTimeout(800);
  const st = await p.getAttribute(T("prow-P33"), "data-status"), ans = await p.innerText(T("pans-P33"));
  ok("the Profile screen lists it as worked out, not asked", st === "worked_out" && /About 11\.9 months/.test(ans) && !(await p.$(T("popen-P33"))), [st, ans]);
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
