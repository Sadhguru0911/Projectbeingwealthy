// Learner L27 (16 Oct): with no Emergency fund goal, Home says so (with the months of cover) and opens Goals; the Profile screen says so under months of cover.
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
    goals: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [snap], debtSchedules: [], otherInvestments: [], household: { me: true }, householdAnswered: true, priority: "home", priorities: ["home"],
    profileQA: { answers: {}, state: {} } };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(3000);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const T = (id) => '[data-testid="' + id + '"]';
  await nav.openPane(p, "act");
  const act = await p.innerText("body");
  ok("Home says no Emergency fund goal is set", /No Emergency fund goal is set/.test(act), act.slice(0, 200));
  const laneOfCard = (re) => p.evaluate((src) => { const r = new RegExp(src); const el = [...document.querySelectorAll('[data-testid="pane-act"] [data-lane]')].find((e) => r.test(e.innerText)); return el ? [el.getAttribute("data-lane"), el.getAttribute("data-stance")] : null; }, re.source);
  ok("the no-Emergency-goal card sits in lane C (protecting), flagged", JSON.stringify(await laneOfCard(/No Emergency fund goal is set/)) === '["C","flagged"]', await laneOfCard(/No Emergency fund goal is set/));
  ok("it shows the months of cover and does not say there is no emergency money", /covers about [\d.]+ months?/.test(act) && !/no emergency money/i.test(act));
  await p.click('button:has-text("Open goals")').catch(() => {}); await p.waitForTimeout(800);
  ok("its button opens Goals", /Goals/.test(await p.innerText("body")));
  await p.click(T("settings-btn")).catch(() => {}); await p.click(T("profile-open")).catch(() => {}); await p.waitForTimeout(800);
  const because = await p.innerText(T("prow-P33")).catch(() => "");
  ok("the Profile screen says no Emergency fund goal is set under months of cover", /No Emergency fund goal is set, so none of your holdings count as emergency money/.test(because), because.slice(0, 300));
  console.log(fail ? "FAILED " + fail : "ALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
