// Version 5.3e step 5d (backlog 593): Cash Flow's expense breakdown is Necessary / Lifestyle / Not set, then Recurring / Irregular / One-Time.
// No Fixed / Variable / Discretionary wording. The older budgets are retired on load; budgets are set for Necessary and Lifestyle.
const { chromium } = require("/home/claude/.npm-global/lib/node_modules/playwright");
const { execFileSync } = require("child_process"); const path = require("path");
(async () => {
  if (!process.env.NO_BUILD) execFileSync(path.join(__dirname, "appharness/build.sh"), { stdio: "inherit" });
  let fail = 0; const ok = (l, c, x) => { if (!c) { fail++; console.log("FAIL:", l, x === undefined ? "" : JSON.stringify(x)); } else console.log("ok  :", l); };
  const nav = require("./home-nav.cjs");
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1300, height: 1800 } }); const p = await ctx.newPage(); nav.install(p);
  p.on("pageerror", (e) => { fail++; console.log("PAGE ERROR:", e.message.slice(0, 300)); });
  const now = new Date(), mk = now.toISOString().slice(0, 7), day = (d) => mk + "-" + String(d).padStart(2, "0");
  const row = (id, d, desc, amount, extra) => ({ id, date: day(d), description: desc, amount, accountId: "main", direction: "debit", purpose: "Personal", importBatchId: "b1", category: "Expense", frequencyClass: "Irregular", merchant: desc, ...extra });
  const data = { accounts: [{ id: "main", institution: "Main Bank", nickname: "Main Bank", type: "bank", uploadHistory: [] }],
    transactions: [
      row("b1", 2, "ZZ RENT", 5000, { necessity: "Necessary", frequencyClass: "Recurring", frequency: "Monthly", control: "Committed" }),
      row("b2", 3, "ZZ CHEMIST", 2000, { necessity: "Necessary", control: "Flexible" }),
      row("b3", 4, "ZZ STREAMING", 800, { necessity: "Lifestyle", frequencyClass: "Recurring", frequency: "Monthly", control: "Flexible" }),
      row("b4", 5, "ZZ CAFE", 1200, { necessity: "Lifestyle", control: "Flexible" }),
      row("b5", 6, "ZZ TRIP", 3000, { necessity: "Lifestyle", frequencyClass: "One-Time", control: null }),
      row("b6", 7, "ZZ MYSTERY", 2500, {}),
      row("b7", 1, "SALARY", 90000, { direction: "credit", category: "Income", subCategory: "Salary", frequencyClass: "Recurring", frequency: "Monthly", merchant: "SALARY" })],
    rules: [], merchantAliases: [], budgets: { Necessary: 20000, "Expense-Fixed": 5000, "Expense-Variable-Household": 12000, "Expense-Variable-Necessary": 9000 }, cashBuffer: 0, holdingSnapshots: [], goals: [], debtSchedules: [], otherInvestments: [] };
  await ctx.addInitScript((d) => { if (localStorage.getItem("seeded")) return; localStorage.setItem("seeded", "1");
    localStorage.setItem("being-wealthy:appData", JSON.stringify(d)); localStorage.setItem("being-wealthy:experience", JSON.stringify("new")); localStorage.setItem("being-wealthy:hasSeenTutorial", "true"); }, data);
  await p.goto("file://" + path.join(__dirname, "appharness/index.html")); await p.waitForTimeout(2500);
  await p.click('button:has-text("Skip tour")', { timeout: 1500 }).catch(() => {});
  const txt = () => p.evaluate(() => document.body.innerText);
  await p.click('button:has-text("Cash Flow")'); await p.waitForTimeout(1200);
  const cf = await txt(); if (process.env.DBG) console.log(cf);
  const bd = cf.slice(Math.max(0, cf.indexOf("Cash (bank accounts)")));
  const amt = (g) => { const m = new RegExp("^" + g + "\\s*\\n\\s*₹([\\d,]+)", "m").exec(bd); return m ? +m[1].replace(/,/g, "") : NaN; };
  ok("Necessary adds its Recurring, Irregular and One-Time rows (5,000 + 2,000)", amt("Necessary") === 7000, amt("Necessary"));
  ok("Lifestyle adds 800 + 1,200 + 3,000", amt("Lifestyle") === 5000, amt("Lifestyle"));
  ok("a row with no necessity is in its own Not set group (2,500), not in Necessary or Lifestyle", amt("Not set") === 2500, amt("Not set"));
  ok("Not set says what to do about it", /still need a Necessary or Lifestyle answer/.test(bd));
  ok("inside Necessary the lines are Recurring then Irregular", /^Necessary\s*\n\s*₹7,000[\s\S]*?Recurring\s*\n\s*₹5,000[\s\S]*?Irregular\s*\n\s*₹2,000/m.test(bd));
  ok("inside Lifestyle the lines are Recurring, Irregular and One-Time", /^Lifestyle\s*\n\s*₹5,000[\s\S]*?Recurring\s*\n\s*₹800[\s\S]*?Irregular\s*\n\s*₹1,200[\s\S]*?One-Time\s*\n\s*₹3,000/m.test(bd));
  const expM = /− EXPENSES\s*\n\s*₹([\d,]+)/.exec(cf); const expenses = expM ? +expM[1].replace(/,/g, "") : NaN;
  ok("the three groups add up to the expenses on the page (nothing falls outside)", amt("Necessary") + amt("Lifestyle") + amt("Not set") === expenses && expenses === 14500, { expenses });
  ok("no Fixed / Variable bucket, Discretionary or Household / Personal wording on Cash Flow", !/Fixed expenses|Variable —|Variable ·|Discretionary —|Household|isn.t split/.test(cf));
  // budgets: only Necessary and Lifestyle; the older ones are gone
  const inputs = await p.$$eval('input[placeholder="monthly budget"]', (els) => els.map((e) => e.value));
  ok("two budget boxes (Necessary, Lifestyle); the Necessary budget set under the new key is kept, the old Fixed / Variable ones are retired", inputs.length === 2 && inputs[0] === "20000" && inputs[1] === "", inputs);
  await b.close(); console.log(fail ? "\n" + fail + " FAILED" : "\nALL PASSED"); process.exit(fail ? 1 : 0);
})();
