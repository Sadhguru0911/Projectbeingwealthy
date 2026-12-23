// Yearly check (backlog #216): Home asks "was the last 12 months a normal year?" for an occasional spend; the answer is stored.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const mkey = (n) => ago(n).slice(0, 7);
  const row = (id, date, d, amount, extra) => ({ id, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", ...extra });
  const T = (id, n, amt) => row(id, ago(n), "UPI/1/AIRLINE " + id + "/x", amt, { merchant: "AIRLINE", category: "Expense", subCategory: "Travel", control: "Flexible" });
  const S = (id, n) => row(id, ago(n), "SALARY " + id, 80000, { merchant: "SALARY", direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly" });
  const sal = []; for (let i = 0; i < 16; i++) sal.push(S("s" + i, 5 + 30 * i));
  const first = ago(5 + 30 * 15).slice(0, 7), last = mkey(5);
  const acct = { id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [{ periodStart: first + "-01", periodEnd: last + "-28" }], lastKnownBalance: 100000, balanceHistory: [{ date: ago(5), asOfDate: ago(5), balance: 100000 }] };
  const data = { accounts: [acct], transactions: [T("t1", 400, 90000), T("t2", 200, 60000), T("t3", 60, 6000), ...sal],
    rules: [], merchantAliases: [{ id: "g", canonical: "Trips", type: "category", variants: ["AIRLINE"] }], budgets: {}, cashBuffer: 100000, holdingSnapshots: [],
    household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const stored = async () => { await p.waitForTimeout(900); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")).yearlyAnswers || {}); };
  const text = () => p.evaluate(() => document.body.innerText);

  await nav.openPane(p, "act"); let t = await text();
  ok("Act asks whether the last 12 months of Trips was a normal year", /in the last 12 months/.test(t) && /normal year/.test(t), t.slice(0, 400));
  ok("the card shows its biggest months", !!(await p.$('[data-testid="yearly-months"]')));
  ok("the three answers and the two pauses are offered", !!(await p.$('[data-testid="yearly-yes"]')) && !!(await p.$('[data-testid="yearly-no"]')) && !!(await p.$('[data-testid="yearly-oneoff"]')) && !!(await p.$('[data-testid="yearly-later"]')) && !!(await p.$('[data-testid="yearly-never"]')));
  await p.click('[data-testid="yearly-yes"]'); await p.waitForTimeout(200);
  ok("normal year shows the assumed price rise before saving", /% a year = /.test(await text()) && (await p.inputValue('[data-testid="yearly-pct"]')) === "6");
  await p.fill('[data-testid="yearly-pct"]', "5");
  await p.click('[data-testid="yearly-normal-save"]');
  let a = await stored(); const k = Object.keys(a)[0];
  ok("the answer is stored with its price rise", k && a[k].kind === "normal" && a[k].inflationPct === 5 && a[k].answeredAt, a);
  t = await text(); ok("the card is gone once answered", !/in the last 12 months/.test(t));
  console.log(fail ? "\nFAILED" : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
