// #95: Cash Flow Performance table on the Cash Flow Summary: counts bank income/spending, keeps money moved and investment redemptions out of the Difference.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const nav = require("./home-nav.cjs");
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const ago = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const bank = (id) => ({ id, institution: id, nickname: id, type: "bank", uploadHistory: [], lastKnownBalance: 300000, balanceHistory: [{ date: ago(1), asOfDate: ago(1), balance: 300000 }] });
  let n = 0;
  const row = (date, accountId, direction, amount, category, subCategory, extra = {}) => ({ id: "t" + (++n), date, description: "D" + n, merchant: "M" + n, amount, accountId, direction, purpose: "Personal", importBatchId: "b1", frequencyClass: "Irregular", category, subCategory, ...extra });
  const tx = [];
  [125, 95, 65, 35, 5].forEach((d) => { tx.push(row(ago(d), "A", "credit", 80000, "Income", "Salary", { merchant: "SALARY", frequencyClass: "Recurring", frequency: "Monthly" })); tx.push(row(ago(d), "A", "debit", 30000, "Expense", "Rent", { merchant: "RENT", frequencyClass: "Recurring", frequency: "Monthly" })); });
  tx.push(row(ago(20), "A", "debit", 44000, "Expense", "Medical", { description: "CLINIC ONE", merchant: "CLINIC ONE", frequencyClass: "One-Time" }));
  tx.push(row(ago(40), "A", "credit", 250000, "Investment", "Redemption"));
  tx.push(row(ago(50), "A", "debit", 60000, "Transfer", "Self", { linkedAccountId: "B" })); tx.push(row(ago(50), "B", "credit", 60000, "Transfer", "Self", { linkedAccountId: "A" }));
  const data = { accounts: [bank("A"), bank("B")], transactions: tx, goals: [], rules: [], merchantAliases: [], budgets: {}, cashBuffer: 50000, holdingSnapshots: [], household: { me: true, partner: true }, householdAnswered: true, priority: "home", priorities: ["home"] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1"); localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('button:has-text("Cash Flow")'); await p.waitForTimeout(600); await p.click('button:has-text("Summary")').catch(() => {}); await p.waitForTimeout(800);
  const t = await p.evaluate(() => document.body.innerText);
  ok("the section says forecasts are rebuilt from earlier data and counts bank money only", /Cash Flow Performance/.test(t) && /rebuilt from the data before that month/.test(t) && /Income and spending only/.test(t));
  ok("the investments and other-money-moved rows are not shown", !(await p.$('[data-testid="perf-funded-row"]')) && !(await p.$('[data-testid="perf-moved-row"]')) && !/Taken out of investments/.test(t) && !/Other money moved/.test(t));
  const cells = await p.$$('td[data-testid^="perf-oneoff-"]'); let clicked = false;
  for (const c of cells) { if (/44,000/.test(await c.innerText())) { await c.click(); clicked = true; break; } }
  ok("the one-time row shows the 44,000 item", clicked);
  await p.waitForTimeout(300); const lt = await p.evaluate(() => (document.querySelector('[data-testid="perf-oneoff-list"]') || {}).innerText || "");
  ok("clicking it lists what the item is", /CLINIC ONE/.test(lt) && /44,000/.test(lt), lt);
  console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
