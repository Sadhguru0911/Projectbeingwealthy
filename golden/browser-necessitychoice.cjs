// Version 5.3e step 5d (backlog 584): "Can you cut it?" is replaced by Necessary / Lifestyle; control follows from it. Cash Flow's variable buckets read necessity, not Household / Personal.
// Seeded so the two disagree: a "Household" row that is Lifestyle (4,000) and a "Personal" row that is Necessary (7,000), plus a Necessary Household row (1,500). Budgets saved under the old Household / Personal keys.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1400 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const now = new Date(), mk = now.toISOString().slice(0, 7), day = (d) => mk + "-" + String(d).padStart(2, "0");
  const row = (id, d, desc, amount, extra) => ({ id, date: day(d), description: desc, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", category: "Expense", frequencyClass: "Irregular", merchant: desc, ...extra });
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [] }],
    transactions: [
      row("a1", 2, "ZZ FIRST SHOP", 4000, { subCategory: "Household", necessity: "Lifestyle", control: "Flexible" }),
      row("a2", 3, "ZZ SECOND SHOP", 7000, { subCategory: "Personal", necessity: "Necessary", control: "Flexible" }),
      row("a3", 4, "ZZ THIRD SHOP", 1500, { subCategory: "Household", necessity: "Necessary", control: "Flexible" }),
      row("a4", 1, "SALARY", 90000, { direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly", merchant: "SALARY" })],
    rules: [], merchantAliases: [{ id: "g1", canonical: "Shops", type: "category", variants: ["ZZ FIRST SHOP", "ZZ SECOND SHOP", "ZZ THIRD SHOP"] }, { id: "g2", canonical: "Pay", type: "category", variants: ["SALARY"] }], budgets: { "Expense-Variable-Household": 12000, "Expense-Variable-Personal": 8000, "Expense-Fixed": 5000 }, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("being-wealthy:appData")));
  const txt = () => p.evaluate(() => document.body.innerText);
  const inr = (s) => +String(s).replace(/[₹,]/g, "");
  // Cash Flow
  await p.click('button:has-text("Cash Flow")'); await p.waitForTimeout(1200);
  const cf = await txt(); if (process.env.DBG) console.log(cf.slice(0, 1500)); const pick = (re) => { const m = re.exec(cf); return m ? inr(m[1]) : NaN; };
  const bd = cf.slice(Math.max(0, cf.indexOf("Cash (bank accounts)"))); const pickB = (re) => { const m = re.exec(bd); return m ? inr(m[1]) : NaN; };
  ok("Cash Flow groups expenses by Necessary and Lifestyle, not Household / Personal / Fixed / Variable", /^Necessary\s*\n/m.test(bd) && /^Lifestyle\s*\n/m.test(bd) && !/Variable —|Fixed expenses|Discretionary —|Household|Personal/.test(cf));
  ok("Necessary adds the Necessary rows (7,000 + 1,500), whatever their old tag", pickB(/^Necessary\s*\n\s*(₹[\d,]+)/m) === 8500, pickB(/^Necessary\s*\n\s*(₹[\d,]+)/m));
  ok("Lifestyle adds the Lifestyle row (4,000)", pickB(/^Lifestyle\s*\n\s*(₹[\d,]+)/m) === 4000, pickB(/^Lifestyle\s*\n\s*(₹[\d,]+)/m));
  // Review table
  await p.click('button:has-text("Review")'); await p.waitForTimeout(800);
  await p.click('button:has-text("By transaction")').catch(() => {}); await p.waitForTimeout(600);
  await p.click("text=Show all transactions").catch(() => {}); await p.waitForTimeout(500);
  const T = await txt();
  ok("Review no longer asks 'Can you cut it?'; it asks Necessary or Lifestyle (in the Sub Category 1 column)", !/can you cut it\?/i.test(T) && /sub category 1/i.test(T));
  const rowIdx = await p.evaluate(() => { const trs = [...document.querySelectorAll("tbody tr")]; return trs.findIndex((tr) => /ZZ FIRST SHOP/.test(tr.innerText)); });
  ok("the Review table has a row to change", rowIdx >= 0, rowIdx);
  const sel = p.locator("tbody tr").nth(rowIdx).locator('select[aria-label="x"], select').filter({ has: p.locator('option[value="Necessary"]') }).first();
  ok("that row's Necessary / Lifestyle select shows Lifestyle", (await sel.inputValue()) === "Lifestyle");
  await sel.selectOption("Necessary"); await p.waitForTimeout(800);
  let s = await saved(); let a1 = s.transactions.find((t) => t.id === "a1");
  ok("changing it to Necessary saves necessity (control stays Flexible: it is not a recurring bill)", a1.necessity === "Necessary" && a1.control === "Flexible", a1);
  // Budgets
  ok("the old budgets (Fixed, Variable, Household / Personal) are retired on load: none of those keys is kept (backlog 593)", !("Expense-Variable-Necessary" in s.budgets) && !("Expense-Variable-Lifestyle" in s.budgets) && !("Expense-Variable-Household" in s.budgets) && !("Expense-Variable-Personal" in s.budgets) && !("Expense-Fixed" in s.budgets), s.budgets);
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
