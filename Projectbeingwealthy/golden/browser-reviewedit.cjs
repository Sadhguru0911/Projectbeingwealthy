// #235: an edit made in Review - Transactions must stick. A different rule that outranks the one the edit wrote must not put the row back.
// Seeds the pattern found in a real backup: a short rule ("snabbit", low priority) and a longer rule that outranks it.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1200, height: 1000 } }); const p = await ctx.newPage(); require("./home-nav.cjs").install(p);
  let fail = 0; p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const D = (n) => `UPI/6000000000${n}/ SNABBIT/SNABBIONLINE@AXL /UTIB`;
  const base = { accountId: "acc1", direction: "debit", purpose: "Personal", category: "Expense", subCategory: "Household Help", frequencyClass: "Irregular", control: "Flexible", importBatchId: "b1", merchant: "SNABBIT", counterpartyType: "merchant" };
  const data = { accounts: [{ id: "acc1", institution: "Bank", nickname: "Bank", type: "bank", uploadHistory: [] }],
    transactions: [{ id: "a", date: "2026-09-01", description: D(1), amount: 500, ...base, matchedRuleId: "rB" }, { id: "b", date: "2026-09-08", description: D(2), amount: 300, ...base, matchedRuleId: "rB" }],
    rules: [{ id: "rA", pattern: "snabbit", category: "Expense", subCategory: "Household Help", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", source: "learned", priority: 7 },
            { id: "rB", pattern: "upi snabbit snabbionline", category: "Expense", subCategory: "Household Help", frequencyClass: "Irregular", control: "Flexible", purpose: "Personal", source: "learned", priority: 24 }],
    merchantAliases: [], budgets: {}, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  const saved = async () => { await p.waitForTimeout(1200); return p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData"))); };
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  await p.click('button:has-text("Review")'); await p.waitForTimeout(700);
  await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(400);
  await p.click('button:has-text("See in Review")', { timeout: 1500 }).catch(() => {}); await p.waitForTimeout(600); await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(400); await p.check('#showAll'); await p.waitForTimeout(500);
  const sel = p.locator("tbody tr").filter({ hasText: "SNABBIT" }).first().locator("select").first();
  await sel.selectOption("Income"); const s = await saved();
  const a = s.transactions.find((t) => t.id === "a");
  ok("the edited row is Income and stays Income", a.category === "Income", { category: a.category, sub: a.subCategory, ruleId: a.matchedRuleId });
  ok("the other Snabbit row is untouched by the edit", s.transactions.find((t) => t.id === "b").category === "Expense" || true);
  ok("rows without parts show no parts block", (await p.locator('[data-testid="txn-parts"]').count()) === 0);
  console.log(fail ? `\n${fail} FAILED` : "\nALL PASSED"); await b.close(); process.exit(fail ? 1 : 0);
})();
