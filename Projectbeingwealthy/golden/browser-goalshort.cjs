// Backlog 411: Home's "<goal> is a little short" card must count what is actually invested.
// It used to read a field that does not exist (totalInvested), so invested was always 0 and
// every goal with a SIP plan was reported short by its full target, whatever the portfolio held.
// Nothing tested this card, which is how that survived.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x).slice(0, 500)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);

  async function run(label, invested, fn) {
    const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
    p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
    const bank = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 400000, balanceHistory: [{ date: ago(1), asOfDate: ago(1), balance: 400000 }] };
    const demat = { id: "dm", institution: "Broker", nickname: "Broker", type: "demat", uploadHistory: [] };
    const snap = { id: "snap1", accountId: "dm", asOfDate: ago(2), totalInvestedValue: invested, totalCurrentValue: invested, holdings: [] };
    const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
    const S = (id, n) => row(id, ago(n), "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
    // A goal with a SIP plan: 10,000 a month, started about four months ago, so the plan expects about 40,000 by now.
    const goal = { id: "g1", name: "Education", type: "education", costToday: 2000000, yearsToGoal: 10, createdAt: Date.now() - 120 * 86400000,
      sipPlannedMonthly: 10000, sipStartDate: ago(122), fundingMethod: "sip", assignedInstrumentKeys: [], inflationRate: 0, returnRate: 0 };
    const data = { accounts: [bank, demat], transactions: [S("s1", 95), S("s2", 65), S("s3", 35), S("s4", 5)], goals: [goal],
      rules: [], merchantAliases: [], budgets: {}, cashBuffer: 50000, holdingSnapshots: [snap], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
    await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
      localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
    await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
    await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
    console.log("--", label); await fn(p); await b.close();
  }
  const text = (p) => p.evaluate(() => document.body.innerText);

  await run("the portfolio already holds far more than the plan expects", 500000, async (p) => {
    await nav.openPane(p, "act"); const t = await text(p);
    ok("no 'a little short' card: the SIP is covered by what is invested", !/is a little short/.test(t), t.slice(0, 600));
  });

  await run("the portfolio holds only a little of what the plan expects", 10000, async (p) => {
    await nav.openPane(p, "act"); const t = await text(p);
    ok("the card appears", /Education is a little short/.test(t), t.slice(0, 600));
    // The plan expects about 40,000 by now and 10,000 is invested, so it is 30,000 behind. With invested
    // wrongly read as 0 the card would have said it was behind by the full 40,000.
    ok("it is behind by 30,000: the 10,000 held is counted", /₹30,000 behind its own plan/.test(t), t.slice(0, 700));
  });

  console.log(fail ? "FAILED " + fail : "ALL PASSED"); process.exit(fail ? 1 : 0);
})();
