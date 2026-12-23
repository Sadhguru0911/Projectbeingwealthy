// Backlog 823 and 824: Understand explains the essential spending line by line, and Act's "See why it dips" lands on a walk from today's cash to the lowest point
// that adds up (cash today + the rows = the lowest cash), with the cushion and the gap.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage();
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs"); nav.install(p);
  const now = new Date(); const mk = (back, day) => { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, day)); return d.toISOString().slice(0, 10); };
  const today = now.toISOString().slice(0, 10);
  let n = 0; const row = (date, d, amount, extra) => ({ id: "t" + ++n, date, description: d, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", frequencyClass: "Recurring", frequency: "Monthly", ...extra });
  const tx = []; for (let back = 5; back >= 1; back--) {
    tx.push(row(mk(back, 1), "SALARY ACME", 80000, { direction: "credit", category: "Income", subCategory: "Salary", merchant: "ACME" }));
    tx.push(row(mk(back, 12), "RENT OWNER", 60000, { category: "Expense", subCategory: "Housing", subCategory2: "Rent", merchant: "OWNER", necessity: "Necessary" }));
    tx.push(row(mk(back, 14), "SCHOOL FEES", 30000, { category: "Expense", subCategory: "Education", subCategory2: "School Fees", merchant: "SCHOOL", necessity: "Necessary" }));
    tx.push(row(mk(back, 20), "UPI/GROCER/" + back, 12000, { category: "Expense", subCategory: "Household", subCategory2: "Groceries", merchant: "GROCER", necessity: "Necessary", frequencyClass: "Irregular", frequency: undefined })); }
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [], lastKnownBalance: 200000, balanceHistory: [{ date: today, asOfDate: today, balance: 200000 }] }],
    transactions: tx, rules: [], merchantAliases: [], budgets: {}, cashBuffer: 150000, holdingSnapshots: [], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const num = (s) => Number(String(s).replace(/[^\d-]/g, "").replace(/^-?$/, "0")) * (/^\s*[-\u2212]/.test(String(s)) ? 1 : 1);
  const money = (s) => { const m = String(s).match(/(-?)\u20B9([\d,]+)/); return m ? (m[1] ? -1 : 1) * Number(m[2].replace(/,/g, "")) : NaN; };
  const txt = async (id) => (await p.locator('[data-testid="' + id + '"]').first().textContent({ timeout: 2000 }).catch(() => "")) || "";

  await nav.openPane(p, "act"); await p.waitForTimeout(500);
  ok("Act's hero is a cash dip with a See why it dips button", (await p.$$('[data-testid="hero-why"]')).length === 1);
  await p.click('[data-testid="hero-why"]'); await p.waitForTimeout(900);
  ok("it lands on Understand with How the forecast was worked out open", await p.evaluate(() => { const d = document.querySelector('[data-testid="card-assume"]'); return !!d && d.open === true; }));
  ok("the walk is there, with a headline that names the cushion", (await p.$$('[data-testid="assume-dip"]')).length === 1 && /cushion/.test(await txt("dip-headline")), await txt("dip-headline"));
  const start = money(await txt("dip-start")), low = money(await txt("dip-low"));
  const rows = await p.$$eval('[data-testid="assume-dip"] [data-testid^="dip-"]', (e) => e.map((x) => [x.getAttribute("data-testid"), x.textContent]));
  const parts = rows.filter(([id]) => ["dip-income", "dip-debt", "dip-planned", "dip-bills", "dip-everyday"].includes(id)).map(([, v]) => money(v));
  ok("the rows are named parts of the forecast", parts.length >= 2, rows);
  ok("cash today plus the rows is the lowest cash, to the rupee", start === 200000 && start + parts.reduce((t, x) => t + x, 0) === low, { start, parts, low });
  const gap = money(await txt("dip-gap"));
  ok("the gap is the cushion less the lowest cash", gap === 150000 - low, { gap, low });
  ok("the dip also shows on See (it is still one figure)", await (async () => { await nav.openPane(p, "see"); await p.waitForTimeout(500); return (await p.evaluate(() => document.body.innerText)).replace(/,/g, "").includes(String(Math.round(low))); })(), low);

  // 823: essential spending, line by line
  await nav.openPane(p, "understand"); await p.waitForTimeout(500);
  const total = money(await txt("cash-math-essential")), brk = money(await txt("cash-math-breakdown-total"));
  const lines = await p.$$eval('[data-testid="cash-math-breakdown"] .sp-kv', (e) => e.map((x) => [x.querySelector("span").textContent, x.querySelector("b").textContent]));
  ok("Cash math lists what the essential spending is made of", lines.length >= 3 && lines.some(([l]) => /Rent/i.test(l)), lines);
  ok("the breakdown total is the figure Cash math divides by", total === brk && total > 0, [total, brk]);
  const listed = lines.filter(([l]) => !/^\d+ commitments?$/.test(l) && !/Essential spending a month/.test(l)).reduce((t, [, v]) => t + money(v), 0);
  ok("the listed lines add up to the total (rounding to the rupee)", Math.abs(listed - total) <= lines.length, [listed, total]);
  console.log(fail ? "FAILED " + fail : "all passed"); await b.close(); process.exit(fail ? 1 : 0);
})();
